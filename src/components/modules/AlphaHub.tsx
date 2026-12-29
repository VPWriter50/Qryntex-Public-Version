import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  Bookmark,
  Calendar,
  Check,
  CheckSquare,
  Download,
  ExternalLink,
  Eye,
  FileSignature,
  RefreshCw,
  Rocket,
  Search,
  Sparkles,
  Square,
  Star,
  Vote,
} from 'lucide-react';
import { CHAIN_CONFIGS, HEADER_CHAIN_LIST } from '../../data/chains';
import {
  AIRDROP_OPPORTUNITIES,
  TOKEN_UNLOCK_EVENTS,
  WEB3_GRANTS,
} from '../../data/fallbackData';
import { DEFAULT_IDO_SALES } from '../../data/masterConfig';
import type {
  AirdropOpportunity,
  AlphaSubTab,
  CampaignType,
  ChainKey,
  IdoSaleItem,
  ProjectProfile,
  ProofOfActivityReceipt,
  SnapshotProposal,
  TokenUnlockEvent,
  Web3Grant,
} from '../../types';
import { downloadCsvFile } from '../../utils/csv';
import { formatTimeAgo, formatUsd, shortenAddress } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import {
  loadAirdropChecklists,
  loadBookmarkedGrants,
  loadProofReceipts,
  loadWatchedSales,
  loadWatchedUnlocks,
  saveAirdropChecklists,
  saveBookmarkedGrants,
  saveProofReceipts,
  saveWatchedSales,
  saveWatchedUnlocks,
} from '../../utils/storage';
import { getModuleProvenance } from '../../services/api';
import { DataProvenanceBadge } from '../DataProvenanceBadge';
import { EvidenceBadge } from '../EvidenceBadge';
import { UnlockDilutionBar } from '../Infographics';

interface AlphaHubProps {
  globalSelectedChain: ChainKey;
  walletAddress: string | null;
  isDemoWallet: boolean;
  isPro: boolean;
  airdrops?: AirdropOpportunity[];
  idoSales?: IdoSaleItem[];
  tokenUnlocks?: TokenUnlockEvent[];
  grants?: Web3Grant[];
  projects?: ProjectProfile[];
  proposals: SnapshotProposal[];
  isProposalsLoading: boolean;
  onRefreshProposals: () => void;
  onSignMessage: (message: string) => Promise<{ signature: string; isDemoSig: boolean }>;
  onRequireWallet: () => void;
  onOpenProModal: () => void;
  onSelectProject?: (project: ProjectProfile) => void;
  onAskIntelligence?: (question: string) => void;
}

const ALPHA_QUICK_CHAINS: ChainKey[] = [
  'all',
  'base',
  'ethereum',
  'solana',
  'arbitrum',
  'optimism',
  'polygon',
  'sui',
  'monad',
  'berachain',
];

export const AlphaHub: React.FC<AlphaHubProps> = ({
  globalSelectedChain,
  walletAddress,
  isDemoWallet,
  isPro,
  airdrops = AIRDROP_OPPORTUNITIES,
  idoSales = DEFAULT_IDO_SALES,
  tokenUnlocks = TOKEN_UNLOCK_EVENTS,
  grants = WEB3_GRANTS,
  projects = [],
  proposals,
  isProposalsLoading,
  onRefreshProposals,
  onSignMessage,
  onRequireWallet,
  onOpenProModal,
  onSelectProject,
  onAskIntelligence,
}) => {
  const [subTab, setSubTab] = useState<AlphaSubTab>('airdrops');
  const [chainFilter, setChainFilter] = useState<ChainKey>('all');

  useEffect(() => {
    setChainFilter(globalSelectedChain);
  }, [globalSelectedChain]);

  const [checklists, setChecklists] = useState<Record<string, string[]>>(() =>
    loadAirdropChecklists(walletAddress)
  );
  const [receipts, setReceipts] = useState<ProofOfActivityReceipt[]>(() =>
    loadProofReceipts(walletAddress)
  );
  const [watchedSales, setWatchedSales] = useState<string[]>(() =>
    loadWatchedSales(walletAddress)
  );
  const [watchedUnlocks, setWatchedUnlocks] = useState<string[]>(() =>
    loadWatchedUnlocks(walletAddress)
  );
  const [bookmarkedGrants, setBookmarkedGrants] = useState<string[]>(() =>
    loadBookmarkedGrants(walletAddress)
  );

  useEffect(() => {
    setChecklists(loadAirdropChecklists(walletAddress));
    setReceipts(loadProofReceipts(walletAddress));
    setWatchedSales(loadWatchedSales(walletAddress));
    setWatchedUnlocks(loadWatchedUnlocks(walletAddress));
    setBookmarkedGrants(loadBookmarkedGrants(walletAddress));
  }, [walletAddress]);

  const [signingId, setSigningId] = useState<string | null>(null);
  const [signError, setSignError] = useState<string | null>(null);
  const [campaignTypeFilter, setCampaignTypeFilter] = useState<'All' | CampaignType>('All');
  const [costFilter, setCostFilter] = useState<'All' | '$0 Free'>('All');
  const [airdropSearch, setAirdropSearch] = useState('');
  const [saleStatusFilter, setSaleStatusFilter] = useState<'All' | 'Live' | 'Upcoming' | 'Ended'>('All');
  const [saleSearch, setSaleSearch] = useState('');
  const [unlockFilter, setUnlockFilter] = useState<'all' | '7d' | '30d' | 'high'>('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  const matchProject = (nameOrSymbol: string): ProjectProfile | undefined => {
    const clean = nameOrSymbol.trim().toLowerCase();
    return projects.find(
      (p) =>
        p.name.toLowerCase() === clean ||
        p.ticker.toLowerCase() === clean ||
        p.slug.toLowerCase() === clean
    );
  };

  const toggleTask = (airdropId: string, taskId: string) => {
    const current = checklists[airdropId] || [];
    const nextForAirdrop = current.includes(taskId)
      ? current.filter((id) => id !== taskId)
      : [...current, taskId];
    const updated = { ...checklists, [airdropId]: nextForAirdrop };
    setChecklists(updated);
    saveAirdropChecklists(updated, walletAddress);
  };

  const handleSignProof = async (airdropId: string, airdropName: string) => {
    setSignError(null);
    if (!walletAddress) {
      onRequireWallet();
      return;
    }
    setSigningId(airdropId);
    try {
      const completedCount = (checklists[airdropId] || []).length;
      const timestamp = new Date().toISOString();
      const message = `Qryntex Multi-Chain Proof-of-Activity\nCampaign: ${airdropName}\nWallet: ${walletAddress}\nCompleted Tasks: ${completedCount}\nTimestamp: ${timestamp}\nAttestation: EIP-191 Personal Sign (Client Receipt)`;
      const { signature } = await onSignMessage(message);
      const receipt: ProofOfActivityReceipt = {
        id: `rcpt_${Date.now()}`,
        airdropId,
        airdropName,
        address: walletAddress,
        message,
        signature,
        timestamp,
        completedTasksCount: completedCount,
      };
      const updated = [receipt, ...receipts].slice(0, 10);
      setReceipts(updated);
      saveProofReceipts(updated, walletAddress);
    } catch (err: unknown) {
      setSignError(err instanceof Error ? err.message : 'Signature declined');
    } finally {
      setSigningId(null);
    }
  };

  const toggleWatchSale = (id: string) => {
    const updated = watchedSales.includes(id)
      ? watchedSales.filter((x) => x !== id)
      : [...watchedSales, id];
    setWatchedSales(updated);
    saveWatchedSales(updated, walletAddress);
  };

  const toggleWatchUnlock = (id: string) => {
    const updated = watchedUnlocks.includes(id)
      ? watchedUnlocks.filter((x) => x !== id)
      : [...watchedUnlocks, id];
    setWatchedUnlocks(updated);
    saveWatchedUnlocks(updated, walletAddress);
  };

  const toggleBookmarkGrant = (id: string) => {
    const updated = bookmarkedGrants.includes(id)
      ? bookmarkedGrants.filter((x) => x !== id)
      : [...bookmarkedGrants, id];
    setBookmarkedGrants(updated);
    saveBookmarkedGrants(updated, walletAddress);
  };

  const filteredAirdrops = useMemo(() => {
    const q = airdropSearch.trim().toLowerCase();
    return [...airdrops]
      .filter((a) => {
        if (chainFilter !== 'all' && a.ecosystem !== chainFilter) return false;
        const cType = a.campaignType || 'Retroactive Airdrop';
        if (campaignTypeFilter !== 'All' && cType !== campaignTypeFilter) return false;
        if (costFilter === '$0 Free' && !a.estimatedCost.toLowerCase().includes('$0')) {
          return false;
        }
        if (q) {
          const hay = `${a.name} ${a.ecosystemLabel} ${a.category} ${cType} ${
            a.questPlatform || ''
          } ${a.description}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
  }, [airdrops, chainFilter, campaignTypeFilter, costFilter, airdropSearch]);

  const [watchedSalesOnly, setWatchedSalesOnly] = useState(false);

  const filteredSales = useMemo(() => {
    const q = saleSearch.trim().toLowerCase();
    return idoSales
      .filter((s) => {
        if (chainFilter !== 'all' && s.chain !== chainFilter) return false;
        if (saleStatusFilter !== 'All' && s.status !== saleStatusFilter) return false;
        if (watchedSalesOnly && !watchedSales.includes(s.id)) return false;
        if (q) {
          const hay = `${s.projectName} ${s.ticker} ${s.launchpad} ${s.saleType}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
  }, [idoSales, chainFilter, saleStatusFilter, watchedSalesOnly, watchedSales, saleSearch]);

  const normalizedUnlocks = useMemo(() => {
    const nowMs = Date.now();
    return tokenUnlocks.map((u) => {
      const parsedMs = new Date(`${u.unlockDate}T00:00:00Z`).getTime();
      const computedDays = Number.isFinite(parsedMs)
        ? Math.max(0, Math.ceil((parsedMs - nowMs) / 86_400_000))
        : u.daysUntil;
      return { ...u, daysUntil: computedDays };
    });
  }, [tokenUnlocks]);

  const filteredUnlocks = useMemo(() => {
    return normalizedUnlocks
      .filter((u) => {
        if (chainFilter !== 'all' && u.chain !== chainFilter) return false;
        if (unlockFilter === '7d') return u.daysUntil <= 7;
        if (unlockFilter === '30d') return u.daysUntil <= 30;
        if (unlockFilter === 'high') return u.percentOfSupply >= 5;
        return true;
      })
      .sort((a, b) => {
        const featDiff = Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));
        if (featDiff !== 0) return featDiff;
        return a.daysUntil - b.daysUntil;
      });
  }, [normalizedUnlocks, chainFilter, unlockFilter]);

  const unlockSummary = useMemo(() => {
    const totalUsd = filteredUnlocks.reduce((sum, u) => sum + u.unlockValueUsd, 0);
    const highImpactCount = filteredUnlocks.filter((u) => u.percentOfSupply >= 5).length;
    const sevenDayUsd = filteredUnlocks
      .filter((u) => u.daysUntil <= 7)
      .reduce((sum, u) => sum + u.unlockValueUsd, 0);
    return { totalUsd, highImpactCount, sevenDayUsd };
  }, [filteredUnlocks]);

  const campaignTaskProgress = useMemo(() => {
    let totalTasks = 0;
    let doneTasks = 0;
    for (const a of airdrops) {
      totalTasks += a.tasks.length;
      const checked = checklists[a.id] || [];
      doneTasks += a.tasks.filter((t) => checked.includes(t.id)).length;
    }
    const pct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
    return { totalTasks, doneTasks, pct };
  }, [airdrops, checklists]);

  const filteredGrants = useMemo(() => {
    return grants
      .filter((g) => {
        if (chainFilter !== 'all' && g.chain !== chainFilter) return false;
        if (bookmarkedOnly && !bookmarkedGrants.includes(g.id)) return false;
        return true;
      })
      .sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
  }, [grants, chainFilter, bookmarkedOnly, bookmarkedGrants]);

  const filteredProposals = useMemo(() => {
    if (chainFilter === 'all') return proposals;
    const matches = proposals.filter((p) => p.chainTag === chainFilter);
    return matches.length > 0 ? matches : proposals;
  }, [proposals, chainFilter]);

  const handleExportUnlocksCsv = () => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    downloadCsvFile(
      'qryntex-token-unlocks.csv',
      ['Token', 'Project', 'Chain', 'Unlock_Date', 'Days_Until', 'Unlock_Value_USD', 'Pct_Of_Supply', 'Allocation_Type'],
      filteredUnlocks.map((u) => [
        u.token,
        u.name,
        u.chain,
        u.unlockDate,
        u.daysUntil,
        u.unlockValueUsd,
        u.percentOfSupply.toFixed(2),
        u.allocationType,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Airdrops &amp; Campaigns — Testnets, Points, Quests &amp; Grants
            </h2>
            <DataProvenanceBadge
              provenance={getModuleProvenance(['src-snapshot'], 'Curated Campaigns & Snapshot')}
              compact
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Track {airdrops.length} curated campaigns, {idoSales.length} token sales, {tokenUnlocks.length} supply cliffs, {grants.length} grants, and live Snapshot votes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] self-start">
          {(
            [
              { id: 'airdrops', label: `Airdrops & Campaigns (${airdrops.length})` },
              { id: 'launchpads', label: `Token Sales (${idoSales.length})` },
              { id: 'unlocks', label: `Unlocks (${tokenUnlocks.length})` },
              { id: 'grants', label: `Grants & DAO (${grants.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === tab.id
                  ? 'bg-[#0052FF] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Alpha & Unlock Pressure Dashboard */}
      <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Alpha &amp; Unlock Pressure Dashboard
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supply dilution exposure, personal campaign completion, and live Snapshot governance activity.
            </p>
          </div>
          {onAskIntelligence && (
            <button
              type="button"
              onClick={() =>
                onAskIntelligence(
                  `Evaluate upcoming token unlock dilution risk (${formatUsd(
                    unlockSummary.sevenDayUsd
                  )} within 7 days and ${unlockSummary.highImpactCount} high-impact cliffs ≥5% supply) and identify the strongest risk-adjusted airdrop campaigns right now.`
                )
              }
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF]/20 border border-[#0052FF]/25 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI Unlock Risk</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setSubTab('unlocks')}
            className="text-left p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">Upcoming Unlocks</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatUsd(unlockSummary.totalUsd)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {filteredUnlocks.length} scheduled events
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('unlocks');
              setUnlockFilter('7d');
            }}
            className="text-left p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-amber-500 transition-colors"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">7-Day Exposure</p>
            <p className="text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {formatUsd(unlockSummary.sevenDayUsd)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Near-term supply</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('unlocks');
              setUnlockFilter('high');
            }}
            className="text-left p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-rose-500 transition-colors"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">High-Impact Cliffs</p>
            <p className="text-lg font-bold font-mono tabular-nums text-rose-600 dark:text-[#EF4444] mt-0.5">
              {unlockSummary.highImpactCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">&ge;5% of supply</p>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('grants')}
            className="text-left p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">DAO Proposals</p>
            <p className="text-lg font-bold font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8] mt-0.5">
              {proposals.length}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {grants.length} grants tracked
            </p>
          </button>

          <div className="col-span-2 lg:col-span-1 p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">My Task Progress</span>
              <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-[#10B981]">
                {campaignTaskProgress.pct}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 dark:bg-[#10B981] transition-all"
                style={{ width: `${campaignTaskProgress.pct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {campaignTaskProgress.doneTasks} / {campaignTaskProgress.totalTasks} steps completed
            </p>
          </div>
        </div>
      </section>

      {/* Multi-Chain Filter Buttons + 30+ Select */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {ALPHA_QUICK_CHAINS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setChainFilter(c)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                chainFilter === c
                  ? 'bg-[#0052FF] border-[#0052FF] text-white'
                  : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-slate-400'
              }`}
            >
              {CHAIN_CONFIGS[c].shortName}
            </button>
          ))}
          <select
            aria-label="Filter Alpha Hub by any chain"
            value={chainFilter}
            onChange={(e) => setChainFilter(e.target.value as ChainKey)}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] focus:outline-none focus:border-[#0052FF]"
          >
            {HEADER_CHAIN_LIST.map((key) => (
              <option key={key} value={key}>
                {CHAIN_CONFIGS[key].name}
              </option>
            ))}
          </select>
        </div>

        {subTab === 'grants' && (
          <button
            type="button"
            onClick={() => setBookmarkedOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
              bookmarkedOnly
                ? 'bg-[#0052FF]/15 border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Bookmarked ({bookmarkedGrants.length})</span>
          </button>
        )}
      </div>

      {/* TAB 1: AIRDROPS & CAMPAIGNS TRACKER */}
      {subTab === 'airdrops' && (
        <div className="space-y-5">
          {/* Non-Guarantee Evidence Disclosure */}
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Evidence &amp; Risk Notice:</strong> Testnets, points campaigns, and ecosystem quests are indexed for research and activity tracking only. Participation does not guarantee rewards, eligibility, or token distributions.
            </span>
          </div>

          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                {(
                  [
                    'All',
                    'Testnet',
                    'Points Campaign',
                    'Social Quest',
                    'Mainnet Activity',
                    'Retroactive Airdrop',
                  ] as const
                ).map((ct) => (
                  <button
                    key={ct}
                    type="button"
                    onClick={() => setCampaignTypeFilter(ct)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      campaignTypeFilter === ct
                        ? 'bg-[#0052FF] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {ct}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setCostFilter((c) => (c === 'All' ? '$0 Free' : 'All'))}
                className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  costFilter === '$0 Free'
                    ? 'bg-emerald-50 dark:bg-[#10B981]/15 border-[#10B981] text-emerald-700 dark:text-[#10B981]'
                    : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                }`}
              >
                {costFilter === '$0 Free' ? '$0 Free Only (Active)' : 'Filter: $0 Free'}
              </button>
            </div>

            <div className="relative w-full xl:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={airdropSearch}
                onChange={(e) => setAirdropSearch(e.target.value)}
                placeholder="Search Monad, MegaETH, Galxe, Layer3..."
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
              />
            </div>
          </div>

          {signError && (
            <div className="px-4 py-3 rounded-lg bg-rose-50 dark:bg-[#EF4444]/10 border border-rose-200 dark:border-[#EF4444]/30 text-xs text-rose-700 dark:text-red-300">
              {signError}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredAirdrops.map((airdrop) => {
              const completed = checklists[airdrop.id] || [];
              const progressPct = Math.round(
                (completed.length / airdrop.tasks.length) * 100
              );
              const isFreeCost = airdrop.estimatedCost.toLowerCase().includes('$0');
              const campaignLabel = airdrop.campaignType || 'Retroactive Airdrop';
              const matched = matchProject(airdrop.name);
              return (
                <article
                  key={airdrop.id}
                  className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-4 shadow-sm dark:shadow-none"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                            {campaignLabel}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span>
                            {airdrop.ecosystemLabel} · {airdrop.status}
                          </span>
                          {airdrop.questPlatform && (
                            <>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-700 dark:text-slate-300">
                                {airdrop.questPlatform}
                              </span>
                            </>
                          )}
                          {airdrop.isFeatured && (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#F59E0B]">
                              <Star className="w-3 h-3 fill-[#F59E0B]" />
                              Featured
                            </span>
                          )}
                          <EvidenceBadge
                            status={airdrop.evidenceStatus || 'Verified'}
                            lastChecked={airdrop.lastChecked || '2026-12-18'}
                            sourceUrl={airdrop.sourceUrl || airdrop.tasks[0]?.actionUrl}
                            compact
                          />
                        </div>
                        {(() => {
                          const rawAirSource =
                            airdrop.sourceUrl || airdrop.tasks[0]?.actionUrl || '';
                          const safeAirSource = rawAirSource
                            ? sanitizeExternalUrl(rawAirSource)
                            : '';
                          return (
                            <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                              {matched && onSelectProject ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectProject(matched)}
                                  className="hover:text-[#0052FF] dark:hover:text-[#38BDF8] text-left"
                                >
                                  {airdrop.name}
                                </button>
                              ) : (
                                <span>{airdrop.name}</span>
                              )}
                              {safeAirSource && (
                                <a
                                  href={safeAirSource}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => openExternalUrl(e, safeAirSource)}
                                  aria-label={`Open ${airdrop.name}`}
                                  className="text-slate-400 hover:text-[#0052FF] dark:hover:text-[#38BDF8]"
                                >
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                </a>
                              )}
                            </h3>
                          );
                        })()}
                      </div>
                      <span className="text-xs font-mono tabular-nums text-emerald-600 dark:text-[#10B981] font-medium shrink-0">
                        {completed.length}/{airdrop.tasks.length} Done
                      </span>
                    </div>

                    <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
                      {airdrop.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        Cost:{' '}
                        <strong
                          className={
                            isFreeCost
                              ? 'text-emerald-600 dark:text-[#10B981]'
                              : 'text-slate-900 dark:text-slate-200'
                          }
                        >
                          {airdrop.estimatedCost}
                        </strong>
                      </span>
                      <span>
                        Signal:{' '}
                        <strong className="text-slate-900 dark:text-slate-200">
                          {airdrop.rewardPotential}
                        </strong>
                      </span>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-[#070B12] overflow-hidden">
                      <div
                        className="h-full bg-[#0052FF] transition-all duration-200"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>

                    <div className="space-y-2 pt-1">
                      {airdrop.tasks.map((task) => {
                        const checked = completed.includes(task.id);
                        const safeActionUrl = task.actionUrl
                          ? sanitizeExternalUrl(task.actionUrl)
                          : '';
                        return (
                          <div
                            key={task.id}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => toggleTask(airdrop.id, task.id)}
                              className="flex items-center gap-2.5 text-left text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors"
                            >
                              {checked ? (
                                <CheckSquare className="w-4 h-4 text-[#10B981] shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
                              )}
                              <span className={checked ? 'line-through text-slate-400' : ''}>
                                {task.label}
                              </span>
                            </button>
                            {safeActionUrl && (
                              <a
                                href={safeActionUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => openExternalUrl(e, safeActionUrl)}
                                aria-label={`Open ${task.label}`}
                                className="text-slate-400 hover:text-[#0052FF] dark:hover:text-[#38BDF8] shrink-0"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        Saved:{' '}
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {walletAddress ? shortenAddress(walletAddress) : 'Guest'}
                        </span>
                      </span>
                      {(airdrop.sourceUrl || airdrop.tasks[0]?.actionUrl) && (
                        <a
                          href={sanitizeExternalUrl(
                            airdrop.sourceUrl || airdrop.tasks[0]?.actionUrl
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) =>
                            openExternalUrl(
                              e,
                              sanitizeExternalUrl(
                                airdrop.sourceUrl || airdrop.tasks[0]?.actionUrl
                              )
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] transition-colors"
                        >
                          <span>Official Source</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSignProof(airdrop.id, airdrop.name)}
                      disabled={signingId === airdrop.id}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors whitespace-nowrap min-h-[38px] disabled:opacity-60"
                    >
                      <FileSignature className="w-3.5 h-3.5" />
                      <span>
                        {signingId === airdrop.id ? 'Signing...' : 'Sign Proof Check-In'}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
            {filteredAirdrops.length === 0 && (
              <div className="col-span-full p-8 text-center rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-500 dark:text-slate-400">
                No campaigns matched your chain, campaign type, or search filter. Reset filters or switch to All Chains to explore all {airdrops.length} campaigns.
              </div>
            )}
          </div>

          {receipts.length > 0 && (
            <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3 shadow-sm dark:shadow-none">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Signed Proof-of-Activity Check-In Receipts
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {isDemoWallet ? 'Demo Wallet SHA-256 Receipt' : 'EIP-191 personal_sign'}
                </span>
              </div>
              <div className="space-y-2.5">
                {receipts.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        {r.airdropName} · {r.completedTasksCount} tasks verified
                      </div>
                      <div className="font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        Sig: {r.signature.slice(0, 22)}...{r.signature.slice(-10)}
                      </div>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
                      {new Date(r.timestamp).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: IDO / ICO / IEO LAUNCHPAD TRACKER */}
      {subTab === 'launchpads' && (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Rocket className="w-4 h-4 text-[#0052FF]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                IDO / ICO / IEO &amp; Launchpads Calendar
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                {(['All', 'Live', 'Upcoming', 'Ended'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setSaleStatusFilter(status)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      saleStatusFilter === status
                        ? 'bg-[#0052FF] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setWatchedSalesOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  watchedSalesOnly
                    ? 'bg-[#0052FF]/15 border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                    : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Watched ({watchedSales.length})</span>
              </button>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={saleSearch}
                  onChange={(e) => setSaleSearch(e.target.value)}
                  placeholder="Search sale or launchpad..."
                  className="pl-8 pr-3 py-1.5 w-48 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                  <th className="py-3 px-4">Project</th>
                  <th className="py-3 px-4">Type · Launchpad</th>
                  <th className="py-3 px-4">Chain</th>
                  <th className="py-3 px-4 text-right">Price</th>
                  <th className="py-3 px-4 text-right">Goal</th>
                  <th className="py-3 px-4">Window · Access</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                {filteredSales.map((s) => {
                  const watched = watchedSales.includes(s.id);
                  const statusTone =
                    s.status === 'Live'
                      ? 'text-emerald-600 dark:text-[#10B981]'
                      : s.status === 'Upcoming'
                      ? 'text-[#0052FF] dark:text-[#38BDF8]'
                      : 'text-slate-400';
                  const safeSaleUrl = sanitizeExternalUrl(s.sourceUrl || s.saleUrl);
                  return (
                    <tr
                      key={s.id}
                      className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-12"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                          <a
                            href={safeSaleUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, safeSaleUrl)}
                            className="hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                          >
                            {s.projectName}
                          </a>
                          {s.isFeatured && (
                            <Star className="w-3 h-3 text-[#F59E0B] fill-[#F59E0B]" />
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-slate-400">
                          <span>
                            ${s.ticker} · <span className={statusTone}>{s.status}</span>
                          </span>
                          <EvidenceBadge
                            status={s.evidenceStatus || 'Estimated'}
                            lastChecked={s.lastChecked || '2026-12-18'}
                            sourceUrl={safeSaleUrl}
                            compact
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {s.saleType} · {s.launchpad}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 capitalize">
                        {s.chain}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-900 dark:text-white">
                        {s.tokenPrice}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-semibold text-emerald-600 dark:text-[#10B981]">
                        {s.fundraisingGoal}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <div>
                          {s.startDate} → {s.endDate}
                        </div>
                        <div className="font-sans text-xs">{s.kycStatus}</div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleWatchSale(s.id)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium ${
                              watched
                                ? 'bg-[#0052FF]/15 border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                                : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                            <span>{watched ? 'Watched' : 'Watch'}</span>
                          </button>
                          <a
                            href={safeSaleUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, safeSaleUrl)}
                            className="p-1.5 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]"
                            aria-label={`Open ${s.projectName} launchpad`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredSales.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      No IDO / ICO / IEO sales matched your filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: TOKEN UNLOCK & VESTING CALENDAR */}
      {subTab === 'unlocks' && (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#0052FF]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Upcoming Token Unlocks &amp; Cliff Schedule
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                {(
                  [
                    { id: 'all', label: 'All Scheduled' },
                    { id: '7d', label: 'Next 7 Days' },
                    { id: '30d', label: '30 Days' },
                    { id: 'high', label: 'High Impact (>5%)' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setUnlockFilter(f.id)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      unlockFilter === f.id
                        ? 'bg-[#0052FF] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleExportUnlocksCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#F59E0B] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>{isPro ? 'Export CSV' : 'Export CSV (Pro)'}</span>
              </button>
            </div>
          </div>

          <div className="px-4 py-3 bg-slate-50/70 dark:bg-[#070B12] border-b border-slate-200 dark:border-[#1E293B] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
            <div>
              <span className="text-slate-500 dark:text-slate-400 font-sans">Scheduled Value ({filteredUnlocks.length} events): </span>
              <span className="font-bold text-slate-900 dark:text-white">{formatUsd(unlockSummary.totalUsd, true)}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 font-sans">7-Day Unlock Cliff Exposure: </span>
              <span className="font-bold text-[#0052FF] dark:text-[#38BDF8]">{formatUsd(unlockSummary.sevenDayUsd, true)}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 font-sans">High-Impact (&ge;5% Supply): </span>
              <span className="font-bold text-amber-600 dark:text-[#F59E0B]">{unlockSummary.highImpactCount} cliffs</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                  <th className="py-3 px-4">Token</th>
                  <th className="py-3 px-4">Chain</th>
                  <th className="py-3 px-4">Unlock Date</th>
                  <th className="py-3 px-4 text-right">Unlock Value</th>
                  <th className="py-3 px-4">Supply Dilution</th>
                  <th className="py-3 px-4">Allocation Type</th>
                  <th className="py-3 px-4 text-right">Watch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                {filteredUnlocks.map((u) => {
                  const watched = watchedUnlocks.includes(u.id);
                  const safeUnlockUrl = u.sourceUrl ? sanitizeExternalUrl(u.sourceUrl) : '';
                  const matched = matchProject(u.name) || matchProject(u.token);
                  return (
                    <tr
                      key={u.id}
                      className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-12"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-white">
                          {matched && onSelectProject ? (
                            <button
                              type="button"
                              onClick={() => onSelectProject(matched)}
                              className="hover:text-[#0052FF] dark:hover:text-[#38BDF8] text-left"
                            >
                              {u.name}
                            </button>
                          ) : safeUnlockUrl ? (
                            <a
                              href={safeUnlockUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => openExternalUrl(e, safeUnlockUrl)}
                              className="hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                            >
                              {u.name}
                            </a>
                          ) : (
                            <span>{u.name}</span>
                          )}
                          {u.isFeatured && (
                            <Star className="w-3 h-3 text-[#F59E0B] fill-[#F59E0B]" />
                          )}
                          <EvidenceBadge
                            status={u.evidenceStatus || 'Estimated'}
                            lastChecked={u.lastChecked || '2026-12-18'}
                            sourceUrl={safeUnlockUrl || undefined}
                            compact
                          />
                        </div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {u.token}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 capitalize">
                        {u.chain}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                        {u.unlockDate} · in {u.daysUntil}d
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-sm text-slate-900 dark:text-white font-medium">
                        {formatUsd(u.unlockValueUsd, true)}
                      </td>
                      <td className="py-3.5 px-4">
                        <UnlockDilutionBar percentOfSupply={u.percentOfSupply} />
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {u.allocationType}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleWatchUnlock(u.id)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors ${
                              watched
                                ? 'bg-[#0052FF]/15 border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                                : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{watched ? 'Watching' : 'Watch'}</span>
                          </button>
                          {safeUnlockUrl && (
                            <a
                              href={safeUnlockUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => openExternalUrl(e, safeUnlockUrl)}
                              aria-label={`Open ${u.token} unlock source`}
                              className="p-1.5 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredUnlocks.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      No token unlocks match the selected chain and impact filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 4: WEB3 GRANTS, BOUNTIES & LIVE DAO GOVERNANCE */}
      {subTab === 'grants' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredGrants.map((g) => {
              const bookmarked = bookmarkedGrants.includes(g.id);
              const safeApplyUrl = sanitizeExternalUrl(g.applyUrl);
              return (
                <article
                  key={g.id}
                  className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-4 shadow-sm dark:shadow-none"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                          <span>
                            {g.organization} · {g.equityFree ? 'Equity-Free' : 'Equity'} ·{' '}
                            {g.deadline}
                          </span>
                          {g.isFeatured && (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#F59E0B]">
                              <Star className="w-3 h-3 fill-[#F59E0B]" />
                              Featured
                            </span>
                          )}
                          <EvidenceBadge
                            status={g.evidenceStatus || 'Verified'}
                            lastChecked={g.lastChecked || '2026-12-10'}
                            sourceUrl={safeApplyUrl}
                            compact
                          />
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                          <a
                            href={safeApplyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, safeApplyUrl)}
                            className="hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                          >
                            {g.program}
                          </a>
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleBookmarkGrant(g.id)}
                        aria-label={`Bookmark ${g.program}`}
                        className={`p-2 rounded-lg border transition-colors ${
                          bookmarked
                            ? 'bg-[#0052FF]/15 border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                            : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <Bookmark className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
                      {g.focus}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 text-emerald-600 dark:text-[#10B981] font-mono font-semibold">
                      <Award className="w-4 h-4" />
                      <span>Pool: {g.poolSize}</span>
                    </div>
                    <a
                      href={safeApplyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => openExternalUrl(e, safeApplyUrl)}
                      className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
                    >
                      <span>Program Guidelines</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </article>
              );
            })}
            {filteredGrants.length === 0 && (
              <div className="col-span-full p-8 text-center rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-500 dark:text-slate-400">
                No grants matched your chain or bookmark filter.
              </div>
            )}
          </div>

          {/* Live Snapshot DAO Governance Proposals */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Vote className="w-4 h-4 text-[#0052FF]" />
                <span>Live Snapshot DAO Governance Votes ({filteredProposals.length})</span>
              </div>
              <button
                type="button"
                onClick={onRefreshProposals}
                disabled={isProposalsLoading}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isProposalsLoading ? 'animate-spin' : ''}`} />
                <span>Refresh Votes</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredProposals.map((prop) => {
                const total = prop.scores_total || 1;
                const safePropUrl = sanitizeExternalUrl(
                  prop.link || `https://snapshot.org/#/${prop.space?.id || ''}`
                );
                return (
                  <article
                    key={prop.id}
                    className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {prop.space?.name || prop.space?.id} · Active · Ends{' '}
                          {formatTimeAgo(prop.end)}
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1 leading-snug">
                          {prop.title}
                        </h3>
                      </div>
                      <a
                        href={safePropUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, safePropUrl)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] shrink-0"
                      >
                        <span>Vote</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>

                    <div className="space-y-2">
                      {prop.choices.slice(0, 3).map((choice, idx) => {
                        const score = prop.scores?.[idx] ?? 0;
                        const pct = Math.round((score / total) * 1000) / 10;
                        return (
                          <div key={`${prop.id}-${idx}`} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                {idx === 0 && <Check className="w-3 h-3 text-[#10B981]" />}
                                <span>{choice}</span>
                              </span>
                              <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-[#070B12] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  idx === 0 ? 'bg-[#10B981]' : 'bg-slate-400 dark:bg-slate-600'
                                }`}
                                style={{ width: `${Math.min(100, pct)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
