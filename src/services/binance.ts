import type {
  BinanceBookTicker,
  BinanceCandle,
  BinanceDataOrigin,
  BinanceExchangeMetadata,
  BinanceInterval,
  BinanceOrderBookDepthLimit,
  BinanceOrderBookLevel,
  BinanceOrderBookState,
  BinancePriceLookup,
  BinanceRateLimitState,
  BinanceRollingTicker,
  BinanceRollingWindow,
  BinanceSymbolFilterSummary,
  BinanceSymbolInfo,
  BinanceTicker24hr,
  BinanceTradeItem,
} from '../types/binance';

export const BINANCE_REST_BASE = 'https://data-api.binance.vision';
export const BINANCE_WS_BASE = 'wss://stream.binance.com:9443';
export const BINANCE_DEFAULT_OVERVIEW_SYMBOLS = [
  'BTCUSDT',
  'ETHUSDT',
  'BNBUSDT',
  'SOLUSDT',
  'XRPUSDT',
  'ADAUSDT',
  'AVAXUSDT',
  'DOGEUSDT',
  'LINKUSDT',
  'SUIUSDT',
] as const;

const EXCHANGE_INFO_CACHE_KEY = 'qryntex:binance:exchange_info_v1';
const EXCHANGE_INFO_TTL_MS = 10 * 60 * 1000; // 10 minutes
const TICKER_24HR_ALL_TTL_MS = 12 * 1000; // 12 seconds
const TICKER_24HR_BATCH_TTL_MS = 4 * 1000; // 4 seconds
const SHORT_CACHE_TTL_MS = 2500;
const BINANCE_WEIGHT_LIMIT_1M = 6000;

export class BinanceApiError extends Error {
  status: number | null;
  retryAfterSec: number | null;
  isRateLimited: boolean;
  isIpBanned: boolean;

  constructor(
    message: string,
    opts?: {
      status?: number | null;
      retryAfterSec?: number | null;
      isRateLimited?: boolean;
      isIpBanned?: boolean;
    }
  ) {
    super(message);
    this.name = 'BinanceApiError';
    this.status = opts?.status ?? null;
    this.retryAfterSec = opts?.retryAfterSec ?? null;
    this.isRateLimited = Boolean(opts?.isRateLimited);
    this.isIpBanned = Boolean(opts?.isIpBanned);
  }
}

interface CacheEntry<T> {
  value: T;
  storedAt: number;
  ttlMs: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();
const weightHistory: Array<{ ts: number; weight: number }> = [];

let rateLimitState: BinanceRateLimitState = {
  usedWeight1m: null,
  estimatedWeight1m: 0,
  limit1m: BINANCE_WEIGHT_LIMIT_1M,
  status: 'normal',
  retryAfterSec: null,
  cooldownUntilMs: null,
  lastHttpStatus: null,
  lastError: null,
  updatedAt: Date.now(),
};

const rateLimitListeners = new Set<(state: BinanceRateLimitState) => void>();

export function getBinanceRateLimitState(): BinanceRateLimitState {
  pruneWeightHistory();
  return { ...rateLimitState };
}

export function subscribeBinanceRateLimit(
  listener: (state: BinanceRateLimitState) => void
): () => void {
  rateLimitListeners.add(listener);
  listener(getBinanceRateLimitState());
  return () => {
    rateLimitListeners.delete(listener);
  };
}

function emitRateLimitState(): void {
  const snapshot = getBinanceRateLimitState();
  rateLimitListeners.forEach((cb) => cb(snapshot));
}

function pruneWeightHistory(): void {
  const cutoff = Date.now() - 60_000;
  while (weightHistory.length > 0 && weightHistory[0].ts < cutoff) {
    weightHistory.shift();
  }
  const sum = weightHistory.reduce((acc, item) => acc + item.weight, 0);
  rateLimitState.estimatedWeight1m = sum;
  if (
    rateLimitState.cooldownUntilMs &&
    Date.now() >= rateLimitState.cooldownUntilMs
  ) {
    rateLimitState.cooldownUntilMs = null;
    rateLimitState.retryAfterSec = null;
    rateLimitState.status = 'normal';
  }
}

function recordWeight(weight: number): void {
  weightHistory.push({ ts: Date.now(), weight });
  pruneWeightHistory();
  rateLimitState.updatedAt = Date.now();
  emitRateLimitState();
}

function getCached<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.storedAt > entry.ttlMs) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCached<T>(key: string, value: T, ttlMs: number): void {
  memoryCache.set(key, {
    value,
    storedAt: Date.now(),
    ttlMs,
  });
}

function buildUrl(path: string, params?: Record<string, string | number | undefined>): string {
  const url = new URL(`${BINANCE_REST_BASE}${path}`);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }
  return url.toString();
}

async function fetchBinanceJson<T>(
  path: string,
  options: {
    params?: Record<string, string | number | undefined>;
    weight: number;
    ttlMs?: number;
    signal?: AbortSignal;
    timeoutMs?: number;
    forceRefresh?: boolean;
  }
): Promise<{ data: T; fromCache: boolean; fetchedAt: number }> {
  const url = buildUrl(path, options.params);

  if (!options.forceRefresh && options.ttlMs && options.ttlMs > 0) {
    const cached = getCached<{ data: T; fetchedAt: number }>(url);
    if (cached) {
      return { data: cached.data, fromCache: true, fetchedAt: cached.fetchedAt };
    }
  }

  pruneWeightHistory();
  if (rateLimitState.cooldownUntilMs && Date.now() < rateLimitState.cooldownUntilMs) {
    const remainingSec = Math.max(
      1,
      Math.ceil((rateLimitState.cooldownUntilMs - Date.now()) / 1000)
    );
    throw new BinanceApiError(
      rateLimitState.status === 'banned'
        ? `Binance IP cooldown active (HTTP 418). Retry in ${remainingSec}s.`
        : `Binance rate-limit backoff active (HTTP 429). Retry in ${remainingSec}s.`,
      {
        status: rateLimitState.lastHttpStatus,
        retryAfterSec: remainingSec,
        isRateLimited: rateLimitState.status === 'backoff',
        isIpBanned: rateLimitState.status === 'banned',
      }
    );
  }

  const inflightKey = url;
  if (!options.signal && inflightRequests.has(inflightKey)) {
    return inflightRequests.get(inflightKey) as Promise<{
      data: T;
      fromCache: boolean;
      fetchedAt: number;
    }>;
  }

  const runFetch = async (): Promise<{ data: T; fromCache: boolean; fetchedAt: number }> => {
    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? 12_000;
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

    const onParentAbort = () => controller.abort();
    if (options.signal) {
      if (options.signal.aborted) {
        controller.abort();
      } else {
        options.signal.addEventListener('abort', onParentAbort, { once: true });
      }
    }

    try {
      recordWeight(options.weight);
      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
      });

      const headerWeightRaw = response.headers.get('x-mbx-used-weight-1m');
      if (headerWeightRaw && Number.isFinite(Number(headerWeightRaw))) {
        rateLimitState.usedWeight1m = Number(headerWeightRaw);
      }
      rateLimitState.lastHttpStatus = response.status;

      if (response.status === 429 || response.status === 418) {
        const retryHeader = response.headers.get('Retry-After');
        const parsedRetry = retryHeader && Number.isFinite(Number(retryHeader))
          ? Math.max(2, Number(retryHeader))
          : response.status === 418
          ? 120
          : 15;
        rateLimitState.status = response.status === 418 ? 'banned' : 'backoff';
        rateLimitState.retryAfterSec = parsedRetry;
        rateLimitState.cooldownUntilMs = Date.now() + parsedRetry * 1000;
        rateLimitState.lastError =
          response.status === 418
            ? `HTTP 418 IP ban cooldown (${parsedRetry}s)`
            : `HTTP 429 rate limit exceeded (${parsedRetry}s backoff)`;
        rateLimitState.updatedAt = Date.now();
        emitRateLimitState();

        throw new BinanceApiError(rateLimitState.lastError, {
          status: response.status,
          retryAfterSec: parsedRetry,
          isRateLimited: response.status === 429,
          isIpBanned: response.status === 418,
        });
      }

      if (!response.ok) {
        let binanceMsg = `Binance REST HTTP ${response.status}`;
        try {
          const errJson = (await response.json()) as { code?: number; msg?: string };
          if (errJson?.msg) {
            binanceMsg = `Binance API (${errJson.code ?? response.status}): ${errJson.msg}`;
          }
        } catch {
          // Ignore JSON parse failure
        }
        rateLimitState.lastError = binanceMsg;
        rateLimitState.updatedAt = Date.now();
        emitRateLimitState();
        throw new BinanceApiError(binanceMsg, { status: response.status });
      }

      const data = (await response.json()) as T;
      const fetchedAt = Date.now();
      rateLimitState.lastError = null;
      rateLimitState.status = 'normal';
      rateLimitState.retryAfterSec = null;
      rateLimitState.updatedAt = fetchedAt;
      emitRateLimitState();

      if (options.ttlMs && options.ttlMs > 0) {
        setCached(url, { data, fetchedAt }, options.ttlMs);
      }

      return { data, fromCache: false, fetchedAt };
    } finally {
      window.clearTimeout(timeoutId);
      if (options.signal) {
        options.signal.removeEventListener('abort', onParentAbort);
      }
    }
  };

  const promise = runFetch().finally(() => {
    inflightRequests.delete(inflightKey);
  });

  if (!options.signal) {
    inflightRequests.set(inflightKey, promise);
  }
  return promise;
}

interface RawExchangeInfoResponse {
  timezone: string;
  serverTime: number;
  symbols: Array<{
    symbol: string;
    status: string;
    baseAsset: string;
    baseAssetPrecision: number;
    quoteAsset: string;
    quoteAssetPrecision: number;
    isSpotTradingAllowed?: boolean;
    permissions?: string[];
    permissionSets?: string[][];
    filters?: Array<Record<string, string>>;
  }>;
}

function normalizeSymbolFilters(
  filters: Array<Record<string, string>> = []
): BinanceSymbolFilterSummary {
  const summary: BinanceSymbolFilterSummary = {};
  for (const f of filters) {
    if (f.filterType === 'PRICE_FILTER') {
      summary.tickSize = f.tickSize;
      summary.minPrice = f.minPrice;
      summary.maxPrice = f.maxPrice;
    } else if (f.filterType === 'LOT_SIZE') {
      summary.stepSize = f.stepSize;
      summary.minQty = f.minQty;
      summary.maxQty = f.maxQty;
    } else if (f.filterType === 'NOTIONAL' || f.filterType === 'MIN_NOTIONAL') {
      summary.minNotional = f.minNotional;
    }
  }
  return summary;
}

function normalizeExchangeInfo(
  raw: RawExchangeInfoResponse,
  origin: BinanceDataOrigin,
  fetchedAt: number
): BinanceExchangeMetadata {
  const symbols: BinanceSymbolInfo[] = [];
  const symbolMap: Record<string, BinanceSymbolInfo> = {};
  const quoteSet = new Set<string>();

  for (const s of raw.symbols || []) {
    const perms =
      s.permissions && s.permissions.length > 0
        ? s.permissions
        : Array.isArray(s.permissionSets)
        ? s.permissionSets.flat()
        : [];
    const info: BinanceSymbolInfo = {
      symbol: s.symbol,
      pairLabel: `${s.baseAsset}/${s.quoteAsset}`,
      status: s.status,
      baseAsset: s.baseAsset,
      baseAssetPrecision: s.baseAssetPrecision,
      quoteAsset: s.quoteAsset,
      quoteAssetPrecision: s.quoteAssetPrecision,
      isSpotTradingAllowed: Boolean(s.isSpotTradingAllowed),
      permissions: Array.from(new Set(perms)),
      filters: normalizeSymbolFilters(s.filters),
    };
    symbols.push(info);
    symbolMap[info.symbol] = info;
    if (info.quoteAsset) {
      quoteSet.add(info.quoteAsset);
    }
  }

  const preferredQuoteOrder = ['USDT', 'USDC', 'FDUSD', 'BTC', 'ETH', 'BNB', 'EUR', 'TRY'];
  const quoteAssets = Array.from(quoteSet).sort((a, b) => {
    const ia = preferredQuoteOrder.indexOf(a);
    const ib = preferredQuoteOrder.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  return {
    timezone: raw.timezone || 'UTC',
    serverTime: raw.serverTime || fetchedAt,
    symbols,
    symbolMap,
    quoteAssets,
    fetchedAt,
    origin,
  };
}

export async function fetchBinanceExchangeInfo(
  forceRefresh = false,
  signal?: AbortSignal
): Promise<BinanceExchangeMetadata> {
  if (!forceRefresh) {
    const mem = getCached<BinanceExchangeMetadata>('exchangeInfo:normalized');
    if (mem) return { ...mem, origin: 'Cached' };

    try {
      const savedRaw = sessionStorage.getItem(EXCHANGE_INFO_CACHE_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as BinanceExchangeMetadata;
        if (
          parsed?.symbols?.length > 0 &&
          Date.now() - parsed.fetchedAt < EXCHANGE_INFO_TTL_MS
        ) {
          setCached('exchangeInfo:normalized', parsed, EXCHANGE_INFO_TTL_MS);
          return { ...parsed, origin: 'Cached' };
        }
      }
    } catch {
      // Ignore sessionStorage failures
    }
  }

  const res = await fetchBinanceJson<RawExchangeInfoResponse>('/api/v3/exchangeInfo', {
    params: { permissions: 'SPOT' },
    weight: 20,
    ttlMs: EXCHANGE_INFO_TTL_MS,
    forceRefresh,
    signal,
    timeoutMs: 16_000,
  });

  const normalized = normalizeExchangeInfo(
    res.data,
    res.fromCache ? 'Cached' : 'REST snapshot',
    res.fetchedAt
  );
  setCached('exchangeInfo:normalized', normalized, EXCHANGE_INFO_TTL_MS);
  try {
    // Store compact subset in sessionStorage to respect 5MB browser quota
    const compact: BinanceExchangeMetadata = {
      ...normalized,
      symbolMap: {},
      symbols: normalized.symbols.map((s) => ({
        ...s,
        permissions: s.permissions.slice(0, 3),
      })),
    };
    sessionStorage.setItem(EXCHANGE_INFO_CACHE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota exceeded
  }
  return normalized;
}

interface RawTicker24hr {
  symbol: string;
  priceChange: string;
  priceChangePercent: string;
  weightedAvgPrice: string;
  prevClosePrice: string;
  lastPrice: string;
  bidPrice?: string;
  askPrice?: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  quoteVolume: string;
  openTime: number;
  closeTime: number;
  count: number;
}

function normalizeTicker24hr(
  raw: RawTicker24hr,
  origin: BinanceDataOrigin,
  fetchedAt: number
): BinanceTicker24hr {
  return {
    symbol: raw.symbol,
    lastPrice: Number(raw.lastPrice) || 0,
    priceChange: Number(raw.priceChange) || 0,
    priceChangePercent: Number(raw.priceChangePercent) || 0,
    weightedAvgPrice: Number(raw.weightedAvgPrice) || 0,
    prevClosePrice: Number(raw.prevClosePrice) || 0,
    openPrice: Number(raw.openPrice) || 0,
    highPrice: Number(raw.highPrice) || 0,
    lowPrice: Number(raw.lowPrice) || 0,
    bidPrice: raw.bidPrice ? Number(raw.bidPrice) : undefined,
    askPrice: raw.askPrice ? Number(raw.askPrice) : undefined,
    volume: Number(raw.volume) || 0,
    quoteVolume: Number(raw.quoteVolume) || 0,
    openTime: raw.openTime || 0,
    closeTime: raw.closeTime || fetchedAt,
    count: Number(raw.count) || 0,
    fetchedAt,
    origin,
  };
}

export async function fetchBinanceTicker24hr(
  symbols?: string[],
  forceRefresh = false,
  signal?: AbortSignal
): Promise<BinanceTicker24hr[]> {
  if (symbols && symbols.length > 0) {
    const cleanSymbols = symbols.slice(0, 100);
    const weight = cleanSymbols.length <= 20 ? 2 : cleanSymbols.length <= 100 ? 40 : 80;
    const res = await fetchBinanceJson<RawTicker24hr[]>('/api/v3/ticker/24hr', {
      params: { symbols: JSON.stringify(cleanSymbols) },
      weight,
      ttlMs: TICKER_24HR_BATCH_TTL_MS,
      forceRefresh,
      signal,
    });
    const origin: BinanceDataOrigin = res.fromCache ? 'Cached' : 'REST snapshot';
    return res.data.map((row) => normalizeTicker24hr(row, origin, res.fetchedAt));
  }

  const res = await fetchBinanceJson<RawTicker24hr[]>('/api/v3/ticker/24hr', {
    weight: 80,
    ttlMs: TICKER_24HR_ALL_TTL_MS,
    forceRefresh,
    signal,
    timeoutMs: 16_000,
  });
  const origin: BinanceDataOrigin = res.fromCache ? 'Cached' : 'REST snapshot';
  return res.data.map((row) => normalizeTicker24hr(row, origin, res.fetchedAt));
}

export async function fetchBinanceSingleTicker24hr(
  symbol: string,
  signal?: AbortSignal
): Promise<BinanceTicker24hr> {
  const res = await fetchBinanceJson<RawTicker24hr>('/api/v3/ticker/24hr', {
    params: { symbol: symbol.toUpperCase() },
    weight: 2,
    ttlMs: SHORT_CACHE_TTL_MS,
    signal,
  });
  return normalizeTicker24hr(
    res.data,
    res.fromCache ? 'Cached' : 'REST snapshot',
    res.fetchedAt
  );
}

export async function fetchBinancePriceLookup(
  symbol: string,
  signal?: AbortSignal
): Promise<BinancePriceLookup> {
  const res = await fetchBinanceJson<{ symbol: string; price: string }>('/api/v3/ticker/price', {
    params: { symbol: symbol.toUpperCase() },
    weight: 2,
    ttlMs: SHORT_CACHE_TTL_MS,
    signal,
  });
  return {
    symbol: res.data.symbol,
    price: Number(res.data.price) || 0,
    fetchedAt: res.fetchedAt,
    origin: res.fromCache ? 'Cached' : 'REST snapshot',
  };
}

interface RawRollingTicker {
  symbol: string;
  priceChange: string;
  priceChangePercent: string;
  weightedAvgPrice: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  lastPrice: string;
  volume: string;
  quoteVolume: string;
  openTime: number;
  closeTime: number;
  firstId: number;
  lastId: number;
  count: number;
}

export async function fetchBinanceRollingTicker(
  symbol: string,
  windowSize: BinanceRollingWindow = '4h',
  signal?: AbortSignal
): Promise<BinanceRollingTicker> {
  const res = await fetchBinanceJson<RawRollingTicker>('/api/v3/ticker', {
    params: {
      symbol: symbol.toUpperCase(),
      windowSize,
    },
    weight: 4,
    ttlMs: 5000,
    signal,
  });
  const r = res.data;
  return {
    symbol: r.symbol,
    windowSize,
    priceChange: Number(r.priceChange) || 0,
    priceChangePercent: Number(r.priceChangePercent) || 0,
    weightedAvgPrice: Number(r.weightedAvgPrice) || 0,
    openPrice: Number(r.openPrice) || 0,
    highPrice: Number(r.highPrice) || 0,
    lowPrice: Number(r.lowPrice) || 0,
    lastPrice: Number(r.lastPrice) || 0,
    volume: Number(r.volume) || 0,
    quoteVolume: Number(r.quoteVolume) || 0,
    openTime: r.openTime || 0,
    closeTime: r.closeTime || res.fetchedAt,
    firstId: r.firstId || 0,
    lastId: r.lastId || 0,
    count: Number(r.count) || 0,
    fetchedAt: res.fetchedAt,
    origin: res.fromCache ? 'Cached' : 'REST snapshot',
  };
}

export async function fetchBinanceBookTicker(
  symbol: string,
  signal?: AbortSignal
): Promise<BinanceBookTicker> {
  const res = await fetchBinanceJson<{
    symbol: string;
    bidPrice: string;
    bidQty: string;
    askPrice: string;
    askQty: string;
  }>('/api/v3/ticker/bookTicker', {
    params: { symbol: symbol.toUpperCase() },
    weight: 2,
    ttlMs: 1500,
    signal,
  });
  const bidPrice = Number(res.data.bidPrice) || 0;
  const askPrice = Number(res.data.askPrice) || 0;
  const midPrice = bidPrice > 0 && askPrice > 0 ? (bidPrice + askPrice) / 2 : 0;
  const spread = bidPrice > 0 && askPrice > 0 ? Math.max(0, askPrice - bidPrice) : 0;
  const spreadBps = midPrice > 0 ? (spread / midPrice) * 10_000 : 0;
  return {
    symbol: res.data.symbol,
    bidPrice,
    bidQty: Number(res.data.bidQty) || 0,
    askPrice,
    askQty: Number(res.data.askQty) || 0,
    spread,
    spreadBps,
    midPrice,
    updatedAt: res.fetchedAt,
    origin: res.fromCache ? 'Cached' : 'REST snapshot',
  };
}

type RawKlineTuple = [
  number, // 0: openTime
  string, // 1: open
  string, // 2: high
  string, // 3: low
  string, // 4: close
  string, // 5: volume
  number, // 6: closeTime
  string, // 7: quoteAssetVolume
  number, // 8: numberOfTrades
  string, // 9: takerBuyBase
  string, // 10: takerBuyQuote
  string  // 11: ignore
];

export async function fetchBinanceKlines(
  symbol: string,
  interval: BinanceInterval,
  limit = 500,
  options?: {
    startTime?: number;
    endTime?: number;
    signal?: AbortSignal;
    forceRefresh?: boolean;
  }
): Promise<{ candles: BinanceCandle[]; fetchedAt: number; origin: BinanceDataOrigin }> {
  const safeLimit = Math.min(1000, Math.max(1, Math.floor(limit)));
  const isHistoricalQuery = Boolean(options?.endTime || options?.startTime);

  const res = await fetchBinanceJson<RawKlineTuple[]>('/api/v3/klines', {
    params: {
      symbol: symbol.toUpperCase(),
      interval,
      limit: safeLimit,
      startTime: options?.startTime,
      endTime: options?.endTime,
    },
    weight: 2,
    ttlMs: isHistoricalQuery ? 30_000 : 5_000,
    forceRefresh: options?.forceRefresh,
    signal: options?.signal,
  });

  const now = Date.now();
  const baseOrigin: BinanceDataOrigin = isHistoricalQuery
    ? 'Historical'
    : res.fromCache
    ? 'Cached'
    : 'REST snapshot';

  const candles: BinanceCandle[] = res.data.map((k) => ({
    time: Math.floor(k[0] / 1000),
    openTimeMs: k[0],
    closeTimeMs: k[6],
    open: Number(k[1]) || 0,
    high: Number(k[2]) || 0,
    low: Number(k[3]) || 0,
    close: Number(k[4]) || 0,
    volume: Number(k[5]) || 0,
    quoteVolume: Number(k[7]) || 0,
    trades: Number(k[8]) || 0,
    isClosed: k[6] <= now,
    origin: baseOrigin,
  }));

  return {
    candles,
    fetchedAt: res.fetchedAt,
    origin: baseOrigin,
  };
}

export function buildOrderBookLevels(
  rawEntries: Array<[string, string]>,
  sortDir: 'desc' | 'asc'
): BinanceOrderBookLevel[] {
  const sorted = rawEntries
    .map(([p, q]) => ({ price: Number(p), qty: Number(q) }))
    .filter((lvl) => lvl.price > 0 && lvl.qty > 0)
    .sort((a, b) => (sortDir === 'desc' ? b.price - a.price : a.price - b.price));

  let runningQty = 0;
  return sorted.map((lvl) => {
    runningQty += lvl.qty;
    return {
      price: lvl.price,
      qty: lvl.qty,
      totalQty: runningQty,
      notionalQuote: lvl.price * lvl.qty,
    };
  });
}

export function computeOrderBookMetrics(
  bids: BinanceOrderBookLevel[],
  asks: BinanceOrderBookLevel[]
) {
  const bestBid = bids[0]?.price ?? 0;
  const bestAsk = asks[0]?.price ?? 0;
  const midPrice = bestBid > 0 && bestAsk > 0 ? (bestBid + bestAsk) / 2 : 0;
  const spread = bestBid > 0 && bestAsk > 0 ? Math.max(0, bestAsk - bestBid) : 0;
  const spreadBps = midPrice > 0 ? (spread / midPrice) * 10_000 : 0;

  const topBidsQty = bids.slice(0, 10).reduce((sum, lvl) => sum + lvl.qty, 0);
  const topAsksQty = asks.slice(0, 10).reduce((sum, lvl) => sum + lvl.qty, 0);
  const denom = topBidsQty + topAsksQty;
  const imbalancePct = denom > 0 ? ((topBidsQty - topAsksQty) / denom) * 100 : 0;

  return { midPrice, spread, spreadBps, imbalancePct };
}

export async function fetchBinanceDepth(
  symbol: string,
  limit: BinanceOrderBookDepthLimit = 20,
  signal?: AbortSignal
): Promise<BinanceOrderBookState> {
  const weight = limit <= 100 ? 5 : limit <= 500 ? 25 : 50;
  const res = await fetchBinanceJson<{
    lastUpdateId: number;
    bids: Array<[string, string]>;
    asks: Array<[string, string]>;
  }>('/api/v3/depth', {
    params: {
      symbol: symbol.toUpperCase(),
      limit,
    },
    weight,
    ttlMs: 1000,
    signal,
  });

  const bids = buildOrderBookLevels(res.data.bids || [], 'desc');
  const asks = buildOrderBookLevels(res.data.asks || [], 'asc');
  const metrics = computeOrderBookMetrics(bids, asks);

  return {
    symbol: symbol.toUpperCase(),
    lastUpdateId: res.data.lastUpdateId,
    bids,
    asks,
    ...metrics,
    syncStatus: 'synced',
    depthLimit: limit,
    updatedAt: res.fetchedAt,
    origin: res.fromCache ? 'Cached' : 'REST snapshot',
  };
}

export async function fetchBinanceRecentTrades(
  symbol: string,
  limit = 40,
  signal?: AbortSignal
): Promise<{ trades: BinanceTradeItem[]; fetchedAt: number; origin: BinanceDataOrigin }> {
  const safeLimit = Math.min(1000, Math.max(1, Math.floor(limit)));
  const res = await fetchBinanceJson<
    Array<{
      id: number;
      price: string;
      qty: string;
      quoteQty: string;
      time: number;
      isBuyerMaker: boolean;
    }>
  >('/api/v3/trades', {
    params: {
      symbol: symbol.toUpperCase(),
      limit: safeLimit,
    },
    weight: 25,
    ttlMs: 1500,
    signal,
  });

  const origin: BinanceDataOrigin = res.fromCache ? 'Cached' : 'REST snapshot';
  const trades: BinanceTradeItem[] = [...res.data]
    .sort((a, b) => b.time - a.time || b.id - a.id)
    .map((t) => ({
      id: t.id,
      price: Number(t.price) || 0,
      qty: Number(t.qty) || 0,
      quoteQty: Number(t.quoteQty) || (Number(t.price) || 0) * (Number(t.qty) || 0),
      time: t.time,
      isBuyerMaker: Boolean(t.isBuyerMaker),
      tradeType: 'raw',
      origin,
    }));

  return { trades, fetchedAt: res.fetchedAt, origin };
}

export async function fetchBinanceAggTrades(
  symbol: string,
  limit = 40,
  options?: {
    startTime?: number;
    endTime?: number;
    signal?: AbortSignal;
  }
): Promise<{ trades: BinanceTradeItem[]; fetchedAt: number; origin: BinanceDataOrigin }> {
  const safeLimit = Math.min(1000, Math.max(1, Math.floor(limit)));
  const isHist = Boolean(options?.startTime || options?.endTime);
  const res = await fetchBinanceJson<
    Array<{
      a: number;
      p: string;
      q: string;
      T: number;
      m: boolean;
    }>
  >('/api/v3/aggTrades', {
    params: {
      symbol: symbol.toUpperCase(),
      limit: safeLimit,
      startTime: options?.startTime,
      endTime: options?.endTime,
    },
    weight: 4,
    ttlMs: isHist ? 15_000 : 1500,
    signal: options?.signal,
  });

  const origin: BinanceDataOrigin = isHist
    ? 'Historical'
    : res.fromCache
    ? 'Cached'
    : 'REST snapshot';
  const trades: BinanceTradeItem[] = [...res.data]
    .sort((a, b) => b.T - a.T || b.a - a.a)
    .map((t) => {
      const price = Number(t.p) || 0;
      const qty = Number(t.q) || 0;
      return {
        id: t.a,
        price,
        qty,
        quoteQty: price * qty,
        time: t.T,
        isBuyerMaker: Boolean(t.m),
        tradeType: 'agg',
        origin,
      };
    });

  return { trades, fetchedAt: res.fetchedAt, origin };
}
