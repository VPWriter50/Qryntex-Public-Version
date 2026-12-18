import type { BinanceCandle, BinanceInterval } from './binance';

export type SpotVenueId = 'coinbase' | 'kraken' | 'bybit';

export interface VenuePairInfo {
  venueId: SpotVenueId;
  symbol: string; // Venue query symbol, e.g. 'BTC-USD', 'XBTUSD', 'BTCUSDT'
  displaySymbol: string; // Clean label e.g. 'BTC/USD'
  baseAsset: string;
  quoteAsset: string;
  wsSymbol: string; // WS subscription symbol e.g. 'BTC-USD', 'BTC/USD', 'BTCUSDT'
  status: 'Active' | 'Restricted';
  officialUrl: string;
}

export interface VenueTickerSnapshot {
  venueId: SpotVenueId;
  symbol: string;
  displaySymbol: string;
  baseAsset: string;
  quoteAsset: string;
  lastPrice: number;
  bidPrice: number | null;
  askPrice: number | null;
  change24hPct: number | null;
  high24h: number | null;
  low24h: number | null;
  volume24hBase: number | null;
  quoteVolume24hUsd: number | null;
  updatedAt: number;
  officialUrl: string;
}

export interface VenueBookLevel {
  price: number;
  size: number;
  total: number;
}

export interface VenueOrderBookSnapshot {
  symbol: string;
  bids: VenueBookLevel[];
  asks: VenueBookLevel[];
  bestBid: number;
  bestAsk: number;
  midPrice: number;
  spread: number;
  spreadPct: number;
  updatedAt: number;
}

export interface VenueRecentTrade {
  id: string;
  price: number;
  qty: number;
  time: number;
  isBuyerMaker: boolean;
}

export type VenueIntervalOption = Extract<
  BinanceInterval,
  '1m' | '5m' | '15m' | '1h' | '4h' | '1d'
>;

export interface VenueConfigMeta {
  id: SpotVenueId;
  name: string;
  sourceId: string;
  defaultSymbol: string;
  overviewSymbols: string[];
  officialHomeUrl: string;
  apiDocsUrl: string;
  wsUrl: string;
  restBase: string;
  accentHex: string;
  subtitle: string;
}

export type VenueCandleSeries = BinanceCandle[];
