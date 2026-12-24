import { recordHealthLog } from '../services/healthRegistry';
import type { ProjectProfile, ResearchArticle } from '../types';
import type {
  ArticleFreshness,
  ArticleIntelligenceCategory,
  ArticleItem,
  ArticleSourceCategory,
  ArticleSourceConfig,
  ArticleSummaryStatus,
  DeterministicArticleBrief,
  IntelligenceFeedSnapshot,
  SourceFetchTelemetry,
} from '../types/articles';

const NEWS_ENGINE_CACHE_KEY = 'qryntex_news_intel_cache_v4';
const CACHE_FRESH_TTL_MS = 5 * 60 * 1000; // 5 minutes fresh cache
const CACHE_STALE_MAX_MS = 6 * 60 * 60 * 1000; // 6 hours stale fallback limit
const FETCH_TIMEOUT_MS = 9500;

export const DEFAULT_ARTICLE_SOURCE_REGISTRY: ArticleSourceConfig[] = [
  // Primary Market Aggregators & Academies (CoinMarketCap, CoinGecko, CryptoRank)
  {
    id: 'src-coinmarketcap-articles',
    name: 'CoinMarketCap Academy',
    sourceCategory: 'Research',
    feedType: 'rss',
    feedUrl:
      'https://news.google.com/rss/search?q=site:coinmarketcap.com/academy+OR+site:coinmarketcap.com/community/articles&hl=en-US&gl=US&ceid=US:en',
    siteUrl: 'https://coinmarketcap.com/academy/',
    enabled: true,
    defaultCategory: 'Educational Articles',
    notes: 'Live articles, guides, and deep dives indexed from CoinMarketCap Academy & Community Articles.',
  },
  {
    id: 'src-coingecko-learn',
    name: 'CoinGecko Learn',
    sourceCategory: 'Research',
    feedType: 'rss',
    feedUrl:
      'https://news.google.com/rss/search?q=site:coingecko.com/learn&hl=en-US&gl=US&ceid=US:en',
    siteUrl: 'https://www.coingecko.com/learn',
    enabled: true,
    defaultCategory: 'Educational Articles',
    notes: 'Live CoinGecko Learn tutorials, DeFi methodology guides, and Web3 explainers.',
  },
  {
    id: 'src-cryptorank-articles',
    name: 'CryptoRank Insights',
    sourceCategory: 'Research',
    feedType: 'rss',
    feedUrl:
      'https://news.google.com/rss/search?q=site:cryptorank.io/insights+OR+site:cryptorank.io/news&hl=en-US&gl=US&ceid=US:en',
    siteUrl: 'https://cryptorank.io/insights',
    enabled: true,
    defaultCategory: 'Research Articles',
    notes: 'Live fundraising intelligence, token unlock briefs, and market insights from CryptoRank.',
  },
  // Official Exchange Portals (Categorized by Native Exchange Taxonomies)
  {
    id: 'src-binance-cms',
    name: 'Binance Announcements',
    sourceCategory: 'Exchange',
    feedType: 'binance_cms',
    feedUrl:
      'https://www.binance.com/bapi/apex/v1/public/apex/cms/article/list/query?type=1&pageNo=1&pageSize=15',
    siteUrl: 'https://www.binance.com/en/support/announcement',
    enabled: true,
    defaultCategory: 'Market Reports',
    notes:
      'Official Binance CMS catalogs: New Cryptocurrency Listing, Latest Binance News, Latest Activities, Crypto Airdrop, Delisting, API & Maintenance Updates.',
  },
  {
    id: 'src-coinbase-blog',
    name: 'Coinbase Blog',
    sourceCategory: 'Exchange',
    feedType: 'rss',
    feedUrl: 'https://medium.com/feed/the-coinbase-blog',
    siteUrl: 'https://www.coinbase.com/blog',
    enabled: true,
    defaultCategory: 'Market Reports',
    notes: 'Official Coinbase announcements, engineering notes, policy updates, and product launches.',
  },
  {
    id: 'src-coinbase-learn',
    name: 'Coinbase Learn',
    sourceCategory: 'Exchange',
    feedType: 'rss',
    feedUrl: 'https://news.google.com/rss/search?q=site:coinbase.com/learn&hl=en-US&gl=US&ceid=US:en',
    siteUrl: 'https://www.coinbase.com/learn',
    enabled: true,
    defaultCategory: 'Educational Articles',
    notes: 'Official Coinbase Learn educational explainers covering crypto fundamentals, wallets, staking, and security.',
  },
  {
    id: 'src-kraken-blog',
    name: 'Kraken Blog',
    sourceCategory: 'Exchange',
    feedType: 'rss',
    feedUrl: 'https://blog.kraken.com/feed',
    siteUrl: 'https://blog.kraken.com',
    enabled: true,
    defaultCategory: 'Market Reports',
    notes: 'Kraken Pro product launches, listings, security engineering posts, and market notes.',
  },
  {
    id: 'src-bybit-announcements',
    name: 'Bybit Announcements',
    sourceCategory: 'Exchange',
    feedType: 'bybit_announcements',
    feedUrl: 'https://api.bybit.com/v5/announcements/index?locale=en-US&limit=25',
    siteUrl: 'https://announcements.bybit.com',
    enabled: true,
    defaultCategory: 'Market Reports',
    notes:
      'Official Bybit v5 announcement center: New Listings, Latest Bybit News, Latest Activities, and Maintenance Updates.',
  },
  {
    id: 'src-cryptocom-news',
    name: 'Crypto.com Newsroom',
    sourceCategory: 'Exchange',
    feedType: 'rss',
    feedUrl: 'https://news.google.com/rss/search?q=site:crypto.com&hl=en-US&gl=US&ceid=US:en',
    siteUrl: 'https://crypto.com/en/company-news',
    enabled: true,
    defaultCategory: 'Market Reports',
    notes: 'Crypto.com exchange, regulatory, and research releases indexed from crypto.com.',
  },

  // Primary Publications
  {
    id: 'src-coindesk',
    name: 'CoinDesk',
    sourceCategory: 'Publication',
    feedType: 'rss',
    feedUrl: 'https://www.coindesk.com/arc/outboundfeeds/rss/',
    siteUrl: 'https://www.coindesk.com',
    enabled: true,
    defaultCategory: 'Market Reports',
    notes: 'Primary institutional news, regulation, ETFs, and market structure.',
  },
  {
    id: 'src-cointelegraph',
    name: 'Cointelegraph',
    sourceCategory: 'Publication',
    feedType: 'rss',
    feedUrl: 'https://cointelegraph.com/rss',
    siteUrl: 'https://cointelegraph.com',
    enabled: true,
    defaultCategory: 'Market Reports',
    notes: 'Multi-chain market news, L1/L2 developments, and industry reporting.',
  },
  {
    id: 'src-the-block',
    name: 'The Block',
    sourceCategory: 'Publication',
    feedType: 'rss',
    feedUrl: 'https://www.theblock.co/rss.xml',
    siteUrl: 'https://www.theblock.co',
    enabled: true,
    defaultCategory: 'Market Reports',
    notes: 'Capital markets, venture funding, and digital asset infrastructure.',
  },
  {
    id: 'src-decrypt',
    name: 'Decrypt',
    sourceCategory: 'Publication',
    feedType: 'rss',
    feedUrl: 'https://decrypt.co/feed',
    siteUrl: 'https://decrypt.co',
    enabled: true,
    defaultCategory: 'Educational Articles',
    notes: 'Web3 consumer apps, explainers, AI + crypto, protocol upgrades, and culture.',
  },
  {
    id: 'src-dlnews',
    name: 'DL News',
    sourceCategory: 'Publication',
    feedType: 'rss',
    feedUrl: 'https://www.dlnews.com/arc/outboundfeeds/rss/',
    siteUrl: 'https://www.dlnews.com',
    enabled: true,
    defaultCategory: 'Research Articles',
    notes: 'DeFi governance, security investigations, and regulatory research.',
  },
  {
    id: 'src-blockworks',
    name: 'Blockworks',
    sourceCategory: 'Publication',
    feedType: 'rss',
    feedUrl: 'https://blockworks.co/feed',
    siteUrl: 'https://blockworks.co',
    enabled: true,
    defaultCategory: 'Market Reports',
    notes: 'Macro liquidity, institutional adoption, and protocol economics.',
  },
  {
    id: 'src-the-defiant',
    name: 'The Defiant',
    sourceCategory: 'Publication',
    feedType: 'rss',
    feedUrl: 'https://thedefiant.io/feed',
    siteUrl: 'https://thedefiant.io',
    enabled: true,
    defaultCategory: 'Research Articles',
    notes: 'DeFi protocols, stablecoins, restaking, and onchain analysis.',
  },
  {
    id: 'src-bitcoin-magazine',
    name: 'Bitcoin Magazine',
    sourceCategory: 'Publication',
    feedType: 'rss',
    feedUrl: 'https://bitcoinmagazine.com/feed',
    siteUrl: 'https://bitcoinmagazine.com',
    enabled: true,
    defaultCategory: 'Market Reports',
    notes: 'Bitcoin protocol engineering, Lightning, and sovereign macro coverage.',
  },

  // Research & Ecosystem
  {
    id: 'src-messari',
    name: 'Messari',
    sourceCategory: 'Research',
    feedType: 'rss',
    feedUrl: 'https://messari.io/rss',
    siteUrl: 'https://messari.io/research',
    enabled: false,
    defaultCategory: 'Research Articles',
    notes: 'Paused from live RSS sync: verified messari.io/rss currently mirrors identical Blockworks RSS payload (deduplicated).',
  },
  {
    id: 'src-glassnode',
    name: 'Glassnode Insights',
    sourceCategory: 'Research',
    feedType: 'rss',
    feedUrl: 'https://insights.glassnode.com/rss/',
    siteUrl: 'https://insights.glassnode.com',
    enabled: true,
    defaultCategory: 'Market Reports',
    notes: 'On-chain capital flows, UTXO/realized-cap analytics, and derivatives positioning.',
  },
  {
    id: 'src-ethereum-foundation',
    name: 'Ethereum Foundation',
    sourceCategory: 'Research',
    feedType: 'rss',
    feedUrl: 'https://blog.ethereum.org/feed.xml',
    siteUrl: 'https://blog.ethereum.org',
    enabled: true,
    defaultCategory: 'Research Articles',
    notes: 'Core protocol upgrades, EF research grants, and roadmap milestones.',
  },

  // First-Party Qryntex Original
  {
    id: 'src-qryntex-original',
    name: 'Qryntex Original Research',
    sourceCategory: 'Qryntex Original',
    feedType: 'internal',
    feedUrl: 'local://qryntex-research-desk',
    siteUrl: 'https://x.com/QryntexHQ',
    enabled: true,
    defaultCategory: 'Educational Articles',
    notes: 'First-party playbooks, multi-chain education, and evidence-based research memos.',
  },
];

const ENTITY_DICTIONARY: Array<{ pattern: RegExp; tag: string }> = [
  { pattern: /\b(bitcoin|btc)\b/i, tag: 'BTC' },
  { pattern: /\b(ethereum|eth|eip-\d+|pectra|dencun)\b/i, tag: 'Ethereum' },
  { pattern: /\b(solana|sol|firedancer)\b/i, tag: 'Solana' },
  { pattern: /\b(base chain|on base|\bbase\b)\b/i, tag: 'Base' },
  { pattern: /\b(arbitrum|arb)\b/i, tag: 'Arbitrum' },
  { pattern: /\b(optimism|op stack|\bop\b)\b/i, tag: 'Optimism' },
  { pattern: /\b(polygon|pol|matic)\b/i, tag: 'Polygon' },
  { pattern: /\b(bnb chain|binance|bsc|bnb)\b/i, tag: 'BNB Chain' },
  { pattern: /\b(avalanche|avax)\b/i, tag: 'Avalanche' },
  { pattern: /\b(sui)\b/i, tag: 'Sui' },
  { pattern: /\b(ton|toncoin)\b/i, tag: 'TON' },
  { pattern: /\b(usdc|circle|usdt|tether|stablecoin)\b/i, tag: 'Stablecoins' },
  { pattern: /\b(rwa|treasur|blackrock|buidl|ondo)\b/i, tag: 'RWA' },
  { pattern: /\b(eigenlayer|restaking|avs)\b/i, tag: 'EigenLayer' },
  { pattern: /\b(aave|lending)\b/i, tag: 'Aave' },
  { pattern: /\b(uniswap|dex|amm)\b/i, tag: 'Uniswap' },
  { pattern: /\b(jupiter|raydium)\b/i, tag: 'Solana DeFi' },
  { pattern: /\b(aerodrome)\b/i, tag: 'Aerodrome' },
  { pattern: /\b(layerzero|bridge|cross-chain)\b/i, tag: 'Cross-Chain' },
  { pattern: /\b(etf|sec|cftc|mica|regulation|treasury)\b/i, tag: 'Policy & Macro' },
  { pattern: /\b(ai agent|artificial intelligence|llm|bittensor|compute)\b/i, tag: 'AI + Web3' },
  { pattern: /\b(exploit|hack|phishing|audit|security|vulnerability)\b/i, tag: 'Security' },
  { pattern: /\b(airdrop|tokenomics|unlock|vesting|governance|dao)\b/i, tag: 'Tokenomics' },
  { pattern: /\b(funding|series [abc]|seed round|venture|vc)\b/i, tag: 'Venture' },
];

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'in', 'on', 'at', 'for', 'to', 'of', 'and', 'or', 'is', 'are', 'was',
  'were', 'with', 'as', 'by', 'from', 'that', 'this', 'its', 'how', 'why', 'what', 'new',
  'over', 'into', 'amid', 'after', 'before', 'says', 'report', 'crypto', 'web3', 'market',
]);

export function stripHtml(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCanonicalUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const path = parsed.pathname.replace(/\/+$/, '').toLowerCase() || '/';
    return `${parsed.protocol}//${host}${path}`;
  } catch {
    return trimmed.split(/[?#]/)[0].replace(/\/+$/, '').toLowerCase();
  }
}

export function normalizeHeadlinePrefix(headline: string): string {
  const cleaned = headline
    .toLowerCase()
    .replace(/^(breaking|update|exclusive|opinion|watch|listen)\s*[:|-]\s*/i, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 64);
}

function getMeaningfulTokens(headline: string): string[] {
  return normalizeHeadlinePrefix(headline)
    .split(' ')
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
}

function isNearDuplicateStory(a: string, b: string): boolean {
  const prefixA = normalizeHeadlinePrefix(a);
  const prefixB = normalizeHeadlinePrefix(b);
  if (!prefixA || !prefixB) return false;
  if (prefixA === prefixB) return true;
  if (prefixA.length >= 28 && prefixB.length >= 28) {
    const shorter = Math.min(prefixA.length, prefixB.length, 40);
    if (prefixA.slice(0, shorter) === prefixB.slice(0, shorter)) {
      return true;
    }
  }
  const tokensA = new Set(getMeaningfulTokens(a));
  const tokensB = new Set(getMeaningfulTokens(b));
  if (tokensA.size < 4 || tokensB.size < 4) return false;
  let intersection = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union > 0 && intersection / union >= 0.65;
}

export function extractTags(text: string, fallbackChain?: string): string[] {
  const found: string[] = [];
  for (const entry of ENTITY_DICTIONARY) {
    if (entry.pattern.test(text) && !found.includes(entry.tag)) {
      found.push(entry.tag);
    }
    if (found.length >= 5) break;
  }
  if (fallbackChain && fallbackChain !== 'all') {
    const formatted =
      fallbackChain.charAt(0).toUpperCase() + fallbackChain.slice(1).toLowerCase();
    if (!found.includes(formatted)) {
      found.unshift(formatted);
    }
  }
  return found.slice(0, 5);
}

function stripGoogleNewsTitleSuffix(headline: string): string {
  return headline
    .replace(/\s+-\s+(CoinMarketCap|CoinGecko|CryptoRank|Coinbase|Crypto\.com|Binance|Kraken|Bybit)$/i, '')
    .trim();
}

function classifyArticleCategory(
  headline: string,
  excerpt: string,
  source: ArticleSourceConfig
): ArticleIntelligenceCategory {
  if (source.id === 'src-coinbase-learn' || source.id === 'src-coingecko-learn') {
    return 'Educational Articles';
  }
  const text = `${headline} ${excerpt}`.toLowerCase();

  // 1. Educational Articles (tutorials, beginner guides, security hygiene, how-tos, explainers)
  if (
    /\b(guide|explained|beginner|how to|101|tutorial|academy|learn|what is|playbook|primer|basics|checklist|step-by-step|self-custody|seed phrase|wallet security|avoid scam|glossary)\b/.test(
      text
    )
  ) {
    return 'Educational Articles';
  }

  // 2. Research Articles (protocol architecture, deep dives, tokenomics, EIPs, security engineering, DeFi mechanics)
  if (
    /\b(research|deep dive|tokenomics|architecture|eip-\d+|zk|zero-knowledge|rollup|restaking|consensus|whitepaper|cryptograph|protocol upgrade|validator|mev|governance framework|security audit|vulnerability|devcon|thesis)\b/.test(
      text
    )
  ) {
    return 'Research Articles';
  }

  // 3. Market Reports (price action, ETF/capital flows, trading, exchange listings, macro, funding, quarterly market digests)
  if (
    /\b(report|weekly|monthly|quarterly|market|etf|price|rally|surge|drop|inflow|outflow|volume|liquidity|sec|fed|macro|inflation|listing|delisting|trading|futures|options|open interest|dominance|raises|funding|series [abc]|seed round)\b/.test(
      text
    )
  ) {
    return 'Market Reports';
  }

  if (
    source.defaultCategory === 'Educational Articles' ||
    source.defaultCategory === 'Research Articles' ||
    source.defaultCategory === 'Market Reports'
  ) {
    return source.defaultCategory;
  }
  return source.sourceCategory === 'Research' ? 'Research Articles' : 'Market Reports';
}

function parseIsoTimestamp(rawDate?: string | number | null): string {
  if (typeof rawDate === 'number' && Number.isFinite(rawDate)) {
    const ms = rawDate > 1e12 ? rawDate : rawDate * 1000;
    return new Date(ms).toISOString();
  }
  if (typeof rawDate === 'string' && rawDate.trim()) {
    const parsed = Date.parse(rawDate.trim());
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return new Date().toISOString();
}

function makeShortSummaryFromExcerpt(excerpt: string, sourceName: string): {
  summaryStatus: ArticleSummaryStatus;
  cleanExcerpt: string;
} {
  const clean = stripHtml(excerpt);
  if (!clean) {
    return { summaryStatus: 'unavailable', cleanExcerpt: '' };
  }
  if (clean.length < 48) {
    return { summaryStatus: 'excerpt-only', cleanExcerpt: clean };
  }
  const clipped =
    clean.length > 260 ? `${clean.slice(0, 257).replace(/\s+\S*$/, '')}...` : clean;
  if (clipped.toLowerCase().startsWith(sourceName.toLowerCase())) {
    return { summaryStatus: 'generated', cleanExcerpt: clipped };
  }
  return { summaryStatus: 'generated', cleanExcerpt: clipped };
}

function normalizeCryptoComparePublisher(rawName: string): {
  id: string;
  name: string;
} {
  const lower = (rawName || '').toLowerCase();
  if (lower.includes('coindesk')) return { id: 'src-coindesk', name: 'CoinDesk' };
  if (lower.includes('cointelegraph')) return { id: 'src-cointelegraph', name: 'Cointelegraph' };
  if (lower.includes('decrypt')) return { id: 'src-decrypt', name: 'Decrypt' };
  if (lower.includes('theblock') || lower.includes('the block')) {
    return { id: 'src-the-block', name: 'The Block' };
  }
  if (lower.includes('blockworks')) return { id: 'src-blockworks', name: 'Blockworks' };
  if (lower.includes('defiant')) return { id: 'src-the-defiant', name: 'The Defiant' };
  if (lower.includes('dlnews') || lower.includes('dl news')) {
    return { id: 'src-dlnews', name: 'DL News' };
  }
  if (lower.includes('bitcoinmagazine') || lower.includes('bitcoin magazine')) {
    return { id: 'src-bitcoin-magazine', name: 'Bitcoin Magazine' };
  }
  return {
    id: `cc-${lower.replace(/[^a-z0-9]/g, '').slice(0, 16) || 'wire'}`,
    name: rawName.trim() || 'CryptoCompare Wire',
  };
}

export function convertCuratedOriginalsToItems(
  originals: ResearchArticle[],
  fetchedAt: string
): ArticleItem[] {
  return (originals || []).map((art) => {
    const combinedText = `${art.title} ${art.summary} ${art.body}`;
    const tags = extractTags(combinedText, art.chainTag);
    const cat: ArticleIntelligenceCategory =
      art.category === 'Beginner Guides' ||
      art.category === 'Crypto Education' ||
      art.category === 'Security & Anti-Scam'
        ? 'Educational Articles'
        : art.category === 'Macro & Finance'
        ? 'Market Reports'
        : 'Research Articles';

    return {
      id: `orig-${art.id}`,
      headline: art.title,
      sourceId: 'src-qryntex-original',
      sourceName: art.sourceName || 'Qryntex Research Desk',
      sourceCategory: 'Qryntex Original',
      originalUrl: art.sourceUrl || 'https://x.com/QryntexHQ',
      publishedAt: parseIsoTimestamp(art.publishedAt),
      fetchedAt,
      category: cat,
      tags: tags.length > 0 ? tags : ['Multi-Chain', 'Research'],
      excerpt: art.summary,
      isExternal: false,
      summaryStatus: 'generated',
      freshness: 'live',
      author: art.author,
      readingTimeMin: art.readingTimeMin,
      isFeatured: Boolean(art.isFeatured),
      fullBody: art.body,
      keyTakeaways: art.keyTakeaways,
    };
  });
}

const NEWS_RSS_COOLDOWN_MS = 5 * 60 * 1000;
const newsRssCooldownMap = new Map<string, { untilMs: number; status: number }>();

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!response.ok) {
      let detail = '';
      try {
        const errPayload = (await response.json()) as { message?: string };
        if (errPayload?.message) detail = ` - ${errPayload.message}`;
      } catch {
        // Ignore non-JSON error bodies
      }
      throw new Error(`HTTP ${response.status}${detail}`);
    }
    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

interface Rss2JsonResponse {
  status?: string;
  message?: string;
  cached?: boolean;
  stale?: boolean;
  cachedAt?: string;
  collectedAt?: string;
  upstreamStatus?: number;
  feed?: {
    image?: string;
  };
  items?: Array<{
    guid?: string;
    title?: string;
    link?: string;
    pubDate?: string;
    author?: string;
    thumbnail?: string;
    categories?: string[];
    enclosure?: { link?: string; type?: string };
    description?: string;
    content?: string;
  }>;
}

interface BinanceCmsResponse {
  code?: string;
  data?: {
    catalogs?: Array<{
      catalogId?: number;
      catalogName?: string;
      articles?: Array<{
        id?: number;
        code?: string;
        title?: string;
        type?: number;
        releaseDate?: number;
      }>;
    }>;
  };
}

interface BybitAnnouncementResponse {
  retCode?: number;
  result?: {
    list?: Array<{
      title?: string;
      description?: string;
      type?: { title?: string; key?: string };
      tags?: string[];
      url?: string;
      dateTimestamp?: number;
      publishTime?: number;
    }>;
  };
}

function normalizeNativeCategory(raw: string | undefined, fallback: string): string {
  if (!raw || !raw.trim()) return fallback;
  const clean = stripHtml(raw)
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return fallback;
  // Convert slug-cased Medium tags like "company news" to Title Case
  return clean
    .split(' ')
    .map((w) => (w.length <= 3 && w === w.toUpperCase() ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

interface CryptoCompareResponse {
  Data?: Array<{
    id?: string;
    title?: string;
    url?: string;
    body?: string;
    imageurl?: string;
    published_on?: number;
    tags?: string;
    categories?: string;
    source_info?: { name?: string };
    source?: string;
  }>;
}

function pickThumbnailUrl(
  rawThumb?: string,
  enclosure?: { link?: string; type?: string }
): string | undefined {
  const candidate = (rawThumb || enclosure?.link || '').trim();
  if (!candidate) return undefined;
  if (!/^https?:\/\//i.test(candidate)) return undefined;
  if (candidate.endsWith('.mp3') || candidate.endsWith('.mp4')) return undefined;
  return candidate;
}

export function deduplicateAndClusterArticles(
  rawItems: ArticleItem[],
  telemetryBySource: Map<string, SourceFetchTelemetry>
): { items: ArticleItem[]; totalDuplicatesRemoved: number } {
  const sorted = [...rawItems].sort((a, b) => {
    if (a.isFeatured && !b.isFeatured) return -1;
    if (!a.isFeatured && b.isFeatured) return 1;
    return b.publishedAt.localeCompare(a.publishedAt);
  });

  const seenCanonicalUrls = new Set<string>();
  const seenExactHeadlines = new Set<string>();
  const kept: ArticleItem[] = [];
  let totalDuplicatesRemoved = 0;

  for (const item of sorted) {
    const canonical = normalizeCanonicalUrl(item.originalUrl);
    const headlineKey = normalizeHeadlinePrefix(item.headline);

    if ((canonical && seenCanonicalUrls.has(canonical)) || (headlineKey && seenExactHeadlines.has(headlineKey))) {
      // Exact duplicate URL or exact headline match
      totalDuplicatesRemoved += 1;
      const t = telemetryBySource.get(item.sourceId);
      if (t) t.duplicatesRemoved += 1;
      continue;
    }

    // Check if another publisher already covered the same story
    const clusterMatch = kept.find(
      (existing) =>
        existing.sourceId !== item.sourceId &&
        isNearDuplicateStory(existing.headline, item.headline)
    );

    if (clusterMatch) {
      totalDuplicatesRemoved += 1;
      const t = telemetryBySource.get(item.sourceId);
      if (t) t.duplicatesRemoved += 1;

      const existingCoverage = clusterMatch.relatedCoverage || [];
      const alreadyLinked = existingCoverage.some(
        (c) => normalizeCanonicalUrl(c.originalUrl) === canonical || c.sourceId === item.sourceId
      );
      if (!alreadyLinked && existingCoverage.length < 4) {
        clusterMatch.relatedCoverage = [
          ...existingCoverage,
          {
            sourceId: item.sourceId,
            sourceName: item.sourceName,
            sourceCategory: item.sourceCategory,
            originalUrl: item.originalUrl,
            publishedAt: item.publishedAt,
          },
        ];
      }
      if (canonical) seenCanonicalUrls.add(canonical);
      continue;
    }

    if (canonical) seenCanonicalUrls.add(canonical);
    if (headlineKey) seenExactHeadlines.add(headlineKey);
    kept.push(item);
  }

  return { items: kept, totalDuplicatesRemoved };
}

function readCachedSnapshot(): {
  snapshot: IntelligenceFeedSnapshot;
  ageMs: number;
} | null {
  try {
    const raw = window.localStorage.getItem(NEWS_ENGINE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as IntelligenceFeedSnapshot;
    if (!parsed || !Array.isArray(parsed.items) || !parsed.fetchedAt) return null;
    const ageMs = Date.now() - Date.parse(parsed.fetchedAt);
    if (!Number.isFinite(ageMs) || ageMs < 0) return null;
    return { snapshot: parsed, ageMs };
  } catch {
    return null;
  }
}

function writeCachedSnapshot(snapshot: IntelligenceFeedSnapshot): void {
  try {
    window.localStorage.setItem(NEWS_ENGINE_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore localStorage quota errors
  }
}

function classifyFailureNote(err: unknown, messageFromApi?: string): {
  status: 'unavailable' | 'restricted';
  note: string;
} {
  const msg = `${messageFromApi || ''} ${err instanceof Error ? err.message : String(err || '')}`.toLowerCase();
  if (
    msg.includes('403') ||
    msg.includes('401') ||
    msg.includes('429') ||
    msg.includes('cloudflare') ||
    msg.includes('vercel') ||
    msg.includes('anti-bot') ||
    msg.includes('rate limit') ||
    msg.includes('forbidden') ||
    msg.includes('blocked')
  ) {
    return {
      status: 'restricted',
      note: 'Upstream feed restricted or protected by anti-bot/auth checks in this session.',
    };
  }
  if (msg.includes('abort') || msg.includes('timeout')) {
    return {
      status: 'unavailable',
      note: 'Request timed out during browser session check.',
    };
  }
  return {
    status: 'unavailable',
    note: messageFromApi || 'RSS/API feed did not return parseable items in this browser session.',
  };
}

export async function fetchIntelligenceFeeds(
  sources: ArticleSourceConfig[],
  curatedOriginals: ResearchArticle[],
  options: { forceRefresh?: boolean } = {}
): Promise<IntelligenceFeedSnapshot> {
  const activeRegistry =
    Array.isArray(sources) && sources.length > 0
      ? sources
      : DEFAULT_ARTICLE_SOURCE_REGISTRY;

  const cached = !options.forceRefresh ? readCachedSnapshot() : null;
  if (cached && cached.ageMs <= CACHE_FRESH_TTL_MS) {
    // Re-hydrate Qryntex Originals fresh from current config while using cached external items
    const nowIso = new Date().toISOString();
    const freshOriginals = convertCuratedOriginalsToItems(curatedOriginals, nowIso);
    const cachedExternal = cached.snapshot.items
      .filter((it) => it.isExternal)
      .map((it) => ({
        ...it,
        freshness: 'cached' as ArticleFreshness,
      }));

    const telemetryMap = new Map<string, SourceFetchTelemetry>();
    const mergedTelemetry = activeRegistry.map((src): SourceFetchTelemetry => {
      const prev = cached.snapshot.telemetry.find((t) => t.sourceId === src.id);
      const t: SourceFetchTelemetry = {
        sourceId: src.id,
        sourceName: src.name,
        sourceCategory: src.sourceCategory,
        feedUrl: src.feedUrl,
        siteUrl: src.siteUrl,
        enabled: src.enabled,
        status: !src.enabled
          ? 'unavailable'
          : src.feedType === 'internal'
          ? 'live'
          : prev?.status === 'live'
          ? 'cached'
          : prev?.status || 'cached',
        lastSuccessfulFetch:
          src.feedType === 'internal' ? nowIso : prev?.lastSuccessfulFetch || null,
        latestPublishedAt: prev?.latestPublishedAt || null,
        retrievedCount:
          src.feedType === 'internal' ? freshOriginals.length : prev?.retrievedCount || 0,
        duplicatesRemoved: prev?.duplicatesRemoved || 0,
        errorNote: !src.enabled
          ? 'Paused in Source Registry.'
          : prev?.errorNote,
        checkedAt: cached.snapshot.fetchedAt,
      };
      telemetryMap.set(src.id, t);
      return t;
    });

    const { items, totalDuplicatesRemoved: passDupes } = deduplicateAndClusterArticles(
      [...freshOriginals, ...cachedExternal],
      telemetryMap
    );

    return {
      items,
      telemetry: mergedTelemetry,
      fetchedAt: cached.snapshot.fetchedAt,
      totalRetrieved: items.length,
      totalDuplicatesRemoved: Math.max(cached.snapshot.totalDuplicatesRemoved || 0, passDupes),
      usedCache: true,
    };
  }

  const fetchedAt = new Date().toISOString();
  const telemetryMap = new Map<string, SourceFetchTelemetry>();
  const collectedItems: ArticleItem[] = [];

  const previousCache = readCachedSnapshot();

  await Promise.all(
    activeRegistry.map(async (source) => {
      if (!source.enabled) {
        telemetryMap.set(source.id, {
          sourceId: source.id,
          sourceName: source.name,
          sourceCategory: source.sourceCategory,
          feedUrl: source.feedUrl,
          siteUrl: source.siteUrl,
          enabled: false,
          status: 'unavailable',
          lastSuccessfulFetch: null,
          latestPublishedAt: null,
          retrievedCount: 0,
          duplicatesRemoved: 0,
          errorNote: 'Disabled by administrator/session filter.',
          checkedAt: fetchedAt,
        });
        return;
      }

      if (source.feedType === 'internal') {
        const localItems = convertCuratedOriginalsToItems(curatedOriginals, fetchedAt).map((it) => ({
          ...it,
          nativeCategory: 'Qryntex Research Desk',
        }));
        collectedItems.push(...localItems);
        const latestDate = localItems.reduce<string | null>(
          (best, cur) => (!best || cur.publishedAt > best ? cur.publishedAt : best),
          null
        );
        telemetryMap.set(source.id, {
          sourceId: source.id,
          sourceName: source.name,
          sourceCategory: source.sourceCategory,
          feedUrl: source.feedUrl,
          siteUrl: source.siteUrl,
          enabled: true,
          status: 'live',
          lastSuccessfulFetch: fetchedAt,
          latestPublishedAt: latestDate,
          retrievedCount: localItems.length,
          duplicatesRemoved: 0,
          checkedAt: fetchedAt,
        });
        recordHealthLog({
          sourceId: source.id,
          sourceName: source.name,
          endpointUrl: source.feedUrl,
          status: 'live',
          lastObserved: latestDate || fetchedAt,
          recordCount: localItems.length,
        });
        return;
      }

      if (source.feedType === 'binance_cms') {
        try {
          const res = await fetchJsonWithTimeout<BinanceCmsResponse>(
            source.feedUrl,
            FETCH_TIMEOUT_MS
          );
          const catalogs = Array.isArray(res?.data?.catalogs) ? res.data.catalogs : [];
          const parsed: ArticleItem[] = [];
          for (const catalog of catalogs) {
            const catalogName = (catalog.catalogName || 'Binance Announcements').trim();
            const arts = Array.isArray(catalog.articles) ? catalog.articles : [];
            for (const art of arts.slice(0, 8)) {
              if (!art.title || !art.code) continue;
              const cleanHeadline = stripHtml(art.title);
              const publishedAt = parseIsoTimestamp(art.releaseDate);
              const articleUrl = `https://www.binance.com/en/support/announcement/${encodeURIComponent(
                art.code
              )}`;
              const tags = extractTags(`${cleanHeadline} ${catalogName}`);
              const category: ArticleIntelligenceCategory = classifyArticleCategory(
                cleanHeadline,
                catalogName,
                source
              );
              parsed.push({
                id: `bnc-${art.id || art.code}`,
                headline: cleanHeadline,
                sourceId: source.id,
                sourceName: source.name,
                sourceCategory: 'Exchange',
                originalUrl: articleUrl,
                publishedAt,
                fetchedAt,
                category,
                nativeCategory: catalogName,
                tags: Array.from(new Set(['Binance', catalogName, ...tags])).slice(0, 5),
                excerpt: `Official Binance Support notice under "${catalogName}". Click to inspect full release parameters and supported assets.`,
                isExternal: true,
                summaryStatus: 'excerpt-only',
                freshness: 'live',
              });
            }
          }
          if (parsed.length === 0) {
            throw new Error('Binance CMS returned 0 articles');
          }
          collectedItems.push(...parsed);
          const latestDate = parsed.reduce<string | null>(
            (best, cur) => (!best || cur.publishedAt > best ? cur.publishedAt : best),
            null
          );
          telemetryMap.set(source.id, {
            sourceId: source.id,
            sourceName: source.name,
            sourceCategory: source.sourceCategory,
            feedUrl: source.feedUrl,
            siteUrl: source.siteUrl,
            enabled: true,
            status: 'live',
            lastSuccessfulFetch: fetchedAt,
            latestPublishedAt: latestDate,
            retrievedCount: parsed.length,
            duplicatesRemoved: 0,
            checkedAt: fetchedAt,
          });
          recordHealthLog({
            sourceId: source.id,
            sourceName: source.name,
            endpointUrl: source.feedUrl,
            status: 'live',
            lastObserved: latestDate || fetchedAt,
            recordCount: parsed.length,
          });
        } catch (err) {
          const failure = classifyFailureNote(err);
          recordHealthLog({
            sourceId: source.id,
            sourceName: source.name,
            endpointUrl: source.feedUrl,
            status: 'unavailable',
            lastObserved: 'Unavailable',
            errorDetail: failure.note,
          });
          telemetryMap.set(source.id, {
            sourceId: source.id,
            sourceName: source.name,
            sourceCategory: source.sourceCategory,
            feedUrl: source.feedUrl,
            siteUrl: source.siteUrl,
            enabled: true,
            status: failure.status,
            lastSuccessfulFetch: null,
            latestPublishedAt: null,
            retrievedCount: 0,
            duplicatesRemoved: 0,
            errorNote: failure.note,
            checkedAt: fetchedAt,
          });
        }
        return;
      }

      if (source.feedType === 'bybit_announcements') {
        try {
          const res = await fetchJsonWithTimeout<BybitAnnouncementResponse>(
            source.feedUrl,
            FETCH_TIMEOUT_MS
          );
          const list = Array.isArray(res?.result?.list) ? res.result.list : [];
          if (list.length === 0) {
            throw new Error('Bybit announcements returned 0 items');
          }
          const parsed: ArticleItem[] = list
            .filter((it) => Boolean(it.title && it.url))
            .slice(0, 20)
            .map((it, idx) => {
              const cleanHeadline = stripHtml(it.title || '');
              const nativeCat = normalizeNativeCategory(it.type?.title, 'Latest Bybit News');
              const { summaryStatus, cleanExcerpt } = makeShortSummaryFromExcerpt(
                it.description || '',
                source.name
              );
              const publishedAt = parseIsoTimestamp(it.dateTimestamp || it.publishTime);
              const rawTags = Array.isArray(it.tags) ? it.tags : [];
              const tags = Array.from(
                new Set([
                  'Bybit',
                  nativeCat,
                  ...rawTags.slice(0, 2),
                  ...extractTags(`${cleanHeadline} ${cleanExcerpt}`),
                ])
              ).slice(0, 5);
              return {
                id: `bybit-ann-${idx}-${cleanHeadline.slice(0, 10).replace(/[^a-z0-9]/gi, '')}`,
                headline: cleanHeadline,
                sourceId: source.id,
                sourceName: source.name,
                sourceCategory: 'Exchange',
                originalUrl: it.url || source.siteUrl,
                publishedAt,
                fetchedAt,
                category: classifyArticleCategory(cleanHeadline, cleanExcerpt, source),
                nativeCategory: nativeCat,
                tags,
                excerpt: cleanExcerpt,
                isExternal: true,
                summaryStatus,
                freshness: 'live',
              };
            });

          collectedItems.push(...parsed);
          const latestDate = parsed.reduce<string | null>(
            (best, cur) => (!best || cur.publishedAt > best ? cur.publishedAt : best),
            null
          );
          telemetryMap.set(source.id, {
            sourceId: source.id,
            sourceName: source.name,
            sourceCategory: source.sourceCategory,
            feedUrl: source.feedUrl,
            siteUrl: source.siteUrl,
            enabled: true,
            status: 'live',
            lastSuccessfulFetch: fetchedAt,
            latestPublishedAt: latestDate,
            retrievedCount: parsed.length,
            duplicatesRemoved: 0,
            checkedAt: fetchedAt,
          });
          recordHealthLog({
            sourceId: source.id,
            sourceName: source.name,
            endpointUrl: source.feedUrl,
            status: 'live',
            lastObserved: latestDate || fetchedAt,
            recordCount: parsed.length,
          });
        } catch (err) {
          const failure = classifyFailureNote(err);
          recordHealthLog({
            sourceId: source.id,
            sourceName: source.name,
            endpointUrl: source.feedUrl,
            status: 'unavailable',
            lastObserved: 'Unavailable',
            errorDetail: failure.note,
          });
          telemetryMap.set(source.id, {
            sourceId: source.id,
            sourceName: source.name,
            sourceCategory: source.sourceCategory,
            feedUrl: source.feedUrl,
            siteUrl: source.siteUrl,
            enabled: true,
            status: failure.status,
            lastSuccessfulFetch: null,
            latestPublishedAt: null,
            retrievedCount: 0,
            duplicatesRemoved: 0,
            errorNote: failure.note,
            checkedAt: fetchedAt,
          });
        }
        return;
      }

      if (source.feedType === 'cryptocompare') {
        try {
          const res = await fetchJsonWithTimeout<CryptoCompareResponse>(
            source.feedUrl,
            FETCH_TIMEOUT_MS
          );
          const rows = Array.isArray(res?.Data) ? res.Data.slice(0, 24) : [];
          if (rows.length === 0) {
            throw new Error('Empty CryptoCompare feed payload');
          }
          const parsed: ArticleItem[] = rows
            .filter((r) => Boolean(r.title && r.url))
            .map((r, idx) => {
              const cleanHeadline = stripHtml(r.title || '');
              const { summaryStatus, cleanExcerpt } = makeShortSummaryFromExcerpt(
                r.body || '',
                source.name
              );
              const pub = normalizeCryptoComparePublisher(
                r.source_info?.name || r.source || source.name
              );
              const publishedAt = parseIsoTimestamp(r.published_on);
              const tags = extractTags(
                `${cleanHeadline} ${cleanExcerpt} ${r.tags || ''} ${r.categories || ''}`
              );
              const category = classifyArticleCategory(cleanHeadline, cleanExcerpt, source);
              return {
                id: `cc-${r.id || idx}-${cleanHeadline.slice(0, 10).replace(/[^a-z0-9]/gi, '')}`,
                headline: cleanHeadline,
                sourceId: pub.id,
                sourceName: pub.name,
                sourceCategory: 'Publication',
                originalUrl: r.url || source.siteUrl,
                publishedAt,
                fetchedAt,
                category,
                nativeCategory: r.categories?.split('|')[0] || category,
                tags: tags.length > 0 ? tags : ['Market Wire'],
                excerpt: cleanExcerpt,
                thumbnailUrl: pickThumbnailUrl(r.imageurl),
                isExternal: true,
                summaryStatus,
                freshness: 'live',
              };
            });

          collectedItems.push(...parsed);
          const latestDate = parsed.reduce<string | null>(
            (best, cur) => (!best || cur.publishedAt > best ? cur.publishedAt : best),
            null
          );
          telemetryMap.set(source.id, {
            sourceId: source.id,
            sourceName: source.name,
            sourceCategory: source.sourceCategory,
            feedUrl: source.feedUrl,
            siteUrl: source.siteUrl,
            enabled: true,
            status: 'live',
            lastSuccessfulFetch: fetchedAt,
            latestPublishedAt: latestDate,
            retrievedCount: parsed.length,
            duplicatesRemoved: 0,
            checkedAt: fetchedAt,
          });
        } catch (err) {
          const failure = classifyFailureNote(err);
          telemetryMap.set(source.id, {
            sourceId: source.id,
            sourceName: source.name,
            sourceCategory: source.sourceCategory,
            feedUrl: source.feedUrl,
            siteUrl: source.siteUrl,
            enabled: true,
            status: failure.status,
            lastSuccessfulFetch:
              previousCache?.snapshot.telemetry.find((t) => t.sourceId === source.id)
                ?.lastSuccessfulFetch || null,
            latestPublishedAt: null,
            retrievedCount: 0,
            duplicatesRemoved: 0,
            errorNote: failure.note,
            checkedAt: fetchedAt,
          });
        }
        return;
      }

      // Standard RSS via first-party /api/rss server proxy (fallback to rss2json only for transient proxy failures)
      try {
        const activeCooldown = newsRssCooldownMap.get(source.feedUrl);
        if (!options.forceRefresh && activeCooldown && Date.now() < activeCooldown.untilMs) {
          throw new Error(`HTTP ${activeCooldown.status} (cooldown active)`);
        }

        const localProxyUrl = `/api/rss?url=${encodeURIComponent(source.feedUrl)}${
          options.forceRefresh ? '&force=1' : ''
        }`;
        let res: Rss2JsonResponse;
        try {
          res = await fetchJsonWithTimeout<Rss2JsonResponse>(
            localProxyUrl,
            FETCH_TIMEOUT_MS
          );
          newsRssCooldownMap.delete(source.feedUrl);
        } catch (proxyErr) {
          const proxyMsg = proxyErr instanceof Error ? proxyErr.message : '';
          const blockedMatch = proxyMsg.match(/HTTP (403|429)\b/);
          if (blockedMatch) {
            newsRssCooldownMap.set(source.feedUrl, {
              untilMs: Date.now() + NEWS_RSS_COOLDOWN_MS,
              status: Number(blockedMatch[1]),
            });
            throw proxyErr;
          }
          const fallbackProxyUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(
            source.feedUrl
          )}`;
          try {
            res = await fetchJsonWithTimeout<Rss2JsonResponse>(
              fallbackProxyUrl,
              FETCH_TIMEOUT_MS
            );
            newsRssCooldownMap.delete(source.feedUrl);
          } catch (fbErr) {
            const fbMsg = fbErr instanceof Error ? fbErr.message : '';
            const fbBlocked = fbMsg.match(/HTTP (403|422|429)\b/);
            if (fbBlocked) {
              newsRssCooldownMap.set(source.feedUrl, {
                untilMs: Date.now() + NEWS_RSS_COOLDOWN_MS,
                status: Number(fbBlocked[1]),
              });
            }
            throw fbErr;
          }
        }
        if (res?.status && res.status !== 'ok') {
          throw new Error(res.message || `RSS status ${res.status}`);
        }
        const items = Array.isArray(res?.items) ? res.items : [];
        if (items.length === 0) {
          throw new Error('No RSS items returned');
        }

        const parsed: ArticleItem[] = items
          .filter((it) => Boolean(it.title && it.link))
          .slice(0, 14)
          .map((it, idx) => {
            const cleanHeadline = stripGoogleNewsTitleSuffix(stripHtml(it.title || ''));
            const { summaryStatus: rawStatus, cleanExcerpt: rawExcerpt } = makeShortSummaryFromExcerpt(
              it.description || it.content || '',
              source.name
            );
            const isRepeatedGoogleStub =
              rawExcerpt.length > 0 &&
              (rawExcerpt.toLowerCase().startsWith(cleanHeadline.slice(0, 28).toLowerCase()) ||
                rawExcerpt.length < cleanHeadline.length + 24);
            const cleanExcerpt = isRepeatedGoogleStub ? '' : rawExcerpt;
            const summaryStatus: ArticleSummaryStatus = cleanExcerpt
              ? rawStatus
              : 'excerpt-only';
            const publishedAt = parseIsoTimestamp(it.pubDate);
            const tags = extractTags(`${cleanHeadline} ${cleanExcerpt}`);
            const category = classifyArticleCategory(cleanHeadline, cleanExcerpt, source);
            const firstNative =
              Array.isArray(it.categories) && it.categories.length > 0
                ? it.categories.find((c) => c && c.trim() && !/^(article|post|news)$/i.test(c.trim())) ||
                  it.categories[0]
                : undefined;
            const nativeCat = normalizeNativeCategory(
              firstNative,
              source.sourceCategory === 'Exchange'
                ? 'Company & Product Updates'
                : source.sourceCategory === 'Research'
                ? 'Research & Analysis'
                : category
            );
            return {
              id: `rss-${source.id}-${idx}-${cleanHeadline.slice(0, 12).replace(/[^a-z0-9]/gi, '')}`,
              headline: cleanHeadline,
              sourceId: source.id,
              sourceName: source.name,
              sourceCategory: source.sourceCategory,
              originalUrl: it.link || source.siteUrl,
              publishedAt,
              fetchedAt,
              category,
              nativeCategory: nativeCat,
              tags: tags.length > 0 ? tags : [source.sourceCategory],
              excerpt: cleanExcerpt,
              thumbnailUrl: pickThumbnailUrl(it.thumbnail, it.enclosure),
              isExternal: true,
              summaryStatus,
              freshness: 'live',
              author: it.author ? stripHtml(it.author) : undefined,
            };
          });

        const feedStatus = res.stale ? 'stale' : res.cached ? 'cached' : 'live';
        const effectiveFetchTs = res.cachedAt || res.collectedAt || fetchedAt;
        const parsedWithFreshness = parsed.map((item) => ({
          ...item,
          freshness: feedStatus as ArticleFreshness,
        }));

        collectedItems.push(...parsedWithFreshness);
        const latestDate = parsedWithFreshness.reduce<string | null>(
          (best, cur) => (!best || cur.publishedAt > best ? cur.publishedAt : best),
          null
        );
        telemetryMap.set(source.id, {
          sourceId: source.id,
          sourceName: source.name,
          sourceCategory: source.sourceCategory,
          feedUrl: source.feedUrl,
          siteUrl: source.siteUrl,
          enabled: true,
          status: feedStatus,
          lastSuccessfulFetch: effectiveFetchTs,
          latestPublishedAt: latestDate,
          retrievedCount: parsedWithFreshness.length,
          duplicatesRemoved: 0,
          errorNote: res.stale
            ? `Serving stale server cache${res.upstreamStatus ? ` (upstream HTTP ${res.upstreamStatus})` : ''}.`
            : undefined,
          checkedAt: fetchedAt,
        });
        recordHealthLog({
          sourceId: source.id,
          sourceName: source.name,
          endpointUrl: source.feedUrl,
          status: feedStatus === 'stale' ? 'cached' : feedStatus,
          lastObserved: latestDate || effectiveFetchTs,
          recordCount: parsedWithFreshness.length,
          errorDetail: res.stale ? 'Serving stale server RSS cache' : undefined,
        });
      } catch (err) {
        const failure = classifyFailureNote(err);
        recordHealthLog({
          sourceId: source.id,
          sourceName: source.name,
          endpointUrl: source.feedUrl,
          status: 'unavailable',
          lastObserved: 'Unavailable',
          errorDetail: failure.note,
        });
        const prevSourceItems =
          previousCache && previousCache.ageMs <= CACHE_STALE_MAX_MS
            ? previousCache.snapshot.items.filter((it) => it.sourceId === source.id)
            : [];

        if (prevSourceItems.length > 0) {
          collectedItems.push(
            ...prevSourceItems.map((it) => ({
              ...it,
              freshness: 'stale' as ArticleFreshness,
            }))
          );
          telemetryMap.set(source.id, {
            sourceId: source.id,
            sourceName: source.name,
            sourceCategory: source.sourceCategory,
            feedUrl: source.feedUrl,
            siteUrl: source.siteUrl,
            enabled: true,
            status: 'stale',
            lastSuccessfulFetch:
              previousCache?.snapshot.telemetry.find((t) => t.sourceId === source.id)
                ?.lastSuccessfulFetch || null,
            latestPublishedAt: prevSourceItems[0]?.publishedAt || null,
            retrievedCount: prevSourceItems.length,
            duplicatesRemoved: 0,
            errorNote: `${failure.note} Showing stale session cache.`,
            checkedAt: fetchedAt,
          });
        } else {
          telemetryMap.set(source.id, {
            sourceId: source.id,
            sourceName: source.name,
            sourceCategory: source.sourceCategory,
            feedUrl: source.feedUrl,
            siteUrl: source.siteUrl,
            enabled: true,
            status: failure.status,
            lastSuccessfulFetch: null,
            latestPublishedAt: null,
            retrievedCount: 0,
            duplicatesRemoved: 0,
            errorNote: failure.note,
            checkedAt: fetchedAt,
          });
        }
      }
    })
  );

  const { items, totalDuplicatesRemoved } = deduplicateAndClusterArticles(
    collectedItems,
    telemetryMap
  );

  const telemetryList: SourceFetchTelemetry[] = activeRegistry.map(
    (s): SourceFetchTelemetry =>
      telemetryMap.get(s.id) || {
        sourceId: s.id,
        sourceName: s.name,
        sourceCategory: s.sourceCategory,
        feedUrl: s.feedUrl,
        siteUrl: s.siteUrl,
        enabled: s.enabled,
        status: 'unavailable',
        lastSuccessfulFetch: null,
        latestPublishedAt: null,
        retrievedCount: 0,
        duplicatesRemoved: 0,
        checkedAt: fetchedAt,
      }
  );

  const snapshot: IntelligenceFeedSnapshot = {
    items,
    telemetry: telemetryList,
    fetchedAt,
    totalRetrieved: items.length,
    totalDuplicatesRemoved,
    usedCache: false,
  };

  if (items.some((it) => it.isExternal && it.freshness === 'live')) {
    writeCachedSnapshot(snapshot);
  }

  return snapshot;
}

export function buildDeterministicArticleBrief(
  item: ArticleItem,
  projects: ProjectProfile[] = []
): DeterministicArticleBrief {
  const cleanExcerpt = stripHtml(item.excerpt || '');
  const sentences = cleanExcerpt
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 24);

  const hasSufficientExcerpt = cleanExcerpt.length >= 48;

  const summaryText = !item.isExternal
    ? cleanExcerpt || item.headline
    : hasSufficientExcerpt
    ? sentences.slice(0, 2).join(' ')
    : `Publisher excerpt unavailable or truncated in feed for "${item.headline}". Open the original publisher article to inspect full reporting.`;

  const disclosureNote = 'Generated by Qryntex AI; not endorsed by original publisher.';

  const keyDevelopments: string[] = [];
  if (!item.isExternal && Array.isArray(item.keyTakeaways) && item.keyTakeaways.length > 0) {
    keyDevelopments.push(...item.keyTakeaways);
  } else {
    keyDevelopments.push(`Headline reported by ${item.sourceName}: "${item.headline}".`);
    if (sentences.length > 0) {
      keyDevelopments.push(...sentences.slice(0, 3));
    } else if (cleanExcerpt) {
      keyDevelopments.push(cleanExcerpt);
    } else {
      keyDevelopments.push(
        'Feed metadata did not include an article body snippet; factual details require reading the external publisher URL.'
      );
    }
    if (item.relatedCoverage && item.relatedCoverage.length > 0) {
      keyDevelopments.push(
        `Concurrent coverage tracked across ${item.relatedCoverage
          .map((c) => c.sourceName)
          .join(', ')}.`
      );
    }
  }

  const verifiedFacts: Array<{ text: string; sourceLabel: string; sourceUrl: string }> =
    keyDevelopments.map((fact) => ({
      text: fact,
      sourceLabel: item.sourceName || 'Original Publisher',
      sourceUrl: item.originalUrl,
    }));

  const matchedProjects = projects
    .filter((p) => {
      const hay = `${item.headline} ${cleanExcerpt} ${item.tags.join(' ')}`.toLowerCase();
      return (
        hay.includes(p.name.toLowerCase()) ||
        (p.ticker && p.ticker !== 'N/A' && new RegExp(`\\b${p.ticker.toLowerCase()}\\b`).test(hay))
      );
    })
    .map((p) => `${p.name} (${p.ticker})`);

  const involvedEntities = Array.from(new Set([...item.tags, ...matchedProjects])).slice(0, 8);

  const categoryContextMap: Record<ArticleIntelligenceCategory, string> = {
    'Educational Articles':
      'Foundational explainer or practical security playbook supporting informed, risk-aware onchain and exchange participation.',
    'Research Articles':
      'Deep-dive technical, tokenomic, or protocol engineering analysis covering blockchain infrastructure and governance mechanics.',
    'Market Reports':
      'Data-driven market structure, liquidity flow, exchange listing, institutional capital, or macro regulatory report.',
  };

  const fallbackContext =
    'Structured intelligence report synthesized strictly for informational awareness — not financial or investment advice.';
  const interpretation = `${categoryContextMap[item.category] || fallbackContext} Provided strictly for neutral informational awareness — not financial or investment advice.`;

  const risksAndUncertainties: string[] = [
    item.isExternal
      ? 'Feed excerpts may omit caveats, primary-source links, or post-publication corrections present in the full article.'
      : 'Verify live protocol parameters directly against onchain contracts and governance proposals before execution.',
    'Confirm whether announced timelines, liquidity figures, or policy statements represent finalized commitments or preliminary proposals.',
  ];

  if (item.tags.includes('Security')) {
    risksAndUncertainties.push(
      'Treat security advisories as active risk signals: inspect contract permissions and revoke stale approvals before transacting.'
    );
  } else if (item.tags.includes('Policy & Macro')) {
    risksAndUncertainties.push(
      'Regulatory rulings and macro policy timelines remain subject to jurisdictional appeals and revised guidance.'
    );
  }

  const furtherResearch: Array<{ text: string; linkLabel: string; url: string }> = [
    {
      text: item.isExternal
        ? 'Read the full primary article on the original publisher portal for complete citations and tables.'
        : 'Inspect primary protocol documentation and governance proposals linked to this topic.',
      linkLabel: `Open ${item.sourceName || 'Original Source'}`,
      url: item.originalUrl,
    },
    ...(item.relatedCoverage || []).slice(0, 2).map((cov) => ({
      text: `Compare concurrent coverage from ${cov.sourceName} (${cov.sourceCategory}).`,
      linkLabel: `View ${cov.sourceName}`,
      url: cov.originalUrl,
    })),
  ];

  return {
    summaryText,
    disclosureNote,
    verifiedFacts,
    interpretation,
    risksAndUncertainties,
    furtherResearch,
    keyDevelopments,
    involvedEntities: involvedEntities.length > 0 ? involvedEntities : [item.sourceCategory],
    whyItMatters: interpretation,
    risksAndQuestions: risksAndUncertainties,
  };
}
