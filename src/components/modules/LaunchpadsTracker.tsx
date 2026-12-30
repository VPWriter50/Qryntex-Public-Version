import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart2,
  Bookmark,
  Calculator,
  ExternalLink,
  Layers,
  RefreshCw,
  Rocket,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { CHAIN_CONFIGS, HEADER_CHAIN_LIST } from '../../data/chains';
import { DEFAULT_LAUNCHPAD_PLATFORMS } from '../../data/institutionalData';
import type {
  ChainKey,
  IdoSaleItem,
  LaunchpadPlatformItem,
  LaunchpadSpotBenchmark,
  ProjectProfile,
  SpecificChainKey,
} from '../../types';
import {
  fetchBinanceLaunchpadBenchmarks,
  fetchClankerLaunches,
  fetchCoinbaseLobstarPair,
  fetchFourMemePairs,
  fetchLiveLaunchpadEcosystemTokens,
  fetchLiveTokenLaunchNotices,
  fetchPumpFunPools,
  type ClankerLaunchItem,
  type DexPairSpotlightItem,
  type GeckoPoolLaunchItem,
  type LiveLaunchpadToken,
  type LiveTokenLaunchNotice,
} from '../../services/api';
import { formatPercent, formatTimeAgo, formatUsd } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { loadWatchedSales, saveWatchedSales } from '../../utils/storage';
import { DataProvenanceBadge } from '../DataProvenanceBadge';

interface LaunchpadsTrackerProps {
  globalSelectedChain: ChainKey;
  walletAddress: string | null;
  idoSales: IdoSaleItem[];
  launchpadPlatforms?: LaunchpadPlatformItem[];
  projects?: ProjectProfile[];
  onSelectProject?: (project: ProjectProfile) => void;
  onScanToken?: (address: string, chainKey: SpecificChainKey) => void;
  onAskIntelligence?: (question: string) => void;
}

type LaunchpadSubTab = 'platforms' | 'onchain' | 'ecosystem' | 'sales';
type OnchainVenue = 'pumpfun' | 'clanker' | 'fourmeme';

const PLATFORM_CATEGORIES = [
  'All',
  'Curated IDO',
  'CEX Launchpad',
  'LBP / Permissionless',
  'Compliance / ICO',
] as const;

export const LaunchpadsTracker: React.FC<LaunchpadsTrackerProps> = ({
  globalSelectedChain,
  walletAddress,
  idoSales,
  launchpadPlatforms = DEFAULT_LAUNCHPAD_PLATFORMS,
  projects = [],
  onSelectProject,
  onScanToken,
  onAskIntelligence,
}) => {
  const [subTab, setSubTab] = useState<LaunchpadSubTab>('platforms');
  const [onchainVenue, setOnchainVenue] = useState<OnchainVenue>('pumpfun');
  const [benchmarks, setBenchmarks] = useState<LaunchpadSpotBenchmark[]>([]);
  const [ecosystemCoins, setEcosystemCoins] = useState<LiveLaunchpadToken[]>([]);
  const [launchNotices, setLaunchNotices] = useState<LiveTokenLaunchNotice[]>([]);
  const [clankerTokens, setClankerTokens] = useState<ClankerLaunchItem[]>([]);
  const [pumpPools, setPumpPools] = useState<GeckoPoolLaunchItem[]>([]);
  const [fourMemePairs, setFourMemePairs] = useState<DexPairSpotlightItem[]>([]);
  const [lobstarPair, setLobstarPair] = useState<DexPairSpotlightItem | null>(null);
  const [benchmarksLive, setBenchmarksLive] = useState(false);
  const [benchmarksLoading, setBenchmarksLoading] = useState(false);
  const [idoInvestUsd, setIdoInvestUsd] = useState<string>('1000');
  const [idoTgePct, setIdoTgePct] = useState<number>(20);
  const [idoMultiple, setIdoMultiple] = useState<number>(5);

  const idoRoi = useMemo(() => {
    const raw = Number(idoInvestUsd.replace(/[^0-9.]/g, ''));
    const principal = Number.isFinite(raw) && raw > 0 ? Math.min(raw, 10_000_000) : 1000;
    const tgeFrac = Math.max(0.01, Math.min(1, idoTgePct / 100));
    const fullValue = principal * idoMultiple;
    const tgeLiquidValue = fullValue * tgeFrac;
    const lockedValue = fullValue - tgeLiquidValue;
    const breakevenMultAtTge = 1 / tgeFrac;
    const netProfitFull = fullValue - principal;
    return { principal, tgeLiquidValue, lockedValue, fullValue, breakevenMultAtTge, netProfitFull };
  }, [idoInvestUsd, idoTgePct, idoMultiple]);

  const loadBenchmarks = useCallback(async () => {
    setBenchmarksLoading(true);
    try {
      const [
        bncRes,
        ecoRes,
        noticeRes,
        clankerRes,
        pumpRes,
        fourRes,
        lobstarRes,
      ] = await Promise.all([
        fetchBinanceLaunchpadBenchmarks(),
        fetchLiveLaunchpadEcosystemTokens(),
        fetchLiveTokenLaunchNotices(),
        fetchClankerLaunches(),
        fetchPumpFunPools(),
        fetchFourMemePairs(),
        fetchCoinbaseLobstarPair(),
      ]);
      if (bncRes.data.length > 0) setBenchmarks(bncRes.data);
      if (ecoRes.data.length > 0) setEcosystemCoins(ecoRes.data);
      if (noticeRes.data.length > 0) setLaunchNotices(noticeRes.data);
      if (clankerRes.data.length > 0) setClankerTokens(clankerRes.data);
      if (pumpRes.data.length > 0) setPumpPools(pumpRes.data);
      if (fourRes.data.length > 0) setFourMemePairs(fourRes.data);
      if (lobstarRes.data) setLobstarPair(lobstarRes.data);
      setBenchmarksLive(
        bncRes.isLive ||
          ecoRes.isLive ||
          noticeRes.isLive ||
          clankerRes.isLive ||
          pumpRes.isLive ||
          fourRes.isLive ||
          lobstarRes.isLive
      );
    } finally {
      setBenchmarksLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBenchmarks();
  }, [loadBenchmarks]);

  const [platformCategory, setPlatformCategory] =
    useState<(typeof PLATFORM_CATEGORIES)[number]>('All');
  const [platformKycFilter, setPlatformKycFilter] = useState<
    'All' | 'Permissionless' | 'KYC Required' | 'Exchange KYC'
  >('All');
  const [platformSearch, setPlatformSearch] = useState('');

  const [statusFilter, setStatusFilter] = useState<'All' | 'Live' | 'Upcoming' | 'Ended'>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | 'IDO' | 'ICO' | 'IEO'>('All');
  const [chainFilter, setChainFilter] = useState<ChainKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [watchedOnly, setWatchedOnly] = useState(false);
  const [watchedSales, setWatchedSales] = useState<string[]>(() =>
    loadWatchedSales(walletAddress)
  );

  useEffect(() => {
    setWatchedSales(loadWatchedSales(walletAddress));
  }, [walletAddress]);

  useEffect(() => {
    setChainFilter(globalSelectedChain);
  }, [globalSelectedChain]);

  const matchProject = (nameOrTicker: string): ProjectProfile | undefined => {
    const clean = nameOrTicker.trim().toLowerCase();
    return projects.find(
      (p) =>
        p.name.toLowerCase() === clean ||
        p.ticker.toLowerCase() === clean ||
        p.slug.toLowerCase() === clean
    );
  };

  const toggleWatchSale = (id: string) => {
    const next = watchedSales.includes(id)
      ? watchedSales.filter((x) => x !== id)
      : [...watchedSales, id];
    setWatchedSales(next);
    saveWatchedSales(next, walletAddress);
  };

  const filteredPlatforms = useMemo(() => {
    const q = platformSearch.trim().toLowerCase();
    return [...launchpadPlatforms]
      .filter((lp) => {
        if (platformCategory !== 'All' && lp.category !== platformCategory) return false;
        if (platformKycFilter !== 'All' && lp.kycRequirement !== platformKycFilter) return false;
        if (q) {
          const hay = `${lp.name} ${lp.category} ${lp.supportedChains.join(' ')} ${
            lp.avgRoiOrTierModel
          } ${lp.tokenRequirement} ${lp.description || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
  }, [launchpadPlatforms, platformCategory, platformKycFilter, platformSearch]);

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return idoSales
      .filter((sale) => {
        if (statusFilter !== 'All' && sale.status !== statusFilter) return false;
        if (typeFilter !== 'All' && sale.saleType !== typeFilter) return false;
        if (chainFilter !== 'all' && sale.chain !== chainFilter) return false;
        if (watchedOnly && !watchedSales.includes(sale.id)) return false;
        if (q) {
          const hay = `${sale.projectName} ${sale.ticker} ${sale.launchpad}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
  }, [idoSales, statusFilter, typeFilter, chainFilter, watchedOnly, watchedSales, searchQuery]);

  const liveCount = idoSales.filter((s) => s.status === 'Live').length;
  const upcomingCount = idoSales.filter((s) => s.status === 'Upcoming').length;
  const endedCount = idoSales.filter((s) => s.status === 'Ended').length;

  const launchpadAnalytics = useMemo(() => {
    const totalPlatforms = launchpadPlatforms.length || 1;
    const categoryBars = PLATFORM_CATEGORIES.filter((c) => c !== 'All').map((cat) => {
      const count = launchpadPlatforms.filter((p) => p.category === cat).length;
      return {
        category: cat,
        count,
        pct: Math.round((count / totalPlatforms) * 100),
      };
    });
    const totalOnchain = pumpPools.length + clankerTokens.length + fourMemePairs.length;
    const safeOnchain = totalOnchain || 1;
    return {
      categoryBars,
      totalOnchain,
      pumpPct: Math.round((pumpPools.length / safeOnchain) * 100),
      clankerPct: Math.round((clankerTokens.length / safeOnchain) * 100),
      fourPct: Math.round((fourMemePairs.length / safeOnchain) * 100),
    };
  }, [launchpadPlatforms, pumpPools.length, clankerTokens.length, fourMemePairs.length]);

  const handleJumpToPlatformSales = (launchpadName: string) => {
    setSearchQuery(launchpadName);
    setStatusFilter('All');
    setTypeFilter('All');
    setChainFilter('all');
    setSubTab('sales');
  };

  const liveSpotByTicker = useMemo(() => {
    const map = new Map<string, { price: number; change24h: number; url: string }>();
    ecosystemCoins.forEach((c) => {
      map.set(c.symbol.toUpperCase(), {
        price: c.currentPrice,
        change24h: c.change24hPct,
        url: c.officialUrl,
      });
    });
    benchmarks.forEach((b) => {
      map.set(b.baseAsset.toUpperCase(), {
        price: b.lastPrice,
        change24h: b.priceChangePercent,
        url: b.tradeUrl,
      });
    });
    return map;
  }, [ecosystemCoins, benchmarks]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Launchpads &amp; IDO / ICO / IEO Hub
            </h2>
            <DataProvenanceBadge
              state={benchmarksLive ? 'live' : 'cached'}
              sourceName={
                benchmarksLive
                  ? 'Pump.fun · Clanker · Four.meme · CoinGecko · Binance'
                  : 'Curated Verified Registry'
              }
              lastObserved={benchmarksLive ? new Date().toISOString() : '2026-12-18'}
              compact
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Live Pump.fun, Clanker, Four.meme &amp; Coinbase DEX launches, CEX Launchpool notices, {launchpadPlatforms.length} launchpad platforms, and {idoSales.length} token sales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            <button
              type="button"
              onClick={() => setSubTab('platforms')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'platforms'
                  ? 'bg-[#0052FF] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Launchpads ({launchpadPlatforms.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('onchain')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'onchain'
                  ? 'bg-[#0052FF] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>
                On-Chain Factories ({pumpPools.length + clankerTokens.length + fourMemePairs.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('ecosystem')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'ecosystem'
                  ? 'bg-[#0052FF] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Live Tokens &amp; TGEs ({ecosystemCoins.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('sales')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'sales'
                  ? 'bg-[#0052FF] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <BarChart2 className="w-3.5 h-3.5" />
              <span>IDO / ICO / IEO Sales ({idoSales.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void loadBenchmarks()}
            disabled={benchmarksLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${benchmarksLoading ? 'animate-spin' : ''}`} />
            <span>Sync Live</span>
          </button>

          <div className="hidden sm:flex items-center gap-2 font-mono tabular-nums">
            <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
              <span className="text-slate-500 dark:text-slate-400">Live: </span>
              <span className="text-emerald-600 dark:text-[#10B981] font-semibold">
                {liveCount}
              </span>
            </div>
            <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
              <span className="text-slate-500 dark:text-slate-400">Upcoming: </span>
              <span className="text-[#0052FF] dark:text-[#38BDF8] font-semibold">
                {upcomingCount}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Launchpad Ecosystem Snapshot */}
      <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Launchpad Ecosystem Snapshot
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Platform model mix, live on-chain token factory activity, and current IDO / ICO / IEO pipeline status.
            </p>
          </div>
          {onAskIntelligence && (
            <button
              type="button"
              onClick={() =>
                onAskIntelligence(
                  `Provide a due diligence checklist comparing CEX Launchpools, curated IDO launchpads, and permissionless on-chain token factories (Pump.fun, Clanker, Four.meme), highlighting rug-pull risk signals and vesting structures.`
                )
              }
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF]/20 border border-[#0052FF]/25 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI Due Diligence</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Platform Category Mix
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Click to filter</span>
            </div>
            <div className="space-y-1.5">
              {launchpadAnalytics.categoryBars.map((item) => {
                const isSelected = platformCategory === item.category;
                return (
                  <button
                    key={item.category}
                    type="button"
                    onClick={() => {
                      setSubTab('platforms');
                      setPlatformCategory(isSelected ? 'All' : item.category);
                    }}
                    className="w-full text-left"
                  >
                    <div className="flex items-center justify-between text-[11px] mb-0.5">
                      <span
                        className={
                          isSelected
                            ? 'font-semibold text-[#0052FF] dark:text-[#38BDF8] truncate'
                            : 'text-slate-700 dark:text-slate-300 truncate'
                        }
                      >
                        {item.category}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0 ml-2">
                        {item.count} ({item.pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0052FF] dark:bg-[#38BDF8]"
                        style={{ width: `${Math.max(item.count > 0 ? 5 : 0, item.pct)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5 flex flex-col justify-center">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                On-Chain Factory Live Launches
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                {launchpadAnalytics.totalOnchain}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden flex">
              {launchpadAnalytics.totalOnchain > 0 && (
                <>
                  <div
                    className="h-full bg-emerald-500 dark:bg-[#10B981]"
                    style={{ width: `${launchpadAnalytics.pumpPct}%` }}
                  />
                  <div
                    className="h-full bg-[#0052FF] dark:bg-[#38BDF8]"
                    style={{ width: `${launchpadAnalytics.clankerPct}%` }}
                  />
                  <div
                    className="h-full bg-amber-500 dark:bg-amber-400"
                    style={{ width: `${Math.max(0, 100 - launchpadAnalytics.pumpPct - launchpadAnalytics.clankerPct)}%` }}
                  />
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
              <button
                type="button"
                onClick={() => {
                  setSubTab('onchain');
                  setOnchainVenue('pumpfun');
                }}
                className="text-emerald-600 dark:text-[#10B981] font-medium hover:underline"
              >
                Pump.fun: {pumpPools.length}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubTab('onchain');
                  setOnchainVenue('clanker');
                }}
                className="text-[#0052FF] dark:text-[#38BDF8] font-medium hover:underline"
              >
                Clanker: {clankerTokens.length}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubTab('onchain');
                  setOnchainVenue('fourmeme');
                }}
                className="text-amber-600 dark:text-amber-400 font-medium hover:underline"
              >
                Four.meme: {fourMemePairs.length}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setSubTab('sales');
                setStatusFilter('Live');
              }}
              className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-emerald-500 transition-colors text-left"
            >
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Live</p>
              <p className="text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-[#10B981] mt-0.5">
                {liveCount}
              </p>
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('sales');
                setStatusFilter('Upcoming');
              }}
              className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors text-left"
            >
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Upcoming</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8] mt-0.5">
                {upcomingCount}
              </p>
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('sales');
                setStatusFilter('Ended');
              }}
              className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 transition-colors text-left"
            >
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Ended</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {endedCount}
              </p>
            </button>
          </div>
        </div>
      </section>

      {/* Interactive IDO / Token Sale ROI & TGE Unlock Estimator */}
      <section className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#0052FF]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                IDO / Token Sale ROI &amp; TGE Unlock Estimator
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Model Day-1 liquid value at TGE, remaining vested value, and the token multiple needed to recover principal at unlock.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="space-y-1.5">
            <label className="block text-slate-600 dark:text-slate-300 font-medium">Allocation (USD)</label>
            <input
              type="text"
              inputMode="decimal"
              value={idoInvestUsd}
              onChange={(e) => setIdoInvestUsd(e.target.value)}
              aria-label="IDO allocation in USD"
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
            />
            <div className="flex flex-wrap gap-1">
              {[250, 1000, 5000, 10000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setIdoInvestUsd(String(amt))}
                  className="px-2 py-0.5 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] font-mono tabular-nums text-slate-700 dark:text-slate-300"
                >
                  ${amt >= 1000 ? `${amt / 1000}k` : amt}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-slate-600 dark:text-slate-300 font-medium">
              TGE Unlock % <span className="font-mono text-[#0052FF] dark:text-[#38BDF8]">{idoTgePct}%</span>
            </span>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              {[10, 20, 50, 100].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setIdoTgePct(pct)}
                  className={`px-1.5 py-1.5 rounded-md font-mono tabular-nums font-medium ${
                    idoTgePct === pct
                      ? 'bg-[#0052FF] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-slate-600 dark:text-slate-300 font-medium">
              Target Multiple <span className="font-mono text-emerald-600 dark:text-[#10B981]">{idoMultiple}x</span>
            </span>
            <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              {[1, 2, 5, 10, 25].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setIdoMultiple(m)}
                  className={`px-1 py-1.5 rounded-md font-mono tabular-nums font-medium ${
                    idoMultiple === m
                      ? 'bg-[#0052FF] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {m}x
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="font-sans text-slate-500 dark:text-slate-400">Day-1 Liquid (TGE)</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
              {formatUsd(idoRoi.tgeLiquidValue)}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="font-sans text-slate-500 dark:text-slate-400">Still Vested</div>
            <div className="text-sm font-bold text-slate-700 dark:text-slate-300 mt-0.5">
              {formatUsd(idoRoi.lockedValue)}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="font-sans text-slate-500 dark:text-slate-400">Full Unlocked Value</div>
            <div className="text-sm font-bold text-emerald-600 dark:text-[#10B981] mt-0.5">
              {formatUsd(idoRoi.fullValue)} (+{formatUsd(idoRoi.netProfitFull, true)})
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="font-sans text-slate-500 dark:text-slate-400">TGE Breakeven</div>
            <div className="text-sm font-bold text-amber-600 dark:text-[#F59E0B] mt-0.5">
              {idoRoi.breakevenMultAtTge.toFixed(1)}x at listing
            </div>
          </div>
        </div>
      </section>

      {/* Live Binance Launchpool & Launchpad Post-TGE Spot Benchmarks */}
      {benchmarks.length > 0 && (
        <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Live Launchpad &amp; Launchpool Token Spot Benchmarks
              </h3>
            </div>
            <span className="text-xs font-mono text-teal-600 dark:text-[#14B8A6]">
              Live · Binance Spot API ({benchmarks.length} Tokens)
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-2.5">
            {benchmarks.slice(0, 12).map((b) => {
              const isUp = b.priceChangePercent >= 0;
              const safeTradeUrl = sanitizeExternalUrl(b.tradeUrl);
              return (
                <a
                  key={b.symbol}
                  href={safeTradeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, safeTradeUrl)}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-1 group"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-mono font-bold text-slate-900 dark:text-white group-hover:text-[#0052FF] dark:group-hover:text-[#38BDF8]">
                      {b.baseAsset}/USDT
                    </span>
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums ${
                        isUp ? 'text-teal-600 dark:text-[#14B8A6]' : 'text-rose-600 dark:text-[#EF4444]'
                      }`}
                    >
                      {formatPercent(b.priceChangePercent)}
                    </span>
                  </div>
                  <div className="text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatUsd(b.lastPrice)}
                  </div>
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    24h Vol {formatUsd(b.quoteVolume, true)}
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* Live Exchange Token Launch & Launchpool Notices (Binance CMS & Bybit v5) */}
      {launchNotices.length > 0 && (
        <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Rocket className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Live Exchange Listings, Launchpools &amp; TGE Feeds
              </h3>
            </div>
            <span className="text-xs font-mono text-teal-600 dark:text-[#14B8A6]">
              Live · Binance CMS &amp; Bybit Announcements API ({launchNotices.length} Releases)
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {launchNotices.slice(0, 9).map((n) => {
              const safeUrl = sanitizeExternalUrl(n.url);
              return (
                <a
                  key={n.id}
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, safeUrl)}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-1.5 group"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                      {n.venueName} · {n.categoryLabel}
                    </span>
                    <span className="font-mono text-slate-400">
                      {formatTimeAgo(n.publishedAt)}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100 group-hover:text-[#0052FF] dark:group-hover:text-[#38BDF8] line-clamp-2">
                    {n.title}
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* SUB-TAB 1: LAUNCHPAD PLATFORMS DIRECTORY */}
      {subTab === 'platforms' && (
        <div className="space-y-5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                {PLATFORM_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPlatformCategory(cat)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      platformCategory === cat
                        ? 'bg-[#0052FF] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter launchpads by KYC requirement"
                value={platformKycFilter}
                onChange={(e) =>
                  setPlatformKycFilter(
                    e.target.value as 'All' | 'Permissionless' | 'KYC Required' | 'Exchange KYC'
                  )
                }
                className="px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0052FF]"
              >
                <option value="All">All KYC Tiers</option>
                <option value="Permissionless">Permissionless</option>
                <option value="KYC Required">KYC Required</option>
                <option value="Exchange KYC">Exchange KYC</option>
              </select>
            </div>

            <div className="relative w-full xl:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={platformSearch}
                onChange={(e) => setPlatformSearch(e.target.value)}
                placeholder="Search Fjord, DAO Maker, Binance..."
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredPlatforms.map((lp) => {
              const safePortalUrl = sanitizeExternalUrl(lp.sourceUrl);
              const safeAnalyticsUrl = lp.analyticsUrl
                ? sanitizeExternalUrl(lp.analyticsUrl)
                : '';
              const matchingSalesCount = idoSales.filter((s) =>
                s.launchpad.toLowerCase().includes(lp.name.toLowerCase().split(' ')[0])
              ).length;

              return (
                <article
                  key={lp.id}
                  className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-4 shadow-sm dark:shadow-none"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                            {lp.category}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span
                            className={`font-medium ${
                              lp.kycRequirement === 'Permissionless'
                                ? 'text-emerald-600 dark:text-[#10B981]'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {lp.kycRequirement}
                          </span>
                          {lp.isFeatured && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F59E0B]">
                              <Star className="w-3 h-3 fill-[#F59E0B]" />
                              Featured
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-1">
                          {safePortalUrl ? (
                            <a
                              href={safePortalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => openExternalUrl(e, safePortalUrl)}
                              className="inline-flex items-center gap-1.5 hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                            >
                              <span>{lp.name}</span>
                              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                            </a>
                          ) : (
                            lp.name
                          )}
                        </h3>
                      </div>
                    </div>

                    {lp.description && (
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
                        {lp.description}
                      </p>
                    )}

                    <div className="space-y-1.5 text-xs pt-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-slate-500 shrink-0">ROI / Model:</span>
                        <span className="text-slate-800 dark:text-slate-200 font-medium text-right">
                          {lp.avgRoiOrTierModel}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-slate-500 shrink-0">Requirement:</span>
                        <span className="text-slate-600 dark:text-slate-300 font-mono text-right">
                          {lp.tokenRequirement}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-slate-500 shrink-0">Chains:</span>
                        <span className="text-slate-600 dark:text-slate-300 text-right">
                          {lp.supportedChains.join(' · ')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3">
                      {safePortalUrl && (
                        <a
                          href={safePortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, safePortalUrl)}
                          className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
                        >
                          <span>Launchpad</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {safeAnalyticsUrl && (
                        <a
                          href={safeAnalyticsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, safeAnalyticsUrl)}
                          className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        >
                          <BarChart2 className="w-3 h-3 text-[#10B981]" />
                          <span>Analytics</span>
                        </a>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleJumpToPlatformSales(lp.name.split(' ')[0])}
                      className="px-2.5 py-1.5 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                    >
                      Sales ({matchingSalesCount})
                    </button>
                  </div>
                </article>
              );
            })}

            {filteredPlatforms.length === 0 && (
              <div className="col-span-full p-10 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-center text-xs text-slate-500 dark:text-slate-400">
                <Layers className="w-5 h-5 text-slate-400 mx-auto mb-2" />
                No launchpad platforms matched your filters.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: ON-CHAIN TOKEN FACTORIES (PUMP.FUN · CLANKER · FOUR.MEME · COINBASE LOBSTAR) */}
      {subTab === 'onchain' && (
        <div className="space-y-5">
          {/* Coinbase DEX / Solana LOBSTAR Live Spotlight */}
          <section className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-sm dark:shadow-none">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                    Coinbase DEX · Solana Spotlight
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono text-teal-600 dark:text-[#14B8A6]">
                    {lobstarPair ? 'Live On-Chain Liquidity Verified' : 'Awaiting Live Pool Sync'}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {lobstarPair ? `${lobstarPair.name} (${lobstarPair.symbol})` : 'Lobstar (LOBSTAR) · Solana DEX Tracked Asset'}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-mono break-all">
                  Mint: AVF9F4C4j8b1Kh4BmNHqybDaHgnZpJ7W7yLvL7hUpump · Pool DEX:{' '}
                  {lobstarPair?.dexId || 'pumpswap'}
                </p>
              </div>

              {lobstarPair ? (
                <div className="flex flex-wrap items-center gap-3 sm:gap-5 font-mono tabular-nums">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-sans">Spot Price</div>
                    <div className="text-base font-bold text-slate-900 dark:text-white">
                      {formatUsd(lobstarPair.priceUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-sans">24h Change</div>
                    <div
                      className={`text-sm font-bold ${
                        lobstarPair.change24hPct >= 0
                          ? 'text-emerald-600 dark:text-[#10B981]'
                          : 'text-rose-600 dark:text-[#EF4444]'
                      }`}
                    >
                      {formatPercent(lobstarPair.change24hPct)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-sans">24h Volume</div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {formatUsd(lobstarPair.volume24hUsd, true)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-sans">Liquidity</div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {formatUsd(lobstarPair.liquidityUsd, true)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-sans">
                    {onScanToken && (
                      <button
                        type="button"
                        onClick={() => onScanToken(lobstarPair.baseAddress, 'solana')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] hover:text-white border border-[#0052FF]/30 text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Scan Safety</span>
                      </button>
                    )}
                    <a
                      href={sanitizeExternalUrl('https://www.coinbase.com/price/lobstar')}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) =>
                        openExternalUrl(e, sanitizeExternalUrl('https://www.coinbase.com/price/lobstar'))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                    >
                      <span>Coinbase Asset Page</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <a
                      href={sanitizeExternalUrl(lobstarPair.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => openExternalUrl(e, sanitizeExternalUrl(lobstarPair.url))}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                    >
                      <span>DexScreener Pool</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {benchmarksLoading ? 'Querying live Solana DEX pair...' : 'Press Sync Live to refresh Coinbase DEX asset telemetry.'}
                </div>
              )}
            </div>
          </section>

          {/* Interactive Protocol Factory Switcher */}
          <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
            <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Permissionless Launch Factories · Pump.fun (Solana) · Clanker (Base) · Four.meme (BSC)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Direct keyless public endpoints tracking newly created tokens, AMM pools, 24h volume, and explorers.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                {(
                  [
                    { id: 'pumpfun', label: `Pump.fun (${pumpPools.length})`, url: 'https://pump.fun' },
                    { id: 'clanker', label: `Clanker (${clankerTokens.length})`, url: 'https://www.clanker.world' },
                    { id: 'fourmeme', label: `Four.meme (${fourMemePairs.length})`, url: 'https://four.meme' },
                  ] as const
                ).map((venue) => (
                  <button
                    key={venue.id}
                    type="button"
                    onClick={() => setOnchainVenue(venue.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      onchainVenue === venue.id
                        ? 'bg-[#0052FF] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {venue.label}
                  </button>
                ))}
              </div>
            </div>

            {onchainVenue === 'pumpfun' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                      <th className="py-3 px-4">Solana Pump.fun Pool</th>
                      <th className="py-3 px-4 text-right">Price</th>
                      <th className="py-3 px-4 text-right">24h %</th>
                      <th className="py-3 px-4 text-right">24h Volume</th>
                      <th className="py-3 px-4 text-right hidden sm:table-cell">Liquidity</th>
                      <th className="py-3 px-4 text-right hidden md:table-cell">FDV</th>
                      <th className="py-3 px-4 text-right">Verify</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-[13px]">
                    {pumpPools.map((p) => {
                      const safeUrl = sanitizeExternalUrl(p.externalUrl);
                      const isUp = p.priceChange24hPct >= 0;
                      return (
                        <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 h-12">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">{p.name}</div>
                            <div className="text-xs font-mono text-slate-400">
                              {p.poolAddress.slice(0, 6)}...{p.poolAddress.slice(-4)}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                            {formatUsd(p.basePriceUsd)}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                              isUp ? 'text-emerald-600 dark:text-[#10B981]' : 'text-rose-600 dark:text-[#EF4444]'
                            }`}
                          >
                            {formatPercent(p.priceChange24hPct)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                            {formatUsd(p.volume24hUsd, true)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                            {formatUsd(p.liquidityUsd, true)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden md:table-cell">
                            {p.fdvUsd ? formatUsd(p.fdvUsd, true) : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              {onScanToken && (
                                <button
                                  type="button"
                                  onClick={() => onScanToken(p.poolAddress, 'solana')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0052FF]/10 hover:bg-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] hover:text-white border border-[#0052FF]/30 text-xs font-semibold transition-colors"
                                >
                                  <ShieldAlert className="w-3 h-3" />
                                  <span>Scan</span>
                                </button>
                              )}
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => openExternalUrl(e, safeUrl)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8]"
                              >
                                <span>GeckoTerminal</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {pumpPools.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                          {benchmarksLoading ? 'Loading live Pump.fun Solana pools...' : 'No live Pump.fun pools returned. Click Sync Live.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {onchainVenue === 'clanker' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                      <th className="py-3 px-4">Base Clanker Deployments</th>
                      <th className="py-3 px-4">Contract (Base)</th>
                      <th className="py-3 px-4 text-right">Deployed</th>
                      <th className="py-3 px-4 text-right">MCap / Est.</th>
                      <th className="py-3 px-4 text-right">Official &amp; Explorer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-[13px]">
                    {clankerTokens.map((t) => {
                      const safeClankerUrl = sanitizeExternalUrl(t.clankerUrl);
                      const safeBaseScan = sanitizeExternalUrl(t.basescanUrl);
                      return (
                        <tr key={t.contractAddress} className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 h-12">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              {t.imageUrl && (
                                <img
                                  src={t.imageUrl}
                                  alt={t.symbol}
                                  referrerPolicy="no-referrer"
                                  className="w-5 h-5 rounded-full bg-slate-100 dark:bg-[#1E293B] object-cover"
                                />
                              )}
                              <div>
                                <span className="font-semibold text-slate-900 dark:text-white">{t.name}</span>
                                <span className="ml-1.5 font-mono text-slate-400">{t.symbol}</span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-300">
                            {t.contractAddress.slice(0, 8)}...{t.contractAddress.slice(-6)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-slate-500 dark:text-slate-400">
                            {formatTimeAgo(t.createdAt)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                            {t.marketCapUsd ? formatUsd(t.marketCapUsd, true) : 'Unindexed'}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              {onScanToken && (
                                <button
                                  type="button"
                                  onClick={() => onScanToken(t.contractAddress, 'base')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0052FF]/10 hover:bg-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] hover:text-white border border-[#0052FF]/30 text-xs font-semibold transition-colors"
                                >
                                  <ShieldAlert className="w-3 h-3" />
                                  <span>Scan Safety</span>
                                </button>
                              )}
                              <a
                                href={safeClankerUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => openExternalUrl(e, safeClankerUrl)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8]"
                              >
                                <span>Clanker</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                              <a
                                href={safeBaseScan}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => openExternalUrl(e, safeBaseScan)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200"
                              >
                                <span>BaseScan</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {clankerTokens.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-slate-400">
                          {benchmarksLoading ? 'Fetching Clanker Base factory launches...' : 'No recent Clanker launches returned. Click Sync Live.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {onchainVenue === 'fourmeme' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                      <th className="py-3 px-4">BNB Chain Pair (Four.meme)</th>
                      <th className="py-3 px-4 text-right">Spot Price</th>
                      <th className="py-3 px-4 text-right">24h %</th>
                      <th className="py-3 px-4 text-right">24h Volume</th>
                      <th className="py-3 px-4 text-right hidden sm:table-cell">Liquidity</th>
                      <th className="py-3 px-4 text-right">Links</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-[13px]">
                    {fourMemePairs.map((pair) => {
                      const safeUrl = sanitizeExternalUrl(pair.url);
                      const isUp = pair.change24hPct >= 0;
                      return (
                        <tr key={pair.id} className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 h-12">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {pair.name || pair.symbol}{' '}
                              <span className="font-mono text-slate-400">{pair.symbol}</span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {pair.chainId.toUpperCase()} · {pair.dexId} · Pool: {pair.pairAddress.slice(0, 6)}...{pair.pairAddress.slice(-4)}
                              {pair.baseAddress ? ` · Token: ${pair.baseAddress.slice(0, 6)}...${pair.baseAddress.slice(-4)}` : ''}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                            {formatUsd(pair.priceUsd)}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                              isUp ? 'text-emerald-600 dark:text-[#10B981]' : 'text-rose-600 dark:text-[#EF4444]'
                            }`}
                          >
                            {formatPercent(pair.change24hPct)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                            {formatUsd(pair.volume24hUsd, true)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                            {formatUsd(pair.liquidityUsd, true)}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              {onScanToken && pair.baseAddress && (
                                <button
                                  type="button"
                                  onClick={() => onScanToken(pair.baseAddress, 'bnb')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0052FF]/10 hover:bg-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] hover:text-white border border-[#0052FF]/30 text-xs font-semibold transition-colors"
                                >
                                  <ShieldAlert className="w-3 h-3" />
                                  <span>Scan</span>
                                </button>
                              )}
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => openExternalUrl(e, safeUrl)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8]"
                              >
                                <span>DexScreener</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                              <a
                                href={sanitizeExternalUrl('https://four.meme')}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => openExternalUrl(e, sanitizeExternalUrl('https://four.meme'))}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200"
                              >
                                <span>Four.meme</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {fourMemePairs.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                          {benchmarksLoading ? 'Querying Four.meme BSC pools...' : 'No live Four.meme BSC markets returned. Click Sync Live.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 3: LIVE COINGECKO LAUNCHPAD ECOSYSTEM TOKENS */}
      {subTab === 'ecosystem' && (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Live Launchpad Ecosystem Tokens · CoinGecko Market Category
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Real-time prices, 24h performance, market caps, and liquidity for top launchpad ecosystem tokens.
              </p>
            </div>
            <span className="text-xs font-mono text-teal-600 dark:text-[#14B8A6]">
              Live · CoinGecko /coins/markets (category=launchpad)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">Launchpad Token</th>
                  <th className="py-3 px-4 text-right">Spot Price</th>
                  <th className="py-3 px-4 text-right">24h %</th>
                  <th className="py-3 px-4 text-right">Market Cap</th>
                  <th className="py-3 px-4 text-right hidden sm:table-cell">24h Volume</th>
                  <th className="py-3 px-4 text-right">Official Page</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-[13px]">
                {ecosystemCoins.map((c, idx) => {
                  const safeUrl = sanitizeExternalUrl(c.officialUrl);
                  const isUp = c.change24hPct >= 0;
                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-12"
                    >
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500">
                        {c.marketCapRank || idx + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          {c.image && (
                            <img
                              src={c.image}
                              alt={c.name}
                              referrerPolicy="no-referrer"
                              className="w-5 h-5 rounded-full bg-slate-100 dark:bg-[#1E293B]"
                            />
                          )}
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {c.name}
                          </span>
                          <span className="font-mono text-slate-400">{c.symbol}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {formatUsd(c.currentPrice)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                          isUp
                            ? 'text-emerald-600 dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-[#EF4444]'
                        }`}
                      >
                        {formatPercent(c.change24hPct)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {formatUsd(c.marketCap, true)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                        {formatUsd(c.volume24h, true)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, safeUrl)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8]"
                        >
                          <span>CoinGecko</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                    </tr>
                  );
                })}
                {ecosystemCoins.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                      {benchmarksLoading
                        ? 'Fetching live CoinGecko Launchpad tokens...'
                        : 'Click Sync Live to refresh CoinGecko launchpad ecosystem tokens.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SUB-TAB 4: ACTIVE & UPCOMING TOKEN SALES */}
      {subTab === 'sales' && (
        <div className="space-y-5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                {(['All', 'Live', 'Upcoming', 'Ended'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      statusFilter === status
                        ? 'bg-[#0052FF] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                {(['All', 'IDO', 'ICO', 'IEO'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      typeFilter === t
                        ? 'bg-slate-900 dark:bg-[#1E293B] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter launchpads by chain"
                value={chainFilter}
                onChange={(e) => setChainFilter(e.target.value as ChainKey)}
                className="px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0052FF]"
              >
                {HEADER_CHAIN_LIST.map((key) => (
                  <option key={key} value={key}>
                    {CHAIN_CONFIGS[key].name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setWatchedOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                  watchedOnly
                    ? 'bg-[#0052FF]/15 border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                    : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Watched ({watchedSales.length})</span>
              </button>
            </div>

            <div className="flex items-center gap-2 w-full xl:w-auto">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#0052FF]/10 border border-[#0052FF]/30 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] shrink-0"
                >
                  <span>{searchQuery}</span>
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <div className="relative flex-1 xl:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search project, ticker, launchpad..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
                />
              </div>
            </div>
          </div>

          <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                    <th className="py-3 px-4">Project / Ticker</th>
                    <th className="py-3 px-4">Type · Launchpad</th>
                    <th className="py-3 px-4">Chain</th>
                    <th className="py-3 px-4 text-right">Token Price</th>
                    <th className="py-3 px-4 text-right">Goal</th>
                    <th className="py-3 px-4">Schedule</th>
                    <th className="py-3 px-4">Access / Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                  {filteredSales.map((sale, idx) => {
                    const isWatched = watchedSales.includes(sale.id);
                    const statusColor =
                      sale.status === 'Live'
                        ? 'text-emerald-600 dark:text-[#10B981]'
                        : sale.status === 'Upcoming'
                        ? 'text-[#0052FF] dark:text-[#38BDF8]'
                        : 'text-slate-400';
                    const safeSaleUrl = sanitizeExternalUrl(sale.sourceUrl || sale.saleUrl);
                    const matched = matchProject(sale.projectName) || matchProject(sale.ticker);

                    return (
                      <tr
                        key={`${sale.id}-${idx}`}
                        className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            {matched && onSelectProject ? (
                              <button
                                type="button"
                                onClick={() => onSelectProject(matched)}
                                className="font-semibold text-slate-900 dark:text-white hover:text-[#0052FF] dark:hover:text-[#38BDF8] text-left"
                              >
                                {sale.projectName}
                              </button>
                            ) : (
                              <a
                                href={safeSaleUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => openExternalUrl(e, safeSaleUrl)}
                                className="font-semibold text-slate-900 dark:text-white hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                              >
                                {sale.projectName}
                              </a>
                            )}
                            {sale.isFeatured && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F59E0B]">
                                <Star className="w-3 h-3 fill-[#F59E0B]" />
                                Featured
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            ${sale.ticker}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {sale.saleType} · {sale.launchpad}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 capitalize">
                          {sale.chain}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white font-medium">
                          <div>{sale.tokenPrice}</div>
                          {(() => {
                            const liveSpot = liveSpotByTicker.get(sale.ticker.toUpperCase());
                            if (!liveSpot) return null;
                            return (
                              <div className="text-xs text-teal-600 dark:text-[#14B8A6]">
                                Live Spot: {formatUsd(liveSpot.price)} ({formatPercent(liveSpot.change24h)})
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                          {sale.fundraisingGoal}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                          {sale.startDate} → {sale.endDate}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <div className={`font-semibold ${statusColor}`}>{sale.status}</div>
                          <div className="text-slate-500 dark:text-slate-400">{sale.kycStatus}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => toggleWatchSale(sale.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors ${
                                isWatched
                                  ? 'bg-[#0052FF]/15 border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                                  : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <Bookmark className="w-3.5 h-3.5" />
                              <span>{isWatched ? 'Watched' : 'Watch Sale'}</span>
                            </button>
                            <a
                              href={safeSaleUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => openExternalUrl(e, safeSaleUrl)}
                              aria-label={`Open ${sale.projectName} launchpad`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8]"
                            >
                              <span>Official</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredSales.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                        <Rocket className="w-5 h-5 text-slate-400 mx-auto mb-2" />
                        No token sales matched your current status, chain, or search filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
