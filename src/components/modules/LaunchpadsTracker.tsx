import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart2,
  Bookmark,
  ExternalLink,
  Layers,
  Rocket,
  Search,
  Star,
  X,
} from 'lucide-react';
import { CHAIN_CONFIGS, HEADER_CHAIN_LIST } from '../../data/chains';
import { DEFAULT_LAUNCHPAD_PLATFORMS } from '../../data/institutionalData';
import type {
  ChainKey,
  IdoSaleItem,
  LaunchpadPlatformItem,
  ProjectProfile,
} from '../../types';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { loadWatchedSales, saveWatchedSales } from '../../utils/storage';

interface LaunchpadsTrackerProps {
  globalSelectedChain: ChainKey;
  walletAddress: string | null;
  idoSales: IdoSaleItem[];
  launchpadPlatforms?: LaunchpadPlatformItem[];
  projects?: ProjectProfile[];
  onSelectProject?: (project: ProjectProfile) => void;
}

type LaunchpadSubTab = 'platforms' | 'sales';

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
}) => {
  const [subTab, setSubTab] = useState<LaunchpadSubTab>('platforms');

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

  const handleJumpToPlatformSales = (launchpadName: string) => {
    setSearchQuery(launchpadName);
    setStatusFilter('All');
    setTypeFilter('All');
    setChainFilter('all');
    setSubTab('sales');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Launchpads &amp; IDO / ICO / IEO Hub
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Compare {launchpadPlatforms.length} leading launchpad platforms and track {idoSales.length} active, upcoming &amp; completed token sales with CryptoRank benchmarks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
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
              <span>Launchpad Platforms ({launchpadPlatforms.length})</span>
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
              <Rocket className="w-3.5 h-3.5" />
              <span>Active &amp; Upcoming Sales ({idoSales.length})</span>
            </button>
          </div>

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
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F59E0B]">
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
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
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

      {/* SUB-TAB 2: ACTIVE & UPCOMING TOKEN SALES */}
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
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F59E0B]">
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
                          {sale.tokenPrice}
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
