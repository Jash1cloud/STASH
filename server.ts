import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractRemoteMetadata, validatePublicHttpUrl } from './lib/metadataExtractor.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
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
    app.use(express.static(distDir));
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
