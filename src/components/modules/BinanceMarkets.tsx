import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpDown,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Info,
  Layers,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import {
  BINANCE_DEFAULT_OVERVIEW_SYMBOLS,
  BinanceApiError,
  fetchBinanceAggTrades,
  fetchBinanceBookTicker,
  fetchBinanceExchangeInfo,
  fetchBinanceKlines,
  fetchBinancePriceLookup,
  fetchBinanceRecentTrades,
  fetchBinanceRollingTicker,
  fetchBinanceSingleTicker24hr,
  fetchBinanceTicker24hr,
  getBinanceRateLimitState,
  subscribeBinanceRateLimit,
} from '../../services/binance';
import {
  BinanceCombinedStreamClient,
  type DepthDiffEvent,
  OrderBookSyncEngine,
} from '../../services/binanceWs';
import {
  BINANCE_INTERVALS,
  type BinanceBookTicker,
  type BinanceCandle,
  type BinanceConnectionStatus,
  type BinanceDataOrigin,
  type BinanceExchangeMetadata,
  type BinanceInterval,
  type BinanceOrderBookDepthLimit,
  type BinanceOrderBookState,
  type BinancePriceLookup,
  type BinanceRateLimitState,
  type BinanceRollingTicker,
  type BinanceRollingWindow,
  type BinanceTicker24hr,
  type BinanceTradeItem,
} from '../../types/binance';
import {
  BINANCE_INDICATOR_SPECS,
  calculateBinanceIndicators,
} from '../../utils/binanceIndicators';
import { formatCompactNumber, formatPercent } from '../../utils/format';
import { PaginationBar } from '../PaginationBar';
import { BinanceCandleChart } from './BinanceCandleChart';

const EXPLORER_PAGE_SIZE = 25;
const MAX_RECENT_TRADES = 45;
const DEPTH_LIMIT_OPTIONS: BinanceOrderBookDepthLimit[] = [5, 10, 20, 50, 100, 500, 1000];
const ROLLING_WINDOWS: BinanceRollingWindow[] = ['1h', '4h', '1d', '7d'];

function formatSpotPrice(val: number): string {
  if (!Number.isFinite(val) || val === 0) return '—';
  if (val >= 1000) return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (val >= 1) return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  if (val >= 0.01) return `$${val.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 6 })}`;
  return `$${val.toLocaleString('en-US', { minimumFractionDigits: 6, maximumFractionDigits: 8 })}`;
}

function formatRawDecimal(val: number, maxDecimals = 6): string {
  if (!Number.isFinite(val)) return '—';
  if (val >= 1000) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (val >= 1) return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return val.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: maxDecimals });
}

function formatTimestampShort(ts: number | null | undefined): string {
  if (!ts || !Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

type ExplorerSortField = 'quoteVolume' | 'priceChangePercent' | 'lastPrice' | 'count';

export interface BinanceMarketsProps {
  initialSymbol?: string;
  embedded?: boolean;
}

export const BinanceMarkets: React.FC<BinanceMarketsProps> = ({
  initialSymbol,
  embedded = false,
}) => {
  // Exchange & Overview state
  const [exchangeMeta, setExchangeMeta] = useState<BinanceExchangeMetadata | null>(null);
  const [overviewMap, setOverviewMap] = useState<Record<string, BinanceTicker24hr>>({});
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewWsStatus, setOverviewWsStatus] =
    useState<BinanceConnectionStatus>('connecting');
  const [overviewWsDetail, setOverviewWsDetail] = useState<string | undefined>();

  // Explorer state
  const [allTickers, setAllTickers] = useState<BinanceTicker24hr[]>([]);
  const [explorerLoading, setExplorerLoading] = useState(false);
  const [explorerError, setExplorerError] = useState<string | null>(null);
  const [explorerSearch, setExplorerSearch] = useState('');
  const [quoteFilter, setQuoteFilter] = useState<string>('USDT');
  const [activeOnlyFilter, setActiveOnlyFilter] = useState(true);
  const [explorerSort, setExplorerSort] = useState<ExplorerSortField>('quoteVolume');
  const [explorerSortAsc, setExplorerSortAsc] = useState(false);
  const [explorerPage, setExplorerPage] = useState(1);

  // Quick Pair Lookup (/api/v3/ticker/price)
  const [lookupInput, setLookupInput] = useState('');
  const [lookupResult, setLookupResult] = useState<BinancePriceLookup | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);

  // Market Detail selection & live telemetry
  const [selectedSymbol, setSelectedSymbol] = useState<string>(
    () => (initialSymbol ? initialSymbol.toUpperCase() : 'BTCUSDT')
  );
  const [interval, setInterval] = useState<BinanceInterval>('15m');
  const [candleLimit, setCandleLimit] = useState<number>(250);
  const [historicalEndTime, setHistoricalEndTime] = useState<number | null>(null);

  const [detailTicker24hr, setDetailTicker24hr] = useState<BinanceTicker24hr | null>(null);
  const [rollingWindow, setRollingWindow] = useState<BinanceRollingWindow>('4h');
  const [rollingTicker, setRollingTicker] = useState<BinanceRollingTicker | null>(null);
  const [bookTicker, setBookTicker] = useState<BinanceBookTicker | null>(null);
  const [detailWsStatus, setDetailWsStatus] =
    useState<BinanceConnectionStatus>('connecting');
  const [detailWsDetail, setDetailWsDetail] = useState<string | undefined>();
  const [detailError, setDetailError] = useState<string | null>(null);

  // Chart candles
  const [candles, setCandles] = useState<BinanceCandle[]>([]);
  const [candlesLoading, setCandlesLoading] = useState(true);
  const [candlesError, setCandlesError] = useState<string | null>(null);
  const [candlesOrigin, setCandlesOrigin] = useState<BinanceDataOrigin>('REST snapshot');
  const [candlesUpdatedAt, setCandlesUpdatedAt] = useState<number | null>(null);
  const [showSma20, setShowSma20] = useState(true);
  const [showEma12, setShowEma12] = useState(true);
  const [showBollinger, setShowBollinger] = useState(false);

  // Synchronized Order Book + Trades
  const [depthLimit, setDepthLimit] = useState<BinanceOrderBookDepthLimit>(20);
  const [orderBook, setOrderBook] = useState<BinanceOrderBookState | null>(null);
  const [tradeFeedMode, setTradeFeedMode] = useState<'agg' | 'raw'>('agg');
  const [trades, setTrades] = useState<BinanceTradeItem[]>([]);
  const [tradesLoading, setTradesLoading] = useState(true);
  const [tradesError, setTradesError] = useState<string | null>(null);
  const [tradesOrigin, setTradesOrigin] = useState<BinanceDataOrigin>('REST snapshot');

  // Formula docs disclosure & Rate limit status
  const [showFormulas, setShowFormulas] = useState(false);
  const [rateLimit, setRateLimit] = useState<BinanceRateLimitState>(() =>
    getBinanceRateLimitState()
  );

  // Refs for clean unmount & WS/REST coordination
  const overviewWsRef = useRef<BinanceCombinedStreamClient | null>(null);
  const detailWsRef = useRef<BinanceCombinedStreamClient | null>(null);
  const bookSyncRef = useRef<OrderBookSyncEngine | null>(null);
  const seenTradeIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    return subscribeBinanceRateLimit(setRateLimit);
  }, []);

  useEffect(() => {
    if (initialSymbol) {
      setSelectedSymbol(initialSymbol.toUpperCase());
      setHistoricalEndTime(null);
    }
  }, [initialSymbol]);

  // 1. Load exchangeInfo + Overview 24hr tickers + Explorer universe
  const loadMarketsUniverse = useCallback(async (forceRefresh = false, signal?: AbortSignal) => {
    setOverviewLoading(true);
    setExplorerLoading(true);
    setOverviewError(null);
    setExplorerError(null);

    try {
      const [metaRes, overviewRes] = await Promise.all([
        fetchBinanceExchangeInfo(forceRefresh, signal),
        fetchBinanceTicker24hr([...BINANCE_DEFAULT_OVERVIEW_SYMBOLS], forceRefresh, signal),
      ]);
      if (signal?.aborted) return;

      setExchangeMeta(metaRes);
      const nextMap: Record<string, BinanceTicker24hr> = {};
      for (const row of overviewRes) {
        nextMap[row.symbol] = row;
      }
      setOverviewMap(nextMap);
      setOverviewLoading(false);

      // Load full Spot 24hr ticker feed for Explorer (cached 12s, weight 80)
      try {
        const fullTickers = await fetchBinanceTicker24hr(undefined, forceRefresh, signal);
        if (!signal?.aborted) {
          setAllTickers(fullTickers);
        }
      } catch (expErr) {
        if (!signal?.aborted) {
          setExplorerError(
            expErr instanceof Error ? expErr.message : 'Failed to load full market explorer'
          );
          setAllTickers(overviewRes);
        }
      } finally {
        if (!signal?.aborted) setExplorerLoading(false);
      }
    } catch (err) {
      if (signal?.aborted) return;
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'Binance market feed unavailable';
      setOverviewError(msg);
      setExplorerError(msg);
      setOverviewLoading(false);
      setExplorerLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadMarketsUniverse(false, controller.signal);
    return () => controller.abort();
  }, [loadMarketsUniverse]);

  // 2. Overview Combined WebSocket (BTC, ETH, BNB, SOL, XRP + spotlight pairs)
  useEffect(() => {
    const streams = BINANCE_DEFAULT_OVERVIEW_SYMBOLS.map(
      (sym) => `${sym.toLowerCase()}@ticker`
    );

    const client = new BinanceCombinedStreamClient(streams, {
      onStatusChange: (status, detail) => {
        setOverviewWsStatus(status);
        setOverviewWsDetail(detail);
      },
      onMessage: (_streamName, raw) => {
        const p = raw as Record<string, unknown>;
        const symbol = String(p.s || '').toUpperCase();
        if (!symbol) return;
        const now = Date.now();
        setOverviewMap((prev) => ({
          ...prev,
          [symbol]: {
            symbol,
            lastPrice: Number(p.c) || prev[symbol]?.lastPrice || 0,
            priceChange: Number(p.p) || 0,
            priceChangePercent: Number(p.P) || 0,
            weightedAvgPrice: Number(p.w) || 0,
            prevClosePrice: Number(p.x) || 0,
            openPrice: Number(p.o) || 0,
            highPrice: Number(p.h) || 0,
            lowPrice: Number(p.l) || 0,
            volume: Number(p.v) || 0,
            quoteVolume: Number(p.q) || 0,
            openTime: Number(p.O) || 0,
            closeTime: Number(p.C) || now,
            count: Number(p.n) || 0,
            eventTime: Number(p.E) || now,
            fetchedAt: now,
            origin: 'Live',
          },
        }));
      },
    });

    overviewWsRef.current = client;
    client.connect();

    return () => {
      client.destroy();
      overviewWsRef.current = null;
    };
  }, []);

  // REST Fallback polling for Overview only when WS is NOT live
  useEffect(() => {
    if (overviewWsStatus === 'live') return;
    const timer = window.setInterval(() => {
      if (rateLimit.cooldownUntilMs && Date.now() < rateLimit.cooldownUntilMs) return;
      void fetchBinanceTicker24hr([...BINANCE_DEFAULT_OVERVIEW_SYMBOLS])
        .then((rows) => {
          setOverviewMap((prev) => {
            const next = { ...prev };
            for (const row of rows) next[row.symbol] = row;
            return next;
          });
        })
        .catch(() => {
          // Keep current state; error shown via overviewError or WS badge
        });
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [overviewWsStatus, rateLimit.cooldownUntilMs]);

  // 3. Load Market Detail REST baseline (24hr, rolling ticker, bookTicker, trades)
  const loadDetailSnapshots = useCallback(
    async (sym: string, win: BinanceRollingWindow, mode: 'agg' | 'raw', signal?: AbortSignal) => {
      setDetailError(null);
      setTradesLoading(true);
      setTradesError(null);
      seenTradeIdsRef.current.clear();

      const [t24Res, rollRes, bookRes, tradesRes] = await Promise.allSettled([
        fetchBinanceSingleTicker24hr(sym, signal),
        fetchBinanceRollingTicker(sym, win, signal),
        fetchBinanceBookTicker(sym, signal),
        mode === 'agg'
          ? fetchBinanceAggTrades(sym, MAX_RECENT_TRADES, { signal })
          : fetchBinanceRecentTrades(sym, MAX_RECENT_TRADES, signal),
      ]);

      if (signal?.aborted) return;

      if (t24Res.status === 'fulfilled') {
        setDetailTicker24hr(t24Res.value);
      } else if (!(t24Res.reason instanceof Error && t24Res.reason.name === 'AbortError')) {
        setDetailError(
          t24Res.reason instanceof Error ? t24Res.reason.message : 'Ticker snapshot unavailable'
        );
      }

      if (rollRes.status === 'fulfilled') {
        setRollingTicker(rollRes.value);
      } else {
        setRollingTicker(null);
      }

      if (bookRes.status === 'fulfilled') {
        setBookTicker(bookRes.value);
      }

      if (tradesRes.status === 'fulfilled') {
        tradesRes.value.trades.forEach((t) => seenTradeIdsRef.current.add(t.id));
        setTrades(tradesRes.value.trades);
        setTradesOrigin(tradesRes.value.origin);
      } else if (!(tradesRes.reason instanceof Error && tradesRes.reason.name === 'AbortError')) {
        setTradesError(
          tradesRes.reason instanceof Error ? tradesRes.reason.message : 'Trades feed unavailable'
        );
        setTrades([]);
      }
      setTradesLoading(false);
    },
    []
  );

  // Load rolling ticker independently when user switches rollingWindow
  useEffect(() => {
    const controller = new AbortController();
    void fetchBinanceRollingTicker(selectedSymbol, rollingWindow, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setRollingTicker(res);
      })
      .catch(() => {
        if (!controller.signal.aborted) setRollingTicker(null);
      });
    return () => controller.abort();
  }, [selectedSymbol, rollingWindow]);

  // Reload Market Detail snapshots when symbol or trade mode changes
  useEffect(() => {
    const controller = new AbortController();
    void loadDetailSnapshots(selectedSymbol, rollingWindow, tradeFeedMode, controller.signal);
    return () => controller.abort();
  }, [selectedSymbol, tradeFeedMode, loadDetailSnapshots]);

  // 4. Load Klines (Candlesticks + Volume + Historical paging)
  const loadKlines = useCallback(
    async (
      sym: string,
      tf: BinanceInterval,
      limit: number,
      endTimeMs: number | null,
      forceRefresh = false,
      signal?: AbortSignal
    ) => {
      setCandlesLoading(true);
      setCandlesError(null);
      try {
        const res = await fetchBinanceKlines(sym, tf, limit, {
          endTime: endTimeMs ?? undefined,
          forceRefresh,
          signal,
        });
        if (signal?.aborted) return;
        setCandles(res.candles);
        setCandlesOrigin(res.origin);
        setCandlesUpdatedAt(res.fetchedAt);
      } catch (err) {
        if (signal?.aborted) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        setCandlesError(
          err instanceof Error ? err.message : 'Failed to fetch Binance candlestick history'
        );
        setCandles([]);
      } finally {
        if (!signal?.aborted) setCandlesLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadKlines(selectedSymbol, interval, candleLimit, historicalEndTime, false, controller.signal);
    return () => controller.abort();
  }, [selectedSymbol, interval, candleLimit, historicalEndTime, loadKlines]);

  // 5. Detail WebSocket + Official Local Order Book Sync Engine
  useEffect(() => {
    const lower = selectedSymbol.toLowerCase();
    const tradeStream = tradeFeedMode === 'agg' ? `${lower}@aggTrade` : `${lower}@trade`;
    const streams = [
      `${lower}@ticker`,
      `${lower}@bookTicker`,
      `${lower}@kline_${interval}`,
      `${lower}@depth@100ms`,
      tradeStream,
    ];

    const syncEngine = new OrderBookSyncEngine(selectedSymbol, depthLimit, (book) => {
      setOrderBook(book);
    });
    bookSyncRef.current = syncEngine;

    const wsClient = new BinanceCombinedStreamClient(streams, {
      onStatusChange: (status, detail) => {
        setDetailWsStatus(status);
        setDetailWsDetail(detail);
      },
      onMessage: (streamName, raw) => {
        const p = raw as Record<string, unknown>;
        const now = Date.now();

        if (streamName.endsWith('@ticker')) {
          setDetailTicker24hr((prev) => ({
            symbol: selectedSymbol,
            lastPrice: Number(p.c) || prev?.lastPrice || 0,
            priceChange: Number(p.p) || 0,
            priceChangePercent: Number(p.P) || 0,
            weightedAvgPrice: Number(p.w) || 0,
            prevClosePrice: Number(p.x) || 0,
            openPrice: Number(p.o) || 0,
            highPrice: Number(p.h) || 0,
            lowPrice: Number(p.l) || 0,
            volume: Number(p.v) || 0,
            quoteVolume: Number(p.q) || 0,
            openTime: Number(p.O) || 0,
            closeTime: Number(p.C) || now,
            count: Number(p.n) || 0,
            eventTime: Number(p.E) || now,
            fetchedAt: now,
            origin: 'Live',
          }));
        } else if (streamName.endsWith('@bookticker')) {
          const bidPrice = Number(p.b) || 0;
          const askPrice = Number(p.a) || 0;
          const midPrice = bidPrice > 0 && askPrice > 0 ? (bidPrice + askPrice) / 2 : 0;
          const spread = bidPrice > 0 && askPrice > 0 ? Math.max(0, askPrice - bidPrice) : 0;
          const spreadBps = midPrice > 0 ? (spread / midPrice) * 10_000 : 0;
          setBookTicker({
            symbol: selectedSymbol,
            bidPrice,
            bidQty: Number(p.B) || 0,
            askPrice,
            askQty: Number(p.A) || 0,
            spread,
            spreadBps,
            midPrice,
            updatedAt: now,
            origin: 'Live',
          });
        } else if (streamName.includes('@kline_')) {
          // Only stream live kline updates when viewing live window (not historical backfill)
          if (historicalEndTime !== null) return;
          const k = p.k as Record<string, unknown> | undefined;
          if (!k) return;
          const openMs = Number(k.t);
          const timeSec = Math.floor(openMs / 1000);
          const nextBar: BinanceCandle = {
            time: timeSec,
            openTimeMs: openMs,
            closeTimeMs: Number(k.T),
            open: Number(k.o) || 0,
            high: Number(k.h) || 0,
            low: Number(k.l) || 0,
            close: Number(k.c) || 0,
            volume: Number(k.v) || 0,
            quoteVolume: Number(k.q) || 0,
            trades: Number(k.n) || 0,
            isClosed: Boolean(k.x),
            origin: 'Live',
          };
          setCandlesOrigin('Live');
          setCandlesUpdatedAt(now);
          setCandles((prev) => {
            if (prev.length === 0) return prev;
            const lastIdx = prev.length - 1;
            if (prev[lastIdx].time === nextBar.time) {
              const updated = [...prev];
              updated[lastIdx] = nextBar;
              return updated;
            }
            if (nextBar.time > prev[lastIdx].time) {
              const appended = [...prev, nextBar];
              return appended.length > candleLimit ? appended.slice(-candleLimit) : appended;
            }
            return prev;
          });
        } else if (streamName.includes('@depth')) {
          syncEngine.pushDiffEvent({
            U: Number(p.U),
            u: Number(p.u),
            b: (p.b as Array<[string, string]>) || [],
            a: (p.a as Array<[string, string]>) || [],
          } satisfies DepthDiffEvent);
        } else if (streamName.endsWith('@aggtrade') || streamName.endsWith('@trade')) {
          const tradeId = Number(streamName.endsWith('@aggtrade') ? p.a : p.t);
          if (!Number.isFinite(tradeId) || seenTradeIdsRef.current.has(tradeId)) {
            return;
          }
          seenTradeIdsRef.current.add(tradeId);
          if (seenTradeIdsRef.current.size > 400) {
            // Keep bounded set
            const trimmed = Array.from(seenTradeIdsRef.current).slice(-200);
            seenTradeIdsRef.current = new Set(trimmed);
          }
          const price = Number(p.p) || 0;
          const qty = Number(p.q) || 0;
          const item: BinanceTradeItem = {
            id: tradeId,
            price,
            qty,
            quoteQty: price * qty,
            time: Number(p.T) || Number(p.E) || now,
            isBuyerMaker: Boolean(p.m),
            tradeType: streamName.endsWith('@aggtrade') ? 'agg' : 'raw',
            origin: 'Live',
          };
          setTradesOrigin('Live');
          setTrades((prev) => [item, ...prev].slice(0, MAX_RECENT_TRADES));
        }
      },
    });

    detailWsRef.current = wsClient;
    wsClient.connect();
    void syncEngine.syncFromSnapshot();

    return () => {
      wsClient.destroy();
      syncEngine.destroy();
      detailWsRef.current = null;
      bookSyncRef.current = null;
    };
  }, [selectedSymbol, interval, tradeFeedMode, candleLimit, historicalEndTime]);

  // Update depth limit on existing OrderBookSyncEngine cleanly
  const handleChangeDepthLimit = (nextLimit: BinanceOrderBookDepthLimit) => {
    setDepthLimit(nextLimit);
    bookSyncRef.current?.setDepthLimit(nextLimit);
  };

  // REST Fallback polling for Detail view when WS is in fallback/reconnecting
  useEffect(() => {
    if (detailWsStatus === 'live') return;
    const timer = window.setInterval(() => {
      if (rateLimit.cooldownUntilMs && Date.now() < rateLimit.cooldownUntilMs) return;
      void fetchBinanceSingleTicker24hr(selectedSymbol).then(setDetailTicker24hr).catch(() => {});
      void fetchBinanceBookTicker(selectedSymbol).then(setBookTicker).catch(() => {});
      if (historicalEndTime === null) {
        void loadKlines(selectedSymbol, interval, candleLimit, null, true);
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [
    detailWsStatus,
    selectedSymbol,
    interval,
    candleLimit,
    historicalEndTime,
    loadKlines,
    rateLimit.cooldownUntilMs,
  ]);

  // Indicators derived strictly from real OHLCV & order book
  const indicators = useMemo(
    () =>
      calculateBinanceIndicators({
        symbol: selectedSymbol,
        interval,
        candles,
        bookTicker,
        orderBook,
      }),
    [selectedSymbol, interval, candles, bookTicker, orderBook]
  );

  // Symbol metadata lookup from exchangeInfo
  const selectedSymbolMeta = exchangeMeta?.symbolMap[selectedSymbol] ?? null;

  // Quick Price Lookup handler (/api/v3/ticker/price)
  const handleQuickLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleaned) return;
    setLookupBusy(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const res = await fetchBinancePriceLookup(cleaned);
      setLookupResult(res);
      setSelectedSymbol(res.symbol);
      setHistoricalEndTime(null);
    } catch (err) {
      setLookupError(
        err instanceof BinanceApiError
          ? err.message
          : `Pair "${cleaned}" not found or unavailable on Binance Spot`
      );
    } finally {
      setLookupBusy(false);
    }
  };

  // Explorer filtering, sorting, and pagination
  useEffect(() => {
    setExplorerPage(1);
  }, [explorerSearch, quoteFilter, activeOnlyFilter, explorerSort, explorerSortAsc]);

  const explorerRows = useMemo(() => {
    const q = explorerSearch.trim().toUpperCase();
    const metaMap = exchangeMeta?.symbolMap || {};

    const filtered = allTickers.filter((t) => {
      const meta = metaMap[t.symbol];
      if (activeOnlyFilter) {
        if (meta && (meta.status !== 'TRADING' || !meta.isSpotTradingAllowed)) {
          return false;
        }
        // If exchangeInfo hasn't loaded yet, exclude zero-volume dead pairs in active filter
        if (!meta && t.quoteVolume <= 0 && t.count === 0) return false;
      }
      if (quoteFilter !== 'ALL') {
        if (meta) {
          if (meta.quoteAsset !== quoteFilter) return false;
        } else if (!t.symbol.endsWith(quoteFilter)) {
          return false;
        }
      }
      if (q) {
        const pairStr = meta ? meta.pairLabel : t.symbol;
        if (!t.symbol.includes(q) && !pairStr.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const diff = (a[explorerSort] || 0) - (b[explorerSort] || 0);
      return explorerSortAsc ? diff : -diff;
    });
  }, [
    allTickers,
    exchangeMeta,
    activeOnlyFilter,
    quoteFilter,
    explorerSearch,
    explorerSort,
    explorerSortAsc,
  ]);

  const pagedExplorer = useMemo(() => {
    const start = (explorerPage - 1) * EXPLORER_PAGE_SIZE;
    return explorerRows.slice(start, start + EXPLORER_PAGE_SIZE);
  }, [explorerRows, explorerPage]);

  const handleSortExplorer = (field: ExplorerSortField) => {
    if (explorerSort === field) {
      setExplorerSortAsc((v) => !v);
    } else {
      setExplorerSort(field);
      setExplorerSortAsc(false);
    }
  };

  const handleSelectMarket = (sym: string) => {
    setSelectedSymbol(sym.toUpperCase());
    setHistoricalEndTime(null);
    const detailEl = document.getElementById('binance-market-detail');
    if (detailEl) {
      detailEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleLoadEarlierWindow = () => {
    if (candles.length === 0) return;
    const oldestOpenMs = candles[0].openTimeMs;
    if (oldestOpenMs > 0) {
      setHistoricalEndTime(oldestOpenMs - 1);
    }
  };

  const quoteOptions = useMemo(() => {
    if (exchangeMeta?.quoteAssets?.length) {
      return ['ALL', ...exchangeMeta.quoteAssets.slice(0, 10)];
    }
    return ['ALL', 'USDT', 'USDC', 'FDUSD', 'BTC', 'ETH', 'BNB'];
  }, [exchangeMeta]);

  const wsBadgeMeta: Record<
    BinanceConnectionStatus,
    { label: string; tone: string }
  > = {
    live: {
      label: 'WebSocket Live',
      tone: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6] dark:border-[#14B8A6]/30',
    },
    connecting: {
      label: 'Connecting Stream',
      tone: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] dark:border-[#38BDF8]/30',
    },
    reconnecting: {
      label: 'Reconnecting WS',
      tone: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-[#F59E0B]/15 dark:text-[#F59E0B] dark:border-[#F59E0B]/30',
    },
    fallback: {
      label: 'REST Fallback',
      tone: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-[#F59E0B]/15 dark:text-[#F59E0B] dark:border-[#F59E0B]/30',
    },
    error: {
      label: 'Stream Error',
      tone: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-[#EF4444]/15 dark:text-[#EF4444] dark:border-[#EF4444]/30',
    },
    closed: {
      label: 'Stream Closed',
      tone: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-[#1E293B] dark:text-slate-300 dark:border-slate-700',
    },
  };

  const detailWsBadge = wsBadgeMeta[detailWsStatus];

  return (
    <div className="space-y-6">
      {/* Top Transparency & Stream Telemetry Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            {embedded ? (
              <h3 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">
                Binance Live Spot Terminal
              </h3>
            ) : (
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Binance Markets Intelligence
              </h2>
            )}
            <span className="text-xs font-medium text-[#8B5CF6]">
              Read-Only Public Spot Data
            </span>
            <span
              title={detailWsDetail || 'Binance Spot WebSocket Status'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap ${detailWsBadge.tone}`}
            >
              {detailWsStatus === 'live' ? (
                <Radio className="w-3 h-3 shrink-0" />
              ) : (
                <WifiOff className="w-3 h-3 shrink-0" />
              )}
              <span>{detailWsBadge.label}</span>
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-1">
            Provider: <strong className="text-slate-900 dark:text-slate-200">Binance</strong>{' '}
            (<span className="font-mono">data-api.binance.vision</span> &amp;{' '}
            <span className="font-mono">stream.binance.com:9443</span>) · Weight/1m:{' '}
            <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
              {rateLimit.usedWeight1m !== null
                ? `${rateLimit.usedWeight1m} (server)`
                : `~${rateLimit.estimatedWeight1m} (est)`}{' '}
              / {rateLimit.limit1m}
            </span>
            {detailTicker24hr?.fetchedAt && (
              <>
                {' '}
                · Updated{' '}
                <span className="font-mono tabular-nums">
                  {formatTimestampShort(detailTicker24hr.fetchedAt)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <form onSubmit={handleQuickLookup} className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="Lookup pair (e.g. BTCUSDT)"
                aria-label="Lookup Binance Spot Pair"
                className="pl-8 pr-3 py-2 w-48 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs font-mono uppercase text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF] min-h-[38px]"
              />
            </div>
            <button
              type="submit"
              disabled={lookupBusy}
              className="px-3.5 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors min-h-[38px] whitespace-nowrap disabled:opacity-60"
            >
              {lookupBusy ? 'Checking...' : 'Lookup'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              overviewWsRef.current?.reconnectNow();
              detailWsRef.current?.reconnectNow();
              void loadMarketsUniverse(true);
              void loadDetailSnapshots(selectedSymbol, rollingWindow, tradeFeedMode);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[38px] whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${overviewLoading ? 'animate-spin' : ''}`} />
            <span>Sync Feeds</span>
          </button>
        </div>
      </div>

      {/* Rate-Limit / HTTP 429 / HTTP 418 / Lookup Notices */}
      {rateLimit.status !== 'normal' && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-[#F59E0B]/10 border border-amber-200 dark:border-[#F59E0B]/30 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>
            <strong>Binance Rate-Limit Protection Active:</strong> {rateLimit.lastError}. Automated REST backoff prevents hitting IP ban thresholds.
          </span>
        </div>
      )}

      {lookupError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-[#EF4444]/10 border border-rose-200 dark:border-[#EF4444]/30 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{lookupError}</span>
          <button
            type="button"
            onClick={() => setLookupError(null)}
            className="font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {lookupResult && (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0F1623] border border-[#0052FF]/35 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono font-semibold text-slate-900 dark:text-white">
              {lookupResult.symbol}
            </span>
            <span className="font-mono font-bold text-[#0052FF] dark:text-[#38BDF8] tabular-nums">
              {formatRawDecimal(lookupResult.price, 8)}
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              · Provider: Binance · {lookupResult.origin} · {formatTimestampShort(lookupResult.fetchedAt)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLookupResult(null)}
            className="text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            Close
          </button>
        </div>
      )}

      {/* Quick Spot Pair Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0 mr-1">
          Quick Pairs:
        </span>
        {(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'AVAXUSDT', 'LINKUSDT'] as const).map((sym) => {
          const ticker = overviewMap[sym] || allTickers.find((row) => row.symbol === sym);
          const isSelected = selectedSymbol === sym;
          const pct = ticker?.priceChangePercent ?? null;
          const base = sym.replace(/USDT$/, '');
          return (
            <button
              key={sym}
              type="button"
              onClick={() => handleSelectMarket(sym)}
              className={`shrink-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono tabular-nums transition-colors whitespace-nowrap ${
                isSelected
                  ? 'bg-[#0052FF]/10 dark:bg-[#38BDF8]/15 border-[#0052FF] dark:border-[#38BDF8] text-[#0052FF] dark:text-[#38BDF8] font-semibold'
                  : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-[#0052FF]/60'
              }`}
            >
              <span className="font-semibold text-slate-900 dark:text-white">{base}</span>
              {ticker && (
                <span className="text-slate-500 dark:text-slate-400">
                  {formatSpotPrice(ticker.lastPrice)}
                </span>
              )}
              {pct !== null && (
                <span
                  className={
                    pct >= 0
                      ? 'text-teal-600 dark:text-[#14B8A6]'
                      : 'text-rose-600 dark:text-[#EF4444]'
                  }
                >
                  {formatPercent(pct)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 1. OVERVIEW SPOTLIGHT MARKETS (BTC/ETH/BNB/SOL/XRP + Supported Pairs) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Core Spot Markets Overview ({BINANCE_DEFAULT_OVERVIEW_SYMBOLS.length} Tracked Pairs)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Combined stream ({overviewWsBadgeText(overviewWsStatus, overviewWsDetail)}) · Click any market card to load chart, order book &amp; indicators
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            GET /api/v3/ticker/24hr + WS @ticker
          </span>
        </div>

        {overviewError && Object.keys(overviewMap).length === 0 ? (
          <div className="p-6 rounded-xl bg-white dark:bg-[#0F1623] border border-rose-200 dark:border-[#EF4444]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Binance Overview Data Unavailable</div>
                <p className="mt-0.5 opacity-90">{overviewError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadMarketsUniverse(true)}
              className="px-4 py-2 rounded-lg bg-[#0052FF] text-xs font-semibold text-white whitespace-nowrap shrink-0"
            >
              Retry Connection
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {BINANCE_DEFAULT_OVERVIEW_SYMBOLS.map((sym) => {
              const t = overviewMap[sym];
              const isSelected = selectedSymbol === sym;
              const pct = t?.priceChangePercent ?? 0;
              const isUp = pct >= 0;
              const pairLabel = sym.replace(/USDT$/, '/USDT');

              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => handleSelectMarket(sym)}
                  className={`p-4 rounded-xl text-left border transition-colors ${
                    isSelected
                      ? 'bg-white dark:bg-[#0F1623] border-[#0052FF] ring-1 ring-[#0052FF]/30'
                      : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF]/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">
                      {pairLabel}
                    </span>
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums inline-flex items-center gap-0.5 ${
                        t
                          ? isUp
                            ? 'text-teal-600 dark:text-[#14B8A6]'
                            : 'text-rose-600 dark:text-[#EF4444]'
                          : 'text-slate-400'
                      }`}
                    >
                      {t ? (
                        <>
                          {isUp ? (
                            <TrendingUp className="w-3 h-3" />
                          ) : (
                            <TrendingDown className="w-3 h-3" />
                          )}
                          {formatPercent(pct)}
                        </>
                      ) : (
                        '—'
                      )}
                    </span>
                  </div>

                  <div className="mt-2 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {t ? formatSpotPrice(t.lastPrice) : 'Loading...'}
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <div>H {t ? formatRawDecimal(t.highPrice, 4) : '—'}</div>
                    <div className="text-right">L {t ? formatRawDecimal(t.lowPrice, 4) : '—'}</div>
                    <div>Vol {t ? `$${formatCompactNumber(t.quoteVolume)}` : '—'}</div>
                    <div className="text-right">
                      {t ? `${formatCompactNumber(t.count)} tx` : '—'}
                    </div>
                  </div>

                  <div className="mt-2 pt-2 border-t border-slate-100 dark:border-[#1E293B] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span
                      className={
                        t?.origin === 'Live'
                          ? 'text-teal-600 dark:text-[#14B8A6] font-semibold'
                          : ''
                      }
                    >
                      {t ? `${t.origin}` : 'Pending'}
                    </span>
                    <span className="font-mono tabular-nums">
                      {t ? formatTimestampShort(t.fetchedAt) : '—'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. MARKET DETAIL WORKBENCH */}
      <section
        id="binance-market-detail"
        className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none"
      >
        {/* Market Header & Metadata */}
        <div className="p-5 border-b border-slate-200 dark:border-[#1E293B] space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {selectedSymbolMeta ? selectedSymbolMeta.pairLabel : selectedSymbol}
                </h3>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {selectedSymbol} · Binance Spot
                </span>
                {selectedSymbolMeta && (
                  <span
                    className={`text-xs font-semibold ${
                      selectedSymbolMeta.status === 'TRADING' &&
                      selectedSymbolMeta.isSpotTradingAllowed
                        ? 'text-teal-600 dark:text-[#14B8A6]'
                        : 'text-amber-600 dark:text-[#F59E0B]'
                    }`}
                  >
                    · Status: {selectedSymbolMeta.status}
                    {!selectedSymbolMeta.isSpotTradingAllowed ? ' (Spot Restricted)' : ''}
                  </span>
                )}
              </div>

              {selectedSymbolMeta && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                  <span>Permissions: {selectedSymbolMeta.permissions.slice(0, 4).join(', ') || 'SPOT'}</span>
                  {selectedSymbolMeta.filters.tickSize && (
                    <span>Tick: {selectedSymbolMeta.filters.tickSize}</span>
                  )}
                  {selectedSymbolMeta.filters.stepSize && (
                    <span>Step: {selectedSymbolMeta.filters.stepSize}</span>
                  )}
                  {selectedSymbolMeta.filters.minNotional && (
                    <span>Min Notional: {selectedSymbolMeta.filters.minNotional}</span>
                  )}
                </div>
              )}
            </div>

            {detailTicker24hr ? (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Last Price ({detailTicker24hr.origin})
                  </div>
                  <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatRawDecimal(detailTicker24hr.lastPrice, 6)}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      {selectedSymbolMeta?.quoteAsset || ''}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">24h Change</div>
                  <div
                    className={`font-mono font-semibold tabular-nums ${
                      detailTicker24hr.priceChangePercent >= 0
                        ? 'text-teal-600 dark:text-[#14B8A6]'
                        : 'text-rose-600 dark:text-[#EF4444]'
                    }`}
                  >
                    {detailTicker24hr.priceChange >= 0 ? '+' : ''}
                    {formatRawDecimal(detailTicker24hr.priceChange, 4)} (
                    {formatPercent(detailTicker24hr.priceChangePercent)})
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">24h High / Low</div>
                  <div className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {formatRawDecimal(detailTicker24hr.highPrice, 4)} /{' '}
                    {formatRawDecimal(detailTicker24hr.lowPrice, 4)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">24h Quote Vol</div>
                  <div className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {formatCompactNumber(detailTicker24hr.quoteVolume)}{' '}
                    {selectedSymbolMeta?.quoteAsset || ''}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">24h Trades</div>
                  <div className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {detailTicker24hr.count.toLocaleString()}
                  </div>
                </div>
              </div>
            ) : detailError ? (
              <div className="text-xs text-rose-600 dark:text-[#EF4444]">{detailError}</div>
            ) : (
              <div className="text-xs text-slate-500">Loading pair stats...</div>
            )}
          </div>

          {/* BookTicker Best Bid/Ask + Rolling Window Comparison Bar */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-semibold text-slate-900 dark:text-white">
                  Best Bid / Ask (bookTicker)
                </span>
                <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                  {bookTicker ? `${bookTicker.origin} · ${formatTimestampShort(bookTicker.updatedAt)}` : 'Unavailable'}
                </span>
              </div>
              {bookTicker ? (
                <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                  <span className="text-teal-600 dark:text-[#14B8A6]">
                    Bid {formatRawDecimal(bookTicker.bidPrice, 6)} ({formatCompactNumber(bookTicker.bidQty)})
                  </span>
                  <span className="text-rose-600 dark:text-[#EF4444]">
                    Ask {formatRawDecimal(bookTicker.askPrice, 6)} ({formatCompactNumber(bookTicker.askQty)})
                  </span>
                  <span className="text-slate-700 dark:text-slate-300">
                    Spread {formatRawDecimal(bookTicker.spread, 6)} ({bookTicker.spreadBps.toFixed(2)} bps)
                  </span>
                </div>
              ) : (
                <span className="text-slate-400 font-mono">—</span>
              )}
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Rolling Window (/api/v3/ticker)
                </span>
                <div className="flex items-center gap-1">
                  {ROLLING_WINDOWS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setRollingWindow(w)}
                      className={`px-2 py-0.5 rounded text-xs font-mono font-medium transition-colors ${
                        rollingWindow === w
                          ? 'bg-[#8B5CF6] text-white'
                          : 'bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:border-[#8B5CF6]'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>
              {rollingTicker ? (
                <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                  <span
                    className={
                      rollingTicker.priceChangePercent >= 0
                        ? 'text-teal-600 dark:text-[#14B8A6] font-semibold'
                        : 'text-rose-600 dark:text-[#EF4444] font-semibold'
                    }
                  >
                    {formatPercent(rollingTicker.priceChangePercent)}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">
                    VWAP {formatRawDecimal(rollingTicker.weightedAvgPrice, 4)}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">
                    Vol {formatCompactNumber(rollingTicker.quoteVolume)}
                  </span>
                </div>
              ) : (
                <span className="text-slate-400">Unavailable for window</span>
              )}
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            <strong>Endpoint note:</strong> <code className="font-mono">/api/v3/ticker/24hr</code> returns fixed trailing 24-hour stats plus previous close and best bid/ask snapshot fields, whereas <code className="font-mono">/api/v3/ticker?windowSize={rollingWindow}</code> computes rolling window open/high/low/VWAP strictly across the selected <span className="font-mono">{rollingWindow}</span> bucket.
          </p>
        </div>

        {/* Chart + Order Book + Trades Split */}
        <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-slate-200 dark:divide-[#1E293B]">
          {/* LEFT 8 COLS: Candlestick Chart & Controls */}
          <div className="xl:col-span-8 p-5 space-y-4">
            {/* Timeframe, Range Limit & Overlay Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1">
                {BINANCE_INTERVALS.map((tf) => (
                  <button
                    key={tf.value}
                    type="button"
                    onClick={() => {
                      setInterval(tf.value);
                      setHistoricalEndTime(null);
                    }}
                    className={`px-2 py-1 rounded text-xs font-mono font-medium transition-colors whitespace-nowrap ${
                      interval === tf.value
                        ? 'bg-[#0052FF] text-white'
                        : 'bg-slate-100 dark:bg-[#070B12] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  aria-label="Candle limit"
                  value={candleLimit}
                  onChange={(e) => setCandleLimit(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs font-mono text-slate-800 dark:text-slate-200"
                >
                  <option value={100}>100 bars</option>
                  <option value={250}>250 bars</option>
                  <option value={500}>500 bars</option>
                  <option value={1000}>1000 bars (max)</option>
                </select>

                <button
                  type="button"
                  onClick={handleLoadEarlierWindow}
                  disabled={candlesLoading || candles.length === 0}
                  title="Page backward using Binance klines endTime"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50 whitespace-nowrap"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Earlier Bars</span>
                </button>

                {historicalEndTime !== null && (
                  <button
                    type="button"
                    onClick={() => setHistoricalEndTime(null)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0052FF]/10 border border-[#0052FF]/40 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] whitespace-nowrap"
                  >
                    Return to Live
                  </button>
                )}
              </div>
            </div>

            {/* Overlay Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">
                  Chart Overlays:
                </span>
                <button
                  type="button"
                  onClick={() => setShowSma20((v) => !v)}
                  className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors ${
                    showSma20
                      ? 'bg-[#38BDF8]/15 border-[#38BDF8] text-[#0052FF] dark:text-[#38BDF8]'
                      : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-400'
                  }`}
                >
                  SMA 20
                </button>
                <button
                  type="button"
                  onClick={() => setShowEma12((v) => !v)}
                  className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors ${
                    showEma12
                      ? 'bg-[#8B5CF6]/15 border-[#8B5CF6] text-[#8B5CF6]'
                      : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-400'
                  }`}
                >
                  EMA 12
                </button>
                <button
                  type="button"
                  onClick={() => setShowBollinger((v) => !v)}
                  className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors ${
                    showBollinger
                      ? 'bg-slate-200 dark:bg-[#1E293B] border-slate-400 dark:border-slate-500 text-slate-900 dark:text-white'
                      : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Bollinger (20,2)
                </button>
              </div>
              {historicalEndTime !== null && (
                <span className="text-xs font-mono text-amber-600 dark:text-[#F59E0B]">
                  Historical Window (ending {formatTimestampShort(historicalEndTime)})
                </span>
              )}
            </div>

            <BinanceCandleChart
              symbol={selectedSymbol}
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
              onRetry={() =>
                void loadKlines(selectedSymbol, interval, candleLimit, historicalEndTime, true)
              }
            />
          </div>

          {/* RIGHT 4 COLS: Synchronized Order Book & Live Trades */}
          <div className="xl:col-span-4 flex flex-col divide-y divide-slate-200 dark:divide-[#1E293B]">
            {/* Synchronized Order Book */}
            <div className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                    <Layers className="w-3.5 h-3.5 text-[#0052FF]" />
                    <span>Order Book</span>
                    {orderBook && (
                      <span
                        className={`text-xs font-mono ${
                          orderBook.syncStatus === 'synced'
                            ? 'text-teal-600 dark:text-[#14B8A6]'
                            : orderBook.syncStatus === 'syncing'
                            ? 'text-amber-600 dark:text-[#F59E0B]'
                            : 'text-rose-600 dark:text-[#EF4444]'
                        }`}
                      >
                        · {orderBook.syncStatus === 'synced' ? `${orderBook.origin} Synced` : orderBook.syncStatus}
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {orderBook
                      ? `Update ID: ${orderBook.lastUpdateId} · Imbalance: ${orderBook.imbalancePct >= 0 ? '+' : ''}${orderBook.imbalancePct.toFixed(1)}%`
                      : 'REST snapshot + @depth diff'}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Order book depth limit"
                    value={depthLimit}
                    onChange={(e) =>
                      handleChangeDepthLimit(Number(e.target.value) as BinanceOrderBookDepthLimit)
                    }
                    className="px-2 py-1 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs font-mono text-slate-800 dark:text-slate-200"
                  >
                    {DEPTH_LIMIT_OPTIONS.map((lim) => (
                      <option key={lim} value={lim}>
                        Depth {lim}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void bookSyncRef.current?.syncFromSnapshot()}
                    title="Force resync order book from REST snapshot"
                    className="p-1.5 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-slate-600 dark:text-slate-300"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {orderBook?.syncStatus === 'unavailable' ? (
                <div className="p-4 rounded-lg bg-rose-50 dark:bg-[#EF4444]/10 border border-rose-200 dark:border-[#EF4444]/30 text-xs text-rose-700 dark:text-rose-300">
                  Order book unavailable: {orderBook.note || 'Snapshot request failed'}
                </div>
              ) : orderBook && (orderBook.asks.length > 0 || orderBook.bids.length > 0) ? (
                <div className="space-y-1 text-xs font-mono tabular-nums">
                  <div className="grid grid-cols-3 text-slate-500 dark:text-slate-400 pb-1">
                    <span>Price</span>
                    <span className="text-right">Qty</span>
                    <span className="text-right">Total</span>
                  </div>

                  {/* Asks (lowest ask closest to spread) */}
                  {(() => {
                    const visibleAsks = orderBook.asks.slice(0, 8).reverse();
                    const visibleBids = orderBook.bids.slice(0, 8);
                    const maxAskTotal =
                      visibleAsks.length > 0 ? visibleAsks[0].totalQty || 1 : 1;
                    const maxBidTotal =
                      visibleBids.length > 0
                        ? visibleBids[visibleBids.length - 1].totalQty || 1
                        : 1;

                    return (
                      <>
                        {visibleAsks.map((lvl) => {
                          const barPct = Math.min(100, (lvl.totalQty / maxAskTotal) * 100);
                          return (
                            <div
                              key={`ask-${lvl.price}`}
                              className="relative grid grid-cols-3 py-0.5 px-1 rounded overflow-hidden"
                            >
                              <div
                                className="absolute right-0 inset-y-0 bg-rose-500/12 dark:bg-[#EF4444]/15 pointer-events-none"
                                style={{ width: `${barPct}%` }}
                              />
                              <span className="relative text-rose-600 dark:text-[#EF4444]">
                                {formatRawDecimal(lvl.price, 6)}
                              </span>
                              <span className="relative text-right text-slate-800 dark:text-slate-200">
                                {lvl.qty.toFixed(4)}
                              </span>
                              <span className="relative text-right text-slate-500 dark:text-slate-400">
                                {lvl.totalQty.toFixed(3)}
                              </span>
                            </div>
                          );
                        })}

                        <div className="my-1.5 py-1.5 px-2 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            Mid: <strong className="text-slate-900 dark:text-white">{formatRawDecimal(orderBook.midPrice, 6)}</strong>
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            Spread: <strong className="text-[#0052FF] dark:text-[#38BDF8]">{orderBook.spreadBps.toFixed(2)} bps</strong>
                          </span>
                        </div>

                        {visibleBids.map((lvl) => {
                          const barPct = Math.min(100, (lvl.totalQty / maxBidTotal) * 100);
                          return (
                            <div
                              key={`bid-${lvl.price}`}
                              className="relative grid grid-cols-3 py-0.5 px-1 rounded overflow-hidden"
                            >
                              <div
                                className="absolute right-0 inset-y-0 bg-teal-500/12 dark:bg-[#14B8A6]/15 pointer-events-none"
                                style={{ width: `${barPct}%` }}
                              />
                              <span className="relative text-teal-600 dark:text-[#14B8A6]">
                                {formatRawDecimal(lvl.price, 6)}
                              </span>
                              <span className="relative text-right text-slate-800 dark:text-slate-200">
                                {lvl.qty.toFixed(4)}
                              </span>
                              <span className="relative text-right text-slate-500 dark:text-slate-400">
                                {lvl.totalQty.toFixed(3)}
                              </span>
                            </div>
                          );
                        })}
                      </>
                    );
                  })()}
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Synchronizing order book depth...
                </div>
              )}
            </div>

            {/* Recent & Aggregated Trades */}
            <div className="p-4 space-y-3 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#8B5CF6]" />
                    <span>Market Trades</span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      · {tradesOrigin}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 p-0.5 rounded-md bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs">
                  <button
                    type="button"
                    onClick={() => setTradeFeedMode('agg')}
                    className={`px-2 py-0.5 rounded font-medium ${
                      tradeFeedMode === 'agg'
                        ? 'bg-[#0052FF] text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    AggTrades
                  </button>
                  <button
                    type="button"
                    onClick={() => setTradeFeedMode('raw')}
                    className={`px-2 py-0.5 rounded font-medium ${
                      tradeFeedMode === 'raw'
                        ? 'bg-[#0052FF] text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Raw Trades
                  </button>
                </div>
              </div>

              {tradesError ? (
                <div className="text-xs text-rose-600 dark:text-[#EF4444]">{tradesError}</div>
              ) : tradesLoading && trades.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  Loading Binance {tradeFeedMode === 'agg' ? 'aggTrades' : 'trades'}...
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-1 text-xs font-mono tabular-nums pr-1">
                  <div className="grid grid-cols-4 text-slate-500 dark:text-slate-400 pb-1 sticky top-0 bg-white dark:bg-[#0F1623]">
                    <span>Price</span>
                    <span className="text-right">Qty</span>
                    <span className="text-right">ID</span>
                    <span className="text-right">Time</span>
                  </div>
                  {trades.slice(0, 24).map((tr) => {
                    // isBuyerMaker === true means buyer was maker -> taker sold
                    const isSell = tr.isBuyerMaker;
                    return (
                      <div key={`${tr.tradeType}-${tr.id}`} className="grid grid-cols-4 py-0.5">
                        <span
                          className={
                            isSell
                              ? 'text-rose-600 dark:text-[#EF4444]'
                              : 'text-teal-600 dark:text-[#14B8A6]'
                          }
                        >
                          {formatRawDecimal(tr.price, 6)}
                        </span>
                        <span className="text-right text-slate-800 dark:text-slate-200">
                          {tr.qty.toFixed(4)}
                        </span>
                        <span className="text-right text-slate-400 truncate">
                          {String(tr.id).slice(-6)}
                        </span>
                        <span className="text-right text-slate-500 dark:text-slate-400">
                          {formatTimestampShort(tr.time)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. QUANTITATIVE INDICATORS PANEL (Real OHLCV & Order Book) */}
      <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Activity className="w-4 h-4 text-[#8B5CF6]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Quantitative Market Indicators · {selectedSymbol} ({interval})
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Calculated from {indicators.closedCandleCount} real closed Binance candles at{' '}
              <span className="font-mono tabular-nums">
                {formatTimestampShort(indicators.calculatedAt)}
              </span>{' '}
              · Strictly descriptive measurements (no buy/sell signals or forecasts).
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowFormulas((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#8B5CF6] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#8B5CF6]" />
            <span>{showFormulas ? 'Hide Formulas' : 'View Formulas & Periods'}</span>
            {showFormulas ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="text-xs text-slate-500 dark:text-slate-400">SMA (20) / SMA (50)</div>
            <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {indicators.sma20 !== null ? formatRawDecimal(indicators.sma20, 4) : 'Need >=20 bars'}
            </div>
            <div className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              SMA50:{' '}
              {indicators.sma50 !== null
                ? formatRawDecimal(indicators.sma50, 4)
                : `Need 50 (${indicators.closedCandleCount})`}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="text-xs text-slate-500 dark:text-slate-400">EMA (12) / EMA (26)</div>
            <div className="mt-1 font-mono font-semibold text-[#8B5CF6] tabular-nums">
              {indicators.ema12 !== null ? formatRawDecimal(indicators.ema12, 4) : 'Need >=12 bars'}
            </div>
            <div className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              EMA26:{' '}
              {indicators.ema26 !== null
                ? formatRawDecimal(indicators.ema26, 4)
                : `Need 26 (${indicators.closedCandleCount})`}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="text-xs text-slate-500 dark:text-slate-400">RSI (14 · Wilder)</div>
            <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {indicators.rsi14 !== null ? indicators.rsi14.toFixed(2) : 'Need >=15 bars'}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {indicators.rsi14 === null
                ? 'Insufficient closed history'
                : indicators.rsi14 >= 70
                ? 'Upper Zone (>=70)'
                : indicators.rsi14 <= 30
                ? 'Lower Zone (<=30)'
                : 'Mid Range (30-70)'}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="text-xs text-slate-500 dark:text-slate-400">MACD (12, 26, 9)</div>
            {indicators.macd ? (
              <>
                <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {indicators.macd.line.toFixed(4)}
                </div>
                <div className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  Sig {indicators.macd.signal9.toFixed(4)} · Hist{' '}
                  {indicators.macd.histogram.toFixed(4)}
                </div>
              </>
            ) : (
              <div className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                Need &gt;=34 closed bars
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="text-xs text-slate-500 dark:text-slate-400">Bollinger Bands (20, 2)</div>
            {indicators.bollinger20 ? (
              <>
                <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  BW {indicators.bollinger20.bandwidthPct.toFixed(2)}%
                </div>
                <div className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums truncate">
                  {formatRawDecimal(indicators.bollinger20.lower, 2)} –{' '}
                  {formatRawDecimal(indicators.bollinger20.upper, 2)}
                </div>
              </>
            ) : (
              <div className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                Need &gt;=20 closed bars
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="text-xs text-slate-500 dark:text-slate-400">Bar Volume Change</div>
            <div
              className={`mt-1 font-mono font-semibold tabular-nums ${
                (indicators.volumeChangePct ?? 0) >= 0
                  ? 'text-teal-600 dark:text-[#14B8A6]'
                  : 'text-rose-600 dark:text-[#EF4444]'
              }`}
            >
              {indicators.volumeChangePct !== null
                ? formatPercent(indicators.volumeChangePct)
                : 'Need >=2 bars'}
            </div>
            <div className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              vs 20-Avg:{' '}
              {indicators.volumeVsAvg20Pct !== null
                ? formatPercent(indicators.volumeVsAvg20Pct)
                : '—'}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="text-xs text-slate-500 dark:text-slate-400">Volatility (20-bar Log SD)</div>
            <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {indicators.volatility20Pct !== null
                ? `${indicators.volatility20Pct.toFixed(3)}%`
                : 'Need >=21 bars'}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Per {interval} candle dispersion
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="text-xs text-slate-500 dark:text-slate-400">Bid-Ask Spread</div>
            <div className="mt-1 font-mono font-semibold text-[#0052FF] dark:text-[#38BDF8] tabular-nums">
              {indicators.bidAskSpreadBps !== null
                ? `${indicators.bidAskSpreadBps.toFixed(2)} bps`
                : 'Unavailable'}
            </div>
            <div className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Abs: {indicators.bidAskSpread !== null ? formatRawDecimal(indicators.bidAskSpread, 6) : '—'}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] sm:col-span-2 lg:col-span-2">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Top-10 Order Book Depth Imbalance
            </div>
            <div className="mt-1 flex items-center justify-between gap-3">
              <span
                className={`font-mono font-semibold tabular-nums ${
                  (indicators.orderBookImbalancePct ?? 0) >= 0
                    ? 'text-teal-600 dark:text-[#14B8A6]'
                    : 'text-rose-600 dark:text-[#EF4444]'
                }`}
              >
                {indicators.orderBookImbalancePct !== null
                  ? `${indicators.orderBookImbalancePct >= 0 ? '+' : ''}${indicators.orderBookImbalancePct.toFixed(2)}% ${
                      indicators.orderBookImbalancePct >= 0 ? '(Bid-Heavy)' : '(Ask-Heavy)'
                    }`
                  : 'Order book syncing/unavailable'}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Synced REST + WS @depth
              </span>
            </div>
          </div>
        </div>

        {showFormulas && (
          <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {BINANCE_INDICATOR_SPECS.map((spec) => (
              <div
                key={spec.id}
                className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-1"
              >
                <div className="font-semibold text-slate-900 dark:text-white">
                  {spec.name} <span className="text-xs font-normal text-slate-500">· {spec.period}</span>
                </div>
                <div className="font-mono text-xs text-[#0052FF] dark:text-[#38BDF8]">
                  {spec.formula}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {spec.interpretationNote}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. FULL SPOT MARKET EXPLORER (exchangeInfo + 24hr Ticker) */}
      <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
        <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Binance Spot Market Explorer ({explorerRows.length.toLocaleString()} Pairs)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Combined from <code className="font-mono">/api/v3/exchangeInfo</code> &amp;{' '}
              <code className="font-mono">/api/v3/ticker/24hr</code> · Respects active <span className="font-mono">TRADING</span> status
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={explorerSearch}
                onChange={(e) => setExplorerSearch(e.target.value)}
                placeholder="Search symbol (SOL, PEPE...)"
                aria-label="Filter Binance Explorer Pairs"
                className="pl-8 pr-3 py-1.5 w-48 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
              />
            </div>

            <select
              aria-label="Filter Quote Asset"
              value={quoteFilter}
              onChange={(e) => setQuoteFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs font-mono text-slate-800 dark:text-slate-200"
            >
              {quoteOptions.map((q) => (
                <option key={q} value={q}>
                  Quote: {q}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setActiveOnlyFilter((v) => !v)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                activeOnlyFilter
                  ? 'bg-[#0052FF] border-[#0052FF] text-white'
                  : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
              }`}
            >
              {activeOnlyFilter ? 'Active Spot (TRADING)' : 'All Listed Statuses'}
            </button>
          </div>
        </div>

        {explorerError && allTickers.length === 0 ? (
          <div className="p-6 text-center text-xs text-rose-600 dark:text-[#EF4444]">
            {explorerError}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                  <th className="py-3 px-4">Pair</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleSortExplorer('lastPrice')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                    >
                      <span>Last Price</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleSortExplorer('priceChangePercent')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                    >
                      <span>24h %</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right hidden md:table-cell">24h High / Low</th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleSortExplorer('quoteVolume')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                    >
                      <span>24h Quote Vol</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right hidden sm:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSortExplorer('count')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                    >
                      <span>24h Trades</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-[13px]">
                {pagedExplorer.map((row) => {
                  const meta = exchangeMeta?.symbolMap[row.symbol];
                  const isTrading = !meta || (meta.status === 'TRADING' && meta.isSpotTradingAllowed);
                  const isUp = row.priceChangePercent >= 0;
                  const isCurrent = selectedSymbol === row.symbol;
                  return (
                    <tr
                      key={row.symbol}
                      onClick={() => handleSelectMarket(row.symbol)}
                      className={`cursor-pointer transition-colors h-11 ${
                        isCurrent
                          ? 'bg-[#0052FF]/8 dark:bg-[#0052FF]/15'
                          : 'hover:bg-slate-50 dark:hover:bg-[#1E293B]/40'
                      }`}
                    >
                      <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">
                        {meta ? meta.pairLabel : row.symbol}
                        <span className="ml-1.5 font-mono text-xs font-normal text-slate-400">
                          {row.symbol}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono">
                        <span
                          className={
                            isTrading
                              ? 'text-teal-600 dark:text-[#14B8A6]'
                              : 'text-amber-600 dark:text-[#F59E0B]'
                          }
                        >
                          {meta ? meta.status : 'SPOT'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white font-semibold">
                        {formatRawDecimal(row.lastPrice, 6)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                          isUp
                            ? 'text-teal-600 dark:text-[#14B8A6]'
                            : 'text-rose-600 dark:text-[#EF4444]'
                        }`}
                      >
                        {formatPercent(row.priceChangePercent)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden md:table-cell">
                        {formatRawDecimal(row.highPrice, 4)} / {formatRawDecimal(row.lowPrice, 4)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {formatCompactNumber(row.quoteVolume)}{' '}
                        <span className="text-slate-400">{meta?.quoteAsset || ''}</span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 hidden sm:table-cell">
                        {row.count.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
                {pagedExplorer.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                      {explorerLoading
                        ? 'Loading Binance Spot exchangeInfo & 24h market matrix...'
                        : 'No Binance Spot pairs matched your current filters.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar
          currentPage={explorerPage}
          totalItems={explorerRows.length}
          pageSize={EXPLORER_PAGE_SIZE}
          onPageChange={setExplorerPage}
          itemLabel="Binance pairs"
        />
      </section>

      {/* Non-Custodial Scope Note */}
      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8] shrink-0 mt-0.5" />
        <p>
          <strong>Read-Only Public Spot Intelligence:</strong> All data is streamed directly from Binance public Spot hosts (<code className="font-mono">data-api.binance.vision</code> and <code className="font-mono">stream.binance.com:9443</code>) with zero API keys, zero account linking, and zero order/trading execution. Historical depth per candlestick request is capped at Binance&apos;s documented maximum of 1,000 bars per call.
        </p>
      </div>
    </div>
  );
};

function overviewWsBadgeText(status: BinanceConnectionStatus, detail?: string): string {
  if (status === 'live') return 'WS Live';
  if (status === 'reconnecting' && detail) return detail;
  if (status === 'fallback') return 'REST Polling Fallback';
  return 'Connecting WS';
}
