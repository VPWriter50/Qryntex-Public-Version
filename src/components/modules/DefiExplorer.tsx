import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  BarChart3,
  Building2,
  Calculator,
  Download,
  ExternalLink,
  GitBranch,
  Receipt,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { CHAIN_CONFIGS, HEADER_CHAIN_LIST } from '../../data/chains';
import {
  fetchDefiFeesOverview,
  fetchGitHubRepoActivity,
  getModuleProvenance,
} from '../../services/api';
import type {
  ChainKey,
  ChainTvlItem,
  DefiFeesProtocolItem,
  DefiProtocol,
  DefiYieldPool,
  ProjectProfile,
  RwaAssetItem,
} from '../../types';
import { type AiResearchBrief, generateDefiAiBrief } from '../../utils/aiBrief';
import { downloadCsvFile } from '../../utils/csv';
import { formatPercent, formatUsd } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { AiBriefPanel } from '../AiBriefPanel';
import { EcosystemIntegrations } from './EcosystemIntegrations';
import { DataProvenanceBadge } from '../DataProvenanceBadge';
import { EvidenceBadge } from '../EvidenceBadge';
import { ChainTvlDominanceBar } from '../Infographics';
import { PaginationBar } from '../PaginationBar';
import {
  createEmptySnapshot,
  type ProtocolIntelligenceSnapshot,
  type ProtocolKey,
} from '../../services/protocolIntelligence';
import {
  getSavedYieldPoolIds,
  toggleSavedYieldPool,
} from '../../services/retentionStore';

interface DefiExplorerProps {
  selectedChain: ChainKey;
  onSelectChain: (chain: ChainKey) => void;
  protocols: DefiProtocol[];
  yields: DefiYieldPool[];
  chainTvls: ChainTvlItem[];
  rwaAssets?: RwaAssetItem[];
  projects?: ProjectProfile[];
  isLoading: boolean;
  isPro: boolean;
  onRefresh: () => void;
  onOpenProModal: () => void;
  onSelectProject?: (project: ProjectProfile) => void;
  onAskIntelligence?: (question: string) => void;
}

type DefiTab = 'protocols' | 'yields' | 'fees' | 'rwa' | 'chains' | 'integrations';
const PAGE_SIZE = 20;

const QUICK_CHAIN_PILLS: ChainKey[] = [
  'all',
  'base',
  'ethereum',
  'solana',
  'arbitrum',
  'optimism',
  'polygon',
  'bnb',
  'avalanche',
  'sui',
  'ton',
  'linea',
];

export const DefiExplorer: React.FC<DefiExplorerProps> = ({
  selectedChain,
  onSelectChain,
  protocols,
  yields,
  chainTvls,
  rwaAssets = [],
  projects = [],
  isLoading,
  isPro,
  onRefresh,
  onOpenProModal,
  onSelectProject,
  onAskIntelligence,
}) => {
  const [activeTab, setActiveTab] = useState<DefiTab>('protocols');
  const [aiBrief, setAiBrief] = useState<AiResearchBrief | null>(null);

  const defiAnalytics = useMemo(() => {
    const catMap = new Map<string, { tvl: number; count: number }>();
    let totalProtocolTvl = 0;
    for (const p of protocols) {
      if (!Number.isFinite(p.tvl) || p.tvl <= 0) continue;
      const cat = p.category || 'Other';
      const curr = catMap.get(cat) || { tvl: 0, count: 0 };
      curr.tvl += p.tvl;
      curr.count += 1;
      catMap.set(cat, curr);
      totalProtocolTvl += p.tvl;
    }
    const categories = Array.from(catMap.entries())
      .map(([name, stats]) => ({
        name,
        tvl: stats.tvl,
        count: stats.count,
        sharePct: totalProtocolTvl > 0 ? (stats.tvl / totalProtocolTvl) * 100 : 0,
      }))
      .sort((a, b) => b.tvl - a.tvl)
      .slice(0, 6);
    const maxCatTvl = Math.max(1, ...categories.map((c) => c.tvl));

    const liquidPools = yields
      .filter((y) => Number.isFinite(y.tvlUsd) && y.tvlUsd >= 1_000_000 && Number.isFinite(y.apy) && y.apy > 0 && y.apy < 500)
      .sort((a, b) => b.apy - a.apy);
    const topPool = liquidPools[0] || null;
    const topStablePool = liquidPools.find((y) => y.stablecoin) || null;
    const cohort = liquidPools.slice(0, 20);
    const avgCohortApy =
      cohort.length > 0 ? cohort.reduce((s, y) => s + y.apy, 0) / cohort.length : 0;

    return {
      categories,
      maxCatTvl,
      topPool,
      topStablePool,
      avgCohortApy,
      liquidCount: liquidPools.length,
    };
  }, [protocols, yields]);
  const [protocolSearch, setProtocolSearch] = useState('');
  const [protocolSort, setProtocolSort] = useState<'tvl' | 'change_1d' | 'change_7d'>('tvl');
  const [protocolPage, setProtocolPage] = useState(1);

  const [stablecoinsOnly, setStablecoinsOnly] = useState(false);
  const [minTvl1M, setMinTvl1M] = useState(true);
  const [savedYieldsOnly, setSavedYieldsOnly] = useState(false);
  const [savedYieldIds, setSavedYieldIds] = useState<string[]>(() => getSavedYieldPoolIds());
  const [yieldDepositUsd, setYieldDepositUsd] = useState<string>('10000');
  const [yieldHorizonDays, setYieldHorizonDays] = useState<30 | 90 | 365>(365);
  const [yieldSearch, setYieldSearch] = useState('');
  const [yieldSort, setYieldSort] = useState<'apy' | 'tvl'>('apy');
  const [yieldPage, setYieldPage] = useState(1);

  const handleToggleSaveYield = (poolId: string) => {
    setSavedYieldIds(toggleSavedYieldPool(poolId));
  };

  const [feesList, setFeesList] = useState<DefiFeesProtocolItem[]>([]);
  const [feesLoading, setFeesLoading] = useState(false);
  const [feesSearch, setFeesSearch] = useState('');
  const [feesSort, setFeesSort] = useState<'total24h' | 'total7d' | 'revenue24h'>('total24h');
  const [feesPage, setFeesPage] = useState(1);

  const [protocolSnap, setProtocolSnap] = useState<ProtocolIntelligenceSnapshot>(() =>
    createEmptySnapshot()
  );
  const [protocolSnapLoading, setProtocolSnapLoading] = useState(false);

  const [rwaSearch, setRwaSearch] = useState('');
  const [rwaClass, setRwaClass] = useState<string>('All');

  const [chainSearch, setChainSearch] = useState('');
  const [chainPage, setChainPage] = useState(1);

  const [inspectedProtocol, setInspectedProtocol] = useState<DefiProtocol | null>(null);
  const [repoInput, setRepoInput] = useState('');
  const [repoLoading, setRepoLoading] = useState(false);
  const [repoStats, setRepoStats] = useState<{
    full_name: string;
    stargazers_count: number;
    forks_count: number;
    open_issues_count: number;
    pushed_at: string;
    html_url: string;
  } | null>(null);
  const [repoError, setRepoError] = useState<string | null>(null);

  useEffect(() => {
    setProtocolPage(1);
    setYieldPage(1);
  }, [selectedChain, protocolSearch, protocolSort, yieldSearch, stablecoinsOnly, minTvl1M, savedYieldsOnly, yieldSort]);

  useEffect(() => {
    setChainPage(1);
  }, [chainSearch]);

  useEffect(() => {
    setFeesPage(1);
  }, [feesSearch, feesSort]);

  useEffect(() => {
    if (activeTab === 'fees' && feesList.length === 0 && !feesLoading) {
      setFeesLoading(true);
      fetchDefiFeesOverview().then((res) => {
        setFeesList(res.data);
        setFeesLoading(false);
      });
    }
  }, [activeTab, feesList.length, feesLoading]);

  const targetLlamaChain =
    selectedChain === 'all'
      ? null
      : (CHAIN_CONFIGS[selectedChain].llamaName || selectedChain).toLowerCase();

  const matchProject = (nameOrSymbol: string): ProjectProfile | undefined => {
    const clean = nameOrSymbol.trim().toLowerCase();
    return projects.find(
      (p) =>
        p.name.toLowerCase() === clean ||
        p.ticker.toLowerCase() === clean ||
        p.slug.toLowerCase() === clean
    );
  };

  const openProtocolInspector = (p: DefiProtocol) => {
    setInspectedProtocol(p);
    const matched = matchProject(p.name) || matchProject(p.symbol || '');
    const defaultRepo = matched?.githubRepo || '';
    setRepoInput(defaultRepo);
    setRepoStats(null);
    setRepoError(null);
    if (defaultRepo) {
      setRepoLoading(true);
      fetchGitHubRepoActivity(defaultRepo).then((res) => {
        setRepoLoading(false);
        if (res) setRepoStats(res);
        else setRepoError('GitHub repo unavailable on public unauthenticated API.');
      });
    }
  };

  const handleInspectGithub = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = repoInput.trim().replace(/^https?:\/\/github\.com\//i, '');
    if (!clean.includes('/')) {
      setRepoError('Enter owner/repo format (e.g., Uniswap/v3-core).');
      return;
    }
    setRepoLoading(true);
    setRepoError(null);
    const res = await fetchGitHubRepoActivity(clean);
    setRepoLoading(false);
    if (res) setRepoStats(res);
    else {
      setRepoStats(null);
      setRepoError('Repository not found or GitHub public API rate-limited.');
    }
  };

  const filteredProtocols = useMemo(() => {
    return protocols
      .filter((p) => {
        if (targetLlamaChain) {
          if (!p.chains.some((c) => c.toLowerCase() === targetLlamaChain)) {
            return false;
          }
        }
        if (protocolSearch.trim()) {
          const q = protocolSearch.toLowerCase();
          return (
            p.name.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            (p.symbol && p.symbol.toLowerCase().includes(q))
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (protocolSort === 'change_1d') return (b.change_1d ?? -999) - (a.change_1d ?? -999);
        if (protocolSort === 'change_7d') return (b.change_7d ?? -999) - (a.change_7d ?? -999);
        return b.tvl - a.tvl;
      });
  }, [protocols, targetLlamaChain, protocolSearch, protocolSort]);

  const pagedProtocols = useMemo(() => {
    const start = (protocolPage - 1) * PAGE_SIZE;
    return filteredProtocols.slice(start, start + PAGE_SIZE);
  }, [filteredProtocols, protocolPage]);

  const filteredYields = useMemo(() => {
    const savedSet = new Set(savedYieldIds);
    return yields
      .filter((pool) => {
        if (savedYieldsOnly && !savedSet.has(pool.pool)) return false;
        if (minTvl1M && !savedYieldsOnly && pool.tvlUsd < 1_000_000) return false;
        if (stablecoinsOnly && !pool.stablecoin) return false;
        if (targetLlamaChain && !savedYieldsOnly && pool.chain.toLowerCase() !== targetLlamaChain) {
          return false;
        }
        if (yieldSearch.trim()) {
          const q = yieldSearch.toLowerCase();
          return (
            pool.project.toLowerCase().includes(q) ||
            pool.symbol.toLowerCase().includes(q) ||
            pool.chain.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => (yieldSort === 'tvl' ? b.tvlUsd - a.tvlUsd : b.apy - a.apy));
  }, [yields, minTvl1M, stablecoinsOnly, savedYieldsOnly, savedYieldIds, targetLlamaChain, yieldSearch, yieldSort]);

  const yieldEstimator = useMemo(() => {
    const raw = Number(yieldDepositUsd.replace(/[^0-9.]/g, ''));
    const principal = Number.isFinite(raw) && raw > 0 ? Math.min(raw, 100_000_000) : 0;
    const savedPools = yields.filter(
      (y) => savedYieldIds.includes(y.pool) && Number.isFinite(y.apy) && y.apy > 0
    );
    const basisPools =
      savedPools.length > 0
        ? savedPools
        : filteredYields.filter((y) => Number.isFinite(y.apy) && y.apy > 0).slice(0, 1);
    const rawApy =
      basisPools.length > 0
        ? basisPools.reduce((sum, p) => sum + p.apy, 0) / basisPools.length
        : 0;
    const effectiveApy = Math.min(rawApy, 200);
    const estYield = principal * (effectiveApy / 100) * (yieldHorizonDays / 365);
    const endingTotal = principal + estYield;
    const sourceLabel =
      savedPools.length > 0
        ? `Avg of ${savedPools.length} starred pool${savedPools.length === 1 ? '' : 's'}`
        : basisPools[0]
          ? `Top match: ${basisPools[0].project.replace(/-/g, ' ')} (${basisPools[0].symbol})`
          : 'No active pools';
    return { principal, rawApy, effectiveApy, estYield, endingTotal, sourceLabel, isCapped: rawApy > 200 };
  }, [yieldDepositUsd, yieldHorizonDays, yields, savedYieldIds, filteredYields]);

  const pagedYields = useMemo(() => {
    const start = (yieldPage - 1) * PAGE_SIZE;
    return filteredYields.slice(start, start + PAGE_SIZE);
  }, [filteredYields, yieldPage]);

  const filteredFees = useMemo(() => {
    const q = feesSearch.trim().toLowerCase();
    return feesList
      .filter((item) => {
        if (targetLlamaChain && item.chains && item.chains.length > 0) {
          if (!item.chains.some((c) => c.toLowerCase() === targetLlamaChain)) return false;
        }
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          (item.displayName || '').toLowerCase().includes(q) ||
          (item.category || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (feesSort === 'total7d') return (b.total7d ?? -1) - (a.total7d ?? -1);
        if (feesSort === 'revenue24h') return (b.revenue24h ?? -1) - (a.revenue24h ?? -1);
        return (b.total24h ?? -1) - (a.total24h ?? -1);
      });
  }, [feesList, feesSearch, feesSort, targetLlamaChain]);

  const pagedFees = useMemo(() => {
    const start = (feesPage - 1) * PAGE_SIZE;
    return filteredFees.slice(start, start + PAGE_SIZE);
  }, [filteredFees, feesPage]);

  const filteredRwa = useMemo(() => {
    const q = rwaSearch.trim().toLowerCase();
    return rwaAssets.filter((item) => {
      if (rwaClass !== 'All' && item.assetClass !== rwaClass) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.issuer.toLowerCase().includes(q) ||
        item.tokenTicker.toLowerCase().includes(q) ||
        item.chains.some((ch) => ch.toLowerCase().includes(q))
      );
    });
  }, [rwaAssets, rwaSearch, rwaClass]);

  const totalChainTvl = useMemo(
    () => chainTvls.reduce((sum, c) => sum + c.tvl, 0),
    [chainTvls]
  );

  const totalFees24h = useMemo(() => {
    if (!feesList.length) return null;
    return feesList.reduce(
      (sum, f) => sum + (typeof f.total24h === 'number' && Number.isFinite(f.total24h) ? f.total24h : 0),
      0
    );
  }, [feesList]);

  const directAdapterKeys: ProtocolKey[] = [
    'aave',
    'morpho',
    'uniswap',
    'lido',
    'circle',
    'pendle',
    'raydium',
    'jupiter',
    'hyperliquid',
  ];
  const healthyDirectSources = useMemo(
    () =>
      directAdapterKeys.filter(
        (k) =>
          protocolSnap.sources[k].status === 'live' ||
          protocolSnap.sources[k].status === 'cached'
      ).length,
    [protocolSnap]
  );

  const hlTopVol24h = useMemo(() => {
    if (!protocolSnap.hyperliquidMarkets.length) return null;
    return protocolSnap.hyperliquidMarkets.reduce(
      (sum, m) => sum + (m.volume24hNotionalUsd ?? 0),
      0
    );
  }, [protocolSnap.hyperliquidMarkets]);

  const filteredChainTvls = useMemo(() => {
    const q = chainSearch.trim().toLowerCase();
    if (!q) return chainTvls;
    return chainTvls.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.tokenSymbol || '').toLowerCase().includes(q)
    );
  }, [chainTvls, chainSearch]);

  const pagedChainTvls = useMemo(() => {
    const start = (chainPage - 1) * PAGE_SIZE;
    return filteredChainTvls.slice(start, start + PAGE_SIZE);
  }, [filteredChainTvls, chainPage]);

  const handleExportProtocolsCsv = () => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    downloadCsvFile(
      `qryntex-protocols-${selectedChain}.csv`,
      ['Rank', 'Protocol', 'Symbol', 'Category', 'Chains', 'TVL_USD', 'Change_1d_Pct', 'Change_7d_Pct', 'URL'],
      filteredProtocols.map((p, idx) => [
        idx + 1,
        p.name,
        p.symbol,
        p.category,
        p.chains.join(' | '),
        p.tvl,
        p.change_1d ?? '',
        p.change_7d ?? '',
        p.url,
      ])
    );
  };

  const handleExportYieldsCsv = () => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    downloadCsvFile(
      `qryntex-yields-${selectedChain}.csv`,
      ['Chain', 'Project', 'Symbol', 'Pool_TVL_USD', 'Total_APY_Pct', 'Base_APY_Pct', 'Reward_APY_Pct', 'Stablecoin'],
      filteredYields.map((pool) => [
        pool.chain,
        pool.project,
        pool.symbol,
        pool.tvlUsd,
        pool.apy.toFixed(2),
        (pool.apyBase ?? 0).toFixed(2),
        (pool.apyReward ?? 0).toFixed(2),
        pool.stablecoin ? 'Yes' : 'No',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              DeFi &amp; Protocol Intelligence
            </h2>
            <DataProvenanceBadge
              provenance={getModuleProvenance(
                ['src-defillama-protocols', 'src-defillama-yields', 'src-defillama', 'src-defillama-fees'],
                'DefiLlama'
              )}
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Institutional TVL, yields, fees, tokenized RWAs, chain dominance, and direct read-only telemetry across 9 core protocols.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            {(
              [
                { id: 'protocols', label: `Protocol TVL (${filteredProtocols.length})` },
                { id: 'yields', label: `Yield & APY (${filteredYields.length})` },
                { id: 'fees', label: `Fees & Revenue` },
                { id: 'rwa', label: `RWA (${rwaAssets.length})` },
                { id: 'chains', label: `Chain TVL (${chainTvls.length})` },
                { id: 'integrations', label: 'Protocol Intelligence (9)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setAiBrief(
                generateDefiAiBrief({
                  selectedChain,
                  protocols,
                  yields,
                  chainTvls,
                })
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-[#0052FF]/40 hover:border-[#0052FF] text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] transition-colors min-h-[38px] whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Generate AI Research Brief</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onRefresh();
              if (activeTab === 'fees') {
                setFeesLoading(true);
                fetchDefiFeesOverview().then((res) => {
                  setFeesList(res.data);
                  setFeesLoading(false);
                });
              }
            }}
            disabled={isLoading || feesLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 dark:hover:border-slate-600 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[38px] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading || feesLoading ? 'animate-spin' : ''}`} />
            <span>Sync DefiLlama</span>
          </button>
        </div>
      </div>

      {aiBrief && <AiBriefPanel brief={aiBrief} onClose={() => setAiBrief(null)} />}

      {/* Non-Double-Counted Intelligence Overview KPI Strip */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Tracked Protocols</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {protocols.length > 0 ? protocols.length.toLocaleString() : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">DefiLlama index</div>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Aggregate Chain TVL</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {totalChainTvl > 0 ? formatUsd(totalChainTvl, true) : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Single source · {chainTvls.length} chains
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Yield Pools</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-600 dark:text-[#10B981]">
            {yields.length > 0 ? yields.length.toLocaleString() : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">DefiLlama Yields</div>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">24h Volume / Fees</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {totalFees24h !== null
              ? formatUsd(totalFees24h, true)
              : hlTopVol24h !== null
                ? formatUsd(hlTopVol24h, true)
                : 'On demand'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {totalFees24h !== null
              ? 'DefiLlama 24h fees'
              : hlTopVol24h !== null
                ? 'Hyperliquid top-40'
                : 'Open Fees tab'}
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">RWA Instruments</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {rwaAssets.length}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Tokenized products</div>
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('integrations')}
          className="text-left rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] dark:hover:border-[#38BDF8] p-4 shadow-sm dark:shadow-none transition-colors"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Direct Adapters</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
            {protocolSnap.fetchedAt ? `${healthyDirectSources}/9` : '9 Ready'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {protocolSnap.fetchedAt
              ? protocolSnap.fromCache
                ? 'Cached · click view'
                : 'Live · click view'
              : 'Open Protocol Intel'}
          </div>
        </button>
      </section>

      {/* Protocol Category TVL Breakdown & Liquid Yield Highlights */}
      {(defiAnalytics.categories.length > 0 || defiAnalytics.topPool) && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {defiAnalytics.categories.length > 0 && (
            <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
                    <span>TVL Concentration by DeFi Category</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Top 6 categories across {protocols.length} indexed protocols
                  </p>
                </div>
                {onAskIntelligence && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskIntelligence(
                        `Analyze DeFi sector TVL rotation using current leading categories: ${defiAnalytics.categories
                          .map((c) => `${c.name} (${formatUsd(c.tvl, true)}, ${c.sharePct.toFixed(1)}%)`)
                          .join(', ')}. Where is institutional liquidity concentrating?`
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Ask AI</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5">
                {defiAnalytics.categories.map((cat) => {
                  const widthPct = Math.max(4, (cat.tvl / defiAnalytics.maxCatTvl) * 100);
                  return (
                    <div key={cat.name} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {cat.name}{' '}
                          <span className="text-slate-400 font-normal">({cat.count})</span>
                        </span>
                        <span className="font-mono tabular-nums text-slate-900 dark:text-white shrink-0">
                          {formatUsd(cat.tvl, true)}{' '}
                          <span className="text-slate-500 dark:text-slate-400">
                            {cat.sharePct.toFixed(1)}%
                          </span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#070B12] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0052FF] dark:bg-[#38BDF8] transition-all"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Liquid Yield Intelligence
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Filtered to pools with &ge; $1M TVL &amp; &lt;500% APY
                </p>
              </div>
              {onAskIntelligence && (
                <button
                  type="button"
                  onClick={() =>
                    onAskIntelligence(
                      'Compare the best risk-adjusted DeFi yield opportunities above $1M TVL today, including stablecoin pools and smart contract risks.'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Ask AI About Yields</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Top Liquid APY</div>
                <div className="font-mono text-base font-bold tabular-nums text-emerald-600 dark:text-[#10B981] mt-0.5">
                  {defiAnalytics.topPool ? `${defiAnalytics.topPool.apy.toFixed(1)}%` : '—'}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                  {defiAnalytics.topPool
                    ? `${defiAnalytics.topPool.project} · ${defiAnalytics.topPool.chain}`
                    : 'Loading pools'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Top Stablecoin APY
                </div>
                <div className="font-mono text-base font-bold tabular-nums text-[#0052FF] dark:text-[#38BDF8] mt-0.5">
                  {defiAnalytics.topStablePool
                    ? `${defiAnalytics.topStablePool.apy.toFixed(1)}%`
                    : '—'}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                  {defiAnalytics.topStablePool
                    ? `${defiAnalytics.topStablePool.project} · ${defiAnalytics.topStablePool.symbol}`
                    : `${defiAnalytics.liquidCount} liquid pools`}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-[#1E293B]">
              <span>
                Top-20 cohort avg:{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {defiAnalytics.avgCohortApy > 0
                    ? `${defiAnalytics.avgCohortApy.toFixed(1)}%`
                    : '—'}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('yields')}
                className="font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline"
              >
                Explore all yields
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Inline Chain Quick-Filter Strip (DefiLlama tabs only) */}
      {activeTab !== 'integrations' && (
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_CHAIN_PILLS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onSelectChain(key)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                selectedChain === key
                  ? 'bg-[#0052FF] border-[#0052FF] text-white'
                  : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:text-white'
              }`}
            >
              {CHAIN_CONFIGS[key].shortName}
            </button>
          ))}
          <select
            aria-label="Filter DeFi explorer by any of 30+ networks"
            value={selectedChain}
            onChange={(e) => onSelectChain(e.target.value as ChainKey)}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] focus:outline-none focus:border-[#0052FF]"
          >
            {HEADER_CHAIN_LIST.map((key) => (
              <option key={key} value={key}>
                {CHAIN_CONFIGS[key].name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* TAB 1: PROTOCOL TVL LEADERBOARD */}
      {activeTab === 'protocols' && (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Protocol TVL Leaderboard · {CHAIN_CONFIGS[selectedChain].shortName}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {filteredProtocols.length} indexed protocols · Click any protocol to inspect TVL &amp; GitHub activity
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={protocolSearch}
                  onChange={(e) => setProtocolSearch(e.target.value)}
                  placeholder="Search protocol or category..."
                  className="pl-8 pr-3 py-1.5 w-52 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <button
                type="button"
                onClick={handleExportProtocolsCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#F59E0B] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>{isPro ? 'Export CSV' : 'Export CSV (Pro)'}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">Protocol</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 hidden md:table-cell">Deployments</th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setProtocolSort('tvl')}
                      className={`inline-flex items-center gap-1 hover:text-[#0052FF] dark:hover:text-[#38BDF8] ${
                        protocolSort === 'tvl' ? 'text-[#0052FF] dark:text-[#38BDF8]' : ''
                      }`}
                    >
                      <span>Total TVL</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setProtocolSort('change_1d')}
                      className={`inline-flex items-center gap-1 hover:text-[#0052FF] dark:hover:text-[#38BDF8] ${
                        protocolSort === 'change_1d' ? 'text-[#0052FF] dark:text-[#38BDF8]' : ''
                      }`}
                    >
                      <span>1d Change</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right hidden sm:table-cell">
                    <button
                      type="button"
                      onClick={() => setProtocolSort('change_7d')}
                      className={`inline-flex items-center gap-1 hover:text-[#0052FF] dark:hover:text-[#38BDF8] ${
                        protocolSort === 'change_7d' ? 'text-[#0052FF] dark:text-[#38BDF8]' : ''
                      }`}
                    >
                      <span>7d Change</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                {pagedProtocols.map((p, idx) => {
                  const c1d = p.change_1d ?? 0;
                  const c7d = p.change_7d ?? 0;
                  const matched = matchProject(p.name) || matchProject(p.symbol || '');
                  const safeUrl = sanitizeExternalUrl(
                    p.url || `https://defillama.com/protocol/${encodeURIComponent(p.name.toLowerCase())}`
                  );
                  return (
                    <tr
                      key={p.id}
                      className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-11"
                    >
                      <td className="py-3.5 px-4 text-xs font-mono text-slate-500 tabular-nums">
                        {(protocolPage - 1) * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          {matched && onSelectProject ? (
                            <button
                              type="button"
                              onClick={() => onSelectProject(matched)}
                              className="font-medium text-slate-900 dark:text-slate-100 hover:text-[#0052FF] dark:hover:text-[#38BDF8] text-left"
                            >
                              {p.name}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openProtocolInspector(p)}
                              className="font-medium text-slate-900 dark:text-slate-100 hover:text-[#0052FF] dark:hover:text-[#38BDF8] text-left"
                            >
                              {p.name}
                            </button>
                          )}
                          {p.symbol && p.symbol !== '-' && (
                            <span className="text-xs font-mono text-slate-400">{p.symbol}</span>
                          )}
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, safeUrl)}
                            aria-label={`Open ${p.name}`}
                            className="text-slate-400 hover:text-[#0052FF] dark:hover:text-slate-200"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {p.category}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 hidden md:table-cell max-w-[180px] truncate">
                        {p.chains.slice(0, 4).join(', ')}
                        {p.chains.length > 4 ? ` +${p.chains.length - 4}` : ''}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                        {formatUsd(p.tvl, true)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums text-xs font-medium ${
                          c1d >= 0
                            ? 'text-emerald-600 dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-[#EF4444]'
                        }`}
                      >
                        {formatPercent(c1d)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums text-xs font-medium hidden sm:table-cell ${
                          c7d >= 0
                            ? 'text-emerald-600 dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-[#EF4444]'
                        }`}
                      >
                        {formatPercent(c7d)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openProtocolInspector(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200"
                        >
                          <GitBranch className="w-3 h-3 text-[#0052FF] dark:text-[#38BDF8]" />
                          <span>Detail</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {pagedProtocols.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      No protocols matched your current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <PaginationBar
            currentPage={protocolPage}
            totalItems={filteredProtocols.length}
            pageSize={PAGE_SIZE}
            onPageChange={setProtocolPage}
            itemLabel="protocols"
          />
        </section>
      )}

      {/* TAB 2: MULTI-CHAIN YIELD & APY FINDER */}
      {activeTab === 'yields' && (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Yield &amp; APY Finder · {CHAIN_CONFIGS[selectedChain].shortName}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Live DefiLlama liquidity pools with automated high-APY / low-TVL risk flags
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={yieldSearch}
                  onChange={(e) => setYieldSearch(e.target.value)}
                  placeholder="Filter pool or project..."
                  className="pl-8 pr-3 py-1.5 w-44 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <button
                type="button"
                onClick={() => setMinTvl1M((v) => !v)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  minTvl1M
                    ? 'bg-[#0052FF] border-[#0052FF] text-white'
                    : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                }`}
              >
                TVL &gt; $1M
              </button>
              <button
                type="button"
                onClick={() => setStablecoinsOnly((v) => !v)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  stablecoinsOnly
                    ? 'bg-emerald-50 dark:bg-[#10B981]/20 border-[#10B981] text-emerald-700 dark:text-[#10B981]'
                    : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                }`}
              >
                Stablecoins Only
              </button>
              <button
                type="button"
                onClick={() => setSavedYieldsOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  savedYieldsOnly
                    ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300'
                    : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${savedYieldsOnly ? 'fill-current' : ''}`} />
                <span>Saved ({savedYieldIds.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setYieldSort((s) => (s === 'apy' ? 'tvl' : 'apy'))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                <span>Sort: {yieldSort === 'apy' ? 'Highest APY' : 'Highest TVL'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportYieldsCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#F59E0B] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>{isPro ? 'Export CSV' : 'Export CSV (Pro)'}</span>
              </button>
            </div>
          </div>

          {/* Live APY Earnings Estimator */}
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#070B12]/60 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#0052FF]" />
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  APY Earnings Estimator
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  · {yieldEstimator.sourceLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <span>Deposit</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={yieldDepositUsd}
                    onChange={(e) => setYieldDepositUsd(e.target.value)}
                    aria-label="Deposit amount in USD"
                    className="w-28 px-2.5 py-1 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                  />
                </label>
                {[1000, 10000, 50000, 100000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setYieldDepositUsd(String(amt))}
                    className="px-2 py-1 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300"
                  >
                    ${amt >= 1000 ? `${amt / 1000}k` : amt}
                  </button>
                ))}
                <div className="flex items-center gap-1 p-0.5 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                  {([30, 90, 365] as const).map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setYieldHorizonDays(days)}
                      className={`px-2 py-0.5 rounded text-xs font-medium ${
                        yieldHorizonDays === days
                          ? 'bg-[#0052FF] text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {days === 365 ? '1y' : `${days}d`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-5 shrink-0">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Est. APY</div>
                <div className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                  {yieldEstimator.effectiveApy.toFixed(2)}%
                  {yieldEstimator.isCapped ? ' cap' : ''}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Est. Yield ({yieldHorizonDays === 365 ? '1y' : `${yieldHorizonDays}d`})
                </div>
                <div className="font-mono tabular-nums text-sm font-bold text-emerald-600 dark:text-[#10B981]">
                  +{formatUsd(yieldEstimator.estYield, true)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Projected Total</div>
                <div className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                  {formatUsd(yieldEstimator.endingTotal, true)}
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                  <th className="py-3 px-3 w-10 text-center">Save</th>
                  <th className="py-3 px-4">Chain</th>
                  <th className="py-3 px-4">Project</th>
                  <th className="py-3 px-4">Pool Symbol</th>
                  <th className="py-3 px-4 text-right">Pool TVL</th>
                  <th className="py-3 px-4 text-right">Total APY</th>
                  <th className="py-3 px-4 text-right hidden sm:table-cell">Base / Reward</th>
                  <th className="py-3 px-4 text-right">Risk Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                {pagedYields.map((pool) => {
                  const isElevatedRisk = pool.apy > 50 || pool.tvlUsd < 1_000_000;
                  const isSaved = savedYieldIds.includes(pool.pool);
                  return (
                    <tr
                      key={pool.pool}
                      className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-11"
                    >
                      <td className="py-3.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleSaveYield(pool.pool)}
                          aria-label={isSaved ? `Remove ${pool.project} ${pool.symbol} from saved yields` : `Save ${pool.project} ${pool.symbol} yield pool`}
                          className={`p-1 rounded hover:bg-slate-200/60 dark:hover:bg-[#1E293B] transition-colors ${
                            isSaved ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-600 dark:text-slate-300">
                        {pool.chain}
                      </td>
                      <td className="py-3.5 px-4 text-sm font-medium capitalize">
                        <a
                          href={sanitizeExternalUrl(
                            `https://defillama.com/yields?project=${encodeURIComponent(pool.project)}`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) =>
                            openExternalUrl(
                              e,
                              `https://defillama.com/yields?project=${encodeURIComponent(pool.project)}`
                            )
                          }
                          className="inline-flex items-center gap-1.5 text-slate-900 dark:text-white hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                        >
                          <span>{pool.project.replace(/-/g, ' ')}</span>
                          <ExternalLink className="w-3 h-3 text-slate-400" />
                        </a>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-mono text-xs text-slate-800 dark:text-slate-200">
                          {pool.symbol}
                        </span>
                        {pool.stablecoin && (
                          <span className="ml-2 text-xs text-emerald-600 dark:text-[#10B981]">
                            · Stable
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                        {formatUsd(pool.tvlUsd, true)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-sm font-semibold text-emerald-600 dark:text-[#10B981]">
                        {pool.apy.toFixed(2)}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 hidden sm:table-cell">
                        {(pool.apyBase ?? 0).toFixed(2)}% / {(pool.apyReward ?? 0).toFixed(2)}%
                      </td>
                      <td className="py-3.5 px-4 text-right text-xs">
                        {isElevatedRisk ? (
                          <span
                            title={
                              pool.apy > 50
                                ? 'High APY (>50%) often depends on volatile emissions or high IL risk.'
                                : 'Pool TVL below $1M increases slippage and liquidity risk.'
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-medium"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>{pool.apy > 50 ? 'High APY Risk' : 'Thin TVL'}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-emerald-600 dark:text-[#10B981] font-medium">
                            Standard
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {pagedYields.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      {savedYieldsOnly && savedYieldIds.length === 0
                        ? 'Star any yield pool to track it here and compute your saved average APY.'
                        : `No pools matched your filters on ${CHAIN_CONFIGS[selectedChain].shortName}.`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <PaginationBar
            currentPage={yieldPage}
            totalItems={filteredYields.length}
            pageSize={PAGE_SIZE}
            onPageChange={setYieldPage}
            itemLabel="yield pools"
          />
        </section>
      )}

      {/* TAB 3: PROTOCOL FEES & REVENUE */}
      {activeTab === 'fees' && (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Receipt className="w-4 h-4 text-[#0052FF]" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Protocol Fees &amp; Revenue Overview
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real economic value generated across DEXs, stablecoins, lending &amp; perps via DefiLlama Fees API
                </p>
              </div>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={feesSearch}
                onChange={(e) => setFeesSearch(e.target.value)}
                placeholder="Search protocol or category..."
                className="pl-8 pr-3 py-1.5 w-48 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">Protocol</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 hidden md:table-cell">Chains</th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setFeesSort('total24h')}
                      className={`inline-flex items-center gap-1 hover:text-[#0052FF] dark:hover:text-[#38BDF8] ${
                        feesSort === 'total24h' ? 'text-[#0052FF] dark:text-[#38BDF8]' : ''
                      }`}
                    >
                      <span>24h Fees</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right hidden sm:table-cell">
                    <button
                      type="button"
                      onClick={() => setFeesSort('total7d')}
                      className={`inline-flex items-center gap-1 hover:text-[#0052FF] dark:hover:text-[#38BDF8] ${
                        feesSort === 'total7d' ? 'text-[#0052FF] dark:text-[#38BDF8]' : ''
                      }`}
                    >
                      <span>7d Fees</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setFeesSort('revenue24h')}
                      className={`inline-flex items-center gap-1 hover:text-[#0052FF] dark:hover:text-[#38BDF8] ${
                        feesSort === 'revenue24h' ? 'text-[#0052FF] dark:text-[#38BDF8]' : ''
                      }`}
                    >
                      <span>24h Revenue</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                {pagedFees.map((f, idx) => (
                  <tr
                    key={`${f.name}-${idx}`}
                    className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-11"
                  >
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-500 tabular-nums">
                      {(feesPage - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="py-3.5 px-4 font-semibold">
                      <a
                        href={sanitizeExternalUrl(
                          `https://defillama.com/protocol/${encodeURIComponent(
                            f.name.toLowerCase().replace(/\s+/g, '-')
                          )}`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) =>
                          openExternalUrl(
                            e,
                            `https://defillama.com/protocol/${encodeURIComponent(
                              f.name.toLowerCase().replace(/\s+/g, '-')
                            )}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 text-slate-900 dark:text-white hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                      >
                        <span>{f.displayName || f.name}</span>
                        <ExternalLink className="w-3 h-3 text-slate-400" />
                      </a>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {f.category || 'Protocol'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 hidden md:table-cell max-w-[180px] truncate">
                      {f.chains && f.chains.length > 0 ? f.chains.slice(0, 3).join(', ') : 'Multi-Chain'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-white">
                      {typeof f.total24h === 'number' ? formatUsd(f.total24h, true) : 'Undisclosed'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                      {typeof f.total7d === 'number' ? formatUsd(f.total7d, true) : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-semibold text-emerald-600 dark:text-[#10B981]">
                      {typeof f.revenue24h === 'number' ? formatUsd(f.revenue24h, true) : 'N/A'}
                    </td>
                  </tr>
                ))}
                {pagedFees.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      {feesLoading ? 'Loading protocol fees telemetry...' : 'No fee records matched your filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <PaginationBar
            currentPage={feesPage}
            totalItems={filteredFees.length}
            pageSize={PAGE_SIZE}
            onPageChange={setFeesPage}
            itemLabel="protocols"
          />
        </section>
      )}

      {/* TAB 4: RWA & INSTITUTIONAL TOKENIZED ASSETS */}
      {activeTab === 'rwa' && (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Building2 className="w-4 h-4 text-[#0052FF]" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Real-World Assets (RWA) &amp; Tokenized Treasuries
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tokenized on-chain instruments referencing real-world assets (separate from underlying conventional securities). Contract addresses and eligibility vary by issuer — check primary source links.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {['All', 'US Treasuries', 'Private Credit', 'Commodities', 'Real Estate'].map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setRwaClass(cls)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                    rwaClass === cls
                      ? 'bg-[#0052FF] border-[#0052FF] text-white'
                      : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cls}
                </button>
              ))}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={rwaSearch}
                  onChange={(e) => setRwaSearch(e.target.value)}
                  placeholder="Filter RWA..."
                  className="pl-8 pr-3 py-1.5 w-36 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                  <th className="py-3 px-4">Product &amp; Issuer</th>
                  <th className="py-3 px-4">Asset Class</th>
                  <th className="py-3 px-4">Chains</th>
                  <th className="py-3 px-4 text-right">Tokenized TVL</th>
                  <th className="py-3 px-4 text-right">Indicative Yield</th>
                  <th className="py-3 px-4">Evidence</th>
                  <th className="py-3 px-4 text-right">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                {filteredRwa.map((item) => {
                  const safeUrl = sanitizeExternalUrl(item.sourceUrl);
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-12"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {item.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {item.issuer} · <span className="font-mono">{item.tokenTicker}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                        {item.assetClass}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400">
                        {item.chains.join(', ')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-white">
                        {formatUsd(item.tvlUsd, true)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-semibold text-emerald-600 dark:text-[#10B981]">
                        {item.apyLabel}
                      </td>
                      <td className="py-3.5 px-4">
                        <EvidenceBadge
                          status={item.evidenceStatus}
                          lastChecked={item.lastChecked}
                          compact
                        />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, safeUrl)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                        >
                          <span>Verify</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                    </tr>
                  );
                })}
                {filteredRwa.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      No RWA assets matched your filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'integrations' && (
        <EcosystemIntegrations
          protocols={protocols}
          yields={yields}
          snapshot={protocolSnap}
          loading={protocolSnapLoading}
          onSnapshotChange={setProtocolSnap}
          onLoadingChange={setProtocolSnapLoading}
        />
      )}

      {/* TAB 5: CHAIN TVL COMPARISON LEADERBOARD */}
      {activeTab === 'chains' && (
        <div className="space-y-4">
          <ChainTvlDominanceBar chainTvls={chainTvls} />

          <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
            <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <BarChart3 className="w-4 h-4 text-[#0052FF]" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Blockchain TVL Comparison Leaderboard ({chainTvls.length} Chains)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Live Layer-1 and Layer-2 ecosystem capital rankings via DefiLlama v2
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={chainSearch}
                    onChange={(e) => setChainSearch(e.target.value)}
                    placeholder="Search chain..."
                    className="pl-8 pr-3 py-1.5 w-40 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  Total:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {formatUsd(totalChainTvl, true)}
                  </strong>
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Blockchain</th>
                    <th className="py-3 px-4">Native Gas Token</th>
                    <th className="py-3 px-4 text-right">Total TVL</th>
                    <th className="py-3 px-4 text-right">Share</th>
                    <th className="py-3 px-4 hidden sm:table-cell w-48">Distribution</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                  {pagedChainTvls.map((c, idx) => {
                    const sharePct = totalChainTvl > 0 ? (c.tvl / totalChainTvl) * 100 : 0;
                    return (
                      <tr
                        key={c.name}
                        className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-11"
                      >
                        <td className="py-3.5 px-4 text-xs font-mono text-slate-500 tabular-nums">
                          {(chainPage - 1) * PAGE_SIZE + idx + 1}
                        </td>
                        <td className="py-3.5 px-4 font-medium">
                          <a
                            href={sanitizeExternalUrl(
                              `https://defillama.com/chain/${encodeURIComponent(c.name)}`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) =>
                              openExternalUrl(
                                e,
                                `https://defillama.com/chain/${encodeURIComponent(c.name)}`
                              )
                            }
                            className="inline-flex items-center gap-1.5 text-slate-900 dark:text-white hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                          >
                            <span>{c.name}</span>
                            <ExternalLink className="w-3 h-3 text-slate-400" />
                          </a>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                          {c.tokenSymbol || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white">
                          {formatUsd(c.tvl, true)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                          {sharePct.toFixed(2)}%
                        </td>
                        <td className="py-3.5 px-4 hidden sm:table-cell">
                          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-[#070B12] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#0052FF]"
                              style={{ width: `${Math.min(100, Math.max(2, sharePct))}%` }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <PaginationBar
              currentPage={chainPage}
              totalItems={filteredChainTvls.length}
              pageSize={PAGE_SIZE}
              onPageChange={setChainPage}
              itemLabel="blockchains"
            />
          </section>
        </div>
      )}

      {/* Protocol Detail & GitHub Developer Activity Modal */}
      {inspectedProtocol && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {inspectedProtocol.name}{' '}
                  {inspectedProtocol.symbol && inspectedProtocol.symbol !== '-'
                    ? `(${inspectedProtocol.symbol})`
                    : ''}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {inspectedProtocol.category} · {inspectedProtocol.chains.length} chains
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedProtocol(null)}
                aria-label="Close protocol detail"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <div className="text-slate-500 dark:text-slate-400">Total TVL</div>
                  <div className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                    {formatUsd(inspectedProtocol.tvl, true)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <div className="text-slate-500 dark:text-slate-400">1d Change</div>
                  <div className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                    {formatPercent(inspectedProtocol.change_1d ?? 0)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <div className="text-slate-500 dark:text-slate-400">7d Change</div>
                  <div className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                    {formatPercent(inspectedProtocol.change_7d ?? 0)}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <GitBranch className="w-4 h-4 text-[#0052FF]" />
                  <span>GitHub Developer Activity Inspector (Keyless Public API)</span>
                </div>
                <form onSubmit={handleInspectGithub} className="flex gap-2">
                  <input
                    type="text"
                    value={repoInput}
                    onChange={(e) => setRepoInput(e.target.value)}
                    placeholder="owner/repo (e.g. aave/aave-v3-core)"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs font-mono text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={repoLoading}
                    className="px-3.5 py-1.5 rounded-lg bg-[#0052FF] text-xs font-semibold text-white whitespace-nowrap"
                  >
                    {repoLoading ? 'Checking...' : 'Check Repo'}
                  </button>
                </form>

                {repoStats && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1">
                    <div>
                      <div className="text-slate-500">Stars</div>
                      <div className="font-mono font-semibold text-slate-900 dark:text-white">
                        {repoStats.stargazers_count.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Forks</div>
                      <div className="font-mono font-semibold text-slate-900 dark:text-white">
                        {repoStats.forks_count.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Open Issues</div>
                      <div className="font-mono font-semibold text-slate-900 dark:text-white">
                        {repoStats.open_issues_count.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Last Commit</div>
                      <div className="font-mono font-semibold text-emerald-600 dark:text-[#10B981]">
                        {new Date(repoStats.pushed_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                )}
                {repoError && <div className="text-xs text-amber-600 dark:text-amber-400">{repoError}</div>}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Chains: {inspectedProtocol.chains.slice(0, 8).join(', ')}
                </span>
                <div className="flex items-center gap-3">
                  {onAskIntelligence && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = inspectedProtocol;
                        setInspectedProtocol(null);
                        onAskIntelligence(
                          `Analyze DeFi protocol ${target.name} (${target.category}): TVL ${formatUsd(target.tvl, true)}, 1d change ${(target.change_1d ?? 0).toFixed(2)}%, 7d change ${(target.change_7d ?? 0).toFixed(2)}%, deployed on ${target.chains.slice(0, 6).join(', ')}. Cover moat, yields, and risks.`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Ask AI About {inspectedProtocol.name}</span>
                    </button>
                  )}
                  <a
                    href={sanitizeExternalUrl(inspectedProtocol.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, inspectedProtocol.url)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                  >
                    <span>Visit Protocol</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
