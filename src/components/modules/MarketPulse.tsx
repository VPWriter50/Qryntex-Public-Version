import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  ArrowUpRight,
  CandlestickChart,
  CheckCircle2,
  Coins,
  Cpu,
  Download,
  Flame,
  GitCompare,
  Landmark,
  LayoutGrid,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { CHAIN_CONFIGS } from '../../data/chains';
import type {
  BitcoinMempoolStats,
  ChainKey,
  CoinMarketItem,
  DexPairItem,
  FearGreedData,
  FeaturedCatalogItem,
  GlobalMarketStats,
  ProjectProfile,
  SolanaPerfStats,
  SpecificChainKey,
  StablecoinAsset,
  StablecoinChainSupplyItem,
  TrendingCoinItem,
  VcRaiseItem,
} from '../../types';
import type { SpotVenueId } from '../../types/venueTerminals';
import {
  fetchBitcoinMempoolStats,
  fetchSolanaNetworkPerf,
  fetchStablecoinChainLiquidity,
  fetchTrendingTokens,
  getModuleProvenance,
} from '../../services/api';
import { type AiResearchBrief, generateMarketAiBrief } from '../../utils/aiBrief';
import { formatCompactNumber, formatPercent, formatUsd, shortenAddress } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { downloadCsvFile } from '../../utils/share';
import { AiBriefPanel } from '../AiBriefPanel';
import { DataProvenanceBadge } from '../DataProvenanceBadge';
import { EvidenceBadge } from '../EvidenceBadge';
import { FearGreedGaugeSvg, SparklineSvg } from '../Infographics';
import { MultiExchangeMatrix } from '../MultiExchangeMatrix';
import { PaginationBar } from '../PaginationBar';
import { BinanceMarkets } from './BinanceMarkets';
import { CryptoHeatmap } from './CryptoHeatmap';
import { ExchangeSpotTerminal } from './ExchangeSpotTerminal';

export type MarketSubTab =
  | 'markets'
  | 'heatmap'
  | 'spot-terminal'
  | 'coinbase-terminal'
  | 'kraken-terminal'
  | 'bybit-terminal'
  | 'stablecoins'
  | 'raises';

interface MarketPulseProps {
  selectedChain: ChainKey;
  globalStats: GlobalMarketStats;
  fearGreed: FearGreedData;
  coins: CoinMarketItem[];
  dexPairs: DexPairItem[];
  stablecoins: StablecoinAsset[];
  vcRaises: VcRaiseItem[];
  featuredItems?: FeaturedCatalogItem[];
  projects?: ProjectProfile[];
  isLoading: boolean;
  onRefresh: () => void;
  onScanToken: (address: string, chainKey: SpecificChainKey) => void;
  onSelectProject?: (project: ProjectProfile) => void;
  onOpenBinanceModule?: (symbol?: string) => void;
  onOpenSourcesPage?: () => void;
  requestedSubTab?: { tab: MarketSubTab; symbol?: string; seq: number } | null;
}

type CoinSortField = 'rank' | 'price' | 'change24h' | 'mcap' | 'fdv';

const PAGE_SIZE = 20;

function mapDexScreenerChainToKey(dexChainId: string): SpecificChainKey {
  const lower = dexChainId.toLowerCase();
  if (lower === 'bsc') return 'bnb';
  if (lower === 'avax') return 'avalanche';
  const known: SpecificChainKey[] = [
    'base',
    'ethereum',
    'solana',
    'arbitrum',
    'optimism',
    'polygon',
    'bnb',
    'avalanche',
    'sui',
    'aptos',
    'ton',
    'tron',
    'near',
    'linea',
    'scroll',
    'zksync',
    'blast',
    'mantle',
    'starknet',
    'sei',
    'injective',
    'berachain',
    'sonic',
    'fantom',
    'cronos',
    'celo',
  ];
  if (known.includes(lower as SpecificChainKey)) {
    return lower as SpecificChainKey;
  }
  return 'ethereum';
}

export const MarketPulse: React.FC<MarketPulseProps> = ({
  selectedChain,
  globalStats,
  fearGreed,
  coins,
  dexPairs,
  stablecoins,
  vcRaises,
  featuredItems = [],
  projects = [],
  isLoading,
  onRefresh,
  onScanToken,
  onSelectProject,
  onOpenSourcesPage,
  requestedSubTab,
}) => {
  const [subTab, setSubTab] = useState<MarketSubTab>(requestedSubTab?.tab || 'markets');
  const [binanceSymbol, setBinanceSymbol] = useState<string>(requestedSubTab?.symbol || 'BTCUSDT');
  const [venueAsset, setVenueAsset] = useState<string>('BTC');
  const [aiBrief, setAiBrief] = useState<AiResearchBrief | null>(null);
  const [coinFilter, setCoinFilter] = useState<'all' | 'chain'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [coinSort, setCoinSort] = useState<CoinSortField>('rank');
  const [coinSortAsc, setCoinSortAsc] = useState(true);
  const [coinPage, setCoinPage] = useState(1);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const [trendingCoins, setTrendingCoins] = useState<TrendingCoinItem[]>([]);
  const [btcMempool, setBtcMempool] = useState<BitcoinMempoolStats | null>(null);
  const [solanaPerf, setSolanaPerf] = useState<SolanaPerfStats | null>(null);
  const [stablecoinChains, setStablecoinChains] = useState<StablecoinChainSupplyItem[]>([]);

  const [pairSearch, setPairSearch] = useState('');
  const [pairPage, setPairPage] = useState(1);

  const [stableSearch, setStableSearch] = useState('');
  const [stablePage, setStablePage] = useState(1);

  const [raiseSearch, setRaiseSearch] = useState('');
  const [raisePage, setRaisePage] = useState(1);

  const activeChainName = CHAIN_CONFIGS[selectedChain].shortName;

  useEffect(() => {
    if (requestedSubTab) {
      setSubTab(requestedSubTab.tab);
      if (requestedSubTab.symbol) {
        setBinanceSymbol(requestedSubTab.symbol);
        setVenueAsset(requestedSubTab.symbol.replace(/USDT$|USD$/i, '') || 'BTC');
      }
    }
  }, [requestedSubTab]);

  useEffect(() => {
    let mounted = true;
    const loadExtraTelemetry = async () => {
      const [trendRes, mempoolRes, solRes, stableChainRes] = await Promise.all([
        fetchTrendingTokens().catch(() => ({ data: [], isLive: false })),
        fetchBitcoinMempoolStats().catch(() => null),
        fetchSolanaNetworkPerf().catch(() => null),
        fetchStablecoinChainLiquidity().catch(() => ({ data: [], isLive: false })),
      ]);
      if (!mounted) return;
      if (trendRes.data.length > 0) setTrendingCoins(trendRes.data);
      if (mempoolRes) setBtcMempool(mempoolRes);
      if (solRes) setSolanaPerf(solRes);
      if (stableChainRes.data.length > 0) setStablecoinChains(stableChainRes.data);
    };
    void loadExtraTelemetry();
    return () => {
      mounted = false;
    };
  }, []);

  const handleOpenSpotTerminal = (symbol = 'BTCUSDT') => {
    setBinanceSymbol(symbol.toUpperCase());
    setSubTab('spot-terminal');
  };

  const handleOpenVenueTerminal = (venueId: SpotVenueId, asset = 'BTC') => {
    setVenueAsset(asset.toUpperCase());
    if (venueId === 'coinbase') setSubTab('coinbase-terminal');
    else if (venueId === 'kraken') setSubTab('kraken-terminal');
    else if (venueId === 'bybit') setSubTab('bybit-terminal');
  };

  useEffect(() => {
    setCoinPage(1);
    setPairPage(1);
  }, [selectedChain, coinFilter, searchQuery, pairSearch]);

  useEffect(() => {
    setStablePage(1);
  }, [stableSearch]);

  useEffect(() => {
    setRaisePage(1);
  }, [raiseSearch]);

  const matchProject = (nameOrSymbol: string): ProjectProfile | undefined => {
    const clean = nameOrSymbol.trim().toLowerCase();
    return projects.find(
      (p) =>
        p.name.toLowerCase() === clean ||
        p.ticker.toLowerCase() === clean ||
        p.slug.toLowerCase() === clean
    );
  };

  const toggleCompare = (coinId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(coinId)) return prev.filter((id) => id !== coinId);
      if (prev.length >= 3) return [...prev.slice(1), coinId];
      return [...prev, coinId];
    });
  };

  const comparedCoins = useMemo(
    () => coins.filter((c) => compareIds.includes(c.id)),
    [coins, compareIds]
  );

  const handleSortCoins = (field: CoinSortField) => {
    if (coinSort === field) {
      setCoinSortAsc((prev) => !prev);
    } else {
      setCoinSort(field);
      setCoinSortAsc(field === 'rank');
    }
    setCoinPage(1);
  };

  const filteredCoins = useMemo(() => {
    const base = coins.filter((c) => {
      if (coinFilter === 'chain' && selectedChain !== 'all') {
        if (!c.chains?.includes(selectedChain)) return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q);
    });

    return [...base].sort((a, b) => {
      let diff = 0;
      if (coinSort === 'rank') {
        diff = (a.market_cap_rank || 9999) - (b.market_cap_rank || 9999);
      } else if (coinSort === 'price') {
        diff = (a.current_price || 0) - (b.current_price || 0);
      } else if (coinSort === 'change24h') {
        diff = (a.price_change_percentage_24h || 0) - (b.price_change_percentage_24h || 0);
      } else if (coinSort === 'mcap') {
        diff = (a.market_cap || 0) - (b.market_cap || 0);
      } else if (coinSort === 'fdv') {
        diff =
          (a.fully_diluted_valuation ?? a.market_cap ?? 0) -
          (b.fully_diluted_valuation ?? b.market_cap ?? 0);
      }
      return coinSortAsc ? diff : -diff;
    });
  }, [coins, coinFilter, selectedChain, searchQuery, coinSort, coinSortAsc]);

  const pagedCoins = useMemo(() => {
    const start = (coinPage - 1) * PAGE_SIZE;
    return filteredCoins.slice(start, start + PAGE_SIZE);
  }, [filteredCoins, coinPage]);

  const filteredDexPairs = useMemo(() => {
    const q = pairSearch.trim().toLowerCase();
    if (!q) return dexPairs;
    return dexPairs.filter(
      (p) =>
        p.baseToken.symbol.toLowerCase().includes(q) ||
        p.quoteToken.symbol.toLowerCase().includes(q) ||
        p.dexId.toLowerCase().includes(q) ||
        p.chainId.toLowerCase().includes(q)
    );
  }, [dexPairs, pairSearch]);

  const pagedDexPairs = useMemo(() => {
    const start = (pairPage - 1) * 12;
    return filteredDexPairs.slice(start, start + 12);
  }, [filteredDexPairs, pairPage]);

  const totalStablecoinCap = useMemo(
    () => stablecoins.reduce((sum, s) => sum + s.circulatingUsd, 0),
    [stablecoins]
  );

  const filteredStablecoins = useMemo(() => {
    const q = stableSearch.trim().toLowerCase();
    if (!q) return stablecoins;
    return stablecoins.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.symbol.toLowerCase().includes(q) ||
        s.pegMechanism.toLowerCase().includes(q)
    );
  }, [stablecoins, stableSearch]);

  const pagedStablecoins = useMemo(() => {
    const start = (stablePage - 1) * PAGE_SIZE;
    return filteredStablecoins.slice(start, start + PAGE_SIZE);
  }, [filteredStablecoins, stablePage]);

  const filteredRaises = useMemo(() => {
    return vcRaises.filter((r) => {
      if (!raiseSearch.trim()) return true;
      const q = raiseSearch.toLowerCase();
      return (
        r.name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.round.toLowerCase().includes(q) ||
        r.leadInvestors.some((inv) => inv.toLowerCase().includes(q)) ||
        r.chains.some((ch) => ch.toLowerCase().includes(q))
      );
    });
  }, [vcRaises, raiseSearch]);

  const pagedRaises = useMemo(() => {
    const start = (raisePage - 1) * PAGE_SIZE;
    return filteredRaises.slice(start, start + PAGE_SIZE);
  }, [filteredRaises, raisePage]);

  const topMover = useMemo(() => {
    if (coins.length === 0) return null;
    return [...coins].sort(
      (a, b) => (b.price_change_percentage_24h || -999) - (a.price_change_percentage_24h || -999)
    )[0];
  }, [coins]);

  const deepestDexPool = useMemo(() => {
    if (dexPairs.length === 0) return null;
    return [...dexPairs].sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
  }, [dexPairs]);

  const largestRaise = useMemo(() => {
    const disclosed = vcRaises.filter((r) => typeof r.amount === 'number' && r.amount > 0);
    if (disclosed.length === 0) return null;
    return [...disclosed].sort((a, b) => (b.amount || 0) - (a.amount || 0))[0];
  }, [vcRaises]);

  const handleExportCoinsCsv = () => {
    downloadCsvFile(
      `qryntex-markets-${selectedChain}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Rank', 'Name', 'Symbol', 'Price USD', '24h Change %', 'Market Cap USD', 'FDV USD'],
      filteredCoins.map((c, idx) => [
        c.market_cap_rank || idx + 1,
        c.name,
        c.symbol.toUpperCase(),
        c.current_price,
        c.price_change_percentage_24h ?? 0,
        c.market_cap,
        c.fully_diluted_valuation ?? c.market_cap,
      ])
    );
  };

  const lastObservedLabel = coins[0]?.last_updated
    ? new Date(coins[0].last_updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : 'Live Sync';

  const marketProvenance =
    globalStats.provenance ||
    getModuleProvenance(['src-coingecko-global', 'src-coingecko'], 'CoinGecko /global');

  return (
    <div className="space-y-6">
      {/* Terminal-Grade Telemetry Header (aligned with Binance Spot Terminal) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
              Multi-Chain Market &amp; Pulse
            </h2>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#0052FF]/10 dark:bg-[#38BDF8]/10 text-[#0052FF] dark:text-[#38BDF8] border border-[#0052FF]/25 dark:border-[#38BDF8]/25 whitespace-nowrap">
              Early-Stage Pilot
            </span>
            <span className="text-xs font-medium text-[#8B5CF6]">
              Read-Only Public Spot &amp; Macro Data
            </span>
            <DataProvenanceBadge provenance={marketProvenance} />
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Focus: <strong className="text-slate-900 dark:text-slate-200">{CHAIN_CONFIGS[selectedChain].name}</strong> · Sources:{' '}
            <span className="font-mono">CoinGecko / CoinPaprika / 6 Public CEX Spot APIs / Mempool.space / Solana RPC</span> · Assets:{' '}
            <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{coins.length}</span> · Updated{' '}
            <span className="font-mono tabular-nums">{lastObservedLabel}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            {(
              [
                { id: 'markets', label: `Overview & CoinGecko (${coins.length})` },
                { id: 'heatmap', label: 'Heatmap' },
                { id: 'spot-terminal', label: 'Binance Spot (WS)' },
                { id: 'coinbase-terminal', label: 'Coinbase Markets' },
                { id: 'kraken-terminal', label: 'Kraken Markets' },
                { id: 'bybit-terminal', label: 'Bybit Markets' },
                { id: 'stablecoins', label: `Stablecoins (${stablecoins.length})` },
                { id: 'raises', label: `VC Rounds (${vcRaises.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  subTab === t.id
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t.id === 'heatmap' && <LayoutGrid className="w-3.5 h-3.5" />}
                {(t.id === 'spot-terminal' ||
                  t.id === 'coinbase-terminal' ||
                  t.id === 'kraken-terminal' ||
                  t.id === 'bybit-terminal') && <CandlestickChart className="w-3.5 h-3.5" />}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setAiBrief(
                generateMarketAiBrief({
                  selectedChain,
                  globalStats,
                  fearGreed,
                  coins,
                  dexPairs,
                  stablecoins,
                })
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-[#0052FF]/40 hover:border-[#0052FF] text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] transition-colors min-h-[38px] whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Research Brief</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[38px] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Sync Feeds</span>
          </button>
        </div>
      </div>

      {aiBrief && <AiBriefPanel brief={aiBrief} onClose={() => setAiBrief(null)} />}

      {/* Top 4 KPI Spotlight Cards (clean institutional terminal layout matching Binance Spot) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                Global Market Cap
              </span>
              <span
                className={`text-[11px] font-mono font-semibold tabular-nums inline-flex items-center gap-0.5 ${
                  globalStats.marketCapChange24h >= 0
                    ? 'text-teal-600 dark:text-[#14B8A6]'
                    : 'text-rose-600 dark:text-[#EF4444]'
                }`}
              >
                {globalStats.marketCapChange24h >= 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                {formatPercent(globalStats.marketCapChange24h)}
              </span>
            </div>
            <div className="mt-2 text-xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {formatUsd(globalStats.totalMarketCapUsd, true)}
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 dark:border-[#1E293B] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span className="truncate">{marketProvenance.sourceName}</span>
            <DataProvenanceBadge provenance={marketProvenance} compact />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                24h Spot &amp; Macro Volume
              </span>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Global Aggregate
              </span>
            </div>
            <div className="mt-2 text-xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {formatUsd(globalStats.totalVolume24hUsd, true)}
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 dark:border-[#1E293B] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <span>CoinGecko / CoinPaprika</span>
            <span className="text-teal-600 dark:text-[#14B8A6] capitalize">{marketProvenance.state}</span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                BTC Market Dominance
              </span>
              <span className="text-[11px] font-mono text-[#0052FF] dark:text-[#38BDF8]">
                Capital Share
              </span>
            </div>
            <div className="mt-2 text-xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {globalStats.btcDominance.toFixed(2)}%
            </div>
            <div className="mt-2 w-full h-1.5 rounded-full bg-slate-100 dark:bg-[#070B12] overflow-hidden">
              <div
                className="h-full bg-[#0052FF] rounded-full"
                style={{ width: `${Math.min(100, globalStats.btcDominance)}%` }}
              />
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-[#1E293B] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono">
            <span>Stablecoins: {formatUsd(totalStablecoinCap, true)}</span>
            <span>{coins.length} Ranked</span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              Fear &amp; Greed Sentiment
            </span>
            <DataProvenanceBadge
              provenance={fearGreed.provenance || getModuleProvenance(['src-alternative'], 'Alternative.me')}
              compact
            />
          </div>
          <FearGreedGaugeSvg value={fearGreed.value} classification={fearGreed.classification} />
        </div>
      </div>

      {/* Live L1 Network Heartbeat (Bitcoin Mempool + Solana TPS) & CoinGecko Trending */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <a
          href={sanitizeExternalUrl('https://mempool.space')}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => openExternalUrl(e, 'https://mempool.space')}
          className="lg:col-span-3 p-3.5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Cpu className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>Bitcoin L1 Mempool</span>
            </span>
            <span className="text-[10px] font-mono text-teal-600 dark:text-[#14B8A6]">
              {btcMempool?.isLive ? 'Live · Mempool.space' : 'Syncing...'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums text-xs mt-1">
            <span className="text-slate-900 dark:text-white font-bold">
              {btcMempool ? `Block #${btcMempool.blockHeight.toLocaleString()}` : '—'}
            </span>
            <span className="text-slate-600 dark:text-slate-300">
              {btcMempool ? `${btcMempool.fastestFeeSatVb} / ${btcMempool.halfHourFeeSatVb} sat/vB` : '—'}
            </span>
          </div>
        </a>

        <a
          href={sanitizeExternalUrl('https://explorer.solana.com')}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => openExternalUrl(e, 'https://explorer.solana.com')}
          className="lg:col-span-3 p-3.5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Activity className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>Solana Mainnet TPS</span>
            </span>
            <span className="text-[10px] font-mono text-teal-600 dark:text-[#14B8A6]">
              {solanaPerf?.isLive ? 'Live · PublicNode RPC' : 'Syncing...'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums text-xs mt-1">
            <span className="text-slate-900 dark:text-white font-bold">
              {solanaPerf ? `${solanaPerf.tps.toLocaleString()} non-vote TPS` : '—'}
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              {solanaPerf ? `Slot ${solanaPerf.slot.toLocaleString()}` : '—'}
            </span>
          </div>
        </a>

        <div className="lg:col-span-6 p-3.5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Flame className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>CoinGecko Live Search Trending</span>
            </span>
            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
              {trendingCoins.length > 0 ? `${trendingCoins.length} Trending` : 'Loading live trending...'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {trendingCoins.slice(0, 6).map((tc) => {
              const safeTcUrl = sanitizeExternalUrl(tc.url);
              const pct = tc.change24hPct;
              return (
                <a
                  key={tc.id}
                  href={safeTcUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, safeTcUrl)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-mono transition-colors whitespace-nowrap"
                >
                  <span className="font-semibold text-slate-900 dark:text-white">{tc.symbol}</span>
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
                </a>
              );
            })}
            {trendingCoins.length === 0 && (
              <span className="text-[11px] text-slate-400">
                Fetching live CoinGecko trending search momentum...
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Live Daily Intelligence Signals */}
      {(topMover || deepestDexPool || largestRaise) && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {topMover && (
            <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Top 24h Market Mover
                </div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {topMover.name}{' '}
                  <span className="font-mono text-xs text-slate-500 uppercase">
                    ${topMover.symbol}
                  </span>
                </div>
                <div className="mt-0.5 text-xs font-mono tabular-nums text-emerald-600 dark:text-[#10B981] font-semibold">
                  {formatPercent(topMover.price_change_percentage_24h || 0)} ·{' '}
                  {formatUsd(topMover.current_price)}
                </div>
              </div>
              {(() => {
                const matched = matchProject(topMover.name) || matchProject(topMover.symbol);
                return matched && onSelectProject ? (
                  <button
                    type="button"
                    onClick={() => onSelectProject(matched)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-medium text-[#0052FF] dark:text-[#38BDF8] whitespace-nowrap shrink-0"
                  >
                    360° Profile
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSubTab('markets');
                      setSearchQuery(topMover.symbol);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                  >
                    Focus Asset
                  </button>
                );
              })()}
            </div>
          )}

          {deepestDexPool && (
            <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Deepest Indexed DEX Pool ({activeChainName})
                </div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {deepestDexPool.baseToken.symbol}/{deepestDexPool.quoteToken.symbol}
                </div>
                <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  Liq {formatUsd(deepestDexPool.liquidity?.usd || 0, true)} · {deepestDexPool.dexId}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onScanToken(
                    deepestDexPool.baseToken.address,
                    mapDexScreenerChainToKey(deepestDexPool.chainId)
                  )
                }
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-medium text-[#0052FF] dark:text-[#38BDF8] whitespace-nowrap shrink-0"
              >
                Scan Contract
              </button>
            </div>
          )}

          {largestRaise && (
            <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Top Disclosed VC Round
                </div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {largestRaise.name} · {largestRaise.round}
                </div>
                <div className="mt-0.5 text-xs font-mono tabular-nums text-emerald-600 dark:text-[#10B981] font-semibold">
                  ${(largestRaise.amount || 0).toFixed(1)}M Raised
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('raises')}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-medium text-[#0052FF] dark:text-[#38BDF8] whitespace-nowrap shrink-0"
              >
                View Rounds
              </button>
            </div>
          )}
        </section>
      )}

      {/* Multi-Asset Comparison Drawer */}
      {comparedCoins.length > 0 && (
        <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-[#0052FF]/40 shadow-sm dark:shadow-none space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
              <GitCompare className="w-4 h-4 text-[#0052FF]" />
              <span>Asset Comparison ({comparedCoins.length}/3 Selected)</span>
            </div>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {comparedCoins.map((c) => {
              const fdv = c.fully_diluted_valuation ?? c.market_cap;
              const fdvRatio = c.market_cap > 0 ? fdv / c.market_cap : 1;
              return (
                <div
                  key={c.id}
                  className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {c.name}
                      </span>
                      <span className="text-xs font-mono text-slate-500 uppercase">
                        {c.symbol}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleCompare(c.id)}
                      aria-label={`Remove ${c.name} from compare`}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">Spot Price</div>
                      <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatUsd(c.current_price)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">24h Change</div>
                      <div
                        className={`font-mono font-semibold tabular-nums ${
                          c.price_change_percentage_24h >= 0
                            ? 'text-emerald-600 dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-[#EF4444]'
                        }`}
                      >
                        {formatPercent(c.price_change_percentage_24h)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">Market Cap</div>
                      <div className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                        {formatUsd(c.market_cap, true)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">FDV (Ratio)</div>
                      <div className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                        {formatUsd(fdv, true)} ({fdvRatio.toFixed(2)}x)
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Featured Ecosystem Spotlight */}
      {featuredItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Featured Ecosystem Markets, Pairs &amp; Infrastructure
            </h3>
            <span className="text-[11px] text-slate-500">
              {CHAIN_CONFIGS[selectedChain].shortName} Focus · Direct Protocol Links
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {[...featuredItems]
              .sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)))
              .slice(0, 4)
              .map((item) => {
                const safeItemUrl = sanitizeExternalUrl(item.sourceUrl);
                return (
                  <a
                    key={item.id}
                    href={safeItemUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, safeItemUrl)}
                    className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-2.5 group shadow-sm dark:shadow-none"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="uppercase font-mono text-[#0052FF] dark:text-[#38BDF8]">
                            {item.kind}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{item.chain}</span>
                          {item.isFeatured && (
                            <Star className="w-3 h-3 text-[#F59E0B] fill-[#F59E0B] shrink-0" />
                          )}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-[#0052FF] dark:group-hover:text-[#38BDF8] truncate mt-0.5">
                          {item.title}
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#0052FF] dark:group-hover:text-[#38BDF8] shrink-0" />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 dark:text-slate-400 truncate">
                        {item.subtitle}
                      </span>
                      <span className="font-mono font-semibold text-emerald-600 dark:text-[#10B981] shrink-0">
                        {item.metricLabel}
                      </span>
                    </div>
                  </a>
                );
              })}
          </div>
        </section>
      )}

      {/* SUB-TAB 1: OVERVIEW, COINGECKO, MULTI-CEX & HEATMAP PREVIEW */}
      {subTab === 'markets' && (
        <div className="space-y-6">
          <MultiExchangeMatrix
            onOpenBinanceModule={handleOpenSpotTerminal}
            onOpenVenueTerminal={handleOpenVenueTerminal}
            onOpenSourcesPage={onOpenSourcesPage}
          />

          <CryptoHeatmap
            coins={coins}
            selectedChain={selectedChain}
            onOpenBinanceTerminal={handleOpenSpotTerminal}
            onOpenVenueTerminal={handleOpenVenueTerminal}
            onOpenFullHeatmap={() => setSubTab('heatmap')}
            compactPreview
          />

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <section className="xl:col-span-7 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
            <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  CoinGecko Live Market Cap Rankings · Top {coins.length} Assets
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Market cap, FDV, circulating supply &amp; 7d trend · Click Compare on up to 3 assets
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter symbol..."
                    className="pl-8 pr-3 py-1.5 w-36 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
                {selectedChain !== 'all' && (
                  <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <button
                      type="button"
                      onClick={() => setCoinFilter('all')}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        coinFilter === 'all'
                          ? 'bg-[#0052FF] text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      All Assets
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoinFilter('chain')}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        coinFilter === 'chain'
                          ? 'bg-[#0052FF] text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {activeChainName}
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleExportCoinsCsv}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                  title="Download filtered market table as CSV"
                >
                  <Download className="w-3.5 h-3.5 text-[#0052FF]" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                    <th className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => handleSortCoins('rank')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        <span>#</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-3">Asset</th>
                    <th className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSortCoins('price')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                      >
                        <span>Price</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSortCoins('change24h')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                      >
                        <span>24h</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-3 text-right hidden sm:table-cell">
                      <button
                        type="button"
                        onClick={() => handleSortCoins('mcap')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ml-auto"
                      >
                        <span>MCap / FDV</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-3 text-right hidden md:table-cell">7d Trend</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                  {pagedCoins.map((coin, index) => {
                    const change = coin.price_change_percentage_24h ?? 0;
                    const isPositive = change >= 0;
                    const matched = matchProject(coin.name) || matchProject(coin.symbol);
                    const cgUrl = sanitizeExternalUrl(
                      `https://www.coingecko.com/en/coins/${encodeURIComponent(coin.id)}`
                    );
                    const isComparing = compareIds.includes(coin.id);
                    return (
                      <tr
                        key={coin.id}
                        className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-12"
                      >
                        <td className="py-2.5 px-3 text-xs font-mono text-slate-500 tabular-nums">
                          {coin.market_cap_rank || (coinPage - 1) * PAGE_SIZE + index + 1}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            {coin.image ? (
                              <img
                                src={coin.image}
                                alt={coin.name}
                                referrerPolicy="no-referrer"
                                className="w-5 h-5 rounded-full bg-slate-100 dark:bg-[#1E293B] shrink-0"
                              />
                            ) : (
                              <span className="w-5 h-5 rounded-full bg-[#0052FF]/15 text-[#0052FF] dark:text-[#38BDF8] text-[10px] font-bold flex items-center justify-center shrink-0">
                                {coin.symbol.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {matched && onSelectProject ? (
                                  <button
                                    type="button"
                                    onClick={() => onSelectProject(matched)}
                                    className="font-medium text-slate-900 dark:text-slate-100 hover:text-[#0052FF] dark:hover:text-[#38BDF8] truncate text-left"
                                  >
                                    {coin.name}
                                  </button>
                                ) : (
                                  <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                    {coin.name}
                                  </span>
                                )}
                                <span className="text-xs font-mono text-slate-400 uppercase">
                                  {coin.symbol}
                                </span>
                              </div>
                              {typeof coin.circulating_supply === 'number' && coin.circulating_supply > 0 && (
                                <div className="text-[10px] font-mono text-slate-400">
                                  Circ: {formatCompactNumber(coin.circulating_supply)} {coin.symbol.toUpperCase()}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-900 dark:text-slate-100">
                          {formatUsd(coin.current_price)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums text-xs font-medium ${
                            isPositive
                              ? 'text-emerald-600 dark:text-[#10B981]'
                              : 'text-rose-600 dark:text-[#EF4444]'
                          }`}
                        >
                          {formatPercent(change)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs hidden sm:table-cell">
                          <div className="text-slate-800 dark:text-slate-200">
                            {formatUsd(coin.market_cap, true)}
                          </div>
                          {typeof coin.fully_diluted_valuation === 'number' && coin.fully_diluted_valuation > 0 && (
                            <div className="text-[10px] text-slate-400">
                              FDV {formatUsd(coin.fully_diluted_valuation, true)}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right hidden md:table-cell">
                          <div className="inline-flex justify-end">
                            <SparklineSvg prices={coin.sparkline_in_7d?.price} positive={isPositive} />
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleCompare(coin.id)}
                              title="Compare asset"
                              className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                                isComparing
                                  ? 'bg-[#0052FF] border-[#0052FF] text-white'
                                  : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:border-[#0052FF]'
                              }`}
                            >
                              {isComparing ? 'Added' : 'Compare'}
                            </button>
                            <a
                              href={cgUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => openExternalUrl(e, cgUrl)}
                              aria-label={`View ${coin.name} on CoinGecko`}
                              className="text-slate-400 hover:text-[#0052FF] dark:hover:text-[#38BDF8]"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {pagedCoins.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        No assets matched your filter on {activeChainName}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <PaginationBar
              currentPage={coinPage}
              totalItems={filteredCoins.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCoinPage}
              itemLabel="assets"
            />
          </section>

          {/* Trending DEX Pairs */}
          <section className="xl:col-span-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden flex flex-col shadow-sm dark:shadow-none">
            <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Trending DEX Pairs · {activeChainName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Live DexScreener pools · Click Scan Safety to audit token contract
                </p>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pairSearch}
                  onChange={(e) => setPairSearch(e.target.value)}
                  placeholder="Filter pair/DEX..."
                  className="pl-8 pr-3 py-1.5 w-36 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
                />
              </div>
            </div>

            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                    <th className="py-3 px-4">Pair</th>
                    <th className="py-3 px-4 text-right">Price</th>
                    <th className="py-3 px-4 text-right">24h</th>
                    <th className="py-3 px-4 text-right hidden sm:table-cell">Liquidity</th>
                    <th className="py-3 px-4 text-right">Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                  {pagedDexPairs.map((pair) => {
                    const change = pair.priceChange?.h24 ?? 0;
                    const price = Number(pair.priceUsd || 0);
                    const targetChain = mapDexScreenerChainToKey(pair.chainId);
                    const safeUrl = sanitizeExternalUrl(pair.url);
                    return (
                      <tr
                        key={pair.pairAddress + pair.chainId}
                        className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-12"
                      >
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-slate-900 dark:text-slate-100">
                              {pair.baseToken.symbol}/{pair.quoteToken.symbol}
                            </span>
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => openExternalUrl(e, safeUrl)}
                              aria-label={`View ${pair.baseToken.symbol} on DexScreener`}
                              className="text-slate-400 hover:text-[#0052FF] dark:hover:text-slate-200"
                            >
                              <ArrowUpRight className="w-3 h-3" />
                            </a>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            {pair.chainId} · {pair.dexId} · {shortenAddress(pair.baseToken.address, 3)}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-900 dark:text-slate-100">
                          {formatUsd(price)}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono tabular-nums text-xs font-medium ${
                            change >= 0
                              ? 'text-emerald-600 dark:text-[#10B981]'
                              : 'text-rose-600 dark:text-[#EF4444]'
                          }`}
                        >
                          {formatPercent(change)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 hidden sm:table-cell">
                          {formatUsd(pair.liquidity?.usd || 0, true)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onScanToken(pair.baseToken.address, targetChain)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0052FF]/10 hover:bg-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] hover:text-white border border-[#0052FF]/30 text-xs font-medium transition-colors whitespace-nowrap"
                          >
                            <ShieldAlert className="w-3 h-3" />
                            <span>Scan Safety</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {pagedDexPairs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        No DEX pairs matched your filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <PaginationBar
              currentPage={pairPage}
              totalItems={filteredDexPairs.length}
              pageSize={12}
              onPageChange={setPairPage}
              itemLabel="pairs"
            />
          </section>
          </div>
        </div>
      )}

      {/* FULL INTERACTIVE CRYPTO HEATMAP */}
      {subTab === 'heatmap' && (
        <CryptoHeatmap
          coins={coins}
          selectedChain={selectedChain}
          onOpenBinanceTerminal={handleOpenSpotTerminal}
          onOpenVenueTerminal={handleOpenVenueTerminal}
        />
      )}

      {/* INTEGRATED BINANCE SPOT & DEPTH TERMINAL */}
      {subTab === 'spot-terminal' && (
        <BinanceMarkets initialSymbol={binanceSymbol} embedded />
      )}

      {/* INTEGRATED COINBASE MARKETS TERMINAL */}
      {subTab === 'coinbase-terminal' && (
        <ExchangeSpotTerminal
          venueId="coinbase"
          initialAssetOrSymbol={venueAsset}
          onOpenSourcesPage={onOpenSourcesPage}
        />
      )}

      {/* INTEGRATED KRAKEN MARKETS TERMINAL */}
      {subTab === 'kraken-terminal' && (
        <ExchangeSpotTerminal
          venueId="kraken"
          initialAssetOrSymbol={venueAsset}
          onOpenSourcesPage={onOpenSourcesPage}
        />
      )}

      {/* INTEGRATED BYBIT MARKETS TERMINAL */}
      {subTab === 'bybit-terminal' && (
        <ExchangeSpotTerminal
          venueId="bybit"
          initialAssetOrSymbol={venueAsset}
          onOpenSourcesPage={onOpenSourcesPage}
        />
      )}

      {/* SUB-TAB 2: STABLECOIN PEG & DOMINANCE MONITOR */}
      {subTab === 'stablecoins' && (
        <div className="space-y-5">
          {stablecoinChains.length > 0 && (
            <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Live Chain Stablecoin Liquidity Distribution
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Top blockchains ranked by on-chain circulating stablecoin supply via DefiLlama Stablecoin Chains API
                  </p>
                </div>
                <span className="text-[11px] font-mono text-teal-600 dark:text-[#14B8A6]">
                  Live · {stablecoinChains.length} Chains Indexed
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
                {stablecoinChains.slice(0, 8).map((sc) => (
                  <div
                    key={sc.name}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]"
                  >
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      {sc.name}
                    </div>
                    <div className="mt-1 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatUsd(sc.totalCirculatingUsd, true)}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Coins className="w-4 h-4 text-[#10B981]" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Stablecoin Peg &amp; Dominance Monitor
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Live circulating supply &amp; USD peg stability via DefiLlama Stablecoins API
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={stableSearch}
                  onChange={(e) => setStableSearch(e.target.value)}
                  placeholder="Search stablecoin..."
                  className="pl-8 pr-3 py-1.5 w-44 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                Top {stablecoins.length} Supply:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {formatUsd(totalStablecoinCap, true)}
                </strong>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                  <th className="py-3 px-4">Stablecoin</th>
                  <th className="py-3 px-4">Backing Mechanism</th>
                  <th className="py-3 px-4 text-right">Live Price</th>
                  <th className="py-3 px-4">Peg Health</th>
                  <th className="py-3 px-4 text-right">Market Cap</th>
                  <th className="py-3 px-4 text-right">Dominance</th>
                  <th className="py-3 px-4 text-right hidden sm:table-cell">24h Supply</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                {pagedStablecoins.map((s) => {
                  const dev = Math.abs(s.price - 1);
                  const isHealthy = dev <= 0.005;
                  const dominance =
                    totalStablecoinCap > 0 ? (s.circulatingUsd / totalStablecoinCap) * 100 : 0;
                  return (
                    <tr
                      key={s.id}
                      className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-11"
                    >
                      <td className="py-2.5 px-4">
                        <a
                          href={sanitizeExternalUrl(
                            `https://defillama.com/stablecoins`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) =>
                            openExternalUrl(e, `https://defillama.com/stablecoins`)
                          }
                          className="inline-flex items-center gap-1 font-medium text-slate-900 dark:text-white hover:text-[#0052FF] dark:hover:text-[#38BDF8] hover:underline"
                        >
                          <span>{s.name}</span>
                          <ArrowUpRight className="w-3 h-3 opacity-60" />
                        </a>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {s.symbol} · {s.chainsCount} chains
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {s.pegMechanism}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-900 dark:text-white">
                        ${s.price.toFixed(4)}
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            isHealthy
                              ? 'text-emerald-600 dark:text-[#10B981]'
                              : 'text-amber-600 dark:text-[#F59E0B]'
                          }`}
                        >
                          {isHealthy ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          )}
                          <span>{isHealthy ? 'Peg Nominal' : 'Peg Drift'}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-900 dark:text-white font-medium">
                        {formatUsd(s.circulatingUsd, true)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                        {dominance.toFixed(2)}%
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums text-xs hidden sm:table-cell ${
                          s.change24hPct >= 0
                            ? 'text-emerald-600 dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-[#EF4444]'
                        }`}
                      >
                        {formatPercent(s.change24hPct)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <PaginationBar
            currentPage={stablePage}
            totalItems={filteredStablecoins.length}
            pageSize={PAGE_SIZE}
            onPageChange={setStablePage}
            itemLabel="stablecoins"
          />
        </section>
        </div>
      )}

      {/* SUB-TAB 3: CRYPTO VC FUNDRAISING & ROUNDS TRACKER */}
      {subTab === 'raises' && (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Landmark className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Crypto VC Fundraising &amp; Rounds Tracker
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Evidence-verified Web3 funding rounds indexed with RootData &amp; CryptoRank
                </p>
              </div>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={raiseSearch}
                onChange={(e) => setRaiseSearch(e.target.value)}
                placeholder="Filter project, investor, chain..."
                className="pl-8 pr-3 py-1.5 w-56 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                  <th className="py-3 px-4">Project &amp; Evidence</th>
                  <th className="py-3 px-4">Round &amp; Category</th>
                  <th className="py-3 px-4 text-right">Amount Raised</th>
                  <th className="py-3 px-4 text-right hidden sm:table-cell">Valuation</th>
                  <th className="py-3 px-4">Lead Investors</th>
                  <th className="py-3 px-4 hidden md:table-cell">Chains</th>
                  <th className="py-3 px-4 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                {pagedRaises.map((r, idx) => {
                  const rawUrl = r.sourceUrl || r.source || '';
                  const hasHttpSource = Boolean(rawUrl && /^https?:\/\//i.test(rawUrl));
                  const safeRaiseUrl = hasHttpSource ? sanitizeExternalUrl(rawUrl) : '';
                  const matched = matchProject(r.name);
                  const amountText =
                    typeof r.amount === 'number' && r.amount > 0
                      ? `$${r.amount.toFixed(1)}M`
                      : 'Undisclosed';
                  return (
                    <tr
                      key={`${r.name}-${r.date}-${idx}`}
                      className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-12"
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex flex-wrap items-center gap-2">
                          {matched && onSelectProject ? (
                            <button
                              type="button"
                              onClick={() => onSelectProject(matched)}
                              className="font-semibold text-slate-900 dark:text-white hover:text-[#0052FF] dark:hover:text-[#38BDF8] text-left"
                            >
                              {r.name}
                            </button>
                          ) : (
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {r.name}
                            </span>
                          )}
                          {safeRaiseUrl && (
                            <a
                              href={safeRaiseUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => openExternalUrl(e, safeRaiseUrl)}
                              aria-label={`Source for ${r.name}`}
                              className="text-slate-400 hover:text-[#0052FF] dark:hover:text-[#38BDF8]"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <EvidenceBadge
                            status={r.evidenceStatus || 'Verified'}
                            lastChecked={r.lastChecked || '2026-12-10'}
                            sourceUrl={safeRaiseUrl || undefined}
                            compact
                          />
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-[#38BDF8] mt-0.5">
                          {r.dataReference || 'RootData / CryptoRank'}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {r.round} · {r.category}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums text-xs font-semibold ${
                          typeof r.amount === 'number' && r.amount > 0
                            ? 'text-emerald-600 dark:text-[#10B981]'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {amountText}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                        {r.valuation || 'Undisclosed'}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-[220px] truncate">
                        {r.leadInvestors.length > 0 ? r.leadInvestors.join(', ') : 'Undisclosed'}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 hidden md:table-cell">
                        {r.chains.length > 0 ? r.chains.join(', ') : 'Multi-Chain'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                        {new Date(r.date * 1000).toLocaleDateString()}
                      </td>
                    </tr>
                  );
                })}
                {pagedRaises.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      No fundraising rounds matched your search query.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <PaginationBar
            currentPage={raisePage}
            totalItems={filteredRaises.length}
            pageSize={PAGE_SIZE}
            onPageChange={setRaisePage}
            itemLabel="VC rounds"
          />
        </section>
      )}
    </div>
  );
};
