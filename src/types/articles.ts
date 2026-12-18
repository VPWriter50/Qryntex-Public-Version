export type ArticleSourceCategory =
  | 'Exchange'
  | 'Publication'
  | 'Research'
  | 'Qryntex Original';

export type ArticleIntelligenceCategory =
  | 'Featured'
  | 'Latest'
  | 'Trending'
  | 'Announcements'
  | 'Research'
  | 'Education';

export type ArticleSummaryStatus = 'generated' | 'excerpt-only' | 'unavailable';

export type ArticleFreshness = 'live' | 'cached' | 'stale' | 'fallback';

export type SourceOperationalStatus =
  | 'live'
  | 'cached'
  | 'stale'
  | 'unavailable'
  | 'restricted';

export interface ArticleRelatedCoverage {
  sourceId: string;
  sourceName: string;
  sourceCategory: ArticleSourceCategory;
  originalUrl: string;
  publishedAt: string;
}

export interface ArticleItem {
  id: string;
  headline: string;
  sourceId: string;
  sourceName: string;
  sourceCategory: ArticleSourceCategory;
  originalUrl: string;
  publishedAt: string;
  fetchedAt: string;
  category: ArticleIntelligenceCategory;
  nativeCategory?: string;
  tags: string[];
  excerpt: string;
  thumbnailUrl?: string;
  isExternal: boolean;
  summaryStatus: ArticleSummaryStatus;
  freshness: ArticleFreshness;
  author?: string;
  readingTimeMin?: number;
  isFeatured?: boolean;
  fullBody?: string;
  keyTakeaways?: string[];
  relatedCoverage?: ArticleRelatedCoverage[];
}

export interface ArticleSourceConfig {
  id: string;
  name: string;
  sourceCategory: ArticleSourceCategory;
  feedType: 'rss' | 'binance_cms' | 'bybit_announcements' | 'cryptocompare' | 'internal';
  feedUrl: string;
  siteUrl: string;
  enabled: boolean;
  defaultCategory: ArticleIntelligenceCategory;
  notes?: string;
}

export interface SourceFetchTelemetry {
  sourceId: string;
  sourceName: string;
  sourceCategory: ArticleSourceCategory;
  feedUrl: string;
  siteUrl: string;
  enabled: boolean;
  status: SourceOperationalStatus;
  lastSuccessfulFetch: string | null;
  latestPublishedAt: string | null;
  retrievedCount: number;
  duplicatesRemoved: number;
  errorNote?: string;
  checkedAt: string;
}

export interface DeterministicArticleBrief {
  summaryText: string;
  disclosureNote: string;
  verifiedFacts: Array<{ text: string; sourceLabel: string; sourceUrl: string }>;
  interpretation: string;
  risksAndUncertainties: string[];
  furtherResearch: Array<{ text: string; linkLabel: string; url: string }>;
  keyDevelopments: string[];
  involvedEntities: string[];
  whyItMatters: string;
  risksAndQuestions: string[];
}

export interface IntelligenceFeedSnapshot {
  items: ArticleItem[];
  telemetry: SourceFetchTelemetry[];
  fetchedAt: string;
  totalRetrieved: number;
  totalDuplicatesRemoved: number;
  usedCache: boolean;
}
