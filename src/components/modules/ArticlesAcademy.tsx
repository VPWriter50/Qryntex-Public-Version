import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  Clock,
  ExternalLink,
  LayoutGrid,
  List,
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
  onNavigateToPoints?: () => void;
  onAskIntelligence?: (question: string) => void;
}

type DateFilterWindow = '24h' | '7d' | '30d' | 'all';
type ViewMode = 'grid' | 'wire';

const FEATURED_PUBLISHERS = [
  { id: 'All', label: 'All Publishers' },
  { id: 'CoinMarketCap Academy', label: 'CoinMarketCap' },
  { id: 'CoinGecko Learn', label: 'CoinGecko Learn' },
  { id: 'CryptoRank Insights', label: 'CryptoRank' },
  { id: 'Coinbase Learn', label: 'Coinbase Learn' },
  { id: 'Binance Announcements', label: 'Binance' },
  { id: 'Kraken Blog', label: 'Kraken' },
  { id: 'Bybit Announcements', label: 'Bybit' },
  { id: 'Messari', label: 'Messari' },
  { id: 'Glassnode Insights', label: 'Glassnode' },
  { id: 'Qryntex Research Desk', label: 'Qryntex Original' },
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
  sourceName: string;
  publishedAt: string;
  heightClass?: string;
}> = ({ thumbnailUrl, headline, sourceName, publishedAt, heightClass = 'h-44' }) => {
  const [errored, setErrored] = useState(false);

  if (thumbnailUrl && !errored) {
    return (
      <div
        className={`${heightClass} w-full overflow-hidden rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-100 dark:bg-[#0B0F17]`}
      >
        <img
          src={thumbnailUrl}
          alt={headline}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setErrored(true)}
          className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
        />
      </div>
    );
  }

  return (
    <div className="h-24 w-full rounded-lg border border-slate-200 dark:border-[#1E293B] bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50/70 dark:from-[#0B0F17] dark:via-[#111927] dark:to-[#0052FF]/15 flex items-center justify-between px-4">
      <div className="flex items-center gap-2.5 min-w-0">
        <BookOpen className="w-4 h-4 shrink-0 text-[#0052FF] dark:text-[#38BDF8]" />
        <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 truncate">
          {sourceName}
        </span>
      </div>
      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
        {formatTimeAgo(publishedAt)}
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
  onNavigateToPoints,
  onAskIntelligence,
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
  const [publisherFilter, setPublisherFilter] = useState<string>('All');
  const [ecosystemFilter, setEcosystemFilter] = useState<string>(() =>
    mapChainKeyToTag(globalSelectedChain)
  );
  const [dateFilter, setDateFilter] = useState<DateFilterWindow>('30d');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const [selectedArticle, setSelectedArticle] = useState<ArticleItem | null>(null);
  const [showSourcesModal, setShowSourcesModal] = useState(false);
  const [readArticleIds, setReadArticleIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('qryntex_read_articles_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!selectedArticle) return;
    setReadArticleIds((prev) => {
      if (prev.includes(selectedArticle.id)) return prev;
      const next = [selectedArticle.id, ...prev].slice(0, 200);
      try {
        window.localStorage.setItem('qryntex_read_articles_v1', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, [selectedArticle]);

  useEffect(() => {
    const mapped = mapChainKeyToTag(globalSelectedChain);
    if (ECOSYSTEM_OPTIONS.includes(mapped)) {
      setEcosystemFilter(mapped);
    } else if (globalSelectedChain === 'all') {
      setEcosystemFilter('All');
    }
  }, [globalSelectedChain]);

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

  const publisherCounts = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((it) => map.set(it.sourceName, (map.get(it.sourceName) || 0) + 1));
    return map;
  }, [items]);

  const allPublisherNames = useMemo(() => {
    const names = new Set<string>();
    items.forEach((it) => names.add(it.sourceName));
    effectiveSources.forEach((s) => names.add(s.name));
    return ['All', ...Array.from(names).sort((a, b) => a.localeCompare(b))];
  }, [items, effectiveSources]);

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
      if (publisherFilter !== 'All' && item.sourceName !== publisherFilter) {
        return false;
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
        const hay = `${item.headline} ${item.sourceName} ${item.excerpt} ${item.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, publisherFilter, ecosystemFilter, dateFilter, searchQuery]);

  const leadArticle = filteredItems[0] || null;
  const secondaryHighlights = filteredItems.slice(1, 3);
  const feedArticles = filteredItems.slice(3);

  const liveSourceCount = telemetry.filter((t) => t.enabled && t.status === 'live').length;
  const cachedSourceCount = telemetry.filter((t) => t.enabled && t.status === 'cached').length;
  const staleSourceCount = telemetry.filter((t) => t.enabled && t.status === 'stale').length;
  const activeFeedCount = telemetry.filter(
    (t) =>
      t.enabled &&
      t.retrievedCount > 0 &&
      (t.status === 'live' || t.status === 'cached' || t.status === 'stale')
  ).length;
  const failedSourceCount = telemetry.filter(
    (t) => t.enabled && (t.status === 'unavailable' || t.status === 'restricted')
  ).length;

  const researchAnalytics = useMemo(() => {
    const total = items.length || 1;
    const publisherMap = new Map<string, number>();
    for (const item of items) {
      publisherMap.set(item.sourceName, (publisherMap.get(item.sourceName) || 0) + 1);
    }
    const topPublishers = Array.from(publisherMap.entries())
      .map(([name, count]) => ({
        name,
        count,
        pct: Math.round((count / total) * 100),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
    const readInCurrent = items.filter((it) => readArticleIds.includes(it.id)).length;
    const readPct = Math.round((readInCurrent / total) * 100);
    const sourceHealthPct =
      effectiveSources.length > 0
        ? Math.round((activeFeedCount / effectiveSources.length) * 100)
        : 0;
    return { topPublishers, readInCurrent, readPct, sourceHealthPct };
  }, [items, readArticleIds, activeFeedCount, effectiveSources.length]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white">
                Articles &amp; Research
              </h1>
              <DataProvenanceBadge
                state={
                  liveSourceCount > 0
                    ? 'live'
                    : cachedSourceCount > 0
                    ? 'cached'
                    : staleSourceCount > 0
                    ? 'fallback'
                    : 'unavailable'
                }
                sourceName="CoinMarketCap · CoinGecko · CryptoRank + Exchanges"
                lastObserved={items[0]?.publishedAt}
                lastFetched={lastFetchedAt || undefined}
                compact
              />
            </div>
            <p className="text-[15px] text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              Live crypto articles, explainers, and protocol reports synced from CoinMarketCap
              Academy, CoinGecko Learn, CryptoRank Insights, Coinbase Learn, Binance, Kraken,
              Bybit, Messari, and Glassnode.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onNavigateToPoints && (
              <button
                type="button"
                onClick={onNavigateToPoints}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-emerald-200 dark:border-[#10B981]/30 bg-emerald-50 dark:bg-[#10B981]/10 hover:border-[#10B981] text-[13px] font-semibold text-emerald-700 dark:text-[#10B981] whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>Submit Research (+10 pts)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSourcesModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] hover:border-[#0052FF] text-[13px] font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap"
            >
              <Activity className="w-4 h-4 text-[#10B981]" />
              <span>Sources ({activeFeedCount}/{effectiveSources.length})</span>
            </button>
            <button
              type="button"
              onClick={() => void runSync(true)}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 disabled:opacity-60 text-white text-[13px] font-semibold whitespace-nowrap transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              <span>{isLoading ? 'Syncing...' : 'Refresh Wire'}</span>
            </button>
          </div>
        </div>

        <div className="mt-4 pt-3.5 border-t border-slate-200 dark:border-[#1E293B] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Research Library &amp; Reading Progress
            </span>
            {onAskIntelligence && (
              <button
                type="button"
                onClick={() =>
                  onAskIntelligence(
                    `Synthesize the key research themes across our latest crypto articles (${researchAnalytics.topPublishers
                      .map((p) => p.name)
                      .slice(0, 3)
                      .join(', ')}) focusing on ${
                      ecosystemFilter === 'All' ? 'Bitcoin, Ethereum, Solana, L2s, and RWA' : ecosystemFilter
                    }.`
                  )
                }
                className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF]/20 border border-[#0052FF]/25 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ask AI Research Synthesis</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Reading Progress</span>
                <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-[#10B981]">
                  {researchAnalytics.readPct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 dark:bg-[#10B981] transition-all"
                  style={{ width: `${researchAnalytics.readPct}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {researchAnalytics.readInCurrent} of {items.length} loaded briefs opened
              </p>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Active Source Health</span>
                <span className="font-mono tabular-nums font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                  {researchAnalytics.sourceHealthPct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0052FF] dark:bg-[#38BDF8] transition-all"
                  style={{ width: `${researchAnalytics.sourceHealthPct}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {activeFeedCount} active · {totalDuplicatesRemoved} duplicates stripped
              </p>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Top Publishers</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Click to filter</span>
              </div>
              <div className="space-y-1">
                {researchAnalytics.topPublishers.slice(0, 3).map((pub) => (
                  <button
                    key={pub.name}
                    type="button"
                    onClick={() =>
                      setPublisherFilter(publisherFilter === pub.name ? 'All' : pub.name)
                    }
                    className="w-full flex items-center justify-between gap-2 text-[11px] hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                  >
                    <span className="truncate text-slate-700 dark:text-slate-300">{pub.name}</span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {pub.count} ({pub.pct}%)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            Stories indexed:{' '}
            <strong className="text-slate-900 dark:text-white font-mono">{items.length}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Deduplicated:{' '}
            <strong className="text-slate-900 dark:text-white font-mono">
              {totalDuplicatesRemoved}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Active feeds:{' '}
            <strong
              className={`font-mono ${
                activeFeedCount > 0
                  ? 'text-emerald-600 dark:text-[#10B981]'
                  : 'text-amber-600 dark:text-[#F59E0B]'
              }`}
            >
              {isLoading && telemetry.length === 0 ? '...' : activeFeedCount}
            </strong>
            {telemetry.length > 0 && (
              <span className="ml-1 text-xs">
                ({liveSourceCount} live
                {cachedSourceCount > 0 ? ` · ${cachedSourceCount} cached` : ''}
                {staleSourceCount > 0 ? ` · ${staleSourceCount} stale` : ''}
                {failedSourceCount > 0 ? ` · ${failedSourceCount} failed` : ''})
              </span>
            )}
          </span>
          {lastFetchedAt && (
            <>
              <span aria-hidden="true">·</span>
              <span>Updated {formatTimeAgo(lastFetchedAt)}</span>
            </>
          )}
          </div>
        </div>
      </section>

      {/* Clean Publisher Navigation + Filter Controls (No Category Clutter) */}
      <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden">
        <div className="px-4 sm:px-5 border-b border-slate-200 dark:border-[#1E293B] flex items-center gap-2 overflow-x-auto">
          {FEATURED_PUBLISHERS.map((pub) => {
            const isSelected = publisherFilter === pub.id;
            const count = pub.id === 'All' ? items.length : publisherCounts.get(pub.id) || 0;
            return (
              <button
                key={pub.id}
                type="button"
                onClick={() => setPublisherFilter(pub.id)}
                className={`px-3 py-3 text-[13px] font-medium whitespace-nowrap border-b-2 transition-colors shrink-0 ${
                  isSelected
                    ? 'border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{pub.label}</span>
                {count > 0 && (
                  <span className="ml-1.5 font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          <div className="relative lg:col-span-5">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search CoinMarketCap, CoinGecko, CryptoRank, protocols..."
              className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0052FF]"
            />
          </div>

          <select
            aria-label="Filter by source platform"
            value={publisherFilter}
            onChange={(e) => setPublisherFilter(e.target.value)}
            className="lg:col-span-3 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0052FF]"
          >
            {allPublisherNames.map((pub) => (
              <option key={pub} value={pub}>
                {pub === 'All' ? 'All Publications' : pub}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by ecosystem or topic"
            value={ecosystemFilter}
            onChange={(e) => setEcosystemFilter(e.target.value)}
            className="lg:col-span-2 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0052FF]"
          >
            {ECOSYSTEM_OPTIONS.map((eco) => (
              <option key={eco} value={eco}>
                {eco === 'All' ? 'All Ecosystems' : eco}
              </option>
            ))}
          </select>

          <div className="lg:col-span-2 flex items-center gap-2">
            <select
              aria-label="Filter by date range"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as DateFilterWindow)}
              className="flex-1 min-w-0 px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0052FF]"
            >
              <option value="24h">24h</option>
              <option value="7d">7 Days</option>
              <option value="30d">30 Days</option>
              <option value="all">All Time</option>
            </select>

            <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Editorial Grid View"
                title="Editorial Grid View"
                className={`p-2 rounded-md ${
                  viewMode === 'grid'
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('wire')}
                aria-label="Scannable Wire List View"
                title="Wire List View"
                className={`p-2 rounded-md ${
                  viewMode === 'wire'
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Editorial Content */}
      {filteredItems.length === 0 ? (
        <div className="p-10 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-center space-y-3">
          <div className="text-lg font-semibold text-slate-900 dark:text-white">
            No matching articles for these filters
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Clear your search query or reset filters to view all live stories.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setPublisherFilter('All');
              setEcosystemFilter('All');
              setDateFilter('all');
            }}
            className="px-4 py-2.5 rounded-lg bg-[#0052FF] text-white text-sm font-semibold"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'wire' ? (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] flex items-center justify-between text-[13px] text-slate-500 dark:text-slate-400">
            <span>
              Showing <strong className="text-slate-900 dark:text-white">{filteredItems.length}</strong> stories
            </span>
            <span>Click any story to read summary &amp; citations</span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-[#1E293B]">
            {filteredItems.map((item) => {
              const safeUrl = sanitizeExternalUrl(item.originalUrl);
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedArticle(item)}
                  className="px-5 py-4 hover:bg-slate-50 dark:hover:bg-[#0B101B] cursor-pointer transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                        {item.sourceName}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatTimeAgo(item.publishedAt)}
                      </span>
                      {item.readingTimeMin && (
                        <>
                          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {item.readingTimeMin}m read
                          </span>
                        </>
                      )}
                      {item.tags.slice(0, 3).map((tag) => (
                        <span key={`${item.id}-wire-${tag}`} className="font-mono text-xs text-slate-400 dark:text-slate-500">
                          #{tag}
                        </span>
                      ))}
                    </div>
                    <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white hover:text-[#0052FF] dark:hover:text-[#38BDF8] line-clamp-2 leading-snug">
                      {item.headline}
                    </h3>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 text-[13px]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#0052FF] dark:text-[#38BDF8] whitespace-nowrap">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Brief</span>
                    </span>
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.stopPropagation();
                        openExternalUrl(e, safeUrl);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-slate-700 dark:text-slate-200 font-medium whitespace-nowrap"
                    >
                      <span>Source</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <div className="space-y-6">
          {leadArticle && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Primary Feature Card */}
              <article
                onClick={() => setSelectedArticle(leadArticle)}
                className="lg:col-span-7 group p-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] dark:hover:border-[#38BDF8] transition-colors cursor-pointer flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  <ArticleCardThumb
                    thumbnailUrl={leadArticle.thumbnailUrl}
                    headline={leadArticle.headline}
                    sourceName={leadArticle.sourceName}
                    publishedAt={leadArticle.publishedAt}
                    heightClass="h-60"
                  />
                  <div className="flex flex-wrap items-center gap-2 text-[13px]">
                    <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                      {leadArticle.sourceName}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                    <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatTimeAgo(leadArticle.publishedAt)}
                    </span>
                    {leadArticle.readingTimeMin && (
                      <>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                          <Clock className="w-3.5 h-3.5" />
                          {leadArticle.readingTimeMin}m read
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-[22px] font-bold text-slate-900 dark:text-white group-hover:text-[#0052FF] dark:group-hover:text-[#38BDF8] transition-colors leading-snug">
                    {leadArticle.headline}
                  </h2>
                  {leadArticle.excerpt && (
                    <p className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                      {leadArticle.excerpt}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5 border-t border-slate-100 dark:border-[#1E293B] text-[13px]">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {leadArticle.tags.slice(0, 4).map((t) => (
                      <span key={`${leadArticle.id}-${t}`}>#{t}</span>
                    ))}
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                      <Sparkles className="w-4 h-4" />
                      <span>Read Brief</span>
                    </span>
                    <a
                      href={sanitizeExternalUrl(leadArticle.originalUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.stopPropagation();
                        openExternalUrl(e, leadArticle.originalUrl);
                      }}
                      className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    >
                      <span>Original</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </article>

              {/* Secondary Stacked Briefs */}
              {secondaryHighlights.length > 0 && (
                <div className="lg:col-span-5 flex flex-col gap-5">
                  {secondaryHighlights.map((sec) => {
                    const safeUrl = sanitizeExternalUrl(sec.originalUrl);
                    return (
                      <article
                        key={sec.id}
                        onClick={() => setSelectedArticle(sec)}
                        className="flex-1 group p-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] dark:hover:border-[#38BDF8] transition-colors cursor-pointer flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[13px]">
                            <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                              {sec.sourceName}
                            </span>
                            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {formatTimeAgo(sec.publishedAt)}
                            </span>
                          </div>
                          <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-[#0052FF] dark:group-hover:text-[#38BDF8] transition-colors line-clamp-2 leading-snug">
                            {sec.headline}
                          </h3>
                          {sec.excerpt && (
                            <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                              {sec.excerpt}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-[#1E293B] text-[13px]">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Open Brief</span>
                          </span>
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => {
                              e.stopPropagation();
                              openExternalUrl(e, safeUrl);
                            }}
                            className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium"
                          >
                            <span>Read Source</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 3-Column Editorial Feed */}
          {feedArticles.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {feedArticles.map((item) => {
                const safeUrl = sanitizeExternalUrl(item.originalUrl);
                return (
                  <article
                    key={item.id}
                    onClick={() => setSelectedArticle(item)}
                    className="group p-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] dark:hover:border-[#38BDF8] transition-colors cursor-pointer flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <ArticleCardThumb
                        thumbnailUrl={item.thumbnailUrl}
                        headline={item.headline}
                        sourceName={item.sourceName}
                        publishedAt={item.publishedAt}
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                        <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8] truncate">
                          {item.sourceName}
                        </span>
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatTimeAgo(item.publishedAt)}
                        </span>
                      </div>

                      <h3 className="text-[17px] font-semibold text-slate-900 dark:text-white group-hover:text-[#0052FF] dark:group-hover:text-[#38BDF8] transition-colors line-clamp-2 leading-snug">
                        {item.headline}
                      </h3>

                      {item.excerpt && (
                        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-3">
                          {item.excerpt}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-[#1E293B]">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                        {item.tags.slice(0, 3).map((tag) => (
                          <span key={`${item.id}-${tag}`}>#{tag}</span>
                        ))}
                      </div>

                      {item.relatedCoverage && item.relatedCoverage.length > 0 && (
                        <div
                          className="text-[13px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span>Related:</span>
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

                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Open Brief</span>
                        </span>

                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            e.stopPropagation();
                            openExternalUrl(e, safeUrl);
                          }}
                          className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium"
                        >
                          <span>Read Source</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Article Reader Drawer */}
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
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0F1623] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Source Registry &amp; Session Telemetry
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Toggle publishers or inspect live /api/rss XML feed retrieval telemetry.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSourcesModal(false)}
                aria-label="Close sources modal"
                className="p-2 rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161F30]"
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
