import type {
  SpotVenueId,
  VenueBookLevel,
  VenueCandleSeries,
  VenueConfigMeta,
  VenueIntervalOption,
  VenueOrderBookSnapshot,
  VenuePairInfo,
  VenueRecentTrade,
  VenueTickerSnapshot,
} from '../types/venueTerminals';
import { recordHealthLog } from './api';

export const SPOT_VENUE_META: Record<SpotVenueId, VenueConfigMeta> = {
  coinbase: {
    id: 'coinbase',
    name: 'Coinbase Exchange',
    sourceId: 'src-coinbase-public',
    defaultSymbol: 'BTC-USD',
    overviewSymbols: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD', 'AVAX-USD', 'DOGE-USD'],
    officialHomeUrl: 'https://www.coinbase.com/advanced-trade',
    apiDocsUrl: 'https://docs.cdp.coinbase.com/exchange/docs/welcome',
    wsUrl: 'wss://ws-feed.exchange.coinbase.com',
    restBase: 'https://api.exchange.coinbase.com',
    accentHex: '#0052FF',
    subtitle: 'US-regulated institutional Spot Exchange · Products, Candles, Level-2 Depth & WS Feed',
  },
  kraken: {
    id: 'kraken',
    name: 'Kraken Pro',
    sourceId: 'src-kraken-public',
    defaultSymbol: 'XBTUSD',
    overviewSymbols: ['XBTUSD', 'ETHUSD', 'SOLUSD', 'XRPUSD', 'AVAXUSD', 'DOGEUSD'],
    officialHomeUrl: 'https://pro.kraken.com',
    apiDocsUrl: 'https://docs.kraken.com/api/',
    wsUrl: 'wss://ws.kraken.com/v2',
    restBase: 'https://api.kraken.com',
    accentHex: '#7C3AED',
    subtitle: 'High-liquidity USD/EUR Spot Exchange · AssetPairs, OHLC, Order Book, Trades & WS v2',
  },
  bybit: {
    id: 'bybit',
    name: 'Bybit Spot',
    sourceId: 'src-bybit-public',
    defaultSymbol: 'BTCUSDT',
    overviewSymbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'BNBUSDT', 'AVAXUSDT'],
    officialHomeUrl: 'https://www.bybit.com/en/markets/overview',
    apiDocsUrl: 'https://bybit-exchange.github.io/docs/v5/intro',
    wsUrl: 'wss://stream.bybit.com/v5/public/spot',
    restBase: 'https://api.bybit.com',
    accentHex: '#F59E0B',
    subtitle: 'Global v5 Spot Exchange · 490+ Pairs, Klines, Real-Time Depth, Trades & Spot WS',
  },
};

const KRAKEN_FRIENDLY_BASE: Record<string, string> = {
  XXBT: 'BTC',
  XBT: 'BTC',
  XETH: 'ETH',
  XXRP: 'XRP',
  XDG: 'DOGE',
  XLTC: 'LTC',
  XXLM: 'XLM',
  ZUSD: 'USD',
  ZEUR: 'EUR',
  ZGBP: 'GBP',
};

function cleanKrakenAsset(code: string): string {
  const upper = (code || '').toUpperCase();
  return KRAKEN_FRIENDLY_BASE[upper] || upper.replace(/^[XZ]/, '');
}

const cacheStore = new Map<string, { data: unknown; ts: number }>();

async function fetchJsonVenue<T>(
  cacheKey: string,
  url: string,
  ttlMs = 10_000,
  signal?: AbortSignal
): Promise<{ data: T; fromCache: boolean; fetchedAt: number }> {
  const now = Date.now();
  const cached = cacheStore.get(cacheKey);
  if (cached && now - cached.ts <= ttlMs) {
    return { data: cached.data as T, fromCache: true, fetchedAt: cached.ts };
  }

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 9000);
  const onParentAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onParentAbort, { once: true });
  }

  try {
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as T;
    const fetchedAt = Date.now();
    cacheStore.set(cacheKey, { data, ts: fetchedAt });
    return { data, fromCache: false, fetchedAt };
  } finally {
    globalThis.clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

export function resolveVenueSymbolForAsset(venueId: SpotVenueId, assetOrSymbol: string): string {
  const raw = (assetOrSymbol || 'BTC').toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const base = raw
    .replace(/-?USDT$/, '')
    .replace(/-?USD$/, '') || 'BTC';

  if (venueId === 'coinbase') {
    return `${base}-USD`;
  }
  if (venueId === 'kraken') {
    if (base === 'BTC') return 'XBTUSD';
    return `${base}USD`;
  }
  return `${base}USDT`;
}

function getOfficialTradeUrl(
  venueId: SpotVenueId,
  baseAsset: string,
  quoteAsset: string,
  symbol: string
): string {
  const b = baseAsset.toUpperCase();
  const q = quoteAsset.toUpperCase();
  if (venueId === 'coinbase') {
    return `https://www.coinbase.com/advanced-trade/spot/${symbol}`;
  }
  if (venueId === 'kraken') {
    const cleanB = (b === 'XBT' ? 'btc' : b).toLowerCase();
    return `https://pro.kraken.com/app/trade/${cleanB}-${q.toLowerCase()}`;
  }
  return `https://www.bybit.com/en/trade/spot/${b}/${q}`;
}

export async function fetchVenueUniverse(
  venueId: SpotVenueId,
  signal?: AbortSignal
): Promise<{
  pairs: VenuePairInfo[];
  tickers: VenueTickerSnapshot[];
  fetchedAt: number;
}> {
  if (venueId === 'bybit') {
    const [instRes, tickRes] = await Promise.all([
      fetchJsonVenue<{
        result?: {
          list?: Array<{
            symbol: string;
            baseCoin: string;
            quoteCoin: string;
            status: string;
          }>;
        };
      }>(
        'bybit-inst',
        'https://api.bybit.com/v5/market/instruments-info?category=spot&limit=500',
        120_000,
        signal
      ),
      fetchJsonVenue<{
        result?: {
          list?: Array<{
            symbol: string;
            lastPrice?: string;
            bid1Price?: string;
            ask1Price?: string;
            price24hPcnt?: string;
            highPrice24h?: string;
            lowPrice24h?: string;
            volume24h?: string;
            turnover24h?: string;
          }>;
        };
      }>('bybit-tickers', 'https://api.bybit.com/v5/market/tickers?category=spot', 10_000, signal),
    ]);

    const instList = instRes.data.result?.list || [];
    const tickList = tickRes.data.result?.list || [];
    const instMap = new Map(instList.map((i) => [i.symbol, i]));

    const pairs: VenuePairInfo[] = instList
      .filter((i) => i.status === 'Trading')
      .map((i) => ({
        venueId: 'bybit',
        symbol: i.symbol,
        displaySymbol: `${i.baseCoin}/${i.quoteCoin}`,
        baseAsset: i.baseCoin,
        quoteAsset: i.quoteCoin,
        wsSymbol: i.symbol,
        status: 'Active',
        officialUrl: getOfficialTradeUrl('bybit', i.baseCoin, i.quoteCoin, i.symbol),
      }));

    const tickers: VenueTickerSnapshot[] = tickList
      .map((t): VenueTickerSnapshot | null => {
        const inst = instMap.get(t.symbol);
        const base =
          inst?.baseCoin ||
          t.symbol.replace(/(USDT|USDC|BTC|ETH|EUR)$/, '') ||
          t.symbol;
        const quote =
          inst?.quoteCoin ||
          (t.symbol.endsWith('USDT')
            ? 'USDT'
            : t.symbol.endsWith('USDC')
            ? 'USDC'
            : 'USDT');
        const lastPrice = Number(t.lastPrice);
        if (!Number.isFinite(lastPrice) || lastPrice <= 0) return null;
        const rawPct = Number(t.price24hPcnt);
        return {
          venueId: 'bybit',
          symbol: t.symbol,
          displaySymbol: `${base}/${quote}`,
          baseAsset: base,
          quoteAsset: quote,
          lastPrice,
          bidPrice: Number(t.bid1Price) || null,
          askPrice: Number(t.ask1Price) || null,
          change24hPct: Number.isFinite(rawPct) ? rawPct * 100 : null,
          high24h: Number(t.highPrice24h) || null,
          low24h: Number(t.lowPrice24h) || null,
          volume24hBase: Number(t.volume24h) || null,
          quoteVolume24hUsd: Number(t.turnover24h) || null,
          updatedAt: tickRes.fetchedAt,
          officialUrl: getOfficialTradeUrl('bybit', base, quote, t.symbol),
        };
      })
      .filter((x): x is VenueTickerSnapshot => Boolean(x))
      .sort((a, b) => (b.quoteVolume24hUsd || 0) - (a.quoteVolume24hUsd || 0));

    recordHealthLog({
      sourceId: 'src-bybit-public',
      sourceName: 'Bybit v5 Public Spot API',
      endpointUrl: 'https://api.bybit.com/v5/market/tickers?category=spot',
      status: 'live',
      lastObserved: new Date(tickRes.fetchedAt).toISOString(),
      recordCount: tickers.length,
    });

    return { pairs, tickers, fetchedAt: tickRes.fetchedAt };
  }

  if (venueId === 'kraken') {
    const pairsRes = await fetchJsonVenue<{
      result?: Record<
        string,
        {
          altname: string;
          wsname?: string;
          base: string;
          quote: string;
          status?: string;
        }
      >;
    }>('kraken-assetpairs', 'https://api.kraken.com/0/public/AssetPairs', 300_000, signal);

    const rawPairs = Object.values(pairsRes.data.result || {});
    const usdPairs = rawPairs.filter(
      (p) =>
        p.status !== 'cancel_only' &&
        (p.quote === 'ZUSD' || p.quote === 'USD' || p.quote === 'USDT' || p.quote === 'ZEUR')
    );

    const pairs: VenuePairInfo[] = usdPairs.map((p) => {
      const baseAsset = cleanKrakenAsset(p.base);
      const quoteAsset = cleanKrakenAsset(p.quote);
      return {
        venueId: 'kraken',
        symbol: p.altname,
        displaySymbol: `${baseAsset}/${quoteAsset}`,
        baseAsset,
        quoteAsset,
        wsSymbol: p.wsname || `${baseAsset}/${quoteAsset}`,
        status: 'Active',
        officialUrl: getOfficialTradeUrl('kraken', baseAsset, quoteAsset, p.altname),
      };
    });

    const priorityAlt = [
      'XBTUSD',
      'ETHUSD',
      'SOLUSD',
      'XRPUSD',
      'AVAXUSD',
      'DOGEUSD',
      'ADAUSD',
      'LINKUSD',
      'SUIUSD',
      'DOTUSD',
      'LTCUSD',
      'BCHUSD',
      'NEARUSD',
      'APTUSD',
      'ARBUSD',
      'OPUSD',
      'PEPEUSD',
      'SHIBUSD',
      'TONUSD',
      'UNIUSD',
      'AAVEUSD',
      'ATOMUSD',
      'FILUSD',
      'XBTUSDT',
      'ETHUSDT',
      'SOLUSDT',
    ];
    const querySubset = Array.from(
      new Set([
        ...priorityAlt,
        ...pairs
          .filter((p) => p.quoteAsset === 'USD')
          .slice(0, 20)
          .map((p) => p.symbol),
      ])
    ).slice(0, 35);

    const tickRes = await fetchJsonVenue<{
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
    }>(
      `kraken-multi-tick-${querySubset.length}`,
      `https://api.kraken.com/0/public/Ticker?pair=${encodeURIComponent(querySubset.join(','))}`,
      10_000,
      signal
    );

    const resultMap = tickRes.data.result || {};
    const pairLookup = new Map<string, VenuePairInfo>();
    for (const p of pairs) {
      pairLookup.set(p.symbol, p);
      pairLookup.set(p.wsSymbol.replace('/', ''), p);
    }

    const tickers: VenueTickerSnapshot[] = Object.entries(resultMap)
      .map(([rawKey, row]): VenueTickerSnapshot | null => {
        const mapped =
          pairLookup.get(rawKey) ||
          pairLookup.get(rawKey.replace(/^X/, '').replace(/Z(?=[A-Z]{3}$)/, ''));
        const cleanKey = rawKey
          .replace(/^XXBTZUSD$/, 'BTCUSD')
          .replace(/^XETHZUSD$/, 'ETHUSD')
          .replace(/^XXRPZUSD$/, 'XRPUSD')
          .replace(/^XDGUSD$/, 'DOGEUSD');
        const base =
          mapped?.baseAsset ||
          cleanKey.replace(/(USDT|USD|EUR)$/, '') ||
          cleanKey;
        const quote =
          mapped?.quoteAsset ||
          (cleanKey.endsWith('USDT') ? 'USDT' : cleanKey.endsWith('EUR') ? 'EUR' : 'USD');
        const querySymbol = mapped?.symbol || rawKey;

        const lastPrice = Number(row.c?.[0]);
        if (!Number.isFinite(lastPrice) || lastPrice <= 0) return null;
        const open = Number(row.o);
        const change24hPct =
          Number.isFinite(open) && open > 0 ? ((lastPrice - open) / open) * 100 : null;
        const baseVol = Number(row.v?.[1]);
        const quoteVol =
          Number.isFinite(baseVol) && baseVol > 0 ? baseVol * lastPrice : null;

        return {
          venueId: 'kraken',
          symbol: querySymbol,
          displaySymbol: `${base}/${quote}`,
          baseAsset: base,
          quoteAsset: quote,
          lastPrice,
          bidPrice: Number(row.b?.[0]) || null,
          askPrice: Number(row.a?.[0]) || null,
          change24hPct,
          high24h: Number(row.h?.[1]) || null,
          low24h: Number(row.l?.[1]) || null,
          volume24hBase: Number.isFinite(baseVol) ? baseVol : null,
          quoteVolume24hUsd: quoteVol,
          updatedAt: tickRes.fetchedAt,
          officialUrl: getOfficialTradeUrl('kraken', base, quote, querySymbol),
        };
      })
      .filter((x): x is VenueTickerSnapshot => Boolean(x))
      .sort((a, b) => (b.quoteVolume24hUsd || 0) - (a.quoteVolume24hUsd || 0));

    recordHealthLog({
      sourceId: 'src-kraken-public',
      sourceName: 'Kraken Public Spot REST API',
      endpointUrl: 'https://api.kraken.com/0/public/AssetPairs',
      status: 'live',
      lastObserved: new Date(tickRes.fetchedAt).toISOString(),
      recordCount: pairs.length,
    });

    return { pairs, tickers, fetchedAt: tickRes.fetchedAt };
  }

  // Coinbase Exchange
  const prodsRes = await fetchJsonVenue<
    Array<{
      id: string;
      base_currency: string;
      quote_currency: string;
      status: string;
      trading_disabled?: boolean;
    }>
  >('coinbase-products', 'https://api.exchange.coinbase.com/products', 300_000, signal);

  const pairs: VenuePairInfo[] = (prodsRes.data || [])
    .filter((p) => p.status === 'online' && !p.trading_disabled)
    .map((p) => ({
      venueId: 'coinbase',
      symbol: p.id,
      displaySymbol: `${p.base_currency}/${p.quote_currency}`,
      baseAsset: p.base_currency,
      quoteAsset: p.quote_currency,
      wsSymbol: p.id,
      status: 'Active',
      officialUrl: getOfficialTradeUrl('coinbase', p.base_currency, p.quote_currency, p.id),
    }));

  const curatedIds = [
    'BTC-USD',
    'ETH-USD',
    'SOL-USD',
    'XRP-USD',
    'AVAX-USD',
    'DOGE-USD',
    'LINK-USD',
    'ADA-USD',
    'SUI-USD',
    'NEAR-USD',
    'LTC-USD',
    'BCH-USD',
    'ARB-USD',
    'OP-USD',
    'AAVE-USD',
    'UNI-USD',
    'PEPE-USD',
    'APT-USD',
  ].filter((id) => pairs.some((p) => p.symbol === id));

  const tickerResults = await Promise.all(
    curatedIds.map(async (id): Promise<VenueTickerSnapshot | null> => {
      try {
        const [tRes, sRes] = await Promise.all([
          fetchJsonVenue<{
            price?: string;
            bid?: string;
            ask?: string;
            volume?: string;
          }>(`cb-tick-${id}`, `https://api.exchange.coinbase.com/products/${id}/ticker`, 12_000, signal),
          fetchJsonVenue<{
            open?: string;
            high?: string;
            low?: string;
            last?: string;
            volume?: string;
          }>(`cb-stat-${id}`, `https://api.exchange.coinbase.com/products/${id}/stats`, 20_000, signal),
        ]);
        const [base, quote] = id.split('-');
        const lastPrice = Number(tRes.data.price || sRes.data.last);
        if (!Number.isFinite(lastPrice) || lastPrice <= 0) return null;
        const open = Number(sRes.data.open);
        const change24hPct =
          Number.isFinite(open) && open > 0 ? ((lastPrice - open) / open) * 100 : null;
        const baseVol = Number(sRes.data.volume || tRes.data.volume);
        const quoteVol =
          Number.isFinite(baseVol) && baseVol > 0 ? baseVol * lastPrice : null;

        return {
          venueId: 'coinbase' as const,
          symbol: id,
          displaySymbol: `${base}/${quote}`,
          baseAsset: base,
          quoteAsset: quote,
          lastPrice,
          bidPrice: Number(tRes.data.bid) || null,
          askPrice: Number(tRes.data.ask) || null,
          change24hPct,
          high24h: Number(sRes.data.high) || null,
          low24h: Number(sRes.data.low) || null,
          volume24hBase: Number.isFinite(baseVol) ? baseVol : null,
          quoteVolume24hUsd: quoteVol,
          updatedAt: tRes.fetchedAt,
          officialUrl: getOfficialTradeUrl('coinbase', base, quote, id),
        };
      } catch {
        return null;
      }
    })
  );

  const tickers: VenueTickerSnapshot[] = tickerResults
    .filter((x): x is VenueTickerSnapshot => x !== null)
    .sort((a, b) => (b.quoteVolume24hUsd || 0) - (a.quoteVolume24hUsd || 0));

  const fetchedAt = Date.now();
  recordHealthLog({
    sourceId: 'src-coinbase-public',
    sourceName: 'Coinbase Exchange Public API',
    endpointUrl: 'https://api.exchange.coinbase.com/products',
    status: tickers.length > 0 ? 'live' : 'cached',
    lastObserved: new Date(fetchedAt).toISOString(),
    recordCount: pairs.length,
  });

  return { pairs, tickers, fetchedAt };
}

export async function fetchVenueSingleTicker(
  venueId: SpotVenueId,
  symbol: string,
  signal?: AbortSignal
): Promise<VenueTickerSnapshot | null> {
  const clean = symbol.trim().toUpperCase();
  if (!clean) return null;

  if (venueId === 'coinbase') {
    const product = clean.includes('-') ? clean : `${clean.replace(/(USD|USDT)$/, '')}-USD`;
    const [base, quote] = product.split('-');
    const [tRes, sRes] = await Promise.all([
      fetchJsonVenue<{
        price?: string;
        bid?: string;
        ask?: string;
        volume?: string;
      }>(`cb-tick-${product}`, `https://api.exchange.coinbase.com/products/${product}/ticker`, 6_000, signal),
      fetchJsonVenue<{
        open?: string;
        high?: string;
        low?: string;
        last?: string;
        volume?: string;
      }>(`cb-stat-${product}`, `https://api.exchange.coinbase.com/products/${product}/stats`, 12_000, signal),
    ]);
    const lastPrice = Number(tRes.data.price || sRes.data.last);
    if (!Number.isFinite(lastPrice) || lastPrice <= 0) return null;
    const open = Number(sRes.data.open);
    const change24hPct =
      Number.isFinite(open) && open > 0 ? ((lastPrice - open) / open) * 100 : null;
    const baseVol = Number(sRes.data.volume || tRes.data.volume);
    return {
      venueId: 'coinbase',
      symbol: product,
      displaySymbol: `${base}/${quote}`,
      baseAsset: base,
      quoteAsset: quote,
      lastPrice,
      bidPrice: Number(tRes.data.bid) || null,
      askPrice: Number(tRes.data.ask) || null,
      change24hPct,
      high24h: Number(sRes.data.high) || null,
      low24h: Number(sRes.data.low) || null,
      volume24hBase: Number.isFinite(baseVol) ? baseVol : null,
      quoteVolume24hUsd: Number.isFinite(baseVol) ? baseVol * lastPrice : null,
      updatedAt: tRes.fetchedAt,
      officialUrl: getOfficialTradeUrl('coinbase', base, quote, product),
    };
  }

  if (venueId === 'kraken') {
    const res = await fetchJsonVenue<{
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
    }>(
      `kraken-single-${clean}`,
      `https://api.kraken.com/0/public/Ticker?pair=${encodeURIComponent(clean)}`,
      6_000,
      signal
    );
    const entries = Object.entries(res.data.result || {});
    if (entries.length === 0) return null;
    const [, row] = entries[0];
    const lastPrice = Number(row.c?.[0]);
    if (!Number.isFinite(lastPrice) || lastPrice <= 0) return null;
    const open = Number(row.o);
    const baseVol = Number(row.v?.[1]);
    const quote = clean.endsWith('USDT') ? 'USDT' : clean.endsWith('EUR') ? 'EUR' : 'USD';
    const rawBase = clean.replace(/(USDT|USD|EUR)$/, '');
    const base = rawBase === 'XBT' ? 'BTC' : rawBase === 'XDG' ? 'DOGE' : rawBase;
    return {
      venueId: 'kraken',
      symbol: clean,
      displaySymbol: `${base}/${quote}`,
      baseAsset: base,
      quoteAsset: quote,
      lastPrice,
      bidPrice: Number(row.b?.[0]) || null,
      askPrice: Number(row.a?.[0]) || null,
      change24hPct: Number.isFinite(open) && open > 0 ? ((lastPrice - open) / open) * 100 : null,
      high24h: Number(row.h?.[1]) || null,
      low24h: Number(row.l?.[1]) || null,
      volume24hBase: Number.isFinite(baseVol) ? baseVol : null,
      quoteVolume24hUsd: Number.isFinite(baseVol) ? baseVol * lastPrice : null,
      updatedAt: res.fetchedAt,
      officialUrl: getOfficialTradeUrl('kraken', base, quote, clean),
    };
  }

  // Bybit
  const res = await fetchJsonVenue<{
    result?: {
      list?: Array<{
        symbol: string;
        lastPrice?: string;
        bid1Price?: string;
        ask1Price?: string;
        price24hPcnt?: string;
        highPrice24h?: string;
        lowPrice24h?: string;
        volume24h?: string;
        turnover24h?: string;
      }>;
    };
  }>(
    `bybit-single-${clean}`,
    `https://api.bybit.com/v5/market/tickers?category=spot&symbol=${encodeURIComponent(clean)}`,
    6_000,
    signal
  );
  const row = res.data.result?.list?.[0];
  if (!row) return null;
  const lastPrice = Number(row.lastPrice);
  if (!Number.isFinite(lastPrice) || lastPrice <= 0) return null;
  const quote = clean.endsWith('USDC') ? 'USDC' : clean.endsWith('BTC') ? 'BTC' : 'USDT';
  const base = clean.replace(/(USDT|USDC|BTC)$/, '') || clean;
  const rawPct = Number(row.price24hPcnt);
  return {
    venueId: 'bybit',
    symbol: clean,
    displaySymbol: `${base}/${quote}`,
    baseAsset: base,
    quoteAsset: quote,
    lastPrice,
    bidPrice: Number(row.bid1Price) || null,
    askPrice: Number(row.ask1Price) || null,
    change24hPct: Number.isFinite(rawPct) ? rawPct * 100 : null,
    high24h: Number(row.highPrice24h) || null,
    low24h: Number(row.lowPrice24h) || null,
    volume24hBase: Number(row.volume24h) || null,
    quoteVolume24hUsd: Number(row.turnover24h) || null,
    updatedAt: res.fetchedAt,
    officialUrl: getOfficialTradeUrl('bybit', base, quote, clean),
  };
}

export async function fetchVenueCandles(
  venueId: SpotVenueId,
  symbol: string,
  interval: VenueIntervalOption,
  signal?: AbortSignal
): Promise<{ candles: VenueCandleSeries; fetchedAt: number }> {
  if (venueId === 'coinbase') {
    const granMap: Record<VenueIntervalOption, number> = {
      '1m': 60,
      '5m': 300,
      '15m': 900,
      '1h': 3600,
      '4h': 21600,
      '1d': 86400,
    };
    const gran = granMap[interval];
    const url = `https://api.exchange.coinbase.com/products/${encodeURIComponent(symbol)}/candles?granularity=${gran}`;
    const res = await fetchJsonVenue<number[][]>(`cb-k-${symbol}-${gran}`, url, 15_000, signal);
    const sorted = [...(res.data || [])]
      .filter((row) => Array.isArray(row) && row.length >= 6)
      .sort((a, b) => a[0] - b[0]);

    const candles: VenueCandleSeries = sorted.map((row, idx) => ({
      time: row[0], // seconds
      openTimeMs: row[0] * 1000,
      closeTimeMs: (row[0] + gran) * 1000,
      open: Number(row[3]),
      high: Number(row[2]),
      low: Number(row[1]),
      close: Number(row[4]),
      volume: Number(row[5]),
      quoteVolume: Number(row[5]) * Number(row[4]),
      trades: 0,
      isClosed: idx < sorted.length - 1,
      origin: 'REST snapshot',
    }));
    return { candles, fetchedAt: res.fetchedAt };
  }

  if (venueId === 'kraken') {
    const intMap: Record<VenueIntervalOption, number> = {
      '1m': 1,
      '5m': 5,
      '15m': 15,
      '1h': 60,
      '4h': 240,
      '1d': 1440,
    };
    const mins = intMap[interval];
    const url = `https://api.kraken.com/0/public/OHLC?pair=${encodeURIComponent(symbol)}&interval=${mins}`;
    const res = await fetchJsonVenue<{
      result?: Record<string, unknown>;
    }>(`kr-k-${symbol}-${mins}`, url, 15_000, signal);

    const rowsEntry = Object.entries(res.data.result || {}).find(([k]) => k !== 'last');
    const rawRows = Array.isArray(rowsEntry?.[1]) ? (rowsEntry[1] as Array<Array<string | number>>) : [];
    const slicedRows = rawRows.slice(-240);
    const candles: VenueCandleSeries = slicedRows.map((row, idx) => ({
      time: Number(row[0]),
      openTimeMs: Number(row[0]) * 1000,
      closeTimeMs: (Number(row[0]) + mins * 60) * 1000,
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[6]),
      quoteVolume: Number(row[6]) * Number(row[4]),
      trades: Number(row[7]) || 0,
      isClosed: idx < slicedRows.length - 1,
      origin: 'REST snapshot',
    }));
    return { candles, fetchedAt: res.fetchedAt };
  }

  // Bybit
  const byMap: Record<VenueIntervalOption, string> = {
    '1m': '1',
    '5m': '5',
    '15m': '15',
    '1h': '60',
    '4h': '240',
    '1d': 'D',
  };
  const intCode = byMap[interval];
  const byIntervalMsMap: Record<VenueIntervalOption, number> = {
    '1m': 60_000,
    '5m': 300_000,
    '15m': 900_000,
    '1h': 3_600_000,
    '4h': 14_400_000,
    '1d': 86_400_000,
  };
  const url = `https://api.bybit.com/v5/market/kline?category=spot&symbol=${encodeURIComponent(symbol)}&interval=${intCode}&limit=200`;
  const res = await fetchJsonVenue<{
    result?: { list?: string[][] };
  }>(`by-k-${symbol}-${intCode}`, url, 12_000, signal);

  const rawRows = [...(res.data.result?.list || [])].sort(
    (a, b) => Number(a[0]) - Number(b[0])
  );
  const stepMs = byIntervalMsMap[interval];
  const candles: VenueCandleSeries = rawRows.map((row, idx) => ({
    time: Math.floor(Number(row[0]) / 1000),
    openTimeMs: Number(row[0]),
    closeTimeMs: Number(row[0]) + stepMs,
    open: Number(row[1]),
    high: Number(row[2]),
    low: Number(row[3]),
    close: Number(row[4]),
    volume: Number(row[5]),
    quoteVolume: Number(row[6]),
    trades: 0,
    isClosed: idx < rawRows.length - 1,
    origin: 'REST snapshot',
  }));
  return { candles, fetchedAt: res.fetchedAt };
}

function accumulateBook(rows: Array<[number, number]>, limit = 16): VenueBookLevel[] {
  let running = 0;
  return rows.slice(0, limit).map(([price, size]) => {
    running += size;
    return { price, size, total: running };
  });
}

export async function fetchVenueOrderBook(
  venueId: SpotVenueId,
  symbol: string,
  signal?: AbortSignal
): Promise<VenueOrderBookSnapshot> {
  if (venueId === 'coinbase') {
    const res = await fetchJsonVenue<{
      bids?: Array<[string, string, number]>;
      asks?: Array<[string, string, number]>;
    }>(
      `cb-book-${symbol}`,
      `https://api.exchange.coinbase.com/products/${encodeURIComponent(symbol)}/book?level=2`,
      4_000,
      signal
    );
    const bids = accumulateBook(
      (res.data.bids || []).map((b) => [Number(b[0]), Number(b[1])])
    );
    const asks = accumulateBook(
      (res.data.asks || []).map((a) => [Number(a[0]), Number(a[1])])
    );
    const bestBid = bids[0]?.price || 0;
    const bestAsk = asks[0]?.price || 0;
    const mid = bestBid > 0 && bestAsk > 0 ? (bestBid + bestAsk) / 2 : bestBid || bestAsk;
    const spread = bestBid > 0 && bestAsk > 0 ? Math.max(0, bestAsk - bestBid) : 0;
    return {
      symbol,
      bids,
      asks,
      bestBid,
      bestAsk,
      midPrice: mid,
      spread,
      spreadPct: mid > 0 ? (spread / mid) * 100 : 0,
      updatedAt: res.fetchedAt,
    };
  }

  if (venueId === 'kraken') {
    const res = await fetchJsonVenue<{
      result?: Record<
        string,
        {
          bids?: Array<[string, string, number]>;
          asks?: Array<[string, string, number]>;
        }
      >;
    }>(
      `kr-book-${symbol}`,
      `https://api.kraken.com/0/public/Depth?pair=${encodeURIComponent(symbol)}&count=25`,
      4_000,
      signal
    );
    const first = Object.values(res.data.result || {})[0];
    const bids = accumulateBook(
      (first?.bids || []).map((b) => [Number(b[0]), Number(b[1])])
    );
    const asks = accumulateBook(
      (first?.asks || []).map((a) => [Number(a[0]), Number(a[1])])
    );
    const bestBid = bids[0]?.price || 0;
    const bestAsk = asks[0]?.price || 0;
    const mid = bestBid > 0 && bestAsk > 0 ? (bestBid + bestAsk) / 2 : bestBid || bestAsk;
    const spread = bestBid > 0 && bestAsk > 0 ? Math.max(0, bestAsk - bestBid) : 0;
    return {
      symbol,
      bids,
      asks,
      bestBid,
      bestAsk,
      midPrice: mid,
      spread,
      spreadPct: mid > 0 ? (spread / mid) * 100 : 0,
      updatedAt: res.fetchedAt,
    };
  }

  // Bybit
  const res = await fetchJsonVenue<{
    result?: {
      b?: Array<[string, string]>;
      a?: Array<[string, string]>;
    };
  }>(
    `by-book-${symbol}`,
    `https://api.bybit.com/v5/market/orderbook?category=spot&symbol=${encodeURIComponent(symbol)}&limit=25`,
    4_000,
    signal
  );
  const bids = accumulateBook(
    (res.data.result?.b || []).map((b) => [Number(b[0]), Number(b[1])])
  );
  const asks = accumulateBook(
    (res.data.result?.a || []).map((a) => [Number(a[0]), Number(a[1])])
  );
  const bestBid = bids[0]?.price || 0;
  const bestAsk = asks[0]?.price || 0;
  const mid = bestBid > 0 && bestAsk > 0 ? (bestBid + bestAsk) / 2 : bestBid || bestAsk;
  const spread = bestBid > 0 && bestAsk > 0 ? Math.max(0, bestAsk - bestBid) : 0;
  return {
    symbol,
    bids,
    asks,
    bestBid,
    bestAsk,
    midPrice: mid,
    spread,
    spreadPct: mid > 0 ? (spread / mid) * 100 : 0,
    updatedAt: res.fetchedAt,
  };
}

export async function fetchVenueRecentTrades(
  venueId: SpotVenueId,
  symbol: string,
  signal?: AbortSignal
): Promise<VenueRecentTrade[]> {
  if (venueId === 'coinbase') {
    const res = await fetchJsonVenue<
      Array<{
        trade_id: number;
        price: string;
        size: string;
        time: string;
        side: 'buy' | 'sell';
      }>
    >(
      `cb-trades-${symbol}`,
      `https://api.exchange.coinbase.com/products/${encodeURIComponent(symbol)}/trades?limit=35`,
      4_000,
      signal
    );
    return (res.data || []).map((t) => ({
      id: `cb-${t.trade_id}`,
      price: Number(t.price),
      qty: Number(t.size),
      time: Date.parse(t.time) || Date.now(),
      isBuyerMaker: t.side === 'sell',
    }));
  }

  if (venueId === 'kraken') {
    const res = await fetchJsonVenue<{
      result?: Record<string, unknown>;
    }>(
      `kr-trades-${symbol}`,
      `https://api.kraken.com/0/public/Trades?pair=${encodeURIComponent(symbol)}&count=35`,
      4_000,
      signal
    );
    const entry = Object.entries(res.data.result || {}).find(([k]) => k !== 'last');
    const raw = Array.isArray(entry?.[1]) ? (entry[1] as Array<string | number>[]) : [];
    return raw
      .slice(-35)
      .reverse()
      .map((t, idx) => ({
        id: `kr-${String(t[6] || idx)}-${t[2]}`,
        price: Number(t[0]),
        qty: Number(t[1]),
        time: Math.floor(Number(t[2]) * 1000),
        isBuyerMaker: String(t[3]) === 's',
      }));
  }

  // Bybit
  const res = await fetchJsonVenue<{
    result?: {
      list?: Array<{
        execId: string;
        price: string;
        size: string;
        side: string;
        time: string;
      }>;
    };
  }>(
    `by-trades-${symbol}`,
    `https://api.bybit.com/v5/market/recent-trade?category=spot&symbol=${encodeURIComponent(symbol)}&limit=35`,
    4_000,
    signal
  );
  return (res.data.result?.list || []).map((t) => ({
    id: `by-${t.execId}`,
    price: Number(t.price),
    qty: Number(t.size),
    time: Number(t.time) || Date.now(),
    isBuyerMaker: t.side.toLowerCase() === 'sell',
  }));
}

export function subscribeVenueLiveTicker(
  venueId: SpotVenueId,
  wsSymbol: string,
  onTick: (patch: { price: number; bid?: number; ask?: number; time: number }) => void,
  onStatus: (status: 'connecting' | 'connected' | 'reconnecting' | 'error') => void
): () => void {
  if (typeof WebSocket === 'undefined') {
    onStatus('error');
    return () => undefined;
  }

  let ws: WebSocket | null = null;
  let closedByCaller = false;
  let reconnectTimer: number | null = null;
  const meta = SPOT_VENUE_META[venueId];

  const connect = () => {
    if (closedByCaller) return;
    onStatus('connecting');
    try {
      ws = new WebSocket(meta.wsUrl);
      ws.onopen = () => {
        onStatus('connected');
        if (venueId === 'coinbase') {
          ws?.send(
            JSON.stringify({
              type: 'subscribe',
              product_ids: [wsSymbol],
              channels: ['ticker'],
            })
          );
        } else if (venueId === 'kraken') {
          ws?.send(
            JSON.stringify({
              method: 'subscribe',
              params: { channel: 'ticker', symbol: [wsSymbol] },
            })
          );
        } else {
          ws?.send(
            JSON.stringify({
              op: 'subscribe',
              args: [`tickers.${wsSymbol}`],
            })
          );
        }
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data));
          if (venueId === 'coinbase' && msg.type === 'ticker' && msg.price) {
            onTick({
              price: Number(msg.price),
              bid: msg.best_bid ? Number(msg.best_bid) : undefined,
              ask: msg.best_ask ? Number(msg.best_ask) : undefined,
              time: Date.now(),
            });
          } else if (venueId === 'kraken' && msg.channel === 'ticker' && Array.isArray(msg.data) && msg.data[0]) {
            const row = msg.data[0];
            if (row.last) {
              onTick({
                price: Number(row.last),
                bid: row.bid ? Number(row.bid) : undefined,
                ask: row.ask ? Number(row.ask) : undefined,
                time: Date.now(),
              });
            }
          } else if (venueId === 'bybit' && String(msg.topic || '').startsWith('tickers.') && msg.data?.lastPrice) {
            onTick({
              price: Number(msg.data.lastPrice),
              time: Number(msg.ts) || Date.now(),
            });
          }
        } catch {
          // Ignore malformed WS frames
        }
      };

      ws.onerror = () => {
        onStatus('error');
      };

      ws.onclose = () => {
        if (!closedByCaller) {
          onStatus('reconnecting');
          reconnectTimer = window.setTimeout(connect, 5000);
        }
      };
    } catch {
      onStatus('error');
    }
  };

  connect();

  return () => {
    closedByCaller = true;
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    try {
      ws?.close();
    } catch {
      // Ignore close error
    }
  };
}
