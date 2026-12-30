import type { ArticleSourceConfig } from './articles';

export type ThemeMode = 'light' | 'dark';

export type EvidenceStatus =
  | 'Verified'
  | 'Estimated'
  | 'Disputed'
  | 'Unavailable';

export type LegacyEvidenceStatus =
  | 'Official Source'
  | 'Third-Party Verified'
  | 'Conflicting Data'
  | 'Unverified';

export type AnyEvidenceStatus = EvidenceStatus | LegacyEvidenceStatus;

export type ModuleId =
  | 'intelligence'
  | 'market'
  | 'binance'
  | 'projects'
  | 'ecosystems'
  | 'network'
  | 'global-markets'
  | 'defi'
  | 'security'
  | 'alpha'
  | 'profiler'
  | 'swap'
  | 'launchpads'
  | 'exchanges'
  | 'news'
  | 'articles'
  | 'events'
  | 'points'
  | 'fundraising'
  | 'vcs'
  | 'tools'
  | 'company';

export type ChainKey =
  | 'all'
  | 'base'
  | 'ethereum'
  | 'solana'
  | 'arbitrum'
  | 'optimism'
  | 'polygon'
  | 'bnb'
  | 'avalanche'
  | 'sui'
  | 'aptos'
  | 'ton'
  | 'tron'
  | 'near'
  | 'cosmos'
  | 'polkadot'
  | 'linea'
  | 'scroll'
  | 'zksync'
  | 'blast'
  | 'mantle'
  | 'starknet'
  | 'sei'
  | 'injective'
  | 'celestia'
  | 'monad'
  | 'berachain'
  | 'sonic'
  | 'fantom'
  | 'cronos'
  | 'celo';

export type SpecificChainKey = Exclude<ChainKey, 'all'>;

export type SecurityChainKey =
  | 'base'
  | 'ethereum'
  | 'solana'
  | 'arbitrum'
  | 'optimism'
  | 'polygon'
  | 'bnb'
  | 'avalanche'
  | 'linea'
  | 'scroll'
  | 'blast'
  | 'mantle';

export type BlockscoutChainKey =
  | 'base'
  | 'ethereum'
  | 'arbitrum'
  | 'optimism'
  | 'polygon'
  | 'bnb'
  | 'linea'
  | 'scroll';

export interface ChainConfig {
  key: ChainKey;
  name: string;
  shortName: string;
  isPrimary?: boolean;
  isEvm: boolean;
  evmChainId?: number;
  lifiChainId?: number;
  nativeSymbol: string;
  rpcUrl?: string;
  dexScreenerId?: string;
  llamaName?: string;
  blockscoutApiBase?: string;
  explorerUrl?: string;
  goPlusSupported?: boolean;
}

export interface GasMatrixEntry {
  chainKey: SpecificChainKey;
  name: string;
  nativeSymbol: string;
  gwei: number;
  transferUsd: number;
  isLive: boolean;
}

export type AlphaSubTab = 'airdrops' | 'launchpads' | 'unlocks' | 'grants';

export type DataSourceStatus = 'live' | 'cached' | 'loading';

export type DataProvenanceState = 'live' | 'cached' | 'fallback' | 'unavailable';

export interface DataProvenance {
  state: DataProvenanceState;
  sourceName: string;
  lastObserved: string;
  lastFetched: string;
  note?: string;
}

export type VerificationStatus = 'verified' | 'source_reported' | 'estimated' | 'disputed' | 'unverified';

export type DataQualityStatus = 'optimal' | 'good' | 'stale' | 'degraded' | 'unavailable';

export interface StandardizedIntelRecord<T = unknown> {
  entity_key: string;
  source_name: string;
  source_url: string;
  collected_at: string;
  updated_at: string;
  verification_status: VerificationStatus;
  confidence_score: number;
  data_quality_status: DataQualityStatus;
  payload: T;
}

export interface AnomalyEvent {
  id: string;
  kind: 'price_dispersion' | 'stablecoin_depeg' | 'volume_spike' | 'feed_overlap' | 'rate_limit';
  severity: 'info' | 'warning' | 'critical';
  entity: string;
  summary: string;
  sourceName: string;
  sourceUrl?: string;
  detectedAt: string;
  metricValue?: string;
}

export interface FailedIngestionTask {
  sourceId: string;
  sourceName: string;
  endpointUrl: string;
  attempts: number;
  lastError: string;
  nextRetryAt: string;
  lastFailedAt: string;
}

export interface DataHealthLog {
  sourceId: string;
  canonicalSourceId?: string;
  sourceName: string;
  endpointUrl: string;
  status: DataProvenanceState;
  lastFetched: string;
  lastObserved: string;
  recordCount?: number;
  errorDetail?: string;
  latencyMs?: number;
  httpStatus?: number;
  confidenceScore?: number;
  dataQualityStatus?: DataQualityStatus;
  duplicatesRemoved?: number;
  isReferenceOnly?: boolean;
  overlapNote?: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export interface FearGreedData {
  value: number;
  classification: string;
  timestamp: string;
  isFallback?: boolean;
  provenance?: DataProvenance;
}

export interface GlobalMarketStats {
  totalMarketCapUsd: number;
  totalVolume24hUsd: number;
  btcDominance: number;
  marketCapChange24h: number;
  isFallback?: boolean;
  provenance?: DataProvenance;
}

export interface CoinMarketItem {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  market_cap: number;
  market_cap_rank: number;
  total_volume: number;
  price_change_percentage_24h: number;
  circulating_supply?: number;
  total_supply?: number | null;
  max_supply?: number | null;
  fully_diluted_valuation?: number | null;
  sparkline_in_7d?: { price: number[] };
  last_updated?: string;
  chains?: SpecificChainKey[];
}

export interface DexPairItem {
  chainId: string;
  dexId: string;
  url: string;
  pairAddress: string;
  baseToken: {
    address: string;
    name: string;
    symbol: string;
  };
  quoteToken: {
    address: string;
    name: string;
    symbol: string;
  };
  priceUsd: string;
  priceChange: {
    h24: number;
  };
  liquidity: {
    usd: number;
  };
  volume: {
    h24: number;
  };
}

export interface StablecoinAsset {
  id: string;
  name: string;
  symbol: string;
  pegType: string;
  pegMechanism: string;
  price: number;
  circulatingUsd: number;
  change24hPct: number;
  chainsCount: number;
}

export interface RwaAssetItem {
  id: string;
  name: string;
  issuer: string;
  assetClass: 'US Treasuries' | 'Private Credit' | 'Real Estate' | 'Commodities' | 'Equities';
  chains: string[];
  tvlUsd: number;
  apyLabel: string;
  tokenTicker: string;
  evidenceStatus: AnyEvidenceStatus;
  sourceUrl: string;
  lastChecked: string;
}

export type OnChainStockIssuer =
  | 'Coinbase'
  | 'Binance / bStocks'
  | 'Robinhood'
  | 'Ondo / xStocks'
  | 'Unverified / Other';

export interface OnChainStockItem {
  id: string;
  symbol: string;
  name: string;
  image: string;
  underlyingTicker: string;
  companyName: string;
  issuerPlatform: OnChainStockIssuer;
  issuerAttributionStatus?: 'name_inferred' | 'unverified';
  blockchainLabel?: string;
  contractAddress?: string;
  priceUsd: number;
  change24hPct: number;
  marketCapUsd: number;
  marketCapRank: number | null;
  volume24hUsd: number;
  sparkline7d: number[];
  lastUpdated: string;
  buyUrls: {
    coinbase?: string;
    binance?: string;
    robinhood?: string;
    kraken?: string;
    primary: string;
    primaryLabel: string;
  };
  coingeckoUrl: string;
}

export interface VcRaiseItem {
  id?: string;
  name: string;
  date: number; // unix seconds
  amount: number | null; // USD millions, null = Undisclosed
  valuation?: string;
  round: string;
  category: string;
  leadInvestors: string[];
  chains: string[];
  dataReference?: string;
  sourceUrl?: string;
  source?: string;
  evidenceStatus?: AnyEvidenceStatus;
  lastChecked?: string;
  isFeatured?: boolean;
}

export interface DefiProtocol {
  id: string;
  name: string;
  symbol: string;
  category: string;
  chains: string[];
  tvl: number;
  change_1d: number | null;
  change_7d: number | null;
  url: string;
  slug?: string;
}

export interface DefiFeesProtocolItem {
  name: string;
  displayName?: string;
  category?: string;
  total24h: number | null;
  total7d: number | null;
  total30d?: number | null;
  revenue24h?: number | null;
  chains?: string[];
}

export interface DefiYieldPool {
  pool: string;
  chain: string;
  project: string;
  symbol: string;
  tvlUsd: number;
  apy: number;
  apyBase: number | null;
  apyReward: number | null;
  stablecoin: boolean;
  ilRisk: string;
  exposure: string;
}

export interface ChainTvlItem {
  name: string;
  tokenSymbol: string | null;
  tvl: number;
  cmcId?: string | null;
}

export interface SolanaSecurityExtras {
  freezeAuthorityActive: boolean;
  mintAuthorityActive: boolean;
  mutableMetadata: boolean;
  top10HolderPercent: number;
  nonClosableAccount: boolean;
}

export interface TokenSecurityReport {
  chainKey: SpecificChainKey;
  address: string;
  tokenName: string;
  tokenSymbol: string;
  riskScore: number;
  isHoneypot: boolean;
  buyTax: number;
  sellTax: number;
  isOpenSource: boolean;
  isMintable: boolean;
  isProxy: boolean;
  cannotSellAll: boolean;
  ownerCanChangeBalance: boolean;
  liquidityUsd: number;
  holderCount: number;
  priceUsd: number;
  dexUrl: string;
  pairAddress: string;
  solanaExtras?: SolanaSecurityExtras;
  isFallback?: boolean;
  evidenceStatus?: AnyEvidenceStatus;
  lastChecked?: string;
  provenance?: DataProvenance;
}

export interface AirdropTask {
  id: string;
  label: string;
  actionUrl?: string;
}

export type CampaignType =
  | 'Testnet'
  | 'Points Campaign'
  | 'Social Quest'
  | 'Mainnet Activity'
  | 'Retroactive Airdrop';

export interface AirdropOpportunity {
  id: string;
  name: string;
  category: string;
  campaignType?: CampaignType;
  questPlatform?: string;
  ecosystem: SpecificChainKey;
  ecosystemLabel: string;
  estimatedCost: string;
  rewardPotential: string;
  status: 'Active' | 'Testnet' | 'Mainnet';
  description: string;
  sourceUrl?: string;
  tasks: AirdropTask[];
  evidenceStatus?: AnyEvidenceStatus;
  lastChecked?: string;
  isFeatured?: boolean;
}

export interface ProofOfActivityReceipt {
  id: string;
  airdropId: string;
  airdropName: string;
  address: string;
  message: string;
  signature: string;
  timestamp: string;
  completedTasksCount: number;
}

export interface TokenUnlockEvent {
  id: string;
  token: string;
  name: string;
  chain: SpecificChainKey;
  unlockDate: string;
  daysUntil: number;
  unlockValueUsd: number;
  percentOfSupply: number;
  allocationType: string;
  sourceUrl?: string;
  evidenceStatus?: AnyEvidenceStatus;
  lastChecked?: string;
  isFeatured?: boolean;
}

export interface Web3Grant {
  id: string;
  program: string;
  organization: string;
  chain: SpecificChainKey;
  poolSize: string;
  equityFree: boolean;
  deadline: string;
  focus: string;
  applyUrl: string;
  evidenceStatus?: AnyEvidenceStatus;
  lastChecked?: string;
  isFeatured?: boolean;
}

export interface SnapshotProposal {
  id: string;
  title: string;
  state: string;
  start: number;
  end: number;
  choices: string[];
  scores: number[];
  scores_total: number;
  space: {
    id: string;
    name: string;
  };
  chainTag: SpecificChainKey;
  link: string;
}

export interface BlockscoutTokenBalance {
  token: {
    address?: string;
    address_hash?: string;
    name: string;
    symbol: string;
    decimals: string;
    exchange_rate: string | null;
  };
  value: string;
}

export interface BlockscoutTransaction {
  hash: string;
  timestamp: string;
  from: {
    hash: string;
  };
  to: {
    hash: string;
  } | null;
  value: string;
  status: 'ok' | 'error' | string;
  method: string | null;
  tx_types: string[];
}

export interface WalletProfileData {
  chainKey: SpecificChainKey;
  address: string;
  nativeBalance: number;
  nativeSymbol: string;
  txCount: number;
  tokenCount: number;
  isContract: boolean;
  tokens: BlockscoutTokenBalance[];
  transactions: BlockscoutTransaction[];
  activityScore: number;
  scoreBreakdown: {
    txScore: number;
    tokenDiversityScore: number;
    holdingScore: number;
  };
  isFallback?: boolean;
  dataUnavailable?: boolean;
  errorMessage?: string;
  provenance?: DataProvenance;
}

export interface SolanaTxSignature {
  signature: string;
  slot: number;
  err: unknown;
  blockTime: number | null;
  confirmationStatus?: string;
}

export interface SolanaWalletProfile {
  address: string;
  solBalance: number;
  signatures: SolanaTxSignature[];
  isFallback?: boolean;
  dataUnavailable?: boolean;
  errorMessage?: string;
  provenance?: DataProvenance;
}

export interface ResolvedIdentity {
  name: string;
  address: string | null;
  avatar?: string | null;
  source: string;
  isFallback?: boolean;
}

export interface SwapTokenOption {
  symbol: string;
  name: string;
  address: string;
  decimals: number;
  priceUsd: number;
  chainKey: SpecificChainKey;
  isCustom?: boolean;
}

export interface VerifiedRouterItem {
  id: string;
  name: string;
  category: 'DEX Aggregator' | 'Native DEX' | 'Cross-Chain Bridge';
  supportedChains: string[];
  securityTier: string;
  keyAdvantage: string;
  officialUrl: string;
  auditSourceUrl?: string;
  evidenceStatus: AnyEvidenceStatus;
  isFeatured?: boolean;
}

export interface ProjectEvidenceSource {
  label: string;
  url: string;
  status: AnyEvidenceStatus;
  lastChecked: string;
}

export interface ProjectProfile {
  id: string;
  slug: string;
  name: string;
  ticker: string;
  category: string;
  tagline: string;
  overview: string;
  websiteUrl: string;
  xUrl: string;
  docsUrl: string;
  explorerUrl: string;
  githubRepo?: string;
  chains: string[];
  foundersOrTeam: string[];
  fundingTotalLabel: string;
  valuationLabel: string;
  leadInvestors: string[];
  tokenomics: {
    circulatingSupply: string;
    totalSupply: string;
    fdvLabel: string;
    vestingSummary: string;
  };
  productStatus: 'Mainnet' | 'Testnet' | 'Beta' | 'Research';
  activeCampaignsOrGrants: string[];
  securityAudits: string[];
  governanceUrl: string;
  evidenceSources: ProjectEvidenceSource[];
  primaryEvidenceStatus: AnyEvidenceStatus;
  lastChecked: string;
  isFeatured?: boolean;
}

export interface EcosystemProfile {
  key: SpecificChainKey;
  name: string;
  category: 'Layer-1' | 'Layer-2 Rollup' | 'Modular / AppChain';
  consensusOrStack: string;
  nativeToken: string;
  bridgeUrl: string;
  explorerUrl: string;
  docsUrl: string;
  grantsProgram: string;
  topProtocols: string[];
  summary: string;
  evidenceStatus: AnyEvidenceStatus;
}

export interface SubmissionQueueItem {
  id: string;
  kind:
    | 'New Project'
    | 'Funding Correction'
    | 'Tokenomics Update'
    | 'Bug / Broken Link'
    | 'Bug Report'
    | 'Feature Request'
    | 'Pilot Suggestion';
  projectName: string;
  submitterEmail?: string;
  sourceUrl: string;
  details: string;
  submittedAt: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface WalletState {
  address: string | null;
  isConnected: boolean;
  isDemo: boolean;
  chainId: number | null;
  ethBalance: number | null;
  isConnecting: boolean;
  error: string | null;
}

export interface SponsorSubmission {
  id: string;
  projectName: string;
  listingType: 'Sponsored Banner' | 'Airdrop Campaign' | 'Grant Listing';
  contactEmail: string;
  websiteUrl: string;
  txHash: string;
  tier: string;
  notes: string;
  submittedAt: string;
}

export interface IdoSaleItem {
  id: string;
  projectName: string;
  ticker: string;
  saleType: 'IDO' | 'ICO' | 'IEO';
  launchpad: string;
  tokenPrice: string;
  fundraisingGoal: string;
  chain: SpecificChainKey;
  status: 'Upcoming' | 'Live' | 'Ended';
  startDate: string;
  endDate: string;
  kycStatus: 'KYC Required' | 'Whitelist Only' | 'Permissionless';
  saleUrl: string;
  sourceUrl?: string;
  evidenceStatus?: AnyEvidenceStatus;
  lastChecked?: string;
  isFeatured?: boolean;
}

export interface CexExchangeItem {
  id: string;
  name: string;
  trust_score: number;
  trust_score_rank: number;
  trade_volume_24h_btc: number;
  year_established: number | null;
  country: string | null;
  url: string;
  image?: string;
}

export interface DerivativesExchangeItem {
  id: string;
  name: string;
  open_interest_btc: number | null;
  trade_volume_24h_btc: string | number;
  number_of_perpetual_pairs: number;
  number_of_futures_pairs: number;
  image?: string;
  year_established: number | null;
  country: string | null;
  url: string;
}

export interface DefiHackItem {
  date: number;
  name: string;
  classification: string;
  technique: string;
  amount: number | null;
  chain: string[];
  bridgeHack: boolean;
  targetType: string;
  source: string;
  returnedFunds: number | null;
  description?: string;
}

export interface DexOverviewItem {
  name: string;
  displayName?: string;
  total24h: number;
  change_1d: number | null;
  chains: string[];
  url?: string;
}

export interface TrendingCoinItem {
  id: string;
  name: string;
  symbol: string;
  marketCapRank: number | null;
  priceUsd: number | null;
  change24hPct: number | null;
  url: string;
}

export interface BitcoinMempoolStats {
  blockHeight: number;
  fastestFeeSatVb: number;
  halfHourFeeSatVb: number;
  hourFeeSatVb: number;
  economyFeeSatVb: number;
  isLive: boolean;
  fetchedAt: string;
}

export interface SolanaPerfStats {
  slot: number;
  tps: number;
  samplePeriodSecs: number;
  isLive: boolean;
  fetchedAt: string;
}

export interface StablecoinChainSupplyItem {
  name: string;
  totalCirculatingUsd: number;
  tokenSymbol?: string;
}

export interface DexAggregatorOverviewItem {
  name: string;
  displayName?: string;
  total24h: number;
  change_1d: number | null;
  chains: string[];
  slug?: string;
}

export interface LifiRoutingSummary {
  chainsCount: number;
  bridgesCount: number;
  exchangesCount: number;
  sampleBridgeNames: string[];
  sampleExchangeNames: string[];
  isLive: boolean;
  fetchedAt: string;
}

export interface LaunchpadSpotBenchmark {
  symbol: string;
  baseAsset: string;
  lastPrice: number;
  priceChangePercent: number;
  quoteVolume: number;
  tradeUrl: string;
}

export interface CryptoNewsItem {
  id: string;
  title: string;
  url: string;
  source: string;
  published_on: number;
  categories: string;
  body: string;
}

export interface Web3EventItem {
  id: string;
  name: string;
  dateRange: string;
  location: string;
  eventType: 'Conference' | 'Hackathon' | 'Meetup';
  chain: ChainKey;
  prizeOrTicket: string;
  description: string;
  url: string;
  isFeatured?: boolean;
}

export interface DataSourceAttribution {
  id: string;
  name: string;
  category: string;
  description: string;
  domain: string;
  url: string;
  endpointUrl: string;
}

export interface SponsorTierConfig {
  id: string;
  label: string;
  priceUsdc: string;
}

export interface TeamMember {
  name: string;
  role: string;
  bio: string;
}

export interface RoadmapMilestone {
  quarter: string;
  title: string;
  status: 'Completed' | 'In Progress' | 'Planned';
  summary: string;
}

export interface SocialLinksConfig {
  xUrl: string;
  telegramUrl: string;
  linkedinUrl: string;
}

export interface ProMembershipState {
  isPro: boolean;
  tierLabel: string;
  unlockedVia: 'key' | 'txhash' | 'admin' | null;
  credential: string | null;
  unlockedAt: string | null;
}

export type ArticleCategory =
  | 'Beginner Guides'
  | 'Crypto Education'
  | 'DeFi & Yield Playbooks'
  | 'Security & Anti-Scam'
  | 'Tokenomics & Venture Research'
  | 'AI + Web3 Convergence'
  | 'Macro & Finance';

export interface ResearchArticle {
  id: string;
  title: string;
  category: ArticleCategory;
  summary: string;
  body: string;
  keyTakeaways: string[];
  author: string;
  readingTimeMin: number;
  publishedAt: string;
  chainTag?: ChainKey;
  sourceUrl?: string;
  sourceName?: string;
  isLiveFeed?: boolean;
  isFeatured?: boolean;
}

export interface FeaturedCatalogItem {
  id: string;
  kind: 'token' | 'pair' | 'tool';
  title: string;
  subtitle: string;
  chain: ChainKey;
  metricLabel: string;
  sourceUrl: string;
  description?: string;
  isFeatured?: boolean;
}

export interface NewsFeedSource {
  id: string;
  name: string;
  rssUrl: string;
  siteUrl: string;
  enabled: boolean;
}

export interface VcInvestorProfile {
  id: string;
  name: string;
  tier: 'Tier-1' | 'Ecosystem Fund';
  hqRegion: string;
  aumOrFocus: string;
  primarySectors: string[];
  notablePortfolio: string[];
  recentInvestmentCount: number;
  websiteUrl: string;
  xUrl: string;
  sourceUrl: string;
  description?: string;
  isFeatured?: boolean;
}

export interface LaunchpadPlatformItem {
  id: string;
  name: string;
  category: 'LBP / Permissionless' | 'CEX Launchpad' | 'Curated IDO' | 'Compliance / ICO';
  supportedChains: string[];
  avgRoiOrTierModel: string;
  kycRequirement: 'KYC Required' | 'Permissionless' | 'Exchange KYC';
  tokenRequirement: string;
  sourceUrl: string;
  analyticsUrl: string;
  description?: string;
  isFeatured?: boolean;
}

export interface MasterConfig {
  banner: {
    enabled: boolean;
    text: string;
    ctaLabel: string;
    ctaUrl: string;
  };
  monetization: {
    feeRecipientWallet: string;
    adminWallets: string[];
    integratorId: string;
    defaultFeeBps: number;
    proFiatPaymentUrl: string;
    proPriceLabel: string;
    proAnnualPriceLabel: string;
    proPricingNote: string;
    proActivationKey: string;
    cexAffiliateUrl: string;
    hardwareWalletUrl: string;
    fiatOnRampUrl: string;
    approvalRevokerUrl: string;
    sponsorTiers: SponsorTierConfig[];
  };
  socialLinks: SocialLinksConfig;
  companyProfile: {
    name: string;
    tagline: string;
    mission: string;
    vision: string;
    securityStatement: string;
    contactEmail: string;
    team: TeamMember[];
    roadmap: RoadmapMilestone[];
  };
  sources: DataSourceAttribution[];
  airdrops: AirdropOpportunity[];
  idoSales: IdoSaleItem[];
  launchpadPlatforms: LaunchpadPlatformItem[];
  customRaises: VcRaiseItem[];
  vcInvestors: VcInvestorProfile[];
  grants: Web3Grant[];
  events: Web3EventItem[];
  tokenUnlocks: TokenUnlockEvent[];
  articles: ResearchArticle[];
  articleSources?: ArticleSourceConfig[];
  featuredItems: FeaturedCatalogItem[];
  newsFeeds: NewsFeedSource[];
  researchFeeds: NewsFeedSource[];
  customNews: CryptoNewsItem[];
  verifiedRouters: VerifiedRouterItem[];
  rwaAssets: RwaAssetItem[];
  unifiedProjects: ProjectProfile[];
}
