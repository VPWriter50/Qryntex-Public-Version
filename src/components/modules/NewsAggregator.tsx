import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Download,
  ExternalLink,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { getModuleProvenance } from '../../services/api';
import type { CryptoNewsItem } from '../../types';
import { formatTimeAgo } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { downloadCsvFile } from '../../utils/share';
import { DataProvenanceBadge } from '../DataProvenanceBadge';
import { PaginationBar } from '../PaginationBar';

interface NewsAggregatorProps {
  articles: CryptoNewsItem[];
  customNews?: CryptoNewsItem[];
  isLoading: boolean;
  onRefresh: () => void;
  onAskIntelligence?: (question: string) => void;
}

type HeadlineSentiment = 'bullish' | 'risk' | 'neutral';
const SAVED_NEWS_KEY = 'qryntex_saved_news_v1';

function classifyHeadlineSentiment(title: string, body: string): HeadlineSentiment {
  const text = `${title} ${body}`.toLowerCase();
  const riskRe = /\b(hack|hacked|exploit|exploited|drain|scam|rug|phishing|breach|lawsuit|sec sues|ban|banned|crash|plunge|liquidation|liquidated|warning|vulnerability|outage|insolvent|bankrupt|fraud)\b/;
  const bullRe = /\b(surge|surges|rally|rallies|all-time high|ath|approval|approved|launch|launches|record|inflow|inflows|adoption|partnership|milestone|bullish|breakout|raises|funding|upgrade|expansion)\b/;
  const hasRisk = riskRe.test(text);
  const hasBull = bullRe.test(text);
  if (hasRisk && !hasBull) return 'risk';
  if (hasBull && !hasRisk) return 'bullish';
  if (hasRisk && hasBull) return 'neutral';
  return 'neutral';
}

function loadSavedNewsIds(): string[] {
  try {
    const raw = window.localStorage.getItem(SAVED_NEWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const NEWS_CATEGORIES = [
  'All',
  'Breaking News',
  'Base & L2s',
  'DeFi',
  'Regulation',
  'Security & Hacks',
  'Macro/Finance',
] as const;

const PUBLISHER_FILTERS = [
  'All Publishers',
  'Cointelegraph',
  'CoinDesk',
  'The Block',
  'DL News',
  'Blockworks',
  'Watcher.Guru',
  'Decrypt',
  'CryptoCompare',
] as const;

type NewsCategory = (typeof NEWS_CATEGORIES)[number];
type PublisherFilter = (typeof PUBLISHER_FILTERS)[number];
const PAGE_SIZE = 16;

export const NewsAggregator: React.FC<NewsAggregatorProps> = ({
  articles,
  customNews = [],
  isLoading,
  onRefresh,
  onAskIntelligence,
}) => {
  const [category, setCategory] = useState<NewsCategory>('All');
  const [publisher, setPublisher] = useState<PublisherFilter>('All Publishers');
  const [sentimentFilter, setSentimentFilter] = useState<'all' | HeadlineSentiment | 'saved'>('all');
  const [savedIds, setSavedIds] = useState<string[]>(() => loadSavedNewsIds());
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [category, publisher, sentimentFilter, searchQuery]);

  const toggleSaveHeadline = (key: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(key) ? prev.filter((id) => id !== key) : [...prev, key];
      try {
        window.localStorage.setItem(SAVED_NEWS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const mergedArticles = useMemo(() => {
    const combined = [...customNews, ...articles];
    const seen = new Set<string>();
    const deduped: CryptoNewsItem[] = [];
    for (const item of combined) {
      const key = item.title.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      deduped.push(item);
    }
    return deduped.sort((a, b) => (b.published_on || 0) - (a.published_on || 0));
  }, [articles, customNews]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedArticles.filter((item) => {
      if (publisher !== 'All Publishers') {
        const srcLower = (item.source || '').toLowerCase();
        if (publisher === 'CryptoCompare') {
          const isMajorRss =
            /(cointelegraph|coindesk|the block|theblock|dl news|dlnews|blockworks|watcher\.guru|decrypt)/i.test(
              srcLower
            );
          if (isMajorRss) return false;
        } else if (!srcLower.includes(publisher.toLowerCase())) {
          return false;
        }
      }

      const hay = `${item.title} ${item.categories} ${item.body}`.toLowerCase();
      if (category === 'Breaking News') {
        if (
          !item.categories.toLowerCase().includes('breaking news') &&
          !/(breaking|just in|alert|launch|announces|record|milestone)/i.test(hay)
        ) {
          return false;
        }
      } else if (category === 'Base & L2s') {
        if (
          !item.categories.toLowerCase().includes('base & l2s') &&
          !/(base|layer 2|l2|arbitrum|optimism|rollup|coinbase|linea|scroll|zksync|superchain)/i.test(
            hay
          )
        ) {
          return false;
        }
      } else if (category === 'DeFi') {
        if (
          !item.categories.toLowerCase().includes('defi') &&
          !/(defi|dex|yield|liquidity|stablecoin|protocol|aave|uniswap|aerodrome|lending|tvl)/i.test(
            hay
          )
        ) {
          return false;
        }
      } else if (category === 'Regulation') {
        if (
          !item.categories.toLowerCase().includes('regulation') &&
          !/(sec|cftc|etf|regulation|policy|court|treasury|compliance|law|mica|congress)/i.test(hay)
        ) {
          return false;
        }
      } else if (category === 'Security & Hacks') {
        if (
          !item.categories.toLowerCase().includes('security & hacks') &&
          !/(hack|exploit|security|scam|rug|phish|vulnerability|drain|audit|breach)/i.test(hay)
        ) {
          return false;
        }
      } else if (category === 'Macro/Finance') {
        if (
          !item.categories.toLowerCase().includes('macro/finance') &&
          !/(bitcoin|btc|macro|fed|rate|inflation|market|institutional|treasury|etf|wall street)/i.test(
            hay
          )
        ) {
          return false;
        }
      }

      if (sentimentFilter === 'saved') {
        if (!savedIds.includes(item.url || item.id)) return false;
      } else if (sentimentFilter !== 'all') {
        const s = classifyHeadlineSentiment(item.title, item.body || '');
        if (s !== sentimentFilter) return false;
      }

      if (q && !hay.includes(q) && !item.source.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [mergedArticles, category, publisher, sentimentFilter, savedIds, searchQuery]);

  const newsAnalytics = useMemo(() => {
    let bullish = 0;
    let risk = 0;
    let neutral = 0;
    const pubCounts = new Map<string, number>();
    for (const item of mergedArticles) {
      const s = classifyHeadlineSentiment(item.title, item.body || '');
      if (s === 'bullish') bullish += 1;
      else if (s === 'risk') risk += 1;
      else neutral += 1;
      const src = item.source || 'Unknown';
      pubCounts.set(src, (pubCounts.get(src) || 0) + 1);
    }
    const total = Math.max(1, mergedArticles.length);
    const publishers = Array.from(pubCounts.entries())
      .map(([name, count]) => ({ name, count, pct: (count / total) * 100 }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    return {
      bullish,
      risk,
      neutral,
      bullPct: (bullish / total) * 100,
      riskPct: (risk / total) * 100,
      neutPct: (neutral / total) * 100,
      publishers,
      maxPub: Math.max(1, ...publishers.map((p) => p.count)),
    };
  }, [mergedArticles]);

  const pagedArticles = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredArticles.slice(start, start + PAGE_SIZE);
  }, [filteredArticles, page]);

  const nowSec = Math.floor(Date.now() / 1000);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Multi-Source Live Crypto News &amp; Intelligence Feed
            </h2>
            <DataProvenanceBadge
              provenance={getModuleProvenance(['src-cryptocompare'], 'Multi-Publisher RSS/API')}
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            {mergedArticles.length} real-time headlines sorted newest-first from Cointelegraph, CoinDesk, The Block, DL News, Blockworks, Watcher.Guru, and Decrypt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          {onAskIntelligence && mergedArticles.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const top = mergedArticles
                  .slice(0, 6)
                  .map((a) => `[${a.source}] ${a.title}`)
                  .join('; ');
                onAskIntelligence(
                  `Summarize today's top crypto news themes and market implications from these live headlines: ${top}`
                );
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors min-h-[38px] whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI News Briefing</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              downloadCsvFile(
                `qryntex-crypto-news-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Published_ISO', 'Source', 'Title', 'Categories', 'URL'],
                filteredArticles.map((a) => [
                  new Date((a.published_on || 0) * 1000).toISOString(),
                  a.source,
                  a.title,
                  a.categories,
                  a.url,
                ])
              )
            }
            disabled={filteredArticles.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[38px] whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[38px] whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Headlines</span>
          </button>
        </div>
      </div>

      {/* Live Headline Sentiment Pulse & Publisher Share */}
      {mergedArticles.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Headline Sentiment Pulse
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Automated keyword tone across {mergedArticles.length} live headlines
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'bullish', label: `Bullish (${newsAnalytics.bullish})` },
                    { id: 'neutral', label: `Neutral (${newsAnalytics.neutral})` },
                    { id: 'risk', label: `Risk (${newsAnalytics.risk})` },
                    { id: 'saved', label: `Saved (${savedIds.length})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSentimentFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                      sentimentFilter === opt.id
                        ? 'bg-[#0052FF] border-[#0052FF] text-white'
                        : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-[#070B12]">
              <div
                style={{ width: `${newsAnalytics.bullPct}%` }}
                className="h-full bg-[#10B981]"
                title={`Bullish: ${newsAnalytics.bullish}`}
              />
              <div
                style={{ width: `${newsAnalytics.neutPct}%` }}
                className="h-full bg-slate-400 dark:bg-slate-600"
                title={`Neutral: ${newsAnalytics.neutral}`}
              />
              <div
                style={{ width: `${newsAnalytics.riskPct}%` }}
                className="h-full bg-[#EF4444]"
                title={`Risk/Alert: ${newsAnalytics.risk}`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
              <span className="text-emerald-600 dark:text-[#10B981] font-semibold">
                Bullish {newsAnalytics.bullPct.toFixed(0)}%
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                Neutral {newsAnalytics.neutPct.toFixed(0)}%
              </span>
              <span className="text-rose-600 dark:text-[#EF4444] font-semibold">
                Risk / Alert {newsAnalytics.riskPct.toFixed(0)}%
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Top Publisher Share
            </h3>
            <div className="space-y-2">
              {newsAnalytics.publishers.map((pub) => (
                <div key={pub.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {pub.name}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {pub.count} ({pub.pct.toFixed(0)}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#070B12] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0052FF] dark:bg-[#38BDF8]"
                      style={{ width: `${Math.max(5, (pub.count / newsAnalytics.maxPub) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Publisher Filter Row */}
      <div className="flex flex-wrap items-center gap-1.5">
        {PUBLISHER_FILTERS.map((pub) => (
          <button
            key={pub}
            type="button"
            onClick={() => setPublisher(pub)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
              publisher === pub
                ? 'bg-[#0052FF]/15 border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
            }`}
          >
            {pub}
          </button>
        ))}
      </div>

      {/* Category Filter + Search Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {NEWS_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                category === cat
                  ? 'bg-[#0052FF] border-[#0052FF] text-white'
                  : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter headlines..."
            className="w-full pl-8 pr-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
          />
        </div>
      </div>

      {/* News Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {pagedArticles.map((article, idx) => {
          const safeArticleUrl = sanitizeExternalUrl(article.url);
          const isRecent = article.published_on && nowSec - article.published_on < 43200;
          const sentiment = classifyHeadlineSentiment(article.title, article.body || '');
          const saveKey = article.url || article.id;
          const isSaved = savedIds.includes(saveKey);
          return (
            <article
              key={`${article.id}-${idx}`}
              className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-4 shadow-sm dark:shadow-none"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                      {article.source}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        sentiment === 'bullish'
                          ? 'text-emerald-600 dark:text-[#10B981]'
                          : sentiment === 'risk'
                            ? 'text-rose-600 dark:text-[#EF4444]'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {sentiment === 'bullish' ? 'Bullish' : sentiment === 'risk' ? 'Risk Watch' : 'Neutral'}
                    </span>
                    {isRecent && (
                      <span className="text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]">
                        Latest
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono tabular-nums">
                      {formatTimeAgo(article.published_on)}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSaveHeadline(saveKey)}
                      aria-label={isSaved ? 'Remove bookmark' : 'Save headline'}
                      className={`p-1 rounded transition-colors ${
                        isSaved
                          ? 'text-[#F59E0B]'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#F59E0B]' : ''}`} />
                    </button>
                  </div>
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                  <a
                    href={safeArticleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, safeArticleUrl)}
                    className="hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                  >
                    {article.title}
                  </a>
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                  {article.body}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-3 text-xs">
                <span className="text-slate-500 truncate">
                  {article.categories.split('|').slice(0, 3).join(' · ')}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  {onAskIntelligence && (
                    <button
                      type="button"
                      onClick={() =>
                        onAskIntelligence(
                          `Explain the market impact and key takeaways of this ${article.source} headline: "${article.title}"`
                        )
                      }
                      className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-semibold"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Ask AI</span>
                    </button>
                  )}
                  <a
                    href={safeArticleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, safeArticleUrl)}
                    className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-[#0052FF] dark:hover:text-[#38BDF8] font-medium"
                  >
                    <span>Read</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </article>
          );
        })}

        {pagedArticles.length === 0 && (
          <div className="col-span-full p-10 text-center rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-500 dark:text-slate-400 space-y-3">
            <Newspaper className="w-5 h-5 text-slate-400 mx-auto" />
            <p>
              No articles matched &ldquo;{category}&rdquo; from {publisher}. Try clearing your filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('All');
                setPublisher('All Publishers');
                setSearchQuery('');
              }}
              className="px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-white text-xs font-semibold transition-colors"
            >
              Reset All Filters
            </button>
          </div>
        )}
      </div>

      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623]">
        <PaginationBar
          currentPage={page}
          totalItems={filteredArticles.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          itemLabel="articles"
        />
      </div>
    </div>
  );
};
