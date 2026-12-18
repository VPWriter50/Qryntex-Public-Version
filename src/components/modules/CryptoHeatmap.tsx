import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CandlestickChart,
  ExternalLink,
  Flame,
  LayoutGrid,
  Search,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { CHAIN_CONFIGS } from '../../data/chains';
import type { ChainKey, CoinMarketItem } from '../../types';
import type { SpotVenueId } from '../../types/venueTerminals';
import { formatPercent, formatUsd } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { SparklineSvg } from '../Infographics';

interface CryptoHeatmapProps {
  coins: CoinMarketItem[];
  selectedChain: ChainKey;
  onOpenBinanceTerminal?: (symbol: string) => void;
  onOpenVenueTerminal?: (venueId: SpotVenueId, asset: string) => void;
  onOpenFullHeatmap?: () => void;
  compactPreview?: boolean;
}

type SizeMetric = 'mcap' | 'volume';
type ColorMetric = '24h' | '7d';
type TopCount = 25 | 50 | 100;

function compute7dChangePct(coin: CoinMarketItem): number {
  const prices = coin.sparkline_in_7d?.price;
  if (!prices || prices.length < 2) {
    return coin.price_change_percentage_24h ?? 0;
  }
  const first = prices[0];
  const last = prices[prices.length - 1];
  if (!first || first <= 0 || !Number.isFinite(last)) {
    return coin.price_change_percentage_24h ?? 0;
  }
  return ((last - first) / first) * 100;
}

function getTileColors(pct: number): {
  bgClass: string;
  borderClass: string;
  textClass: string;
  subTextClass: string;
} {
  if (pct >= 7) {
    return {
      bgClass: 'bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-700/90 dark:hover:bg-emerald-600',
      borderClass: 'border-emerald-500/70',
      textClass: 'text-white',
      subTextClass: 'text-emerald-50',
    };
  }
  if (pct >= 2.5) {
    return {
      bgClass: 'bg-emerald-500/90 hover:bg-emerald-500 dark:bg-emerald-800/80 dark:hover:bg-emerald-700/90',
      borderClass: 'border-emerald-400/60 dark:border-emerald-600/70',
      textClass: 'text-white',
      subTextClass: 'text-emerald-50',
    };
  }
  if (pct >= 0) {
    return {
      bgClass: 'bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950/80 dark:hover:bg-emerald-900/80',
      borderClass: 'border-emerald-300 dark:border-emerald-700/60',
      textClass: 'text-emerald-950 dark:text-emerald-100',
      subTextClass: 'text-emerald-800 dark:text-emerald-300',
    };
  }
  if (pct <= -7) {
    return {
      bgClass: 'bg-rose-600 hover:bg-rose-500 dark:bg-rose-700/90 dark:hover:bg-rose-600',
      borderClass: 'border-rose-500/70',
      textClass: 'text-white',
      subTextClass: 'text-rose-50',
    };
  }
  if (pct <= -2.5) {
    return {
      bgClass: 'bg-rose-500/90 hover:bg-rose-500 dark:bg-rose-800/80 dark:hover:bg-rose-700/90',
      borderClass: 'border-rose-400/60 dark:border-rose-600/70',
      textClass: 'text-white',
      subTextClass: 'text-rose-50',
    };
  }
  return {
    bgClass: 'bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/80 dark:hover:bg-rose-900/80',
    borderClass: 'border-rose-300 dark:border-rose-700/60',
    textClass: 'text-rose-950 dark:text-rose-100',
    subTextClass: 'text-rose-800 dark:text-rose-300',
  };
}

interface HeatmapRow {
  items: Array<{ coin: CoinMarketItem; weight: number; pct: number }>;
  heightClass: string;
}

function buildProportionalRows(
  items: Array<{ coin: CoinMarketItem; weight: number; pct: number }>,
  compactPreview: boolean
): HeatmapRow[] {
  if (items.length === 0) return [];
  if (compactPreview) {
    return [
      { items: items.slice(0, 3), heightClass: 'min-h-[120px]' },
      { items: items.slice(3, 8), heightClass: 'min-h-[96px]' },
      { items: items.slice(8, 16), heightClass: 'min-h-[82px]' },
    ].filter((r) => r.items.length > 0);
  }

  const rows: HeatmapRow[] = [];
  const slices: Array<{ count: number; heightClass: string }> = [
    { count: 2, heightClass: 'min-h-[152px]' },
    { count: 4, heightClass: 'min-h-[132px]' },
    { count: 6, heightClass: 'min-h-[112px]' },
    { count: 8, heightClass: 'min-h-[96px]' },
    { count: 10, heightClass: 'min-h-[84px]' },
  ];

  let cursor = 0;
  let sliceIdx = 0;
  while (cursor < items.length) {
    const spec = slices[Math.min(sliceIdx, slices.length - 1)];
    const chunk = items.slice(cursor, cursor + spec.count);
    rows.push({ items: chunk, heightClass: spec.heightClass });
    cursor += chunk.length;
    sliceIdx += 1;
  }
  return rows;
}

export const CryptoHeatmap: React.FC<CryptoHeatmapProps> = ({
  coins,
  selectedChain,
  onOpenBinanceTerminal,
  onOpenVenueTerminal,
  onOpenFullHeatmap,
  compactPreview = false,
}) => {
  const [sizeMetric, setSizeMetric] = useState<SizeMetric>('mcap');
  const [colorMetric, setColorMetric] = useState<ColorMetric>('24h');
  const [topCount, setTopCount] = useState<TopCount>(compactPreview ? 25 : 50);
  const [chainOnly, setChainOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCoinId, setSelectedCoinId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = coins.filter((c) => {
      if (chainOnly && selectedChain !== 'all' && !c.chains?.includes(selectedChain)) {
        return false;
      }
      if (q && !c.name.toLowerCase().includes(q) && !c.symbol.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const sorted = [...list].sort((a, b) => {
      const valA = sizeMetric === 'mcap' ? a.market_cap || 0 : a.total_volume || 0;
      const valB = sizeMetric === 'mcap' ? b.market_cap || 0 : b.total_volume || 0;
      return valB - valA;
    });

    const limit = compactPreview ? 16 : topCount;
    return sorted.slice(0, limit);
  }, [coins, chainOnly, selectedChain, search, sizeMetric, topCount, compactPreview]);

  const weightedItems = useMemo(() => {
    return filtered.map((coin) => {
      const rawWeight =
        sizeMetric === 'mcap'
          ? Math.max(coin.market_cap || 1, 1)
          : Math.max(coin.total_volume || 1, 1);
      // Use dampened power scaling so mega-caps stay dominant without hiding mid-caps completely
      const weight = Math.pow(rawWeight, 0.42);
      const pct =
        colorMetric === '24h'
          ? coin.price_change_percentage_24h ?? 0
          : compute7dChangePct(coin);
      return { coin, weight, pct };
    });
  }, [filtered, sizeMetric, colorMetric]);

  const rows = useMemo(
    () => buildProportionalRows(weightedItems, compactPreview),
    [weightedItems, compactPreview]
  );

  const summary = useMemo(() => {
    const gainers = weightedItems.filter((i) => i.pct >= 0).length;
    const losers = weightedItems.length - gainers;
    const sortedPct = [...weightedItems].sort((a, b) => b.pct - a.pct);
    return {
      gainers,
      losers,
      best: sortedPct[0] || null,
      worst: sortedPct[sortedPct.length - 1] || null,
    };
  }, [weightedItems]);

  const selectedCoin = useMemo(
    () => filtered.find((c) => c.id === selectedCoinId) || filtered[0] || null,
    [filtered, selectedCoinId]
  );

  const selected7dPct = selectedCoin ? compute7dChangePct(selectedCoin) : 0;

  return (
    <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
      {/* Header & Controls */}
      <div className="p-4 md:p-5 border-b border-slate-200 dark:border-[#1E293B] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {compactPreview
                ? 'Crypto Market Cap Heatmap (Top 16 Live)'
                : `Interactive Crypto Market Heatmap · Top ${filtered.length} Assets`}
            </h3>
            <span className="text-[11px] font-mono text-teal-600 dark:text-[#14B8A6]">
              Free CoinGecko Spot Data · Zero Paywall
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Proportional block sizing by{' '}
            <strong className="text-slate-900 dark:text-slate-200">
              {sizeMetric === 'mcap' ? 'Market Cap' : '24h Trading Volume'}
            </strong>{' '}
            colored by{' '}
            <strong className="text-slate-900 dark:text-slate-200">
              {colorMetric === '24h' ? '24h Price Change' : '7d Trend'}
            </strong>
            . Click any tile to inspect or open live exchange depth.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <button
              type="button"
              onClick={() => setSizeMetric('mcap')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                sizeMetric === 'mcap'
                  ? 'bg-[#0052FF] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Size: MCap
            </button>
            <button
              type="button"
              onClick={() => setSizeMetric('volume')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                sizeMetric === 'volume'
                  ? 'bg-[#0052FF] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Size: 24h Vol
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <button
              type="button"
              onClick={() => setColorMetric('24h')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                colorMetric === '24h'
                  ? 'bg-slate-900 dark:bg-[#1E293B] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              24h %
            </button>
            <button
              type="button"
              onClick={() => setColorMetric('7d')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                colorMetric === '7d'
                  ? 'bg-slate-900 dark:bg-[#1E293B] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              7d %
            </button>
          </div>

          {!compactPreview && (
            <>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                {([25, 50, 100] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setTopCount(cnt)}
                    className={`px-2 py-1 rounded-md text-xs font-mono font-medium transition-colors whitespace-nowrap ${
                      topCount === cnt
                        ? 'bg-[#0052FF] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Top {cnt}
                  </button>
                ))}
              </div>

              {selectedChain !== 'all' && (
                <button
                  type="button"
                  onClick={() => setChainOnly((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    chainOnly
                      ? 'bg-[#0052FF] border-[#0052FF] text-white'
                      : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>{CHAIN_CONFIGS[selectedChain].shortName} Only</span>
                </button>
              )}

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter tile..."
                  className="pl-8 pr-3 py-1.5 w-32 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
                />
              </div>
            </>
          )}

          {compactPreview && onOpenFullHeatmap && (
            <button
              type="button"
              onClick={onOpenFullHeatmap}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Expand Top 100 Heatmap</span>
            </button>
          )}
        </div>
      </div>

      {/* Market Breadth & Legend Bar */}
      <div className="px-4 md:px-5 py-2.5 bg-slate-50/70 dark:bg-[#070B12] border-b border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-[#10B981] font-semibold">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{summary.gainers} Advancing</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-[#EF4444] font-semibold">
            <TrendingDown className="w-3.5 h-3.5" />
            <span>{summary.losers} Declining</span>
          </span>
          {summary.best && (
            <span className="text-slate-600 dark:text-slate-300 hidden sm:inline">
              Leader:{' '}
              <strong className="text-emerald-600 dark:text-[#10B981]">
                {summary.best.coin.symbol.toUpperCase()} {formatPercent(summary.best.pct)}
              </strong>
            </span>
          )}
          {summary.worst && summary.worst.pct < 0 && (
            <span className="text-slate-600 dark:text-slate-300 hidden md:inline">
              Laggard:{' '}
              <strong className="text-rose-600 dark:text-[#EF4444]">
                {summary.worst.coin.symbol.toUpperCase()} {formatPercent(summary.worst.pct)}
              </strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
          <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white">&le;-7%</span>
          <span className="px-1.5 py-0.5 rounded bg-rose-500/85 text-white">-2.5%</span>
          <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-900 dark:text-rose-200">-0.1%</span>
          <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200">+0.1%</span>
          <span className="px-1.5 py-0.5 rounded bg-emerald-500/85 text-white">+2.5%</span>
          <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white">&ge;+7%</span>
        </div>
      </div>

      {/* Heatmap Canvas */}
      <div className="p-3 md:p-4 space-y-1.5 bg-slate-100/60 dark:bg-[#070B12]/70">
        {rows.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
            No assets matched your heatmap filter criteria.
          </div>
        ) : (
          rows.map((row, rowIdx) => {
            const totalRowWeight = row.items.reduce((acc, item) => acc + item.weight, 0) || 1;
            return (
              <div
                key={`heatmap-row-${rowIdx}`}
                className={`flex flex-wrap sm:flex-nowrap gap-1.5 ${row.heightClass}`}
              >
                {row.items.map(({ coin, weight, pct }) => {
                  const sharePct = Math.max(8, (weight / totalRowWeight) * 100);
                  const palette = getTileColors(pct);
                  const isSelected = selectedCoin?.id === coin.id;
                  const isLarge = rowIdx <= 1 && sharePct >= 18;
                  return (
                    <button
                      key={coin.id}
                      type="button"
                      onClick={() => setSelectedCoinId(coin.id)}
                      style={{ flexGrow: weight, flexBasis: `${Math.min(48, Math.max(11, sharePct)).toFixed(1)}%` }}
                      title={`${coin.name} (${coin.symbol.toUpperCase()}): ${formatUsd(coin.current_price)} · ${formatPercent(pct)} · MCap ${formatUsd(coin.market_cap, true)}`}
                      className={`p-2.5 rounded-lg border text-left transition-all flex flex-col justify-between min-w-[84px] overflow-hidden cursor-pointer ${palette.bgClass} ${palette.borderClass} ${
                        isSelected ? 'ring-2 ring-[#0052FF] dark:ring-[#38BDF8] ring-offset-1 dark:ring-offset-[#070B12]' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5 w-full">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {coin.image && (isLarge || rowIdx === 0) && (
                            <img
                              src={coin.image}
                              alt={coin.symbol}
                              referrerPolicy="no-referrer"
                              className="w-4 h-4 rounded-full shrink-0 bg-white/80"
                            />
                          )}
                          <span
                            className={`font-bold font-mono uppercase truncate ${
                              isLarge ? 'text-sm md:text-base' : 'text-xs'
                            } ${palette.textClass}`}
                          >
                            {coin.symbol}
                          </span>
                        </div>
                        <span className={`text-[10px] font-mono opacity-75 shrink-0 ${palette.subTextClass}`}>
                          #{coin.market_cap_rank || '—'}
                        </span>
                      </div>

                      <div className="mt-1 space-y-0.5">
                        <div
                          className={`font-mono tabular-nums font-bold ${
                            isLarge ? 'text-sm md:text-base' : 'text-xs'
                          } ${palette.textClass}`}
                        >
                          {formatPercent(pct)}
                        </div>
                        {(isLarge || !compactPreview) && (
                          <div className={`text-[10px] font-mono tabular-nums truncate ${palette.subTextClass}`}>
                            {formatUsd(coin.current_price)} · {sizeMetric === 'mcap' ? formatUsd(coin.market_cap, true) : formatUsd(coin.total_volume, true)}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })
        )}
      </div>

      {/* Selected Asset Inspector Strip */}
      {selectedCoin && (
        <div className="p-4 border-t border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5">
              {selectedCoin.image && (
                <img
                  src={selectedCoin.image}
                  alt={selectedCoin.name}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#1E293B]"
                />
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {selectedCoin.name}
                  </span>
                  <span className="text-xs font-mono uppercase text-slate-500 dark:text-slate-400">
                    {selectedCoin.symbol} · #{selectedCoin.market_cap_rank || '—'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums mt-0.5">
                  <span className="text-slate-900 dark:text-white font-semibold">
                    {formatUsd(selectedCoin.current_price)}
                  </span>
                  <span
                    className={
                      (selectedCoin.price_change_percentage_24h ?? 0) >= 0
                        ? 'text-emerald-600 dark:text-[#10B981]'
                        : 'text-rose-600 dark:text-[#EF4444]'
                    }
                  >
                    24h: {formatPercent(selectedCoin.price_change_percentage_24h ?? 0)}
                  </span>
                  <span
                    className={
                      selected7dPct >= 0
                        ? 'text-emerald-600 dark:text-[#10B981]'
                        : 'text-rose-600 dark:text-[#EF4444]'
                    }
                  >
                    7d: {formatPercent(selected7dPct)}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">
                    MCap: {formatUsd(selectedCoin.market_cap, true)}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">
                    24h Vol: {formatUsd(selectedCoin.total_volume, true)}
                  </span>
                </div>
              </div>
            </div>

            {selectedCoin.sparkline_in_7d?.price && selectedCoin.sparkline_in_7d.price.length > 2 && (
              <div className="hidden sm:block">
                <SparklineSvg
                  prices={selectedCoin.sparkline_in_7d.price}
                  positive={selected7dPct >= 0}
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onOpenBinanceTerminal && (
              <button
                type="button"
                onClick={() => onOpenBinanceTerminal(`${selectedCoin.symbol.toUpperCase()}USDT`)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] hover:text-white border border-[#0052FF]/30 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <CandlestickChart className="w-3.5 h-3.5" />
                <span>Binance</span>
              </button>
            )}
            {onOpenVenueTerminal && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenVenueTerminal('coinbase', selectedCoin.symbol.toUpperCase())}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  <Flame className="w-3 h-3 text-[#0052FF]" />
                  <span>Coinbase</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenVenueTerminal('kraken', selectedCoin.symbol.toUpperCase())}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  <span>Kraken</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenVenueTerminal('bybit', selectedCoin.symbol.toUpperCase())}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  <span>Bybit</span>
                </button>
              </>
            )}
            <a
              href={sanitizeExternalUrl(`https://www.coingecko.com/en/coins/${encodeURIComponent(selectedCoin.id)}`)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) =>
                openExternalUrl(
                  e,
                  `https://www.coingecko.com/en/coins/${encodeURIComponent(selectedCoin.id)}`
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] whitespace-nowrap"
            >
              <span>CoinGecko</span>
              <ExternalLink className="w-3 h-3" />
              <ArrowUpRight className="w-3 h-3 hidden" />
            </a>
          </div>
        </div>
      )}
    </section>
  );
};
