import type { IncomingMessage, ServerResponse } from 'node:http';
import { extractRemoteMetadata, validatePublicHttpUrl } from '../lib/metadataExtractor.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const host = req.headers.host || 'localhost';
  const requestUrl = new URL(req.url || '/', `http://${host}`);
  const rawTarget = requestUrl.searchParams.get('url') || '';
  const validTarget = validatePublicHttpUrl(rawTarget);

  if (!validTarget) {
    res.statusCode = 400;
    res.end(JSON.stringify({ title: null, coverImage: null, error: 'Invalid public URL' }));
    return;
  }

  try {
    const metadata = await extractRemoteMetadata(validTarget.toString());
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.statusCode = 200;
    res.end(JSON.stringify(metadata));
  } catch {
    res.statusCode = 200;
    res.end(JSON.stringify({ title: null, coverImage: null }));
  }
}
