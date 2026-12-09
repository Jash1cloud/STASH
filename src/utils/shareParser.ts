import type { FilterState, MediaType, SavedItem, SharePayload, TopicFolder } from '../types/stash';

const URL_REGEX = /https?:\/\/[^\s<>"')\]}]+/i;

export function extractFirstUrl(raw: string | null | undefined): string {
  if (!raw) return '';
  const match = raw.trim().match(URL_REGEX);
  return match ? match[0].replace(/[.,;:!?]+$/, '') : '';
}

export function normalizeUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractDomain(url: string): string {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return hostname.replace(/^www\./, '');
  } catch {
    return 'web';
  }
}

export function detectPlatformAndType(url: string): { platform: string; mediaType: MediaType } {
  const domain = extractDomain(url);
  const lowerUrl = url.toLowerCase();

  if (
    /\.(png|jpe?g|webp|gif|avif|svg)(\?.*)?$/i.test(lowerUrl) ||
    domain.includes('pinterest.') ||
    domain === 'pin.it' ||
    domain.includes('unsplash.com') ||
    domain.includes('imgur.com') ||
    domain.includes('dribbble.com') ||
    domain.includes('behance.net') ||
    domain.includes('cosmos.so') ||
    domain.includes('are.na')
  ) {
    const platform = domain.includes('pinterest') || domain === 'pin.it'
      ? 'Pinterest'
      : domain.includes('unsplash')
        ? 'Unsplash'
        : domain.includes('dribbble')
          ? 'Dribbble'
          : domain.includes('behance')
            ? 'Behance'
            : domain.includes('cosmos')
              ? 'Cosmos'
              : formatDomainName(domain);
    return { platform, mediaType: 'image' };
  }

  if (domain.includes('youtube.com') || domain === 'youtu.be') {
    return { platform: 'YouTube', mediaType: 'video' };
  }
  if (domain.includes('vimeo.com') || domain.includes('twitch.tv')) {
    return { platform: domain.includes('vimeo') ? 'Vimeo' : 'Twitch', mediaType: 'video' };
  }
  if (domain.includes('tiktok.com')) {
    return { platform: 'TikTok', mediaType: 'video' };
  }
  if (domain.includes('instagram.com')) {
    return {
      platform: 'Instagram',
      mediaType: lowerUrl.includes('/reel/') ? 'video' : 'image',
    };
  }
  if (domain === 'x.com' || domain.includes('twitter.com')) {
    return { platform: 'X', mediaType: 'post' };
  }
  if (domain.includes('threads.net') || domain.includes('bsky.app') || domain.includes('mastodon')) {
    const platform = domain.includes('threads')
      ? 'Threads'
      : domain.includes('bsky')
        ? 'Bluesky'
        : 'Mastodon';
    return { platform, mediaType: 'post' };
  }
  if (domain.includes('reddit.com') || domain === 'redd.it') {
    return { platform: 'Reddit', mediaType: 'post' };
  }
  if (domain.includes('linkedin.com')) {
    return { platform: 'LinkedIn', mediaType: 'post' };
  }
  if (domain.includes('substack.com')) {
    return { platform: 'Substack', mediaType: 'article' };
  }
  if (domain.includes('medium.com')) {
    return { platform: 'Medium', mediaType: 'article' };
  }
  if (domain.includes('nytimes.com') || domain.includes('theverge.com') || domain.includes('arstechnica.com')) {
    return { platform: formatDomainName(domain), mediaType: 'article' };
  }
  if (domain.includes('github.com')) {
    return { platform: 'GitHub', mediaType: 'link' };
  }
  if (lowerUrl.includes('/blog') || lowerUrl.includes('/article') || lowerUrl.includes('/post/')) {
    return { platform: formatDomainName(domain), mediaType: 'article' };
  }

  return { platform: formatDomainName(domain), mediaType: 'link' };
}

function formatDomainName(domain: string): string {
  const root = domain.split('.')[0] || domain;
  return root.charAt(0).toUpperCase() + root.slice(1);
}

export function parseShareTargetSearch(search: string): SharePayload | null {
  const params = new URLSearchParams(search);
  const rawUrl = params.get('url') || '';
  const rawText = params.get('text') || '';
  const rawTitle = params.get('title') || '';
  const isShareTarget = params.get('share-target') === '1';

  const foundUrl = extractFirstUrl(rawUrl) || extractFirstUrl(rawText);
  if (!foundUrl && !isShareTarget) {
    return null;
  }

  const normalized = foundUrl ? normalizeUrl(foundUrl) || foundUrl : '';
  const domain = normalized ? extractDomain(normalized) : 'web';
  const { platform, mediaType } = normalized
    ? detectPlatformAndType(normalized)
    : { platform: 'Shared Note', mediaType: 'link' as MediaType };

  const cleanedText = rawText.replace(foundUrl, '').trim();
  const title = rawTitle.trim() || cleanedText || (normalized ? `${platform} save (${domain})` : '');

  return {
    url: normalized,
    title: title.slice(0, 160),
    note: rawTitle.trim() && cleanedText && cleanedText !== rawTitle.trim() ? cleanedText : '',
    mediaType,
    platform,
    domain,
  };
}

export function extractTopicFolders(
  items: SavedItem[],
  extraFolders: string[] = []
): TopicFolder[] {
  const counts = new Map<string, { display: string; count: number }>();
  for (const item of items) {
    const clean = item.topic.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { display: clean, count: 1 });
    }
  }
  for (const folder of extraFolders) {
    const clean = folder.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!counts.has(key)) {
      counts.set(key, { display: clean, count: 0 });
    }
  }
  return Array.from(counts.values())
    .map((entry) => ({ name: entry.display, count: entry.count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function filterAndSortItems(items: SavedItem[], filters: FilterState): SavedItem[] {
  const query = filters.query.trim().toLowerCase();
  const targetTopic = filters.topic.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (targetTopic !== 'all' && item.topic.trim().toLowerCase() !== targetTopic) {
      return false;
    }
    if (filters.mediaType !== 'all' && item.mediaType !== filters.mediaType) {
      return false;
    }
    if (query) {
      const haystack = `${item.title} ${item.topic} ${item.domain} ${item.platform} ${item.note ?? ''}`.toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });

  return filtered.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function formatRelativeDate(isoDate: string, nowMs: number = Date.now()): string {
  const diffMs = nowMs - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
