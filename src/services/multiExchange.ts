import { recordHealthLog } from './api';
import { detectPriceDispersionAnomaly } from './healthRegistry';

export type ExchangeVenueId =
  | 'binance'
  | 'coinbase'
  | 'kraken'
  | 'okx'
  | 'cryptocom'
  | 'bybit';

export type MultiExchangeAsset =
  | 'BTC'
  | 'ETH'
  | 'SOL'
  | 'XRP'
  | 'BNB'
  | 'AVAX'
  | 'DOGE'
  | 'LINK'
  | 'ADA'
  | 'SUI';

export const MULTI_EXCHANGE_ASSETS: MultiExchangeAsset[] = [
  'BTC',
  'ETH',
  'SOL',
  'XRP',
  'BNB',
  'AVAX',
  'DOGE',
  'LINK',
  'ADA',
  'SUI',
];

export interface VenueRegistryEntry {
  id: ExchangeVenueId;
  name: string;
  quoteAsset: 'USDT' | 'USD';
  officialHomeUrl: string;
  apiDocsUrl: string;
  getTradeUrl: (asset: MultiExchangeAsset) => string;
}

export const EXCHANGE_VENUE_REGISTRY: Record<ExchangeVenueId, VenueRegistryEntry> = {
  binance: {
    id: 'binance',
    name: 'Binance',
    quoteAsset: 'USDT',
    officialHomeUrl: 'https://www.binance.com/en/markets/overview',
    apiDocsUrl: 'https://developers.binance.com/docs/binance-spot-api-docs',
    getTradeUrl: (asset) => `https://www.binance.com/en/trade/${asset}_USDT?type=spot`,
  },
  coinbase: {
    id: 'coinbase',
    name: 'Coinbase',
    quoteAsset: 'USD',
    officialHomeUrl: 'https://www.coinbase.com/advanced-trade',
    apiDocsUrl: 'https://docs.cdp.coinbase.com/exchange/docs/welcome',
    getTradeUrl: (asset) => `https://www.coinbase.com/advanced-trade/spot/${asset}-USD`,
  },
  kraken: {
    id: 'kraken',
    name: 'Kraken',
    quoteAsset: 'USD',
    officialHomeUrl: 'https://pro.kraken.com',
    apiDocsUrl: 'https://docs.kraken.com/api/',
    getTradeUrl: (asset) =>
      `https://pro.kraken.com/app/trade/${asset.toLowerCase()}-usd`,
  },
  okx: {
    id: 'okx',
    name: 'OKX',
    quoteAsset: 'USDT',
    officialHomeUrl: 'https://www.okx.com/markets/prices',
    apiDocsUrl: 'https://www.okx.com/docs-v5/en/',
    getTradeUrl: (asset) =>
      `https://www.okx.com/trade-spot/${asset.toLowerCase()}-usdt`,
  },
  cryptocom: {
    id: 'cryptocom',
    name: 'Crypto.com',
    quoteAsset: 'USDT',
    officialHomeUrl: 'https://crypto.com/exchange',
    apiDocsUrl: 'https://exchange-docs.crypto.com/exchange/v1/rest-ws/index.html',
    getTradeUrl: (asset) => `https://crypto.com/exchange/trade/${asset}_USDT`,
  },
  bybit: {
    id: 'bybit',
    name: 'Bybit',
    quoteAsset: 'USDT',
    officialHomeUrl: 'https://www.bybit.com/en/markets/overview',
    apiDocsUrl: 'https://bybit-exchange.github.io/docs/v5/intro',
    getTradeUrl: (asset) => `https://www.bybit.com/en/trade/spot/${asset}/USDT`,
  },
};

export interface VenueSpotQuote {
  venueId: ExchangeVenueId;
  venueName: string;
  asset: MultiExchangeAsset;
  pairSymbol: string;
  quoteAsset: 'USDT' | 'USD';
  lastPrice: number | null;
  bidPrice: number | null;
  askPrice: number | null;
  change24hPct: number | null;
  high24h: number | null;
  low24h: number | null;
  quoteVolume24hUsd: number | null;
  updatedAt: number;
  status: 'live' | 'cached' | 'stale' | 'unavailable';
  isStale?: boolean;
  errorDetail?: string;
  officialUrl: string;
}

export interface QuoteGroupSpread {
  quoteAsset: 'USDT' | 'USD';
  venueCount: number;
  minPrice: number | null;
  maxPrice: number | null;
  minVenue: string | null;
  maxVenue: string | null;
  spreadUsd: number | null;
  spreadBps: number | null;
}

export interface MultiExchangeAssetMatrix {
  asset: MultiExchangeAsset;
  quotes: VenueSpotQuote[];
  liveVenueCount: number;
  minPrice: number | null;
  maxPrice: number | null;
  minVenue: string | null;
  maxVenue: string | null;
  bestBid: number | null;
  bestBidVenue: string | null;
  bestAsk: number | null;
  bestAskVenue: string | null;
  dispersionUsd: number | null;
  dispersionBps: number | null;
  hasMixedQuotes: boolean;
  sameQuoteSpreads: {
    USDT: QuoteGroupSpread;
    USD: QuoteGroupSpread;
  };
  timestampSkewSec: number | null;
  oldestQuoteAt: number | null;
  newestQuoteAt: number | null;
  staleVenueCount: number;
  feeNote: string;
  fetchedAt: number;
}

interface VenueCacheSlot<T> {
  data: T;
  fetchedAt: number;
}

const VENUE_CACHE_TTL_MS = 8_000;
const STALE_QUOTE_THRESHOLD_MS = 45_000;
const FEE_DISCLOSURE_NOTE =
  'Account-tier maker/taker fees, FX/USDT basis, withdrawal costs, and order-book depth are not returned by keyless public APIs. Shown differences are informational only — not guaranteed or executable arbitrage.';
const venueCache = new Map<string, VenueCacheSlot<unknown>>();
const inflightVenueFetch = new Map<string, Promise<unknown>>();

async function fetchJsonCached<T>(
  cacheKey: string,
  url: string,
  opts?: { forceRefresh?: boolean; signal?: AbortSignal; timeoutMs?: number }
): Promise<{ data: T; fromCache: boolean; fetchedAt: number }> {
  const now = Date.now();
  if (!opts?.forceRefresh) {
    const cached = venueCache.get(cacheKey) as VenueCacheSlot<T> | undefined;
    if (cached && now - cached.fetchedAt <= VENUE_CACHE_TTL_MS) {
      return { data: cached.data, fromCache: true, fetchedAt: cached.fetchedAt };
    }
  }

  if (!opts?.signal && inflightVenueFetch.has(cacheKey)) {
    return inflightVenueFetch.get(cacheKey) as Promise<{
      data: T;
      fromCache: boolean;
      fetchedAt: number;
    }>;
  }

  const run = async () => {
    const controller = new AbortController();
    const timer =
      typeof window !== 'undefined'
        ? window.setTimeout(() => controller.abort(), opts?.timeoutMs ?? 9000)
        : setTimeout(() => controller.abort(), opts?.timeoutMs ?? 9000);

    const onParentAbort = () => controller.abort();
    if (opts?.signal) {
      if (opts.signal.aborted) controller.abort();
      else opts.signal.addEventListener('abort', onParentAbort, { once: true });
    }

    try {
      const res = await fetch(url, { method: 'GET', signal: controller.signal });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as T;
      const fetchedAt = Date.now();
      venueCache.set(cacheKey, { data, fetchedAt });
      return { data, fromCache: false, fetchedAt };
    } finally {
      if (typeof window !== 'undefined') window.clearTimeout(timer as number);
      else clearTimeout(timer);
      opts?.signal?.removeEventListener('abort', onParentAbort);
    }
  };

  if (!opts?.signal) {
    const promise = run().finally(() => {
      inflightVenueFetch.delete(cacheKey);
    });
    inflightVenueFetch.set(cacheKey, promise);
    return promise;
  }

  return run();
}

const KRAKEN_PAIR_MAP: Partial<Record<MultiExchangeAsset, { query: string; keys: string[] }>> = {
  BTC: { query: 'XBTUSD', keys: ['XXBTZUSD', 'XBTUSD'] },
  ETH: { query: 'ETHUSD', keys: ['XETHZUSD', 'ETHUSD'] },
  SOL: { query: 'SOLUSD', keys: ['SOLUSD'] },
  XRP: { query: 'XRPUSD', keys: ['XXRPZUSD', 'XRPUSD'] },
  AVAX: { query: 'AVAXUSD', keys: ['AVAXUSD'] },
  DOGE: { query: 'DOGEUSD', keys: ['XDGUSD', 'DOGEUSD'] },
  LINK: { query: 'LINKUSD', keys: ['LINKUSD'] },
  ADA: { query: 'ADAUSD', keys: ['ADAUSD'] },
  SUI: { query: 'SUIUSD', keys: ['SUIUSD'] },
};

function makeUnavailableQuote(
  venueId: ExchangeVenueId,
  asset: MultiExchangeAsset,
  pairSymbol: string,
  errorDetail: string
): VenueSpotQuote {
  const meta = EXCHANGE_VENUE_REGISTRY[venueId];
  return {
    venueId,
    venueName: meta.name,
    asset,
    pairSymbol,
    quoteAsset: meta.quoteAsset,
    lastPrice: null,
    bidPrice: null,
    askPrice: null,
    change24hPct: null,
    high24h: null,
    low24h: null,
    quoteVolume24hUsd: null,
    updatedAt: Date.now(),
    status: 'unavailable',
    errorDetail,
    officialUrl: meta.getTradeUrl(asset),
  };
}

async function fetchBinanceQuote(
  asset: MultiExchangeAsset,
  opts?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<VenueSpotQuote> {
  const pair = `${asset}USDT`;
  const endpoint = `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(
    JSON.stringify(MULTI_EXCHANGE_ASSETS.map((a) => `${a}USDT`))
  )}`;
  try {
    const res = await fetchJsonCached<
      Array<{
        symbol: string;
        lastPrice: string;
        bidPrice?: string;
        askPrice?: string;
        priceChangePercent: string;
        highPrice: string;
        lowPrice: string;
        quoteVolume: string;
      }>
    >('binance-batch', endpoint, opts);

    const row = res.data.find((x) => x.symbol === pair);
    if (!res.fromCache) {
      recordHealthLog({
        sourceId: 'src-binance-public',
        sourceName: 'Binance Public Spot API',
        endpointUrl: endpoint,
        status: 'live',
        lastObserved: new Date(res.fetchedAt).toISOString(),
        recordCount: res.data.length,
      });
    }
    if (!row) {
      return makeUnavailableQuote('binance', asset, pair, 'Pair not listed on Binance Spot');
    }
    return {
      venueId: 'binance',
      venueName: 'Binance',
      asset,
      pairSymbol: `${asset}/USDT`,
      quoteAsset: 'USDT',
      lastPrice: Number(row.lastPrice) || null,
      bidPrice: Number(row.bidPrice) || null,
      askPrice: Number(row.askPrice) || null,
      change24hPct: Number.isFinite(Number(row.priceChangePercent))
        ? Number(row.priceChangePercent)
        : null,
      high24h: Number(row.highPrice) || null,
      low24h: Number(row.lowPrice) || null,
      quoteVolume24hUsd: Number(row.quoteVolume) || null,
      updatedAt: res.fetchedAt,
      status: res.fromCache ? 'cached' : 'live',
      officialUrl: EXCHANGE_VENUE_REGISTRY.binance.getTradeUrl(asset),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Binance unavailable';
    recordHealthLog({
      sourceId: 'src-binance-public',
      sourceName: 'Binance Public Spot API',
      endpointUrl: endpoint,
      status: 'unavailable',
      lastObserved: 'Unavailable',
      errorDetail: msg,
    });
    return makeUnavailableQuote('binance', asset, `${asset}/USDT`, msg);
  }
}

async function fetchCoinbaseQuote(
  asset: MultiExchangeAsset,
  opts?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<VenueSpotQuote> {
  if (asset === 'BNB') {
    return makeUnavailableQuote(
      'coinbase',
      asset,
      'BNB-USD',
      'BNB spot pair not listed on Coinbase Exchange'
    );
  }
  const productId = `${asset}-USD`;
  const tickerUrl = `https://api.exchange.coinbase.com/products/${productId}/ticker`;
  const statsUrl = `https://api.exchange.coinbase.com/products/${productId}/stats`;

  try {
    const [tickerRes, statsRes] = await Promise.all([
      fetchJsonCached<{
        price?: string;
        bid?: string;
        ask?: string;
        volume?: string;
      }>(`coinbase-ticker-${productId}`, tickerUrl, opts),
      fetchJsonCached<{
        open?: string;
        high?: string;
        low?: string;
        last?: string;
        volume?: string;
      }>(`coinbase-stats-${productId}`, statsUrl, opts),
    ]);

    const lastPrice = Number(tickerRes.data.price || statsRes.data.last) || null;
    const open = Number(statsRes.data.open);
    const change24hPct =
      lastPrice && Number.isFinite(open) && open > 0
        ? ((lastPrice - open) / open) * 100
        : null;
    const baseVol = Number(statsRes.data.volume || tickerRes.data.volume);
    const quoteVolume24hUsd =
      lastPrice && Number.isFinite(baseVol) && baseVol > 0 ? baseVol * lastPrice : null;

    if (!tickerRes.fromCache) {
      recordHealthLog({
        sourceId: 'src-coinbase-public',
        sourceName: 'Coinbase Exchange Public API',
        endpointUrl: tickerUrl,
        status: 'live',
        lastObserved: new Date(tickerRes.fetchedAt).toISOString(),
        recordCount: 1,
      });
    }

    return {
      venueId: 'coinbase',
      venueName: 'Coinbase',
      asset,
      pairSymbol: `${asset}/USD`,
      quoteAsset: 'USD',
      lastPrice,
      bidPrice: Number(tickerRes.data.bid) || null,
      askPrice: Number(tickerRes.data.ask) || null,
      change24hPct,
      high24h: Number(statsRes.data.high) || null,
      low24h: Number(statsRes.data.low) || null,
      quoteVolume24hUsd,
      updatedAt: tickerRes.fetchedAt,
      status: tickerRes.fromCache ? 'cached' : 'live',
      officialUrl: EXCHANGE_VENUE_REGISTRY.coinbase.getTradeUrl(asset),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Coinbase unavailable';
    recordHealthLog({
      sourceId: 'src-coinbase-public',
      sourceName: 'Coinbase Exchange Public API',
      endpointUrl: tickerUrl,
      status: 'unavailable',
      lastObserved: 'Unavailable',
      errorDetail: msg,
    });
    return makeUnavailableQuote('coinbase', asset, `${asset}/USD`, msg);
  }
}

async function fetchKrakenQuote(
  asset: MultiExchangeAsset,
  opts?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<VenueSpotQuote> {
  const cfg = KRAKEN_PAIR_MAP[asset];
  if (!cfg) {
    return makeUnavailableQuote(
      'kraken',
      asset,
      `${asset}/USD`,
      `${asset}/USD not mapped in Kraken Spot feed`
    );
  }
  const allQueries = Object.values(KRAKEN_PAIR_MAP)
    .map((entry) => entry?.query)
    .filter(Boolean)
    .join(',');
  const endpoint = `https://api.kraken.com/0/public/Ticker?pair=${encodeURIComponent(allQueries)}`;

  try {
    const res = await fetchJsonCached<{
      error?: string[];
      result?: Record<
        string,
        {
          a?: [string, string, string];
          b?: [string, string, string];
          c?: [string, string];
          v?: [string, string];
          h?: [string, string];
          l?: [string, string];
          o?: string;
        }
      >;
    }>('kraken-batch', endpoint, opts);

    if (res.data.error && res.data.error.length > 0 && !res.data.result) {
      throw new Error(res.data.error[0]);
    }

    const resultMap = res.data.result || {};
    if (!res.fromCache) {
      recordHealthLog({
        sourceId: 'src-kraken-public',
        sourceName: 'Kraken Public Spot API',
        endpointUrl: endpoint,
        status: 'live',
        lastObserved: new Date(res.fetchedAt).toISOString(),
        recordCount: Object.keys(resultMap).length,
      });
    }

    let matchedRow = null;
    for (const key of cfg.keys) {
      if (resultMap[key]) {
        matchedRow = resultMap[key];
        break;
      }
    }
    if (!matchedRow) {
      return makeUnavailableQuote('kraken', asset, `${asset}/USD`, 'Pair not returned by Kraken');
    }

    const lastPrice = Number(matchedRow.c?.[0]) || null;
    const open = Number(matchedRow.o);
    const change24hPct =
      lastPrice && Number.isFinite(open) && open > 0
        ? ((lastPrice - open) / open) * 100
        : null;
    const baseVol24h = Number(matchedRow.v?.[1]);
    const quoteVolume24hUsd =
      lastPrice && Number.isFinite(baseVol24h) && baseVol24h > 0
        ? baseVol24h * lastPrice
        : null;

    return {
      venueId: 'kraken',
      venueName: 'Kraken',
      asset,
      pairSymbol: `${asset}/USD`,
      quoteAsset: 'USD',
      lastPrice,
      bidPrice: Number(matchedRow.b?.[0]) || null,
      askPrice: Number(matchedRow.a?.[0]) || null,
      change24hPct,
      high24h: Number(matchedRow.h?.[1]) || null,
      low24h: Number(matchedRow.l?.[1]) || null,
      quoteVolume24hUsd,
      updatedAt: res.fetchedAt,
      status: res.fromCache ? 'cached' : 'live',
      officialUrl: EXCHANGE_VENUE_REGISTRY.kraken.getTradeUrl(asset),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Kraken unavailable';
    recordHealthLog({
      sourceId: 'src-kraken-public',
      sourceName: 'Kraken Public Spot API',
      endpointUrl: endpoint,
      status: 'unavailable',
      lastObserved: 'Unavailable',
      errorDetail: msg,
    });
    return makeUnavailableQuote('kraken', asset, `${asset}/USD`, msg);
  }
}

async function fetchOkxQuote(
  asset: MultiExchangeAsset,
  opts?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<VenueSpotQuote> {
  const instId = `${asset}-USDT`;
  const endpoint = 'https://www.okx.com/api/v5/market/tickers?instType=SPOT';

  try {
    const res = await fetchJsonCached<{
      code?: string;
      data?: Array<{
        instId: string;
        last: string;
        askPx?: string;
        bidPx?: string;
        open24h?: string;
        high24h?: string;
        low24h?: string;
        volCcy24h?: string;
        ts?: string;
      }>;
    }>('okx-spot-all', endpoint, opts);

    const list = res.data.data || [];
    if (!res.fromCache) {
      recordHealthLog({
        sourceId: 'src-okx-public',
        sourceName: 'OKX Public Market API',
        endpointUrl: endpoint,
        status: 'live',
        lastObserved: new Date(res.fetchedAt).toISOString(),
        recordCount: list.length,
      });
    }

    const row = list.find((item) => item.instId === instId);
    if (!row) {
      return makeUnavailableQuote('okx', asset, `${asset}/USDT`, 'Pair not listed on OKX Spot');
    }

    const lastPrice = Number(row.last) || null;
    const open = Number(row.open24h);
    const change24hPct =
      lastPrice && Number.isFinite(open) && open > 0
        ? ((lastPrice - open) / open) * 100
        : null;

    return {
      venueId: 'okx',
      venueName: 'OKX',
      asset,
      pairSymbol: `${asset}/USDT`,
      quoteAsset: 'USDT',
      lastPrice,
      bidPrice: Number(row.bidPx) || null,
      askPrice: Number(row.askPx) || null,
      change24hPct,
      high24h: Number(row.high24h) || null,
      low24h: Number(row.low24h) || null,
      quoteVolume24hUsd: Number(row.volCcy24h) || null,
      updatedAt: Number(row.ts) || res.fetchedAt,
      status: res.fromCache ? 'cached' : 'live',
      officialUrl: EXCHANGE_VENUE_REGISTRY.okx.getTradeUrl(asset),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'OKX unavailable';
    recordHealthLog({
      sourceId: 'src-okx-public',
      sourceName: 'OKX Public Market API',
      endpointUrl: endpoint,
      status: 'unavailable',
      lastObserved: 'Unavailable',
      errorDetail: msg,
    });
    return makeUnavailableQuote('okx', asset, `${asset}/USDT`, msg);
  }
}

async function fetchCryptocomQuote(
  asset: MultiExchangeAsset,
  opts?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<VenueSpotQuote> {
  const inst = `${asset}_USDT`;
  const endpoint = 'https://api.crypto.com/exchange/v1/public/get-tickers';

  try {
    const res = await fetchJsonCached<{
      result?: {
        data?: Array<{
          i: string;
          a?: string; // latest trade price
          b?: string; // best bid
          k?: string; // best ask
          h?: string;
          l?: string;
          vv?: string; // 24h quote volume USD/USDT
          c?: string; // 24h fractional change (0.015 = +1.5%)
          t?: number;
        }>;
      };
    }>('cryptocom-all', endpoint, opts);

    const list = res.data.result?.data || [];
    if (!res.fromCache) {
      recordHealthLog({
        sourceId: 'src-cryptocom-public',
        sourceName: 'Crypto.com Exchange API',
        endpointUrl: endpoint,
        status: 'live',
        lastObserved: new Date(res.fetchedAt).toISOString(),
        recordCount: list.length,
      });
    }

    const row = list.find((item) => item.i === inst) || list.find((item) => item.i === `${asset}_USD`);
    if (!row) {
      return makeUnavailableQuote(
        'cryptocom',
        asset,
        `${asset}/USDT`,
        'Pair not listed on Crypto.com Exchange'
      );
    }

    const rawChange = Number(row.c);
    const change24hPct = Number.isFinite(rawChange) ? rawChange * 100 : null;

    return {
      venueId: 'cryptocom',
      venueName: 'Crypto.com',
      asset,
      pairSymbol: row.i.replace('_', '/'),
      quoteAsset: row.i.endsWith('_USD') ? 'USD' : 'USDT',
      lastPrice: Number(row.a) || null,
      bidPrice: Number(row.b) || null,
      askPrice: Number(row.k) || null,
      change24hPct,
      high24h: Number(row.h) || null,
      low24h: Number(row.l) || null,
      quoteVolume24hUsd: Number(row.vv) || null,
      updatedAt: Number(row.t) || res.fetchedAt,
      status: res.fromCache ? 'cached' : 'live',
      officialUrl: EXCHANGE_VENUE_REGISTRY.cryptocom.getTradeUrl(asset),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Crypto.com unavailable';
    recordHealthLog({
      sourceId: 'src-cryptocom-public',
      sourceName: 'Crypto.com Exchange API',
      endpointUrl: endpoint,
      status: 'unavailable',
      lastObserved: 'Unavailable',
      errorDetail: msg,
    });
    return makeUnavailableQuote('cryptocom', asset, `${asset}/USDT`, msg);
  }
}

async function fetchBybitQuote(
  asset: MultiExchangeAsset,
  opts?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<VenueSpotQuote> {
  const pair = `${asset}USDT`;
  const endpoint = 'https://api.bybit.com/v5/market/tickers?category=spot';

  try {
    const res = await fetchJsonCached<{
      result?: {
        list?: Array<{
          symbol: string;
          lastPrice?: string;
          bid1Price?: string;
          ask1Price?: string;
          price24hPcnt?: string;
          highPrice24h?: string;
          lowPrice24h?: string;
          turnover24h?: string;
        }>;
      };
    }>('bybit-spot-all', endpoint, opts);

    const list = res.data.result?.list || [];
    if (!res.fromCache) {
      recordHealthLog({
        sourceId: 'src-bybit-public',
        sourceName: 'Bybit v5 Public Spot API',
        endpointUrl: endpoint,
        status: 'live',
        lastObserved: new Date(res.fetchedAt).toISOString(),
        recordCount: list.length,
      });
    }

    const row = list.find((item) => item.symbol === pair);
    if (!row) {
      return makeUnavailableQuote('bybit', asset, `${asset}/USDT`, 'Pair not listed on Bybit Spot');
    }

    const rawChange = Number(row.price24hPcnt);
    const change24hPct = Number.isFinite(rawChange) ? rawChange * 100 : null;

    return {
      venueId: 'bybit',
      venueName: 'Bybit',
      asset,
      pairSymbol: `${asset}/USDT`,
      quoteAsset: 'USDT',
      lastPrice: Number(row.lastPrice) || null,
      bidPrice: Number(row.bid1Price) || null,
      askPrice: Number(row.ask1Price) || null,
      change24hPct,
      high24h: Number(row.highPrice24h) || null,
      low24h: Number(row.lowPrice24h) || null,
      quoteVolume24hUsd: Number(row.turnover24h) || null,
      updatedAt: res.fetchedAt,
      status: res.fromCache ? 'cached' : 'live',
      officialUrl: EXCHANGE_VENUE_REGISTRY.bybit.getTradeUrl(asset),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Bybit unavailable';
    recordHealthLog({
      sourceId: 'src-bybit-public',
      sourceName: 'Bybit v5 Public Spot API',
      endpointUrl: endpoint,
      status: 'unavailable',
      lastObserved: 'Unavailable',
      errorDetail: msg,
    });
    return makeUnavailableQuote('bybit', asset, `${asset}/USDT`, msg);
  }
}

export async function fetchMultiExchangeAssetMatrix(
  asset: MultiExchangeAsset,
  opts?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<MultiExchangeAssetMatrix> {
  const quotes = await Promise.all([
    fetchBinanceQuote(asset, opts),
    fetchCoinbaseQuote(asset, opts),
    fetchKrakenQuote(asset, opts),
    fetchOkxQuote(asset, opts),
    fetchCryptocomQuote(asset, opts),
    fetchBybitQuote(asset, opts),
  ]);

  const nowMs = Date.now();
  const normalizedQuotes: VenueSpotQuote[] = quotes.map((q) => {
    if (q.status === 'unavailable') return q;
    const isStale = Number.isFinite(q.updatedAt) && nowMs - q.updatedAt > STALE_QUOTE_THRESHOLD_MS;
    return isStale ? { ...q, status: 'stale', isStale: true } : { ...q, isStale: false };
  });

  const activePrices = normalizedQuotes.filter(
    (q): q is VenueSpotQuote & { lastPrice: number } =>
      q.status !== 'unavailable' && typeof q.lastPrice === 'number' && q.lastPrice > 0
  );

  const staleVenueCount = activePrices.filter((q) => q.isStale).length;

  let oldestQuoteAt: number | null = null;
  let newestQuoteAt: number | null = null;
  for (const q of activePrices) {
    if (Number.isFinite(q.updatedAt) && q.updatedAt > 0) {
      if (oldestQuoteAt === null || q.updatedAt < oldestQuoteAt) oldestQuoteAt = q.updatedAt;
      if (newestQuoteAt === null || q.updatedAt > newestQuoteAt) newestQuoteAt = q.updatedAt;
    }
  }
  const timestampSkewSec =
    oldestQuoteAt !== null && newestQuoteAt !== null
      ? Math.max(0, Math.round((newestQuoteAt - oldestQuoteAt) / 1000))
      : null;

  const computeGroupSpread = (quoteAsset: 'USDT' | 'USD'): QuoteGroupSpread => {
    const group = activePrices.filter((q) => q.quoteAsset === quoteAsset);
    let gMin: number | null = null;
    let gMax: number | null = null;
    let gMinVenue: string | null = null;
    let gMaxVenue: string | null = null;
    for (const q of group) {
      if (gMin === null || q.lastPrice < gMin) {
        gMin = q.lastPrice;
        gMinVenue = q.venueName;
      }
      if (gMax === null || q.lastPrice > gMax) {
        gMax = q.lastPrice;
        gMaxVenue = q.venueName;
      }
    }
    const spreadUsd =
      group.length >= 2 && gMin !== null && gMax !== null ? Math.max(0, gMax - gMin) : null;
    const spreadBps =
      spreadUsd !== null && gMin !== null && gMin > 0 ? (spreadUsd / gMin) * 10_000 : null;
    return {
      quoteAsset,
      venueCount: group.length,
      minPrice: gMin,
      maxPrice: gMax,
      minVenue: gMinVenue,
      maxVenue: gMaxVenue,
      spreadUsd,
      spreadBps,
    };
  };

  const usdtSpread = computeGroupSpread('USDT');
  const usdSpread = computeGroupSpread('USD');
  const hasMixedQuotes = usdtSpread.venueCount > 0 && usdSpread.venueCount > 0;

  let minPrice: number | null = null;
  let maxPrice: number | null = null;
  let minVenue: string | null = null;
  let maxVenue: string | null = null;

  for (const q of activePrices) {
    if (minPrice === null || q.lastPrice < minPrice) {
      minPrice = q.lastPrice;
      minVenue = q.venueName;
    }
    if (maxPrice === null || q.lastPrice > maxPrice) {
      maxPrice = q.lastPrice;
      maxVenue = q.venueName;
    }
  }

  let bestBid: number | null = null;
  let bestBidVenue: string | null = null;
  let bestAsk: number | null = null;
  let bestAskVenue: string | null = null;

  for (const q of normalizedQuotes) {
    if (q.status === 'unavailable') continue;
    if (typeof q.bidPrice === 'number' && q.bidPrice > 0) {
      if (bestBid === null || q.bidPrice > bestBid) {
        bestBid = q.bidPrice;
        bestBidVenue = q.venueName;
      }
    }
    if (typeof q.askPrice === 'number' && q.askPrice > 0) {
      if (bestAsk === null || q.askPrice < bestAsk) {
        bestAsk = q.askPrice;
        bestAskVenue = q.venueName;
      }
    }
  }

  const dispersionUsd =
    activePrices.length >= 2 && minPrice !== null && maxPrice !== null
      ? Math.max(0, maxPrice - minPrice)
      : null;
  const dispersionBps =
    dispersionUsd !== null && minPrice && minPrice > 0
      ? (dispersionUsd / minPrice) * 10_000
      : null;

  if (dispersionBps !== null && minVenue && maxVenue) {
    detectPriceDispersionAnomaly({
      asset,
      minVenue,
      maxVenue,
      dispersionBps,
      sourceUrl: EXCHANGE_VENUE_REGISTRY.binance.getTradeUrl(asset),
    });
  }

  return {
    asset,
    quotes: normalizedQuotes,
    liveVenueCount: activePrices.length,
    minPrice,
    maxPrice,
    minVenue,
    maxVenue,
    bestBid,
    bestBidVenue,
    bestAsk,
    bestAskVenue,
    dispersionUsd,
    dispersionBps,
    hasMixedQuotes,
    sameQuoteSpreads: {
      USDT: usdtSpread,
      USD: usdSpread,
    },
    timestampSkewSec,
    oldestQuoteAt,
    newestQuoteAt,
    staleVenueCount,
    feeNote: FEE_DISCLOSURE_NOTE,
    fetchedAt: nowMs,
  };
}
