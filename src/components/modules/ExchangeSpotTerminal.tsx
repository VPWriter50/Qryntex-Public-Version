import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  ExternalLink,
  Layers,
  Radio,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import {
  fetchVenueCandles,
  fetchVenueOrderBook,
  fetchVenueRecentTrades,
  fetchVenueSingleTicker,
  fetchVenueUniverse,
  resolveVenueSymbolForAsset,
  SPOT_VENUE_META,
  subscribeVenueLiveTicker,
} from '../../services/venueTerminals';
import type { BinanceDataOrigin } from '../../types/binance';
import type {
  SpotVenueId,
  VenueCandleSeries,
  VenueIntervalOption,
  VenueOrderBookSnapshot,
  VenuePairInfo,
  VenueRecentTrade,
  VenueTickerSnapshot,
} from '../../types/venueTerminals';
import { calculateBinanceIndicators } from '../../utils/binanceIndicators';
import { formatCompactNumber, formatPercent } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { PaginationBar } from '../PaginationBar';
import { BinanceCandleChart } from './BinanceCandleChart';

const VENUE_INTERVALS: VenueIntervalOption[] = ['1m', '5m', '15m', '1h', '4h', '1d'];
const PAGE_SIZE = 20;

function formatSpotPrice(val: number | null | undefined): string {
  if (!val || !Number.isFinite(val) || val <= 0) return '—';
  if (val >= 1000) {
    return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (val >= 1) {
    return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  }
  if (val >= 0.01) {
    return `$${val.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 6 })}`;
  }
  return `$${val.toLocaleString('en-US', { minimumFractionDigits: 6, maximumFractionDigits: 8 })}`;
}

function formatRawNum(val: number): string {
  if (!Number.isFinite(val)) return '—';
  if (val >= 1000) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (val >= 1) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return val.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 6 });
}

interface ExchangeSpotTerminalProps {
  venueId: SpotVenueId;
  initialAssetOrSymbol?: string;
  onOpenSourcesPage?: () => void;
}

export const ExchangeSpotTerminal: React.FC<ExchangeSpotTerminalProps> = ({
  venueId,
  initialAssetOrSymbol,
  onOpenSourcesPage,
}) => {
  const meta = SPOT_VENUE_META[venueId];
  const [pairs, setPairs] = useState<VenuePairInfo[]>([]);
  const [tickers, setTickers] = useState<VenueTickerSnapshot[]>([]);
  const [universeLoading, setUniverseLoading] = useState(true);
  const [universeError, setUniverseError] = useState<string | null>(null);
  const [universeFetchedAt, setUniverseFetchedAt] = useState<number | null>(null);

  const [selectedSymbol, setSelectedSymbol] = useState<string>(() =>
    initialAssetOrSymbol
      ? resolveVenueSymbolForAsset(venueId, initialAssetOrSymbol)
      : meta.defaultSymbol
  );
  const [interval, setInterval] = useState<VenueIntervalOption>('15m');

  const [detailTicker, setDetailTicker] = useState<VenueTickerSnapshot | null>(null);
  const [candles, setCandles] = useState<VenueCandleSeries>([]);
  const [candlesLoading, setCandlesLoading] = useState(true);
  const [candlesError, setCandlesError] = useState<string | null>(null);
  const [candlesOrigin, setCandlesOrigin] = useState<BinanceDataOrigin>('REST snapshot');
  const [candlesUpdatedAt, setCandlesUpdatedAt] = useState<number | null>(null);
  const [showSma20, setShowSma20] = useState(true);
  const [showEma12, setShowEma12] = useState(true);
  const [showBollinger, setShowBollinger] = useState(false);

  const [orderBook, setOrderBook] = useState<VenueOrderBookSnapshot | null>(null);
  const [recentTrades, setRecentTrades] = useState<VenueRecentTrade[]>([]);
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'reconnecting' | 'error'>('connecting');

  // Explorer filters
  const [searchQuery, setSearchQuery] = useState('');
  const [quoteFilter, setQuoteFilter] = useState<string>(venueId === 'bybit' ? 'USDT' : 'USD');
  const [sortAsc, setSortAsc] = useState(false);
  const [sortField, setSortField] = useState<'vol' | 'chg' | 'price'>('vol');
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (initialAssetOrSymbol) {
      setSelectedSymbol(resolveVenueSymbolForAsset(venueId, initialAssetOrSymbol));
    } else {
      setSelectedSymbol(meta.defaultSymbol);
    }
    setQuoteFilter(venueId === 'bybit' ? 'USDT' : 'USD');
    setPage(1);
  }, [venueId, initialAssetOrSymbol, meta.defaultSymbol]);

  const loadUniverse = useCallback(async (signal?: AbortSignal) => {
    setUniverseLoading(true);
    setUniverseError(null);
    try {
      const res = await fetchVenueUniverse(venueId, signal);
      if (!signal?.aborted) {
        setPairs(res.pairs);
        setTickers(res.tickers);
        setUniverseFetchedAt(res.fetchedAt);
      }
    } catch (err) {
      if (!signal?.aborted) {
        setUniverseError(err instanceof Error ? err.message : `${meta.name} unavailable`);
      }
    } finally {
      if (!signal?.aborted) setUniverseLoading(false);
    }
  }, [venueId, meta.name]);

  useEffect(() => {
    const controller = new AbortController();
    void loadUniverse(controller.signal);
    const timer = window.setInterval(() => {
      void loadUniverse();
    }, 30_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [loadUniverse]);

  const loadDetailRest = useCallback(
    async (signal?: AbortSignal) => {
      setCandlesLoading(true);
      setCandlesError(null);
      try {
        const [tick, kRes, book, trades] = await Promise.all([
          fetchVenueSingleTicker(venueId, selectedSymbol, signal),
          fetchVenueCandles(venueId, selectedSymbol, interval, signal),
          fetchVenueOrderBook(venueId, selectedSymbol, signal),
          fetchVenueRecentTrades(venueId, selectedSymbol, signal),
        ]);
        if (signal?.aborted) return;
        if (tick) setDetailTicker(tick);
        setCandles(kRes.candles);
        setCandlesOrigin('REST snapshot');
        setCandlesUpdatedAt(kRes.fetchedAt);
        setOrderBook(book);
        setRecentTrades(trades);
      } catch (err) {
        if (!signal?.aborted) {
          setCandlesError(err instanceof Error ? err.message : 'Failed to load market detail');
        }
      } finally {
        if (!signal?.aborted) setCandlesLoading(false);
      }
    },
    [venueId, selectedSymbol, interval]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadDetailRest(controller.signal);
    const timer = window.setInterval(() => {
      void loadDetailRest();
    }, 15_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [loadDetailRest]);

  const activeWsSymbol = useMemo(() => {
    const found = pairs.find((p) => p.symbol === selectedSymbol);
    if (found) return found.wsSymbol;
    if (venueId === 'kraken') {
      const clean = selectedSymbol.replace(/XBT/, 'BTC').replace(/XDG/, 'DOGE');
      if (clean.endsWith('USDT')) return `${clean.slice(0, -4)}/USDT`;
      if (clean.endsWith('USD')) return `${clean.slice(0, -3)}/USD`;
    }
    return selectedSymbol;
  }, [pairs, selectedSymbol, venueId]);

  useEffect(() => {
    const unsub = subscribeVenueLiveTicker(
      venueId,
      activeWsSymbol,
      (patch) => {
        setDetailTicker((prev) =>
          prev
            ? {
                ...prev,
                lastPrice: patch.price,
                bidPrice: patch.bid ?? prev.bidPrice,
                askPrice: patch.ask ?? prev.askPrice,
                updatedAt: patch.time,
              }
            : prev
        );
        setCandlesOrigin('Live');
        setCandlesUpdatedAt(patch.time);
      },
      setWsStatus
    );
    return unsub;
  }, [venueId, activeWsSymbol]);

  const overviewCards = useMemo(() => {
    const map = new Map(tickers.map((t) => [t.symbol, t]));
    return meta.overviewSymbols
      .map((sym) => map.get(sym))
      .filter((x): x is VenueTickerSnapshot => Boolean(x));
  }, [tickers, meta.overviewSymbols]);

  const quoteOptions = useMemo(() => {
    const set = new Set<string>(['ALL']);
    for (const t of tickers) set.add(t.quoteAsset);
    return Array.from(set).slice(0, 8);
  }, [tickers]);

  const filteredTickers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...tickers]
      .filter((t) => {
        if (quoteFilter !== 'ALL' && t.quoteAsset !== quoteFilter) return false;
        if (q) {
          return (
            t.symbol.toLowerCase().includes(q) ||
            t.displaySymbol.toLowerCase().includes(q) ||
            t.baseAsset.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        let diff = 0;
        if (sortField === 'vol') diff = (a.quoteVolume24hUsd || 0) - (b.quoteVolume24hUsd || 0);
        else if (sortField === 'chg') diff = (a.change24hPct || 0) - (b.change24hPct || 0);
        else diff = a.lastPrice - b.lastPrice;
        return sortAsc ? diff : -diff;
      });
  }, [tickers, quoteFilter, searchQuery, sortField, sortAsc]);

  const pagedTickers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredTickers.slice(start, start + PAGE_SIZE);
  }, [filteredTickers, page]);

  const indicators = useMemo(
    () =>
      calculateBinanceIndicators({
        symbol: selectedSymbol,
        interval,
        candles,
        bookTicker: null,
        orderBook: null,
      }),
    [selectedSymbol, interval, candles]
  );
  const currentPairUrl = sanitizeExternalUrl(detailTicker?.officialUrl || meta.officialHomeUrl);
  const safeHomeUrl = sanitizeExternalUrl(meta.officialHomeUrl);
  const safeDocsUrl = sanitizeExternalUrl(meta.apiDocsUrl);

  const depthTotals = useMemo(() => {
    if (!orderBook) return { bidTotal: 0, askTotal: 0, bidRatio: 50 };
    const bidTotal = orderBook.bids.reduce((s, b) => s + b.size, 0);
    const askTotal = orderBook.asks.reduce((s, a) => s + a.size, 0);
    const denom = bidTotal + askTotal;
    return {
      bidTotal,
      askTotal,
      bidRatio: denom > 0 ? (bidTotal / denom) * 100 : 50,
    };
  }, [orderBook]);

  return (
    <div className="space-y-6">
      {/* Terminal Header matching BinanceMarkets */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white tracking-tight">
              {meta.name} Public Spot Terminal
            </h3>
            <span className="text-xs font-medium" style={{ color: meta.accentHex }}>
              Read-Only Public Spot Data
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-600 dark:text-slate-300">
              {wsStatus === 'connected' ? (
                <>
                  <Radio className="w-3.5 h-3.5 text-teal-600 dark:text-[#14B8A6]" />
                  <span className="text-teal-600 dark:text-[#14B8A6]">WS Live</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-[#F59E0B]" />
                  <span>REST Sync</span>
                </>
              )}
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-1">
            {meta.subtitle} · Active Catalog:{' '}
            <strong className="font-mono text-slate-800 dark:text-slate-200">{pairs.length}</strong> pairs ·{' '}
            Updated{' '}
            <span className="font-mono tabular-nums">
              {universeFetchedAt ? new Date(universeFetchedAt).toLocaleTimeString() : 'Syncing'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={safeHomeUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => openExternalUrl(e, safeHomeUrl)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] whitespace-nowrap"
          >
            <span>Open {meta.name}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <a
            href={safeDocsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => openExternalUrl(e, safeDocsUrl)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
          >
            <span>API Docs</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          {onOpenSourcesPage && (
            <button
              type="button"
              onClick={onOpenSourcesPage}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
            >
              <span>Source Attribution</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              void loadUniverse();
              void loadDetailRest();
            }}
            disabled={universeLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[38px] disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${universeLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Feed</span>
          </button>
        </div>
      </div>

      {/* Quick Top Pairs Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0 mr-1">
          Quick Pairs:
        </span>
        {(['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'AVAX', 'LINK'] as const).map((asset) => {
          const sym = resolveVenueSymbolForAsset(venueId, asset);
          const match = tickers.find(
            (t) => t.symbol.toUpperCase() === sym.toUpperCase() || t.baseAsset.toUpperCase() === asset
          );
          const isSelected = selectedSymbol.toUpperCase() === sym.toUpperCase();
          const chg = match?.change24hPct ?? null;
          return (
            <button
              key={asset}
              type="button"
              onClick={() => setSelectedSymbol(match?.symbol || sym)}
              className={`shrink-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono tabular-nums transition-colors whitespace-nowrap ${
                isSelected
                  ? 'bg-[#0052FF]/10 dark:bg-[#38BDF8]/15 border-[#0052FF] dark:border-[#38BDF8] text-[#0052FF] dark:text-[#38BDF8] font-semibold'
                  : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-[#0052FF]/60'
              }`}
            >
              <span className="font-semibold text-slate-900 dark:text-white">{asset}</span>
              {match && (
                <span className="text-slate-500 dark:text-slate-400">
                  {formatSpotPrice(match.lastPrice)}
                </span>
              )}
              {chg !== null && (
                <span className={chg >= 0 ? 'text-teal-600 dark:text-[#14B8A6]' : 'text-rose-600 dark:text-[#EF4444]'}>
                  {formatPercent(chg)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {universeError && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{universeError}</span>
        </div>
      )}

      {/* 6-Asset Spot Overview Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {(overviewCards.length > 0 ? overviewCards : tickers.slice(0, 6)).map((row) => {
          const isUp = (row.change24hPct ?? 0) >= 0;
          const selected = row.symbol === selectedSymbol;
          return (
            <button
              key={row.symbol}
              type="button"
              onClick={() => setSelectedSymbol(row.symbol)}
              className={`p-3.5 rounded-xl text-left border transition-colors flex flex-col justify-between gap-2 ${
                selected
                  ? 'bg-[#0052FF]/5 dark:bg-[#0052FF]/15 border-[#0052FF]'
                  : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                  {row.displaySymbol}
                </span>
                {row.change24hPct !== null && (
                  <span
                    className={`text-xs font-mono font-semibold tabular-nums inline-flex items-center gap-0.5 ${
                      isUp ? 'text-teal-600 dark:text-[#14B8A6]' : 'text-rose-600 dark:text-[#EF4444]'
                    }`}
                  >
                    {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {formatPercent(row.change24hPct)}
                  </span>
                )}
              </div>
              <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {formatSpotPrice(row.lastPrice)}
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                Vol {row.quoteVolume24hUsd ? `$${formatCompactNumber(row.quoteVolume24hUsd)}` : '—'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Pair Strip + Candlestick Chart + Level-2 Depth & Recent Trades */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Chart + Controls */}
        <section className="xl:col-span-8 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={currentPairUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, currentPairUrl)}
                  className="text-base font-bold font-mono text-slate-900 dark:text-white hover:text-[#0052FF] dark:hover:text-[#38BDF8] inline-flex items-center gap-1.5"
                >
                  <span>{detailTicker?.displaySymbol || selectedSymbol}</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                </a>
                <span className="text-lg font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatSpotPrice(detailTicker?.lastPrice)}
                </span>
                {detailTicker?.change24hPct !== null && detailTicker?.change24hPct !== undefined && (
                  <span
                    className={`text-xs font-mono font-semibold tabular-nums ${
                      detailTicker.change24hPct >= 0
                        ? 'text-teal-600 dark:text-[#14B8A6]'
                        : 'text-rose-600 dark:text-[#EF4444]'
                    }`}
                  >
                    {formatPercent(detailTicker.change24hPct)}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                <span>H: {formatSpotPrice(detailTicker?.high24h)}</span>
                <span>L: {formatSpotPrice(detailTicker?.low24h)}</span>
                <span>
                  24h Vol:{' '}
                  {detailTicker?.quoteVolume24hUsd
                    ? `$${formatCompactNumber(detailTicker.quoteVolume24hUsd)}`
                    : '—'}
                </span>
                <span>
                  Spread:{' '}
                  {orderBook ? `${formatSpotPrice(orderBook.spread)} (${orderBook.spreadPct.toFixed(3)}%)` : '—'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                {VENUE_INTERVALS.map((iv) => (
                  <button
                    key={iv}
                    type="button"
                    onClick={() => setInterval(iv)}
                    className={`px-2 py-1 rounded text-xs font-mono font-medium transition-colors whitespace-nowrap ${
                      interval === iv
                        ? 'bg-[#0052FF] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {iv}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => setShowSma20((v) => !v)}
                  className={`px-2 py-1 rounded border font-mono ${
                    showSma20
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-300'
                      : 'border-slate-200 dark:border-[#1E293B] text-slate-500'
                  }`}
                >
                  SMA20
                </button>
                <button
                  type="button"
                  onClick={() => setShowEma12((v) => !v)}
                  className={`px-2 py-1 rounded border font-mono ${
                    showEma12
                      ? 'bg-sky-500/15 border-sky-500/40 text-sky-600 dark:text-sky-300'
                      : 'border-slate-200 dark:border-[#1E293B] text-slate-500'
                  }`}
                >
                  EMA12
                </button>
                <button
                  type="button"
                  onClick={() => setShowBollinger((v) => !v)}
                  className={`px-2 py-1 rounded border font-mono ${
                    showBollinger
                      ? 'bg-purple-500/15 border-purple-500/40 text-purple-600 dark:text-purple-300'
                      : 'border-slate-200 dark:border-[#1E293B] text-slate-500'
                  }`}
                >
                  BB
                </button>
              </div>
            </div>
          </div>

          <div className="p-3">
            <BinanceCandleChart
              symbol={`${meta.name} · ${detailTicker?.displaySymbol || selectedSymbol}`}
              interval={interval}
              candles={candles}
              indicators={indicators}
              showSma20={showSma20}
              showEma12={showEma12}
              showBollinger={showBollinger}
              isLoading={candlesLoading}
              error={candlesError}
              origin={candlesOrigin}
              lastUpdatedAt={candlesUpdatedAt}
              onRetry={() => void loadDetailRest()}
            />
          </div>
        </section>

        {/* Right: Synchronized Order Book & Recent Trades */}
        <section className="xl:col-span-4 space-y-4">
          <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <Layers className="w-3.5 h-3.5 text-[#0052FF]" />
                <span>Level-2 Order Book</span>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Mid {orderBook ? formatSpotPrice(orderBook.midPrice) : '—'}
              </span>
            </div>

            {orderBook && (
              <div className="px-3.5 py-2 border-b border-slate-100 dark:border-[#1E293B]">
                <div className="flex items-center justify-between text-xs font-mono mb-1">
                  <span className="text-teal-600 dark:text-[#14B8A6]">
                    Bids {depthTotals.bidRatio.toFixed(1)}%
                  </span>
                  <span className="text-rose-600 dark:text-[#EF4444]">
                    Asks {(100 - depthTotals.bidRatio).toFixed(1)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-rose-500/30 overflow-hidden">
                  <div
                    className="h-full bg-teal-500 rounded-full"
                    style={{ width: `${depthTotals.bidRatio}%` }}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-[#1E293B] text-xs font-mono tabular-nums">
              <div className="p-2.5 space-y-1">
                <div className="flex justify-between text-xs text-slate-400 pb-1">
                  <span>Bid Price</span>
                  <span>Qty</span>
                </div>
                {(orderBook?.bids || []).slice(0, 10).map((b, i) => (
                  <div key={`b-${i}`} className="flex justify-between">
                    <span className="text-teal-600 dark:text-[#14B8A6]">{formatRawNum(b.price)}</span>
                    <span className="text-slate-700 dark:text-slate-300">{formatRawNum(b.size)}</span>
                  </div>
                ))}
              </div>
              <div className="p-2.5 space-y-1">
                <div className="flex justify-between text-xs text-slate-400 pb-1">
                  <span>Ask Price</span>
                  <span>Qty</span>
                </div>
                {(orderBook?.asks || []).slice(0, 10).map((a, i) => (
                  <div key={`a-${i}`} className="flex justify-between">
                    <span className="text-rose-600 dark:text-[#EF4444]">{formatRawNum(a.price)}</span>
                    <span className="text-slate-700 dark:text-slate-300">{formatRawNum(a.size)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <Activity className="w-3.5 h-3.5 text-[#0052FF]" />
                <span>Recent Spot Trades</span>
              </div>
              <span className="text-xs font-mono text-slate-500">{recentTrades.length} prints</span>
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1E293B]/60 text-xs font-mono tabular-nums">
              {recentTrades.slice(0, 18).map((t) => (
                <div key={t.id} className="px-3.5 py-1.5 flex items-center justify-between">
                  <span
                    className={
                      t.isBuyerMaker
                        ? 'text-rose-600 dark:text-[#EF4444] font-semibold'
                        : 'text-teal-600 dark:text-[#14B8A6] font-semibold'
                    }
                  >
                    {formatSpotPrice(t.price)}
                  </span>
                  <span className="text-slate-700 dark:text-slate-300">{formatRawNum(t.qty)}</span>
                  <span className="text-slate-400">
                    {new Date(t.time).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              ))}
              {recentTrades.length === 0 && (
                <div className="p-4 text-center text-slate-400">Loading trades...</div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Full Pair Explorer Table */}
      <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              {meta.name} Live Spot Market Explorer ({filteredTickers.length} Ranked Pairs)
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any pair row to inspect its interactive OHLCV chart, order book &amp; trade tape, or open directly on {meta.name}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              {quoteOptions.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setQuoteFilter(q);
                    setPage(1);
                  }}
                  className={`px-2 py-1 rounded text-xs font-mono font-medium whitespace-nowrap ${
                    quoteFilter === q
                      ? 'bg-[#0052FF] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="relative w-48">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search BTC, SOL..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px] text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                <th className="py-2.5 px-4">Pair</th>
                <th className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setSortField('price');
                      setSortAsc((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                  >
                    <span>Last Price</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right">Bid / Ask</th>
                <th className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setSortField('chg');
                      setSortAsc((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                  >
                    <span>24h %</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setSortField('vol');
                      setSortAsc((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                  >
                    <span>24h Volume</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B]">
              {pagedTickers.map((t) => {
                const isUp = (t.change24hPct ?? 0) >= 0;
                const safeTrade = sanitizeExternalUrl(t.officialUrl);
                return (
                  <tr
                    key={t.symbol}
                    onClick={() => setSelectedSymbol(t.symbol)}
                    className={`cursor-pointer transition-colors h-11 ${
                      t.symbol === selectedSymbol
                        ? 'bg-[#0052FF]/5 dark:bg-[#0052FF]/15'
                        : 'hover:bg-slate-50 dark:hover:bg-[#1E293B]/40'
                    }`}
                  >
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white">
                      {t.displaySymbol}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                      {formatSpotPrice(t.lastPrice)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {t.bidPrice && t.askPrice
                        ? `${formatSpotPrice(t.bidPrice)} / ${formatSpotPrice(t.askPrice)}`
                        : '—'}
                    </td>
                    <td
                      className={`py-2 px-4 text-right font-mono tabular-nums font-semibold ${
                        t.change24hPct === null
                          ? 'text-slate-400'
                          : isUp
                          ? 'text-teal-600 dark:text-[#14B8A6]'
                          : 'text-rose-600 dark:text-[#EF4444]'
                      }`}
                    >
                      {t.change24hPct !== null ? formatPercent(t.change24hPct) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {t.quoteVolume24hUsd ? `$${formatCompactNumber(t.quoteVolume24hUsd)}` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <a
                        href={safeTrade}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, safeTrade)}
                        className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium whitespace-nowrap"
                      >
                        <span>Official</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <PaginationBar
          currentPage={page}
          totalItems={filteredTickers.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          itemLabel="pairs"
        />
      </section>
    </div>
  );
};
