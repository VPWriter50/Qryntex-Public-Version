import React, { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, Newspaper, RefreshCw, Search } from 'lucide-react';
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
}) => {
  const [category, setCategory] = useState<NewsCategory>('All');
  const [publisher, setPublisher] = useState<PublisherFilter>('All Publishers');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [category, publisher, searchQuery]);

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

      if (q && !hay.includes(q) && !item.source.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [mergedArticles, category, publisher, searchQuery]);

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
          return (
            <article
              key={`${article.id}-${idx}`}
              className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-4 shadow-sm dark:shadow-none"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                      {article.source}
                    </span>
                    {isRecent && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold text-xs">
                        Latest
                      </span>
                    )}
                  </div>
                  <span className="font-mono tabular-nums">
                    {formatTimeAgo(article.published_on)}
                  </span>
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
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed line-clamp-3">
                  {article.body}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-3 text-xs">
                <span className="text-slate-500 truncate">
                  {article.categories.split('|').slice(0, 3).join(' · ')}
                </span>
                <a
                  href={safeArticleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, safeArticleUrl)}
                  className="inline-flex items-center gap-1.5 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium shrink-0"
                >
                  <span>Read Full Story</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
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
