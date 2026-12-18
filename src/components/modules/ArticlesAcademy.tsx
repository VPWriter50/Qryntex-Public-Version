import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  ExternalLink,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ChainKey,
  NewsFeedSource,
  ProjectProfile,
  ResearchArticle,
} from '../../types';
import type {
  ArticleIntelligenceCategory,
  ArticleItem,
  ArticleSourceConfig,
  SourceFetchTelemetry,
} from '../../types/articles';
import {
  DEFAULT_ARTICLE_SOURCE_REGISTRY,
  convertCuratedOriginalsToItems,
  fetchIntelligenceFeeds,
} from '../../utils/newsEngine';
import { formatTimeAgo } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { ArticleReaderDrawer } from './ArticleReaderDrawer';
import { SourceQualityDashboard } from './SourceQualityDashboard';
import { DataProvenanceBadge } from '../DataProvenanceBadge';

interface ArticlesAcademyProps {
  articles: ResearchArticle[];
  researchFeeds?: NewsFeedSource[];
  articleSources?: ArticleSourceConfig[];
  onUpdateArticleSources?: (nextSources: ArticleSourceConfig[]) => void;
  globalSelectedChain?: ChainKey;
  projects?: ProjectProfile[];
  onSelectProject?: (project: ProjectProfile) => void;
}

type CategoryTab = 'All' | ArticleIntelligenceCategory;
type DateFilterWindow = '24h' | '7d' | '30d' | 'all';

const CATEGORY_TABS: Array<{ id: CategoryTab; label: string }> = [
  { id: 'All', label: 'All Coverage' },
  { id: 'Featured', label: 'Featured' },
  { id: 'Latest', label: 'Latest' },
  { id: 'Trending', label: 'Trending' },
  { id: 'Announcements', label: 'Official Announcements' },
  { id: 'Research', label: 'Research & Analysis' },
  { id: 'Education', label: 'Educational' },
];

const ECOSYSTEM_OPTIONS = [
  'All',
  'BTC',
  'Ethereum',
  'Solana',
  'Base',
  'Arbitrum',
  'Optimism',
  'Polygon',
  'BNB Chain',
  'Stablecoins',
  'RWA',
  'AI + Web3',
];

function mapChainKeyToTag(chainKey?: ChainKey): string {
  if (!chainKey || chainKey === 'all') return 'All';
  if (chainKey === 'bnb') return 'BNB Chain';
  return chainKey.charAt(0).toUpperCase() + chainKey.slice(1).toLowerCase();
}

const ArticleCardThumb: React.FC<{
  thumbnailUrl?: string;
  headline: string;
  sourceCategory: string;
  isExternal: boolean;
}> = ({ thumbnailUrl, headline, sourceCategory, isExternal }) => {
  const [errored, setErrored] = useState(false);

  if (thumbnailUrl && !errored) {
    return (
      <div className="h-36 w-full overflow-hidden rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-100 dark:bg-[#0B0F17]">
        <img
          src={thumbnailUrl}
          alt={headline}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setErrored(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="h-24 w-full rounded-lg border border-slate-200 dark:border-[#1E293B] bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50/60 dark:from-[#0B0F17] dark:via-[#111927] dark:to-[#0052FF]/15 flex items-center justify-between px-4">
      <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400">
        {isExternal ? (
          <Newspaper className="w-5 h-5 text-[#0052FF] dark:text-[#38BDF8]" />
        ) : (
          <BookOpen className="w-5 h-5 text-[#10B981]" />
        )}
        <span className="text-[11px] font-semibold uppercase tracking-wider">
          {sourceCategory}
        </span>
      </div>
      <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
        {isExternal ? 'RSS / WIRE' : 'QRYNTEX DESK'}
      </span>
    </div>
  );
};

export const ArticlesAcademy: React.FC<ArticlesAcademyProps> = ({
  articles,
  articleSources,
  onUpdateArticleSources,
  globalSelectedChain = 'all',
  projects = [],
  onSelectProject,
}) => {
  const effectiveSources = useMemo(
    () =>
      Array.isArray(articleSources) && articleSources.length > 0
        ? articleSources
        : DEFAULT_ARTICLE_SOURCE_REGISTRY,
    [articleSources]
  );

  const [items, setItems] = useState<ArticleItem[]>(() =>
    convertCuratedOriginalsToItems(articles, new Date().toISOString())
  );
  const [telemetry, setTelemetry] = useState<SourceFetchTelemetry[]>([]);
  const [lastFetchedAt, setLastFetchedAt] = useState<string | null>(null);
  const [totalDuplicatesRemoved, setTotalDuplicatesRemoved] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryTab>('All');
  const [publisherFilter, setPublisherFilter] = useState<string>('All');
  const [nativeCategoryFilter, setNativeCategoryFilter] = useState<string>('All');
  const [groupByNativeCategory, setGroupByNativeCategory] = useState<boolean>(false);
  const [ecosystemFilter, setEcosystemFilter] = useState<string>(() =>
    mapChainKeyToTag(globalSelectedChain)
  );
  const [dateFilter, setDateFilter] = useState<DateFilterWindow>('30d');

  const [selectedArticle, setSelectedArticle] = useState<ArticleItem | null>(null);
  const [showSourcesModal, setShowSourcesModal] = useState(false);

  useEffect(() => {
    const mapped = mapChainKeyToTag(globalSelectedChain);
    if (ECOSYSTEM_OPTIONS.includes(mapped)) {
      setEcosystemFilter(mapped);
    } else if (globalSelectedChain === 'all') {
      setEcosystemFilter('All');
    }
  }, [globalSelectedChain]);

  useEffect(() => {
    setNativeCategoryFilter('All');
  }, [publisherFilter]);

  const runSync = useCallback(
    async (forceRefresh = false) => {
      setIsLoading(true);
      try {
        const snapshot = await fetchIntelligenceFeeds(effectiveSources, articles, {
          forceRefresh,
        });
        setItems(snapshot.items);
        setTelemetry(snapshot.telemetry);
        setLastFetchedAt(snapshot.fetchedAt);
        setTotalDuplicatesRemoved(snapshot.totalDuplicatesRemoved);
      } finally {
        setIsLoading(false);
      }
    },
    [effectiveSources, articles]
  );

  useEffect(() => {
    void runSync(false);
  }, [runSync]);

  const handleToggleSource = (sourceId: string) => {
    const updated = effectiveSources.map((s) =>
      s.id === sourceId ? { ...s, enabled: !s.enabled } : s
    );
    if (onUpdateArticleSources) {
      onUpdateArticleSources(updated);
    }
  };

  const publisherOptions = useMemo(() => {
    const names = new Set<string>();
    items.forEach((it) => names.add(it.sourceName));
    effectiveSources.forEach((s) => names.add(s.name));
    return ['All', ...Array.from(names).sort((a, b) => a.localeCompare(b))];
  }, [items, effectiveSources]);

  const nativeCategoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const scoped =
      publisherFilter === 'All'
        ? items
        : items.filter((it) => it.sourceName === publisherFilter);
    for (const it of scoped) {
      const nc = it.nativeCategory || it.category;
      counts.set(nc, (counts.get(nc) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14);
  }, [items, publisherFilter]);

  const filteredItems = useMemo(() => {
    const nowMs = Date.now();
    const maxAgeMs =
      dateFilter === '24h'
        ? 24 * 3600 * 1000
        : dateFilter === '7d'
        ? 7 * 24 * 3600 * 1000
        : dateFilter === '30d'
        ? 30 * 24 * 3600 * 1000
        : Infinity;

    const q = searchQuery.trim().toLowerCase();

    return items.filter((item) => {
      if (activeCategory !== 'All' && item.category !== activeCategory) {
        return false;
      }
      if (publisherFilter !== 'All' && item.sourceName !== publisherFilter) {
        return false;
      }
      if (nativeCategoryFilter !== 'All') {
        const nc = item.nativeCategory || item.category;
        if (nc !== nativeCategoryFilter) return false;
      }
      if (ecosystemFilter !== 'All') {
        const ecoLower = ecosystemFilter.toLowerCase();
        const matchesTag = item.tags.some((t) => t.toLowerCase() === ecoLower);
        const matchesText = `${item.headline} ${item.excerpt}`.toLowerCase().includes(ecoLower);
        if (!matchesTag && !matchesText) return false;
      }
      if (Number.isFinite(maxAgeMs)) {
        const pubMs = Date.parse(item.publishedAt);
        if (Number.isFinite(pubMs) && nowMs - pubMs > maxAgeMs && item.isExternal) {
          return false;
        }
      }
      if (q) {
        const hay = `${item.headline} ${item.sourceName} ${item.nativeCategory || ''} ${item.excerpt} ${item.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    items,
    activeCategory,
    publisherFilter,
    nativeCategoryFilter,
    ecosystemFilter,
    dateFilter,
    searchQuery,
  ]);

  const groupedByNativeCategory = useMemo(() => {
    const map = new Map<string, ArticleItem[]>();
    for (const item of filteredItems) {
      const key = item.nativeCategory || item.category;
      const list = map.get(key) || [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [filteredItems]);

  const liveSourceCount = telemetry.filter((t) => t.status === 'live').length;
  const cachedSourceCount = telemetry.filter(
    (t) => t.status === 'cached' || t.status === 'stale'
  ).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
                Evidence-Based Intelligence · $0 Open Feed Pipeline
              </div>
              <DataProvenanceBadge
                state={liveSourceCount > 0 ? 'live' : cachedSourceCount > 0 ? 'cached' : 'fallback'}
                sourceName="Multi-Publisher RSS & Qryntex Desk"
                lastObserved={items[0]?.publishedAt}
                lastFetched={lastFetchedAt || undefined}
                compact
              />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Crypto News &amp; Research Intelligence Centre
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
              Multi-publisher RSS/API synthesis across exchanges, primary publications, protocol
              foundations, and Qryntex Original Research. Deduplicated client-side with strict
              publisher attribution.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSourcesModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B0F17] hover:border-[#0052FF] text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap"
            >
              <Activity className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Sources &amp; Telemetry</span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                ({liveSourceCount + cachedSourceCount}/{effectiveSources.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => void runSync(true)}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0052FF] hover:bg-[#0045D8] disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>{isLoading ? 'Syncing Feeds...' : 'Sync Feeds'}</span>
            </button>
          </div>
        </div>

        {/* Quiet Telemetry Line */}
        <div className="mt-4 pt-3 border-t border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            Stories indexed:{' '}
            <strong className="text-slate-900 dark:text-white">{items.length}</strong>
          </span>
          <span>·</span>
          <span>
            Duplicates filtered:{' '}
            <strong className="text-slate-900 dark:text-white">{totalDuplicatesRemoved}</strong>
          </span>
          <span>·</span>
          <span>
            Session sources:{' '}
            <strong className="text-emerald-700 dark:text-[#10B981]">{liveSourceCount} live</strong>
            {cachedSourceCount > 0 && ` / ${cachedSourceCount} cached`}
          </span>
          {lastFetchedAt && (
            <>
              <span>·</span>
              <span>Last check: {formatTimeAgo(lastFetchedAt)}</span>
            </>
          )}
        </div>
      </section>

      {/* Filter & Search Bar */}
      <section className="space-y-3">
        {/* Category Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {CATEGORY_TABS.map((tab) => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                    active
                      ? 'bg-[#0052FF] border-[#0052FF] text-white'
                      : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setGroupByNativeCategory((prev) => !prev)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap transition-colors ${
              groupByNativeCategory
                ? 'bg-slate-900 dark:bg-[#1E293B] border-slate-900 dark:border-[#38BDF8] text-white'
                : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-[#0052FF]'
            }`}
          >
            {groupByNativeCategory ? 'Grouped by Source Category' : 'Group by Source Category'}
          </button>
        </div>

        {/* Exchange & Publisher Quick Shelf */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1 shrink-0">
            Exchanges &amp; Publishers:
          </span>
          {[
            'All',
            'Binance Announcements',
            'Coinbase Blog',
            'Kraken Blog',
            'Bybit Announcements',
            'Crypto.com Newsroom',
            'CoinDesk',
            'Cointelegraph',
            'The Block',
            'Blockworks',
            'Messari',
            'Glassnode Insights',
            'Ethereum Foundation',
            'Qryntex Research Desk',
          ].map((pubName) => {
            const active = publisherFilter === pubName;
            return (
              <button
                key={pubName}
                type="button"
                onClick={() => setPublisherFilter(pubName)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'bg-[#0052FF]/15 border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] font-semibold'
                    : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                {pubName === 'All' ? 'All Platforms' : pubName}
              </button>
            );
          })}
        </div>

        {/* Native Source-Platform Category Shelf */}
        {nativeCategoryCounts.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1 shrink-0">
              Source Category:
            </span>
            <button
              type="button"
              onClick={() => setNativeCategoryFilter('All')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                nativeCategoryFilter === 'All'
                  ? 'bg-slate-900 dark:bg-[#1E293B] border-slate-900 dark:border-slate-600 text-white'
                  : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:border-[#0052FF]'
              }`}
            >
              All Sections
            </button>
            {nativeCategoryCounts.map(([catName, count]) => {
              const active = nativeCategoryFilter === catName;
              return (
                <button
                  key={catName}
                  type="button"
                  onClick={() => setNativeCategoryFilter(catName)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    active
                      ? 'bg-[#0052FF] border-[#0052FF] text-white'
                      : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:border-[#0052FF]'
                  }`}
                >
                  {catName} <span className="opacity-70 font-mono">({count})</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Search + Dropdown Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="relative lg:col-span-5">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search headlines, protocols, publishers, or tags..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0052FF]"
            />
          </div>

          <select
            aria-label="Filter by publisher"
            value={publisherFilter}
            onChange={(e) => setPublisherFilter(e.target.value)}
            className="lg:col-span-3 px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0052FF]"
          >
            {publisherOptions.map((pub) => (
              <option key={pub} value={pub}>
                {pub === 'All' ? 'All Publishers' : pub}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by ecosystem or topic"
            value={ecosystemFilter}
            onChange={(e) => setEcosystemFilter(e.target.value)}
            className="lg:col-span-2 px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0052FF]"
          >
            {ECOSYSTEM_OPTIONS.map((eco) => (
              <option key={eco} value={eco}>
                {eco === 'All' ? 'All Chains & Topics' : eco}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by date range"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as DateFilterWindow)}
            className="lg:col-span-2 px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0052FF]"
          >
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="all">All Dates</option>
          </select>
        </div>
      </section>

      {/* Articles & Intelligence Grid */}
      {filteredItems.length === 0 ? (
        <div className="p-10 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-center space-y-2">
          <div className="text-sm font-semibold text-slate-900 dark:text-white">
            No matching intelligence briefs in this filter window
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Try widening the date range, resetting the publisher/ecosystem dropdowns, or running a
            session feed sync.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setActiveCategory('All');
              setPublisherFilter('All');
              setNativeCategoryFilter('All');
              setEcosystemFilter('All');
              setDateFilter('all');
            }}
            className="mt-2 px-3.5 py-1.5 rounded-lg bg-[#0052FF] text-white text-xs font-semibold"
          >
            Reset Filters
          </button>
        </div>
      ) : groupByNativeCategory ? (
        <div className="space-y-6">
          {groupedByNativeCategory.map(([sectionName, sectionItems]) => (
            <section key={sectionName} className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#1E293B] pb-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {sectionName}
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {sectionItems.length} articles
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {sectionItems.map((item) => {
                  const safeUrl = sanitizeExternalUrl(item.originalUrl);
                  return (
                    <article
                      key={item.id}
                      onClick={() => setSelectedArticle(item)}
                      className="group p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] dark:hover:border-[#38BDF8] transition-colors cursor-pointer flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-3">
                        <ArticleCardThumb
                          thumbnailUrl={item.thumbnailUrl}
                          headline={item.headline}
                          sourceCategory={item.sourceCategory}
                          isExternal={item.isExternal}
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold border whitespace-nowrap shrink-0 ${
                              item.isExternal
                                ? 'bg-slate-100 dark:bg-[#161F30] border-slate-300 dark:border-[#243247] text-slate-700 dark:text-slate-200'
                                : 'bg-[#0052FF]/10 border-[#0052FF]/35 text-[#0052FF] dark:text-[#38BDF8]'
                            }`}
                          >
                            {item.nativeCategory || item.category}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {formatTimeAgo(item.publishedAt)}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {item.sourceName}
                          </span>
                          {' · '}
                          <span>{item.sourceCategory}</span>
                        </div>
                        <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white group-hover:text-[#0052FF] dark:group-hover:text-[#38BDF8] transition-colors line-clamp-2 leading-snug">
                          {item.headline}
                        </h3>
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-3">
                          {item.excerpt || 'Open brief or original article for details.'}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-slate-100 dark:border-[#1E293B] flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Open AI Brief</span>
                        </span>
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, safeUrl)}
                          className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium"
                        >
                          <span>Source</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const safeUrl = sanitizeExternalUrl(item.originalUrl);
            return (
              <article
                key={item.id}
                onClick={() => setSelectedArticle(item)}
                className="group p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] dark:hover:border-[#38BDF8] transition-colors cursor-pointer flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  <ArticleCardThumb
                    thumbnailUrl={item.thumbnailUrl}
                    headline={item.headline}
                    sourceCategory={item.sourceCategory}
                    isExternal={item.isExternal}
                  />

                  {/* Publisher Badge + Category Metadata */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold border whitespace-nowrap shrink-0 max-w-[65%] truncate ${
                        item.isExternal
                          ? 'bg-slate-100 dark:bg-[#161F30] border-slate-300 dark:border-[#243247] text-slate-700 dark:text-slate-200'
                          : 'bg-[#0052FF]/10 border-[#0052FF]/35 text-[#0052FF] dark:text-[#38BDF8]'
                      }`}
                    >
                      {item.nativeCategory || (item.isExternal ? 'External Publisher' : 'Qryntex Original')}
                    </span>

                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatTimeAgo(item.publishedAt)}
                    </span>
                  </div>

                  {/* Quiet unboxed attribution line */}
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {item.sourceName}
                    </span>
                    {' · '}
                    <span>{item.sourceCategory}</span>
                    {' · '}
                    <span>{item.category}</span>
                  </div>

                  {/* Headline */}
                  <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white group-hover:text-[#0052FF] dark:group-hover:text-[#38BDF8] transition-colors line-clamp-2 leading-snug">
                    {item.headline}
                  </h2>

                  {/* Excerpt / Qryntex Short Summary */}
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-3">
                    {item.excerpt
                      ? item.excerpt
                      : 'Publisher excerpt unavailable in feed; open brief or original article for details.'}
                  </p>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-[#1E293B]">
                  {/* Ecosystem / Token Tags */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.tags.slice(0, 3).map((tag) => (
                      <span
                        key={`${item.id}-${tag}`}
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#161F30] text-[11px] font-medium text-slate-600 dark:text-slate-300"
                      >
                        {tag}
                      </span>
                    ))}
                    {item.tags.length > 3 && (
                      <span className="text-[11px] text-slate-400 font-mono">
                        +{item.tags.length - 3}
                      </span>
                    )}
                  </div>

                  {/* Multi-Publisher Coverage Cluster Links */}
                  {item.relatedCoverage && item.relatedCoverage.length > 0 && (
                    <div
                      className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span>Also covered:</span>
                      {item.relatedCoverage.map((cov) => (
                        <a
                          key={`${cov.sourceId}-${cov.originalUrl}`}
                          href={sanitizeExternalUrl(cov.originalUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, cov.originalUrl)}
                          className="inline-flex items-center gap-0.5 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
                        >
                          <span>{cov.sourceName}</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Footer Actions */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Open AI Brief</span>
                    </span>

                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => openExternalUrl(e, safeUrl)}
                      className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium"
                    >
                      <span>Source</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* 10-Section Reader Drawer */}
      <ArticleReaderDrawer
        article={selectedArticle}
        allArticles={items}
        projects={projects}
        onClose={() => setSelectedArticle(null)}
        onSelectArticle={(next) => setSelectedArticle(next)}
        onSelectProject={onSelectProject}
      />

      {/* Sources & Data Quality Modal */}
      {showSourcesModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Sources & Data Quality Dashboard"
          onClick={() => setShowSourcesModal(false)}
        >
          <div
            className="w-full max-w-5xl max-h-[88vh] bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-[#1E293B] rounded-xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0F1623] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Source Registry &amp; Session Telemetry
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Toggle sources for your session or inspect feed retrieval and deduplication logs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSourcesModal(false)}
                aria-label="Close sources modal"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161F30]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <SourceQualityDashboard
                sources={effectiveSources}
                telemetry={telemetry}
                isLoading={isLoading}
                onRefresh={() => void runSync(true)}
                onToggleSource={onUpdateArticleSources ? handleToggleSource : undefined}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
