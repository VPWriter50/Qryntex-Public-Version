import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_RSS_HOSTS = new Set([
  'news.google.com',
  'coinmarketcap.com',
  'www.coinmarketcap.com',
  'coingecko.com',
  'www.coingecko.com',
  'cryptorank.io',
  'www.cryptorank.io',
  'coindesk.com',
  'www.coindesk.com',
  'cointelegraph.com',
  'www.cointelegraph.com',
  'theblock.co',
  'www.theblock.co',
  'decrypt.co',
  'www.decrypt.co',
  'dlnews.com',
  'www.dlnews.com',
  'blockworks.co',
  'www.blockworks.co',
  'thedefiant.io',
  'www.thedefiant.io',
  'bitcoinmagazine.com',
  'www.bitcoinmagazine.com',
  'messari.io',
  'insights.glassnode.com',
  'blog.ethereum.org',
  'blog.kraken.com',
  'medium.com',
  'coinmarketcal.com',
]);

interface ParsedRssItem {
  guid: string;
  title: string;
  link: string;
  pubDate: string;
  author: string;
  thumbnail: string;
  categories: string[];
  description: string;
}

const rssCache = new Map<string, { cachedAtMs: number; items: ParsedRssItem[] }>();
const RSS_CACHE_TTL_MS = 4 * 60 * 1000;

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]) : '';
}

function extractAllTags(block: string, tag: string): string[] {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'gi');
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    const val = decodeXmlEntities(m[1]).replace(/<[^>]+>/g, '').trim();
    if (val) out.push(val);
  }
  return out;
}

function extractAtomLink(block: string): string {
  const alt = block.match(/<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["'][^>]*\/?>/i);
  if (alt?.[1]) return decodeXmlEntities(alt[1]);
  const href = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*\/?>/i);
  if (href?.[1]) return decodeXmlEntities(href[1]);
  return extractTag(block, 'link');
}

function extractImageFromBlock(block: string, description: string): string {
  const mediaContent = block.match(/<media:content[^>]+url=["']([^"']+)["']/i);
  if (mediaContent?.[1] && !mediaContent[1].endsWith('.mp3')) {
    return decodeXmlEntities(mediaContent[1]);
  }
  const mediaThumb = block.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i);
  if (mediaThumb?.[1]) return decodeXmlEntities(mediaThumb[1]);
  const enclosure = block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]+type=["']image\//i);
  if (enclosure?.[1]) return decodeXmlEntities(enclosure[1]);
  const imgMatch = description.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch?.[1] && /^https?:\/\//i.test(imgMatch[1])) return decodeXmlEntities(imgMatch[1]);
  return '';
}

function parseRssOrAtomXml(xml: string): ParsedRssItem[] {
  const items: ParsedRssItem[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  const entryMatches = itemMatches.length === 0 ? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [] : [];
  const blocks = itemMatches.length > 0 ? itemMatches : entryMatches;

  for (const rawBlock of blocks.slice(0, 25)) {
    const title = extractTag(rawBlock, 'title').replace(/<[^>]+>/g, '').trim();
    const link = itemMatches.length > 0 ? extractTag(rawBlock, 'link') : extractAtomLink(rawBlock);
    if (!title || !link) continue;

    const rawDesc =
      extractTag(rawBlock, 'content:encoded') ||
      extractTag(rawBlock, 'description') ||
      extractTag(rawBlock, 'summary') ||
      extractTag(rawBlock, 'content');
    const pubDate =
      extractTag(rawBlock, 'pubDate') ||
      extractTag(rawBlock, 'published') ||
      extractTag(rawBlock, 'updated') ||
      extractTag(rawBlock, 'dc:date');
    const author =
      extractTag(rawBlock, 'dc:creator') ||
      extractTag(rawBlock, 'author') ||
      '';
    const guid = extractTag(rawBlock, 'guid') || extractTag(rawBlock, 'id') || link;
    const thumbnail = extractImageFromBlock(rawBlock, rawDesc);
    const categories = extractAllTags(rawBlock, 'category');

    items.push({
      guid,
      title,
      link,
      pubDate,
      author: author.replace(/<[^>]+>/g, '').trim(),
      thumbnail,
      categories,
      description: rawDesc,
    });
  }
  return items;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/rss', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ status: 'error', message: 'Missing url parameter' });
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      res.status(400).json({ status: 'error', message: 'Invalid URL' });
      return;
    }

    if (parsedUrl.protocol !== 'https:' || !ALLOWED_RSS_HOSTS.has(parsedUrl.hostname.toLowerCase())) {
      res.status(403).json({ status: 'error', message: 'RSS host not in allowlist' });
      return;
    }

    const force = req.query.force === '1';
    const cached = !force ? rssCache.get(parsedUrl.toString()) : undefined;
    if (cached && Date.now() - cached.cachedAtMs < RSS_CACHE_TTL_MS) {
      res.json({ status: 'ok', cached: true, items: cached.items });
      return;
    }

    try {
      const upstream = await fetch(parsedUrl.toString(), {
        headers: {
          'User-Agent': 'QRYNTEX-FeedReader/1.0 (+https://qryntex.app)',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        },
        signal: AbortSignal.timeout(8500),
      });

      if (!upstream.ok) {
        res.status(upstream.status).json({
          status: 'error',
          message: `Upstream returned HTTP ${upstream.status}`,
        });
        return;
      }

      const xml = await upstream.text();
      const items = parseRssOrAtomXml(xml);
      if (items.length === 0) {
        res.status(422).json({ status: 'error', message: 'No RSS/Atom items parsed' });
        return;
      }

      rssCache.set(parsedUrl.toString(), { cachedAtMs: Date.now(), items });
      res.json({ status: 'ok', cached: false, items });
    } catch (err) {
      res.status(502).json({
        status: 'error',
        message: err instanceof Error ? err.message : 'Upstream RSS fetch failed',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QRYNTEX server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
