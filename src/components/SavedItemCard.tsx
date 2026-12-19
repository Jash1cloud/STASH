import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Folder,
  Image as ImageIcon,
  MoreHorizontal,
  Play,
  Trash2,
} from 'lucide-react';
import type { MediaType, SavedItem } from '../types/stash';
import { formatRelativeDate } from '../utils/shareParser';
import { getDirectThumbnailUrl } from '../utils/thumbnailResolver';

interface SavedItemCardProps {
  item: SavedItem;
  topics: string[];
  isResolvingThumbnail?: boolean;
  isPriority?: boolean;
  onChangeTopic: (id: string, topic: string) => void;
  onFilterByTopic: (topic: string) => void;
  onDelete: (id: string) => void;
}

const TYPE_LABELS: Record<MediaType, string> = {
  video: 'Video',
  image: 'Image',
  post: 'Post',
  article: 'Article',
  link: 'Link',
};

const TYPO_CARD_TINTS = [
  'bg-white/80',
  'bg-[#FBF8F3]/85',
  'bg-[#F5F6FA]/80',
];

const VISUAL_ASPECTS = ['aspect-[3/4]', 'aspect-[4/3]', 'aspect-square', 'aspect-[4/5]'];

function hashIndex(id: string, mod: number): number {
  let sum = 0;
  for (let i = 0; i < id.length; i++) {
    sum = (sum * 31 + id.charCodeAt(i)) >>> 0;
  }
  return sum % mod;
}

export const SavedItemCard: React.FC<SavedItemCardProps> = ({
  item,
  topics,
  isResolvingThumbnail = false,
  isPriority = false,
  onChangeTopic,
  onFilterByTopic,
  onDelete,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [customTopic, setCustomTopic] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  const isVisualType = item.mediaType === 'video' || item.mediaType === 'image';
  const effectiveCover = isVisualType
    ? item.coverImage || getDirectThumbnailUrl(item.url, item.mediaType)
    : null;

  useEffect(() => {
    setImgFailed(false);
  }, [effectiveCover]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const showImageFrame = Boolean(effectiveCover && !imgFailed);
  const showLoadingFrame = Boolean(!showImageFrame && isVisualType && isResolvingThumbnail && !imgFailed);
  const showVisualFrame = showImageFrame || showLoadingFrame;

  const isLocalAsset = Boolean(effectiveCover?.startsWith('/src/assets/'));
  const aspectClass = VISUAL_ASPECTS[hashIndex(item.id, VISUAL_ASPECTS.length)];
  const typoTint = TYPO_CARD_TINTS[hashIndex(item.id, TYPO_CARD_TINTS.length)];

  const handleMoveTopic = (nextTopic: string) => {
    const clean = nextTopic.trim();
    if (!clean) return;
    onChangeTopic(item.id, clean);
    setCustomTopic('');
    setMenuOpen(false);
  };

  return (
    <article
      data-testid="saved-item-card"
      className={`group relative break-inside-avoid mb-3 sm:mb-4 rounded-2xl border border-zinc-900/[0.08] backdrop-blur-md transition-all duration-200 hover:bg-white/95 hover:border-zinc-900/[0.15] hover:shadow-[0_10px_28px_-12px_rgba(24,24,27,0.14)] ${
        showVisualFrame ? 'bg-white/80' : typoTint
      }`}
    >
      {/* Real Source Thumbnail Frame (Videos & Images only; omits empty gradient if unavailable) */}
      {showImageFrame && effectiveCover && (
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          tabIndex={-1}
          aria-hidden="true"
          className={`relative block w-full overflow-hidden rounded-t-2xl border-b border-zinc-900/[0.06] bg-zinc-100 ${
            isLocalAsset ? aspectClass : ''
          }`}
        >
          <img
            src={effectiveCover}
            alt={item.title}
            width={item.mediaType === 'video' ? 320 : 400}
            height={item.mediaType === 'video' ? 180 : 300}
            loading={isPriority ? 'eager' : 'lazy'}
            fetchPriority={isPriority ? 'high' : 'auto'}
            decoding={isPriority ? 'sync' : 'async'}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] ${
              isLocalAsset ? 'h-full' : 'h-auto max-h-72 min-h-[104px]'
            }`}
          />
          {item.mediaType === 'video' && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-zinc-950/65 text-white backdrop-blur-sm"
            >
              <Play className="w-3.5 h-3.5 translate-x-[1px] fill-current" />
            </span>
          )}
        </a>
      )}

      {showLoadingFrame && (
        <div
          aria-hidden="true"
          className="aspect-video w-full rounded-t-2xl border-b border-zinc-900/[0.06] bg-zinc-200/70 animate-pulse"
        />
      )}

      {/* Card Body */}
      <div className={showVisualFrame ? 'p-3 sm:p-4' : 'p-4 sm:p-5'}>
        {/* Unboxed Editorial Metadata Line */}
        <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 min-w-0">
          {!showVisualFrame && item.mediaType === 'video' && (
            <Play className="w-3 h-3 text-[#2B4C7E] shrink-0" aria-hidden="true" />
          )}
          {!showVisualFrame && item.mediaType === 'image' && (
            <ImageIcon className="w-3 h-3 text-[#2B4C7E] shrink-0" aria-hidden="true" />
          )}
          <span className="font-medium text-zinc-700 truncate">{item.platform}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{TYPE_LABELS[item.mediaType]}</span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="shrink-0 hidden sm:inline">{formatRelativeDate(item.createdAt)}</span>
        </div>

        {/* Expressive Serif Headline */}
        <h3
          className={`mt-1.5 sm:mt-2 font-serif-editorial font-semibold leading-snug text-zinc-900 ${
            showVisualFrame
              ? 'text-[14px] sm:text-[16px]'
              : 'text-[15px] sm:text-[18px]'
          }`}
        >
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#2B4C7E] transition-colors inline-flex items-start gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B4C7E] rounded"
          >
            <span className="line-clamp-3">{item.title}</span>
            <ArrowUpRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 mt-1 shrink-0 text-zinc-400 group-hover:text-[#2B4C7E] transition-colors" />
          </a>
        </h3>

        <p className="mt-1 font-mono text-[10px] sm:text-[11px] text-zinc-400 truncate">
          {item.domain}
        </p>

        {item.note && (
          <p className="mt-2 text-xs sm:text-[13px] leading-relaxed text-zinc-600 line-clamp-3">
            {item.note}
          </p>
        )}

        {/* Quiet Footer: Topic Filter + Overflow Menu */}
        <div className="mt-3 pt-2 border-t border-zinc-900/[0.06] flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => onFilterByTopic(item.topic)}
            aria-label={`Filter board by topic ${item.topic}`}
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-[40px] -ml-1.5 px-1.5 rounded-lg text-[11px] font-medium text-zinc-700 hover:text-[#2B4C7E] hover:bg-zinc-900/[0.04] transition-colors min-w-0"
          >
            <Folder className="w-3 h-3 text-[#2B4C7E] shrink-0" aria-hidden="true" />
            <span className="truncate">{item.topic}</span>
          </button>

          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={`Options for '${item.title}'`}
              aria-expanded={menuOpen}
              className="min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-900 hover:bg-zinc-900/[0.05] md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B4C7E]"
              style={menuOpen ? { opacity: 1 } : undefined}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 bottom-10 z-30 w-44 sm:w-52 rounded-xl border border-zinc-900/10 bg-white/95 backdrop-blur-xl p-2 shadow-xl"
              >
                <p className="px-2 py-1 text-[11px] font-medium text-zinc-400">
                  Move to topic
                </p>
                <div className="max-h-32 overflow-y-auto space-y-0.5">
                  {topics.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="menuitem"
                      onClick={() => handleMoveTopic(t)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors truncate ${
                        t.toLowerCase() === item.topic.toLowerCase()
                          ? 'bg-zinc-900 text-white'
                          : 'text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleMoveTopic(customTopic);
                  }}
                  className="mt-1.5 pt-1.5 border-t border-zinc-100 flex items-center gap-1"
                >
                  <input
                    type="text"
                    value={customTopic}
                    onChange={(e) => setCustomTopic(e.target.value)}
                    placeholder="New topic..."
                    aria-label="Move to new topic"
                    className="min-w-0 flex-1 rounded-lg border border-zinc-200 px-2 py-1 text-xs text-zinc-900 focus:border-[#2B4C7E] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-zinc-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-zinc-800"
                  >
                    Set
                  </button>
                </form>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(item.id);
                  }}
                  className="mt-1.5 w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
