import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Edit3,
  FileUp,
  GitCommitHorizontal,
  Inbox,
  Layers,
  LayoutDashboard,
  Lock,
  Newspaper,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Star,
  Trash2,
  Upload,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { ARTICLE_CATEGORIES } from '../data/articlesData';
import {
  ADMIN_OWNER_WALLET,
  CHAIN_CONFIGS,
  DEFAULT_ADMIN_WALLETS,
  HEADER_CHAIN_LIST,
  SPECIFIC_CHAIN_LIST,
} from '../data/chains';
import { DEFAULT_MASTER_CONFIG } from '../data/masterConfig';
import { getHealthLogs, pingApiEndpoint } from '../services/api';
import type {
  AirdropOpportunity,
  ArticleCategory,
  CampaignType,
  ChainKey,
  CryptoNewsItem,
  DataHealthLog,
  DataSourceAttribution,
  EvidenceStatus,
  FeaturedCatalogItem,
  IdoSaleItem,
  LaunchpadPlatformItem,
  MasterConfig,
  NewsFeedSource,
  ProjectProfile,
  ResearchArticle,
  RoadmapMilestone,
  RwaAssetItem,
  SpecificChainKey,
  SubmissionQueueItem,
  TokenUnlockEvent,
  VcInvestorProfile,
  VcRaiseItem,
  VerifiedRouterItem,
  WalletState,
  Web3EventItem,
  Web3Grant,
} from '../types';
import { shortenAddress } from '../utils/format';
import {
  loadPendingSubmissions,
  updateSubmissionStatus,
} from '../utils/storage';
import type {
  ArticleIntelligenceCategory,
  ArticleSourceCategory,
  ArticleSourceConfig,
  SourceFetchTelemetry,
} from '../types/articles';
import {
  DEFAULT_ARTICLE_SOURCE_REGISTRY,
  fetchIntelligenceFeeds,
} from '../utils/newsEngine';
import { SourceQualityDashboard } from './modules/SourceQualityDashboard';
import { normalizeEvidenceStatus } from './EvidenceBadge';
import { AdminPointsManager } from './AdminPointsManager';
import { ErrorBoundary } from './ErrorBoundary';
import {
  checkIsFirebaseAdmin,
  signInWithGoogleForPoints,
  subscribeFirebaseAuth,
} from '../services/pointsService';

export const ADMIN_WALLETS: string[] = [ADMIN_OWNER_WALLET, ...DEFAULT_ADMIN_WALLETS];

interface AdminCenterProps {
  isOpen: boolean;
  onClose: () => void;
  wallet: WalletState;
  onConnectBrowserWallet: () => Promise<boolean>;
  onSignAdminChallenge?: (message: string) => Promise<string>;
  config: MasterConfig;
  onUpdateConfig: (next: MasterConfig) => void;
  onResetConfig: () => void;
  onForceRefreshAllFeeds: () => Promise<void>;
  initialSection?: AdminSection;
}

export type AdminSection =
  | 'overview'
  | 'points'
  | 'content'
  | 'submissions'
  | 'articles'
  | 'health'
  | 'monetization'
  | 'company';

type ContentEntity =
  | 'unifiedProjects'
  | 'verifiedRouters'
  | 'rwaAssets'
  | 'airdrops'
  | 'idoSales'
  | 'launchpadPlatforms'
  | 'vcInvestors'
  | 'customRaises'
  | 'tokenUnlocks'
  | 'grants'
  | 'events'
  | 'featuredItems';

interface PingResult {
  ok: boolean;
  latencyMs: number;
  statusCode: number | null;
}

const ADMIN_NAV: Array<{
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview & Analytics', icon: LayoutDashboard },
  { id: 'points', label: 'Points & Community', icon: Award },
  { id: 'content', label: 'Content & Directories', icon: Layers },
  { id: 'submissions', label: 'Submissions Queue', icon: Inbox },
  { id: 'articles', label: 'Articles & RSS Feeds', icon: BookOpen },
  { id: 'health', label: 'API Health & Sources', icon: Activity },
  { id: 'monetization', label: 'Monetization & Pricing', icon: CreditCard },
  { id: 'company', label: 'Company, GitHub & Sync', icon: Building2 },
];

const EVIDENCE_STATUSES: EvidenceStatus[] = [
  'Verified',
  'Estimated',
  'Disputed',
  'Unavailable',
];

const INPUT_CLS =
  'px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-300 dark:border-[#1E293B] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#0052FF]';

function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export const AdminCenter: React.FC<AdminCenterProps> = ({
  isOpen,
  onClose,
  wallet,
  onConnectBrowserWallet,
  onSignAdminChallenge,
  config,
  onUpdateConfig,
  onResetConfig,
  onForceRefreshAllFeeds,
  initialSection = 'overview',
}) => {
  const [verifiedSignature, setVerifiedSignature] = useState<{
    address: string;
    sig: string;
  } | null>(null);
  const [isSigningAuth, setIsSigningAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [firebaseAdminVerified, setFirebaseAdminVerified] = useState(false);
  const [firebaseAdminEmail, setFirebaseAdminEmail] = useState<string | null>(null);
  const [isSigningGoogle, setIsSigningGoogle] = useState(false);

  useEffect(() => {
    const unsub = subscribeFirebaseAuth(async (u) => {
      if (!u) {
        setFirebaseAdminVerified(false);
        setFirebaseAdminEmail(null);
        return;
      }
      try {
        const ok = await checkIsFirebaseAdmin(u);
        setFirebaseAdminVerified(ok);
        setFirebaseAdminEmail(ok ? u.email : null);
      } catch {
        setFirebaseAdminVerified(false);
        setFirebaseAdminEmail(null);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (
      !wallet.isConnected ||
      wallet.isDemo ||
      !wallet.address ||
      wallet.address.toLowerCase() !== ADMIN_OWNER_WALLET.toLowerCase()
    ) {
      setVerifiedSignature(null);
    }
  }, [wallet.isConnected, wallet.isDemo, wallet.address]);

  const [activeSection, setActiveSection] = useState<AdminSection>(initialSection);

  useEffect(() => {
    if (isOpen && initialSection) {
      setActiveSection(initialSection);
    }
  }, [isOpen, initialSection]);
  const [contentEntity, setContentEntity] = useState<ContentEntity>('unifiedProjects');
  const [contentSearch, setContentSearch] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  // Pending submissions state
  const [submissions, setSubmissions] = useState<SubmissionQueueItem[]>(() =>
    loadPendingSubmissions()
  );

  // API Health state
  const [pingMap, setPingMap] = useState<Record<string, PingResult>>({});
  const [isPinging, setIsPinging] = useState(false);
  const [healthLogs, setHealthLogs] = useState<DataHealthLog[]>(() => getHealthLogs());

  // Source attribution form
  const [editingSourceId, setEditingSourceId] = useState<string | null>(null);
  const [srcName, setSrcName] = useState('');
  const [srcCategory, setSrcCategory] = useState('');
  const [srcDomain, setSrcDomain] = useState('');
  const [srcUrl, setSrcUrl] = useState('');
  const [srcEndpoint, setSrcEndpoint] = useState('');
  const [srcDesc, setSrcDesc] = useState('');

  // Unified Project form
  const [projName, setProjName] = useState('');
  const [projTicker, setProjTicker] = useState('');
  const [projCategory, setProjCategory] = useState('DeFi / Infrastructure');
  const [projTagline, setProjTagline] = useState('');
  const [projOverview, setProjOverview] = useState('');
  const [projWebsiteUrl, setProjWebsiteUrl] = useState('https://ethereum.org');
  const [projXUrl, setProjXUrl] = useState('https://x.com/QryntexHQ');
  const [projDocsUrl, setProjDocsUrl] = useState('');
  const [projExplorerUrl, setProjExplorerUrl] = useState('');
  const [projGithubRepo, setProjGithubRepo] = useState('');
  const [projChains, setProjChains] = useState('Ethereum, Arbitrum, Base');
  const [projFounders, setProjFounders] = useState('Core Protocol Contributors');
  const [projFunding, setProjFunding] = useState('Undisclosed');
  const [projValuation, setProjValuation] = useState('Undisclosed');
  const [projInvestors, setProjInvestors] = useState('');
  const [projCircSupply, setProjCircSupply] = useState('Undisclosed');
  const [projTotalSupply, setProjTotalSupply] = useState('Undisclosed');
  const [projFdv, setProjFdv] = useState('Undisclosed');
  const [projVesting, setProjVesting] = useState('Refer to official documentation.');
  const [projProductStatus, setProjProductStatus] =
    useState<ProjectProfile['productStatus']>('Mainnet');
  const [projAudits, setProjAudits] = useState('');
  const [projEvidence, setProjEvidence] = useState<EvidenceStatus>('Verified');
  const [projFeatured, setProjFeatured] = useState(false);

  // Verified Router form
  const [rtName, setRtName] = useState('');
  const [rtCategory, setRtCategory] =
    useState<VerifiedRouterItem['category']>('DEX Aggregator');
  const [rtChains, setRtChains] = useState('Ethereum, Arbitrum, Base, Optimism, Polygon');
  const [rtSecurityTier, setRtSecurityTier] = useState('Multi-Firm Audited');
  const [rtAdvantage, setRtAdvantage] = useState('');
  const [rtOfficialUrl, setRtOfficialUrl] = useState('');
  const [rtAuditUrl, setRtAuditUrl] = useState('');
  const [rtEvidence, setRtEvidence] = useState<EvidenceStatus>('Verified');
  const [rtFeatured, setRtFeatured] = useState(false);

  // RWA Asset form
  const [rwaName, setRwaName] = useState('');
  const [rwaIssuer, setRwaIssuer] = useState('');
  const [rwaClass, setRwaClass] = useState<RwaAssetItem['assetClass']>('US Treasuries');
  const [rwaChains, setRwaChains] = useState('Ethereum, Arbitrum, Solana');
  const [rwaTvl, setRwaTvl] = useState('25000000');
  const [rwaApy, setRwaApy] = useState('~4.8% APY');
  const [rwaTicker, setRwaTicker] = useState('');
  const [rwaEvidence, setRwaEvidence] = useState<EvidenceStatus>('Verified');
  const [rwaSourceUrl, setRwaSourceUrl] = useState('');

  // Airdrop / Campaign form
  const [airName, setAirName] = useState('');
  const [airCat, setAirCat] = useState('DeFi / L2');
  const [airCampaignType, setAirCampaignType] = useState<CampaignType>('Points Campaign');
  const [airQuestPlatform, setAirQuestPlatform] = useState('');
  const [airEco, setAirEco] = useState<SpecificChainKey>('ethereum');
  const [airCost, setAirCost] = useState('$0 Free');
  const [airReward, setAirReward] = useState('Unconfirmed / Potential');
  const [airStatus, setAirStatus] = useState<'Active' | 'Testnet' | 'Mainnet'>('Active');
  const [airSourceUrl, setAirSourceUrl] = useState('https://ethereum.org');
  const [airDesc, setAirDesc] = useState('');
  const [airTasksText, setAirTasksText] = useState(
    'Review official protocol docs\nComplete verified testnet or mainnet interaction'
  );
  const [airFeatured, setAirFeatured] = useState(false);

  // IDO form
  const [idoName, setIdoName] = useState('');
  const [idoTicker, setIdoTicker] = useState('');
  const [idoType, setIdoType] = useState<'IDO' | 'ICO' | 'IEO'>('IDO');
  const [idoLaunchpad, setIdoLaunchpad] = useState('Fjord Foundry');
  const [idoPrice, setIdoPrice] = useState('$0.08');
  const [idoGoal, setIdoGoal] = useState('$1.5M');
  const [idoChain, setIdoChain] = useState<SpecificChainKey>('ethereum');
  const [idoStatus, setIdoStatus] = useState<'Upcoming' | 'Live' | 'Ended'>('Upcoming');
  const [idoStart, setIdoStart] = useState('2027-01-10');
  const [idoEnd, setIdoEnd] = useState('2027-01-14');
  const [idoKyc, setIdoKyc] = useState<'KYC Required' | 'Whitelist Only' | 'Permissionless'>(
    'Permissionless'
  );
  const [idoUrl, setIdoUrl] = useState('https://www.fjordfoundry.com');
  const [idoSourceUrl, setIdoSourceUrl] = useState('https://www.fjordfoundry.com');
  const [idoFeatured, setIdoFeatured] = useState(false);

  // Launchpad Platform form
  const [lpName, setLpName] = useState('');
  const [lpCategory, setLpCategory] = useState<LaunchpadPlatformItem['category']>('Curated IDO');
  const [lpChains, setLpChains] = useState('Ethereum, Arbitrum, Base, Solana');
  const [lpRoiModel, setLpRoiModel] = useState('Staking Tiers · Fair Allocation');
  const [lpKyc, setLpKyc] =
    useState<LaunchpadPlatformItem['kycRequirement']>('Permissionless');
  const [lpTokenReq, setLpTokenReq] = useState('None');
  const [lpSourceUrl, setLpSourceUrl] = useState('https://www.fjordfoundry.com');
  const [lpAnalyticsUrl, setLpAnalyticsUrl] = useState('https://cryptorank.io');
  const [lpDesc, setLpDesc] = useState('');
  const [lpFeatured, setLpFeatured] = useState(false);

  // VC Investor Profile form
  const [vcName, setVcName] = useState('');
  const [vcTier, setVcTier] = useState<'Tier-1' | 'Ecosystem Fund'>('Tier-1');
  const [vcHq, setVcHq] = useState('San Francisco, USA');
  const [vcAum, setVcAum] = useState('$1.0B+ AUM · Multi-Stage Web3');
  const [vcSectors, setVcSectors] = useState('AI, DeFi, L2s, Infra');
  const [vcPortfolio, setVcPortfolio] = useState('Monad, Arbitrum, EigenLayer');
  const [vcDealCount, setVcDealCount] = useState('25');
  const [vcWebsiteUrl, setVcWebsiteUrl] = useState('https://www.paradigm.xyz');
  const [vcXUrl, setVcXUrl] = useState('https://x.com/paradigm');
  const [vcSourceUrl, setVcSourceUrl] = useState('https://www.rootdata.com');
  const [vcDesc, setVcDesc] = useState('');
  const [vcFeatured, setVcFeatured] = useState(false);

  // Unlock form
  const [unlToken, setUnlToken] = useState('');
  const [unlName, setUnlName] = useState('');
  const [unlChain, setUnlChain] = useState<SpecificChainKey>('ethereum');
  const [unlDate, setUnlDate] = useState('2027-01-25');
  const [unlDays, setUnlDays] = useState('18');
  const [unlVal, setUnlVal] = useState('15000000');
  const [unlPct, setUnlPct] = useState('2.4');
  const [unlAlloc, setUnlAlloc] = useState('Ecosystem & Builders');
  const [unlSourceUrl, setUnlSourceUrl] = useState('https://tokenomist.ai');
  const [unlFeatured, setUnlFeatured] = useState(false);

  // Raise form (amount blank/0 => null = Undisclosed)
  const [raiseName, setRaiseName] = useState('');
  const [raiseAmount, setRaiseAmount] = useState('12.5');
  const [raiseValuation, setRaiseValuation] = useState('Undisclosed');
  const [raiseRound, setRaiseRound] = useState('Series A');
  const [raiseCategory, setRaiseCategory] = useState('DeFi');
  const [raiseInvestors, setRaiseInvestors] = useState('Paradigm, Polychain');
  const [raiseChains, setRaiseChains] = useState('Ethereum, Arbitrum');
  const [raiseDataRef, setRaiseDataRef] = useState('RootData / CryptoRank');
  const [raiseSourceUrl, setRaiseSourceUrl] = useState('https://www.rootdata.com');
  const [raiseFeatured, setRaiseFeatured] = useState(false);

  // Grant form
  const [grantProgram, setGrantProgram] = useState('');
  const [grantOrg, setGrantOrg] = useState('');
  const [grantChain, setGrantChain] = useState<SpecificChainKey>('ethereum');
  const [grantPool, setGrantPool] = useState('$50K–$250K');
  const [grantDeadline, setGrantDeadline] = useState('Rolling');
  const [grantFocus, setGrantFocus] = useState('');
  const [grantUrl, setGrantUrl] = useState('https://esp.ethereum.org');
  const [grantFeatured, setGrantFeatured] = useState(false);

  // Event form
  const [evtName, setEvtName] = useState('');
  const [evtDate, setEvtDate] = useState('Mar 12 – Mar 14, 2027');
  const [evtLoc, setEvtLoc] = useState('Virtual / Global');
  const [evtType, setEvtType] = useState<'Conference' | 'Hackathon' | 'Meetup'>('Conference');
  const [evtChain, setEvtChain] = useState<ChainKey>('all');
  const [evtTicket, setEvtTicket] = useState('Free RSVP');
  const [evtDesc, setEvtDesc] = useState('');
  const [evtUrl, setEvtUrl] = useState('https://ethglobal.com');
  const [evtFeatured, setEvtFeatured] = useState(false);

  // Featured Token / Pair / Tool form
  const [featKind, setFeatKind] = useState<'token' | 'pair' | 'tool'>('token');
  const [featTitle, setFeatTitle] = useState('');
  const [featSubtitle, setFeatSubtitle] = useState('');
  const [featChain, setFeatChain] = useState<ChainKey>('all');
  const [featMetric, setFeatMetric] = useState('Featured');
  const [featUrl, setFeatUrl] = useState('https://app.uniswap.org');
  const [featFeatured, setFeatFeatured] = useState(true);

  // Articles CRUD state
  const [articleSearch, setArticleSearch] = useState('');
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [artTitle, setArtTitle] = useState('');
  const [artCategory, setArtCategory] = useState<ArticleCategory>('Beginner Guides');
  const [artAuthor, setArtAuthor] = useState('Qryntex Protocol Research');
  const [artReadMin, setArtReadMin] = useState('6');
  const [artDate, setArtDate] = useState('2026-12-11');
  const [artChainTag, setArtChainTag] = useState<ChainKey>('all');
  const [artSourceUrl, setArtSourceUrl] = useState('https://ethereum.org');
  const [artSummary, setArtSummary] = useState('');
  const [artTakeawaysText, setArtTakeawaysText] = useState('');
  const [artBody, setArtBody] = useState('');
  const [artFeatured, setArtFeatured] = useState(false);

  // News RSS Feed, Research RSS Feed & Custom Breaking News state
  const [feedName, setFeedName] = useState('');
  const [feedRssUrl, setFeedRssUrl] = useState('');
  const [feedSiteUrl, setFeedSiteUrl] = useState('');
  const [resFeedName, setResFeedName] = useState('');
  const [resFeedRssUrl, setResFeedRssUrl] = useState('');
  const [resFeedSiteUrl, setResFeedSiteUrl] = useState('');
  const [newsTitle, setNewsTitle] = useState('');
  const [newsSource, setNewsSource] = useState('Cointelegraph');
  const [newsUrl, setNewsUrl] = useState('https://cointelegraph.com');
  const [newsCat, setNewsCat] = useState('Breaking News|DeFi');
  const [newsBody, setNewsBody] = useState('');

  // Intelligence Source Registry & Session Telemetry state
  const [intelTelemetry, setIntelTelemetry] = useState<SourceFetchTelemetry[]>([]);
  const [intelLoading, setIntelLoading] = useState(false);
  const [intelSrcName, setIntelSrcName] = useState('');
  const [intelSrcCat, setIntelSrcCat] = useState<ArticleSourceCategory>('Publication');
  const [intelSrcDefaultCat, setIntelSrcDefaultCat] =
    useState<ArticleIntelligenceCategory>('Market Reports');
  const [intelSrcUrl, setIntelSrcUrl] = useState('');
  const [intelSrcSite, setIntelSrcSite] = useState('');

  // Roadmap quick-add state
  const [rmQuarter, setRmQuarter] = useState('Phase 4');
  const [rmTitle, setRmTitle] = useState('');
  const [rmStatus, setRmStatus] = useState<RoadmapMilestone['status']>('Planned');
  const [rmSummary, setRmSummary] = useState('');

  // JSON Import / Export state
  const [jsonImportText, setJsonImportText] = useState('');
  const [jsonStatus, setJsonStatus] = useState<string | null>(null);
  const [jsonCopied, setJsonCopied] = useState(false);

  // GitHub Direct-Commit Publisher state (PAT strictly kept in memory — NEVER saved to localStorage)
  const [ghOwner, setGhOwner] = useState('');
  const [ghRepo, setGhRepo] = useState('');
  const [ghBranch, setGhBranch] = useState('main');
  const [ghPath, setGhPath] = useState('src/data/masterConfig.json');
  const [ghToken, setGhToken] = useState('');
  const [ghCommitMsg, setGhCommitMsg] = useState(
    'chore(config): update Qryntex masterConfig.json via Admin Portal'
  );
  const [ghBusy, setGhBusy] = useState(false);
  const [ghStatus, setGhStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const entityRows = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    const list =
      contentEntity === 'unifiedProjects'
        ? (config.unifiedProjects || []).map((x) => ({
            id: x.id,
            title: `${x.name} (${x.ticker})`,
            meta: `${x.category} · ${x.primaryEvidenceStatus} · ${x.websiteUrl}`,
            isFeatured: Boolean(x.isFeatured),
          }))
        : contentEntity === 'verifiedRouters'
        ? (config.verifiedRouters || []).map((x) => ({
            id: x.id,
            title: x.name,
            meta: `${x.category} · ${x.securityTier} · ${x.officialUrl}`,
            isFeatured: Boolean(x.isFeatured),
          }))
        : contentEntity === 'rwaAssets'
        ? (config.rwaAssets || []).map((x) => ({
            id: x.id,
            title: `${x.name} (${x.tokenTicker})`,
            meta: `${x.issuer} · ${x.assetClass} · ${x.apyLabel}`,
            isFeatured: false,
          }))
        : contentEntity === 'airdrops'
        ? config.airdrops.map((x) => ({
            id: x.id,
            title: x.name,
            meta: `${x.ecosystemLabel} · ${x.status}${x.sourceUrl ? ` · ${x.sourceUrl}` : ''}`,
            isFeatured: Boolean(x.isFeatured),
          }))
        : contentEntity === 'idoSales'
        ? config.idoSales.map((x) => ({
            id: x.id,
            title: `${x.projectName} ($${x.ticker})`,
            meta: `${x.saleType} · ${x.launchpad} · ${x.sourceUrl || x.saleUrl}`,
            isFeatured: Boolean(x.isFeatured),
          }))
        : contentEntity === 'launchpadPlatforms'
        ? (config.launchpadPlatforms || []).map((x) => ({
            id: x.id,
            title: x.name,
            meta: `${x.category} · ${x.kycRequirement} · ${x.sourceUrl}`,
            isFeatured: Boolean(x.isFeatured),
          }))
        : contentEntity === 'vcInvestors'
        ? (config.vcInvestors || []).map((x) => ({
            id: x.id,
            title: x.name,
            meta: `${x.tier} · ${x.primarySectors.join('/')} · ${x.sourceUrl}`,
            isFeatured: Boolean(x.isFeatured),
          }))
        : contentEntity === 'tokenUnlocks'
        ? config.tokenUnlocks.map((x) => ({
            id: x.id,
            title: `${x.name} (${x.token})`,
            meta: `${x.unlockDate} · ${x.percentOfSupply}%${x.sourceUrl ? ` · ${x.sourceUrl}` : ''}`,
            isFeatured: Boolean(x.isFeatured),
          }))
        : contentEntity === 'customRaises'
        ? config.customRaises.map((x, i) => ({
            id: x.id || `${x.name}-${i}`,
            title: `${x.name} (${x.amount && x.amount > 0 ? `$${x.amount}M` : 'Undisclosed'})`,
            meta: `${x.round} · ${x.category}${x.sourceUrl || x.source ? ` · ${x.sourceUrl || x.source}` : ''}`,
            isFeatured: Boolean(x.isFeatured),
          }))
        : contentEntity === 'grants'
        ? config.grants.map((x) => ({
            id: x.id,
            title: x.program,
            meta: `${x.organization} · ${x.poolSize} · ${x.applyUrl}`,
            isFeatured: Boolean(x.isFeatured),
          }))
        : contentEntity === 'events'
        ? config.events.map((x) => ({
            id: x.id,
            title: x.name,
            meta: `${x.eventType} · ${x.dateRange} · ${x.url}`,
            isFeatured: Boolean(x.isFeatured),
          }))
        : (config.featuredItems || []).map((x) => ({
            id: x.id,
            title: `${x.title} (${x.kind.toUpperCase()})`,
            meta: `${x.subtitle} · ${x.metricLabel} · ${x.sourceUrl}`,
            isFeatured: Boolean(x.isFeatured),
          }));

    if (!q) return list;
    return list.filter(
      (r) => r.title.toLowerCase().includes(q) || r.meta.toLowerCase().includes(q)
    );
  }, [config, contentEntity, contentSearch]);

  const filteredArticlesList = useMemo(() => {
    const q = articleSearch.trim().toLowerCase();
    const list = config.articles || [];
    if (!q) return list;
    return list.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.author.toLowerCase().includes(q)
    );
  }, [config.articles, articleSearch]);

  if (!isOpen) return null;

  const isOwnerWalletConnected =
    wallet.isConnected &&
    !wallet.isDemo &&
    Boolean(wallet.address) &&
    wallet.address!.toLowerCase() === ADMIN_OWNER_WALLET.toLowerCase();

  const isSignatureVerified =
    isOwnerWalletConnected &&
    Boolean(
      verifiedSignature &&
        verifiedSignature.address.toLowerCase() === wallet.address!.toLowerCase() &&
        verifiedSignature.sig.startsWith('0x')
    );

  const isAuthorized = isSignatureVerified || firebaseAdminVerified;
  const pendingCount = submissions.filter((s) => s.status === 'pending').length;

  const handleVerifyGoogleAdmin = async () => {
    setAuthError(null);
    setIsSigningGoogle(true);
    try {
      const u = await signInWithGoogleForPoints();
      const ok = await checkIsFirebaseAdmin(u);
      if (!ok) {
        setAuthError(
          `Signed-in account (${u.email}) is not authorized in Firebase Admin ACL.`
        );
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google admin sign-in cancelled or failed.'
      );
    } finally {
      setIsSigningGoogle(false);
    }
  };

  const handleVerifyConnectedWallet = async () => {
    setAuthError(null);
    if (!wallet.isConnected || wallet.isDemo) {
      const ok = await onConnectBrowserWallet();
      if (!ok) {
        setAuthError('Browser wallet connection is required (Demo wallets cannot unlock Admin).');
      }
      return;
    }
    if (!wallet.address || wallet.address.toLowerCase() !== ADMIN_OWNER_WALLET.toLowerCase()) {
      setAuthError(
        `Unauthorized wallet ${shortenAddress(wallet.address || '')}. Only owner wallet ${shortenAddress(ADMIN_OWNER_WALLET)} can sign in.`
      );
      return;
    }
    if (!onSignAdminChallenge) {
      setAuthError('Wallet challenge signing callback is unavailable.');
      return;
    }
    setIsSigningAuth(true);
    try {
      const challenge = [
        'Qryntex Admin Session Verification',
        `Owner Wallet: ${wallet.address}`,
        `Issued At: ${new Date().toISOString()}`,
        'Zero-cost client session challenge (no gas spent)',
      ].join('\n');
      const sig = await onSignAdminChallenge(challenge);
      setVerifiedSignature({ address: wallet.address, sig });
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Signature rejected or unavailable. Approve the personal_sign challenge in your wallet.'
      );
    } finally {
      setIsSigningAuth(false);
    }
  };

  const handlePingAll = async () => {
    setIsPinging(true);
    const entries = await Promise.all(
      config.sources.map(async (s) => [s.id, await pingApiEndpoint(s.endpointUrl)] as const)
    );
    setPingMap(Object.fromEntries(entries));
    await onForceRefreshAllFeeds();
    setHealthLogs(getHealthLogs());
    setIsPinging(false);
  };

  const handleSaveSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcName.trim() || !srcEndpoint.trim()) return;
    const item: DataSourceAttribution = {
      id: editingSourceId || `src-${Date.now()}`,
      name: srcName.trim(),
      category: srcCategory.trim() || 'API Feed',
      domain: srcDomain.trim() || 'api.org',
      url: srcUrl.trim() || 'https://qryntex.app',
      endpointUrl: srcEndpoint.trim(),
      description: srcDesc.trim() || 'Custom public data feed.',
    };
    const nextSources = editingSourceId
      ? config.sources.map((s) => (s.id === editingSourceId ? item : s))
      : [item, ...config.sources];
    onUpdateConfig({ ...config, sources: nextSources });
    setEditingSourceId(null);
    setSrcName('');
    setSrcCategory('');
    setSrcDomain('');
    setSrcUrl('');
    setSrcEndpoint('');
    setSrcDesc('');
  };

  const toggleFeatured = (entity: ContentEntity, id: string) => {
    if (entity === 'unifiedProjects') {
      onUpdateConfig({
        ...config,
        unifiedProjects: (config.unifiedProjects || []).map((x) =>
          x.id === id ? { ...x, isFeatured: !x.isFeatured } : x
        ),
      });
    } else if (entity === 'verifiedRouters') {
      onUpdateConfig({
        ...config,
        verifiedRouters: (config.verifiedRouters || []).map((x) =>
          x.id === id ? { ...x, isFeatured: !x.isFeatured } : x
        ),
      });
    } else if (entity === 'airdrops') {
      onUpdateConfig({
        ...config,
        airdrops: config.airdrops.map((x) =>
          x.id === id ? { ...x, isFeatured: !x.isFeatured } : x
        ),
      });
    } else if (entity === 'idoSales') {
      onUpdateConfig({
        ...config,
        idoSales: config.idoSales.map((x) =>
          x.id === id ? { ...x, isFeatured: !x.isFeatured } : x
        ),
      });
    } else if (entity === 'launchpadPlatforms') {
      onUpdateConfig({
        ...config,
        launchpadPlatforms: (config.launchpadPlatforms || []).map((x) =>
          x.id === id ? { ...x, isFeatured: !x.isFeatured } : x
        ),
      });
    } else if (entity === 'vcInvestors') {
      onUpdateConfig({
        ...config,
        vcInvestors: (config.vcInvestors || []).map((x) =>
          x.id === id ? { ...x, isFeatured: !x.isFeatured } : x
        ),
      });
    } else if (entity === 'tokenUnlocks') {
      onUpdateConfig({
        ...config,
        tokenUnlocks: config.tokenUnlocks.map((x) =>
          x.id === id ? { ...x, isFeatured: !x.isFeatured } : x
        ),
      });
    } else if (entity === 'customRaises') {
      onUpdateConfig({
        ...config,
        customRaises: config.customRaises.map((x) =>
          x.id === id ? { ...x, isFeatured: !x.isFeatured } : x
        ),
      });
    } else if (entity === 'grants') {
      onUpdateConfig({
        ...config,
        grants: config.grants.map((x) =>
          x.id === id ? { ...x, isFeatured: !x.isFeatured } : x
        ),
      });
    } else if (entity === 'events') {
      onUpdateConfig({
        ...config,
        events: config.events.map((x) =>
          x.id === id ? { ...x, isFeatured: !x.isFeatured } : x
        ),
      });
    } else if (entity === 'featuredItems') {
      onUpdateConfig({
        ...config,
        featuredItems: (config.featuredItems || []).map((x) =>
          x.id === id ? { ...x, isFeatured: !x.isFeatured } : x
        ),
      });
    }
  };

  const deleteEntityItem = (entity: ContentEntity, id: string) => {
    if (entity === 'unifiedProjects') {
      onUpdateConfig({
        ...config,
        unifiedProjects: (config.unifiedProjects || []).filter((x) => x.id !== id),
      });
    } else if (entity === 'verifiedRouters') {
      onUpdateConfig({
        ...config,
        verifiedRouters: (config.verifiedRouters || []).filter((x) => x.id !== id),
      });
    } else if (entity === 'rwaAssets') {
      onUpdateConfig({
        ...config,
        rwaAssets: (config.rwaAssets || []).filter((x) => x.id !== id),
      });
    } else if (entity === 'airdrops') {
      onUpdateConfig({ ...config, airdrops: config.airdrops.filter((x) => x.id !== id) });
    } else if (entity === 'idoSales') {
      onUpdateConfig({ ...config, idoSales: config.idoSales.filter((x) => x.id !== id) });
    } else if (entity === 'launchpadPlatforms') {
      onUpdateConfig({
        ...config,
        launchpadPlatforms: (config.launchpadPlatforms || []).filter((x) => x.id !== id),
      });
    } else if (entity === 'vcInvestors') {
      onUpdateConfig({
        ...config,
        vcInvestors: (config.vcInvestors || []).filter((x) => x.id !== id),
      });
    } else if (entity === 'tokenUnlocks') {
      onUpdateConfig({
        ...config,
        tokenUnlocks: config.tokenUnlocks.filter((x) => x.id !== id),
      });
    } else if (entity === 'customRaises') {
      onUpdateConfig({
        ...config,
        customRaises: config.customRaises.filter((x, i) => (x.id || `${x.name}-${i}`) !== id),
      });
    } else if (entity === 'grants') {
      onUpdateConfig({ ...config, grants: config.grants.filter((x) => x.id !== id) });
    } else if (entity === 'events') {
      onUpdateConfig({ ...config, events: config.events.filter((x) => x.id !== id) });
    } else if (entity === 'featuredItems') {
      onUpdateConfig({
        ...config,
        featuredItems: (config.featuredItems || []).filter((x) => x.id !== id),
      });
    }
  };

  const startEditEntity = (entity: ContentEntity, id: string) => {
    setEditingItemId(id);
    if (entity === 'unifiedProjects') {
      const item = (config.unifiedProjects || []).find((x) => x.id === id);
      if (!item) return;
      setProjName(item.name);
      setProjTicker(item.ticker);
      setProjCategory(item.category);
      setProjTagline(item.tagline);
      setProjOverview(item.overview);
      setProjWebsiteUrl(item.websiteUrl);
      setProjXUrl(item.xUrl);
      setProjDocsUrl(item.docsUrl);
      setProjExplorerUrl(item.explorerUrl);
      setProjGithubRepo(item.githubRepo || '');
      setProjChains(item.chains.join(', '));
      setProjFounders(item.foundersOrTeam.join(', '));
      setProjFunding(item.fundingTotalLabel);
      setProjValuation(item.valuationLabel);
      setProjInvestors(item.leadInvestors.join(', '));
      setProjCircSupply(item.tokenomics.circulatingSupply);
      setProjTotalSupply(item.tokenomics.totalSupply);
      setProjFdv(item.tokenomics.fdvLabel);
      setProjVesting(item.tokenomics.vestingSummary);
      setProjProductStatus(item.productStatus);
      setProjAudits(item.securityAudits.join(', '));
      setProjEvidence(normalizeEvidenceStatus(item.primaryEvidenceStatus));
      setProjFeatured(Boolean(item.isFeatured));
    } else if (entity === 'verifiedRouters') {
      const item = (config.verifiedRouters || []).find((x) => x.id === id);
      if (!item) return;
      setRtName(item.name);
      setRtCategory(item.category);
      setRtChains(item.supportedChains.join(', '));
      setRtSecurityTier(item.securityTier);
      setRtAdvantage(item.keyAdvantage);
      setRtOfficialUrl(item.officialUrl);
      setRtAuditUrl(item.auditSourceUrl || '');
      setRtEvidence(normalizeEvidenceStatus(item.evidenceStatus));
      setRtFeatured(Boolean(item.isFeatured));
    } else if (entity === 'rwaAssets') {
      const item = (config.rwaAssets || []).find((x) => x.id === id);
      if (!item) return;
      setRwaName(item.name);
      setRwaIssuer(item.issuer);
      setRwaClass(item.assetClass);
      setRwaChains(item.chains.join(', '));
      setRwaTvl(String(item.tvlUsd));
      setRwaApy(item.apyLabel);
      setRwaTicker(item.tokenTicker);
      setRwaEvidence(normalizeEvidenceStatus(item.evidenceStatus));
      setRwaSourceUrl(item.sourceUrl);
    } else if (entity === 'airdrops') {
      const item = config.airdrops.find((x) => x.id === id);
      if (!item) return;
      setAirName(item.name);
      setAirCat(item.category);
      setAirCampaignType(item.campaignType || 'Retroactive Airdrop');
      setAirQuestPlatform(item.questPlatform || '');
      setAirEco(item.ecosystem);
      setAirCost(item.estimatedCost);
      setAirReward(item.rewardPotential);
      setAirStatus(item.status);
      setAirSourceUrl(item.sourceUrl || item.tasks[0]?.actionUrl || '');
      setAirDesc(item.description);
      setAirTasksText(item.tasks.map((t) => t.label).join('\n'));
      setAirFeatured(Boolean(item.isFeatured));
    } else if (entity === 'idoSales') {
      const item = config.idoSales.find((x) => x.id === id);
      if (!item) return;
      setIdoName(item.projectName);
      setIdoTicker(item.ticker);
      setIdoType(item.saleType);
      setIdoLaunchpad(item.launchpad);
      setIdoPrice(item.tokenPrice);
      setIdoGoal(item.fundraisingGoal);
      setIdoChain(item.chain);
      setIdoStatus(item.status);
      setIdoStart(item.startDate);
      setIdoEnd(item.endDate);
      setIdoKyc(item.kycStatus);
      setIdoUrl(item.saleUrl);
      setIdoSourceUrl(item.sourceUrl || item.saleUrl);
      setIdoFeatured(Boolean(item.isFeatured));
    } else if (entity === 'launchpadPlatforms') {
      const item = (config.launchpadPlatforms || []).find((x) => x.id === id);
      if (!item) return;
      setLpName(item.name);
      setLpCategory(item.category);
      setLpChains(item.supportedChains.join(', '));
      setLpRoiModel(item.avgRoiOrTierModel);
      setLpKyc(item.kycRequirement);
      setLpTokenReq(item.tokenRequirement);
      setLpSourceUrl(item.sourceUrl);
      setLpAnalyticsUrl(item.analyticsUrl || '');
      setLpDesc(item.description || '');
      setLpFeatured(Boolean(item.isFeatured));
    } else if (entity === 'vcInvestors') {
      const item = (config.vcInvestors || []).find((x) => x.id === id);
      if (!item) return;
      setVcName(item.name);
      setVcTier(item.tier);
      setVcHq(item.hqRegion);
      setVcAum(item.aumOrFocus);
      setVcSectors(item.primarySectors.join(', '));
      setVcPortfolio(item.notablePortfolio.join(', '));
      setVcDealCount(String(item.recentInvestmentCount));
      setVcWebsiteUrl(item.websiteUrl);
      setVcXUrl(item.xUrl);
      setVcSourceUrl(item.sourceUrl);
      setVcDesc(item.description || '');
      setVcFeatured(Boolean(item.isFeatured));
    } else if (entity === 'tokenUnlocks') {
      const item = config.tokenUnlocks.find((x) => x.id === id);
      if (!item) return;
      setUnlToken(item.token);
      setUnlName(item.name);
      setUnlChain(item.chain);
      setUnlDate(item.unlockDate);
      setUnlDays(String(item.daysUntil));
      setUnlVal(String(item.unlockValueUsd));
      setUnlPct(String(item.percentOfSupply));
      setUnlAlloc(item.allocationType);
      setUnlSourceUrl(item.sourceUrl || '');
      setUnlFeatured(Boolean(item.isFeatured));
    } else if (entity === 'customRaises') {
      const item = config.customRaises.find((x, i) => (x.id || `${x.name}-${i}`) === id);
      if (!item) return;
      setRaiseName(item.name);
      setRaiseAmount(item.amount && item.amount > 0 ? String(item.amount) : '');
      setRaiseValuation(item.valuation || '');
      setRaiseRound(item.round);
      setRaiseCategory(item.category);
      setRaiseInvestors(item.leadInvestors.join(', '));
      setRaiseChains(item.chains.join(', '));
      setRaiseDataRef(item.dataReference || 'RootData / CryptoRank');
      setRaiseSourceUrl(item.sourceUrl || item.source || '');
      setRaiseFeatured(Boolean(item.isFeatured));
    } else if (entity === 'grants') {
      const item = config.grants.find((x) => x.id === id);
      if (!item) return;
      setGrantProgram(item.program);
      setGrantOrg(item.organization);
      setGrantChain(item.chain);
      setGrantPool(item.poolSize);
      setGrantDeadline(item.deadline);
      setGrantFocus(item.focus);
      setGrantUrl(item.applyUrl);
      setGrantFeatured(Boolean(item.isFeatured));
    } else if (entity === 'events') {
      const item = config.events.find((x) => x.id === id);
      if (!item) return;
      setEvtName(item.name);
      setEvtDate(item.dateRange);
      setEvtLoc(item.location);
      setEvtType(item.eventType);
      setEvtChain(item.chain);
      setEvtTicket(item.prizeOrTicket);
      setEvtDesc(item.description);
      setEvtUrl(item.url);
      setEvtFeatured(Boolean(item.isFeatured));
    } else if (entity === 'featuredItems') {
      const item = (config.featuredItems || []).find((x) => x.id === id);
      if (!item) return;
      setFeatKind(item.kind);
      setFeatTitle(item.title);
      setFeatSubtitle(item.subtitle);
      setFeatChain(item.chain);
      setFeatMetric(item.metricLabel);
      setFeatUrl(item.sourceUrl);
      setFeatFeatured(Boolean(item.isFeatured));
    }
  };

  const handleSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;
    const slug = projName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const today = new Date().toISOString().slice(0, 10);
    const existing = editingItemId
      ? (config.unifiedProjects || []).find((p) => p.id === editingItemId)
      : undefined;
    const item: ProjectProfile = {
      id: editingItemId || `proj-${Date.now()}`,
      slug: existing?.slug || slug || `proj-${Date.now()}`,
      name: projName.trim(),
      ticker: projTicker.trim().toUpperCase() || 'TKN',
      category: projCategory.trim() || 'DeFi',
      tagline: projTagline.trim() || `${projName.trim()} multi-chain protocol intelligence.`,
      overview:
        projOverview.trim() ||
        `${projName.trim()} is indexed inside the Qryntex Project Intelligence Directory.`,
      websiteUrl: projWebsiteUrl.trim() || 'https://ethereum.org',
      xUrl: projXUrl.trim() || 'https://x.com/QryntexHQ',
      docsUrl: projDocsUrl.trim() || projWebsiteUrl.trim() || 'https://ethereum.org',
      explorerUrl: projExplorerUrl.trim() || 'https://etherscan.io',
      githubRepo: projGithubRepo.trim() || undefined,
      chains: projChains
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      foundersOrTeam: projFounders
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      fundingTotalLabel: projFunding.trim() || 'Undisclosed',
      valuationLabel: projValuation.trim() || 'Undisclosed',
      leadInvestors: projInvestors
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      tokenomics: {
        circulatingSupply: projCircSupply.trim() || 'Undisclosed',
        totalSupply: projTotalSupply.trim() || 'Undisclosed',
        fdvLabel: projFdv.trim() || 'Undisclosed',
        vestingSummary: projVesting.trim() || 'Refer to official tokenomics documentation.',
      },
      productStatus: projProductStatus,
      activeCampaignsOrGrants: existing?.activeCampaignsOrGrants || [],
      securityAudits: projAudits
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      governanceUrl: existing?.governanceUrl || projDocsUrl.trim() || projWebsiteUrl.trim(),
      evidenceSources: existing?.evidenceSources || [
        {
          label: 'Official Protocol Documentation',
          url: projWebsiteUrl.trim() || 'https://ethereum.org',
          status: projEvidence,
          lastChecked: today,
        },
      ],
      primaryEvidenceStatus: projEvidence,
      lastChecked: today,
      isFeatured: projFeatured,
    };
    const current = config.unifiedProjects || [];
    const next = editingItemId
      ? current.map((p) => (p.id === editingItemId ? item : p))
      : [item, ...current];
    onUpdateConfig({ ...config, unifiedProjects: next });
    setEditingItemId(null);
    setProjName('');
    setProjTicker('');
    setProjTagline('');
    setProjOverview('');
  };

  const handleSaveRouter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rtName.trim() || !rtOfficialUrl.trim()) return;
    const item: VerifiedRouterItem = {
      id: editingItemId || `rt-${Date.now()}`,
      name: rtName.trim(),
      category: rtCategory,
      supportedChains: rtChains
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      securityTier: rtSecurityTier.trim() || 'Audited',
      keyAdvantage: rtAdvantage.trim() || 'Verified multi-chain liquidity routing.',
      officialUrl: rtOfficialUrl.trim(),
      auditSourceUrl: rtAuditUrl.trim() || undefined,
      evidenceStatus: rtEvidence,
      isFeatured: rtFeatured,
    };
    const current = config.verifiedRouters || [];
    const next = editingItemId
      ? current.map((r) => (r.id === editingItemId ? item : r))
      : [item, ...current];
    onUpdateConfig({ ...config, verifiedRouters: next });
    setEditingItemId(null);
    setRtName('');
    setRtAdvantage('');
    setRtOfficialUrl('');
  };

  const handleSaveRwa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rwaName.trim() || !rwaIssuer.trim()) return;
    const item: RwaAssetItem = {
      id: editingItemId || `rwa-${Date.now()}`,
      name: rwaName.trim(),
      issuer: rwaIssuer.trim(),
      assetClass: rwaClass,
      chains: rwaChains
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      tvlUsd: Number(rwaTvl) || 0,
      apyLabel: rwaApy.trim() || 'Variable',
      tokenTicker: rwaTicker.trim().toUpperCase() || 'RWA',
      evidenceStatus: rwaEvidence,
      sourceUrl: rwaSourceUrl.trim() || 'https://rwa.xyz',
      lastChecked: new Date().toISOString().slice(0, 10),
    };
    const current = config.rwaAssets || [];
    const next = editingItemId
      ? current.map((r) => (r.id === editingItemId ? item : r))
      : [item, ...current];
    onUpdateConfig({ ...config, rwaAssets: next });
    setEditingItemId(null);
    setRwaName('');
    setRwaIssuer('');
    setRwaTicker('');
  };

  const handleSaveAirdrop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!airName.trim()) return;
    const cleanSource = airSourceUrl.trim() || undefined;
    const tasks = airTasksText
      .split('\n')
      .map((l, idx) => ({
        id: `t-${Date.now()}-${idx}`,
        label: l.trim(),
        actionUrl: idx === 0 ? cleanSource : undefined,
      }))
      .filter((t) => t.label);
    const item: AirdropOpportunity = {
      id: editingItemId || `air-${Date.now()}`,
      name: airName.trim(),
      category: airCat.trim(),
      campaignType: airCampaignType,
      questPlatform: airQuestPlatform.trim() || undefined,
      ecosystem: airEco,
      ecosystemLabel: CHAIN_CONFIGS[airEco]?.shortName || airEco.toUpperCase(),
      estimatedCost: airCost.trim(),
      rewardPotential: airReward.trim(),
      status: airStatus,
      sourceUrl: cleanSource,
      description: airDesc.trim() || 'Curated multi-chain campaign.',
      tasks:
        tasks.length > 0
          ? tasks
          : [{ id: `t-${Date.now()}`, label: 'Complete verification', actionUrl: cleanSource }],
      isFeatured: airFeatured,
    };
    const next = editingItemId
      ? config.airdrops.map((a) => (a.id === editingItemId ? item : a))
      : [item, ...config.airdrops];
    onUpdateConfig({ ...config, airdrops: next });
    setEditingItemId(null);
    setAirName('');
    setAirDesc('');
  };

  const handleSaveIdo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!idoName.trim()) return;
    const finalSource = idoSourceUrl.trim() || idoUrl.trim();
    const item: IdoSaleItem = {
      id: editingItemId || `ido-${Date.now()}`,
      projectName: idoName.trim(),
      ticker: idoTicker.trim().toUpperCase() || 'TKN',
      saleType: idoType,
      launchpad: idoLaunchpad.trim(),
      tokenPrice: idoPrice.trim(),
      fundraisingGoal: idoGoal.trim(),
      chain: idoChain,
      status: idoStatus,
      startDate: idoStart,
      endDate: idoEnd,
      kycStatus: idoKyc,
      saleUrl: idoUrl.trim() || finalSource,
      sourceUrl: finalSource || undefined,
      isFeatured: idoFeatured,
    };
    const next = editingItemId
      ? config.idoSales.map((s) => (s.id === editingItemId ? item : s))
      : [item, ...config.idoSales];
    onUpdateConfig({ ...config, idoSales: next });
    setEditingItemId(null);
    setIdoName('');
    setIdoTicker('');
  };

  const handleSaveLaunchpadPlatform = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lpName.trim() || !lpSourceUrl.trim()) return;
    const item: LaunchpadPlatformItem = {
      id: editingItemId || `lp-${Date.now()}`,
      name: lpName.trim(),
      category: lpCategory,
      supportedChains: lpChains
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      avgRoiOrTierModel: lpRoiModel.trim() || 'Tiered Allocation',
      kycRequirement: lpKyc,
      tokenRequirement: lpTokenReq.trim() || 'None',
      sourceUrl: lpSourceUrl.trim(),
      analyticsUrl: lpAnalyticsUrl.trim() || lpSourceUrl.trim(),
      description: lpDesc.trim() || undefined,
      isFeatured: lpFeatured,
    };
    const current = config.launchpadPlatforms || [];
    const next = editingItemId
      ? current.map((p) => (p.id === editingItemId ? item : p))
      : [item, ...current];
    onUpdateConfig({ ...config, launchpadPlatforms: next });
    setEditingItemId(null);
    setLpName('');
    setLpDesc('');
  };

  const handleSaveVcInvestor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vcName.trim()) return;
    const item: VcInvestorProfile = {
      id: editingItemId || `vc-${Date.now()}`,
      name: vcName.trim(),
      tier: vcTier,
      hqRegion: vcHq.trim() || 'Global',
      aumOrFocus: vcAum.trim() || 'Multi-Stage Crypto Venture',
      primarySectors: vcSectors
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      notablePortfolio: vcPortfolio
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      recentInvestmentCount: Number(vcDealCount) || 10,
      websiteUrl: vcWebsiteUrl.trim() || 'https://www.rootdata.com',
      xUrl: vcXUrl.trim() || 'https://x.com',
      sourceUrl: vcSourceUrl.trim() || 'https://www.rootdata.com',
      description: vcDesc.trim() || undefined,
      isFeatured: vcFeatured,
    };
    const current = config.vcInvestors || [];
    const next = editingItemId
      ? current.map((v) => (v.id === editingItemId ? item : v))
      : [item, ...current];
    onUpdateConfig({ ...config, vcInvestors: next });
    setEditingItemId(null);
    setVcName('');
    setVcDesc('');
  };

  const handleSaveUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlToken.trim() || !unlName.trim()) return;
    const item: TokenUnlockEvent = {
      id: editingItemId || `unl-${Date.now()}`,
      token: unlToken.trim().toUpperCase(),
      name: unlName.trim(),
      chain: unlChain,
      unlockDate: unlDate.trim(),
      daysUntil: Number(unlDays) || 14,
      unlockValueUsd: Number(unlVal) || 1000000,
      percentOfSupply: Number(unlPct) || 1.5,
      allocationType: unlAlloc.trim(),
      sourceUrl: unlSourceUrl.trim() || undefined,
      isFeatured: unlFeatured,
    };
    const next = editingItemId
      ? config.tokenUnlocks.map((u) => (u.id === editingItemId ? item : u))
      : [item, ...config.tokenUnlocks];
    onUpdateConfig({ ...config, tokenUnlocks: next });
    setEditingItemId(null);
    setUnlToken('');
    setUnlName('');
  };

  const handleSaveRaise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!raiseName.trim()) return;
    const urlClean = raiseSourceUrl.trim() || undefined;
    const parsedAmt = Number(raiseAmount);
    const amount = raiseAmount.trim() && parsedAmt > 0 ? parsedAmt : null;
    const item: VcRaiseItem = {
      id: editingItemId || `raise-${Date.now()}`,
      name: raiseName.trim(),
      date: Math.floor(Date.now() / 1000),
      amount,
      valuation: raiseValuation.trim() || 'Undisclosed',
      round: raiseRound.trim(),
      category: raiseCategory.trim(),
      leadInvestors: raiseInvestors
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      chains: raiseChains
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      dataReference: raiseDataRef.trim() || 'RootData / CryptoRank',
      sourceUrl: urlClean,
      source: urlClean,
      evidenceStatus: 'Verified',
      lastChecked: new Date().toISOString().slice(0, 10),
      isFeatured: raiseFeatured,
    };
    const next = editingItemId
      ? config.customRaises.map((r, i) => ((r.id || `${r.name}-${i}`) === editingItemId ? item : r))
      : [item, ...config.customRaises];
    onUpdateConfig({ ...config, customRaises: next });
    setEditingItemId(null);
    setRaiseName('');
  };

  const handleSaveGrant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantProgram.trim()) return;
    const item: Web3Grant = {
      id: editingItemId || `grant-${Date.now()}`,
      program: grantProgram.trim(),
      organization: grantOrg.trim() || 'Ecosystem Foundation',
      chain: grantChain,
      poolSize: grantPool.trim(),
      equityFree: true,
      deadline: grantDeadline.trim(),
      focus: grantFocus.trim() || 'Open-source protocol tooling and DeFi infrastructure.',
      applyUrl: grantUrl.trim(),
      isFeatured: grantFeatured,
    };
    const next = editingItemId
      ? config.grants.map((g) => (g.id === editingItemId ? item : g))
      : [item, ...config.grants];
    onUpdateConfig({ ...config, grants: next });
    setEditingItemId(null);
    setGrantProgram('');
    setGrantFocus('');
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evtName.trim()) return;
    const item: Web3EventItem = {
      id: editingItemId || `evt-${Date.now()}`,
      name: evtName.trim(),
      dateRange: evtDate.trim(),
      location: evtLoc.trim(),
      eventType: evtType,
      chain: evtChain,
      prizeOrTicket: evtTicket.trim(),
      description: evtDesc.trim() || 'Global Web3 community & engineering event.',
      url: evtUrl.trim(),
      isFeatured: evtFeatured,
    };
    const next = editingItemId
      ? config.events.map((ev) => (ev.id === editingItemId ? item : ev))
      : [item, ...config.events];
    onUpdateConfig({ ...config, events: next });
    setEditingItemId(null);
    setEvtName('');
    setEvtDesc('');
  };

  const handleSaveFeaturedItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!featTitle.trim() || !featUrl.trim()) return;
    const item: FeaturedCatalogItem = {
      id: editingItemId || `feat-${Date.now()}`,
      kind: featKind,
      title: featTitle.trim(),
      subtitle: featSubtitle.trim() || 'Ecosystem Partner',
      chain: featChain,
      metricLabel: featMetric.trim() || 'Verified',
      sourceUrl: featUrl.trim(),
      isFeatured: featFeatured,
    };
    const current = config.featuredItems || [];
    const next = editingItemId
      ? current.map((f) => (f.id === editingItemId ? item : f))
      : [item, ...current];
    onUpdateConfig({ ...config, featuredItems: next });
    setEditingItemId(null);
    setFeatTitle('');
    setFeatSubtitle('');
  };

  const handleSaveArticle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!artTitle.trim() || !artBody.trim()) return;
    const takeaways = artTakeawaysText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const article: ResearchArticle = {
      id: editingArticleId || `art-${Date.now()}`,
      title: artTitle.trim(),
      category: artCategory,
      summary: artSummary.trim() || `${artTitle.trim()} — institutional Qryntex research brief.`,
      body: artBody.trim(),
      keyTakeaways:
        takeaways.length > 0
          ? takeaways
          : ['Verify smart contracts and liquidity depth before deploying on-chain capital.'],
      author: artAuthor.trim() || 'Qryntex Protocol Research',
      readingTimeMin: Math.max(1, Number(artReadMin) || 5),
      publishedAt: artDate.trim() || new Date().toISOString().slice(0, 10),
      chainTag: artChainTag,
      sourceUrl: artSourceUrl.trim() || undefined,
      isFeatured: artFeatured,
    };
    const current = config.articles || [];
    const next = editingArticleId
      ? current.map((a) => (a.id === editingArticleId ? article : a))
      : [article, ...current];
    onUpdateConfig({ ...config, articles: next });
    setEditingArticleId(null);
    setArtTitle('');
    setArtSummary('');
    setArtTakeawaysText('');
    setArtBody('');
  };

  const handleStartEditArticle = (art: ResearchArticle) => {
    setEditingArticleId(art.id);
    setArtTitle(art.title);
    setArtCategory(art.category);
    setArtAuthor(art.author);
    setArtReadMin(String(art.readingTimeMin));
    setArtDate(art.publishedAt);
    setArtChainTag(art.chainTag || 'all');
    setArtSourceUrl(art.sourceUrl || '');
    setArtSummary(art.summary);
    setArtTakeawaysText((art.keyTakeaways || []).join('\n'));
    setArtBody(art.body);
    setArtFeatured(Boolean(art.isFeatured));
  };

  const handleAddNewsFeed = (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedName.trim() || !feedRssUrl.trim()) return;
    const item: NewsFeedSource = {
      id: `feed-${Date.now()}`,
      name: feedName.trim(),
      rssUrl: feedRssUrl.trim(),
      siteUrl: feedSiteUrl.trim() || 'https://cointelegraph.com',
      enabled: true,
    };
    onUpdateConfig({ ...config, newsFeeds: [...(config.newsFeeds || []), item] });
    setFeedName('');
    setFeedRssUrl('');
    setFeedSiteUrl('');
  };

  const handleAddResearchFeed = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resFeedName.trim() || !resFeedRssUrl.trim()) return;
    const item: NewsFeedSource = {
      id: `resfeed-${Date.now()}`,
      name: resFeedName.trim(),
      rssUrl: resFeedRssUrl.trim(),
      siteUrl: resFeedSiteUrl.trim() || 'https://blog.ethereum.org',
      enabled: true,
    };
    onUpdateConfig({ ...config, researchFeeds: [...(config.researchFeeds || []), item] });
    setResFeedName('');
    setResFeedRssUrl('');
    setResFeedSiteUrl('');
  };

  const handleAddCustomNews = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsTitle.trim() || !newsUrl.trim()) return;
    const item: CryptoNewsItem = {
      id: `custom-news-${Date.now()}`,
      title: newsTitle.trim(),
      source: newsSource.trim() || 'Qryntex Desk',
      url: newsUrl.trim(),
      categories: newsCat.trim() || 'Breaking News',
      body: newsBody.trim() || newsTitle.trim(),
      published_on: Math.floor(Date.now() / 1000),
    };
    onUpdateConfig({ ...config, customNews: [item, ...(config.customNews || [])] });
    setNewsTitle('');
    setNewsBody('');
  };

  const effectiveArticleSources: ArticleSourceConfig[] =
    Array.isArray(config.articleSources) && config.articleSources.length > 0
      ? config.articleSources
      : DEFAULT_ARTICLE_SOURCE_REGISTRY;

  const handleRunIntelSourceCheck = async () => {
    setIntelLoading(true);
    try {
      const snap = await fetchIntelligenceFeeds(
        effectiveArticleSources,
        config.articles || [],
        { forceRefresh: true }
      );
      setIntelTelemetry(snap.telemetry);
    } finally {
      setIntelLoading(false);
    }
  };

  const handleAddIntelSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!intelSrcName.trim() || !intelSrcUrl.trim()) return;
    const entry: ArticleSourceConfig = {
      id: `src-custom-${Date.now()}`,
      name: intelSrcName.trim(),
      sourceCategory: intelSrcCat,
      feedType: 'rss',
      feedUrl: intelSrcUrl.trim(),
      siteUrl: intelSrcSite.trim() || intelSrcUrl.trim(),
      enabled: true,
      defaultCategory: intelSrcDefaultCat,
      notes: 'Added via Admin Source Registry',
    };
    onUpdateConfig({
      ...config,
      articleSources: [...effectiveArticleSources, entry],
    });
    setIntelSrcName('');
    setIntelSrcUrl('');
    setIntelSrcSite('');
  };

  const handleUpdateSubmission = (id: string, status: SubmissionQueueItem['status']) => {
    const next = updateSubmissionStatus(id, status);
    setSubmissions(next);
  };

  const handlePromoteSubmissionToProject = (sub: SubmissionQueueItem) => {
    const today = new Date().toISOString().slice(0, 10);
    const slug = sub.projectName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const newProj: ProjectProfile = {
      id: `proj-sub-${Date.now()}`,
      slug: slug || `proj-${Date.now()}`,
      name: sub.projectName.trim(),
      ticker: 'TBD',
      category: 'Community Verified',
      tagline: `${sub.projectName.trim()} — community submitted & admin verified.`,
      overview: sub.details.trim(),
      websiteUrl: sub.sourceUrl.trim(),
      xUrl: config.socialLinks.xUrl,
      docsUrl: sub.sourceUrl.trim(),
      explorerUrl: 'https://etherscan.io',
      chains: ['Multi-Chain'],
      foundersOrTeam: ['Refer to Official Documentation'],
      fundingTotalLabel: 'Undisclosed',
      valuationLabel: 'Undisclosed',
      leadInvestors: [],
      tokenomics: {
        circulatingSupply: 'Undisclosed',
        totalSupply: 'Undisclosed',
        fdvLabel: 'Undisclosed',
        vestingSummary: 'Pending formal tokenomics disclosure.',
      },
      productStatus: 'Mainnet',
      activeCampaignsOrGrants: [],
      securityAudits: [],
      governanceUrl: sub.sourceUrl.trim(),
      evidenceSources: [
        {
          label: 'Submitted Primary Source',
          url: sub.sourceUrl.trim(),
          status: 'Verified',
          lastChecked: today,
        },
      ],
      primaryEvidenceStatus: 'Verified',
      lastChecked: today,
    };
    onUpdateConfig({
      ...config,
      unifiedProjects: [newProj, ...(config.unifiedProjects || [])],
    });
    handleUpdateSubmission(sub.id, 'approved');
  };

  const masterJsonString = JSON.stringify(config, null, 2);

  const handleCopyMasterJson = () => {
    navigator.clipboard.writeText(masterJsonString);
    setJsonCopied(true);
    window.setTimeout(() => setJsonCopied(false), 1800);
  };

  const handleDownloadMasterJson = () => {
    const blob = new Blob([masterJsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'masterConfig.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleApplyImportJson = () => {
    try {
      const parsed = JSON.parse(jsonImportText) as Partial<MasterConfig>;
      if (!parsed || typeof parsed !== 'object' || !parsed.banner || !parsed.monetization) {
        throw new Error('Missing banner or monetization schema keys');
      }
      onUpdateConfig({
        ...DEFAULT_MASTER_CONFIG,
        ...parsed,
        banner: { ...DEFAULT_MASTER_CONFIG.banner, ...parsed.banner },
        monetization: { ...DEFAULT_MASTER_CONFIG.monetization, ...parsed.monetization },
        socialLinks: { ...DEFAULT_MASTER_CONFIG.socialLinks, ...(parsed.socialLinks || {}) },
        companyProfile: { ...DEFAULT_MASTER_CONFIG.companyProfile, ...parsed.companyProfile },
      });
      setJsonStatus('Master configuration imported and applied globally.');
      setJsonImportText('');
    } catch (err) {
      setJsonStatus(err instanceof Error ? `Import error: ${err.message}` : 'Invalid JSON');
    }
  };

  const handleGithubDirectCommit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ghOwner.trim() || !ghRepo.trim() || !ghToken.trim() || !ghPath.trim()) {
      setGhStatus({ ok: false, msg: 'Owner, repo, path, and GitHub PAT are required.' });
      return;
    }
    setGhBusy(true);
    setGhStatus(null);
    const apiBase = `https://api.github.com/repos/${encodeURIComponent(
      ghOwner.trim()
    )}/${encodeURIComponent(ghRepo.trim())}/contents/${ghPath.trim().replace(/^\/+/, '')}`;

    try {
      const headers = {
        Authorization: `Bearer ${ghToken.trim()}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      };
      let currentSha: string | undefined;
      const getRes = await fetch(`${apiBase}?ref=${encodeURIComponent(ghBranch.trim() || 'main')}`, {
        headers,
      });
      if (getRes.ok) {
        const meta = (await getRes.json()) as { sha?: string };
        currentSha = meta.sha;
      } else if (getRes.status !== 404) {
        throw new Error(`GitHub lookup failed (HTTP ${getRes.status})`);
      }

      const putRes = await fetch(apiBase, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          message: ghCommitMsg.trim() || 'chore: update masterConfig.json',
          content: encodeBase64Utf8(masterJsonString),
          branch: ghBranch.trim() || 'main',
          ...(currentSha ? { sha: currentSha } : {}),
        }),
      });
      if (!putRes.ok) {
        const errBody = await putRes.text();
        throw new Error(`Commit failed (HTTP ${putRes.status}): ${errBody.slice(0, 140)}`);
      }
      const result = (await putRes.json()) as { commit?: { sha?: string; html_url?: string } };
      setGhStatus({
        ok: true,
        msg: `Committed to ${ghOwner}/${ghRepo}@${ghBranch} (${result.commit?.sha?.slice(0, 7) || 'ok'}). Cloudflare Pages build triggered if linked.`,
      });
    } catch (err) {
      setGhStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'GitHub commit error',
      });
    } finally {
      setGhBusy(false);
    }
  };

  const activeNavTitle =
    ADMIN_NAV.find((n) => n.id === activeSection)?.label || 'Admin Portal';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-2 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-center-title"
    >
      <div className="w-full max-w-7xl h-[92vh] rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Admin Bar */}
        <header className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-3 bg-white dark:bg-[#0F1623] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Lock className="w-4 h-4 text-[#F59E0B] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="admin-center-title"
                  className="text-sm md:text-base font-semibold text-slate-900 dark:text-white truncate"
                >
                  Qryntex Institutional Admin Portal
                </h2>
                {isAuthorized && wallet.address && (
                  <span className="hidden sm:inline text-[11px] font-mono text-[#10B981]">
                    · Verified {shortenAddress(wallet.address)}
                  </span>
                )}
              </div>
              {isAuthorized && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Section: <span className="text-[#0052FF] dark:text-[#38BDF8] font-medium">{activeNavTitle}</span> · Local-First Zero-Backend Storage
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isAuthorized && (
              <button
                type="button"
                onClick={handlePingAll}
                disabled={isPinging}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isPinging ? 'animate-spin' : ''}`} />
                <span>{isPinging ? 'Syncing...' : 'Sync All Feeds'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Admin Center"
              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E293B]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Security Gate OR SaaS Admin Shell */}
        {!isAuthorized ? (
          <div className="p-6 md:p-10 max-w-lg mx-auto w-full space-y-5 my-auto">
            <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <ShieldAlert className="w-4 h-4 text-[#F59E0B]" />
                <span>Owner Wallet Cryptographic Admin Gate</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Connecting the owner wallet ({shortenAddress(ADMIN_OWNER_WALLET)}) and signing a gasless <code className="text-slate-900 dark:text-slate-200">personal_sign</code> challenge unlocks <strong>local browser config editing only</strong> (no server/Firestore privileges without cryptographic server verification). Authoritative Points &amp; backend moderation require the Google Firebase Admin ACL below.
              </p>

              {authError && (
                <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/40 text-xs font-semibold text-red-600 dark:text-red-300">
                  {authError}
                </div>
              )}

              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-400">Connected Browser Wallet</span>
                  <span className="font-mono text-slate-900 dark:text-slate-200">
                    {wallet.isConnected && wallet.address
                      ? `${shortenAddress(wallet.address)}${wallet.isDemo ? ' (Demo - Not Eligible)' : ''}`
                      : 'Not Connected'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleVerifyConnectedWallet}
                  disabled={isSigningAuth}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 disabled:opacity-60 text-xs font-semibold text-white"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>
                    {isSigningAuth
                      ? 'Waiting for Wallet Signature...'
                      : isOwnerWalletConnected
                      ? 'Sign Session Challenge (personal_sign)'
                      : 'Connect Owner Browser Wallet'}
                  </span>
                </button>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5">
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Or verify directly via Authorized Firebase Admin Google Account (for Points &amp; Community moderation):
                </div>
                <button
                  type="button"
                  onClick={handleVerifyGoogleAdmin}
                  disabled={isSigningGoogle}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-xs font-semibold text-white"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>
                    {isSigningGoogle
                      ? 'Verifying Google Admin...'
                      : firebaseAdminEmail
                      ? `Verified (${firebaseAdminEmail})`
                      : 'Sign In as Google Admin'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col md:flex-row min-h-0">
            {/* Left Admin Sidebar */}
            <aside className="md:w-64 shrink-0 bg-white dark:bg-[#0F1623] border-b md:border-b-0 md:border-r border-slate-200 dark:border-[#1E293B] p-3 flex md:flex-col gap-1.5 overflow-x-auto md:overflow-y-auto">
              {ADMIN_NAV.map((nav) => {
                const Icon = nav.icon;
                const active = activeSection === nav.id;
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => setActiveSection(nav.id)}
                    className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 text-left ${
                      active
                        ? 'bg-[#0052FF] text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#070B12]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{nav.label}</span>
                    </span>
                    {nav.id === 'submissions' && pendingCount > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          active ? 'bg-white/20 text-white' : 'bg-[#F59E0B]/20 text-amber-700 dark:text-[#F59E0B]'
                        }`}
                      >
                        {pendingCount}
                      </span>
                    )}
                  </button>
                );
              })}

              <div className="hidden md:block mt-auto pt-3 border-t border-slate-200 dark:border-[#1E293B] space-y-2 text-[11px] text-slate-500 dark:text-slate-400 px-2">
                <div className="font-mono text-[#0052FF] dark:text-[#38BDF8] truncate">
                  Treasury: {shortenAddress(config.monetization.feeRecipientWallet)}
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  Pilot Mode · Billing Disabled
                </div>
              </div>
            </aside>

            {/* Main Admin Content Viewport */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* SECTION 1: OVERVIEW */}
              {activeSection === 'overview' && (
                <div className="space-y-6 text-xs">
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-[#F59E0B]/10 border border-amber-200 dark:border-[#F59E0B]/30 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                    <strong>Browser-Local Persistence Notice:</strong> Admin edits save immediately to{' '}
                    <code>localStorage</code> on this browser only. To publish updates across all users and devices at $0/month, export the JSON or commit directly to GitHub <code>src/data/masterConfig.json</code> under <strong>Company, GitHub &amp; Sync</strong>.
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                      <div className="text-slate-500 dark:text-slate-400">Unified Projects · Routers · RWA</div>
                      <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {(config.unifiedProjects || []).length} · {(config.verifiedRouters || []).length} · {(config.rwaAssets || []).length}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setContentEntity('unifiedProjects');
                          setActiveSection('content');
                        }}
                        className="mt-2 text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                      >
                        Manage Directories →
                      </button>
                    </div>
                    <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                      <div className="text-slate-500 dark:text-slate-400">Research Articles &amp; Feeds</div>
                      <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {(config.articles || []).length} · {(config.researchFeeds || []).length}
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSection('articles')}
                        className="mt-2 text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                      >
                        Manage Academy →
                      </button>
                    </div>
                    <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                      <div className="text-slate-500 dark:text-slate-400">Campaigns · VCs · Launchpads</div>
                      <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {config.airdrops.length} · {(config.vcInvestors || []).length} · {(config.launchpadPlatforms || []).length}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setContentEntity('vcInvestors');
                          setActiveSection('content');
                        }}
                        className="mt-2 text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                      >
                        Manage Alpha &amp; VCs →
                      </button>
                    </div>
                    <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                      <div className="text-slate-500 dark:text-slate-400">Public Submissions Queue</div>
                      <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {pendingCount} Pending ({submissions.length} total)
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSection('submissions')}
                        className="mt-2 text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                      >
                        Review Queue →
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Settlement &amp; Commercial Routing
                      </h3>
                      <div className="space-y-2 text-slate-700 dark:text-slate-300">
                        <div className="flex justify-between gap-2 py-1.5 border-b border-slate-200 dark:border-[#1E293B]">
                          <span className="text-slate-500 dark:text-slate-400">Owner / Treasury Wallet</span>
                          <span className="font-mono text-[#0052FF] dark:text-[#38BDF8] break-all">
                            {config.monetization.feeRecipientWallet}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2 py-1.5 border-b border-slate-200 dark:border-[#1E293B]">
                          <span className="text-slate-500 dark:text-slate-400">Official Partner Email</span>
                          <span className="font-mono text-slate-900 dark:text-white">
                            {config.companyProfile.contactEmail}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2 py-1.5 border-b border-slate-200 dark:border-[#1E293B]">
                          <span className="text-slate-500 dark:text-slate-400">Pro Monthly / Annual Display</span>
                          <span className="text-slate-900 dark:text-white">
                            {config.monetization.proPriceLabel || 'Dynamic'} · {config.monetization.proAnnualPriceLabel || 'Dynamic'}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2 py-1.5">
                          <span className="text-slate-500 dark:text-slate-400">Top Banner Notice</span>
                          <span className={config.banner.enabled ? 'text-[#10B981] font-semibold' : 'text-slate-500'}>
                            {config.banner.enabled ? 'Active' : 'Paused'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Quick Actions &amp; Governance Controls
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={handlePingAll}
                          disabled={isPinging}
                          className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-left transition-colors"
                        >
                          <div className="font-semibold text-slate-900 dark:text-white">Ping &amp; Refresh APIs</div>
                          <div className="text-slate-500 dark:text-slate-400 mt-0.5">Verify {config.sources.length} endpoints</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveSection('submissions')}
                          className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#38BDF8] text-left transition-colors"
                        >
                          <div className="font-semibold text-slate-900 dark:text-white">Review Corrections Queue</div>
                          <div className="text-slate-500 dark:text-slate-400 mt-0.5">{pendingCount} awaiting verification</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveSection('monetization')}
                          className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#F59E0B] text-left transition-colors"
                        >
                          <div className="font-semibold text-slate-900 dark:text-white">Edit Pro / Sponsor Pricing</div>
                          <div className="text-slate-500 dark:text-slate-400 mt-0.5">Zero hardcoded public rates</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveSection('company')}
                          className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#10B981] text-left transition-colors"
                        >
                          <div className="font-semibold text-slate-900 dark:text-white">Publish via GitHub / JSON</div>
                          <div className="text-slate-500 dark:text-slate-400 mt-0.5">Commit masterConfig.json</div>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 1B: POINTS & COMMUNITY VERIFICATION */}
              {activeSection === 'points' && (
                <ErrorBoundary fallbackTitle="Points Admin Console Unavailable">
                  <AdminPointsManager />
                </ErrorBoundary>
              )}

              {/* SECTION 2: CONTENT & DIRECTORIES MANAGER */}
              {activeSection === 'content' && (
                <div className="space-y-5 text-xs">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          {
                            id: 'unifiedProjects',
                            label: `Projects (${(config.unifiedProjects || []).length})`,
                          },
                          {
                            id: 'verifiedRouters',
                            label: `Verified Routers (${(config.verifiedRouters || []).length})`,
                          },
                          {
                            id: 'rwaAssets',
                            label: `RWA Assets (${(config.rwaAssets || []).length})`,
                          },
                          { id: 'airdrops', label: `Campaigns (${config.airdrops.length})` },
                          {
                            id: 'launchpadPlatforms',
                            label: `Launchpads (${(config.launchpadPlatforms || []).length})`,
                          },
                          { id: 'idoSales', label: `Token Sales (${config.idoSales.length})` },
                          {
                            id: 'vcInvestors',
                            label: `VC Profiles (${(config.vcInvestors || []).length})`,
                          },
                          { id: 'customRaises', label: `VC Rounds (${config.customRaises.length})` },
                          { id: 'tokenUnlocks', label: `Unlocks (${config.tokenUnlocks.length})` },
                          { id: 'grants', label: `Grants (${config.grants.length})` },
                          { id: 'events', label: `Events (${config.events.length})` },
                          {
                            id: 'featuredItems',
                            label: `Featured (${(config.featuredItems || []).length})`,
                          },
                        ] as const
                      ).map((ent) => (
                        <button
                          key={ent.id}
                          type="button"
                          onClick={() => {
                            setContentEntity(ent.id);
                            setEditingItemId(null);
                          }}
                          className={`px-3 py-1.5 rounded-lg border font-medium transition-colors whitespace-nowrap ${
                            contentEntity === ent.id
                              ? 'bg-[#0052FF] border-[#0052FF] text-white'
                              : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-slate-400'
                          }`}
                        >
                          {ent.label}
                        </button>
                      ))}
                    </div>

                    <div className="relative w-full lg:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={contentSearch}
                        onChange={(e) => setContentSearch(e.target.value)}
                        placeholder="Search items or URL..."
                        className={`w-full pl-8 pr-3 ${INPUT_CLS}`}
                      />
                    </div>
                  </div>

                  {/* UNIFIED PROJECTS CRUD */}
                  {contentEntity === 'unifiedProjects' && (
                    <form
                      onSubmit={handleSaveProject}
                      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editingItemId ? 'Edit Unified Project Profile' : 'Add Unified Project Profile'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input
                          required
                          value={projName}
                          onChange={(e) => setProjName(e.target.value)}
                          placeholder="Project Name"
                          className={INPUT_CLS}
                        />
                        <input
                          value={projTicker}
                          onChange={(e) => setProjTicker(e.target.value)}
                          placeholder="Ticker (e.g. AAVE)"
                          className={INPUT_CLS}
                        />
                        <input
                          value={projCategory}
                          onChange={(e) => setProjCategory(e.target.value)}
                          placeholder="Category (DeFi / L2 / AI)"
                          className={INPUT_CLS}
                        />
                        <select
                          value={projEvidence}
                          onChange={(e) => setProjEvidence(e.target.value as EvidenceStatus)}
                          className={INPUT_CLS}
                        >
                          {EVIDENCE_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <input
                          value={projChains}
                          onChange={(e) => setProjChains(e.target.value)}
                          placeholder="Chains (comma-sep)"
                          className={INPUT_CLS}
                        />
                        <input
                          value={projFunding}
                          onChange={(e) => setProjFunding(e.target.value)}
                          placeholder="Total Funding (or Undisclosed)"
                          className={INPUT_CLS}
                        />
                        <input
                          value={projValuation}
                          onChange={(e) => setProjValuation(e.target.value)}
                          placeholder="Valuation (or Undisclosed)"
                          className={INPUT_CLS}
                        />
                        <select
                          value={projProductStatus}
                          onChange={(e) =>
                            setProjProductStatus(e.target.value as ProjectProfile['productStatus'])
                          }
                          className={INPUT_CLS}
                        >
                          <option value="Mainnet">Mainnet</option>
                          <option value="Testnet">Testnet</option>
                          <option value="Beta">Beta</option>
                          <option value="Research">Research</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="url"
                          value={projWebsiteUrl}
                          onChange={(e) => setProjWebsiteUrl(e.target.value)}
                          placeholder="Official Website URL"
                          className={INPUT_CLS}
                        />
                        <input
                          type="url"
                          value={projDocsUrl}
                          onChange={(e) => setProjDocsUrl(e.target.value)}
                          placeholder="Docs URL"
                          className={INPUT_CLS}
                        />
                        <input
                          value={projGithubRepo}
                          onChange={(e) => setProjGithubRepo(e.target.value)}
                          placeholder="GitHub Repo (e.g. aave/aave-v3-core)"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          value={projFounders}
                          onChange={(e) => setProjFounders(e.target.value)}
                          placeholder="Founders / Team (comma-sep)"
                          className={INPUT_CLS}
                        />
                        <input
                          value={projInvestors}
                          onChange={(e) => setProjInvestors(e.target.value)}
                          placeholder="Lead Investors (comma-sep)"
                          className={INPUT_CLS}
                        />
                        <input
                          value={projAudits}
                          onChange={(e) => setProjAudits(e.target.value)}
                          placeholder="Security Audits (comma-sep)"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          value={projCircSupply}
                          onChange={(e) => setProjCircSupply(e.target.value)}
                          placeholder="Circulating Supply"
                          className={INPUT_CLS}
                        />
                        <input
                          value={projTotalSupply}
                          onChange={(e) => setProjTotalSupply(e.target.value)}
                          placeholder="Total Supply"
                          className={INPUT_CLS}
                        />
                        <input
                          value={projFdv}
                          onChange={(e) => setProjFdv(e.target.value)}
                          placeholder="FDV Label"
                          className={INPUT_CLS}
                        />
                      </div>
                      <input
                        value={projTagline}
                        onChange={(e) => setProjTagline(e.target.value)}
                        placeholder="Short executive tagline..."
                        className={`w-full ${INPUT_CLS}`}
                      />
                      <textarea
                        rows={2}
                        value={projOverview}
                        onChange={(e) => setProjOverview(e.target.value)}
                        placeholder="Protocol overview..."
                        className={`w-full ${INPUT_CLS}`}
                      />
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={projFeatured}
                            onChange={(e) => setProjFeatured(e.target.checked)}
                          />
                          <span className="text-amber-600 dark:text-[#F59E0B] font-medium">Featured Project</span>
                        </label>
                        <div className="flex gap-2">
                          {editingItemId && (
                            <button
                              type="button"
                              onClick={() => setEditingItemId(null)}
                              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1E293B] text-slate-600 dark:text-slate-300"
                            >
                              Cancel
                            </button>
                          )}
                          <button
                            type="submit"
                            className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white"
                          >
                            {editingItemId ? 'Save Project' : 'Add Project'}
                          </button>
                        </div>
                      </div>
                    </form>
                  )}

                  {/* VERIFIED ROUTERS CRUD */}
                  {contentEntity === 'verifiedRouters' && (
                    <form
                      onSubmit={handleSaveRouter}
                      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editingItemId ? 'Edit Verified Router / Bridge' : 'Add Verified Swap or Bridge Router'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          required
                          value={rtName}
                          onChange={(e) => setRtName(e.target.value)}
                          placeholder="Router Name (e.g. 1inch)"
                          className={INPUT_CLS}
                        />
                        <select
                          value={rtCategory}
                          onChange={(e) =>
                            setRtCategory(e.target.value as VerifiedRouterItem['category'])
                          }
                          className={INPUT_CLS}
                        >
                          <option value="DEX Aggregator">DEX Aggregator</option>
                          <option value="Native DEX">Native DEX</option>
                          <option value="Cross-Chain Bridge">Cross-Chain Bridge</option>
                        </select>
                        <select
                          value={rtEvidence}
                          onChange={(e) => setRtEvidence(e.target.value as EvidenceStatus)}
                          className={INPUT_CLS}
                        >
                          {EVIDENCE_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <input
                          value={rtChains}
                          onChange={(e) => setRtChains(e.target.value)}
                          placeholder="Supported Chains (comma-sep)"
                          className={INPUT_CLS}
                        />
                        <input
                          value={rtSecurityTier}
                          onChange={(e) => setRtSecurityTier(e.target.value)}
                          placeholder="Security / Audit Tier"
                          className={INPUT_CLS}
                        />
                        <input
                          type="url"
                          required
                          value={rtOfficialUrl}
                          onChange={(e) => setRtOfficialUrl(e.target.value)}
                          placeholder="Official Router URL"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          value={rtAdvantage}
                          onChange={(e) => setRtAdvantage(e.target.value)}
                          placeholder="Key routing or security advantage..."
                          className={INPUT_CLS}
                        />
                        <input
                          type="url"
                          value={rtAuditUrl}
                          onChange={(e) => setRtAuditUrl(e.target.value)}
                          placeholder="Audit / Docs URL (optional)"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rtFeatured}
                            onChange={(e) => setRtFeatured(e.target.checked)}
                          />
                          <span className="text-amber-600 dark:text-[#F59E0B] font-medium">Featured Router</span>
                        </label>
                        <button type="submit" className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white">
                          {editingItemId ? 'Save Router' : 'Add Router'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* RWA ASSETS CRUD */}
                  {contentEntity === 'rwaAssets' && (
                    <form
                      onSubmit={handleSaveRwa}
                      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editingItemId ? 'Edit RWA Asset' : 'Add Real-World Asset (RWA) Entry'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input
                          required
                          value={rwaName}
                          onChange={(e) => setRwaName(e.target.value)}
                          placeholder="Asset Name (e.g. Ondo USDY)"
                          className={INPUT_CLS}
                        />
                        <input
                          required
                          value={rwaIssuer}
                          onChange={(e) => setRwaIssuer(e.target.value)}
                          placeholder="Issuer (e.g. Ondo Finance)"
                          className={INPUT_CLS}
                        />
                        <select
                          value={rwaClass}
                          onChange={(e) =>
                            setRwaClass(e.target.value as RwaAssetItem['assetClass'])
                          }
                          className={INPUT_CLS}
                        >
                          <option value="US Treasuries">US Treasuries</option>
                          <option value="Private Credit">Private Credit</option>
                          <option value="Real Estate">Real Estate</option>
                          <option value="Commodities">Commodities</option>
                          <option value="Equities">Equities</option>
                        </select>
                        <input
                          value={rwaTicker}
                          onChange={(e) => setRwaTicker(e.target.value)}
                          placeholder="Ticker (e.g. USDY)"
                          className={INPUT_CLS}
                        />
                        <input
                          value={rwaChains}
                          onChange={(e) => setRwaChains(e.target.value)}
                          placeholder="Chains (comma-sep)"
                          className={INPUT_CLS}
                        />
                        <input
                          type="number"
                          value={rwaTvl}
                          onChange={(e) => setRwaTvl(e.target.value)}
                          placeholder="TVL (USD)"
                          className={INPUT_CLS}
                        />
                        <input
                          value={rwaApy}
                          onChange={(e) => setRwaApy(e.target.value)}
                          placeholder="APY Label (~4.8% APY)"
                          className={INPUT_CLS}
                        />
                        <select
                          value={rwaEvidence}
                          onChange={(e) => setRwaEvidence(e.target.value as EvidenceStatus)}
                          className={INPUT_CLS}
                        >
                          {EVIDENCE_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex gap-3">
                        <input
                          type="url"
                          value={rwaSourceUrl}
                          onChange={(e) => setRwaSourceUrl(e.target.value)}
                          placeholder="Official Attestation / RWA Source URL"
                          className={`flex-1 ${INPUT_CLS}`}
                        />
                        <button type="submit" className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white shrink-0">
                          {editingItemId ? 'Save RWA Asset' : 'Add RWA Asset'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* AIRDROPS */}
                  {contentEntity === 'airdrops' && (
                    <form
                      onSubmit={handleSaveAirdrop}
                      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editingItemId ? 'Edit Ecosystem Campaign' : 'Create Ecosystem Campaign'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input required value={airName} onChange={(e) => setAirName(e.target.value)} placeholder="Campaign Name" className={INPUT_CLS} />
                        <select value={airCampaignType} onChange={(e) => setAirCampaignType(e.target.value as CampaignType)} className={INPUT_CLS}>
                          <option value="Testnet">Testnet</option>
                          <option value="Points Campaign">Points Campaign</option>
                          <option value="Social Quest">Social Quest</option>
                          <option value="Mainnet Activity">Mainnet Activity</option>
                          <option value="Retroactive Airdrop">Retroactive Airdrop</option>
                        </select>
                        <input value={airQuestPlatform} onChange={(e) => setAirQuestPlatform(e.target.value)} placeholder="Quest Platform (Galxe, Layer3...)" className={INPUT_CLS} />
                        <input value={airCat} onChange={(e) => setAirCat(e.target.value)} placeholder="Category" className={INPUT_CLS} />
                        <select value={airEco} onChange={(e) => setAirEco(e.target.value as SpecificChainKey)} className={INPUT_CLS}>
                          {SPECIFIC_CHAIN_LIST.map((chainKey) => (
                            <option key={chainKey} value={chainKey}>
                              {CHAIN_CONFIGS[chainKey].shortName}
                            </option>
                          ))}
                        </select>
                        <input value={airCost} onChange={(e) => setAirCost(e.target.value)} placeholder="Cost ($0 Free or Gas Only)" className={INPUT_CLS} />
                        <input value={airReward} onChange={(e) => setAirReward(e.target.value)} placeholder="Reward Signal (Unconfirmed)" className={INPUT_CLS} />
                        <select value={airStatus} onChange={(e) => setAirStatus(e.target.value as 'Active' | 'Testnet' | 'Mainnet')} className={INPUT_CLS}>
                          <option value="Active">Active</option>
                          <option value="Testnet">Testnet</option>
                          <option value="Mainnet">Mainnet</option>
                        </select>
                      </div>
                      <input type="url" value={airSourceUrl} onChange={(e) => setAirSourceUrl(e.target.value)} placeholder="Official Source / Campaign URL" className={`w-full font-mono ${INPUT_CLS}`} />
                      <textarea rows={2} value={airDesc} onChange={(e) => setAirDesc(e.target.value)} placeholder="Campaign overview..." className={`w-full ${INPUT_CLS}`} />
                      <textarea rows={2} value={airTasksText} onChange={(e) => setAirTasksText(e.target.value)} placeholder="Tasks (one per line)..." className={`w-full font-mono ${INPUT_CLS}`} />
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input type="checkbox" checked={airFeatured} onChange={(e) => setAirFeatured(e.target.checked)} />
                          <span className="text-amber-600 dark:text-[#F59E0B] font-medium">Featured / Pinned</span>
                        </label>
                        <button type="submit" className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white">
                          {editingItemId ? 'Save Changes' : 'Add Campaign'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* IDO / ICO / IEO */}
                  {contentEntity === 'idoSales' && (
                    <form
                      onSubmit={handleSaveIdo}
                      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editingItemId ? 'Edit Token Sale' : 'Create IDO / ICO / IEO Sale'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input required value={idoName} onChange={(e) => setIdoName(e.target.value)} placeholder="Project Name" className={INPUT_CLS} />
                        <input value={idoTicker} onChange={(e) => setIdoTicker(e.target.value)} placeholder="Ticker" className={INPUT_CLS} />
                        <select value={idoType} onChange={(e) => setIdoType(e.target.value as 'IDO' | 'ICO' | 'IEO')} className={INPUT_CLS}>
                          <option value="IDO">IDO</option>
                          <option value="ICO">ICO</option>
                          <option value="IEO">IEO</option>
                        </select>
                        <input value={idoLaunchpad} onChange={(e) => setIdoLaunchpad(e.target.value)} placeholder="Launchpad" className={INPUT_CLS} />
                        <input value={idoPrice} onChange={(e) => setIdoPrice(e.target.value)} placeholder="Token Price" className={INPUT_CLS} />
                        <input value={idoGoal} onChange={(e) => setIdoGoal(e.target.value)} placeholder="Goal ($1.5M)" className={INPUT_CLS} />
                        <select value={idoChain} onChange={(e) => setIdoChain(e.target.value as SpecificChainKey)} className={INPUT_CLS}>
                          {SPECIFIC_CHAIN_LIST.map((chainKey) => (
                            <option key={chainKey} value={chainKey}>
                              {CHAIN_CONFIGS[chainKey].shortName}
                            </option>
                          ))}
                        </select>
                        <select value={idoStatus} onChange={(e) => setIdoStatus(e.target.value as 'Upcoming' | 'Live' | 'Ended')} className={INPUT_CLS}>
                          <option value="Upcoming">Upcoming</option>
                          <option value="Live">Live</option>
                          <option value="Ended">Ended</option>
                        </select>
                        <input value={idoStart} onChange={(e) => setIdoStart(e.target.value)} placeholder="Start YYYY-MM-DD" className={INPUT_CLS} />
                        <input value={idoEnd} onChange={(e) => setIdoEnd(e.target.value)} placeholder="End YYYY-MM-DD" className={INPUT_CLS} />
                        <select value={idoKyc} onChange={(e) => setIdoKyc(e.target.value as 'KYC Required' | 'Whitelist Only' | 'Permissionless')} className={INPUT_CLS}>
                          <option value="Permissionless">Permissionless</option>
                          <option value="Whitelist Only">Whitelist Only</option>
                          <option value="KYC Required">KYC Required</option>
                        </select>
                        <input type="url" value={idoUrl} onChange={(e) => setIdoUrl(e.target.value)} placeholder="Launchpad Sale URL" className={INPUT_CLS} />
                      </div>
                      <input type="url" value={idoSourceUrl} onChange={(e) => setIdoSourceUrl(e.target.value)} placeholder="Official Project / Announcement URL" className={`w-full font-mono ${INPUT_CLS}`} />
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input type="checkbox" checked={idoFeatured} onChange={(e) => setIdoFeatured(e.target.checked)} />
                          <span className="text-amber-600 dark:text-[#F59E0B] font-medium">Featured / Pinned</span>
                        </label>
                        <button type="submit" className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white">
                          {editingItemId ? 'Save Sale' : 'Add IDO / ICO'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* LAUNCHPAD PLATFORMS */}
                  {contentEntity === 'launchpadPlatforms' && (
                    <form
                      onSubmit={handleSaveLaunchpadPlatform}
                      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editingItemId ? 'Edit Launchpad Platform' : 'Add Launchpad Platform'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input required value={lpName} onChange={(e) => setLpName(e.target.value)} placeholder="Platform Name" className={INPUT_CLS} />
                        <select value={lpCategory} onChange={(e) => setLpCategory(e.target.value as LaunchpadPlatformItem['category'])} className={INPUT_CLS}>
                          <option value="Curated IDO">Curated IDO</option>
                          <option value="CEX Launchpad">CEX Launchpad</option>
                          <option value="LBP / Permissionless">LBP / Permissionless</option>
                          <option value="Compliance / ICO">Compliance / ICO</option>
                        </select>
                        <select value={lpKyc} onChange={(e) => setLpKyc(e.target.value as LaunchpadPlatformItem['kycRequirement'])} className={INPUT_CLS}>
                          <option value="Permissionless">Permissionless</option>
                          <option value="KYC Required">KYC Required</option>
                          <option value="Exchange KYC">Exchange KYC</option>
                        </select>
                        <input value={lpChains} onChange={(e) => setLpChains(e.target.value)} placeholder="Supported Chains (comma-sep)" className={INPUT_CLS} />
                        <input value={lpRoiModel} onChange={(e) => setLpRoiModel(e.target.value)} placeholder="Avg ROI / Tier Model" className={INPUT_CLS} />
                        <input value={lpTokenReq} onChange={(e) => setLpTokenReq(e.target.value)} placeholder="Token Requirement" className={INPUT_CLS} />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input type="url" required value={lpSourceUrl} onChange={(e) => setLpSourceUrl(e.target.value)} placeholder="Official Launchpad URL" className={`font-mono ${INPUT_CLS}`} />
                        <input type="url" value={lpAnalyticsUrl} onChange={(e) => setLpAnalyticsUrl(e.target.value)} placeholder="CryptoRank / RootData Analytics URL" className={`font-mono ${INPUT_CLS}`} />
                      </div>
                      <input value={lpDesc} onChange={(e) => setLpDesc(e.target.value)} placeholder="Short launchpad summary..." className={`w-full ${INPUT_CLS}`} />
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input type="checkbox" checked={lpFeatured} onChange={(e) => setLpFeatured(e.target.checked)} />
                          <span className="text-amber-600 dark:text-[#F59E0B] font-medium">Featured / Pinned</span>
                        </label>
                        <button type="submit" className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white">
                          {editingItemId ? 'Save Launchpad Platform' : 'Add Launchpad Platform'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* VC INVESTORS */}
                  {contentEntity === 'vcInvestors' && (
                    <form
                      onSubmit={handleSaveVcInvestor}
                      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editingItemId ? 'Edit VC Profile' : 'Add VC / Investor Profile'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input required value={vcName} onChange={(e) => setVcName(e.target.value)} placeholder="VC Firm Name" className={INPUT_CLS} />
                        <select value={vcTier} onChange={(e) => setVcTier(e.target.value as 'Tier-1' | 'Ecosystem Fund')} className={INPUT_CLS}>
                          <option value="Tier-1">Tier-1</option>
                          <option value="Ecosystem Fund">Ecosystem Fund</option>
                        </select>
                        <input value={vcHq} onChange={(e) => setVcHq(e.target.value)} placeholder="HQ / Region" className={INPUT_CLS} />
                        <input value={vcAum} onChange={(e) => setVcAum(e.target.value)} placeholder="AUM / Focus" className={INPUT_CLS} />
                        <input value={vcSectors} onChange={(e) => setVcSectors(e.target.value)} placeholder="Primary Sectors" className={INPUT_CLS} />
                        <input type="number" value={vcDealCount} onChange={(e) => setVcDealCount(e.target.value)} placeholder="Recent Investment Count" className={INPUT_CLS} />
                      </div>
                      <input value={vcPortfolio} onChange={(e) => setVcPortfolio(e.target.value)} placeholder="Notable Portfolio Companies (comma-sep)" className={`w-full ${INPUT_CLS}`} />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input type="url" value={vcWebsiteUrl} onChange={(e) => setVcWebsiteUrl(e.target.value)} placeholder="Official Website URL" className={`font-mono ${INPUT_CLS}`} />
                        <input type="url" value={vcXUrl} onChange={(e) => setVcXUrl(e.target.value)} placeholder="X URL" className={`font-mono ${INPUT_CLS}`} />
                        <input type="url" value={vcSourceUrl} onChange={(e) => setVcSourceUrl(e.target.value)} placeholder="RootData / CryptoRank URL" className={`font-mono ${INPUT_CLS}`} />
                      </div>
                      <input value={vcDesc} onChange={(e) => setVcDesc(e.target.value)} placeholder="VC thesis summary..." className={`w-full ${INPUT_CLS}`} />
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input type="checkbox" checked={vcFeatured} onChange={(e) => setVcFeatured(e.target.checked)} />
                          <span className="text-amber-600 dark:text-[#F59E0B] font-medium">Featured / Pinned</span>
                        </label>
                        <button type="submit" className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white">
                          {editingItemId ? 'Save VC Profile' : 'Add VC Profile'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* CUSTOM VC RAISES */}
                  {contentEntity === 'customRaises' && (
                    <form
                      onSubmit={handleSaveRaise}
                      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editingItemId ? 'Edit Custom VC Round' : 'Add Custom VC Fundraising Round'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input required value={raiseName} onChange={(e) => setRaiseName(e.target.value)} placeholder="Startup / Protocol Name" className={INPUT_CLS} />
                        <input type="number" step="0.1" value={raiseAmount} onChange={(e) => setRaiseAmount(e.target.value)} placeholder="Amount ($M) — blank = Undisclosed" className={INPUT_CLS} />
                        <input value={raiseValuation} onChange={(e) => setRaiseValuation(e.target.value)} placeholder="Valuation (or Undisclosed)" className={INPUT_CLS} />
                        <input value={raiseRound} onChange={(e) => setRaiseRound(e.target.value)} placeholder="Stage (Seed, Series A)" className={INPUT_CLS} />
                        <input value={raiseCategory} onChange={(e) => setRaiseCategory(e.target.value)} placeholder="Category (AI, DeFi, Infra, L2)" className={INPUT_CLS} />
                        <input value={raiseInvestors} onChange={(e) => setRaiseInvestors(e.target.value)} placeholder="Lead Investors (comma-sep)" className={INPUT_CLS} />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input value={raiseChains} onChange={(e) => setRaiseChains(e.target.value)} placeholder="Chains (comma-sep)" className={INPUT_CLS} />
                        <input value={raiseDataRef} onChange={(e) => setRaiseDataRef(e.target.value)} placeholder="Data Reference (RootData / CryptoRank)" className={INPUT_CLS} />
                        <input type="url" value={raiseSourceUrl} onChange={(e) => setRaiseSourceUrl(e.target.value)} placeholder="Official Source URL" className={`font-mono ${INPUT_CLS}`} />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer shrink-0">
                          <input type="checkbox" checked={raiseFeatured} onChange={(e) => setRaiseFeatured(e.target.checked)} />
                          <span className="text-amber-600 dark:text-[#F59E0B] font-medium">Featured</span>
                        </label>
                        <button type="submit" className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white shrink-0">
                          {editingItemId ? 'Save Raise' : 'Add Raise Round'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* TOKEN UNLOCKS */}
                  {contentEntity === 'tokenUnlocks' && (
                    <form
                      onSubmit={handleSaveUnlock}
                      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editingItemId ? 'Edit Token Unlock Event' : 'Create Token Unlock Event'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input required value={unlToken} onChange={(e) => setUnlToken(e.target.value)} placeholder="Token Ticker" className={INPUT_CLS} />
                        <input required value={unlName} onChange={(e) => setUnlName(e.target.value)} placeholder="Project Name" className={INPUT_CLS} />
                        <select value={unlChain} onChange={(e) => setUnlChain(e.target.value as SpecificChainKey)} className={INPUT_CLS}>
                          {SPECIFIC_CHAIN_LIST.map((chainKey) => (
                            <option key={chainKey} value={chainKey}>
                              {CHAIN_CONFIGS[chainKey].shortName}
                            </option>
                          ))}
                        </select>
                        <input value={unlDate} onChange={(e) => setUnlDate(e.target.value)} placeholder="Date YYYY-MM-DD" className={INPUT_CLS} />
                        <input type="number" value={unlDays} onChange={(e) => setUnlDays(e.target.value)} placeholder="Days Until" className={INPUT_CLS} />
                        <input type="number" value={unlVal} onChange={(e) => setUnlVal(e.target.value)} placeholder="Unlock USD Value" className={INPUT_CLS} />
                        <input type="number" step="0.1" value={unlPct} onChange={(e) => setUnlPct(e.target.value)} placeholder="% of Supply" className={INPUT_CLS} />
                        <input value={unlAlloc} onChange={(e) => setUnlAlloc(e.target.value)} placeholder="Allocation Type" className={INPUT_CLS} />
                      </div>
                      <input type="url" value={unlSourceUrl} onChange={(e) => setUnlSourceUrl(e.target.value)} placeholder="Vesting Schedule / Explorer Source URL" className={`w-full font-mono ${INPUT_CLS}`} />
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input type="checkbox" checked={unlFeatured} onChange={(e) => setUnlFeatured(e.target.checked)} />
                          <span className="text-amber-600 dark:text-[#F59E0B] font-medium">Featured</span>
                        </label>
                        <button type="submit" className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white">
                          {editingItemId ? 'Save Token Unlock' : 'Add Token Unlock'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* GRANTS */}
                  {contentEntity === 'grants' && (
                    <form
                      onSubmit={handleSaveGrant}
                      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editingItemId ? 'Edit Web3 Grant Listing' : 'Create Web3 Grant Listing'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input required value={grantProgram} onChange={(e) => setGrantProgram(e.target.value)} placeholder="Program Name" className={INPUT_CLS} />
                        <input value={grantOrg} onChange={(e) => setGrantOrg(e.target.value)} placeholder="Organization" className={INPUT_CLS} />
                        <select value={grantChain} onChange={(e) => setGrantChain(e.target.value as SpecificChainKey)} className={INPUT_CLS}>
                          {SPECIFIC_CHAIN_LIST.map((chainKey) => (
                            <option key={chainKey} value={chainKey}>
                              {CHAIN_CONFIGS[chainKey].shortName}
                            </option>
                          ))}
                        </select>
                        <input value={grantPool} onChange={(e) => setGrantPool(e.target.value)} placeholder="Pool Size" className={INPUT_CLS} />
                        <input value={grantDeadline} onChange={(e) => setGrantDeadline(e.target.value)} placeholder="Deadline" className={INPUT_CLS} />
                        <input type="url" value={grantUrl} onChange={(e) => setGrantUrl(e.target.value)} placeholder="Official Application URL" className={`font-mono ${INPUT_CLS}`} />
                      </div>
                      <input value={grantFocus} onChange={(e) => setGrantFocus(e.target.value)} placeholder="Grant scope & focus..." className={`w-full ${INPUT_CLS}`} />
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input type="checkbox" checked={grantFeatured} onChange={(e) => setGrantFeatured(e.target.checked)} />
                          <span className="text-amber-600 dark:text-[#F59E0B] font-medium">Featured</span>
                        </label>
                        <button type="submit" className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white">
                          {editingItemId ? 'Save Grant' : 'Add Grant'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* EVENTS */}
                  {contentEntity === 'events' && (
                    <form
                      onSubmit={handleSaveEvent}
                      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editingItemId ? 'Edit Web3 Event' : 'Create Web3 Event / Hackathon'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input required value={evtName} onChange={(e) => setEvtName(e.target.value)} placeholder="Event Name" className={INPUT_CLS} />
                        <input value={evtDate} onChange={(e) => setEvtDate(e.target.value)} placeholder="Date Range" className={INPUT_CLS} />
                        <input value={evtLoc} onChange={(e) => setEvtLoc(e.target.value)} placeholder="Location / Virtual" className={INPUT_CLS} />
                        <select value={evtType} onChange={(e) => setEvtType(e.target.value as 'Conference' | 'Hackathon' | 'Meetup')} className={INPUT_CLS}>
                          <option value="Conference">Conference</option>
                          <option value="Hackathon">Hackathon</option>
                          <option value="Meetup">Meetup</option>
                        </select>
                        <select value={evtChain} onChange={(e) => setEvtChain(e.target.value as ChainKey)} className={INPUT_CLS}>
                          {HEADER_CHAIN_LIST.map((chainKey) => (
                            <option key={chainKey} value={chainKey}>
                              {CHAIN_CONFIGS[chainKey].shortName}
                            </option>
                          ))}
                        </select>
                        <input value={evtTicket} onChange={(e) => setEvtTicket(e.target.value)} placeholder="Ticket / Prize Pool" className={INPUT_CLS} />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input value={evtDesc} onChange={(e) => setEvtDesc(e.target.value)} placeholder="Event description..." className={INPUT_CLS} />
                        <input type="url" value={evtUrl} onChange={(e) => setEvtUrl(e.target.value)} placeholder="Official Event URL" className={`font-mono ${INPUT_CLS}`} />
                      </div>
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input type="checkbox" checked={evtFeatured} onChange={(e) => setEvtFeatured(e.target.checked)} />
                          <span className="text-amber-600 dark:text-[#F59E0B] font-medium">Featured</span>
                        </label>
                        <button type="submit" className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white">
                          {editingItemId ? 'Save Event' : 'Add Event'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* FEATURED CATALOG */}
                  {contentEntity === 'featuredItems' && (
                    <form
                      onSubmit={handleSaveFeaturedItem}
                      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editingItemId ? 'Edit Featured Spotlight Item' : 'Feature a Token, DEX Pair, or Tool'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <select value={featKind} onChange={(e) => setFeatKind(e.target.value as 'token' | 'pair' | 'tool')} className={INPUT_CLS}>
                          <option value="token">Token</option>
                          <option value="pair">DEX Pair</option>
                          <option value="tool">Partner Tool</option>
                        </select>
                        <input required value={featTitle} onChange={(e) => setFeatTitle(e.target.value)} placeholder="Title (e.g. Uniswap v4)" className={INPUT_CLS} />
                        <input value={featSubtitle} onChange={(e) => setFeatSubtitle(e.target.value)} placeholder="Subtitle" className={INPUT_CLS} />
                        <select value={featChain} onChange={(e) => setFeatChain(e.target.value as ChainKey)} className={INPUT_CLS}>
                          {HEADER_CHAIN_LIST.map((chainKey) => (
                            <option key={chainKey} value={chainKey}>
                              {CHAIN_CONFIGS[chainKey].shortName}
                            </option>
                          ))}
                        </select>
                        <input value={featMetric} onChange={(e) => setFeatMetric(e.target.value)} placeholder="Badge / Metric" className={INPUT_CLS} />
                        <input type="url" required value={featUrl} onChange={(e) => setFeatUrl(e.target.value)} placeholder="Official Destination URL" className={`font-mono ${INPUT_CLS}`} />
                      </div>
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input type="checkbox" checked={featFeatured} onChange={(e) => setFeatFeatured(e.target.checked)} />
                          <span className="text-amber-600 dark:text-[#F59E0B] font-medium">Pin to Spotlight</span>
                        </label>
                        <button type="submit" className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white">
                          {editingItemId ? 'Save Spotlight Item' : 'Add Spotlight Item'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Filtered Directory List */}
                  <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] divide-y divide-slate-200 dark:divide-[#1E293B]">
                    {entityRows.map((row) => (
                      <div
                        key={row.id}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">{row.title}</div>
                          <div className="text-slate-500 dark:text-slate-400 truncate">{row.meta}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditEntity(contentEntity, row.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] font-medium"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          {contentEntity !== 'rwaAssets' && (
                            <button
                              type="button"
                              onClick={() => toggleFeatured(contentEntity, row.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded border font-medium ${
                                row.isFeatured
                                  ? 'bg-[#F59E0B]/15 border-[#F59E0B] text-amber-700 dark:text-[#F59E0B]'
                                  : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              <Star className={`w-3 h-3 ${row.isFeatured ? 'fill-[#F59E0B]' : ''}`} />
                              <span>{row.isFeatured ? 'Featured' : 'Feature'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteEntityItem(contentEntity, row.id)}
                            aria-label={`Delete ${row.title}`}
                            className="p-1.5 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#EF4444] text-slate-500 dark:text-slate-400 hover:text-[#EF4444]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {entityRows.length === 0 && (
                      <div className="p-6 text-center text-slate-500 dark:text-slate-400">
                        No items matched &ldquo;{contentSearch}&rdquo;.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SECTION 3: PUBLIC SUBMISSIONS & CORRECTIONS QUEUE */}
              {activeSection === 'submissions' && (
                <div className="space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Community Project &amp; Evidence Correction Queue ({submissions.length})
                      </h3>
                      <p className="text-slate-600 dark:text-slate-400">
                        Submissions filed via &ldquo;Submit Project / Correction&rdquo; stay local for Admin audit before publishing to Unified Projects.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubmissions(loadPendingSubmissions())}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] text-slate-700 dark:text-slate-200"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reload Queue</span>
                    </button>
                  </div>

                  {submissions.length === 0 ? (
                    <div className="p-8 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-center text-slate-500 dark:text-slate-400">
                      No public submissions or corrections in the local queue yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {submissions.map((sub) => (
                        <div
                          key={sub.id}
                          className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded bg-[#0052FF]/10 border border-[#0052FF]/30 text-[#0052FF] dark:text-[#38BDF8] font-semibold">
                                {sub.kind}
                              </span>
                              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                {sub.projectName}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded font-semibold uppercase text-[10px] ${
                                  sub.status === 'approved'
                                    ? 'bg-[#10B981]/15 text-[#10B981]'
                                    : sub.status === 'rejected'
                                    ? 'bg-[#EF4444]/15 text-[#EF4444]'
                                    : 'bg-[#F59E0B]/15 text-amber-700 dark:text-[#F59E0B]'
                                }`}
                              >
                                {sub.status}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              {sub.submittedAt.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                            {sub.details}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-[#1E293B]">
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-md">
                              Source: {sub.sourceUrl}
                              {sub.submitterEmail ? ` · Contact: ${sub.submitterEmail}` : ''}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {sub.kind === 'New Project' && sub.status !== 'approved' && (
                                <button
                                  type="button"
                                  onClick={() => handlePromoteSubmissionToProject(sub)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0052FF] text-white font-semibold"
                                >
                                  <FileUp className="w-3 h-3" />
                                  <span>Approve &amp; Promote to Projects</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleUpdateSubmission(sub.id, 'approved')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#10B981]/40 text-[#10B981] font-medium"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateSubmission(sub.id, 'rejected')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#EF4444]/40 text-[#EF4444] font-medium"
                              >
                                <XCircle className="w-3 h-3" />
                                <span>Reject</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SECTION 4: ARTICLES ACADEMY & RSS FEEDS */}
              {activeSection === 'articles' && (
                <div className="space-y-6 text-xs">
                  <section className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          Research Articles &amp; Academy Guides ({(config.articles || []).length})
                        </h3>
                        <p className="text-slate-600 dark:text-slate-400">
                          Publish chain-neutral Web3 guides, DeFi &amp; RWA playbooks, tokenomics research, and AI + Web3 briefs.
                        </p>
                      </div>
                      <div className="relative w-full sm:w-64">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={articleSearch}
                          onChange={(e) => setArticleSearch(e.target.value)}
                          placeholder="Search articles..."
                          className={`w-full pl-8 pr-3 ${INPUT_CLS}`}
                        />
                      </div>
                    </div>

                    <form
                      onSubmit={handleSaveArticle}
                      className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {editingArticleId ? 'Edit Research Article' : 'Publish New Research Article'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          required
                          value={artTitle}
                          onChange={(e) => setArtTitle(e.target.value)}
                          placeholder="Article Headline"
                          className={`sm:col-span-2 ${INPUT_CLS}`}
                        />
                        <select
                          value={artCategory}
                          onChange={(e) => setArtCategory(e.target.value as ArticleCategory)}
                          className={INPUT_CLS}
                        >
                          {ARTICLE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                        <input value={artAuthor} onChange={(e) => setArtAuthor(e.target.value)} placeholder="Author / Desk" className={INPUT_CLS} />
                        <input type="number" min="1" value={artReadMin} onChange={(e) => setArtReadMin(e.target.value)} placeholder="Read Time (min)" className={INPUT_CLS} />
                        <input value={artDate} onChange={(e) => setArtDate(e.target.value)} placeholder="YYYY-MM-DD" className={INPUT_CLS} />
                        <select value={artChainTag} onChange={(e) => setArtChainTag(e.target.value as ChainKey)} className={INPUT_CLS}>
                          {HEADER_CHAIN_LIST.map((chainKey) => (
                            <option key={chainKey} value={chainKey}>
                              {CHAIN_CONFIGS[chainKey].shortName}
                            </option>
                          ))}
                        </select>
                        <input type="url" value={artSourceUrl} onChange={(e) => setArtSourceUrl(e.target.value)} placeholder="Official Reference / Source URL" className={`sm:col-span-2 font-mono ${INPUT_CLS}`} />
                      </div>
                      <input value={artSummary} onChange={(e) => setArtSummary(e.target.value)} placeholder="Short executive summary..." className={`w-full ${INPUT_CLS}`} />
                      <textarea rows={2} value={artTakeawaysText} onChange={(e) => setArtTakeawaysText(e.target.value)} placeholder="Key takeaways (one per line)..." className={`w-full ${INPUT_CLS}`} />
                      <textarea required rows={5} value={artBody} onChange={(e) => setArtBody(e.target.value)} placeholder="Full markdown body..." className={`w-full font-mono ${INPUT_CLS}`} />
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input type="checkbox" checked={artFeatured} onChange={(e) => setArtFeatured(e.target.checked)} />
                          <span className="text-amber-600 dark:text-[#F59E0B] font-medium">Pin as Featured Research</span>
                        </label>
                        <div className="flex items-center gap-2">
                          {editingArticleId && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingArticleId(null);
                                setArtTitle('');
                                setArtBody('');
                              }}
                              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1E293B] text-slate-600 dark:text-slate-300"
                            >
                              Cancel Edit
                            </button>
                          )}
                          <button type="submit" className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white">
                            {editingArticleId ? 'Update Article' : 'Publish Article'}
                          </button>
                        </div>
                      </div>
                    </form>

                    <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] divide-y divide-slate-200 dark:divide-[#1E293B]">
                      {filteredArticlesList.map((art) => (
                        <div key={art.id} className="px-4 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">{art.title}</div>
                            <div className="text-slate-500 dark:text-slate-400 truncate">
                              {art.category} · {art.readingTimeMin} min · {art.publishedAt}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartEditArticle(art)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-[#0052FF] dark:text-[#38BDF8] font-medium"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateConfig({
                                  ...config,
                                  articles: (config.articles || []).map((a) =>
                                    a.id === art.id ? { ...a, isFeatured: !a.isFeatured } : a
                                  ),
                                })
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded border font-medium ${
                                art.isFeatured
                                  ? 'bg-[#F59E0B]/15 border-[#F59E0B] text-amber-700 dark:text-[#F59E0B]'
                                  : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              <Star className={`w-3 h-3 ${art.isFeatured ? 'fill-[#F59E0B]' : ''}`} />
                              <span>{art.isFeatured ? 'Featured' : 'Feature'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateConfig({
                                  ...config,
                                  articles: (config.articles || []).filter((a) => a.id !== art.id),
                                })
                              }
                              aria-label={`Delete ${art.title}`}
                              className="p-1.5 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#EF4444] text-slate-500 dark:text-slate-400 hover:text-[#EF4444]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Intelligence Source Registry & Session Telemetry */}
                  <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                          News &amp; Research Source Registry ({effectiveArticleSources.length})
                        </h4>
                        <p className="text-slate-600 dark:text-slate-400">
                          Configure Exchange, Publication, and Research RSS/API endpoints feeding the Intelligence Centre.
                        </p>
                      </div>
                    </div>

                    <SourceQualityDashboard
                      sources={effectiveArticleSources}
                      telemetry={intelTelemetry}
                      isLoading={intelLoading}
                      onRefresh={() => void handleRunIntelSourceCheck()}
                      onToggleSource={(srcId) =>
                        onUpdateConfig({
                          ...config,
                          articleSources: effectiveArticleSources.map((s) =>
                            s.id === srcId ? { ...s, enabled: !s.enabled } : s
                          ),
                        })
                      }
                      onDeleteSource={(srcId) =>
                        onUpdateConfig({
                          ...config,
                          articleSources: effectiveArticleSources.filter((s) => s.id !== srcId),
                        })
                      }
                      allowDelete
                    />

                    <form
                      onSubmit={handleAddIntelSource}
                      className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Add Intelligence Source (RSS / Atom)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          required
                          value={intelSrcName}
                          onChange={(e) => setIntelSrcName(e.target.value)}
                          placeholder="Source Name (e.g. Paradigm Research)"
                          className={INPUT_CLS}
                        />
                        <select
                          value={intelSrcCat}
                          onChange={(e) =>
                            setIntelSrcCat(e.target.value as ArticleSourceCategory)
                          }
                          className={INPUT_CLS}
                        >
                          <option value="Publication">Publication</option>
                          <option value="Exchange">Exchange</option>
                          <option value="Research">Research</option>
                        </select>
                        <select
                          value={intelSrcDefaultCat}
                          onChange={(e) =>
                            setIntelSrcDefaultCat(
                              e.target.value as ArticleIntelligenceCategory
                            )
                          }
                          className={INPUT_CLS}
                        >
                          <option value="Educational Articles">Default: Educational Articles</option>
                          <option value="Research Articles">Default: Research Articles</option>
                          <option value="Market Reports">Default: Market Reports</option>
                        </select>
                        <input
                          type="url"
                          value={intelSrcSite}
                          onChange={(e) => setIntelSrcSite(e.target.value)}
                          placeholder="Homepage URL (https://...)"
                          className={`font-mono ${INPUT_CLS}`}
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          required
                          type="url"
                          value={intelSrcUrl}
                          onChange={(e) => setIntelSrcUrl(e.target.value)}
                          placeholder="RSS / Atom Feed URL (https://...)"
                          className={`flex-1 font-mono ${INPUT_CLS}`}
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-[#0052FF] font-semibold text-white whitespace-nowrap shrink-0"
                        >
                          Add to Source Registry
                        </button>
                      </div>
                    </form>
                  </section>

                  {/* RSS News + Research Feeds + Custom Breaking Headlines */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    {/* News Feeds */}
                    <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
                      <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                        <Newspaper className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
                        <span>News RSS Publishers ({(config.newsFeeds || []).length})</span>
                      </div>
                      <div className="space-y-2 max-h-52 overflow-y-auto">
                        {(config.newsFeeds || []).map((feed) => (
                          <div key={feed.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white truncate">{feed.name}</div>
                              <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">{feed.rssUrl}</div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateConfig({
                                    ...config,
                                    newsFeeds: config.newsFeeds.map((f) =>
                                      f.id === feed.id ? { ...f, enabled: !f.enabled } : f
                                    ),
                                  })
                                }
                                className={`px-2 py-1 rounded border text-[10px] font-semibold ${
                                  feed.enabled
                                    ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                                    : 'border-slate-300 dark:border-[#1E293B] text-slate-500'
                                }`}
                              >
                                {feed.enabled ? 'Active' : 'Paused'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateConfig({
                                    ...config,
                                    newsFeeds: config.newsFeeds.filter((f) => f.id !== feed.id),
                                  })
                                }
                                aria-label={`Remove ${feed.name}`}
                                className="p-1 text-slate-400 hover:text-[#EF4444]"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                      <form onSubmit={handleAddNewsFeed} className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#1E293B]">
                        <input required value={feedName} onChange={(e) => setFeedName(e.target.value)} placeholder="Publisher Name" className={`w-full ${INPUT_CLS}`} />
                        <input type="url" value={feedSiteUrl} onChange={(e) => setFeedSiteUrl(e.target.value)} placeholder="Homepage URL" className={`w-full ${INPUT_CLS}`} />
                        <div className="flex gap-2">
                          <input required type="url" value={feedRssUrl} onChange={(e) => setFeedRssUrl(e.target.value)} placeholder="RSS XML URL" className={`flex-1 font-mono ${INPUT_CLS}`} />
                          <button type="submit" className="px-3 py-1.5 rounded bg-[#0052FF] font-semibold text-white shrink-0">Add</button>
                        </div>
                      </form>
                    </section>

                    {/* Research Feeds */}
                    <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
                      <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                        <BookOpen className="w-4 h-4 text-[#10B981]" />
                        <span>Research RSS Feeds ({(config.researchFeeds || []).length})</span>
                      </div>
                      <div className="space-y-2 max-h-52 overflow-y-auto">
                        {(config.researchFeeds || []).map((feed) => (
                          <div key={feed.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white truncate">{feed.name}</div>
                              <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">{feed.rssUrl}</div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateConfig({
                                    ...config,
                                    researchFeeds: (config.researchFeeds || []).map((f) =>
                                      f.id === feed.id ? { ...f, enabled: !f.enabled } : f
                                    ),
                                  })
                                }
                                className={`px-2 py-1 rounded border text-[10px] font-semibold ${
                                  feed.enabled
                                    ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                                    : 'border-slate-300 dark:border-[#1E293B] text-slate-500'
                                }`}
                              >
                                {feed.enabled ? 'Active' : 'Paused'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateConfig({
                                    ...config,
                                    researchFeeds: (config.researchFeeds || []).filter((f) => f.id !== feed.id),
                                  })
                                }
                                aria-label={`Remove ${feed.name}`}
                                className="p-1 text-slate-400 hover:text-[#EF4444]"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                      <form onSubmit={handleAddResearchFeed} className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#1E293B]">
                        <input required value={resFeedName} onChange={(e) => setResFeedName(e.target.value)} placeholder="Research Blog Name" className={`w-full ${INPUT_CLS}`} />
                        <input type="url" value={resFeedSiteUrl} onChange={(e) => setResFeedSiteUrl(e.target.value)} placeholder="Homepage URL" className={`w-full ${INPUT_CLS}`} />
                        <div className="flex gap-2">
                          <input required type="url" value={resFeedRssUrl} onChange={(e) => setResFeedRssUrl(e.target.value)} placeholder="RSS XML URL" className={`flex-1 font-mono ${INPUT_CLS}`} />
                          <button type="submit" className="px-3 py-1.5 rounded bg-[#0052FF] font-semibold text-white shrink-0">Add</button>
                        </div>
                      </form>
                    </section>

                    {/* Custom Breaking News */}
                    <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Custom Breaking News Pin ({(config.customNews || []).length})
                      </div>
                      <form onSubmit={handleAddCustomNews} className="space-y-2">
                        <input required value={newsTitle} onChange={(e) => setNewsTitle(e.target.value)} placeholder="Breaking Headline..." className={`w-full ${INPUT_CLS}`} />
                        <div className="grid grid-cols-2 gap-2">
                          <input value={newsSource} onChange={(e) => setNewsSource(e.target.value)} placeholder="Publisher" className={INPUT_CLS} />
                          <input value={newsCat} onChange={(e) => setNewsCat(e.target.value)} placeholder="Category" className={INPUT_CLS} />
                        </div>
                        <input required type="url" value={newsUrl} onChange={(e) => setNewsUrl(e.target.value)} placeholder="Direct Article URL" className={`w-full font-mono ${INPUT_CLS}`} />
                        <textarea rows={2} value={newsBody} onChange={(e) => setNewsBody(e.target.value)} placeholder="Summary excerpt..." className={`w-full ${INPUT_CLS}`} />
                        <button type="submit" className="px-3.5 py-1.5 rounded bg-[#0052FF] font-semibold text-white">
                          Pin Breaking Headline
                        </button>
                      </form>

                      {(config.customNews || []).length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-[#1E293B] max-h-36 overflow-y-auto">
                          {(config.customNews || []).map((cn) => (
                            <div key={cn.id} className="px-2.5 py-2 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-white truncate">{cn.title}</div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{cn.source}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateConfig({
                                    ...config,
                                    customNews: (config.customNews || []).filter((x) => x.id !== cn.id),
                                  })
                                }
                                className="text-[#EF4444] hover:underline shrink-0"
                              >
                                Delete
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                </div>
              )}

              {/* SECTION 5: DATA SOURCES & LIVE HEALTH LOGS */}
              {activeSection === 'health' && (
                <div className="space-y-6 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Live Public API Health Telemetry &amp; Source Registry
                      </h3>
                      <p className="text-slate-600 dark:text-slate-400">
                        Inspect real-time fetch outcomes (`live`, `cached`, `fallback`), latency, and source attributions.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handlePingAll}
                      disabled={isPinging}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 font-semibold text-white disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isPinging ? 'animate-spin' : ''}`} />
                      <span>{isPinging ? 'Pinging APIs...' : 'Force Refresh & Ping All'}</span>
                    </button>
                  </div>

                  {/* Runtime API Health Logs */}
                  <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between bg-slate-50 dark:bg-[#070B12]">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        Runtime Fetch Telemetry ({healthLogs.length} Active Sources)
                      </span>
                      <button
                        type="button"
                        onClick={() => setHealthLogs(getHealthLogs())}
                        className="text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                      >
                        Refresh Table
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-slate-400">
                            <th className="py-2 px-4">Source</th>
                            <th className="py-2 px-4">Status</th>
                            <th className="py-2 px-4">Records</th>
                            <th className="py-2 px-4">Last Fetched</th>
                            <th className="py-2 px-4">Note / Error</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B]">
                          {healthLogs.map((log) => (
                            <tr key={log.sourceId}>
                              <td className="py-2 px-4 font-medium text-slate-900 dark:text-white">{log.sourceName}</td>
                              <td className="py-2 px-4">
                                <span
                                  className={`px-2 py-0.5 rounded font-semibold uppercase text-[10px] ${
                                    log.status === 'live'
                                      ? 'bg-[#10B981]/15 text-[#10B981]'
                                      : log.status === 'cached'
                                      ? 'bg-[#0052FF]/15 text-[#0052FF] dark:text-[#38BDF8]'
                                      : 'bg-[#F59E0B]/15 text-amber-700 dark:text-[#F59E0B]'
                                  }`}
                                >
                                  {log.status}
                                </span>
                              </td>
                              <td className="py-2 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {log.recordCount ?? '—'}
                              </td>
                              <td className="py-2 px-4 font-mono text-slate-500 dark:text-slate-400">
                                {log.lastFetched.slice(11, 19)} UTC
                              </td>
                              <td className="py-2 px-4 text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                                {log.errorDetail || 'OK'}
                              </td>
                            </tr>
                          ))}
                          {healthLogs.length === 0 && (
                            <tr>
                              <td colSpan={5} className="py-5 px-4 text-center text-slate-500 dark:text-slate-400">
                                No fetch logs recorded yet. Click &ldquo;Force Refresh &amp; Ping All&rdquo;.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Configured Endpoints Table */}
                  <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-4">Provider</th>
                          <th className="py-2.5 px-4">Category</th>
                          <th className="py-2.5 px-4">Endpoint</th>
                          <th className="py-2.5 px-4 text-right">Ping Latency</th>
                          <th className="py-2.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B]">
                        {config.sources.map((src) => {
                          const ping = pingMap[src.id];
                          return (
                            <tr key={src.id} className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/30">
                              <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">{src.name}</td>
                              <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{src.category}</td>
                              <td className="py-2.5 px-4 font-mono text-slate-500 dark:text-slate-400 max-w-[260px] truncate">
                                {src.endpointUrl}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                {ping ? (
                                  <span className={ping.ok ? 'text-[#10B981]' : 'text-[#EF4444]'}>
                                    {ping.ok ? 'LIVE' : 'DOWN'} ({ping.latencyMs}ms)
                                  </span>
                                ) : (
                                  <span className="text-slate-400">Not Pinged</span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingSourceId(src.id);
                                      setSrcName(src.name);
                                      setSrcCategory(src.category);
                                      setSrcDomain(src.domain);
                                      setSrcUrl(src.url);
                                      setSrcEndpoint(src.endpointUrl);
                                      setSrcDesc(src.description);
                                    }}
                                    className="text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateConfig({
                                        ...config,
                                        sources: config.sources.filter((x) => x.id !== src.id),
                                      })
                                    }
                                    className="text-[#EF4444] hover:underline"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <form
                    onSubmit={handleSaveSource}
                    className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                  >
                    <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                      <Activity className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                      <span>{editingSourceId ? 'Edit Data Source Credit' : 'Add Data Source Credit'}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input type="text" required value={srcName} onChange={(e) => setSrcName(e.target.value)} placeholder="Source Name (e.g. Ethereum Public RPC)" className={INPUT_CLS} />
                      <input type="text" value={srcCategory} onChange={(e) => setSrcCategory(e.target.value)} placeholder="Category (e.g. Market Data)" className={INPUT_CLS} />
                      <input type="text" value={srcDomain} onChange={(e) => setSrcDomain(e.target.value)} placeholder="Domain (e.g. ethereum.org)" className={INPUT_CLS} />
                      <input type="url" value={srcUrl} onChange={(e) => setSrcUrl(e.target.value)} placeholder="Official Website URL" className={INPUT_CLS} />
                      <input type="url" required value={srcEndpoint} onChange={(e) => setSrcEndpoint(e.target.value)} placeholder="Health Ping Endpoint URL" className={`sm:col-span-2 font-mono ${INPUT_CLS}`} />
                    </div>
                    <input type="text" value={srcDesc} onChange={(e) => setSrcDesc(e.target.value)} placeholder="Short attribution description..." className={`w-full ${INPUT_CLS}`} />
                    <div className="flex justify-end gap-2">
                      {editingSourceId && (
                        <button type="button" onClick={() => setEditingSourceId(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1E293B] text-slate-600 dark:text-slate-300">
                          Cancel
                        </button>
                      )}
                      <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0052FF] font-semibold text-white">
                        <Plus className="w-3.5 h-3.5" />
                        <span>{editingSourceId ? 'Update Source' : 'Add Source'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* SECTION 6: MONETIZATION & PRICING */}
              {activeSection === 'monetization' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
                  <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Header Notice Banner &amp; Treasury Controls
                    </h3>
                    <label className="inline-flex items-center gap-2 text-slate-800 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.banner.enabled}
                        onChange={(e) =>
                          onUpdateConfig({
                            ...config,
                            banner: { ...config.banner, enabled: e.target.checked },
                          })
                        }
                      />
                      <span>Enable Top Header Notice Banner</span>
                    </label>
                    <div>
                      <label className="block text-slate-500 dark:text-slate-400 mb-1">Banner Copy</label>
                      <input
                        type="text"
                        value={config.banner.text}
                        onChange={(e) =>
                          onUpdateConfig({
                            ...config,
                            banner: { ...config.banner, text: e.target.value },
                          })
                        }
                        className={`w-full ${INPUT_CLS}`}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">Banner CTA Label</label>
                        <input
                          type="text"
                          value={config.banner.ctaLabel}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              banner: { ...config.banner, ctaLabel: e.target.value },
                            })
                          }
                          className={`w-full ${INPUT_CLS}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">CTA URL (blank = Sponsor Modal)</label>
                        <input
                          type="text"
                          value={config.banner.ctaUrl}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              banner: { ...config.banner, ctaUrl: e.target.value },
                            })
                          }
                          className={`w-full ${INPUT_CLS}`}
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-[#1E293B] space-y-2.5">
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">FEE_RECIPIENT_WALLET (Treasury)</label>
                        <input
                          type="text"
                          value={config.monetization.feeRecipientWallet}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              monetization: {
                                ...config.monetization,
                                feeRecipientWallet: e.target.value,
                              },
                            })
                          }
                          className={`w-full font-mono ${INPUT_CLS}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">
                          ADMIN_WALLETS (Comma-separated EVM addresses)
                        </label>
                        <input
                          type="text"
                          value={(config.monetization.adminWallets || []).join(', ')}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              monetization: {
                                ...config.monetization,
                                adminWallets: e.target.value
                                  .split(',')
                                  .map((w) => w.trim())
                                  .filter(Boolean),
                              },
                            })
                          }
                          className={`w-full font-mono ${INPUT_CLS}`}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-slate-500 dark:text-slate-400 mb-1">CEX Affiliate Link</label>
                          <input type="url" value={config.monetization.cexAffiliateUrl} onChange={(e) => onUpdateConfig({ ...config, monetization: { ...config.monetization, cexAffiliateUrl: e.target.value } })} className={`w-full ${INPUT_CLS}`} />
                        </div>
                        <div>
                          <label className="block text-slate-500 dark:text-slate-400 mb-1">Hardware Wallet Affiliate</label>
                          <input type="url" value={config.monetization.hardwareWalletUrl} onChange={(e) => onUpdateConfig({ ...config, monetization: { ...config.monetization, hardwareWalletUrl: e.target.value } })} className={`w-full ${INPUT_CLS}`} />
                        </div>
                        <div>
                          <label className="block text-slate-500 dark:text-slate-400 mb-1">Fiat On-Ramp Affiliate</label>
                          <input type="url" value={config.monetization.fiatOnRampUrl} onChange={(e) => onUpdateConfig({ ...config, monetization: { ...config.monetization, fiatOnRampUrl: e.target.value } })} className={`w-full ${INPUT_CLS}`} />
                        </div>
                        <div>
                          <label className="block text-slate-500 dark:text-slate-400 mb-1">Approval Revoker URL</label>
                          <input type="url" value={config.monetization.approvalRevokerUrl} onChange={(e) => onUpdateConfig({ ...config, monetization: { ...config.monetization, approvalRevokerUrl: e.target.value } })} className={`w-full ${INPUT_CLS}`} />
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Qryntex Pro &amp; Sponsor Rate Card (Zero Hardcoded Public Prices)
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">PRO_FIAT_PAYMENT_URL</label>
                        <input type="url" value={config.monetization.proFiatPaymentUrl} onChange={(e) => onUpdateConfig({ ...config, monetization: { ...config.monetization, proFiatPaymentUrl: e.target.value } })} className={`w-full ${INPUT_CLS}`} />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">Pro Access Mode (Server-Side Planned)</label>
                        <input type="text" value={config.monetization.proActivationKey} onChange={(e) => onUpdateConfig({ ...config, monetization: { ...config.monetization, proActivationKey: e.target.value } })} placeholder="Disabled in $0 pilot (no hardcoded key)" className={`w-full font-mono ${INPUT_CLS}`} />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">Pro Monthly Price Label</label>
                        <input type="text" value={config.monetization.proPriceLabel} onChange={(e) => onUpdateConfig({ ...config, monetization: { ...config.monetization, proPriceLabel: e.target.value } })} placeholder="Custom / Set in Admin" className={`w-full ${INPUT_CLS}`} />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">Pro Annual Price Label</label>
                        <input type="text" value={config.monetization.proAnnualPriceLabel || ''} onChange={(e) => onUpdateConfig({ ...config, monetization: { ...config.monetization, proAnnualPriceLabel: e.target.value } })} placeholder="Request Rate Card" className={`w-full ${INPUT_CLS}`} />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">Pro Pricing Subtitle</label>
                        <input type="text" value={config.monetization.proPricingNote || ''} onChange={(e) => onUpdateConfig({ ...config, monetization: { ...config.monetization, proPricingNote: e.target.value } })} className={`w-full ${INPUT_CLS}`} />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-[#1E293B] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          Sponsor Tiers ({config.monetization.sponsorTiers.length})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateConfig({
                              ...config,
                              monetization: {
                                ...config.monetization,
                                sponsorTiers: [
                                  ...config.monetization.sponsorTiers,
                                  {
                                    id: `tier-${Date.now()}`,
                                    label: 'New Sponsorship Placement',
                                    priceUsdc: 'Request Rate Card',
                                  },
                                ],
                              },
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0052FF] text-white font-semibold"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Tier</span>
                        </button>
                      </div>
                      <div className="space-y-2">
                        {config.monetization.sponsorTiers.map((tier, tIdx) => (
                          <div key={tier.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <input
                              type="text"
                              value={tier.label}
                              onChange={(e) =>
                                onUpdateConfig({
                                  ...config,
                                  monetization: {
                                    ...config.monetization,
                                    sponsorTiers: config.monetization.sponsorTiers.map((t, i) =>
                                      i === tIdx ? { ...t, label: e.target.value } : t
                                    ),
                                  },
                                })
                              }
                              className={`sm:col-span-6 ${INPUT_CLS}`}
                            />
                            <input
                              type="text"
                              value={tier.priceUsdc}
                              onChange={(e) =>
                                onUpdateConfig({
                                  ...config,
                                  monetization: {
                                    ...config.monetization,
                                    sponsorTiers: config.monetization.sponsorTiers.map((t, i) =>
                                      i === tIdx ? { ...t, priceUsdc: e.target.value } : t
                                    ),
                                  },
                                })
                              }
                              className={`sm:col-span-4 ${INPUT_CLS}`}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateConfig({
                                  ...config,
                                  monetization: {
                                    ...config.monetization,
                                    sponsorTiers: config.monetization.sponsorTiers.filter(
                                      (_, i) => i !== tIdx
                                    ),
                                  },
                                })
                              }
                              className="sm:col-span-2 px-2 py-2 rounded-lg border border-slate-200 dark:border-[#1E293B] hover:border-[#EF4444] text-[#EF4444] text-center"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {/* SECTION 7: COMPANY PROFILE, SOCIALS, GITHUB PUBLISHER & JSON SYNC */}
              {activeSection === 'company' && (
                <div className="space-y-6 text-xs">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Company Positioning, Contact &amp; Official Socials
                      </h3>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">Tagline</label>
                        <input
                          type="text"
                          value={config.companyProfile.tagline}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              companyProfile: { ...config.companyProfile, tagline: e.target.value },
                            })
                          }
                          className={`w-full ${INPUT_CLS}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">Mission Statement</label>
                        <textarea
                          rows={2}
                          value={config.companyProfile.mission}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              companyProfile: { ...config.companyProfile, mission: e.target.value },
                            })
                          }
                          className={`w-full ${INPUT_CLS}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">Vision Statement</label>
                        <textarea
                          rows={2}
                          value={config.companyProfile.vision}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              companyProfile: { ...config.companyProfile, vision: e.target.value },
                            })
                          }
                          className={`w-full ${INPUT_CLS}`}
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">Partner Contact Email</label>
                        <input
                          type="email"
                          value={config.companyProfile.contactEmail}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              companyProfile: {
                                ...config.companyProfile,
                                contactEmail: e.target.value,
                              },
                            })
                          }
                          placeholder="qryntexbusiness@gmail.com"
                          className={`w-full ${INPUT_CLS}`}
                        />
                      </div>
                      <div className="pt-2 border-t border-slate-200 dark:border-[#1E293B] space-y-2">
                        <div className="font-semibold text-slate-900 dark:text-white">Official Social Channels</div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="url"
                            value={config.socialLinks.xUrl}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                socialLinks: { ...config.socialLinks, xUrl: e.target.value },
                              })
                            }
                            placeholder="https://x.com/QryntexHQ"
                            className={INPUT_CLS}
                          />
                          <input
                            type="url"
                            value={config.socialLinks.telegramUrl}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                socialLinks: { ...config.socialLinks, telegramUrl: e.target.value },
                              })
                            }
                            placeholder="https://t.me/qryntex"
                            className={INPUT_CLS}
                          />
                          <input
                            type="url"
                            value={config.socialLinks.linkedinUrl}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                socialLinks: { ...config.socialLinks, linkedinUrl: e.target.value },
                              })
                            }
                            placeholder="https://www.linkedin.com/company/qryntex"
                            className={INPUT_CLS}
                          />
                        </div>
                      </div>
                    </section>

                    <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Ecosystem Roadmap ({config.companyProfile.roadmap.length} Phases)
                      </h3>
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {config.companyProfile.roadmap.map((rm, rIdx) => (
                          <div key={`${rm.quarter}-${rIdx}`} className="flex items-start justify-between gap-2 p-2.5 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {rm.quarter} · {rm.title} ({rm.status})
                              </div>
                              <div className="text-slate-600 dark:text-slate-400 mt-0.5">{rm.summary}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateConfig({
                                  ...config,
                                  companyProfile: {
                                    ...config.companyProfile,
                                    roadmap: config.companyProfile.roadmap.filter((_, i) => i !== rIdx),
                                  },
                                })
                              }
                              className="text-[#EF4444] hover:underline shrink-0"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <input type="text" value={rmQuarter} onChange={(e) => setRmQuarter(e.target.value)} placeholder="Phase / Quarter" className={INPUT_CLS} />
                        <input type="text" value={rmTitle} onChange={(e) => setRmTitle(e.target.value)} placeholder="Milestone Title" className={INPUT_CLS} />
                        <select value={rmStatus} onChange={(e) => setRmStatus(e.target.value as RoadmapMilestone['status'])} className={INPUT_CLS}>
                          <option value="Planned">Planned</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                        </select>
                      </div>
                      <div className="flex gap-2">
                        <input type="text" value={rmSummary} onChange={(e) => setRmSummary(e.target.value)} placeholder="Milestone summary..." className={`flex-1 ${INPUT_CLS}`} />
                        <button
                          type="button"
                          onClick={() => {
                            if (!rmTitle.trim()) return;
                            onUpdateConfig({
                              ...config,
                              companyProfile: {
                                ...config.companyProfile,
                                roadmap: [
                                  ...config.companyProfile.roadmap,
                                  {
                                    quarter: rmQuarter.trim() || 'Phase',
                                    title: rmTitle.trim(),
                                    status: rmStatus,
                                    summary: rmSummary.trim() || 'Ecosystem expansion milestone.',
                                  },
                                ],
                              },
                            });
                            setRmTitle('');
                            setRmSummary('');
                          }}
                          className="px-3 py-1.5 rounded bg-[#0052FF] text-white font-semibold shrink-0"
                        >
                          Add Phase
                        </button>
                      </div>
                    </section>
                  </div>

                  {/* 1-Click GitHub Direct-Commit Publisher */}
                  <form
                    onSubmit={handleGithubDirectCommit}
                    className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                          <GitCommitHorizontal className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
                          <span>1-Click GitHub Direct-Commit Publisher</span>
                        </h3>
                        <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                          Commits the live configuration directly to <code className="text-slate-700 dark:text-slate-200">src/data/masterConfig.json</code> via GitHub Contents API. Your PAT is held strictly in volatile memory and never saved to browser storage.
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input required value={ghOwner} onChange={(e) => setGhOwner(e.target.value)} placeholder="GitHub Owner / Org" className={INPUT_CLS} />
                      <input required value={ghRepo} onChange={(e) => setGhRepo(e.target.value)} placeholder="Repository Name" className={INPUT_CLS} />
                      <input required value={ghBranch} onChange={(e) => setGhBranch(e.target.value)} placeholder="Branch (main)" className={INPUT_CLS} />
                      <input required value={ghPath} onChange={(e) => setGhPath(e.target.value)} placeholder="src/data/masterConfig.json" className={`font-mono ${INPUT_CLS}`} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        required
                        type="password"
                        value={ghToken}
                        onChange={(e) => setGhToken(e.target.value)}
                        placeholder="Fine-grained GitHub PAT (Contents: Read & Write — memory only)"
                        className={`font-mono ${INPUT_CLS}`}
                      />
                      <input
                        value={ghCommitMsg}
                        onChange={(e) => setGhCommitMsg(e.target.value)}
                        placeholder="Commit message"
                        className={INPUT_CLS}
                      />
                    </div>
                    {ghStatus && (
                      <div
                        className={`p-2.5 rounded-lg border text-xs font-medium ${
                          ghStatus.ok
                            ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#10B981]'
                            : 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]'
                        }`}
                      >
                        {ghStatus.msg}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={ghBusy}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 font-semibold text-white disabled:opacity-60"
                    >
                      <GitCommitHorizontal className="w-3.5 h-3.5" />
                      <span>{ghBusy ? 'Committing to GitHub...' : 'Commit masterConfig.json to GitHub'}</span>
                    </button>
                  </form>

                  {/* Master Config JSON Export / Import */}
                  <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          Zero-Cost Global Sync (Export / Import Master Config JSON)
                        </h3>
                        <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                          Changes persist locally immediately. Export or commit JSON to publish globally at $0/month.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleCopyMasterJson}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 font-semibold text-white"
                        >
                          {jsonCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{jsonCopied ? 'Copied JSON' : 'Copy JSON'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadMasterJson}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-slate-300 dark:border-[#1E293B] font-medium text-slate-800 dark:text-slate-200"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download .json</span>
                        </button>
                        <button
                          type="button"
                          onClick={onResetConfig}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-[#EF4444]/40 hover:border-[#EF4444] font-medium text-[#EF4444]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset Defaults</span>
                        </button>
                      </div>
                    </div>

                    <pre className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-[11px] text-slate-700 dark:text-slate-300 overflow-x-auto max-h-44">
                      {masterJsonString}
                    </pre>

                    <div className="pt-2 border-t border-slate-200 dark:border-[#1E293B] space-y-2">
                      <div className="font-semibold text-slate-900 dark:text-white">Import Master Config JSON</div>
                      <textarea
                        rows={3}
                        value={jsonImportText}
                        onChange={(e) => setJsonImportText(e.target.value)}
                        placeholder="Paste exported MasterConfig JSON here..."
                        className={`w-full font-mono text-[11px] ${INPUT_CLS}`}
                      />
                      {jsonStatus && (
                        <div className="text-xs font-medium text-[#0052FF] dark:text-[#38BDF8]">{jsonStatus}</div>
                      )}
                      <button
                        type="button"
                        onClick={handleApplyImportJson}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#10B981] text-black font-semibold"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Import JSON &amp; Apply</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
