import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = IS_PROD
  ? Number(process.env.PORT || 3000)
  : Number(process.env.DEFAULT_APP_PORT || 3000);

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
  'blockworks.com',
  'www.blockworks.com',
  'thedefiant.io',
  'www.thedefiant.io',
  'bitcoinmagazine.com',
  'www.bitcoinmagazine.com',
  'messari.io',
  'insights.glassnode.com',
  'research.glassnode.com',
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
const rssErrorCache = new Map<string, { cachedAtMs: number; status: number }>();
const RSS_CACHE_TTL_MS = 4 * 60 * 1000;
const RSS_ERROR_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_RSS_CACHE_ENTRIES = 64;

const cgCache = new Map<string, { cachedAtMs: number; payload: unknown }>();
const CG_CACHE_TTL_MS = 4 * 60 * 1000;
const CG_COOLDOWN_MS = 60 * 1000;
const MAX_CG_CACHE_ENTRIES = 32;
let cgRateLimitedUntilMs = 0;

const ALLOWED_CG_PARAMS: Record<string, Set<string>> = {
  global: new Set([]),
  'search/trending': new Set([]),
  'simple/price': new Set(['ids', 'vs_currencies', 'include_24hr_change', 'include_market_cap']),
  'coins/markets': new Set([
    'vs_currency',
    'order',
    'per_page',
    'page',
    'sparkline',
    'category',
    'price_change_percentage',
    'ids',
  ]),
  exchanges: new Set(['per_page', 'page']),
  'derivatives/exchanges': new Set(['per_page', 'page', 'order']),
};

const clankerCache = new Map<string, { cachedAtMs: number; payload: unknown }>();
const CLANKER_CACHE_TTL_MS = 3 * 60 * 1000;
const MAX_CLANKER_CACHE_ENTRIES = 16;

function setBoundedMapEntry<T>(
  map: Map<string, { cachedAtMs: number } & T>,
  key: string,
  value: { cachedAtMs: number } & T,
  maxEntries: number
) {
  if (map.has(key)) map.delete(key);
  if (map.size >= maxEntries) {
    const oldestKey = map.keys().next().value;
    if (oldestKey) map.delete(oldestKey);
  }
  map.set(key, value);
}

function setRssCacheEntry(key: string, items: ParsedRssItem[]) {
  rssErrorCache.delete(key);
  setBoundedMapEntry(rssCache, key, { cachedAtMs: Date.now(), items }, MAX_RSS_CACHE_ENTRIES);
}

function setRssErrorCooldown(key: string, status: number) {
  setBoundedMapEntry(rssErrorCache, key, { cachedAtMs: Date.now(), status }, MAX_RSS_CACHE_ENTRIES);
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
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  // Return clean JSON (never HTML stack traces) on malformed or oversized JSON bodies
  app.use((err: { type?: string; status?: number } | null, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!err) return next();
    if (err.type === 'entity.too.large' || err.status === 413) {
      res.status(413).json({ status: 'error', message: 'Request payload exceeds the 256 KB limit.' });
      return;
    }
    if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      res.status(400).json({ status: 'error', message: 'Invalid JSON request body.' });
      return;
    }
    res.status(500).json({ status: 'error', message: 'Internal request handling error.' });
  });

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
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
  const AI_MAX_PER_HOUR = 45;
  const MAX_AI_RATE_ENTRIES = 2000;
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

  function pruneAiRateWindow(hourAgo: number): void {
    for (const [k, timestamps] of aiRateWindow.entries()) {
      const fresh = timestamps.filter((t) => t > hourAgo);
      if (fresh.length === 0) aiRateWindow.delete(k);
      else aiRateWindow.set(k, fresh);
    }
    while (aiRateWindow.size >= MAX_AI_RATE_ENTRIES) {
      const oldestKey = aiRateWindow.keys().next().value;
      if (!oldestKey) break;
      aiRateWindow.delete(oldestKey);
    }
  }

  function checkAiRateLimit(ip: string): { allowed: boolean; remaining: number } {
    const now = Date.now();
    const hourAgo = now - 60 * 60 * 1000;
    if (aiRateWindow.size >= MAX_AI_RATE_ENTRIES) {
      pruneAiRateWindow(hourAgo);
    }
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
      aiModel: 'gemini-3.5-flash-lite',
      aiRateLimitPerHour: AI_MAX_PER_HOUR,
      rssAllowlistHosts: ALLOWED_RSS_HOSTS.size,
      cachedFeedsCount: rssCache.size,
      rssCooldownCount: rssErrorCache.size,
      cgCacheCount: cgCache.size,
      cgCooldownActive: Date.now() < cgRateLimitedUntilMs,
      clankerCacheCount: clankerCache.size,
      endpoints: [
        'GET /api/health',
        'GET /api/audit-summary',
        'GET /api/rss?url=<https-allowlisted-url>',
        'GET /api/cg?path=<allowlisted-coingecko-v3-path>',
        'GET /api/clanker?page=<1-5>&limit=<1-25>',
        'GET /api/v1/intel/status',
        'GET /api/v1/intel/cache-feeds',
        'GET /api/v1/intel/schema',
        'GET /api/llama?path=<allowlisted-defillama-path>',
        'GET /api/market/pulse-live',
        'POST /api/ai/ask',
        'POST /api/ai/investigate',
        'POST /api/ai/agent-plan',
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
        'OptimizationAgent',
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

    const AI_TIMEOUT_MS = 25000;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        const timer = setTimeout(() => {
          reject(new Error('AI_REQUEST_TIMEOUT'));
        }, AI_TIMEOUT_MS);
        timer.unref?.();
      });

      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          store: false,
          generation_config: { thinking_level: 'minimal' },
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
        }),
        timeoutPromise,
      ]);

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          status: 'error',
          message: 'AI synthesis returned an empty response payload.',
        });
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({
          status: 'error',
          message: 'AI synthesis returned malformed output. Use the deterministic assistant instead.',
        });
        return;
      }
      res.json({
        status: 'ok',
        model: 'gemini-3.5-flash-lite',
        rateLimitRemaining: rl.remaining,
        generatedAt: new Date().toISOString(),
        synthesis: parsed,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const status =
        /AI_REQUEST_TIMEOUT/i.test(msg)
          ? 504
          : /429|RESOURCE_EXHAUSTED/i.test(msg)
          ? 429
          : /503|UNAVAILABLE|high demand/i.test(msg)
          ? 503
          : /403|PERMISSION_DENIED/i.test(msg)
          ? 403
          : /400|API_KEY_INVALID/i.test(msg)
          ? 400
          : 502;
      const safeMessage =
        status === 504
          ? 'AI synthesis timed out. Please retry shortly or use the deterministic assistant.'
          : status === 429
          ? 'Upstream AI rate limit reached. Please retry shortly or use the deterministic assistant.'
          : status === 503
          ? 'AI synthesis is experiencing temporary high demand. Use the deterministic assistant instead.'
          : status === 403
          ? 'AI synthesis service denied access. Check server configuration.'
          : status === 400
          ? 'AI synthesis request was rejected as invalid.'
          : 'AI synthesis is temporarily unavailable. Use the deterministic assistant instead.';
      res.status(status).json({
        status: 'error',
        message: safeMessage,
      });
    }
  });

  // Autonomous Multi-Step Research Planner powered by server-side Gemini Interactions API
  app.post('/api/ai/agent-plan', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'local';
    const rl = checkAiRateLimit(clientIp);
    if (!rl.allowed) {
      res.status(429).json({
        status: 'error',
        code: 'RATE_LIMITED',
        message: `Rate limit exceeded (${AI_MAX_PER_HOUR} Gemini requests per hour). Use the deterministic 10-agent coordinator or retry shortly.`,
      });
      return;
    }

    const mission = typeof req.body?.mission === 'string' ? req.body.mission.trim().slice(0, 64) : 'balanced';
    const blackboardSnapshot = req.body?.blackboardSnapshot;

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        status: 'error',
        code: 'AI_KEY_UNCONFIGURED',
        message: 'GEMINI_API_KEY is not configured in server secrets. Run the deterministic 10-agent coordinator instead.',
      });
      return;
    }

    const serializedSnapshot = JSON.stringify(blackboardSnapshot ?? {}).slice(0, 14000);
    const AI_TIMEOUT_MS = 28000;

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        const timer = setTimeout(() => reject(new Error('AI_REQUEST_TIMEOUT')), AI_TIMEOUT_MS);
        timer.unref?.();
      });

      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          store: false,
          generation_config: { thinking_level: 'low' },
          system_instruction:
            'You are the QRYNTEX Autonomous Research Strategist coordinating a 10-agent bounded blackboard using ONLY these exact agentOwner roles: IntelligenceCoordinator, DiscoveryAgent, MarketAgent, OnchainAgent, FundingAgent, NarrativeAgent, RiskAgent, OptimizationAgent, ResearchAgent, VerificationAgent. Produce a concise, auditable next-cycle action plan grounded STRICTLY in the supplied blackboardSnapshot JSON. Never fabricate prices, TVL, dates, URLs, or agent names. Do not mention quantum computing, qubits, annealing, or internal solver implementations in public output — refer only to diversified risk optimization, structural outlier monitoring, and chain cryptographic resilience. Clearly separate verified observations from hypotheses and flag data gaps.',
          input: `Mission objective: ${mission}\n\nBlackboard Snapshot (JSON):\n${serializedSnapshot}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                executiveDirective: { type: 'string' },
                priorityActions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      rank: { type: 'integer' },
                      agentOwner: { type: 'string' },
                      action: { type: 'string' },
                      rationale: { type: 'string' },
                      verificationStep: { type: 'string' },
                    },
                    required: ['rank', 'agentOwner', 'action', 'rationale', 'verificationStep'],
                  },
                },
                conflictResolutionChecklist: {
                  type: 'array',
                  items: { type: 'string' },
                },
                securityAndOptimizationTakeaway: { type: 'string' },
                uncertaintyNotice: { type: 'string' },
              },
              required: [
                'executiveDirective',
                'priorityActions',
                'conflictResolutionChecklist',
                'securityAndOptimizationTakeaway',
                'uncertaintyNotice',
              ],
            },
          },
        }),
        timeoutPromise,
      ]);

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          status: 'error',
          message: 'Autonomous planner returned an empty response payload.',
        });
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({
          status: 'error',
          message: 'Autonomous planner returned malformed output. Retry or use the deterministic cycle.',
        });
        return;
      }

      res.json({
        status: 'ok',
        model: 'gemini-3.5-flash-lite',
        thinkingLevel: 'low',
        mission,
        rateLimitRemaining: rl.remaining,
        generatedAt: new Date().toISOString(),
        plan: parsed,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const status = /AI_REQUEST_TIMEOUT/i.test(msg)
        ? 504
        : /429|RESOURCE_EXHAUSTED/i.test(msg)
        ? 429
        : /503|UNAVAILABLE|high demand/i.test(msg)
        ? 503
        : /403|PERMISSION_DENIED/i.test(msg)
        ? 403
        : /400|API_KEY_INVALID/i.test(msg)
        ? 400
        : 502;
      const safeMessage =
        status === 504
          ? 'Autonomous planner timed out. Retry shortly or run the deterministic cycle.'
          : status === 429
          ? 'Upstream AI rate limit reached. Retry shortly.'
          : status === 503
          ? 'AI planner is experiencing temporary high demand.'
          : status === 403
          ? 'AI service denied access. Check server configuration.'
          : 'Autonomous planner is temporarily unavailable.';
      res.status(status).json({ status: 'error', message: safeMessage });
    }
  });

  // Universal Live-Data Q&A endpoint for Intelligence OS (answers ANY crypto/Web3 question grounded in live telemetry)
  app.post('/api/ai/ask', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'local';
    const rl = checkAiRateLimit(clientIp);
    if (!rl.allowed) {
      res.status(429).json({
        status: 'error',
        code: 'RATE_LIMITED',
        message: `Rate limit reached (${AI_MAX_PER_HOUR} live AI answers per hour). Try deterministic lookup or retry shortly.`,
      });
      return;
    }

    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const liveContext = req.body?.liveContext;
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
        message: 'Live AI Q&A is not configured on this server. Using local deterministic retrieval.',
      });
      return;
    }

    const serializedContext = JSON.stringify(liveContext ?? {}).slice(0, 18000);
    const AI_TIMEOUT_MS = 25000;

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        const timer = setTimeout(() => reject(new Error('AI_REQUEST_TIMEOUT')), AI_TIMEOUT_MS);
        timer.unref?.();
      });

      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          store: false,
          generation_config: { thinking_level: 'minimal' },
          system_instruction:
            'You are QRYNTEX Intelligence OS — an institutional, evidence-first crypto & Web3 research assistant. Answer ANY user question directly, clearly, and accurately. When citing live prices, TVL, yields, volumes, peg deviations, funding rounds, narratives, or news, use ONLY values present in the supplied liveContext JSON — never fabricate numbers, dates, URLs, or guarantees. For general crypto/DeFi/blockchain/education questions not tied to a single number in liveContext, explain the concept accurately and tie it back to relevant live QRYNTEX telemetry when available. Explicitly separate verified live facts from analytical interpretation, note any missing live data honestly, and never provide personalized financial advice or return guarantees. Never mention quantum computing, qubits, QUBO, annealing, or internal solver implementation details in public answers.',
          input: `User Question: ${question}\n\nLive QRYNTEX Telemetry Snapshot (JSON):\n${serializedContext}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                directAnswer: { type: 'string' },
                verifiedFacts: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      text: { type: 'string' },
                      sourceName: { type: 'string' },
                      url: { type: 'string' },
                    },
                    required: ['text'],
                  },
                },
                calculatedSignals: {
                  type: 'array',
                  items: { type: 'string' },
                },
                interpretation: { type: 'string' },
                missingEvidence: {
                  type: 'array',
                  items: { type: 'string' },
                },
                confidenceScore: { type: 'integer' },
                suggestedFollowUps: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              required: [
                'directAnswer',
                'verifiedFacts',
                'calculatedSignals',
                'interpretation',
                'missingEvidence',
                'confidenceScore',
                'suggestedFollowUps',
              ],
            },
          },
        }),
        timeoutPromise,
      ]);

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ status: 'error', message: 'Live AI returned an empty answer.' });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        res.status(502).json({ status: 'error', message: 'Live AI returned malformed output.' });
        return;
      }

      res.json({
        status: 'ok',
        model: 'gemini-3.5-flash-lite',
        rateLimitRemaining: rl.remaining,
        generatedAt: new Date().toISOString(),
        answer: parsed,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const status = /AI_REQUEST_TIMEOUT/i.test(msg)
        ? 504
        : /429|RESOURCE_EXHAUSTED/i.test(msg)
        ? 429
        : /503|UNAVAILABLE|high demand/i.test(msg)
        ? 503
        : /403|PERMISSION_DENIED/i.test(msg)
        ? 403
        : 502;
      const safeMessage =
        status === 504
          ? 'Live AI answer timed out. Please retry shortly.'
          : status === 429
          ? 'Live AI rate limit reached. Please retry shortly.'
          : 'Live AI is temporarily unavailable.';
      res.status(status).json({ status: 'error', message: safeMessage });
    }
  });

  // Strict allowlisted read-only DefiLlama proxy with in-memory caching for surge traffic
  const llamaCache = new Map<string, { cachedAtMs: number; payload: unknown }>();
  const LLAMA_CACHE_TTL_MS = 3 * 60 * 1000;
  const MAX_LLAMA_CACHE_ENTRIES = 16;
  const ALLOWED_LLAMA_TARGETS: Record<string, string> = {
    'v2/chains': 'https://api.llama.fi/v2/chains',
    protocols: 'https://api.llama.fi/protocols',
    'overview/dexs': 'https://api.llama.fi/overview/dexs?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true',
    'overview/fees': 'https://api.llama.fi/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true',
    stablecoins: 'https://stablecoins.llama.fi/stablecoins?includePrices=true',
  };

  app.get('/api/llama', async (req, res) => {
    const rawPath = typeof req.query.path === 'string' ? req.query.path.trim().replace(/^\/+/, '') : '';
    const targetUrl = ALLOWED_LLAMA_TARGETS[rawPath];
    if (!targetUrl) {
      res.status(403).json({ status: 'error', message: 'DefiLlama path not in allowlist.' });
      return;
    }

    const cached = llamaCache.get(rawPath);
    if (cached && Date.now() - cached.cachedAtMs < LLAMA_CACHE_TTL_MS) {
      res.setHeader('X-Qryntex-Cache', 'HIT');
      res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=180');
      res.json(cached.payload);
      return;
    }

    try {
      const upstream = await fetch(targetUrl, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'QRYNTEX-DataProxy/1.1',
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!upstream.ok) {
        if (cached) {
          res.setHeader('X-Qryntex-Cache', 'STALE');
          res.json(cached.payload);
          return;
        }
        res.status(upstream.status).json({ status: 'error', httpStatus: upstream.status });
        return;
      }
      const payload = (await upstream.json()) as unknown;
      setBoundedMapEntry(llamaCache, rawPath, { cachedAtMs: Date.now(), payload }, MAX_LLAMA_CACHE_ENTRIES);
      res.setHeader('X-Qryntex-Cache', 'MISS');
      res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=180');
      res.json(payload);
    } catch {
      if (cached) {
        res.setHeader('X-Qryntex-Cache', 'STALE');
        res.json(cached.payload);
        return;
      }
      res.status(502).json({ status: 'error', message: 'DefiLlama upstream request failed.' });
    }
  });

  // High-throughput server-cached live market snapshot (zero keys, scales to 10K+ visitors)
  let pulseCache: { cachedAtMs: number; payload: Record<string, unknown> } | null = null;
  const PULSE_CACHE_TTL_MS = 90 * 1000;

  app.get('/api/market/pulse-live', async (_req, res) => {
    if (pulseCache && Date.now() - pulseCache.cachedAtMs < PULSE_CACHE_TTL_MS) {
      res.setHeader('X-Qryntex-Cache', 'HIT');
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=90');
      res.json(pulseCache.payload);
      return;
    }

    try {
      const [fngRes, binanceRes, chainsRes] = await Promise.all([
        fetch('https://api.alternative.me/fng/?limit=1', { signal: AbortSignal.timeout(6000) })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch(
          'https://api.binance.com/api/v3/ticker/24hr?symbols=' +
            encodeURIComponent(JSON.stringify(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'])),
          { signal: AbortSignal.timeout(6000) }
        )
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch('https://api.llama.fi/v2/chains', { signal: AbortSignal.timeout(7000) })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      const fngItem = (fngRes as { data?: Array<{ value: string; value_classification: string }> } | null)?.data?.[0];
      const tickers = Array.isArray(binanceRes)
        ? binanceRes.map((t: Record<string, unknown>) => ({
            symbol: String(t.symbol || '').replace(/USDT$/, ''),
            priceUsd: Number(t.lastPrice || 0),
            change24hPct: Number(t.priceChangePercent || 0),
            quoteVolume24hUsd: Number(t.quoteVolume || 0),
          }))
        : [];
      const topChains = Array.isArray(chainsRes)
        ? (chainsRes as Array<{ name?: string; tvl?: number }>)
            .filter((c) => typeof c.tvl === 'number' && c.tvl > 0)
            .sort((a, b) => (b.tvl || 0) - (a.tvl || 0))
            .slice(0, 10)
            .map((c) => ({ name: String(c.name || ''), tvlUsd: Math.round(Number(c.tvl || 0)) }))
        : [];
      const totalDefiTvlUsd = topChains.reduce((s, c) => s + c.tvlUsd, 0);

      const payload: Record<string, unknown> = {
        ok: true,
        fetchedAt: new Date().toISOString(),
        sources: {
          fearGreed: Boolean(fngItem),
          spotTickers: tickers.length > 0,
          chainTvls: topChains.length > 0,
        },
        fearGreed: fngItem
          ? { value: Number(fngItem.value), classification: fngItem.value_classification }
          : null,
        spotTickers: tickers,
        topChains,
        top10ChainTvlUsd: totalDefiTvlUsd,
      };

      pulseCache = { cachedAtMs: Date.now(), payload };
      res.setHeader('X-Qryntex-Cache', 'MISS');
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=90');
      res.json(payload);
    } catch {
      if (pulseCache) {
        res.setHeader('X-Qryntex-Cache', 'STALE');
        res.json(pulseCache.payload);
        return;
      }
      res.status(502).json({ ok: false, message: 'Live market pulse temporarily unavailable.' });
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

    const cooldownEntry = rssErrorCache.get(cacheKey);
    if (cooldownEntry && Date.now() - cooldownEntry.cachedAtMs < RSS_ERROR_COOLDOWN_MS) {
      if (staleEntry && staleEntry.items.length > 0) {
        res.setHeader('X-Qryntex-Cache', 'STALE');
        res.json({
          status: 'ok',
          cached: true,
          stale: true,
          cooledDown: true,
          upstreamStatus: cooldownEntry.status,
          cachedAt: new Date(staleEntry.cachedAtMs).toISOString(),
          items: staleEntry.items,
        });
        return;
      }
      const retryAfterSec = Math.max(
        1,
        Math.ceil((RSS_ERROR_COOLDOWN_MS - (Date.now() - cooldownEntry.cachedAtMs)) / 1000)
      );
      res.setHeader('X-Qryntex-Cooldown', 'HIT');
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(cooldownEntry.status).json({
        status: 'error',
        httpStatus: cooldownEntry.status,
        cooledDown: true,
        retryAfterSec,
        message: `Upstream returned HTTP ${cooldownEntry.status} (cooldown active)`,
      });
      return;
    }

    const MAX_RSS_BYTES = 2 * 1024 * 1024;
    const MAX_REDIRECTS = 3;

    const t0 = Date.now();
    try {
      let currentUrl = cacheKey;
      let upstream: Response | null = null;

      for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
        const hopParsed = new URL(currentUrl);
        if (
          hopParsed.protocol !== 'https:' ||
          !ALLOWED_RSS_HOSTS.has(hopParsed.hostname.toLowerCase())
        ) {
          setRssErrorCooldown(cacheKey, 403);
          res.status(403).json({ status: 'error', message: 'Redirect host not in allowlist' });
          return;
        }

        const resp = await fetch(currentUrl, {
          headers: {
            'User-Agent': 'QRYNTEX-FeedReader/1.1 (+https://x.com/QryntexHQ)',
            Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
          },
          redirect: 'manual',
          signal: AbortSignal.timeout(8500),
        });

        if (resp.status >= 300 && resp.status < 400) {
          const location = resp.headers.get('location');
          if (!location || hop === MAX_REDIRECTS) {
            res.status(502).json({ status: 'error', message: 'RSS redirect limit exceeded' });
            return;
          }
          currentUrl = new URL(location, currentUrl).toString();
          continue;
        }

        upstream = resp;
        break;
      }

      if (!upstream) {
        res.status(502).json({ status: 'error', message: 'Upstream RSS fetch failed' });
        return;
      }

      const latencyMs = Date.now() - t0;
      res.setHeader('X-Qryntex-Latency-Ms', String(latencyMs));

      if (!upstream.ok) {
        if (upstream.status === 403 || upstream.status === 429) {
          setRssErrorCooldown(cacheKey, upstream.status);
        }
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

      const contentLengthHeader = Number(upstream.headers.get('content-length') || 0);
      if (contentLengthHeader > MAX_RSS_BYTES) {
        res.status(413).json({ status: 'error', message: 'RSS response exceeded size limit' });
        return;
      }

      const buf = await upstream.arrayBuffer();
      if (buf.byteLength > MAX_RSS_BYTES) {
        res.status(413).json({ status: 'error', message: 'RSS response exceeded size limit' });
        return;
      }
      const xml = new TextDecoder('utf-8').decode(buf);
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
    } catch {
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
        message: 'Upstream RSS fetch failed',
      });
    }
  });

  // Strict allowlisted read-only CoinGecko v3 GET proxy with caching & 429 cooldown
  app.get('/api/cg', async (req, res) => {
    const rawPath = typeof req.query.path === 'string' ? req.query.path.trim().replace(/^\/+/, '') : '';
    const allowedParams = ALLOWED_CG_PARAMS[rawPath];
    if (!rawPath || !allowedParams) {
      res.status(403).json({ status: 'error', message: 'CoinGecko endpoint path not in allowlist' });
      return;
    }

    const upstreamUrl = new URL(`https://api.coingecko.com/api/v3/${rawPath}`);
    for (const [k, v] of Object.entries(req.query)) {
      if (k === 'path' || !allowedParams.has(k) || typeof v !== 'string') continue;
      const trimmed = v.trim();
      if (!trimmed || trimmed.length > 260 || !/^[a-zA-Z0-9_,.-]+$/.test(trimmed)) {
        res.status(400).json({ status: 'error', message: `Invalid query parameter: ${k}` });
        return;
      }
      if (k === 'per_page') {
        const n = Math.min(100, Math.max(1, Math.floor(Number(trimmed) || 25)));
        upstreamUrl.searchParams.set(k, String(n));
      } else if (k === 'page') {
        const n = Math.min(20, Math.max(1, Math.floor(Number(trimmed) || 1)));
        upstreamUrl.searchParams.set(k, String(n));
      } else {
        upstreamUrl.searchParams.set(k, trimmed);
      }
    }

    const cacheKey = upstreamUrl.toString();
    const cached = cgCache.get(cacheKey);
    const now = Date.now();
    if (cached && now - cached.cachedAtMs < CG_CACHE_TTL_MS) {
      res.setHeader('X-Qryntex-Cache', 'HIT');
      res.json(cached.payload);
      return;
    }

    if (now < cgRateLimitedUntilMs) {
      if (cached) {
        res.setHeader('X-Qryntex-Cache', 'STALE');
        res.setHeader('X-Qryntex-Cooldown', 'HIT');
        res.json(cached.payload);
        return;
      }
      const retryAfterSec = Math.max(1, Math.ceil((cgRateLimitedUntilMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        status: 'error',
        degraded: true,
        cooledDown: true,
        retryAfterSec,
        message: 'CoinGecko public API rate-limit cooldown active.',
      });
      return;
    }

    try {
      const upstream = await fetch(cacheKey, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'QRYNTEX-MarketProxy/1.0',
        },
        signal: AbortSignal.timeout(8000),
      });

      if (upstream.status === 429) {
        cgRateLimitedUntilMs = Date.now() + CG_COOLDOWN_MS;
        if (cached) {
          res.setHeader('X-Qryntex-Cache', 'STALE');
          res.setHeader('X-Qryntex-Cooldown', 'HIT');
          res.json(cached.payload);
          return;
        }
        res.setHeader('Retry-After', String(Math.round(CG_COOLDOWN_MS / 1000)));
        res.status(429).json({
          status: 'error',
          degraded: true,
          cooledDown: true,
          retryAfterSec: Math.round(CG_COOLDOWN_MS / 1000),
          message: 'CoinGecko public API returned HTTP 429; cooldown started.',
        });
        return;
      }

      if (!upstream.ok) {
        if (cached) {
          res.setHeader('X-Qryntex-Cache', 'STALE');
          res.json(cached.payload);
          return;
        }
        res.status(upstream.status).json({
          status: 'error',
          degraded: true,
          httpStatus: upstream.status,
          message: `CoinGecko upstream returned HTTP ${upstream.status}`,
        });
        return;
      }

      const contentLengthHeader = Number(upstream.headers.get('content-length') || 0);
      if (contentLengthHeader > 2 * 1024 * 1024) {
        res.status(413).json({ status: 'error', message: 'Upstream response exceeded size limit' });
        return;
      }
      const rawText = await upstream.text();
      if (rawText.length > 2 * 1024 * 1024) {
        res.status(413).json({ status: 'error', message: 'Upstream response exceeded size limit' });
        return;
      }
      const payload = JSON.parse(rawText) as unknown;
      setBoundedMapEntry(cgCache, cacheKey, { cachedAtMs: Date.now(), payload }, MAX_CG_CACHE_ENTRIES);
      res.setHeader('X-Qryntex-Cache', 'MISS');
      res.json(payload);
    } catch {
      if (cached) {
        res.setHeader('X-Qryntex-Cache', 'STALE');
        res.json(cached.payload);
        return;
      }
      res.status(502).json({
        status: 'error',
        degraded: true,
        message: 'CoinGecko upstream request failed.',
      });
    }
  });

  // Fixed-host read-only Clanker token factory proxy (avoids browser CORS error)
  app.get('/api/clanker', async (req, res) => {
    const pageRaw = Number(req.query.page || 1);
    const limitRaw = Number(req.query.limit || 12);
    const page = Number.isFinite(pageRaw) ? Math.min(5, Math.max(1, Math.floor(pageRaw))) : 1;
    const limit = Number.isFinite(limitRaw) ? Math.min(25, Math.max(1, Math.floor(limitRaw))) : 12;
    const cacheKey = `https://www.clanker.world/api/tokens?page=${page}&limit=${limit}`;
    const cached = clankerCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAtMs < CLANKER_CACHE_TTL_MS) {
      res.setHeader('X-Qryntex-Cache', 'HIT');
      res.json(cached.payload);
      return;
    }

    try {
      const upstream = await fetch(cacheKey, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'QRYNTEX-MarketProxy/1.0',
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!upstream.ok) {
        if (cached) {
          res.setHeader('X-Qryntex-Cache', 'STALE');
          res.json(cached.payload);
          return;
        }
        res.status(upstream.status).json({
          status: 'error',
          degraded: true,
          httpStatus: upstream.status,
          message: `Clanker upstream returned HTTP ${upstream.status}`,
        });
        return;
      }

      const rawText = await upstream.text();
      if (rawText.length > 2 * 1024 * 1024) {
        res.status(413).json({ status: 'error', message: 'Upstream response exceeded size limit' });
        return;
      }
      const payload = JSON.parse(rawText) as unknown;
      setBoundedMapEntry(
        clankerCache,
        cacheKey,
        { cachedAtMs: Date.now(), payload },
        MAX_CLANKER_CACHE_ENTRIES
      );
      res.setHeader('X-Qryntex-Cache', 'MISS');
      res.json(payload);
    } catch {
      if (cached) {
        res.setHeader('X-Qryntex-Cache', 'STALE');
        res.json(cached.payload);
        return;
      }
      res.status(502).json({
        status: 'error',
        degraded: true,
        message: 'Clanker upstream request failed.',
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

  app.use((_err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ status: 'error', message: 'Internal server error.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QRYNTEX server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
