import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { extractRemoteMetadata, validatePublicHttpUrl } from './lib/metadataExtractor.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const COMPRESSIBLE_RE =
  /^(text\/|application\/(javascript|json|manifest\+json|xml)|image\/svg\+xml)/i;

function compressionMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  if (req.method === 'HEAD') {
    next();
    return;
  }

  const acceptEncoding = req.headers['accept-encoding'];
  const header = Array.isArray(acceptEncoding) ? acceptEncoding.join(',') : acceptEncoding || '';
  const encoding = /\bbr\b/i.test(header)
    ? 'br'
    : /\bgzip\b/i.test(header)
      ? 'gzip'
      : null;

  if (!encoding) {
    next();
    return;
  }

  const originalWrite = res.write.bind(res);
  const originalEnd = res.end.bind(res);
  let compressor: zlib.BrotliCompress | zlib.Gzip | null = null;
  let bypassed = false;

  const ensureCompressor = (): boolean => {
    if (bypassed) return false;
    if (compressor) return true;

    const existingEncoding = res.getHeader('Content-Encoding');
    const contentType = String(res.getHeader('Content-Type') || '');
    if (res.headersSent || existingEncoding || !COMPRESSIBLE_RE.test(contentType)) {
      bypassed = true;
      return false;
    }

    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Encoding', encoding);
    res.removeHeader('Content-Length');

    compressor =
      encoding === 'br'
        ? zlib.createBrotliCompress({
            params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
          })
        : zlib.createGzip({ level: 6 });

    compressor.on('data', (chunk) => {
      originalWrite(chunk);
    });
    compressor.on('drain', () => {
      res.emit('drain');
    });
    compressor.on('end', () => {
      originalEnd();
    });
    res.once('close', () => {
      if (compressor && !compressor.destroyed) {
        compressor.destroy();
      }
    });
    return true;
  };

  res.write = ((chunk: unknown, encOrCb?: unknown, cb?: unknown) => {
    if (ensureCompressor() && compressor) {
      if (typeof encOrCb === 'function') {
        return compressor.write(chunk as Buffer, encOrCb as () => void);
      }
      if (typeof encOrCb === 'string') {
        return compressor.write(
          chunk as Buffer,
          encOrCb as BufferEncoding,
          cb as (() => void) | undefined
        );
      }
      return compressor.write(chunk as Buffer, cb as (() => void) | undefined);
    }
    return originalWrite(chunk as never, encOrCb as never, cb as never);
  }) as typeof res.write;

  res.end = ((chunk?: unknown, encOrCb?: unknown, cb?: unknown) => {
    if (ensureCompressor() && compressor) {
      if (chunk !== undefined && chunk !== null && typeof chunk !== 'function') {
        if (typeof encOrCb === 'function') {
          compressor.end(chunk as Buffer, encOrCb as () => void);
        } else if (typeof encOrCb === 'string') {
          compressor.end(chunk as Buffer, encOrCb as BufferEncoding, cb as (() => void) | undefined);
        } else {
          compressor.end(chunk as Buffer, cb as (() => void) | undefined);
        }
      } else {
        compressor.end(typeof chunk === 'function' ? (chunk as () => void) : undefined);
      }
      return res;
    }
    return originalEnd(chunk as never, encOrCb as never, cb as never);
  }) as typeof res.end;

  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(compressionMiddleware);
  const httpServer = http.createServer(app);
  const port = Number(process.env.PORT) || 3000;

  app.get('/api/metadata', async (req, res) => {
    const rawTarget = typeof req.query.url === 'string' ? req.query.url : '';
    const validTarget = validatePublicHttpUrl(rawTarget);
    if (!validTarget) {
      res.status(400).json({ title: null, coverImage: null, error: 'Invalid public URL' });
      return;
    }

    try {
      const metadata = await extractRemoteMetadata(validTarget.toString());
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(metadata);
    } catch {
      res.json({ title: null, coverImage: null });
    }
  });

  const isProd =
    process.env.NODE_ENV === 'production' ||
    path.basename(__filename) === 'server.js';

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const rel = path.relative(distDir, filePath).replace(/\\/g, '/');
          if (rel === 'index.html' || rel === 'sw.js' || rel.endsWith('.webmanifest')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (rel.startsWith('assets/') && !rel.startsWith('assets/aistudio/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(png|jpg|jpeg|webp|avif|svg|ico|woff2?)$/i.test(rel)) {
            res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
          }
        },
      })
    );
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build not found');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Stash server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
