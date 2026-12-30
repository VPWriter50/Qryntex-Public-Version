import React, { useMemo, useState } from 'react';
import {
  CandlestickChart,
  ExternalLink,
  Flame,
  LayoutGrid,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { CHAIN_CONFIGS } from '../../data/chains';
import type { ChainKey, CoinMarketItem, OnChainStockItem } from '../../types';
import type { SpotVenueId } from '../../types/venueTerminals';
import { formatPercent, formatUsd } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { SparklineSvg } from '../Infographics';

interface CryptoHeatmapProps {
  coins: CoinMarketItem[];
  stocks?: OnChainStockItem[];
  selectedChain: ChainKey;
  onOpenBinanceTerminal?: (symbol: string) => void;
  onOpenVenueTerminal?: (venueId: SpotVenueId, asset: string) => void;
  onOpenFullHeatmap?: () => void;
  compactPreview?: boolean;
}

type HeatmapDataset = 'crypto' | 'stocks';
type SizeMetric = 'mcap' | 'volume';
type ColorMetric = '24h' | '7d';
type TopCount = 25 | 50 | 100;

interface NormalizedTileItem {
  id: string;
  symbol: string;
  name: string;
  image: string;
  rank: number | null;
  price: number;
  pct24h: number;
  pct7d: number;
  mcap: number;
  volume: number;
  sparkline: number[];
  kind: 'crypto' | 'stock';
  subtitle: string;
  buyPrimaryUrl: string;
  buyPrimaryLabel: string;
  coinbaseBuyUrl: string;
  binanceBuyUrl: string;
  robinhoodBuyUrl?: string;
  krakenBuyUrl: string;
  coingeckoUrl: string;
}

function compute7dChangePct(prices?: number[], fallbackPct = 0): number {
  if (!prices || prices.length < 2) {
    return fallbackPct;
  }
  const first = prices[0];
  const last = prices[prices.length - 1];
  if (!first || first <= 0 || !Number.isFinite(last)) {
    return fallbackPct;
  }
  return ((last - first) / first) * 100;
}

function getCryptoDirectExchangeUrls(symbol: string) {
  const sym = symbol.toUpperCase();
  return {
    binance: `https://www.binance.com/en/trade/${encodeURIComponent(sym)}_USDT?type=spot`,
    coinbase: `https://www.coinbase.com/advanced-trade/spot/${encodeURIComponent(sym)}-USD`,
    kraken: `https://pro.kraken.com/app/trade/${encodeURIComponent(sym === 'BTC' ? 'XBT' : sym)}-USD`,
    robinhood: `https://robinhood.com/crypto/${encodeURIComponent(sym)}`,
  };
}

function getTileColors(pct: number): {
  bgClass: string;
  borderClass: string;
  textClass: string;
  subTextClass: string;
} {
  if (pct >= 7) {
    return {
      bgClass: 'bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-700/95 dark:hover:bg-emerald-600',
      borderClass: 'border-emerald-500/80',
      textClass: 'text-white',
      subTextClass: 'text-emerald-50',
    };
  }
  if (pct >= 2.5) {
    return {
      bgClass: 'bg-emerald-500/90 hover:bg-emerald-500 dark:bg-emerald-800/85 dark:hover:bg-emerald-700/90',
      borderClass: 'border-emerald-400/70 dark:border-emerald-600/70',
      textClass: 'text-white',
      subTextClass: 'text-emerald-50',
    };
  }
  if (pct >= 0) {
    return {
      bgClass: 'bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950/85 dark:hover:bg-emerald-900/85',
      borderClass: 'border-emerald-300 dark:border-emerald-700/60',
      textClass: 'text-emerald-950 dark:text-emerald-100',
      subTextClass: 'text-emerald-900 dark:text-emerald-200',
    };
  }
  if (pct <= -7) {
    return {
      bgClass: 'bg-rose-600 hover:bg-rose-500 dark:bg-rose-700/95 dark:hover:bg-rose-600',
      borderClass: 'border-rose-500/80',
      textClass: 'text-white',
      subTextClass: 'text-rose-50',
    };
  }
  if (pct <= -2.5) {
    return {
      bgClass: 'bg-rose-500/90 hover:bg-rose-500 dark:bg-rose-800/85 dark:hover:bg-rose-700/90',
      borderClass: 'border-rose-400/70 dark:border-rose-600/70',
      textClass: 'text-white',
      subTextClass: 'text-rose-50',
    };
  }
  return {
    bgClass: 'bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/85 dark:hover:bg-rose-900/85',
    borderClass: 'border-rose-300 dark:border-rose-700/60',
    textClass: 'text-rose-950 dark:text-rose-100',
    subTextClass: 'text-rose-900 dark:text-rose-200',
  };
}

interface HeatmapRow {
  items: Array<{ item: NormalizedTileItem; weight: number; pct: number }>;
  heightClass: string;
}

function buildProportionalRows(
  items: Array<{ item: NormalizedTileItem; weight: number; pct: number }>,
  compactPreview: boolean
): HeatmapRow[] {
  if (items.length === 0) return [];
  if (compactPreview) {
    return [
      { items: items.slice(0, 3), heightClass: 'min-h-[136px]' },
      { items: items.slice(3, 8), heightClass: 'min-h-[112px]' },
      { items: items.slice(8, 14), heightClass: 'min-h-[98px]' },
    ].filter((r) => r.items.length > 0);
  }

  const rows: HeatmapRow[] = [];
  const slices: Array<{ count: number; heightClass: string }> = [
    { count: 2, heightClass: 'min-h-[164px]' },
    { count: 4, heightClass: 'min-h-[144px]' },
    { count: 5, heightClass: 'min-h-[124px]' },
    { count: 6, heightClass: 'min-h-[110px]' },
    { count: 8, heightClass: 'min-h-[100px]' },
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
  stocks = [],
  selectedChain,
  onOpenBinanceTerminal,
  onOpenVenueTerminal,
  onOpenFullHeatmap,
  compactPreview = false,
}) => {
  const [dataset, setDataset] = useState<HeatmapDataset>('crypto');
  const [sizeMetric, setSizeMetric] = useState<SizeMetric>('mcap');
  const [colorMetric, setColorMetric] = useState<ColorMetric>('24h');
  const [topCount, setTopCount] = useState<TopCount>(compactPreview ? 25 : 50);
  const [chainOnly, setChainOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const normalizedItems = useMemo<NormalizedTileItem[]>(() => {
    const q = search.trim().toLowerCase();

    if (dataset === 'stocks' && stocks.length > 0) {
      const list = stocks.filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.symbol.toLowerCase().includes(q) ||
          s.underlyingTicker.toLowerCase().includes(q) ||
          s.issuerPlatform.toLowerCase().includes(q)
        );
      });

      const sorted = [...list].sort((a, b) => {
        const valA = sizeMetric === 'mcap' ? a.marketCapUsd || a.volume24hUsd : a.volume24hUsd || 0;
        const valB = sizeMetric === 'mcap' ? b.marketCapUsd || b.volume24hUsd : b.volume24hUsd || 0;
        return valB - valA;
      });

      const limit = compactPreview ? 14 : topCount;
      return sorted.slice(0, limit).map((s) => ({
        id: s.id,
        symbol: s.symbol,
        name: s.companyName,
        image: s.image,
        rank: s.marketCapRank,
        price: s.priceUsd,
        pct24h: s.change24hPct,
        pct7d: compute7dChangePct(s.sparkline7d, s.change24hPct),
        mcap: s.marketCapUsd,
        volume: s.volume24hUsd,
        sparkline: s.sparkline7d,
        kind: 'stock',
        subtitle: `Tokenized Equity (not underlying $${s.underlyingTicker} share) · ${s.issuerPlatform}`,
        buyPrimaryUrl: s.coingeckoUrl,
        buyPrimaryLabel: 'Verify Token & Chain',
        coinbaseBuyUrl: '',
        binanceBuyUrl: '',
        robinhoodBuyUrl: '',
        krakenBuyUrl: '',
        coingeckoUrl: s.coingeckoUrl,
      }));
    }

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

    const limit = compactPreview ? 14 : topCount;
    return sorted.slice(0, limit).map((c) => {
      const urls = getCryptoDirectExchangeUrls(c.symbol);
      return {
        id: c.id,
        symbol: c.symbol.toUpperCase(),
        name: c.name,
        image: c.image,
        rank: c.market_cap_rank || null,
        price: c.current_price,
        pct24h: c.price_change_percentage_24h ?? 0,
        pct7d: compute7dChangePct(c.sparkline_in_7d?.price, c.price_change_percentage_24h ?? 0),
        mcap: c.market_cap,
        volume: c.total_volume,
        sparkline: c.sparkline_in_7d?.price || [],
        kind: 'crypto',
        subtitle: `Spot Market · Rank #${c.market_cap_rank || '—'}`,
        buyPrimaryUrl: urls.coinbase,
        buyPrimaryLabel: `Buy ${c.symbol.toUpperCase()}`,
        coinbaseBuyUrl: urls.coinbase,
        binanceBuyUrl: urls.binance,
        robinhoodBuyUrl: urls.robinhood,
        krakenBuyUrl: urls.kraken,
        coingeckoUrl: `https://www.coingecko.com/en/coins/${encodeURIComponent(c.id)}`,
      };
    });
  }, [dataset, stocks, coins, chainOnly, selectedChain, search, sizeMetric, topCount, compactPreview]);

  const weightedItems = useMemo(() => {
    return normalizedItems.map((item) => {
      const rawWeight =
        sizeMetric === 'mcap'
          ? Math.max(item.mcap || item.volume || 1, 1)
          : Math.max(item.volume || item.mcap || 1, 1);
      const weight = Math.pow(rawWeight, 0.42);
      const pct = colorMetric === '24h' ? item.pct24h : item.pct7d;
      return { item, weight, pct };
    });
  }, [normalizedItems, sizeMetric, colorMetric]);

  const rows = useMemo(
    () => buildProportionalRows(weightedItems, compactPreview),
    [weightedItems, compactPreview]
  );

  const summary = useMemo(() => {
    const gainers = weightedItems.filter((i) => i.pct >= 0).length;
    const losers = weightedItems.length - gainers;
    const total = Math.max(1, weightedItems.length);
    const avgPct =
      weightedItems.length > 0
        ? weightedItems.reduce((sum, i) => sum + i.pct, 0) / weightedItems.length
        : 0;
    const sortedPct = [...weightedItems].sort((a, b) => b.pct - a.pct);
    const surges5 = weightedItems.filter((i) => i.pct >= 5).length;
    const drops5 = weightedItems.filter((i) => i.pct <= -5).length;
    const topGainers = sortedPct.filter((i) => i.pct > 0).slice(0, 3);
    const topLosers = [...sortedPct].reverse().filter((i) => i.pct < 0).slice(0, 3);
    return {
      gainers,
      losers,
      advPct: Math.round((gainers / total) * 100),
      avgPct,
      surges5,
      drops5,
      topGainers,
      topLosers,
      best: sortedPct[0] || null,
      worst: sortedPct[sortedPct.length - 1] || null,
    };
  }, [weightedItems]);

  const selectedItem = useMemo(
    () => normalizedItems.find((c) => c.id === selectedId) || normalizedItems[0] || null,
    [normalizedItems, selectedId]
  );

  return (
    <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
      {/* Header & Controls */}
      <div className="p-5 border-b border-slate-200 dark:border-[#1E293B] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <LayoutGrid className="w-5 h-5 text-[#0052FF] dark:text-[#38BDF8]" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {dataset === 'stocks'
                ? `On-Chain Stocks Heatmap · Top ${normalizedItems.length} Tokenized Equities`
                : compactPreview
                ? 'Crypto Market Cap Heatmap (Top 14 Live)'
                : `Interactive Crypto Market Heatmap · Top ${normalizedItems.length} Assets`}
            </h3>
            <span className="text-xs font-mono text-teal-600 dark:text-[#14B8A6]">
              Live Market Telemetry · Direct Exchange Buy Links
            </span>
          </div>
          <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
            Block area scaled by{' '}
            <strong className="text-slate-900 dark:text-white">
              {sizeMetric === 'mcap' ? 'Market Cap' : '24h Trading Volume'}
            </strong>{' '}
            and shaded by{' '}
            <strong className="text-slate-900 dark:text-white">
              {colorMetric === '24h' ? '24h Change' : '7d Trend'}
            </strong>
            . Click any tile to view live depth or buy directly on the exchange.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {stocks.length > 0 && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => {
                  setDataset('crypto');
                  setSelectedId(null);
                }}
                className={`px-3 py-1.5 rounded-md text-[13px] font-semibold transition-colors whitespace-nowrap ${
                  dataset === 'crypto'
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Crypto Assets
              </button>
              <button
                type="button"
                onClick={() => {
                  setDataset('stocks');
                  setSelectedId(null);
                }}
                className={`px-3 py-1.5 rounded-md text-[13px] font-semibold transition-colors whitespace-nowrap ${
                  dataset === 'stocks'
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                On-Chain Stocks ({stocks.length})
              </button>
            </div>
          )}

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <button
              type="button"
              onClick={() => setSizeMetric('mcap')}
              className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
                sizeMetric === 'mcap'
                  ? 'bg-[#0052FF] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Size: MCap
            </button>
            <button
              type="button"
              onClick={() => setSizeMetric('volume')}
              className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
                sizeMetric === 'volume'
                  ? 'bg-[#0052FF] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Size: 24h Vol
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <button
              type="button"
              onClick={() => setColorMetric('24h')}
              className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
                colorMetric === '24h'
                  ? 'bg-slate-900 dark:bg-[#1E293B] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              24h %
            </button>
            <button
              type="button"
              onClick={() => setColorMetric('7d')}
              className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
                colorMetric === '7d'
                  ? 'bg-slate-900 dark:bg-[#1E293B] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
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
                    className={`px-2.5 py-1.5 rounded-md text-[13px] font-mono font-medium transition-colors whitespace-nowrap ${
                      topCount === cnt
                        ? 'bg-[#0052FF] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Top {cnt}
                  </button>
                ))}
              </div>

              {selectedChain !== 'all' && dataset === 'crypto' && (
                <button
                  type="button"
                  onClick={() => setChainOnly((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-medium transition-colors whitespace-nowrap ${
                    chainOnly
                      ? 'bg-[#0052FF] border-[#0052FF] text-white'
                      : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{CHAIN_CONFIGS[selectedChain].shortName} Only</span>
                </button>
              )}

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter tile..."
                  className="pl-9 pr-3 py-1.5 w-36 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
                />
              </div>
            </>
          )}

          {compactPreview && onOpenFullHeatmap && (
            <button
              type="button"
              onClick={onOpenFullHeatmap}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-[13px] font-semibold text-white transition-colors whitespace-nowrap"
            >
              <LayoutGrid className="w-4 h-4" />
              <span>Expand Top 100 Heatmap</span>
            </button>
          )}
        </div>
      </div>

      {/* Market Breadth & Legend Bar */}
      <div className="px-5 py-3 bg-slate-50/70 dark:bg-[#070B12] border-b border-slate-200 dark:border-[#1E293B] space-y-2.5 text-[13px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 sm:gap-5 font-mono tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-[#10B981] font-semibold">
              <TrendingUp className="w-4 h-4" />
              <span>
                {summary.gainers} Adv ({summary.advPct}%)
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-[#EF4444] font-semibold">
              <TrendingDown className="w-4 h-4" />
              <span>{summary.losers} Dec</span>
            </span>
            <span className="text-slate-600 dark:text-slate-300">
              Eq-Wt Avg:{' '}
              <strong
                className={
                  summary.avgPct >= 0
                    ? 'text-emerald-600 dark:text-[#10B981]'
                    : 'text-rose-600 dark:text-[#EF4444]'
                }
              >
                {formatPercent(summary.avgPct)}
              </strong>
            </span>
            {summary.best && (
              <span className="text-slate-600 dark:text-slate-300 hidden sm:inline">
                Leader:{' '}
                <strong className="text-emerald-600 dark:text-[#10B981]">
                  {summary.best.item.symbol} {formatPercent(summary.best.pct)}
                </strong>
              </span>
            )}
            {summary.worst && summary.worst.pct < 0 && (
              <span className="text-slate-600 dark:text-slate-300 hidden md:inline">
                Laggard:{' '}
                <strong className="text-rose-600 dark:text-[#EF4444]">
                  {summary.worst.item.symbol} {formatPercent(summary.worst.pct)}
                </strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-slate-400">
            <span className="px-2 py-0.5 rounded bg-rose-600 text-white">&le;-7%</span>
            <span className="px-2 py-0.5 rounded bg-rose-500/85 text-white">-2.5%</span>
            <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-900 dark:text-rose-200">-0.1%</span>
            <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200">+0.1%</span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/85 text-white">+2.5%</span>
            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white">&ge;+7%</span>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-[#1E293B]">
          <div
            className="h-full bg-emerald-500 dark:bg-[#10B981] transition-all"
            style={{ width: `${summary.advPct}%` }}
          />
          <div
            className="h-full bg-rose-500 dark:bg-[#EF4444] transition-all"
            style={{ width: `${Math.max(0, 100 - summary.advPct)}%` }}
          />
        </div>

        {(summary.topGainers.length > 0 || summary.topLosers.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Top Gainers:</span>
              {summary.topGainers.map((m) => (
                <button
                  key={`gain-${m.item.id}`}
                  type="button"
                  onClick={() => setSelectedId(m.item.id)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700/50 hover:border-emerald-500 font-mono tabular-nums text-emerald-700 dark:text-[#10B981] font-semibold transition-colors"
                >
                  <span>{m.item.symbol}</span>
                  <span>{formatPercent(m.pct)}</span>
                </button>
              ))}
              {summary.surges5 > 0 && (
                <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  ({summary.surges5} ≥+5%)
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Top Losers:</span>
              {summary.topLosers.map((m) => (
                <button
                  key={`loss-${m.item.id}`}
                  type="button"
                  onClick={() => setSelectedId(m.item.id)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-700/50 hover:border-rose-500 font-mono tabular-nums text-rose-700 dark:text-[#EF4444] font-semibold transition-colors"
                >
                  <span>{m.item.symbol}</span>
                  <span>{formatPercent(m.pct)}</span>
                </button>
              ))}
              {summary.drops5 > 0 && (
                <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  ({summary.drops5} ≤-5%)
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Heatmap Canvas */}
      <div className="p-3.5 md:p-4 space-y-2 bg-slate-100/60 dark:bg-[#070B12]/70">
        {rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No assets matched your heatmap filter criteria.
          </div>
        ) : (
          rows.map((row, rowIdx) => {
            const totalRowWeight = row.items.reduce((acc, item) => acc + item.weight, 0) || 1;
            return (
              <div
                key={`heatmap-row-${rowIdx}`}
                className={`flex flex-wrap sm:flex-nowrap gap-2 ${row.heightClass}`}
              >
                {row.items.map(({ item, weight, pct }) => {
                  const sharePct = Math.max(10, (weight / totalRowWeight) * 100);
                  const palette = getTileColors(pct);
                  const isSelected = selectedItem?.id === item.id;
                  const isLarge = rowIdx <= 1 && sharePct >= 18;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      style={{
                        flexGrow: weight,
                        flexBasis: `${Math.min(48, Math.max(12, sharePct)).toFixed(1)}%`,
                      }}
                      title={`${item.name} (${item.symbol}): ${formatUsd(item.price)} · ${formatPercent(pct)} · MCap ${formatUsd(item.mcap, true)}`}
                      className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between min-w-[96px] overflow-hidden cursor-pointer ${palette.bgClass} ${palette.borderClass} ${
                        isSelected
                          ? 'ring-2 ring-[#0052FF] dark:ring-[#38BDF8] ring-offset-1 dark:ring-offset-[#070B12]'
                          : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {item.image && (isLarge || rowIdx === 0) && (
                            <img
                              src={item.image}
                              alt={item.symbol}
                              referrerPolicy="no-referrer"
                              className="w-5 h-5 rounded-full shrink-0 bg-white/90"
                            />
                          )}
                          <span
                            className={`font-bold font-mono uppercase truncate ${
                              isLarge ? 'text-base md:text-lg' : 'text-sm'
                            } ${palette.textClass}`}
                          >
                            {item.symbol}
                          </span>
                        </div>
                        <span className={`text-xs font-mono opacity-85 shrink-0 ${palette.subTextClass}`}>
                          {item.rank ? `#${item.rank}` : item.kind === 'stock' ? 'RWA' : '—'}
                        </span>
                      </div>

                      <div className="mt-1.5 space-y-0.5">
                        <div
                          className={`font-mono tabular-nums font-bold ${
                            isLarge ? 'text-base md:text-lg' : 'text-sm'
                          } ${palette.textClass}`}
                        >
                          {formatPercent(pct)}
                        </div>
                        <div className={`text-xs font-mono tabular-nums truncate ${palette.subTextClass}`}>
                          {formatUsd(item.price)} ·{' '}
                          {sizeMetric === 'mcap'
                            ? formatUsd(item.mcap || item.volume, true)
                            : formatUsd(item.volume, true)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })
        )}
      </div>

      {/* Selected Asset Inspector Strip + Direct Buy Actions */}
      {selectedItem && (
        <div className="p-5 border-t border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-3">
              {selectedItem.image && (
                <img
                  src={selectedItem.image}
                  alt={selectedItem.name}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full bg-slate-100 dark:bg-[#1E293B]"
                />
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-slate-900 dark:text-white">
                    {selectedItem.name}
                  </span>
                  <span className="text-xs font-mono uppercase text-slate-500 dark:text-slate-400">
                    {selectedItem.symbol} · {selectedItem.subtitle}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] font-mono tabular-nums mt-1">
                  <span className="text-slate-900 dark:text-white font-bold">
                    {formatUsd(selectedItem.price)}
                  </span>
                  <span
                    className={
                      selectedItem.pct24h >= 0
                        ? 'text-emerald-600 dark:text-[#10B981] font-semibold'
                        : 'text-rose-600 dark:text-[#EF4444] font-semibold'
                    }
                  >
                    24h: {formatPercent(selectedItem.pct24h)}
                  </span>
                  <span
                    className={
                      selectedItem.pct7d >= 0
                        ? 'text-emerald-600 dark:text-[#10B981]'
                        : 'text-rose-600 dark:text-[#EF4444]'
                    }
                  >
                    7d: {formatPercent(selectedItem.pct7d)}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">
                    MCap: {selectedItem.mcap > 0 ? formatUsd(selectedItem.mcap, true) : '—'}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">
                    24h Vol: {formatUsd(selectedItem.volume, true)}
                  </span>
                </div>
              </div>
            </div>

            {selectedItem.sparkline.length > 2 && (
              <div className="hidden sm:block">
                <SparklineSvg
                  prices={selectedItem.sparkline}
                  positive={selectedItem.pct7d >= 0}
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedItem.kind === 'stock' ? (
              <a
                href={sanitizeExternalUrl(selectedItem.coingeckoUrl)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => openExternalUrl(e, selectedItem.coingeckoUrl)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                <span>Verify Token, Chain &amp; Venues (CoinGecko)</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            ) : (
              <>
                <a
                  href={sanitizeExternalUrl(selectedItem.coinbaseBuyUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, selectedItem.coinbaseBuyUrl)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Buy on Coinbase</span>
                  <ExternalLink className="w-3 h-3" />
                </a>

                <a
                  href={sanitizeExternalUrl(selectedItem.binanceBuyUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, selectedItem.binanceBuyUrl)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-[#F59E0B] hover:opacity-90 text-xs font-semibold text-white dark:text-slate-950 transition-opacity whitespace-nowrap"
                >
                  <span>Buy on Binance</span>
                  <ExternalLink className="w-3 h-3" />
                </a>

                {selectedItem.robinhoodBuyUrl && (
                  <a
                    href={sanitizeExternalUrl(selectedItem.robinhoodBuyUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, selectedItem.robinhoodBuyUrl!)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <span>Buy on Robinhood</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}

                <a
                  href={sanitizeExternalUrl(selectedItem.krakenBuyUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, selectedItem.krakenBuyUrl)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  <span>Kraken</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </>
            )}

            {selectedItem.kind === 'crypto' && onOpenBinanceTerminal && (
              <button
                type="button"
                onClick={() => onOpenBinanceTerminal(`${selectedItem.symbol}USDT`)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] hover:text-white border border-[#0052FF]/30 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <CandlestickChart className="w-3.5 h-3.5" />
                <span>Binance Depth</span>
              </button>
            )}

            {selectedItem.kind === 'crypto' && onOpenVenueTerminal && (
              <button
                type="button"
                onClick={() => onOpenVenueTerminal('coinbase', selectedItem.symbol)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <Flame className="w-3.5 h-3.5 text-[#0052FF]" />
                <span>Chart</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
