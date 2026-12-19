import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  FileEdit,
  FolderKanban,
  Search,
  Star,
} from 'lucide-react';
import { CHAIN_CONFIGS } from '../../data/chains';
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
}

export const ProjectsDirectory: React.FC<ProjectsDirectoryProps> = ({
  projects,
  coins = [],
  globalSelectedChain,
  onSelectProject,
  onOpenSubmitCorrection,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [evidenceFilter, setEvidenceFilter] = useState<'All' | EvidenceStatus>('All');
  const [scopeToChain, setScopeToChain] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 12;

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
  }, [projects, categoryFilter, evidenceFilter, scopeToChain, globalSelectedChain, search]);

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
        </div>

        <div className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
          {filtered.length} Indexed Projects
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {paged.map((proj) => {
          const safeSite = sanitizeExternalUrl(proj.websiteUrl);
          const matchedCoin =
            coinLookup.bySymbol.get(proj.ticker.trim().toLowerCase()) ||
            coinLookup.byName.get(proj.name.trim().toLowerCase());
          const delta24h = matchedCoin?.price_change_percentage_24h;
          const isUp = (delta24h ?? 0) >= 0;

          return (
            <div
              key={proj.id}
              className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-4 shadow-xs"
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

                  <EvidenceBadge status={proj.primaryEvidenceStatus} compact />
                </div>

                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed line-clamp-2">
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
                <button
                  type="button"
                  onClick={() => onSelectProject(proj)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors"
                >
                  <FolderKanban className="w-3.5 h-3.5" />
                  <span>Open 360° Profile</span>
                </button>
                <a
                  href={safeSite}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, safeSite)}
                  className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[#0052FF] dark:hover:text-[#38BDF8] font-medium"
                >
                  <span>Website</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          );
        })}

        {paged.length === 0 && (
          <div className="col-span-full p-10 text-center rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-500 dark:text-slate-400">
            No unified projects matched your filters.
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
