import React, { useEffect, useState } from 'react';
import {
  Bell,
  Bookmark,
  Check,
  Copy,
  Flame,
  RefreshCw,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { CoinMarketItem, FearGreedData, GlobalMarketStats } from '../types';
import {
  buildVisitSnapshot,
  loadDailyVisitState,
  recordDailyVisitSnapshot,
  saveBaselineSnapshot,
  type DailyVisitState,
} from '../services/retentionStore';
import { formatPercent, formatUsd } from '../utils/format';
import { copyTextToClipboard } from '../utils/share';

interface DailySnapshotBannerProps {
  coins: CoinMarketItem[];
  globalStats: GlobalMarketStats;
  fearGreed: FearGreedData;
  favoritesCount: number;
  priceTargetsCount: number;
  onShowFavorites: () => void;
  onOpenPriceTargets: () => void;
  onOpenWatchlist: () => void;
  onAskMorningBrief?: () => void;
}

const DISMISS_SESSION_KEY = 'qryntex:daily_banner_dismissed';

export const DailySnapshotBanner: React.FC<DailySnapshotBannerProps> = ({
  coins,
  globalStats,
  fearGreed,
  favoritesCount,
  priceTargetsCount,
  onShowFavorites,
  onOpenPriceTargets,
  onOpenWatchlist,
  onAskMorningBrief,
}) => {
  const [visitState, setVisitState] = useState<DailyVisitState>(() => loadDailyVisitState());
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(DISMISS_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (coins.length === 0 || !globalStats.totalMarketCapUsd) return;
    const snap = buildVisitSnapshot(coins, globalStats, fearGreed);
    setVisitState(recordDailyVisitSnapshot(snap));
  }, [coins.length > 0, globalStats.totalMarketCapUsd > 0]);

  if (dismissed || coins.length === 0) return null;

  const findCoin = (sym: string) =>
    coins.find((c) => c.symbol.toLowerCase() === sym && c.current_price > 0) || null;
  const btc = findCoin('btc');
  const eth = findCoin('eth');
  const sol = findCoin('sol');

  const prev = visitState.previousSnapshot;
  const calcDeltaPct = (curr: number | null | undefined, old: number | null | undefined) => {
    if (!curr || !old || old <= 0) return null;
    const pct = ((curr - old) / old) * 100;
    return Math.abs(pct) < 0.005 ? null : pct;
  };

  const btcDelta = calcDeltaPct(btc?.current_price, prev?.btcPrice);
  const ethDelta = calcDeltaPct(eth?.current_price, prev?.ethPrice);
  const solDelta = calcDeltaPct(sol?.current_price, prev?.solPrice);
  const fngDelta =
    prev && prev.fearGreedValue > 0 && fearGreed.value !== prev.fearGreedValue
      ? fearGreed.value - prev.fearGreedValue
      : null;

  const hasBaselineDelta =
    btcDelta !== null || ethDelta !== null || solDelta !== null || fngDelta !== null;

  const handleResetBaseline = () => {
    const snap = buildVisitSnapshot(coins, globalStats, fearGreed);
    setVisitState(saveBaselineSnapshot(snap));
  };

  const handleCopyPulse = async () => {
    const parts = [
      `Qryntex Daily Market Snapshot`,
      btc ? `BTC ${formatUsd(btc.current_price)} (${formatPercent(btc.price_change_percentage_24h || 0)})` : '',
      eth ? `ETH ${formatUsd(eth.current_price)} (${formatPercent(eth.price_change_percentage_24h || 0)})` : '',
      sol ? `SOL ${formatUsd(sol.current_price)} (${formatPercent(sol.price_change_percentage_24h || 0)})` : '',
      `Global Cap: ${formatUsd(globalStats.totalMarketCapUsd, true)} | Fear & Greed: ${fearGreed.value} (${fearGreed.classification})`,
      `Free live terminal: ${typeof window !== 'undefined' ? window.location.origin : ''}`,
    ].filter(Boolean);
    const ok = await copyTextToClipboard(parts.join('\n'));
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    } catch {
      // ignore
    }
  };

  const renderMetricItem = (
    label: string,
    value: string,
    changePct: number | null,
    suffix = ''
  ) => (
    <div className="min-w-0 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{label}</div>
      <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5 font-mono tabular-nums">
        <span className="text-xs font-bold text-slate-900 dark:text-white">{value}</span>
        {changePct !== null && (
          <span
            className={`text-[11px] font-semibold ${
              changePct >= 0
                ? 'text-emerald-600 dark:text-[#10B981]'
                : 'text-rose-600 dark:text-[#EF4444]'
            }`}
          >
            {suffix ? `${changePct >= 0 ? '+' : ''}${changePct.toFixed(0)}${suffix}` : formatPercent(changePct)}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <section
      aria-label="Daily Check-In and Market Snapshot"
      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-sm dark:shadow-none space-y-3"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-[#F59E0B] font-mono tabular-nums">
            <Flame className="w-3.5 h-3.5" />
            <span>
              {visitState.streakDays}-Day Research Streak
            </span>
          </span>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
          <span className="text-xs text-slate-600 dark:text-slate-300">
            {hasBaselineDelta
              ? 'Changes since your saved baseline snapshot'
              : 'Live 24h market pulse — star coins & set price targets to track daily'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleResetBaseline}
            title="Reset baseline snapshot to current live prices"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3 h-3" />
            <span className="hidden sm:inline">Save Snapshot</span>
          </button>
          <button
            type="button"
            onClick={handleCopyPulse}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-500" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3 text-[#0052FF] dark:text-[#38BDF8]" />
                <span>Copy Pulse</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss daily snapshot"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E293B]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {btc &&
          renderMetricItem(
            hasBaselineDelta && btcDelta !== null ? 'BTC (vs snapshot)' : 'BTC (24h)',
            formatUsd(btc.current_price),
            hasBaselineDelta && btcDelta !== null ? btcDelta : btc.price_change_percentage_24h || 0
          )}
        {eth &&
          renderMetricItem(
            hasBaselineDelta && ethDelta !== null ? 'ETH (vs snapshot)' : 'ETH (24h)',
            formatUsd(eth.current_price),
            hasBaselineDelta && ethDelta !== null ? ethDelta : eth.price_change_percentage_24h || 0
          )}
        {sol &&
          renderMetricItem(
            hasBaselineDelta && solDelta !== null ? 'SOL (vs snapshot)' : 'SOL (24h)',
            formatUsd(sol.current_price),
            hasBaselineDelta && solDelta !== null ? solDelta : sol.price_change_percentage_24h || 0
          )}
        {renderMetricItem(
          'Fear & Greed',
          `${fearGreed.value}/100`,
          fngDelta,
          ' pts'
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={onShowFavorites}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#F59E0B] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
        >
          <Star className={`w-3.5 h-3.5 ${favoritesCount > 0 ? 'text-[#F59E0B] fill-[#F59E0B]' : 'text-slate-400'}`} />
          <span>My Favorites ({favoritesCount})</span>
        </button>
        <button
          type="button"
          onClick={onOpenPriceTargets}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
        >
          <Bell className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
          <span>Price Targets ({priceTargetsCount})</span>
        </button>
        <button
          type="button"
          onClick={onOpenWatchlist}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
        >
          <Bookmark className="w-3.5 h-3.5 text-emerald-500" />
          <span>Portfolio &amp; Watchlist</span>
        </button>
        {onAskMorningBrief && (
          <button
            type="button"
            onClick={onAskMorningBrief}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors whitespace-nowrap sm:ml-auto"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Morning AI Brief</span>
          </button>
        )}
      </div>
    </section>
  );
};
