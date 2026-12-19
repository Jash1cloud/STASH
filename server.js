// server.ts
import express from "express";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

// lib/metadataExtractor.ts
var DESKTOP_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var SOCIAL_BOT_UA = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
var DISCORD_BOT_UA = "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)";
var JUNK_TITLES = [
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
  /^error$/i
];
function isBlockedOrPrivateHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || !host.includes(".")) {
    if (host === "localhost" || host === "::1") return true;
  }
  if (host === "localhost" || host === "0.0.0.0" || host === "::1" || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) {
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
function validatePublicHttpUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (isBlockedOrPrivateHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}
function decodeHtmlEntities(input) {
  return input.replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
    const code = parseInt(hex, 16);
    return Number.isFinite(code) ? String.fromCodePoint(code) : _;
  }).replace(/&#(\d+);/g, (_, dec) => {
    const code = parseInt(dec, 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : _;
  }).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&ndash;/g, "\u2013").replace(/&mdash;/g, "\u2014").replace(/&rsquo;/g, "\u2019").replace(/&lsquo;/g, "\u2018").replace(/&rdquo;/g, "\u201D").replace(/&ldquo;/g, "\u201C").replace(/&hellip;/g, "\u2026").replace(/\s+/g, " ").trim();
}
function cleanExtractedTitle(raw) {
  if (!raw || typeof raw !== "string") return null;
  const decoded = decodeHtmlEntities(raw.replace(/<[^>]+>/g, " ").trim());
  if (!decoded || decoded.length < 2) return null;
  if (JUNK_TITLES.some((re) => re.test(decoded))) return null;
  return decoded.slice(0, 180);
}
function isUsableImageUrl(candidate, baseUrl) {
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.startsWith("data:")) return null;
  try {
    const resolved = baseUrl ? new URL(trimmed, baseUrl).toString() : new URL(trimmed).toString();
    if (!/^https?:\/\//i.test(resolved)) return null;
    if (/\.ico(\?.*)?$/i.test(resolved) || /favicon/i.test(resolved)) return null;
    return resolved;
  } catch {
    return null;
  }
}
function getMetaTagContent(html, keys) {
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
function parseHtmlMetadata(html, finalUrl) {
  const rawTitle = getMetaTagContent(html, ["og:title", "twitter:title", "title"]) ?? html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? null;
  const rawImage = getMetaTagContent(html, [
    "og:image:secure_url",
    "og:image",
    "twitter:image:src",
    "twitter:image"
  ]);
  return {
    title: cleanExtractedTitle(rawTitle),
    coverImage: isUsableImageUrl(rawImage ? decodeHtmlEntities(rawImage) : null, finalUrl)
  };
}
async function fetchWithTimeout(url, init = {}, timeoutMs = 5500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      redirect: "follow"
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
async function fetchJson(url, timeoutMs = 5e3) {
  const res = await fetchWithTimeout(
    url,
    {
      headers: {
        Accept: "application/json",
        "User-Agent": DESKTOP_UA
      }
    },
    timeoutMs
  );
  if (!res || !res.ok) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}
async function fetchHtmlLimited(url, userAgent, timeoutMs = 5500) {
  const res = await fetchWithTimeout(
    url,
    {
      headers: {
        "User-Agent": userAgent,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9"
      }
    },
    timeoutMs
  );
  if (!res || !res.ok) return null;
  const contentType = res.headers.get("content-type") || "";
  if (contentType && !/html|xml|xhtml/i.test(contentType)) return null;
  try {
    const text = await res.text();
    return {
      html: text.slice(0, 2e6),
      finalUrl: res.url || url
    };
  } catch {
    return null;
  }
}
function extractYouTubeId(parsed) {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "youtu.be") {
    const id = parsed.pathname.split("/").filter(Boolean)[0];
    return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
  }
  if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
    const v = parsed.searchParams.get("v");
    if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length >= 2 && (parts[0] === "shorts" || parts[0] === "live" || parts[0] === "embed" || parts[0] === "v")) {
      return /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1]) ? parts[1] : null;
    }
  }
  return null;
}
async function extractRemoteMetadata(rawUrl) {
  const parsed = validatePublicHttpUrl(rawUrl);
  if (!parsed) {
    return { title: null, coverImage: null };
  }
  const normalizedUrl = parsed.toString();
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const parts = parsed.pathname.split("/").filter(Boolean);
  let title = null;
  let coverImage = null;
  const ytId = extractYouTubeId(parsed);
  if (ytId) {
    coverImage = `https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`;
    const yt = await fetchJson(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(normalizedUrl)}&format=json`
    );
    title = cleanExtractedTitle(yt?.title);
    if (title) return { title, coverImage };
  }
  if (host.includes("vimeo.com")) {
    const vimeo = await fetchJson(
      `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(normalizedUrl)}`
    );
    title = cleanExtractedTitle(vimeo?.title);
    coverImage = isUsableImageUrl(vimeo?.thumbnail_url);
    if (title || coverImage) return { title, coverImage };
  }
  if (host.includes("tiktok.com")) {
    const tiktok = await fetchJson(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(normalizedUrl)}`
    );
    title = cleanExtractedTitle(
      tiktok?.title || (tiktok?.author_name ? `${tiktok.author_name} on TikTok` : null)
    );
    coverImage = isUsableImageUrl(tiktok?.thumbnail_url);
    if (title || coverImage) return { title, coverImage };
  }
  if (host === "x.com" || host === "twitter.com" || host === "mobile.twitter.com") {
    const statusMatch = parsed.pathname.match(/^\/([^/]+)\/status\/(\d+)/);
    if (statusMatch) {
      const [, user, statusId] = statusMatch;
      const fx = await fetchJson(`https://api.fxtwitter.com/${encodeURIComponent(user)}/status/${encodeURIComponent(statusId)}`);
      if (fx?.tweet) {
        const author = fx.tweet.author?.screen_name ? `@${fx.tweet.author.screen_name}` : fx.tweet.author?.name || "";
        const body = fx.tweet.article?.title || fx.tweet.text || "";
        const combined = author && body ? `${author}: ${body}` : body || author;
        title = cleanExtractedTitle(combined);
        const mediaItem = fx.tweet.media?.all?.[0];
        coverImage = isUsableImageUrl(mediaItem?.thumbnail_url || mediaItem?.url);
        if (title || coverImage) return { title, coverImage };
      }
    }
    const xOembed = await fetchJson(
      `https://publish.twitter.com/oembed?url=${encodeURIComponent(normalizedUrl)}`
    );
    if (xOembed) {
      const pText = xOembed.html?.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1];
      const cleanedP = cleanExtractedTitle(pText);
      title = cleanExtractedTitle(
        xOembed.author_name && cleanedP ? `${xOembed.author_name}: ${cleanedP}` : cleanedP || (xOembed.author_name ? `${xOembed.author_name} on X` : null)
      );
      if (title) return { title, coverImage };
    }
  }
  if (host === "github.com" && parts.length === 2) {
    const [owner, repo] = parts;
    const gh = await fetchJson(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`
    );
    if (gh?.full_name) {
      title = cleanExtractedTitle(
        gh.description ? `${gh.full_name} \u2014 ${gh.description}` : gh.full_name
      );
    }
  }
  if (host.includes("reddit.com") || host === "redd.it") {
    const redditOembed = await fetchJson(
      `https://www.reddit.com/oembed?url=${encodeURIComponent(normalizedUrl)}`
    );
    if (redditOembed) {
      const anchorText = redditOembed.html?.match(/<a[^>]*>([\s\S]*?)<\/a>/i)?.[1];
      title = cleanExtractedTitle(redditOembed.title || anchorText);
    }
  }
  if (host === "open.spotify.com") {
    const sp = await fetchJson(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(normalizedUrl)}`
    );
    title = cleanExtractedTitle(sp?.title);
    coverImage = isUsableImageUrl(sp?.thumbnail_url);
    if (title || coverImage) return { title, coverImage };
  }
  if (host.includes("soundcloud.com")) {
    const sc = await fetchJson(
      `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(normalizedUrl)}`
    );
    title = cleanExtractedTitle(sc?.title);
    coverImage = isUsableImageUrl(sc?.thumbnail_url);
    if (title || coverImage) return { title, coverImage };
  }
  if (host.includes("pinterest.") && parts[0] === "pin") {
    const pinOembed = await fetchJson(
      `https://www.pinterest.com/oembed.json?url=${encodeURIComponent(normalizedUrl)}`
    );
    title = cleanExtractedTitle(pinOembed?.title);
    coverImage = isUsableImageUrl(pinOembed?.thumbnail_url);
    if (title && coverImage) return { title, coverImage };
  }
  if (host.includes("instagram.com")) {
    if ((parts[0] === "p" || parts[0] === "reel" || parts[0] === "tv") && parts[1]) {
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
  const preferSocialBot = host.includes("reddit.com") || host.includes("pinterest.") || host === "pin.it";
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
  if (!title) {
    const noembed = await fetchJson(
      `https://noembed.com/embed?url=${encodeURIComponent(normalizedUrl)}`
    );
    if (noembed && !noembed.error) {
      if (!title) title = cleanExtractedTitle(noembed.title);
      if (!coverImage) coverImage = isUsableImageUrl(noembed.thumbnail_url);
    }
  }
  return { title, coverImage };
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var COMPRESSIBLE_RE = /^(text\/|application\/(javascript|json|manifest\+json|xml)|image\/svg\+xml)/i;
function compressionMiddleware(req, res, next) {
  if (req.method === "HEAD") {
    next();
    return;
  }
  const acceptEncoding = req.headers["accept-encoding"];
  const header = Array.isArray(acceptEncoding) ? acceptEncoding.join(",") : acceptEncoding || "";
  const encoding = /\bbr\b/i.test(header) ? "br" : /\bgzip\b/i.test(header) ? "gzip" : null;
  if (!encoding) {
    next();
    return;
  }
  const originalWrite = res.write.bind(res);
  const originalEnd = res.end.bind(res);
  let compressor = null;
  let bypassed = false;
  const ensureCompressor = () => {
    if (bypassed) return false;
    if (compressor) return true;
    const existingEncoding = res.getHeader("Content-Encoding");
    const contentType = String(res.getHeader("Content-Type") || "");
    if (res.headersSent || existingEncoding || !COMPRESSIBLE_RE.test(contentType)) {
      bypassed = true;
      return false;
    }
    res.setHeader("Vary", "Accept-Encoding");
    res.setHeader("Content-Encoding", encoding);
    res.removeHeader("Content-Length");
    compressor = encoding === "br" ? zlib.createBrotliCompress({
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 }
    }) : zlib.createGzip({ level: 6 });
    compressor.on("data", (chunk) => {
      originalWrite(chunk);
    });
    compressor.on("drain", () => {
      res.emit("drain");
    });
    compressor.on("end", () => {
      originalEnd();
    });
    res.once("close", () => {
      if (compressor && !compressor.destroyed) {
        compressor.destroy();
      }
    });
    return true;
  };
  res.write = ((chunk, encOrCb, cb) => {
    if (ensureCompressor() && compressor) {
      if (typeof encOrCb === "function") {
        return compressor.write(chunk, encOrCb);
      }
      if (typeof encOrCb === "string") {
        return compressor.write(
          chunk,
          encOrCb,
          cb
        );
      }
      return compressor.write(chunk, cb);
    }
    return originalWrite(chunk, encOrCb, cb);
  });
  res.end = ((chunk, encOrCb, cb) => {
    if (ensureCompressor() && compressor) {
      if (chunk !== void 0 && chunk !== null && typeof chunk !== "function") {
        if (typeof encOrCb === "function") {
          compressor.end(chunk, encOrCb);
        } else if (typeof encOrCb === "string") {
          compressor.end(chunk, encOrCb, cb);
        } else {
          compressor.end(chunk, cb);
        }
      } else {
        compressor.end(typeof chunk === "function" ? chunk : void 0);
      }
      return res;
    }
    return originalEnd(chunk, encOrCb, cb);
  });
  next();
}
async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(compressionMiddleware);
  const httpServer = http.createServer(app);
  const port = Number(process.env.PORT) || 3e3;
  app.get("/api/metadata", async (req, res) => {
    const rawTarget = typeof req.query.url === "string" ? req.query.url : "";
    const validTarget = validatePublicHttpUrl(rawTarget);
    if (!validTarget) {
      res.status(400).json({ title: null, coverImage: null, error: "Invalid public URL" });
      return;
    }
    try {
      const metadata = await extractRemoteMetadata(validTarget.toString());
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.json(metadata);
    } catch {
      res.json({ title: null, coverImage: null });
    }
  });
  const isProd = process.env.NODE_ENV === "production" || path.basename(__filename) === "server.js";
  if (isProd) {
    const distDir = path.resolve(__dirname, "dist");
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const rel = path.relative(distDir, filePath).replace(/\\/g, "/");
          if (rel === "index.html" || rel === "sw.js" || rel.endsWith(".webmanifest")) {
            res.setHeader("Cache-Control", "no-cache");
          } else if (rel.startsWith("assets/") && !rel.startsWith("assets/aistudio/")) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          } else if (/\.(png|jpg|jpeg|webp|avif|svg|ico|woff2?)$/i.test(rel)) {
            res.setHeader("Cache-Control", "public, max-age=2592000, stale-while-revalidate=86400");
          }
        }
      })
    );
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") {
        next();
        return;
      }
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      const indexPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexPath)) {
        res.setHeader("Cache-Control", "no-cache");
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Build not found");
      }
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const hmrDisabled = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: { server: httpServer },
        watch: hmrDisabled ? null : {}
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  }
  httpServer.listen(port, "0.0.0.0", () => {
    console.log(`Stash server running on http://0.0.0.0:${port}`);
  });
}
void startServer();
