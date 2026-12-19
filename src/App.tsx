import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  Folder,
  FolderCog,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SavedItemCard } from './components/SavedItemCard';
import { SEED_ITEMS } from './data/seedData';
import { usePWAInstall } from './hooks/usePWAInstall';
import type { FilterState, MediaType, SavedItem, SharePayload } from './types/stash';
import {
  extractTopicFolders,
  filterAndSortItems,
  parseShareTargetSearch,
} from './utils/shareParser';
import {
  getDirectThumbnailUrl,
  isGenericFallbackTitle,
  resolveSourceMetadata,
} from './utils/thumbnailResolver';

const AndroidShareGuideModal = lazy(() =>
  import('./components/AndroidShareGuideModal').then((m) => ({ default: m.AndroidShareGuideModal }))
);
const FolderManagerModal = lazy(() =>
  import('./components/FolderManagerModal').then((m) => ({ default: m.FolderManagerModal }))
);
const InstallPromptModal = lazy(() =>
  import('./components/InstallPromptModal').then((m) => ({ default: m.InstallPromptModal }))
);
const ShareCaptureModal = lazy(() =>
  import('./components/ShareCaptureModal').then((m) => ({ default: m.ShareCaptureModal }))
);

const STORAGE_ITEMS_KEY = 'stash_board_v3';
const STORAGE_FOLDERS_KEY = 'stash_folders_v1';
const STORAGE_INSTALL_SEEN_KEY = 'stash_install_prompt_seen_v1';

function loadStoredItems(): SavedItem[] {
  if (typeof window === 'undefined') return SEED_ITEMS;
  try {
    const raw = window.localStorage.getItem(STORAGE_ITEMS_KEY);
    if (!raw) return SEED_ITEMS;
    const parsed = JSON.parse(raw) as SavedItem[];
    return Array.isArray(parsed) ? parsed : SEED_ITEMS;
  } catch {
    return SEED_ITEMS;
  }
}

function loadStoredFolders(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim()) : [];
  } catch {
    return [];
  }
}

const CONTENT_TYPES: { value: MediaType | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'video', label: 'Videos' },
  { value: 'image', label: 'Images' },
  { value: 'post', label: 'Posts' },
  { value: 'article', label: 'Articles' },
  { value: 'link', label: 'Links' },
];

export default function App() {
  const [items, setItems] = useState<SavedItem[]>(loadStoredItems);
  const [savedFolders, setSavedFolders] = useState<string[]>(loadStoredFolders);

  const [filters, setFilters] = useState<FilterState>({
    topic: 'all',
    mediaType: 'all',
    query: '',
  });

  const [captureOpen, setCaptureOpen] = useState(false);
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);
  const [shareGuideOpen, setShareGuideOpen] = useState(false);
  const [folderManagerOpen, setFolderManagerOpen] = useState(false);
  const [installPromptOpen, setInstallPromptOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [resolvingThumbIds, setResolvingThumbIds] = useState<string[]>([]);
  const pwaInstall = usePWAInstall();

  const attemptedThumbIdsRef = useRef<Set<string>>(new Set());
  const chromeRef = useRef<HTMLDivElement>(null);
  const islandRef = useRef<HTMLElement>(null);
  const lastScrollY = useRef(0);
  const lastTime = useRef(0);
  const offsetRef = useRef(0);
  const velocityRef = useRef(0);
  const lastDirRef = useRef<'up' | 'down'>('up');
  const rafRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_ITEMS_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_FOLDERS_KEY, JSON.stringify(savedFolders));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedFolders]);

  useEffect(() => {
    const pending = items.filter((item) => {
      if (attemptedThumbIdsRef.current.has(item.id)) return false;
      const needsThumb =
        (item.mediaType === 'video' || item.mediaType === 'image') && !item.coverImage;
      const needsTitle = isGenericFallbackTitle(item.title);
      return needsThumb || needsTitle;
    });
    if (pending.length === 0) return;

    const directUpdates = new Map<string, string>();
    const asyncQueue: SavedItem[] = [];

    for (const item of pending) {
      const needsThumb =
        (item.mediaType === 'video' || item.mediaType === 'image') && !item.coverImage;
      const needsTitle = isGenericFallbackTitle(item.title);
      const direct = needsThumb ? getDirectThumbnailUrl(item.url, item.mediaType) : null;
      if (direct) {
        directUpdates.set(item.id, direct);
      }
      if (needsTitle || (needsThumb && !direct)) {
        attemptedThumbIdsRef.current.add(item.id);
        asyncQueue.push(item);
      } else if (direct) {
        attemptedThumbIdsRef.current.add(item.id);
      }
    }

    if (directUpdates.size > 0) {
      setItems((prev) =>
        prev.map((item) => {
          const thumb = directUpdates.get(item.id);
          return thumb && !item.coverImage ? { ...item, coverImage: thumb } : item;
        })
      );
    }

    if (asyncQueue.length === 0) return;

    const controller = new AbortController();
    const queueThumbIds = asyncQueue
      .filter((item) => (item.mediaType === 'video' || item.mediaType === 'image') && !item.coverImage)
      .map((item) => item.id);
    if (queueThumbIds.length > 0) {
      setResolvingThumbIds((prev) => Array.from(new Set([...prev, ...queueThumbIds])));
    }

    let finished = false;
    void Promise.all(
      asyncQueue.map(async (item) => {
        const meta = await resolveSourceMetadata(item.url, item.mediaType, controller.signal);
        if (controller.signal.aborted) return;
        setResolvingThumbIds((prev) => prev.filter((id) => id !== item.id));
        const isVisual = item.mediaType === 'video' || item.mediaType === 'image';
        if ((isVisual && meta.coverImage) || (meta.title && isGenericFallbackTitle(item.title))) {
          setItems((prev) =>
            prev.map((curr) => {
              if (curr.id !== item.id) return curr;
              const nextCover =
                isVisual && !curr.coverImage && meta.coverImage ? meta.coverImage : curr.coverImage;
              const nextTitle =
                meta.title && isGenericFallbackTitle(curr.title) ? meta.title : curr.title;
              if (nextCover === curr.coverImage && nextTitle === curr.title) return curr;
              return { ...curr, coverImage: nextCover, title: nextTitle };
            })
          );
        }
      })
    ).then(() => {
      finished = true;
    });

    return () => {
      controller.abort();
      if (!finished) {
        for (const item of asyncQueue) {
          attemptedThumbIdsRef.current.delete(item.id);
        }
      }
    };
  }, [items]);

  useEffect(() => {
    const payload = parseShareTargetSearch(window.location.search);
    if (payload) {
      setSharePayload(payload);
      setCaptureOpen(true);
      return;
    }

    if (pwaInstall.isInstalled) {
      setInstallPromptOpen(false);
      return;
    }

    try {
      const alreadySeen = window.localStorage.getItem(STORAGE_INSTALL_SEEN_KEY) === '1';
      if (alreadySeen) return;
    } catch {
      return;
    }

    const timer = window.setTimeout(() => {
      setInstallPromptOpen(true);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [pwaInstall.isInstalled]);

  const handleDismissInstallPrompt = () => {
    setInstallPromptOpen(false);
    try {
      window.localStorage.setItem(STORAGE_INSTALL_SEEN_KEY, '1');
    } catch {
      // Ignore storage quota errors
    }
  };

  useEffect(() => {
    const getMaxHide = () => {
      const h = chromeRef.current?.offsetHeight ?? 116;
      return Math.max(h + 16, 110);
    };

    const reducedMotion = () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const applyTransform = (offset: number, transitionMs: number) => {
      const el = chromeRef.current;
      const island = islandRef.current;
      if (!el) return;

      const maxHide = getMaxHide();
      const clamped = Math.max(0, Math.min(maxHide, offset));
      const progress = clamped / maxHide;
      const scale = reducedMotion() ? 1 : 1 - progress * 0.03;
      const opacity = 1 - progress * 0.96;

      if (transitionMs > 0 && !reducedMotion()) {
        el.style.transition = `transform ${transitionMs}ms cubic-bezier(0.16, 1, 0.3, 1), opacity ${transitionMs}ms cubic-bezier(0.16, 1, 0.3, 1)`;
      } else {
        el.style.transition = 'none';
      }

      el.style.transform = `translate3d(0, ${-clamped.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
      el.style.opacity = opacity.toFixed(3);
      el.dataset.chromeVisible = progress < 0.5 ? 'true' : 'false';

      if (island) {
        island.style.pointerEvents = progress > 0.85 ? 'none' : 'auto';
      }
    };

    const scheduleTransform = (offset: number, transitionMs: number) => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = window.requestAnimationFrame(() => {
        applyTransform(offset, transitionMs);
        rafRef.current = null;
      });
    };

    lastScrollY.current = Math.max(0, window.scrollY);
    lastTime.current = performance.now();

    if (
      searchFocused ||
      captureOpen ||
      shareGuideOpen ||
      folderManagerOpen ||
      installPromptOpen ||
      lastScrollY.current <= 16
    ) {
      offsetRef.current = 0;
      scheduleTransform(0, 180);
    }

    const handleScroll = () => {
      const now = performance.now();
      const currentY = Math.max(0, window.scrollY);
      const dy = currentY - lastScrollY.current;
      const dt = Math.max(now - lastTime.current, 8);
      const instantSpeed = Math.abs(dy) / dt;

      velocityRef.current = velocityRef.current * 0.55 + instantSpeed * 0.45;
      if (dy > 0.5) lastDirRef.current = 'down';
      else if (dy < -0.5) lastDirRef.current = 'up';

      lastScrollY.current = currentY;
      lastTime.current = now;

      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }

      if (
        currentY <= 16 ||
        searchFocused ||
        captureOpen ||
        shareGuideOpen ||
        folderManagerOpen ||
        installPromptOpen
      ) {
        offsetRef.current = 0;
        scheduleTransform(0, 160);
        return;
      }

      const maxHide = getMaxHide();
      const speedFactor = 1 + Math.min(velocityRef.current * 0.45, 0.85);
      offsetRef.current = Math.max(
        0,
        Math.min(maxHide, offsetRef.current + dy * speedFactor)
      );

      const jumpMs =
        Math.abs(dy) > 45
          ? Math.round(Math.max(105, Math.min(240, 230 - velocityRef.current * 55)))
          : 0;
      scheduleTransform(offsetRef.current, jumpMs);

      settleTimerRef.current = window.setTimeout(() => {
        const currentMax = getMaxHide();
        if (offsetRef.current > 0 && offsetRef.current < currentMax) {
          const shouldReveal =
            lastDirRef.current === 'up' || offsetRef.current < currentMax * 0.45;
          const target = shouldReveal ? 0 : currentMax;
          const settleMs = Math.round(
            Math.max(105, Math.min(260, 250 - velocityRef.current * 70))
          );
          offsetRef.current = target;
          scheduleTransform(target, settleMs);
        }
        velocityRef.current = 0;
      }, 130);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, [searchFocused, captureOpen, shareGuideOpen, folderManagerOpen, installPromptOpen]);

  const clearShareSearchParams = () => {
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  const topicFolders = useMemo(
    () => extractTopicFolders(items, savedFolders),
    [items, savedFolders]
  );
  const topicNames = useMemo(() => topicFolders.map((t) => t.name), [topicFolders]);
  const visibleItems = useMemo(() => filterAndSortItems(items, filters), [items, filters]);

  const handleOpenManualSave = () => {
    setSharePayload(null);
    setCaptureOpen(true);
  };

  const handleSimulateShare = () => {
    const simulated = parseShareTargetSearch(
      '?share-target=1&title=Minimalist+Concrete+Lighting&text=Shared+from+YouTube+https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3Dm3design2026'
    );
    setSharePayload(simulated);
    setCaptureOpen(true);
  };

  const handleCloseCapture = () => {
    setCaptureOpen(false);
    setSharePayload(null);
    clearShareSearchParams();
  };

  const handleSaveItem = (data: {
    url: string;
    title: string;
    note: string;
    mediaType: MediaType;
    topic: string;
    platform: string;
    domain: string;
    coverImage?: string;
  }) => {
    const newItem: SavedItem = {
      id: `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      url: data.url,
      title: data.title,
      note: data.note || undefined,
      domain: data.domain,
      platform: data.platform,
      mediaType: data.mediaType,
      topic: data.topic,
      coverImage: data.coverImage,
      createdAt: new Date().toISOString(),
    };
    setItems((prev) => [newItem, ...prev]);
    setCaptureOpen(false);
    setSharePayload(null);
    clearShareSearchParams();
  };

  const handleChangeTopic = (id: string, topic: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, topic } : item))
    );
  };

  const handleDeleteItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleCreateFolder = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setSavedFolders((prev) => {
      if (prev.some((f) => f.toLowerCase() === clean.toLowerCase())) return prev;
      return [...prev, clean];
    });
  };

  const handleRenameFolder = (oldName: string, newName: string) => {
    const cleanNew = newName.trim();
    if (!cleanNew) return;
    const oldLower = oldName.toLowerCase();

    setItems((prev) =>
      prev.map((item) =>
        item.topic.trim().toLowerCase() === oldLower ? { ...item, topic: cleanNew } : item
      )
    );

    setSavedFolders((prev) => {
      const filtered = prev.filter((f) => f.toLowerCase() !== oldLower);
      if (filtered.some((f) => f.toLowerCase() === cleanNew.toLowerCase())) {
        return filtered;
      }
      return [...filtered, cleanNew];
    });

    if (filters.topic.toLowerCase() === oldLower) {
      setFilters((prev) => ({ ...prev, topic: cleanNew }));
    }
  };

  const handleDeleteFolder = (folderName: string, moveTarget: string | null) => {
    const targetLower = folderName.toLowerCase();

    if (moveTarget) {
      const cleanMove = moveTarget.trim() || 'General';
      setItems((prev) =>
        prev.map((item) =>
          item.topic.trim().toLowerCase() === targetLower
            ? { ...item, topic: cleanMove }
            : item
        )
      );
    } else {
      setItems((prev) =>
        prev.filter((item) => item.topic.trim().toLowerCase() !== targetLower)
      );
    }

    setSavedFolders((prev) => prev.filter((f) => f.toLowerCase() !== targetLower));

    if (filters.topic.toLowerCase() === targetLower) {
      setFilters((prev) => ({ ...prev, topic: 'all' }));
    }
  };

  const resetFilters = () => {
    setFilters({
      topic: 'all',
      mediaType: 'all',
      query: '',
    });
  };

  const hasActiveFilters =
    filters.topic !== 'all' ||
    filters.mediaType !== 'all' ||
    Boolean(filters.query.trim());

  return (
    <div className="relative min-h-screen artistic-canvas text-zinc-900 pb-12">
      {/* Subtle 4% Film-Grain Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 grain-overlay"
      />

      {/* Floating Obsidian Command Island (Scroll-Speed Coupled Reveal & Hide) */}
      <div
        ref={chromeRef}
        data-testid="top-chrome"
        data-chrome-visible="true"
        className="sticky top-0 z-30 pt-2.5 sm:pt-3.5 px-3 sm:px-6 lg:px-8 pointer-events-none will-change-transform"
      >
        <header
          ref={islandRef}
          className="pointer-events-auto relative overflow-hidden mx-auto max-w-6xl rounded-2xl md:rounded-[22px] border border-zinc-900/[0.16] island-vibrant-mesh backdrop-blur-2xl text-zinc-950 shadow-[0_20px_46px_-12px_rgba(24,24,27,0.26),0_4px_12px_-4px_rgba(24,24,27,0.1),inset_0_1px_0_rgba(255,255,255,0.72)]"
        >
          {/* Heavy Analog Monochrome Grain Layer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 island-grain"
          />

          <div className="relative z-10">
            {/* Top Row: Brand — Borderless Desktop Search — Minimal + Save */}
            <div className="flex h-11 md:h-12 items-center justify-between gap-4 md:gap-8 px-4 sm:px-5">
              <button
                type="button"
                onClick={resetFilters}
                aria-label="Stash board home"
                className="inline-flex items-center gap-2 font-serif-editorial text-lg md:text-xl font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0 hover:opacity-75 transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B4C7E] rounded-lg"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect width="24" height="24" rx="7" fill="#18181B" />
                  <path
                    d="M8 6.5C7.44772 6.5 7 6.94772 7 7.5V17.4L12 14.3L17 17.4V7.5C17 6.94772 16.5523 6.5 16 6.5H8Z"
                    fill="#F4D5C6"
                  />
                </svg>
                <span>Stash</span>
              </button>

              <div className="hidden md:flex items-center flex-1 max-w-md border-b border-zinc-900/[0.12] focus-within:border-zinc-900/40 transition-colors">
                <Search className="w-3.5 h-3.5 text-zinc-600 shrink-0 mr-2.5" aria-hidden="true" />
                <input
                  type="search"
                  value={filters.query}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  onChange={(e) => setFilters((prev) => ({ ...prev, query: e.target.value }))}
                  placeholder="Search your board..."
                  aria-label="Search saved board"
                  className="w-full h-8 bg-transparent text-sm text-zinc-950 placeholder:text-zinc-600/80 focus:outline-none"
                />
                {filters.query && (
                  <button
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, query: '' }))}
                    aria-label="Clear search"
                    className="p-1 text-zinc-600 hover:text-zinc-950 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleOpenManualSave}
                className="inline-flex items-center gap-1.5 h-8 rounded-xl bg-zinc-950 px-3 md:px-3.5 text-xs font-medium text-white hover:bg-zinc-800 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B4C7E]"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save</span>
              </button>
            </div>

            {/* Mobile Minimalist Inline Strip (no nested inner boxes) */}
            <div className="md:hidden flex items-center h-9 px-3.5 border-t border-zinc-900/[0.08]">
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-zinc-600 shrink-0" aria-hidden="true" />
                <input
                  type="search"
                  value={filters.query}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  onChange={(e) => setFilters((prev) => ({ ...prev, query: e.target.value }))}
                  placeholder="Search..."
                  aria-label="Search saved board"
                  className="w-full min-w-0 bg-transparent text-xs text-zinc-950 placeholder:text-zinc-600/80 focus:outline-none"
                />
                {filters.query && (
                  <button
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, query: '' }))}
                    aria-label="Clear search"
                    className="p-1 text-zinc-600 hover:text-zinc-950 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <span className="h-3.5 w-px bg-zinc-900/15 mx-2 shrink-0" aria-hidden="true" />

              <div className="flex items-center gap-1 shrink-0">
                <div className="relative flex items-center shrink-0 max-w-[100px]">
                  <Folder className="w-3 h-3 text-zinc-800 shrink-0 mr-1" aria-hidden="true" />
                  <select
                    aria-label="Filter by topic folder"
                    value={filters.topic}
                    onChange={(e) => setFilters((prev) => ({ ...prev, topic: e.target.value }))}
                    className="appearance-none bg-transparent pr-4 py-1 text-[11px] font-medium text-zinc-900 focus:outline-none cursor-pointer truncate max-w-[78px]"
                  >
                    <option value="all" className="bg-[#FAF8F4] text-zinc-900">
                      Topics ({items.length})
                    </option>
                    {topicFolders.map((folder) => (
                      <option key={folder.name} value={folder.name} className="bg-[#FAF8F4] text-zinc-900">
                        {folder.name} ({folder.count})
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 text-zinc-600"
                    aria-hidden="true"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setFolderManagerOpen(true)}
                  aria-label="Manage folders"
                  title="Manage folders"
                  className="h-8 w-8 flex items-center justify-center rounded-lg text-zinc-700 hover:text-zinc-950 hover:bg-zinc-950/[0.08] transition-colors shrink-0"
                >
                  <FolderCog className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <span className="h-3.5 w-px bg-zinc-900/15 mx-1.5 shrink-0" aria-hidden="true" />

              <div className="relative flex items-center shrink-0">
                <select
                  aria-label="Filter by content type"
                  value={filters.mediaType}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      mediaType: e.target.value as MediaType | 'all',
                    }))
                  }
                  className="appearance-none bg-transparent pl-0.5 pr-4 py-1 text-[11px] font-medium text-zinc-900 focus:outline-none cursor-pointer"
                >
                  {CONTENT_TYPES.map((ct) => (
                    <option key={ct.value} value={ct.value} className="bg-[#FAF8F4] text-zinc-900">
                      {ct.value === 'all' ? 'Types' : ct.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 text-zinc-600"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* Desktop Minimalist Filter Strip (no nested outer boxes) */}
            <div className="hidden md:flex items-center justify-between gap-4 px-5 h-9 border-t border-zinc-900/[0.12]">
              <div className="flex items-center gap-2.5">
                <div className="relative flex items-center">
                  <Folder className="w-3.5 h-3.5 text-zinc-900 shrink-0 mr-1.5" aria-hidden="true" />
                  <select
                    aria-label="Filter by topic folder"
                    value={filters.topic}
                    onChange={(e) => setFilters((prev) => ({ ...prev, topic: e.target.value }))}
                    className="appearance-none bg-transparent pr-5 py-1 text-xs font-semibold text-zinc-950 focus:outline-none cursor-pointer"
                  >
                    <option value="all" className="bg-[#FAF8F4] text-zinc-900">
                      All Topics ({items.length})
                    </option>
                    {topicFolders.map((folder) => (
                      <option key={folder.name} value={folder.name} className="bg-[#FAF8F4] text-zinc-900">
                        {folder.name} ({folder.count})
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-0.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-700"
                    aria-hidden="true"
                  />
                </div>

                <span className="h-3.5 w-px bg-zinc-900/15" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => setFolderManagerOpen(true)}
                  className="inline-flex items-center gap-1 h-6 rounded-lg px-2 text-xs font-medium text-zinc-800 hover:text-zinc-950 hover:bg-zinc-950/[0.07] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FolderCog className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Manage</span>
                </button>
              </div>

              <div
                className="flex items-center gap-1"
                role="group"
                aria-label="Filter by content type"
              >
                {CONTENT_TYPES.map((ct) => {
                  const active = filters.mediaType === ct.value;
                  return (
                    <button
                      key={ct.value}
                      type="button"
                      onClick={() => setFilters((prev) => ({ ...prev, mediaType: ct.value }))}
                      aria-pressed={active}
                      className={`h-6 rounded-lg px-2.5 text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        active
                          ? 'bg-zinc-950 text-white font-semibold shadow-xs'
                          : 'font-medium text-zinc-800 hover:text-zinc-950 hover:bg-zinc-950/[0.06]'
                      }`}
                    >
                      {ct.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </header>
      </div>

      {/* Main Pinterest-Style Masonry Board */}
      <main className="relative z-10 mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 pt-4 sm:pt-5">
        {visibleItems.length > 0 ? (
          <div
            data-testid="saved-items-grid"
            className="columns-2 md:columns-3 xl:columns-4 gap-3 sm:gap-4"
          >
            {visibleItems.map((item, index) => (
              <SavedItemCard
                key={item.id}
                item={item}
                topics={topicNames}
                isResolvingThumbnail={resolvingThumbIds.includes(item.id)}
                isPriority={index === 0}
                onChangeTopic={handleChangeTopic}
                onFilterByTopic={(topic) => setFilters((prev) => ({ ...prev, topic }))}
                onDelete={handleDeleteItem}
              />
            ))}
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border border-dashed border-zinc-900/15 bg-white/60 backdrop-blur-md px-6 py-14 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-900/[0.06] text-zinc-600">
              <Bookmark className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3.5 font-serif-editorial text-lg font-semibold text-zinc-900">
              Nothing on this view yet
            </h2>
            <p className="mt-1 text-sm text-zinc-500 max-w-sm mx-auto">
              Share a video, image, post, or article from any app and assign it a topic folder to pin it here.
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-[42px] rounded-xl border border-zinc-900/10 bg-white/80 px-4 text-sm font-medium text-zinc-700 hover:bg-white"
                >
                  Reset filters
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenManualSave}
                className="min-h-[42px] rounded-xl bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800"
              >
                Save Link
              </button>
            </div>
          </div>
        )}

        {/* Quiet Footer for PWA Install & Android Share Guide */}
        <footer className="mt-12 pt-5 border-t border-zinc-900/[0.07] grid grid-cols-1 md:grid-cols-3 items-center gap-3 text-xs text-zinc-500">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
            <PWAInstallButton pwaState={pwaInstall} />
            <button
              type="button"
              onClick={() => setShareGuideOpen(true)}
              className="underline underline-offset-4 decoration-zinc-300 hover:text-zinc-900 hover:decoration-zinc-900 transition-colors py-1"
            >
              Android Share Sheet setup
            </button>
          </div>

          <div className="text-center justify-self-center">
            <span>
              Made with <span aria-label="love">❤️</span> by{' '}
              <a
                href="https://jash.space/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-semibold text-[#2B4C7E] bg-[#2B4C7E]/[0.09] hover:bg-[#2B4C7E]/[0.16] px-1.5 py-0.5 rounded-md underline decoration-[#2B4C7E]/50 underline-offset-3 hover:text-[#1E375C] hover:decoration-[#1E375C] transition-colors"
              >
                <span>Jash</span>
                <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
              </a>
            </span>
          </div>

          <span className="text-center md:text-right">Stored privately on your device</span>
        </footer>
      </main>

      {/* Modals / Bottom Sheets (lazy-loaded on demand) */}
      <Suspense fallback={null}>
        {captureOpen && (
          <ShareCaptureModal
            isOpen={captureOpen}
            initialPayload={sharePayload}
            existingTopics={topicNames}
            activeTopicFilter={filters.topic}
            onClose={handleCloseCapture}
            onSave={handleSaveItem}
          />
        )}

        {folderManagerOpen && (
          <FolderManagerModal
            isOpen={folderManagerOpen}
            folders={topicFolders}
            activeTopic={filters.topic}
            onClose={() => setFolderManagerOpen(false)}
            onSelectFolder={(topic) => setFilters((prev) => ({ ...prev, topic }))}
            onCreateFolder={handleCreateFolder}
            onRenameFolder={handleRenameFolder}
            onDeleteFolder={handleDeleteFolder}
          />
        )}

        {shareGuideOpen && (
          <AndroidShareGuideModal
            isOpen={shareGuideOpen}
            onClose={() => setShareGuideOpen(false)}
            onSimulateShare={handleSimulateShare}
          />
        )}

        {installPromptOpen && !pwaInstall.isInstalled && (
          <InstallPromptModal
            isOpen={installPromptOpen && !pwaInstall.isInstalled}
            isInstallable={pwaInstall.isInstallable}
            isIOS={pwaInstall.isIOS}
            onInstall={pwaInstall.install}
            onDismiss={handleDismissInstallPrompt}
          />
        )}
      </Suspense>

      <OfflineIndicator />
    </div>
  );
}
