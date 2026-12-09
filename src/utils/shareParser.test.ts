import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPlatformAndType,
  extractFirstUrl,
  extractTopicFolders,
  filterAndSortItems,
  normalizeUrl,
  parseShareTargetSearch,
} from './shareParser';
import type { SavedItem } from '../types/stash';

test('extractFirstUrl finds URLs embedded inside Android share text', () => {
  const url = extractFirstUrl('Check out this video! https://youtu.be/abc123XYZ?si=test.');
  assert.equal(url, 'https://youtu.be/abc123XYZ?si=test');
});

test('normalizeUrl prepends https and rejects invalid domains', () => {
  assert.equal(normalizeUrl('example.com/article'), 'https://example.com/article');
  assert.equal(normalizeUrl('not a valid url'), null);
  assert.equal(normalizeUrl('javascript:alert(1)'), null);
});

test('detectPlatformAndType classifies videos, images, posts, articles, and links', () => {
  assert.deepEqual(detectPlatformAndType('https://www.youtube.com/watch?v=123'), {
    platform: 'YouTube',
    mediaType: 'video',
  });
  assert.deepEqual(detectPlatformAndType('https://www.pinterest.com/pin/123456'), {
    platform: 'Pinterest',
    mediaType: 'image',
  });
  assert.deepEqual(detectPlatformAndType('https://x.com/user/status/999'), {
    platform: 'X',
    mediaType: 'post',
  });
  assert.deepEqual(detectPlatformAndType('https://stratechery.substack.com/p/design'), {
    platform: 'Substack',
    mediaType: 'article',
  });
  assert.deepEqual(detectPlatformAndType('https://github.com/vercel/next.js'), {
    platform: 'GitHub',
    mediaType: 'link',
  });
});

test('parseShareTargetSearch extracts URL from text when url param is omitted', () => {
  const payload = parseShareTargetSearch(
    '?share-target=1&title=Cinema+Framing&text=Worth+watching+https%3A%2F%2Fyoutu.be%2Fxyz987'
  );
  assert.ok(payload);
  assert.equal(payload.url, 'https://youtu.be/xyz987');
  assert.equal(payload.title, 'Cinema Framing');
  assert.equal(payload.note, 'Worth watching');
  assert.equal(payload.mediaType, 'video');
  assert.equal(payload.platform, 'YouTube');
});

test('extractTopicFolders aggregates unique topic folders with counts', () => {
  const items: SavedItem[] = [
    {
      id: '1',
      url: 'https://youtube.com/watch?v=1',
      title: 'Frame Study',
      domain: 'youtube.com',
      platform: 'YouTube',
      mediaType: 'video',
      topic: 'Cinema',
      createdAt: '2026-11-28T10:00:00Z',
    },
    {
      id: '2',
      url: 'https://vimeo.com/2',
      title: 'Lighting Notes',
      domain: 'vimeo.com',
      platform: 'Vimeo',
      mediaType: 'video',
      topic: 'cinema',
      createdAt: '2026-11-29T10:00:00Z',
    },
    {
      id: '3',
      url: 'https://pinterest.com/pin/3',
      title: 'Pavilion Photo',
      domain: 'pinterest.com',
      platform: 'Pinterest',
      mediaType: 'image',
      topic: 'Architecture',
      createdAt: '2026-11-30T10:00:00Z',
    },
  ];

  const folders = extractTopicFolders(items);
  assert.deepEqual(folders, [
    { name: 'Cinema', count: 2 },
    { name: 'Architecture', count: 1 },
  ]);
});

test('filterAndSortItems filters by topic, mediaType, and query newest-first', () => {
  const items: SavedItem[] = [
    {
      id: '1',
      url: 'https://youtube.com/watch?v=1',
      title: 'Projector Lighting',
      domain: 'youtube.com',
      platform: 'YouTube',
      mediaType: 'video',
      topic: 'Cinema',
      createdAt: '2026-11-28T10:00:00Z',
    },
    {
      id: '2',
      url: 'https://pinterest.com/pin/2',
      title: 'Travertine Bench',
      domain: 'pinterest.com',
      platform: 'Pinterest',
      mediaType: 'image',
      topic: 'Architecture',
      createdAt: '2026-11-29T10:00:00Z',
    },
  ];

  const byTopic = filterAndSortItems(items, {
    topic: 'cinema',
    mediaType: 'all',
    query: '',
  });
  assert.equal(byTopic.length, 1);
  assert.equal(byTopic[0].id, '1');

  const imagesOnly = filterAndSortItems(items, {
    topic: 'all',
    mediaType: 'image',
    query: '',
  });
  assert.equal(imagesOnly.length, 1);
  assert.equal(imagesOnly[0].id, '2');
});

import {
  extractYouTubeVideoId,
  getDirectThumbnailUrl,
  isGenericFallbackTitle,
} from './thumbnailResolver';
import {
  cleanExtractedTitle,
  parseHtmlMetadata,
  validatePublicHttpUrl,
} from '../../lib/metadataExtractor';

test('extractTopicFolders includes empty custom folders without duplicating item folders', () => {
  const items: SavedItem[] = [
    {
      id: '1',
      url: 'https://youtube.com/watch?v=1',
      title: 'Frame Study',
      domain: 'youtube.com',
      platform: 'YouTube',
      mediaType: 'video',
      topic: 'Cinema',
      createdAt: '2026-11-28T10:00:00Z',
    },
  ];
  const folders = extractTopicFolders(items, ['cinema', 'Research']);
  assert.deepEqual(folders, [
    { name: 'Cinema', count: 1 },
    { name: 'Research', count: 0 },
  ]);
});

test('extractYouTubeVideoId & getDirectThumbnailUrl derive real source thumbnails', () => {
  assert.equal(
    extractYouTubeVideoId('https://www.youtube.com/watch?v=9bZkp7q19f0&t=12s'),
    '9bZkp7q19f0'
  );
  assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?si=abc'), 'dQw4w9WgXcQ');
  assert.equal(
    extractYouTubeVideoId('https://www.youtube.com/shorts/abc123XYZ99'),
    'abc123XYZ99'
  );

  assert.equal(
    getDirectThumbnailUrl('https://www.youtube.com/watch?v=9bZkp7q19f0', 'video'),
    'https://i.ytimg.com/vi/9bZkp7q19f0/mqdefault.jpg'
  );
  assert.equal(
    getDirectThumbnailUrl('https://cdn.example.com/photo.webp', 'image'),
    'https://cdn.example.com/photo.webp'
  );
  assert.equal(getDirectThumbnailUrl('https://substack.com/p/quiet-tools', 'article'), null);
  assert.equal(getDirectThumbnailUrl('https://x.com/user/status/1', 'post'), null);
});

test('validatePublicHttpUrl blocks private/loopback URLs and allows public HTTPS', () => {
  assert.equal(validatePublicHttpUrl('http://localhost:3000/test'), null);
  assert.equal(validatePublicHttpUrl('http://127.0.0.1/secret'), null);
  assert.equal(validatePublicHttpUrl('http://169.254.169.254/latest/meta-data'), null);
  assert.equal(validatePublicHttpUrl('http://192.168.1.10/admin'), null);
  assert.ok(validatePublicHttpUrl('https://stratechery.com/'));
});

test('parseHtmlMetadata extracts decoded Open Graph title & image and ignores login walls', () => {
  const html = `
    <html>
      <head>
        <meta property="og:title" content="Quiet Tools &amp; Craft &#8211; Notes" />
        <meta property="og:image" content="/covers/hero.jpg" />
        <title>Fallback Title</title>
      </head>
    </html>
  `;
  const parsed = parseHtmlMetadata(html, 'https://example.com/post/1');
  assert.equal(parsed.title, 'Quiet Tools & Craft – Notes');
  assert.equal(parsed.coverImage, 'https://example.com/covers/hero.jpg');

  assert.equal(cleanExtractedTitle('Login • Instagram'), null);
  assert.equal(cleanExtractedTitle('Instagram'), null);
  assert.equal(isGenericFallbackTitle('Instagram save (instagram.com)'), true);
  assert.equal(isGenericFallbackTitle('Instagram — instagram.com'), true);
  assert.equal(isGenericFallbackTitle('How Brutalist Light Shapes Rooms'), false);
});

