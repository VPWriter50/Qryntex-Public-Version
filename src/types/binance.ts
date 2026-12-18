export type BinanceInterval =
  | '1m'
  | '3m'
  | '5m'
  | '15m'
  | '30m'
  | '1h'
  | '2h'
  | '4h'
  | '6h'
  | '8h'
  | '12h'
  | '1d'
  | '3d'
  | '1w'
  | '1M';

export const BINANCE_INTERVALS: ReadonlyArray<{
  value: BinanceInterval;
  label: string;
  group: 'Intraday' | 'Swing';
}> = [
  { value: '1m', label: '1m', group: 'Intraday' },
  { value: '3m', label: '3m', group: 'Intraday' },
  { value: '5m', label: '5m', group: 'Intraday' },
  { value: '15m', label: '15m', group: 'Intraday' },
  { value: '30m', label: '30m', group: 'Intraday' },
  { value: '1h', label: '1h', group: 'Intraday' },
  { value: '2h', label: '2h', group: 'Intraday' },
  { value: '4h', label: '4h', group: 'Swing' },
  { value: '6h', label: '6h', group: 'Swing' },
  { value: '8h', label: '8h', group: 'Swing' },
  { value: '12h', label: '12h', group: 'Swing' },
  { value: '1d', label: '1d', group: 'Swing' },
  { value: '3d', label: '3d', group: 'Swing' },
  { value: '1w', label: '1w', group: 'Swing' },
  { value: '1M', label: '1M', group: 'Swing' },
];

export type BinanceRollingWindow = '1h' | '4h' | '1d' | '7d';

export type BinanceDataOrigin = 'Live' | 'REST snapshot' | 'Cached' | 'Historical';

export type BinanceConnectionStatus =
  | 'connecting'
  | 'live'
  | 'reconnecting'
  | 'fallback'
  | 'error'
  | 'closed';

export type BinanceOrderBookDepthLimit = 5 | 10 | 20 | 50 | 100 | 500 | 1000;

export interface BinanceSymbolFilterSummary {
  tickSize?: string;
  minPrice?: string;
  maxPrice?: string;
  stepSize?: string;
  minQty?: string;
  maxQty?: string;
  minNotional?: string;
}

export interface BinanceSymbolInfo {
  symbol: string;
  pairLabel: string;
  status: string;
  baseAsset: string;
  baseAssetPrecision: number;
  quoteAsset: string;
  quoteAssetPrecision: number;
  isSpotTradingAllowed: boolean;
  permissions: string[];
  filters: BinanceSymbolFilterSummary;
}

export interface BinanceExchangeMetadata {
  timezone: string;
  serverTime: number;
  symbols: BinanceSymbolInfo[];
  symbolMap: Record<string, BinanceSymbolInfo>;
  quoteAssets: string[];
  fetchedAt: number;
  origin: BinanceDataOrigin;
}

export interface BinanceTicker24hr {
  symbol: string;
  lastPrice: number;
  priceChange: number;
  priceChangePercent: number;
  weightedAvgPrice: number;
  prevClosePrice: number;
  openPrice: number;
  highPrice: number;
  lowPrice: number;
  bidPrice?: number;
  askPrice?: number;
  volume: number;
  quoteVolume: number;
  openTime: number;
  closeTime: number;
  count: number;
  eventTime?: number;
  fetchedAt: number;
  origin: BinanceDataOrigin;
}

export interface BinanceRollingTicker {
  symbol: string;
  windowSize: BinanceRollingWindow;
  priceChange: number;
  priceChangePercent: number;
  weightedAvgPrice: number;
  openPrice: number;
  highPrice: number;
  lowPrice: number;
  lastPrice: number;
  volume: number;
  quoteVolume: number;
  openTime: number;
  closeTime: number;
  firstId: number;
  lastId: number;
  count: number;
  fetchedAt: number;
  origin: BinanceDataOrigin;
}

export interface BinanceBookTicker {
  symbol: string;
  bidPrice: number;
  bidQty: number;
  askPrice: number;
  askQty: number;
  spread: number;
  spreadBps: number;
  midPrice: number;
  updatedAt: number;
  origin: BinanceDataOrigin;
}

export interface BinancePriceLookup {
  symbol: string;
  price: number;
  fetchedAt: number;
  origin: BinanceDataOrigin;
}

export interface BinanceCandle {
  time: number; // Unix timestamp in seconds (Lightweight Charts compatible)
  openTimeMs: number;
  closeTimeMs: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  quoteVolume: number;
  trades: number;
  isClosed: boolean;
  origin: BinanceDataOrigin;
}

export interface BinanceOrderBookLevel {
  price: number;
  qty: number;
  totalQty: number;
  notionalQuote: number;
}

export interface BinanceOrderBookState {
  symbol: string;
  lastUpdateId: number;
  bids: BinanceOrderBookLevel[];
  asks: BinanceOrderBookLevel[];
  spread: number;
  spreadBps: number;
  midPrice: number;
  imbalancePct: number;
  syncStatus: 'synced' | 'syncing' | 'desynced' | 'unavailable';
  depthLimit: BinanceOrderBookDepthLimit;
  updatedAt: number;
  origin: BinanceDataOrigin;
  note?: string;
}

export interface BinanceTradeItem {
  id: number;
  price: number;
  qty: number;
  quoteQty: number;
  time: number;
  isBuyerMaker: boolean;
  tradeType: 'raw' | 'agg';
  origin: BinanceDataOrigin;
}

export interface BinanceRateLimitState {
  usedWeight1m: number | null;
  estimatedWeight1m: number;
  limit1m: number;
  status: 'normal' | 'backoff' | 'banned';
  retryAfterSec: number | null;
  cooldownUntilMs: number | null;
  lastHttpStatus: number | null;
  lastError: string | null;
  updatedAt: number;
}

export interface BinanceIndicatorPoint {
  time: number;
  value: number;
}

export interface BinanceIndicatorsSnapshot {
  symbol: string;
  interval: BinanceInterval;
  calculatedAt: number;
  candleCount: number;
  closedCandleCount: number;
  latestClose: number | null;
  sma20: number | null;
  sma50: number | null;
  ema12: number | null;
  ema26: number | null;
  rsi14: number | null;
  macd: {
    line: number;
    signal9: number;
    histogram: number;
  } | null;
  bollinger20: {
    upper: number;
    middle: number;
    lower: number;
    bandwidthPct: number;
  } | null;
  volumeChangePct: number | null;
  volumeVsAvg20Pct: number | null;
  volatility20Pct: number | null;
  bidAskSpread: number | null;
  bidAskSpreadBps: number | null;
  orderBookImbalancePct: number | null;
  series: {
    sma20: BinanceIndicatorPoint[];
    ema12: BinanceIndicatorPoint[];
    bbUpper: BinanceIndicatorPoint[];
    bbMiddle: BinanceIndicatorPoint[];
    bbLower: BinanceIndicatorPoint[];
  };
}
