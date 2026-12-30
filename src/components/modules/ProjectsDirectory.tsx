import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  FileEdit,
  FolderKanban,
  GitCompare,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { CHAIN_CONFIGS } from '../../data/chains';
import { getSavedProjectIds, toggleSavedProject } from '../../services/retentionStore';
import type { ChainKey, CoinMarketItem, EvidenceStatus, ProjectProfile } from '../../types';
import { formatPercent, formatUsd } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { DataProvenanceBadge } from '../DataProvenanceBadge';
import { EvidenceBadge, normalizeEvidenceStatus } from '../EvidenceBadge';
import { PaginationBar } from '../PaginationBar';

interface ProjectsDirectoryProps {
  projects: ProjectProfile[];
  coins?: CoinMarketItem[];
  globalSelectedChain: ChainKey;
  onSelectProject: (project: ProjectProfile) => void;
  onOpenSubmitCorrection: () => void;
  onAskIntelligence?: (question: string) => void;
}

export const ProjectsDirectory: React.FC<ProjectsDirectoryProps> = ({
  projects,
  coins = [],
  globalSelectedChain,
  onSelectProject,
  onOpenSubmitCorrection,
  onAskIntelligence,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [evidenceFilter, setEvidenceFilter] = useState<'All' | EvidenceStatus>('All');
  const [scopeToChain, setScopeToChain] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>(() => getSavedProjectIds());
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const handleToggleSaveProject = (projectId: string) => {
    setSavedIds(toggleSavedProject(projectId));
  };

  const handleToggleCompare = (projectId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(projectId)) return prev.filter((id) => id !== projectId);
      if (prev.length >= 3) return [...prev.slice(1), projectId];
      return [...prev, projectId];
    });
  };

  const coinLookup = useMemo(() => {
    const bySymbol = new Map<string, CoinMarketItem>();
    const byName = new Map<string, CoinMarketItem>();
    for (const c of coins) {
      const sym = c.symbol.trim().toLowerCase();
      const name = c.name.trim().toLowerCase();
      if (sym && !bySymbol.has(sym)) bySymbol.set(sym, c);
      if (name && !byName.has(name)) byName.set(name, c);
    }
    return { bySymbol, byName };
  }, [coins]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of projects) {
      const primary = p.category.split('/')[0].trim();
      set.add(primary);
    }
    return ['All', ...Array.from(set)];
  }, [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const chainTarget =
      globalSelectedChain === 'all' ? '' : CHAIN_CONFIGS[globalSelectedChain].shortName.toLowerCase();

    return [...projects]
      .filter((p) => {
        if (savedOnly && !savedIds.includes(p.id)) return false;
        if (categoryFilter !== 'All' && !p.category.toLowerCase().includes(categoryFilter.toLowerCase())) {
          return false;
        }
        if (evidenceFilter !== 'All' && normalizeEvidenceStatus(p.primaryEvidenceStatus) !== evidenceFilter) {
          return false;
        }
        if (scopeToChain && chainTarget) {
          const matchesChain = p.chains.some(
            (c) =>
              c.toLowerCase().includes(chainTarget) ||
              c.toLowerCase().includes(globalSelectedChain.toLowerCase())
          );
          if (!matchesChain) return false;
        }
        if (q) {
          const hay = `${p.name} ${p.ticker} ${p.category} ${p.tagline} ${p.chains.join(' ')} ${p.leadInvestors.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
  }, [projects, categoryFilter, evidenceFilter, scopeToChain, savedOnly, savedIds, globalSelectedChain, search]);

  const compareProjects = useMemo(
    () =>
      compareIds
        .map((id) => projects.find((p) => p.id === id))
        .filter((p): p is ProjectProfile => Boolean(p)),
    [compareIds, projects]
  );

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page]);

  const matchedLiveCount = useMemo(
    () =>
      projects.filter((p) => {
        const ticker = p.ticker.trim().toLowerCase();
        const name = p.name.trim().toLowerCase();
        return Boolean(coinLookup.bySymbol.get(ticker) || coinLookup.byName.get(name));
      }).length,
    [projects, coinLookup]
  );

  const directoryAnalytics = useMemo(() => {
    const total = projects.length || 1;
    const verifiedCount = projects.filter(
      (p) => normalizeEvidenceStatus(p.primaryEvidenceStatus) === 'Verified'
    ).length;
    const featuredCount = projects.filter((p) => Boolean(p.isFeatured)).length;
    const categoryCounts = new Map<string, number>();
    for (const p of projects) {
      const cat = p.category.split('/')[0].trim() || 'Other';
      categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
    }
    const topCategories = Array.from(categoryCounts.entries())
      .map(([name, count]) => ({
        name,
        count,
        pct: (count / total) * 100,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    const uniqueChains = new Set<string>();
    for (const p of projects) {
      for (const ch of p.chains) {
        if (ch.trim()) uniqueChains.add(ch.trim());
      }
    }
    return {
      verifiedCount,
      verifiedPct: Math.round((verifiedCount / total) * 100),
      featuredCount,
      uniqueChainCount: uniqueChains.size,
      topCategories,
    };
  }, [projects]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Unified Web3 Projects Intelligence Directory
            </h2>
            <DataProvenanceBadge
              state={matchedLiveCount > 0 ? 'live' : 'cached'}
              sourceName={
                matchedLiveCount > 0
                  ? `Live Coin Prices (${matchedLiveCount}) + Curated Profiles`
                  : 'Curated Verified Registry'
              }
              lastObserved={matchedLiveCount > 0 ? new Date().toISOString() : '2026-12-18'}
              compact
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Click any project to open its 360° intelligence profile, live market quote, evidence scorecard, funding provenance, audits, tokenomics, and workspace notes.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSubmitCorrection}
          className="self-start lg:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors min-h-[38px] whitespace-nowrap"
        >
          <FileEdit className="w-3.5 h-3.5" />
          <span>Submit Project / Correction</span>
        </button>
      </div>

      {/* Registry Intelligence Strip */}
      <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Registry Intelligence &amp; Coverage
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live price cross-matching and evidence verification across {directoryAnalytics.uniqueChainCount} indexed networks.
            </p>
          </div>
          {onAskIntelligence && (
            <button
              type="button"
              onClick={() =>
                onAskIntelligence(
                  `Compare the top ${directoryAnalytics.topCategories
                    .slice(0, 3)
                    .map((c) => c.name)
                    .join(', ')} Web3 projects by live fundamentals, security posture, and ecosystem traction.`
                )
              }
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF]/20 border border-[#0052FF]/25 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI Compare Top Projects</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Profiles</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {projects.length}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {directoryAnalytics.featuredCount} featured leaders
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Live-Priced Matches</p>
            <p className="text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-[#10B981] mt-0.5">
              {matchedLiveCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {projects.length > 0 ? Math.round((matchedLiveCount / projects.length) * 100) : 0}% real-time quotes
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Verified Evidence</p>
            <p className="text-lg font-bold font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8] mt-0.5">
              {directoryAnalytics.verifiedPct}%
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {directoryAnalytics.verifiedCount} of {projects.length} profiles
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Active View</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {filtered.length}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Matching current filters
            </p>
          </div>
        </div>

        {directoryAnalytics.topCategories.length > 0 && (
          <div className="pt-1 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-300">Category Coverage</span>
              <span className="tabular-nums">Click to filter</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {directoryAnalytics.topCategories.map((cat) => {
                const isSelected = categoryFilter === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(isSelected ? 'All' : cat.name);
                      setPage(1);
                    }}
                    className={`text-left p-2.5 rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-[#0052FF]/10 border-[#0052FF] dark:border-[#38BDF8]'
                        : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {cat.name}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {cat.count}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0052FF] dark:bg-[#38BDF8]"
                        style={{ width: `${Math.max(6, Math.round(cat.pct))}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Filters */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search protocol, ticker, investor..."
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0052FF]"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Categories' : c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by evidence status"
            value={evidenceFilter}
            onChange={(e) => {
              setEvidenceFilter(e.target.value as 'All' | EvidenceStatus);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0052FF]"
          >
            <option value="All">All Evidence Tiers</option>
            <option value="Verified">Verified</option>
            <option value="Estimated">Estimated</option>
            <option value="Disputed">Disputed</option>
            <option value="Unavailable">Unavailable</option>
          </select>

          {globalSelectedChain !== 'all' && (
            <button
              type="button"
              onClick={() => {
                setScopeToChain((v) => !v);
                setPage(1);
              }}
              className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                scopeToChain
                  ? 'bg-[#0052FF] border-[#0052FF] text-white'
                  : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
              }`}
            >
              Chain: {CHAIN_CONFIGS[globalSelectedChain].shortName}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setSavedOnly((v) => !v);
              setPage(1);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
              savedOnly
                ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300'
                : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${savedOnly ? 'fill-current' : ''}`} />
            <span>Saved ({savedIds.length})</span>
          </button>
        </div>

        <div className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
          {filtered.length} Indexed Projects
        </div>
      </div>

      {/* Side-by-Side Comparison Matrix */}
      {compareProjects.length > 0 && (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-[#0052FF]/40 overflow-hidden shadow-sm dark:shadow-none">
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 bg-[#0052FF]/[0.04]">
            <div className="flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Side-by-Side Project Compare ({compareProjects.length}/3)
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {onAskIntelligence && compareProjects.length >= 2 && (
                <button
                  type="button"
                  onClick={() =>
                    onAskIntelligence(
                      `Compare these crypto projects side-by-side in terms of moat, tokenomics, traction, chains, and key risks: ${compareProjects
                        .map((p) => `${p.name} ($${p.ticker}, ${p.category}, Funding: ${p.fundingTotalLabel || 'Undisclosed'}, Valuation: ${p.valuationLabel || 'Undisclosed'})`)
                        .join(' vs ')}.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Ask AI Compare</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-700 dark:text-slate-300 hover:border-rose-400"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#070B12]">
                  <th className="py-2.5 px-4 font-semibold text-slate-500 dark:text-slate-400 w-36">Metric</th>
                  {compareProjects.map((p) => (
                    <th key={p.id} className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white min-w-[180px]">
                      <div className="flex items-center justify-between gap-2">
                        <span>{p.name} (${p.ticker})</span>
                        <button
                          type="button"
                          onClick={() => handleToggleCompare(p.id)}
                          aria-label={`Remove ${p.name} from compare`}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B]">
                <tr>
                  <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400">Category / Status</td>
                  {compareProjects.map((p) => (
                    <td key={p.id} className="py-2.5 px-4 text-slate-800 dark:text-slate-200">
                      {p.category} · {p.productStatus}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400">Spot Price (24h)</td>
                  {compareProjects.map((p) => {
                    const coin =
                      coinLookup.bySymbol.get(p.ticker.trim().toLowerCase()) ||
                      coinLookup.byName.get(p.name.trim().toLowerCase());
                    return (
                      <td key={p.id} className="py-2.5 px-4 font-mono tabular-nums text-slate-900 dark:text-white">
                        {coin ? (
                          <>
                            {formatUsd(coin.current_price)}{' '}
                            <span
                              className={
                                (coin.price_change_percentage_24h || 0) >= 0
                                  ? 'text-emerald-600 dark:text-[#10B981]'
                                  : 'text-rose-600 dark:text-[#EF4444]'
                              }
                            >
                              {formatPercent(coin.price_change_percentage_24h || 0)}
                            </span>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400">Funding / Valuation</td>
                  {compareProjects.map((p) => (
                    <td key={p.id} className="py-2.5 px-4 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {p.fundingTotalLabel || 'Undisclosed'} / {p.valuationLabel || 'Undisclosed'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400">Networks</td>
                  {compareProjects.map((p) => (
                    <td key={p.id} className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                      {p.chains.slice(0, 5).join(', ')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400">Lead Investors</td>
                  {compareProjects.map((p) => (
                    <td key={p.id} className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                      {p.leadInvestors.slice(0, 4).join(', ') || 'Undisclosed'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {paged.map((proj) => {
          const safeSite = sanitizeExternalUrl(proj.websiteUrl);
          const matchedCoin =
            coinLookup.bySymbol.get(proj.ticker.trim().toLowerCase()) ||
            coinLookup.byName.get(proj.name.trim().toLowerCase());
          const delta24h = matchedCoin?.price_change_percentage_24h;
          const isUp = (delta24h ?? 0) >= 0;

          const isSaved = savedIds.includes(proj.id);
          const isCompared = compareIds.includes(proj.id);

          return (
            <div
              key={proj.id}
              className={`p-5 rounded-xl bg-white dark:bg-[#0F1623] border ${
                isCompared
                  ? 'border-[#0052FF] ring-1 ring-[#0052FF]/20'
                  : 'border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF]'
              } flex flex-col justify-between gap-4 shadow-sm dark:shadow-none qryntex-card-hover`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectProject(proj)}
                    className="text-left group min-w-0"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-semibold text-slate-900 dark:text-white group-hover:text-[#0052FF] dark:group-hover:text-[#38BDF8] transition-colors">
                        {proj.name}
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                        ${proj.ticker}
                      </span>
                      {proj.isFeatured && (
                        <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B] shrink-0" />
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {proj.category} · {proj.productStatus}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleSaveProject(proj.id)}
                      aria-label={isSaved ? `Remove ${proj.name} bookmark` : `Save ${proj.name}`}
                      title={isSaved ? 'Saved' : 'Save project'}
                      className={`p-1 rounded hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors ${
                        isSaved ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                    </button>
                    <EvidenceBadge status={proj.primaryEvidenceStatus} compact />
                  </div>
                </div>

                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                  {proj.tagline}
                </p>

                {matchedCoin && (
                  <a
                    href={`https://www.coingecko.com/en/coins/${matchedCoin.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) =>
                      openExternalUrl(e, `https://www.coingecko.com/en/coins/${matchedCoin.id}`)
                    }
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs transition-colors"
                  >
                    <span className="text-slate-500 dark:text-slate-400">
                      Spot <span className="text-xs">(CoinGecko)</span>
                    </span>
                    <span className="flex items-center gap-2 font-mono tabular-nums font-semibold">
                      <span className="text-slate-900 dark:text-white">
                        {formatUsd(matchedCoin.current_price)}
                      </span>
                      <span
                        className={
                          isUp
                            ? 'text-emerald-600 dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {formatPercent(delta24h)}
                      </span>
                    </span>
                  </a>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-slate-500 dark:text-slate-400">Funding</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                      {proj.fundingTotalLabel || 'Undisclosed'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-slate-500 dark:text-slate-400">Valuation</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                      {proj.valuationLabel || 'Undisclosed'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 pt-0.5">
                  {proj.chains.slice(0, 4).map((chain) => (
                    <span
                      key={chain}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-700 dark:text-slate-300"
                    >
                      {chain}
                    </span>
                  ))}
                  {proj.chains.length > 4 && (
                    <span className="text-xs font-mono text-slate-400 self-center">
                      +{proj.chains.length - 4}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectProject(proj)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors"
                  >
                    <FolderKanban className="w-3.5 h-3.5" />
                    <span>360° Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleCompare(proj.id)}
                    aria-label={isCompared ? `Remove ${proj.name} from compare` : `Compare ${proj.name}`}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      isCompared
                        ? 'bg-[#0052FF]/10 border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                        : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:border-[#0052FF]'
                    }`}
                  >
                    <GitCompare className="w-3.5 h-3.5" />
                    <span>{isCompared ? 'Added' : 'Compare'}</span>
                  </button>
                </div>
                <a
                  href={safeSite}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, safeSite)}
                  className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[#0052FF] dark:hover:text-[#38BDF8] font-medium"
                >
                  <span>Site</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          );
        })}

        {paged.length === 0 && (
          <div className="col-span-full p-10 text-center rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-500 dark:text-slate-400">
            {savedOnly && savedIds.length === 0
              ? 'Bookmark any project to track it here and compare side-by-side.'
              : 'No unified projects matched your filters.'}
          </div>
        )}
      </div>

      <div className="rounded-xl overflow-hidden bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
        <PaginationBar
          currentPage={page}
          totalItems={filtered.length}
          pageSize={pageSize}
          onPageChange={setPage}
          itemLabel="projects"
        />
      </div>
    </div>
  );
};
