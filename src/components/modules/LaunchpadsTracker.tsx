import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart2,
  Bookmark,
  ExternalLink,
  Layers,
  RefreshCw,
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
  LaunchpadSpotBenchmark,
  ProjectProfile,
} from '../../types';
import {
  fetchBinanceLaunchpadBenchmarks,
  fetchLiveLaunchpadEcosystemTokens,
  fetchLiveTokenLaunchNotices,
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
}

type LaunchpadSubTab = 'platforms' | 'sales' | 'ecosystem';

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
  const [benchmarks, setBenchmarks] = useState<LaunchpadSpotBenchmark[]>([]);
  const [ecosystemCoins, setEcosystemCoins] = useState<LiveLaunchpadToken[]>([]);
  const [launchNotices, setLaunchNotices] = useState<LiveTokenLaunchNotice[]>([]);
  const [benchmarksLive, setBenchmarksLive] = useState(false);
  const [benchmarksLoading, setBenchmarksLoading] = useState(false);

  const loadBenchmarks = useCallback(async () => {
    setBenchmarksLoading(true);
    try {
      const [bncRes, ecoRes, noticeRes] = await Promise.all([
        fetchBinanceLaunchpadBenchmarks(),
        fetchLiveLaunchpadEcosystemTokens(),
        fetchLiveTokenLaunchNotices(),
      ]);
      if (bncRes.data.length > 0) setBenchmarks(bncRes.data);
      if (ecoRes.data.length > 0) setEcosystemCoins(ecoRes.data);
      if (noticeRes.data.length > 0) setLaunchNotices(noticeRes.data);
      setBenchmarksLive(bncRes.isLive || ecoRes.isLive || noticeRes.isLive);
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
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
              Launchpads &amp; IDO / ICO / IEO Hub
            </h2>
            <DataProvenanceBadge
              state={benchmarksLive ? 'live' : 'cached'}
              sourceName={
                benchmarksLive
                  ? 'CoinGecko Launchpad API + Binance + Bybit'
                  : 'Curated Verified Registry'
              }
              lastObserved={benchmarksLive ? new Date().toISOString() : '2026-12-10'}
              compact
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Live launchpad tokens, exchange Launchpool/TGE announcements, {launchpadPlatforms.length} launchpad platforms, and {idoSales.length} token sales.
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
              <Rocket className="w-3.5 h-3.5" />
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
            <span className="text-[11px] font-mono text-teal-600 dark:text-[#14B8A6]">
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
                      className={`text-[11px] font-mono font-semibold tabular-nums ${
                        isUp ? 'text-teal-600 dark:text-[#14B8A6]' : 'text-rose-600 dark:text-[#EF4444]'
                      }`}
                    >
                      {formatPercent(b.priceChangePercent)}
                    </span>
                  </div>
                  <div className="text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatUsd(b.lastPrice)}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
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
            <span className="text-[11px] font-mono text-teal-600 dark:text-[#14B8A6]">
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
                  <div className="flex items-center justify-between gap-2 text-[11px]">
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

      {/* SUB-TAB 2: LIVE COINGECKO LAUNCHPAD ECOSYSTEM TOKENS */}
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
            <span className="text-[11px] font-mono text-teal-600 dark:text-[#14B8A6]">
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
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-xs">
                {ecosystemCoins.map((c, idx) => {
                  const safeUrl = sanitizeExternalUrl(c.officialUrl);
                  const isUp = c.change24hPct >= 0;
                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-12"
                    >
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">
                        {c.marketCapRank || idx + 1}
                      </td>
                      <td className="py-2.5 px-4">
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
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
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
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {formatUsd(c.marketCap, true)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                        {formatUsd(c.volume24h, true)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, safeUrl)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-medium text-[#0052FF] dark:text-[#38BDF8]"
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
                          <div>{sale.tokenPrice}</div>
                          {(() => {
                            const liveSpot = liveSpotByTicker.get(sale.ticker.toUpperCase());
                            if (!liveSpot) return null;
                            return (
                              <div className="text-[10px] text-teal-600 dark:text-[#14B8A6]">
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
