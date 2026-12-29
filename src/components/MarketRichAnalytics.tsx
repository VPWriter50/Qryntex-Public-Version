import React, { useMemo } from 'react';
import {
  Activity,
  BarChart2,
  Flame,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  ChainTvlItem,
  CoinMarketItem,
  StablecoinAsset,
} from '../types';
import { formatPercent, formatUsd } from '../utils/format';
import { ChainTvlDominanceBar, SparklineSvg } from './Infographics';

interface MarketRichAnalyticsProps {
  coins: CoinMarketItem[];
  chainTvls?: ChainTvlItem[];
  stablecoins: StablecoinAsset[];
  onAskIntelligence?: (question: string) => void;
  onSelectSpotSymbol?: (symbol: string) => void;
}

const FOCUS_SYMBOLS = ['btc', 'eth', 'sol', 'bnb', 'xrp'];

const STABLE_COLORS = [
  '#10B981',
  '#0052FF',
  '#38BDF8',
  '#F59E0B',
  '#8B5CF6',
  '#64748B',
];

interface ReturnBin {
  label: string;
  count: number;
  positive: boolean;
}

export const MarketRichAnalytics: React.FC<MarketRichAnalyticsProps> = ({
  coins,
  chainTvls = [],
  stablecoins,
  onAskIntelligence,
  onSelectSpotSymbol,
}) => {
  const analytics = useMemo(() => {
    const valid = coins.filter(
      (c) => Number.isFinite(c.current_price) && c.current_price > 0
    );
    const changes = valid
      .map((c) => Number(c.price_change_percentage_24h))
      .filter((v) => Number.isFinite(v));

    const advancing = changes.filter((v) => v > 0).length;
    const declining = changes.filter((v) => v < 0).length;
    const flat = Math.max(0, changes.length - advancing - declining);
    const total = Math.max(1, changes.length);
    const advPct = (advancing / total) * 100;
    const decPct = (declining / total) * 100;

    const sortedChanges = [...changes].sort((a, b) => a - b);
    const medianChange =
      sortedChanges.length === 0
        ? 0
        : sortedChanges.length % 2 === 1
          ? sortedChanges[Math.floor(sortedChanges.length / 2)]
          : (sortedChanges[sortedChanges.length / 2 - 1] +
              sortedChanges[sortedChanges.length / 2]) /
            2;

    const bins: ReturnBin[] = [
      { label: '<-10%', count: 0, positive: false },
      { label: '-10..-5%', count: 0, positive: false },
      { label: '-5..-2%', count: 0, positive: false },
      { label: '-2..0%', count: 0, positive: false },
      { label: '0..+2%', count: 0, positive: true },
      { label: '+2..+5%', count: 0, positive: true },
      { label: '+5..+10%', count: 0, positive: true },
      { label: '>+10%', count: 0, positive: true },
    ];
    for (const v of changes) {
      if (v < -10) bins[0].count += 1;
      else if (v < -5) bins[1].count += 1;
      else if (v < -2) bins[2].count += 1;
      else if (v < 0) bins[3].count += 1;
      else if (v < 2) bins[4].count += 1;
      else if (v < 5) bins[5].count += 1;
      else if (v < 10) bins[6].count += 1;
      else bins[7].count += 1;
    }
    const maxBin = Math.max(1, ...bins.map((b) => b.count));

    const byChangeDesc = [...valid]
      .filter((c) => Number.isFinite(c.price_change_percentage_24h))
      .sort(
        (a, b) =>
          (b.price_change_percentage_24h || 0) -
          (a.price_change_percentage_24h || 0)
      );

    const gainers = byChangeDesc.slice(0, 5);
    const losers = [...byChangeDesc].reverse().slice(0, 5);

    const focusCoins: CoinMarketItem[] = [];
    for (const sym of FOCUS_SYMBOLS) {
      const hit = valid.find((c) => c.symbol.toLowerCase() === sym);
      if (hit) focusCoins.push(hit);
    }
    const topMover = gainers.find(
      (g) => !focusCoins.some((f) => f.id === g.id)
    );

    const turnover = valid
      .filter((c) => c.market_cap > 0 && c.total_volume > 0)
      .map((c) => ({
        coin: c,
        ratio: (c.total_volume / c.market_cap) * 100,
      }))
      .sort((a, b) => b.ratio - a.ratio)
      .slice(0, 5);
    const maxTurnover = Math.max(1, ...turnover.map((t) => t.ratio));

    const totalStableUsd = stablecoins.reduce(
      (sum, s) => sum + (Number.isFinite(s.circulatingUsd) ? s.circulatingUsd : 0),
      0
    );
    const topStables = [...stablecoins]
      .sort((a, b) => b.circulatingUsd - a.circulatingUsd)
      .slice(0, 4);
    const topStableSum = topStables.reduce((s, x) => s + x.circulatingUsd, 0);
    const othersStableUsd = Math.max(0, totalStableUsd - topStableSum);

    const stableSegments =
      totalStableUsd > 0
        ? [
            ...topStables.map((s, idx) => ({
              label: s.symbol,
              usd: s.circulatingUsd,
              pct: (s.circulatingUsd / totalStableUsd) * 100,
              color: STABLE_COLORS[idx % STABLE_COLORS.length],
            })),
            ...(othersStableUsd > 0
              ? [
                  {
                    label: 'Others',
                    usd: othersStableUsd,
                    pct: (othersStableUsd / totalStableUsd) * 100,
                    color: '#94A3B8',
                  },
                ]
              : []),
          ]
        : [];

    const largeCap = valid.filter((c) => c.market_cap >= 10_000_000_000);
    const midCap = valid.filter(
      (c) => c.market_cap >= 1_000_000_000 && c.market_cap < 10_000_000_000
    );
    const growthCap = valid.filter((c) => c.market_cap > 0 && c.market_cap < 1_000_000_000);
    const totalMcapValid = valid.reduce((s, c) => s + (c.market_cap || 0), 0) || 1;
    const avgChg = (arr: CoinMarketItem[]) => {
      const vals = arr
        .map((c) => Number(c.price_change_percentage_24h))
        .filter((v) => Number.isFinite(v));
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    };
    const capTiers = [
      {
        label: 'Large Caps (≥$10B)',
        count: largeCap.length,
        mcap: largeCap.reduce((s, c) => s + (c.market_cap || 0), 0),
        avg24h: avgChg(largeCap),
        color: 'bg-[#0052FF] dark:bg-[#38BDF8]',
      },
      {
        label: 'Mid Caps ($1B–$10B)',
        count: midCap.length,
        mcap: midCap.reduce((s, c) => s + (c.market_cap || 0), 0),
        avg24h: avgChg(midCap),
        color: 'bg-emerald-500 dark:bg-[#10B981]',
      },
      {
        label: 'Growth Caps (<$1B)',
        count: growthCap.length,
        mcap: growthCap.reduce((s, c) => s + (c.market_cap || 0), 0),
        avg24h: avgChg(growthCap),
        color: 'bg-amber-500 dark:bg-amber-400',
      },
    ].map((t) => ({
      ...t,
      sharePct: (t.mcap / totalMcapValid) * 100,
    }));

    const totalVolValid = valid.reduce((s, c) => s + (c.total_volume || 0), 0) || 1;
    const top5VolCoins = [...valid]
      .sort((a, b) => (b.total_volume || 0) - (a.total_volume || 0))
      .slice(0, 5);
    const top5VolSum = top5VolCoins.reduce((s, c) => s + (c.total_volume || 0), 0);
    const top5VolSharePct = (top5VolSum / totalVolValid) * 100;

    return {
      totalCoins: changes.length,
      advancing,
      declining,
      flat,
      advPct,
      decPct,
      medianChange,
      bins,
      maxBin,
      gainers,
      losers,
      focusCoins,
      topMover,
      turnover,
      maxTurnover,
      totalStableUsd,
      stableSegments,
      capTiers,
      top5VolSharePct,
      top5VolCoins,
      totalVolValid,
    };
  }, [coins, stablecoins]);

  if (coins.length === 0) return null;

  const askCoin = (coin: CoinMarketItem) => {
    if (!onAskIntelligence) return;
    onAskIntelligence(
      `Analyze ${coin.name} (${coin.symbol.toUpperCase()}) today: live price action, 24h momentum, liquidity/volume ratio, and key risks.`
    );
  };

  return (
    <section className="space-y-4" aria-label="Market Visual Analytics Studio">
      {/* Live Multi-Asset Quick-Focus Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          ...analytics.focusCoins.map((coin) => ({ coin, isMover: false })),
          ...(analytics.topMover
            ? [{ coin: analytics.topMover, isMover: true }]
            : []),
        ].map(({ coin, isMover }) => {
          const chg = Number(coin.price_change_percentage_24h) || 0;
          const isUp = chg >= 0;
          return (
            <div
              key={coin.id}
              className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] dark:hover:border-[#38BDF8] p-3.5 shadow-sm dark:shadow-none transition-colors flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onSelectSpotSymbol?.(`${coin.symbol.toUpperCase()}USDT`)
                  }
                  className="text-left min-w-0 group"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-[#0052FF] dark:group-hover:text-[#38BDF8] uppercase">
                      {coin.symbol}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {isMover ? 'Top Mover' : `#${coin.market_cap_rank}`}
                    </span>
                  </div>
                </button>
                {onAskIntelligence && (
                  <button
                    type="button"
                    onClick={() => askCoin(coin)}
                    title={`Ask Intelligence OS about ${coin.name}`}
                    className="p-1 rounded-md text-[#0052FF] dark:text-[#38BDF8] hover:bg-[#0052FF]/10 transition-colors shrink-0"
                    aria-label={`Ask AI about ${coin.name}`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white truncate">
                    {formatUsd(coin.current_price)}
                  </div>
                  <div
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      isUp
                        ? 'text-emerald-600 dark:text-[#10B981]'
                        : 'text-rose-600 dark:text-[#EF4444]'
                    }`}
                  >
                    {formatPercent(chg)}
                  </div>
                </div>
                <div className="shrink-0">
                  <SparklineSvg
                    prices={coin.sparkline_in_7d?.price}
                    positive={isUp}
                    width={54}
                    height={22}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Row 2: Market Breadth Distribution Histogram + Turnover Velocity Leaders */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
                <span>24h Market Breadth &amp; Return Distribution</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {analytics.totalCoins} tracked assets · Median 24h return{' '}
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    analytics.medianChange >= 0
                      ? 'text-emerald-600 dark:text-[#10B981]'
                      : 'text-rose-600 dark:text-[#EF4444]'
                  }`}
                >
                  {formatPercent(analytics.medianChange)}
                </span>
              </p>
            </div>
            {onAskIntelligence && (
              <button
                type="button"
                onClick={() =>
                  onAskIntelligence(
                    `Summarize today's market breadth (${analytics.advancing} advancing vs ${analytics.declining} declining, median 24h return ${analytics.medianChange.toFixed(2)}%) and explain what it signals for risk appetite.`
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Interpret Breadth</span>
              </button>
            )}
          </div>

          {/* Advancers vs Decliners bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="text-emerald-600 dark:text-[#10B981] font-semibold">
                Advancing: {analytics.advancing} ({analytics.advPct.toFixed(0)}%)
              </span>
              {analytics.flat > 0 && (
                <span className="text-slate-500 dark:text-slate-400">
                  Flat: {analytics.flat}
                </span>
              )}
              <span className="text-rose-600 dark:text-[#EF4444] font-semibold">
                Declining: {analytics.declining} ({analytics.decPct.toFixed(0)}%)
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-[#070B12]">
              <div
                style={{ width: `${analytics.advPct}%` }}
                className="h-full bg-[#10B981] transition-all"
              />
              <div
                style={{ width: `${analytics.decPct}%` }}
                className="h-full bg-[#EF4444] transition-all ml-auto"
              />
            </div>
          </div>

          {/* Return Histogram */}
          <div className="grid grid-cols-8 gap-1.5 sm:gap-2 items-end h-32 pt-2 border-t border-slate-100 dark:border-[#1E293B]">
            {analytics.bins.map((bin) => {
              const heightPct =
                bin.count === 0
                  ? 3
                  : Math.max(10, Math.round((bin.count / analytics.maxBin) * 100));
              return (
                <div
                  key={bin.label}
                  className="flex flex-col items-center justify-end h-full gap-1 min-w-0"
                  title={`${bin.label}: ${bin.count} assets`}
                >
                  <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                    {bin.count}
                  </span>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-md transition-all ${
                        bin.count === 0
                          ? 'bg-slate-200 dark:bg-[#1E293B]'
                          : bin.positive
                            ? 'bg-emerald-500/85 dark:bg-[#10B981]/85'
                            : 'bg-rose-500/85 dark:bg-[#EF4444]/85'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-full">
                    {bin.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Turnover Velocity Leaders */}
        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none flex flex-col justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#F59E0B]" />
              <span>Liquidity Turnover Leaders (Vol / MCap)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Where live 24h trading flow concentrates relative to market cap
            </p>
          </div>

          <div className="space-y-2.5 flex-1 flex flex-col justify-center">
            {analytics.turnover.map(({ coin, ratio }) => {
              const barPct = Math.max(6, (ratio / analytics.maxTurnover) * 100);
              const chg = Number(coin.price_change_percentage_24h) || 0;
              return (
                <div key={coin.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {coin.name}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 uppercase shrink-0">
                        {coin.symbol}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                      <span
                        className={
                          chg >= 0
                            ? 'text-emerald-600 dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-[#EF4444]'
                        }
                      >
                        {formatPercent(chg)}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white w-14 text-right">
                        {ratio.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#070B12] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0052FF] dark:bg-[#38BDF8] transition-all"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 3: Top 5 Gainers vs Top 5 Losers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[
          {
            title: 'Top 5 Gainers (24h)',
            items: analytics.gainers,
            positive: true,
          },
          {
            title: 'Top 5 Decliners (24h)',
            items: analytics.losers,
            positive: false,
          },
        ].map((group) => (
          <div
            key={group.title}
            className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                {group.positive ? (
                  <TrendingUp className="w-4 h-4 text-[#10B981]" />
                ) : (
                  <TrendingDown className="w-4 h-4 text-[#EF4444]" />
                )}
                <span>{group.title}</span>
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Live CoinGecko feed
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
              {group.items.map((coin) => {
                const chg = Number(coin.price_change_percentage_24h) || 0;
                const volRatio =
                  coin.market_cap > 0
                    ? (coin.total_volume / coin.market_cap) * 100
                    : 0;
                return (
                  <div
                    key={coin.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#070B12]/70 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {coin.name}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 uppercase shrink-0">
                          {coin.symbol}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        Vol {formatUsd(coin.total_volume, true)} · Turnover{' '}
                        {volRatio.toFixed(1)}%
                      </div>
                    </div>

                    <div className="hidden sm:block shrink-0">
                      <SparklineSvg
                        prices={coin.sparkline_in_7d?.price}
                        positive={chg >= 0}
                        width={64}
                        height={22}
                      />
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {formatUsd(coin.current_price)}
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          chg >= 0
                            ? 'text-emerald-600 dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-[#EF4444]'
                        }`}
                      >
                        {formatPercent(chg)}
                      </div>
                    </div>

                    {onAskIntelligence && (
                      <button
                        type="button"
                        onClick={() => askCoin(coin)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] dark:hover:border-[#38BDF8] text-[11px] font-semibold text-[#0052FF] dark:text-[#38BDF8] whitespace-nowrap shrink-0 transition-colors"
                      >
                        Ask AI
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Row 4: Chain TVL Dominance + Stablecoin Liquidity Share */}
      {(chainTvls.length > 0 || analytics.stableSegments.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {chainTvls.length > 0 && (
            <ChainTvlDominanceBar chainTvls={chainTvls} />
          )}

          {analytics.stableSegments.length > 0 && (
            <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Stablecoin Supply Dominance</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    On-chain dry powder ({formatUsd(analytics.totalStableUsd, true)})
                  </p>
                </div>
                {onAskIntelligence && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskIntelligence(
                        `Analyze current stablecoin liquidity (${formatUsd(analytics.totalStableUsd, true)} total across ${stablecoins.length} tracked assets) and what supply concentration implies for crypto markets.`
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline whitespace-nowrap"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Ask AI</span>
                  </button>
                )}
              </div>

              <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-[#070B12]">
                {analytics.stableSegments.map((seg) => (
                  <div
                    key={seg.label}
                    style={{
                      width: `${Math.max(seg.pct, 1.5)}%`,
                      backgroundColor: seg.color,
                    }}
                    title={`${seg.label}: ${formatUsd(seg.usd, true)} (${seg.pct.toFixed(1)}%)`}
                    className="h-full transition-all"
                  />
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                {analytics.stableSegments.map((seg) => (
                  <div
                    key={seg.label}
                    className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 min-w-0"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="truncate font-medium">{seg.label}</span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {seg.pct.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Row 5: Market Cap Tier Rotation + Volume Concentration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <BarChart2 className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                <span>Market Cap Tier Rotation (24h Avg)</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Compare momentum between blue-chip large caps, mid caps, and emerging growth assets.
              </p>
            </div>
            {onAskIntelligence && (
              <button
                type="button"
                onClick={() =>
                  onAskIntelligence(
                    `Analyze current crypto capital rotation across tiers: ${analytics.capTiers
                      .map((t) => `${t.label} avg ${t.avg24h.toFixed(2)}%`)
                      .join(', ')}. Is this a risk-on altcoin rotation or defensive BTC/large-cap regime?`
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3" />
                <span>Ask AI</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {analytics.capTiers.map((tier) => {
              const up = tier.avg24h >= 0;
              return (
                <div
                  key={tier.label}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                      {tier.label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {tier.count}
                    </span>
                  </div>
                  <div
                    className={`font-mono text-base font-bold tabular-nums ${
                      up
                        ? 'text-emerald-600 dark:text-[#10B981]'
                        : 'text-rose-600 dark:text-[#EF4444]'
                    }`}
                  >
                    {formatPercent(tier.avg24h)}
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${tier.color}`}
                      style={{ width: `${Math.max(tier.count > 0 ? 5 : 0, tier.sharePct)}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {formatUsd(tier.mcap, true)} · {tier.sharePct.toFixed(1)}% share
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                <span>24h Volume Concentration</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Top 5 assets capture {analytics.top5VolSharePct.toFixed(1)}% of tracked spot volume.
              </p>
            </div>
            <span className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
              {formatUsd(analytics.totalVolValid, true)}
            </span>
          </div>

          <div className="space-y-1.5">
            {analytics.top5VolCoins.map((c) => {
              const share = ((c.total_volume || 0) / analytics.totalVolValid) * 100;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectSpotSymbol?.(`${c.symbol.toUpperCase()}USDT`)}
                  className="w-full text-left flex items-center gap-2 text-[11px] group"
                >
                  <span className="w-12 font-mono font-bold uppercase text-slate-800 dark:text-slate-200 group-hover:text-[#0052FF] dark:group-hover:text-[#38BDF8] truncate">
                    {c.symbol}
                  </span>
                  <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0052FF] dark:bg-[#38BDF8]"
                      style={{ width: `${Math.max(4, Math.min(100, share * 1.4))}%` }}
                    />
                  </div>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 w-16 text-right shrink-0">
                    {share.toFixed(1)}%
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
