import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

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
  'watcher.guru',
  'www.watcher.guru',
  'bankless.com',
  'www.bankless.com',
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
const MAX_RSS_CACHE_ENTRIES = 64;

function setRssCacheEntry(key: string, items: ParsedRssItem[]) {
  if (rssCache.size >= MAX_RSS_CACHE_ENTRIES) {
    const oldestKey = rssCache.keys().next().value;
    if (oldestKey) rssCache.delete(oldestKey);
  }
  rssCache.set(key, { cachedAtMs: Date.now(), items });
}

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

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const serverStartedAt = new Date().toISOString();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString(), uptimeSec: Math.round(process.uptime()) });
  });

  app.get('/api/audit-summary', (_req, res) => {
    const now = Date.now();
    const entries = Array.from(rssCache.entries()).map(([url, v]) => ({
      host: (() => {
        try {
          return new URL(url).hostname;
        } catch {
          return 'unknown';
        }
      })(),
      itemCount: v.items.length,
      ageSec: Math.round((now - v.cachedAtMs) / 1000),
      stale: now - v.cachedAtMs >= RSS_CACHE_TTL_MS,
    }));
    res.json({
      ok: true,
      startedAt: serverStartedAt,
      uptimeSec: Math.round(process.uptime()),
      allowlistHostCount: ALLOWED_RSS_HOSTS.size,
      cacheEntries: rssCache.size,
      maxCacheEntries: MAX_RSS_CACHE_ENTRIES,
      cacheTtlSec: Math.round(RSS_CACHE_TTL_MS / 1000),
      cachedFeeds: entries,
    });
  });

  // =========================================================================
  // QRYNTEX 3.0 Internal Read-Only Intelligence API & Server-Side Gemini
  // =========================================================================
  const aiRateWindow = new Map<string, number[]>();
  const AI_MAX_PER_HOUR = 15;
  let geminiClient: GoogleGenAI | null = null;

  function getGeminiClient(): GoogleGenAI | null {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key) return null;
    if (!geminiClient) {
      geminiClient = new GoogleGenAI({
        apiKey: key,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
    }
    return geminiClient;
  }

  function checkAiRateLimit(ip: string): { allowed: boolean; remaining: number } {
    const now = Date.now();
    const hourAgo = now - 60 * 60 * 1000;
    const prev = (aiRateWindow.get(ip) || []).filter((t) => t > hourAgo);
    if (prev.length >= AI_MAX_PER_HOUR) {
      aiRateWindow.set(ip, prev);
      return { allowed: false, remaining: 0 };
    }
    prev.push(now);
    aiRateWindow.set(ip, prev);
    return { allowed: true, remaining: Math.max(0, AI_MAX_PER_HOUR - prev.length) };
  }

  app.get('/api/v1/intel/status', (_req, res) => {
    res.json({
      ok: true,
      apiVersion: 'v1',
      platform: 'QRYNTEX 3.0 Autonomous Crypto Intelligence Network',
      uptimeSec: Math.round(process.uptime()),
      aiSynthesisConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      aiModel: 'gemini-helium',
      aiRateLimitPerHour: AI_MAX_PER_HOUR,
      rssAllowlistHosts: ALLOWED_RSS_HOSTS.size,
      cachedFeedsCount: rssCache.size,
      endpoints: [
        'GET /api/health',
        'GET /api/audit-summary',
        'GET /api/rss?url=<https-allowlisted-url>',
        'GET /api/v1/intel/status',
        'GET /api/v1/intel/cache-feeds',
        'GET /api/v1/intel/schema',
        'POST /api/ai/investigate',
      ],
    });
  });

  app.get('/api/v1/intel/cache-feeds', (_req, res) => {
    const now = Date.now();
    const feeds = Array.from(rssCache.entries()).map(([url, v]) => ({
      url,
      itemCount: v.items.length,
      cachedAt: new Date(v.cachedAtMs).toISOString(),
      ageSec: Math.round((now - v.cachedAtMs) / 1000),
      stale: now - v.cachedAtMs >= RSS_CACHE_TTL_MS,
      latestHeadline: v.items[0]?.title || null,
    }));
    res.json({ ok: true, count: feeds.length, feeds });
  });

  app.get('/api/v1/intel/schema', (_req, res) => {
    res.json({
      ok: true,
      version: '3.0.0',
      entityTypes: [
        'project',
        'token',
        'protocol',
        'chain',
        'investor',
        'funding_round',
        'founder',
        'exchange',
        'campaign',
        'event',
        'news',
      ],
      edgeRelations: [
        'deployed_on',
        'invested_in',
        'raised_in',
        'founded_by',
        'token_of',
        'traded_on',
        'hosted_on',
        'reported_about',
        'tracks_sector',
      ],
      temporalEdgeFields: [
        'sourceName',
        'sourceUrl',
        'observedAt',
        'validFrom',
        'validTo',
        'verificationStatus',
      ],
      agentRoles: [
        'IntelligenceCoordinator',
        'DiscoveryAgent',
        'MarketAgent',
        'OnchainAgent',
        'FundingAgent',
        'NarrativeAgent',
        'RiskAgent',
        'VerificationAgent',
        'ResearchAgent',
      ],
      externalExposure: 'read-only-internal-only',
    });
  });

  app.post('/api/ai/investigate', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'local';
    const rl = checkAiRateLimit(clientIp);
    if (!rl.allowed) {
      res.status(429).json({
        status: 'error',
        code: 'RATE_LIMITED',
        message: `Rate limit exceeded (${AI_MAX_PER_HOUR} Gemini syntheses per hour). Use the deterministic assistant or try again shortly.`,
      });
      return;
    }

    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const evidenceBundle = req.body?.evidenceBundle;

    if (!question || question.length > 600) {
      res.status(400).json({
        status: 'error',
        message: 'Provide a valid question between 1 and 600 characters.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        status: 'error',
        code: 'AI_KEY_UNCONFIGURED',
        message: 'GEMINI_API_KEY is not configured in server secrets. Use the deterministic retrieval assistant instead.',
      });
      return;
    }

    const serializedEvidence = JSON.stringify(evidenceBundle ?? {}).slice(0, 14000);

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are the QRYNTEX 3.0 Crypto Intelligence Analyst. Answer strictly using the supplied evidenceBundle JSON. Never invent prices, URLs, funding figures, dates, or probabilities. Explicitly separate observed facts from analytical interpretation, flag missing or conflicting data, and never give guaranteed trading advice. Return concise, precise JSON matching the requested schema.',
        input: `Question: ${question}\n\nEvidence Bundle (JSON):\n${serializedEvidence}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              directAnswer: { type: 'string' },
              keyEvidencePoints: {
                type: 'array',
                items: { type: 'string' },
              },
              analyticalInterpretation: { type: 'string' },
              missingOrConflictingData: {
                type: 'array',
                items: { type: 'string' },
              },
              confidenceLabel: { type: 'string' },
            },
            required: [
              'directAnswer',
              'keyEvidencePoints',
              'analyticalInterpretation',
              'missingOrConflictingData',
              'confidenceLabel',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          status: 'error',
          message: 'Gemini returned an empty response payload.',
        });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({
        status: 'ok',
        model: 'gemini-helium',
        rateLimitRemaining: rl.remaining,
        generatedAt: new Date().toISOString(),
        synthesis: parsed,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini synthesis request failed.';
      const status =
        /429|RESOURCE_EXHAUSTED/i.test(msg)
          ? 429
          : /403|PERMISSION_DENIED/i.test(msg)
          ? 403
          : /400|API_KEY_INVALID/i.test(msg)
          ? 400
          : 502;
      res.status(status).json({
        status: 'error',
        message: msg,
      });
    }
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

    const cacheKey = parsedUrl.toString();
    const force = req.query.force === '1';
    const staleEntry = rssCache.get(cacheKey);
    if (!force && staleEntry && Date.now() - staleEntry.cachedAtMs < RSS_CACHE_TTL_MS) {
      res.setHeader('X-Qryntex-Cache', 'HIT');
      res.json({
        status: 'ok',
        cached: true,
        cachedAt: new Date(staleEntry.cachedAtMs).toISOString(),
        items: staleEntry.items,
      });
      return;
    }

    const t0 = Date.now();
    try {
      const upstream = await fetch(cacheKey, {
        headers: {
          'User-Agent': 'QRYNTEX-FeedReader/1.1 (+https://x.com/QryntexHQ)',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        },
        signal: AbortSignal.timeout(8500),
      });

      const latencyMs = Date.now() - t0;
      res.setHeader('X-Qryntex-Latency-Ms', String(latencyMs));

      if (!upstream.ok) {
        if (staleEntry && staleEntry.items.length > 0) {
          res.setHeader('X-Qryntex-Cache', 'STALE');
          res.json({
            status: 'ok',
            cached: true,
            stale: true,
            upstreamStatus: upstream.status,
            cachedAt: new Date(staleEntry.cachedAtMs).toISOString(),
            items: staleEntry.items,
          });
          return;
        }
        res.status(upstream.status).json({
          status: 'error',
          httpStatus: upstream.status,
          latencyMs,
          message: `Upstream returned HTTP ${upstream.status}`,
        });
        return;
      }

      const xml = await upstream.text();
      const items = parseRssOrAtomXml(xml);
      if (items.length === 0) {
        if (staleEntry && staleEntry.items.length > 0) {
          res.setHeader('X-Qryntex-Cache', 'STALE');
          res.json({
            status: 'ok',
            cached: true,
            stale: true,
            cachedAt: new Date(staleEntry.cachedAtMs).toISOString(),
            items: staleEntry.items,
          });
          return;
        }
        res.status(422).json({ status: 'error', message: 'No RSS/Atom items parsed' });
        return;
      }

      setRssCacheEntry(cacheKey, items);
      res.setHeader('X-Qryntex-Cache', 'MISS');
      res.json({
        status: 'ok',
        cached: false,
        latencyMs,
        collectedAt: new Date().toISOString(),
        items,
      });
    } catch (err) {
      if (staleEntry && staleEntry.items.length > 0) {
        res.setHeader('X-Qryntex-Cache', 'STALE');
        res.json({
          status: 'ok',
          cached: true,
          stale: true,
          cachedAt: new Date(staleEntry.cachedAtMs).toISOString(),
          items: staleEntry.items,
        });
        return;
      }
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
