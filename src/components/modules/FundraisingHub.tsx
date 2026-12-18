import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Download,
  ExternalLink,
  Landmark,
  RefreshCw,
  Search,
  Star,
  X,
} from 'lucide-react';
import type { ProjectProfile, VcRaiseItem } from '../../types';
import { downloadCsvFile } from '../../utils/csv';
import { formatTimeAgo } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { getModuleProvenance } from '../../services/api';
import { DataProvenanceBadge } from '../DataProvenanceBadge';
import { EvidenceBadge, normalizeEvidenceStatus } from '../EvidenceBadge';
import { FundingSectorBars } from '../Infographics';
import { PaginationBar } from '../PaginationBar';

interface FundraisingHubProps {
  liveRaises: VcRaiseItem[];
  customRaises: VcRaiseItem[];
  projects?: ProjectProfile[];
  isLoading: boolean;
  isPro: boolean;
  initialVcFilter?: string | null;
  onClearVcFilter?: () => void;
  onViewVcProfile?: (vcName: string) => void;
  onSelectProject?: (project: ProjectProfile) => void;
  onRefresh: () => void;
  onOpenProModal: () => void;
}

const PAGE_SIZE = 20;

const STAGE_OPTIONS = ['All', 'Seed', 'Series A', 'Series B', 'Strategic', 'Pre-Seed'] as const;
const CATEGORY_OPTIONS = ['All', 'AI', 'Base/L2', 'DeFi', 'Infra', 'Gaming'] as const;

export const FundraisingHub: React.FC<FundraisingHubProps> = ({
  liveRaises,
  customRaises,
  projects = [],
  isLoading,
  isPro,
  initialVcFilter,
  onClearVcFilter,
  onViewVcProfile,
  onSelectProject,
  onRefresh,
  onOpenProModal,
}) => {
  const [stageFilter, setStageFilter] = useState<(typeof STAGE_OPTIONS)[number]>('All');
  const [categoryFilter, setCategoryFilter] = useState<(typeof CATEGORY_OPTIONS)[number]>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (initialVcFilter) {
      setSearchQuery(initialVcFilter);
      setStageFilter('All');
      setCategoryFilter('All');
      setPage(1);
    }
  }, [initialVcFilter]);

  useEffect(() => {
    setPage(1);
  }, [stageFilter, categoryFilter, searchQuery]);

  const matchProject = (name: string): ProjectProfile | undefined => {
    const clean = name.trim().toLowerCase();
    return projects.find(
      (p) => p.name.toLowerCase() === clean || p.slug.toLowerCase() === clean
    );
  };

  const mergedRaises = useMemo(() => {
    const combined = [...customRaises, ...liveRaises];
    const q = searchQuery.trim().toLowerCase();

    return combined
      .filter((r) => {
        const roundLower = (r.round || '').toLowerCase();
        const catLower = (r.category || '').toLowerCase();
        if (stageFilter !== 'All') {
          if (!roundLower.includes(stageFilter.toLowerCase())) return false;
        }
        if (categoryFilter !== 'All') {
          if (categoryFilter === 'Base/L2') {
            const hasBaseChain = r.chains.some((ch) =>
              /(base|optimism|arbitrum|linea|scroll|l2)/i.test(ch)
            );
            if (!/(base|l2|rollup)/i.test(catLower) && !hasBaseChain) return false;
          } else if (categoryFilter === 'Infra') {
            if (!/(infra|l1|l2|rollup|protocol|data|security|zk)/i.test(catLower)) return false;
          } else if (!catLower.includes(categoryFilter.toLowerCase())) {
            return false;
          }
        }
        if (q) {
          const hay = `${r.name} ${r.category} ${r.round} ${r.leadInvestors.join(' ')} ${r.chains.join(' ')} ${r.dataReference || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (Boolean(b.isFeatured) !== Boolean(a.isFeatured)) {
          return Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));
        }
        return (b.date || 0) - (a.date || 0);
      });
  }, [customRaises, liveRaises, stageFilter, categoryFilter, searchQuery]);

  const pagedRaises = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return mergedRaises.slice(start, start + PAGE_SIZE);
  }, [mergedRaises, page]);

  const totalCapitalM = useMemo(
    () =>
      mergedRaises.reduce(
        (acc, r) => acc + (typeof r.amount === 'number' && r.amount > 0 ? r.amount : 0),
        0
      ),
    [mergedRaises]
  );

  const handleExportCsv = () => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    downloadCsvFile(
      'qryntex-vc-fundraising-rounds.csv',
      [
        'Project',
        'Round',
        'Category',
        'Amount_USD_M',
        'Valuation',
        'Lead_Investors',
        'Chains',
        'Data_Reference',
        'Evidence_Status',
        'Source_URL',
      ],
      mergedRaises.map((r) => [
        r.name,
        r.round,
        r.category,
        typeof r.amount === 'number' && r.amount > 0 ? r.amount.toFixed(2) : 'Undisclosed',
        r.valuation || 'Undisclosed',
        r.leadInvestors.join(' | '),
        r.chains.join(' | '),
        r.dataReference || 'RootData / CryptoRank',
        normalizeEvidenceStatus(r.evidenceStatus),
        r.sourceUrl || r.source || '',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
              Fundraising &amp; Venture Capital Rounds Hub
            </h2>
            <DataProvenanceBadge
              provenance={getModuleProvenance(
                ['src-cryptorank', 'src-the-block', 'src-dlnews'],
                'CryptoRank, The Block & Curated Archive'
              )}
              compact
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Live VC deal wires (CryptoRank, The Block, DL News, Cointelegraph) + RootData archive ({mergedRaises.length} rounds) · Undisclosed amounts marked explicitly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs font-mono tabular-nums">
            <span className="text-slate-500 dark:text-slate-400">Disclosed Capital: </span>
            <span className="text-emerald-600 dark:text-[#10B981] font-semibold">
              ${totalCapitalM.toFixed(1)}M
            </span>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#F59E0B] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[38px]"
          >
            <Download className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span>{isPro ? 'Export CSV' : 'Export CSV (Pro)'}</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[38px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Rounds</span>
          </button>
        </div>
      </div>

      {/* Sector Allocation Infographic */}
      <FundingSectorBars raises={mergedRaises} />

      {/* Filters */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            {STAGE_OPTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStageFilter(s)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  stageFilter === s
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            {CATEGORY_OPTIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategoryFilter(c)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  categoryFilter === c
                    ? 'bg-slate-900 dark:bg-[#1E293B] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 w-full xl:w-auto">
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                onClearVcFilter?.();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#0052FF]/10 border border-[#0052FF]/30 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] shrink-0"
            >
              <span>Filter: {searchQuery}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <div className="relative flex-1 xl:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search startup, Paradigm, a16z, Base..."
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                <th className="py-3 px-4">Project &amp; Evidence</th>
                <th className="py-3 px-4">Stage · Category</th>
                <th className="py-3 px-4 text-right">Amount Raised</th>
                <th className="py-3 px-4 text-right">Valuation</th>
                <th className="py-3 px-4">Lead Investors (View VC Profile)</th>
                <th className="py-3 px-4">Chains</th>
                <th className="py-3 px-4 text-right">Date · Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
              {pagedRaises.map((r, idx) => {
                const rawUrl = r.sourceUrl || r.source || '';
                const hasHttpSource = Boolean(rawUrl && /^https?:\/\//i.test(rawUrl));
                const safeSourceUrl = hasHttpSource ? sanitizeExternalUrl(rawUrl) : '';
                const refLabel = r.dataReference || 'RootData / CryptoRank';
                const matched = matchProject(r.name);
                const amountDisplay =
                  typeof r.amount === 'number' && r.amount > 0
                    ? `$${r.amount.toFixed(1)}M`
                    : 'Undisclosed';

                return (
                  <tr
                    key={`${r.id || r.name}-${r.date}-${idx}`}
                    className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-2">
                        {matched && onSelectProject ? (
                          <button
                            type="button"
                            onClick={() => onSelectProject(matched)}
                            className="font-semibold text-slate-900 dark:text-white hover:text-[#0052FF] dark:hover:text-[#38BDF8] text-left"
                          >
                            {r.name}
                          </button>
                        ) : safeSourceUrl ? (
                          <a
                            href={safeSourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, safeSourceUrl)}
                            className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                          >
                            <span>{r.name}</span>
                            <ExternalLink className="w-3 h-3 text-slate-400" />
                          </a>
                        ) : (
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {r.name}
                          </span>
                        )}
                        {r.isFeatured && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F59E0B]">
                            <Star className="w-3 h-3 fill-[#F59E0B]" />
                            Featured
                          </span>
                        )}
                        <EvidenceBadge
                          status={r.evidenceStatus || 'Verified'}
                          lastChecked={r.lastChecked || '2026-12-10'}
                          sourceUrl={safeSourceUrl || undefined}
                          compact
                        />
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                        Data Ref:{' '}
                        <span className="text-[#0052FF] dark:text-[#38BDF8]">{refLabel}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <span className="font-medium text-[#0052FF] dark:text-[#38BDF8]">
                        {r.round}
                      </span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span>{r.category}</span>
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        typeof r.amount === 'number' && r.amount > 0
                          ? 'text-emerald-600 dark:text-[#10B981]'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {amountDisplay}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {r.valuation || 'Undisclosed'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-[270px]">
                      {r.leadInvestors.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {r.leadInvestors.map((inv, invIdx) =>
                            onViewVcProfile && !/cryptorank|undisclosed/i.test(inv) ? (
                              <button
                                key={`${inv}-${invIdx}`}
                                type="button"
                                onClick={() => onViewVcProfile(inv)}
                                title={`Open ${inv} VC Profile`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-slate-700 dark:text-slate-200 hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                              >
                                <Landmark className="w-2.5 h-2.5 text-[#0052FF] dark:text-[#38BDF8]" />
                                <span>{inv}</span>
                              </button>
                            ) : (
                              <span key={`${inv}-${invIdx}`} className="text-slate-600 dark:text-slate-300">
                                {inv}
                                {invIdx < r.leadInvestors.length - 1 ? ',' : ''}
                              </span>
                            )
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">Undisclosed</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400">
                      {r.chains.length > 0 ? r.chains.slice(0, 3).join(' · ') : 'Multi-Chain'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                        {r.date > 1_000_000_000 ? formatTimeAgo(r.date) : 'Recent'}
                      </div>
                      {safeSourceUrl && (
                        <a
                          href={safeSourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, safeSourceUrl)}
                          className="inline-flex items-center gap-1 text-[11px] text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium mt-0.5"
                        >
                          <span>Verify Round</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </td>
                  </tr>
                );
              })}
              {pagedRaises.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    <Briefcase className="w-5 h-5 text-slate-400 mx-auto mb-2" />
                    No VC funding rounds matched your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          currentPage={page}
          totalItems={mergedRaises.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          itemLabel="VC rounds"
        />
      </section>
    </div>
  );
};
