import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CandlestickChart,
  Database,
  ExternalLink,
  RefreshCw,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import {
  fetchMultiExchangeAssetMatrix,
  MULTI_EXCHANGE_ASSETS,
  type MultiExchangeAsset,
  type MultiExchangeAssetMatrix,
} from '../services/multiExchange';
import { formatCompactNumber, formatPercent } from '../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../utils/links';

import type { CoinMarketItem } from '../types';
import type { SpotVenueId } from '../types/venueTerminals';

interface MultiExchangeMatrixProps {
  coins?: CoinMarketItem[];
  onOpenBinanceModule?: (symbol?: string) => void;
  onOpenVenueTerminal?: (venueId: SpotVenueId, asset: string) => void;
  onOpenSourcesPage?: () => void;
  onAskIntelligence?: (question: string) => void;
}

function formatVenuePrice(val: number | null): string {
  if (val === null || !Number.isFinite(val) || val <= 0) return '—';
  if (val >= 1000) return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (val >= 1) return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  return `$${val.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 6 })}`;
}

export const MultiExchangeMatrix: React.FC<MultiExchangeMatrixProps> = ({
  coins = [],
  onOpenBinanceModule,
  onOpenVenueTerminal,
  onOpenSourcesPage,
  onAskIntelligence,
}) => {
  const [selectedAsset, setSelectedAsset] = useState<MultiExchangeAsset>('BTC');
  const [matrix, setMatrix] = useState<MultiExchangeAssetMatrix | null>(null);
  const [loading, setLoading] = useState(true);
  const [extraVenues, setExtraVenues] = useState<
    Array<{
      venue: string;
      asset: string;
      pair: string;
      price: number | null;
      change24hPct: number | null;
      volume24hUsd: number | null;
      url: string;
      live: boolean;
    }>
  >([]);

  const loadMatrix = useCallback(
    async (asset: MultiExchangeAsset, forceRefresh = false, signal?: AbortSignal) => {
      setLoading(true);
      try {
        const res = await fetchMultiExchangeAssetMatrix(asset, { forceRefresh, signal });
        if (!signal?.aborted) {
          setMatrix(res);
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadMatrix(selectedAsset, false, controller.signal);
    const timer = window.setInterval(() => {
      void loadMatrix(selectedAsset, true);
    }, 20_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [selectedAsset, loadMatrix]);

  useEffect(() => {
    let cancelled = false;
    const loadExtra = async () => {
      try {
        const resp = await fetch('/api/market/extra-venues');
        if (!resp.ok) return;
        const json = (await resp.json()) as { ok: boolean; quotes?: typeof extraVenues };
        if (!cancelled && json.ok && Array.isArray(json.quotes)) {
          setExtraVenues(json.quotes);
        }
      } catch {
        // ignore transient error
      }
    };
    void loadExtra();
    const timer = window.setInterval(() => void loadExtra(), 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
      {/* Header & Asset Picker */}
      <div className="p-5 border-b border-slate-200 dark:border-[#1E293B] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <Activity className="w-5 h-5 text-[#0052FF] dark:text-[#38BDF8]" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Multi-Exchange Live Spot Matrix · {selectedAsset} (6 Terminals · 9 Live Venues)
            </h3>
            <span className="text-xs font-mono text-teal-600 dark:text-[#14B8A6]">
              {matrix ? `${matrix.liveVenueCount}/6 Live` : 'Syncing...'}
            </span>
          </div>
          <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
            Real-time keyless public Spot quotes from Binance, Coinbase, Kraken, OKX, Crypto.com, and Bybit. Click Buy or Chart to inspect live order books or trade on the official venue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            {MULTI_EXCHANGE_ASSETS.map((asset) => (
              <button
                key={asset}
                type="button"
                onClick={() => setSelectedAsset(asset)}
                className={`px-3 py-1.5 rounded-md text-[13px] font-mono font-semibold transition-colors whitespace-nowrap ${
                  selectedAsset === asset
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {asset}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadMatrix(selectedAsset, true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[13px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync Venues</span>
          </button>

          {onAskIntelligence && (
            <button
              type="button"
              onClick={() =>
                onAskIntelligence(
                  `Analyze the current cross-exchange spot spread and liquidity dispersion for ${selectedAsset}${
                    matrix?.dispersionBps !== null && matrix?.dispersionBps !== undefined
                      ? ` (${matrix.dispersionBps.toFixed(1)} bps across ${matrix.liveVenueCount} live venues)`
                      : ''
                  }. Explain execution slippage, USD vs USDT basis, and venue selection trade-offs.`
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF]/20 border border-[#0052FF]/25 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] whitespace-nowrap transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI Spread Check</span>
            </button>
          )}
        </div>
      </div>

      {/* 9-Venue Consensus Price, Arbitrage Spread & Aggregator Variance Strip */}
      {(() => {
        const coreQuotes = (matrix?.quotes || [])
          .filter((q) => q.lastPrice !== null && Number.isFinite(q.lastPrice) && q.lastPrice > 0)
          .map((q) => ({ venue: q.venueName, price: q.lastPrice as number, quote: q.quoteAsset }));
        const extQuotes = extraVenues
          .filter((v) => v.asset === selectedAsset && v.price !== null && Number.isFinite(v.price) && v.price > 0)
          .map((v) => ({ venue: v.venue, price: v.price as number, quote: 'USDT' }));
        const allQuotes = [...coreQuotes, ...extQuotes];
        if (allQuotes.length < 2) return null;

        const sorted = [...allQuotes].sort((a, b) => a.price - b.price);
        const mid = Math.floor(sorted.length / 2);
        const consensusMedian =
          sorted.length % 2 === 0
            ? (sorted[mid - 1].price + sorted[mid].price) / 2
            : sorted[mid].price;
        const lowest = sorted[0];
        const highest = sorted[sorted.length - 1];
        const spreadUsd = highest.price - lowest.price;
        const spreadBps = consensusMedian > 0 ? (spreadUsd / consensusMedian) * 10_000 : 0;

        const cgCoin = coins.find(
          (c) => c.symbol?.toUpperCase() === selectedAsset.toUpperCase()
        );
        const cgPrice =
          cgCoin && Number.isFinite(cgCoin.current_price) && cgCoin.current_price > 0
            ? cgCoin.current_price
            : null;
        const cgDiffBps =
          cgPrice !== null && consensusMedian > 0
            ? ((cgPrice - consensusMedian) / consensusMedian) * 10_000
            : null;
        const absCgDiffBps = cgDiffBps !== null ? Math.abs(cgDiffBps) : null;

        return (
          <div className="px-5 py-3.5 bg-[#0052FF]/[0.04] dark:bg-[#0B1424] border-b border-slate-200 dark:border-[#1E293B] grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="min-w-0">
              <div className="text-slate-500 dark:text-slate-400 font-medium">
                {allQuotes.length}-Venue Median Consensus
              </div>
              <div className="mt-0.5 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {formatVenuePrice(consensusMedian)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Outlier-resistant spot index
              </div>
            </div>

            <div className="min-w-0">
              <div className="text-slate-500 dark:text-slate-400 font-medium">
                Best Buy / Highest Sell
              </div>
              <div className="mt-0.5 text-sm font-bold font-mono tabular-nums text-emerald-600 dark:text-[#10B981] truncate">
                {lowest.venue} {formatVenuePrice(lowest.price)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-amber-600 dark:text-amber-400 truncate">
                {highest.venue} {formatVenuePrice(highest.price)}
              </div>
            </div>

            <div className="min-w-0">
              <div className="text-slate-500 dark:text-slate-400 font-medium">
                Max Cross-Venue Spread
              </div>
              <div className="mt-0.5 text-base font-bold font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                {formatVenuePrice(spreadUsd)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {spreadBps.toFixed(1)} bps ({(spreadBps / 100).toFixed(2)}%)
              </div>
            </div>

            <div className="min-w-0">
              <div className="text-slate-500 dark:text-slate-400 font-medium">
                CoinGecko Index vs Live Spot
              </div>
              {cgPrice !== null && cgDiffBps !== null && absCgDiffBps !== null ? (
                <>
                  <div className="mt-0.5 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatVenuePrice(cgPrice)}
                  </div>
                  <div
                    className={`text-[11px] font-mono tabular-nums font-semibold ${
                      absCgDiffBps > 25
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-teal-600 dark:text-[#14B8A6]'
                    }`}
                  >
                    {cgDiffBps >= 0 ? '+' : ''}
                    {cgDiffBps.toFixed(1)} bps ({absCgDiffBps > 25 ? 'Lag / Basis' : 'Aligned'})
                  </div>
                </>
              ) : (
                <div className="mt-1 text-slate-400">Awaiting CoinGecko index</div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Cross-Venue Best Bid / Ask / Dispersion Strip */}
      {matrix && (
        <div className="px-5 py-3.5 bg-slate-50/70 dark:bg-[#070B12] border-b border-slate-200 dark:border-[#1E293B] space-y-2.5 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono tabular-nums">
              <span className="text-slate-600 dark:text-slate-300">
                USDT Pair Diff:{' '}
                <strong className="text-[#0052FF] dark:text-[#38BDF8]">
                  {matrix.sameQuoteSpreads.USDT.spreadUsd !== null
                    ? formatVenuePrice(matrix.sameQuoteSpreads.USDT.spreadUsd)
                    : '—'}
                </strong>{' '}
                {matrix.sameQuoteSpreads.USDT.spreadBps !== null && (
                  <span className="text-slate-500">
                    ({matrix.sameQuoteSpreads.USDT.spreadBps.toFixed(1)} bps ·{' '}
                    {matrix.sameQuoteSpreads.USDT.venueCount} venues)
                  </span>
                )}
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                USD Pair Diff:{' '}
                <strong className="text-[#0052FF] dark:text-[#38BDF8]">
                  {matrix.sameQuoteSpreads.USD.spreadUsd !== null
                    ? formatVenuePrice(matrix.sameQuoteSpreads.USD.spreadUsd)
                    : '—'}
                </strong>{' '}
                {matrix.sameQuoteSpreads.USD.spreadBps !== null && (
                  <span className="text-slate-500">
                    ({matrix.sameQuoteSpreads.USD.spreadBps.toFixed(1)} bps ·{' '}
                    {matrix.sameQuoteSpreads.USD.venueCount} venues)
                  </span>
                )}
              </span>
              {matrix.dispersionBps !== null && (
                <span
                  className="text-slate-500 dark:text-slate-400"
                  title="Nominal difference between highest and lowest venue last trade price; mixes USD and USDT quotes when both are present."
                >
                  {matrix.hasMixedQuotes ? 'Mixed USD/USDT Diff' : 'All-Venue Diff'}:{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {formatVenuePrice(matrix.dispersionUsd)} ({matrix.dispersionBps.toFixed(1)} bps)
                  </strong>
                </span>
              )}
              {matrix.timestampSkewSec !== null && (
                <span
                  className={`${
                    matrix.timestampSkewSec > 30
                      ? 'text-amber-600 dark:text-[#F59E0B] font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Quote skew: {matrix.timestampSkewSec}s
                </span>
              )}
            </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenBinanceModule && (
              <button
                type="button"
                onClick={() => onOpenBinanceModule(`${selectedAsset}USDT`)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0052FF]/10 hover:bg-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] hover:text-white border border-[#0052FF]/30 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <CandlestickChart className="w-3.5 h-3.5" />
                <span>Binance</span>
              </button>
            )}
            {onOpenVenueTerminal && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenVenueTerminal('coinbase', selectedAsset)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  <CandlestickChart className="w-3.5 h-3.5 text-[#0052FF]" />
                  <span>Coinbase</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenVenueTerminal('kraken', selectedAsset)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  <CandlestickChart className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  <span>Kraken</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenVenueTerminal('bybit', selectedAsset)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  <CandlestickChart className="w-3.5 h-3.5 text-[#F59E0B]" />
                  <span>Bybit</span>
                </button>
              </>
            )}
            {onOpenSourcesPage && (
              <button
                type="button"
                onClick={onOpenSourcesPage}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" />
                <span>API Sources</span>
              </button>
            )}
          </div>
          </div>

          <div className="flex flex-wrap items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
            <span>
              {matrix.feeNote}
              {matrix.hasMixedQuotes && ' Note: USD and USDT quotes are not 1:1 identical.'}
              {matrix.staleVenueCount > 0 && (
                <strong className="text-amber-600 dark:text-[#F59E0B] ml-1">
                  ({matrix.staleVenueCount} stale quote{matrix.staleVenueCount > 1 ? 's' : ''} &gt;45s old)
                </strong>
              )}
              {' · '}Checked {new Date(matrix.fetchedAt).toLocaleTimeString()}
            </span>
          </div>
        </div>
      )}

      {/* Multi-Exchange Live Quote Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
              <th className="py-3.5 px-5">Exchange Venue</th>
              <th className="py-3.5 px-4">Pair / Quote</th>
              <th className="py-3.5 px-4 text-right">Last Price</th>
              <th className="py-3.5 px-4 text-right hidden md:table-cell">Best Bid / Ask</th>
              <th className="py-3.5 px-4 text-right">24h %</th>
              <th className="py-3.5 px-4 text-right hidden sm:table-cell">24h Volume (Quote)</th>
              <th className="py-3.5 px-4">Source Time / Status</th>
              <th className="py-3.5 px-5 text-right">Terminal / Venue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-[13px] md:text-sm">
            {(() => {
              const livePricesArr = (matrix?.quotes || [])
                .map((x) => x.lastPrice)
                .filter((p): p is number => p !== null && Number.isFinite(p) && p > 0);
              const minP = livePricesArr.length >= 2 ? Math.min(...livePricesArr) : null;
              const maxP = livePricesArr.length >= 2 ? Math.max(...livePricesArr) : null;
              return (matrix?.quotes || []).map((q) => {
                const safeUrl = sanitizeExternalUrl(q.officialUrl);
                const isUp = (q.change24hPct ?? 0) >= 0;
                const isLowest = minP !== null && q.lastPrice !== null && Math.abs(q.lastPrice - minP) < 1e-9;
                const isHighest = maxP !== null && q.lastPrice !== null && maxP !== minP && Math.abs(q.lastPrice - maxP) < 1e-9;
                const isTerminalVenue =
                  q.venueId === 'binance' ||
                  q.venueId === 'coinbase' ||
                  q.venueId === 'kraken' ||
                  q.venueId === 'bybit';
                return (
                  <tr
                    key={`${q.venueId}-${q.asset}`}
                    className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-14"
                  >
                    <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white">
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, safeUrl)}
                        className="inline-flex items-center gap-1.5 hover:text-[#0052FF] dark:hover:text-[#38BDF8] hover:underline"
                      >
                        <span>{q.venueName}</span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-60" />
                      </a>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                      <div>{q.pairSymbol}</div>
                      <div className="text-[11px] text-slate-400">
                        Quote: {q.quoteAsset}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                      {q.lastPrice !== null ? (
                        <div>
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, safeUrl)}
                            className="hover:text-[#0052FF] dark:hover:text-[#38BDF8] hover:underline"
                            title={`Open ${q.pairSymbol} on ${q.venueName}`}
                          >
                            {formatVenuePrice(q.lastPrice)}
                          </a>
                          {(isLowest || isHighest) && (
                            <div
                              className={`text-[10px] font-semibold ${
                                isLowest
                                  ? 'text-emerald-600 dark:text-[#10B981]'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {isLowest ? 'Lowest Quote' : 'Highest Quote'}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 font-normal">Unavailable</span>
                      )}
                    </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden md:table-cell">
                    {q.bidPrice && q.askPrice
                      ? `${formatVenuePrice(q.bidPrice)} / ${formatVenuePrice(q.askPrice)}`
                      : '—'}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                      q.change24hPct === null
                        ? 'text-slate-400'
                        : isUp
                        ? 'text-teal-600 dark:text-[#14B8A6]'
                        : 'text-rose-600 dark:text-[#EF4444]'
                    }`}
                  >
                    {q.change24hPct !== null ? formatPercent(q.change24hPct) : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 hidden sm:table-cell">
                    {q.quoteVolume24hUsd ? `$${formatCompactNumber(q.quoteVolume24hUsd)}` : '—'}
                  </td>
                  <td className="py-3 px-4">
                    <div
                      title={q.errorDetail || `Observed at ${new Date(q.updatedAt).toISOString()}`}
                      className={`font-mono text-xs font-semibold capitalize ${
                        q.status === 'live'
                          ? 'text-teal-600 dark:text-[#14B8A6]'
                          : q.status === 'cached'
                          ? 'text-sky-600 dark:text-[#38BDF8]'
                          : q.status === 'stale'
                          ? 'text-amber-600 dark:text-[#F59E0B]'
                          : 'text-rose-600 dark:text-[#EF4444]'
                      }`}
                    >
                      {q.status}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 truncate max-w-[140px]">
                      {q.status === 'unavailable'
                        ? q.errorDetail || 'Failed'
                        : new Date(q.updatedAt).toLocaleTimeString()}
                    </div>
                  </td>
                  <td className="py-3 px-5 text-right">
                    <div className="inline-flex items-center justify-end gap-2">
                      {isTerminalVenue && (q.venueId === 'binance' ? onOpenBinanceModule : onOpenVenueTerminal) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (q.venueId === 'binance') {
                              onOpenBinanceModule?.(`${selectedAsset}USDT`);
                            } else if (
                              q.venueId === 'coinbase' ||
                              q.venueId === 'kraken' ||
                              q.venueId === 'bybit'
                            ) {
                              onOpenVenueTerminal?.(q.venueId, selectedAsset);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0052FF]/10 hover:bg-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] hover:text-white border border-[#0052FF]/30 text-xs font-semibold whitespace-nowrap transition-colors"
                        >
                          <CandlestickChart className="w-3.5 h-3.5" />
                          <span>Chart</span>
                        </button>
                      )}
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, safeUrl)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white whitespace-nowrap transition-colors"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Buy on {q.venueName}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </td>
                </tr>
              );
              });
            })()}

            {!matrix && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Fetching live Spot quotes from Binance, Coinbase, Kraken, OKX, Crypto.com &amp; Bybit...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Extended Live Spot Venues (Bitget, Gate.io, KuCoin) */}
      {(() => {
        const matchingExtra = extraVenues.filter(
          (v) => v.asset === selectedAsset && v.price !== null
        );
        if (matchingExtra.length === 0) return null;
        return (
          <div className="p-4 border-t border-slate-200 dark:border-[#1E293B] bg-slate-50/60 dark:bg-[#0B1220] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-900 dark:text-white">
                Extended Live Spot Venues · {selectedAsset}/USDT (+3 Exchanges)
              </span>
              <span className="font-mono text-teal-600 dark:text-[#14B8A6]">
                {matchingExtra.length}/3 Live · 9 Total Venues
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(() => {
                const allPricesForAsset = [
                  ...(matrix?.quotes || [])
                    .filter((q) => q.lastPrice !== null && Number.isFinite(q.lastPrice) && q.lastPrice > 0)
                    .map((q) => q.lastPrice as number),
                  ...matchingExtra.map((v) => v.price as number),
                ].sort((a, b) => a - b);
                const mIdx = Math.floor(allPricesForAsset.length / 2);
                const medianPx =
                  allPricesForAsset.length === 0
                    ? null
                    : allPricesForAsset.length % 2 === 0
                    ? (allPricesForAsset[mIdx - 1] + allPricesForAsset[mIdx]) / 2
                    : allPricesForAsset[mIdx];

                return matchingExtra.map((q) => {
                  const up = (q.change24hPct ?? 0) >= 0;
                  const safeUrl = sanitizeExternalUrl(q.url);
                  const devBps =
                    medianPx && medianPx > 0 && q.price !== null
                      ? ((q.price - medianPx) / medianPx) * 10_000
                      : null;
                  return (
                    <a
                      key={`${q.venue}-${q.asset}`}
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => openExternalUrl(e, safeUrl)}
                      className="p-3 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF]/60 transition-colors flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {q.venue}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {q.volume24hUsd ? `Vol $${formatCompactNumber(q.volume24hUsd)}` : q.pair}
                        </div>
                        {devBps !== null && (
                          <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            vs Consensus: {devBps >= 0 ? '+' : ''}
                            {devBps.toFixed(1)} bps
                          </div>
                        )}
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {formatVenuePrice(q.price)}
                        </div>
                        {q.change24hPct !== null && (
                          <div className={`text-[11px] font-semibold ${up ? 'text-teal-600 dark:text-[#14B8A6]' : 'text-rose-600 dark:text-[#EF4444]'}`}>
                            {formatPercent(q.change24hPct)}
                          </div>
                        )}
                      </div>
                    </a>
                  );
                });
              })()}
            </div>
          </div>
        );
      })()}
    </section>
  );
};
