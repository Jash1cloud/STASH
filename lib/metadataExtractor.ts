export interface ExtractedMetadata {
  title: string | null;
  coverImage: string | null;
}

const DESKTOP_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const SOCIAL_BOT_UA =
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
const DISCORD_BOT_UA =
  'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)';

const JUNK_TITLES = [
  /^instagram$/i,
  /^login\s*[•·|-]\s*instagram$/i,
  /^sign\s*in/i,
  /^log\s*in/i,
  /^just a moment\.{0,3}$/i,
  /^attention required!/i,
  /^access denied$/i,
  /^403 forbidden$/i,
  /^404 not found$/i,
  /^page not found$/i,
  /^robot or human\??$/i,
  /^verify you are human/i,
  /^checking search engine crawler/i,
  /^reddit\s*[•·|-]\s*dive into anything$/i,
  /^next stop:\s*pinterest!?$/i,
  /^x$/i,
  /^twitter$/i,
  /^error$/i,
];

export function isBlockedOrPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || !host.includes('.')) {
    if (host === 'localhost' || host === '::1') return true;
  }
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  if (/^127\./.test(host)) return true;
  if (/^10\./.test(host)) return true;
  if (/^192\.168\./.test(host)) return true;
  if (/^169\.254\./.test(host)) return true;
  const match172 = host.match(/^172\.(\d+)\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (/^(fc|fd|fe80)/i.test(host)) return true;
  return false;
}

export function validatePublicHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (isBlockedOrPrivateHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&rdquo;/g, '”')
    .replace(/&ldquo;/g, '“')
    .replace(/&hellip;/g, '…')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanExtractedTitle(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const decoded = decodeHtmlEntities(raw.replace(/<[^>]+>/g, ' ').trim());
  if (!decoded || decoded.length < 2) return null;
  if (JUNK_TITLES.some((re) => re.test(decoded))) return null;
  return decoded.slice(0, 180);
}

export function isUsableImageUrl(candidate: unknown, baseUrl?: string): string | null {
  if (typeof candidate !== 'string') return null;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.startsWith('data:')) return null;
  try {
    const resolved = baseUrl ? new URL(trimmed, baseUrl).toString() : new URL(trimmed).toString();
    if (!/^https?:\/\//i.test(resolved)) return null;
    if (/\.ico(\?.*)?$/i.test(resolved) || /favicon/i.test(resolved)) return null;
    return resolved;
  } catch {
    return null;
  }
}

function getMetaTagContent(html: string, keys: string[]): string | null {
  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const key of keys) {
    const target = key.toLowerCase();
    for (const tag of metaTags) {
      const propMatch = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i);
      if (!propMatch || propMatch[1].toLowerCase() !== target) continue;
      const contentMatch = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const value = contentMatch?.[1] ?? contentMatch?.[2];
      if (value && value.trim()) {
        return value.trim();
      }
    }
  }
  return null;
}

export function parseHtmlMetadata(html: string, finalUrl: string): ExtractedMetadata {
  const rawTitle =
    getMetaTagContent(html, ['og:title', 'twitter:title', 'title']) ??
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ??
    null;

  const rawImage = getMetaTagContent(html, [
    'og:image:secure_url',
    'og:image',
    'twitter:image:src',
    'twitter:image',
  ]);

  return {
    title: cleanExtractedTitle(rawTitle),
    coverImage: isUsableImageUrl(rawImage ? decodeHtmlEntities(rawImage) : null, finalUrl),
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = 5500
): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      redirect: 'follow',
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson<T>(url: string, timeoutMs: number = 5000): Promise<T | null> {
  const res = await fetchWithTimeout(
    url,
    {
      headers: {
        Accept: 'application/json',
        'User-Agent': DESKTOP_UA,
      },
    },
    timeoutMs
  );
  if (!res || !res.ok) return null;
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchHtmlLimited(
  url: string,
  userAgent: string,
  timeoutMs: number = 5500
): Promise<{ html: string; finalUrl: string } | null> {
  const res = await fetchWithTimeout(
    url,
    {
      headers: {
        'User-Agent': userAgent,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    },
    timeoutMs
  );
  if (!res || !res.ok) return null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType && !/html|xml|xhtml/i.test(contentType)) return null;
  try {
    const text = await res.text();
    return {
      html: text.slice(0, 2_000_000),
      finalUrl: res.url || url,
    };
  } catch {
    return null;
  }
}

function extractYouTubeId(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0];
    return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    const v = parsed.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (
      parts.length >= 2 &&
      (parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'embed' || parts[0] === 'v')
    ) {
      return /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1]) ? parts[1] : null;
    }
  }
  return null;
}

export async function extractRemoteMetadata(rawUrl: string): Promise<ExtractedMetadata> {
  const parsed = validatePublicHttpUrl(rawUrl);
  if (!parsed) {
    return { title: null, coverImage: null };
  }

  const normalizedUrl = parsed.toString();
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const parts = parsed.pathname.split('/').filter(Boolean);

  let title: string | null = null;
  let coverImage: string | null = null;

  // 1. YouTube
  const ytId = extractYouTubeId(parsed);
  if (ytId) {
    coverImage = `https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`;
    const yt = await fetchJson<{ title?: string }>(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(normalizedUrl)}&format=json`
    );
    title = cleanExtractedTitle(yt?.title);
    if (title) return { title, coverImage };
  }

  // 2. Vimeo
  if (host.includes('vimeo.com')) {
    const vimeo = await fetchJson<{ title?: string; thumbnail_url?: string }>(
      `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(normalizedUrl)}`
    );
    title = cleanExtractedTitle(vimeo?.title);
    coverImage = isUsableImageUrl(vimeo?.thumbnail_url);
    if (title || coverImage) return { title, coverImage };
  }

  // 3. TikTok
  if (host.includes('tiktok.com')) {
    const tiktok = await fetchJson<{ title?: string; author_name?: string; thumbnail_url?: string }>(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(normalizedUrl)}`
    );
    title = cleanExtractedTitle(
      tiktok?.title || (tiktok?.author_name ? `${tiktok.author_name} on TikTok` : null)
    );
    coverImage = isUsableImageUrl(tiktok?.thumbnail_url);
    if (title || coverImage) return { title, coverImage };
  }

  // 4. X / Twitter
  if (host === 'x.com' || host === 'twitter.com' || host === 'mobile.twitter.com') {
    const statusMatch = parsed.pathname.match(/^\/([^/]+)\/status\/(\d+)/);
    if (statusMatch) {
      const [, user, statusId] = statusMatch;
      const fx = await fetchJson<{
        tweet?: {
          text?: string;
          author?: { name?: string; screen_name?: string };
          article?: { title?: string };
          media?: { all?: { thumbnail_url?: string; url?: string }[] };
        };
      }>(`https://api.fxtwitter.com/${encodeURIComponent(user)}/status/${encodeURIComponent(statusId)}`);

      if (fx?.tweet) {
        const author = fx.tweet.author?.screen_name
          ? `@${fx.tweet.author.screen_name}`
          : fx.tweet.author?.name || '';
        const body = fx.tweet.article?.title || fx.tweet.text || '';
        const combined = author && body ? `${author}: ${body}` : body || author;
        title = cleanExtractedTitle(combined);
        const mediaItem = fx.tweet.media?.all?.[0];
        coverImage = isUsableImageUrl(mediaItem?.thumbnail_url || mediaItem?.url);
        if (title || coverImage) return { title, coverImage };
      }
    }

    const xOembed = await fetchJson<{ author_name?: string; html?: string }>(
      `https://publish.twitter.com/oembed?url=${encodeURIComponent(normalizedUrl)}`
    );
    if (xOembed) {
      const pText = xOembed.html?.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1];
      const cleanedP = cleanExtractedTitle(pText);
      title = cleanExtractedTitle(
        xOembed.author_name && cleanedP
          ? `${xOembed.author_name}: ${cleanedP}`
          : cleanedP || (xOembed.author_name ? `${xOembed.author_name} on X` : null)
      );
      if (title) return { title, coverImage };
    }
  }

  // 5. GitHub repositories
  if (host === 'github.com' && parts.length === 2) {
    const [owner, repo] = parts;
    const gh = await fetchJson<{ full_name?: string; description?: string }>(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`
    );
    if (gh?.full_name) {
      title = cleanExtractedTitle(
        gh.description ? `${gh.full_name} — ${gh.description}` : gh.full_name
      );
    }
  }

  // 6. Reddit oEmbed + OG fallback
  if (host.includes('reddit.com') || host === 'redd.it') {
    const redditOembed = await fetchJson<{ title?: string; html?: string; author_name?: string }>(
      `https://www.reddit.com/oembed?url=${encodeURIComponent(normalizedUrl)}`
    );
    if (redditOembed) {
      const anchorText = redditOembed.html?.match(/<a[^>]*>([\s\S]*?)<\/a>/i)?.[1];
      title = cleanExtractedTitle(redditOembed.title || anchorText);
    }
  }

  // 7. Spotify / SoundCloud
  if (host === 'open.spotify.com') {
    const sp = await fetchJson<{ title?: string; thumbnail_url?: string }>(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(normalizedUrl)}`
    );
    title = cleanExtractedTitle(sp?.title);
    coverImage = isUsableImageUrl(sp?.thumbnail_url);
    if (title || coverImage) return { title, coverImage };
  }
  if (host.includes('soundcloud.com')) {
    const sc = await fetchJson<{ title?: string; thumbnail_url?: string }>(
      `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(normalizedUrl)}`
    );
    title = cleanExtractedTitle(sc?.title);
    coverImage = isUsableImageUrl(sc?.thumbnail_url);
    if (title || coverImage) return { title, coverImage };
  }

  // 8. Pinterest oEmbed (keep thumbnail if useful, fall through to HTML og:title if title is generic)
  if (host.includes('pinterest.') && parts[0] === 'pin') {
    const pinOembed = await fetchJson<{ title?: string; thumbnail_url?: string }>(
      `https://www.pinterest.com/oembed.json?url=${encodeURIComponent(normalizedUrl)}`
    );
    title = cleanExtractedTitle(pinOembed?.title);
    coverImage = isUsableImageUrl(pinOembed?.thumbnail_url);
    if (title && coverImage) return { title, coverImage };
  }

  // 9. Instagram specialized checks (Discordbot OG + embed caption)
  if (host.includes('instagram.com')) {
    if ((parts[0] === 'p' || parts[0] === 'reel' || parts[0] === 'tv') && parts[1]) {
      const embedUrl = `https://www.instagram.com/${parts[0]}/${encodeURIComponent(parts[1])}/embed/captioned/`;
      const embedPage = await fetchHtmlLimited(embedUrl, DESKTOP_UA, 4500);
      if (embedPage) {
        const capRaw = embedPage.html.match(
          /class="Caption"[^>]*>([\s\S]{0,1200}?)<div class="CaptionComments"/i
        )?.[1] || embedPage.html.match(/class="Caption"[^>]*>([\s\S]{0,1200}?)<\/div>/i)?.[1];
        const username = embedPage.html.match(/class="UsernameText"[^>]*>([^<]+)</i)?.[1];
        const cleanCap = cleanExtractedTitle(capRaw);
        const igThumb = embedPage.html.match(/class="EmbeddedMediaImage"[^>]*src="([^"]+)"/i)?.[1];
        if (cleanCap) {
          title = username ? cleanExtractedTitle(`@${username}: ${cleanCap}`) : cleanCap;
        } else if (username) {
          title = cleanExtractedTitle(`Instagram post by @${username}`);
        }
        if (!coverImage && igThumb) {
          coverImage = isUsableImageUrl(decodeHtmlEntities(igThumb), embedUrl);
        }
      }
    }

    if (!title || !coverImage) {
      const igDiscord = await fetchHtmlLimited(normalizedUrl, DISCORD_BOT_UA, 4500);
      if (igDiscord) {
        const parsedIg = parseHtmlMetadata(igDiscord.html, igDiscord.finalUrl);
        if (!title && parsedIg.title) title = parsedIg.title;
        if (!coverImage && parsedIg.coverImage) coverImage = parsedIg.coverImage;
      }
    }

    if (title || coverImage) {
      return { title, coverImage };
    }
  }

  // 10. Universal HTML OpenGraph / Twitter / <title> scrape
  const preferSocialBot = host.includes('reddit.com') || host.includes('pinterest.') || host === 'pin.it';
  const primaryUa = preferSocialBot ? SOCIAL_BOT_UA : DESKTOP_UA;
  const secondaryUa = preferSocialBot ? DESKTOP_UA : SOCIAL_BOT_UA;

  const firstAttempt = await fetchHtmlLimited(normalizedUrl, primaryUa);
  if (firstAttempt) {
    const meta = parseHtmlMetadata(firstAttempt.html, firstAttempt.finalUrl);
    if (!title && meta.title) title = meta.title;
    if (!coverImage && meta.coverImage) coverImage = meta.coverImage;
  }

  if (!title) {
    const secondAttempt = await fetchHtmlLimited(normalizedUrl, secondaryUa);
    if (secondAttempt) {
      const meta = parseHtmlMetadata(secondAttempt.html, secondAttempt.finalUrl);
      if (!title && meta.title) title = meta.title;
      if (!coverImage && meta.coverImage) coverImage = meta.coverImage;
    }
  }

  // 11. Universal noembed fallback
  if (!title) {
    const noembed = await fetchJson<{ title?: string; thumbnail_url?: string; error?: string }>(
      `https://noembed.com/embed?url=${encodeURIComponent(normalizedUrl)}`
    );
    if (noembed && !noembed.error) {
      if (!title) title = cleanExtractedTitle(noembed.title);
      if (!coverImage) coverImage = isUsableImageUrl(noembed.thumbnail_url);
    }
  }

  return { title, coverImage };
}
