import type { MediaType } from '../types/stash';

export interface SourceMetadata {
  coverImage: string | null;
  title: string | null;
}

interface RawCachedMetadata {
  coverImage: string | null;
  title: string | null;
}

const DIRECT_IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|avif|svg)(\?.*)?$/i;
const GENERIC_TITLE_RE = /^.+ (?:save \([^)]+\)|— [a-z0-9.-]+\.[a-z]{2,})$/i;
const metadataCache = new Map<string, RawCachedMetadata>();

const JUNK_CLIENT_TITLES = [
  /^instagram$/i,
  /^login\s*[•·|-]\s*instagram$/i,
  /^sign\s*in/i,
  /^log\s*in/i,
  /^just a moment\.{0,3}$/i,
  /^attention required!/i,
  /^access denied$/i,
  /^403 forbidden$/i,
  /^404 not found$/i,
  /^x$/i,
  /^twitter$/i,
];

export function isGenericFallbackTitle(title: string | null | undefined): boolean {
  if (!title) return true;
  const trimmed = title.trim();
  if (!trimmed) return true;
  return GENERIC_TITLE_RE.test(trimmed);
}

export function extractYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const vParam = parsed.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{6,20}$/.test(vParam)) {
        return vParam;
      }

      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'embed' || parts[0] === 'v')
      ) {
        const id = parts[1];
        return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function getDirectThumbnailUrl(url: string, mediaType: MediaType): string | null {
  if (mediaType !== 'video' && mediaType !== 'image') {
    return null;
  }

  const ytId = extractYouTubeVideoId(url);
  if (ytId) {
    return `https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`;
  }

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

    if (DIRECT_IMAGE_EXT_RE.test(parsed.pathname + parsed.search)) {
      return parsed.toString();
    }

    if (host === 'imgur.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length === 1 && /^[a-zA-Z0-9]{5,10}$/.test(parts[0])) {
        return `https://i.imgur.com/${parts[0]}.jpg`;
      }
    }
  } catch {
    return null;
  }

  return null;
}

function isUsableImageUrl(candidate: unknown): candidate is string {
  if (typeof candidate !== 'string') return false;
  const trimmed = candidate.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/\.ico(\?.*)?$/i.test(trimmed) || /favicon/i.test(trimmed)) return false;
  return true;
}

function cleanClientTitle(candidate: unknown): string | null {
  if (typeof candidate !== 'string') return null;
  const cleaned = candidate.replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned.length < 2) return null;
  if (JUNK_CLIENT_TITLES.some((re) => re.test(cleaned))) return null;
  return cleaned.slice(0, 180);
}

async function fetchJsonWithTimeout<T>(
  endpoint: string,
  signal?: AbortSignal,
  timeoutMs: number = 6000
): Promise<T | null> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

function formatResult(
  raw: RawCachedMetadata,
  url: string,
  mediaType: MediaType
): SourceMetadata {
  const isVisual = mediaType === 'video' || mediaType === 'image';
  const directThumb = isVisual ? getDirectThumbnailUrl(url, mediaType) : null;
  return {
    title: raw.title,
    coverImage: isVisual ? directThumb || raw.coverImage : null,
  };
}

export async function resolveSourceMetadata(
  url: string,
  mediaType: MediaType,
  signal?: AbortSignal
): Promise<SourceMetadata> {
  const cached = metadataCache.get(url);
  if (cached) {
    return formatResult(cached, url, mediaType);
  }

  let resolvedThumb: string | null = getDirectThumbnailUrl(url, mediaType);
  let resolvedTitle: string | null = null;

  // 1. Primary universal resolver via same-origin /api/metadata (handles all platforms + OG tags without CORS limits)
  let serverHandled = false;
  if (typeof window !== 'undefined') {
    const serverData = await fetchJsonWithTimeout<{
      title?: string | null;
      coverImage?: string | null;
    }>(`/api/metadata?url=${encodeURIComponent(url)}`, signal, 7000);

    if (serverData) {
      serverHandled = true;
      const cleanTitle = cleanClientTitle(serverData.title);
      if (cleanTitle) resolvedTitle = cleanTitle;
      if (!resolvedThumb && isUsableImageUrl(serverData.coverImage)) {
        resolvedThumb = serverData.coverImage;
      }
    }
  }

  // 2. Client-side CORS-friendly fallbacks (if /api/metadata was unavailable or returned partial data)
  if (!resolvedTitle || (!resolvedThumb && (mediaType === 'video' || mediaType === 'image'))) {
    let domain = '';
    let pathname = '';
    try {
      const parsed = new URL(url);
      domain = parsed.hostname.toLowerCase().replace(/^www\./, '');
      pathname = parsed.pathname;
    } catch {
      domain = '';
    }

    const ytId = extractYouTubeVideoId(url);
    if (ytId && !resolvedTitle) {
      const ytData = await fetchJsonWithTimeout<{ title?: string; thumbnail_url?: string }>(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
        signal
      );
      resolvedTitle = cleanClientTitle(ytData?.title) || resolvedTitle;
      if (!resolvedThumb && isUsableImageUrl(ytData?.thumbnail_url)) {
        resolvedThumb = ytData.thumbnail_url;
      }
    } else if (domain.includes('vimeo.com') && (!resolvedTitle || !resolvedThumb)) {
      const vimeoData = await fetchJsonWithTimeout<{ title?: string; thumbnail_url?: string }>(
        `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(url)}`,
        signal
      );
      resolvedTitle = cleanClientTitle(vimeoData?.title) || resolvedTitle;
      if (!resolvedThumb && isUsableImageUrl(vimeoData?.thumbnail_url)) {
        resolvedThumb = vimeoData.thumbnail_url;
      }
    } else if (
      (domain === 'x.com' || domain === 'twitter.com' || domain === 'mobile.twitter.com') &&
      !resolvedTitle
    ) {
      const statusMatch = pathname.match(/^\/([^/]+)\/status\/(\d+)/);
      if (statusMatch) {
        const [, user, statusId] = statusMatch;
        const fxData = await fetchJsonWithTimeout<{
          tweet?: {
            text?: string;
            author?: { screen_name?: string; name?: string };
            article?: { title?: string };
            media?: { all?: { thumbnail_url?: string; url?: string }[] };
          };
        }>(
          `https://api.fxtwitter.com/${encodeURIComponent(user)}/status/${encodeURIComponent(statusId)}`,
          signal
        );
        if (fxData?.tweet) {
          const author = fxData.tweet.author?.screen_name
            ? `@${fxData.tweet.author.screen_name}`
            : fxData.tweet.author?.name || '';
          const body = fxData.tweet.article?.title || fxData.tweet.text || '';
          resolvedTitle =
            cleanClientTitle(author && body ? `${author}: ${body}` : body || author) ||
            resolvedTitle;
          const m = fxData.tweet.media?.all?.[0];
          if (!resolvedThumb && isUsableImageUrl(m?.thumbnail_url || m?.url)) {
            resolvedThumb = (m?.thumbnail_url || m?.url) ?? null;
          }
        }
      }
    } else if (domain === 'github.com' && !resolvedTitle) {
      const parts = pathname.split('/').filter(Boolean);
      if (parts.length === 2) {
        const ghData = await fetchJsonWithTimeout<{ full_name?: string; description?: string }>(
          `https://api.github.com/repos/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}`,
          signal
        );
        if (ghData?.full_name) {
          resolvedTitle =
            cleanClientTitle(
              ghData.description ? `${ghData.full_name} — ${ghData.description}` : ghData.full_name
            ) || resolvedTitle;
        }
      }
    } else if (domain.endsWith('wikipedia.org') && !resolvedTitle) {
      const wikiMatch = pathname.match(/^\/wiki\/([^/]+)/);
      if (wikiMatch) {
        const wikiData = await fetchJsonWithTimeout<{ title?: string; thumbnail?: { source?: string } }>(
          `https://${domain}/api/rest_v1/page/summary/${encodeURIComponent(decodeURIComponent(wikiMatch[1]))}`,
          signal
        );
        resolvedTitle = cleanClientTitle(wikiData?.title) || resolvedTitle;
        if (!resolvedThumb && isUsableImageUrl(wikiData?.thumbnail?.source)) {
          resolvedThumb = wikiData.thumbnail.source;
        }
      }
    }

    if (!resolvedTitle && !serverHandled) {
      const noembedData = await fetchJsonWithTimeout<{
        title?: string;
        thumbnail_url?: string;
        error?: string;
      }>(`https://noembed.com/embed?url=${encodeURIComponent(url)}`, signal);
      if (noembedData && !noembedData.error) {
        resolvedTitle = cleanClientTitle(noembedData.title) || resolvedTitle;
        if (!resolvedThumb && isUsableImageUrl(noembedData.thumbnail_url)) {
          resolvedThumb = noembedData.thumbnail_url;
        }
      }
    }

    if (!resolvedTitle && !serverHandled) {
      const microlinkData = await fetchJsonWithTimeout<{
        status?: string;
        data?: {
          title?: string;
          image?: { url?: string } | null;
        };
      }>(`https://api.microlink.io/?url=${encodeURIComponent(url)}`, signal, 6500);

      if (microlinkData?.status === 'success' && microlinkData.data) {
        resolvedTitle = cleanClientTitle(microlinkData.data.title) || resolvedTitle;
        if (!resolvedThumb && isUsableImageUrl(microlinkData.data.image?.url)) {
          resolvedThumb = microlinkData.data.image.url;
        }
      }
    }
  }

  const raw: RawCachedMetadata = {
    coverImage: resolvedThumb,
    title: resolvedTitle,
  };
  if (raw.title || raw.coverImage) {
    metadataCache.set(url, raw);
  }
  return formatResult(raw, url, mediaType);
}
