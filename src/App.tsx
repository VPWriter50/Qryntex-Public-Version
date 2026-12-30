import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminCenter, type AdminSection } from './components/AdminCenter';
import { AuthModal } from './components/AuthModal';
import { CommandPalette } from './components/CommandPalette';
import { CompanySourcesPage } from './components/CompanySourcesPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ContactModal } from './components/ContactModal';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { LegalModal, type LegalTab } from './components/LegalModal';
import { PilotFeedbackModal } from './components/PilotFeedbackModal';
import { ProjectProfileDrawer } from './components/ProjectProfileDrawer';
import { ProModal } from './components/ProModal';
import { injectQryntexFavicon } from './components/QryntexLogo';
import { ShareModal } from './components/ShareModal';
import { Sidebar } from './components/Sidebar';
import { SponsorModal } from './components/SponsorModal';
import { SubmitCorrectionModal } from './components/SubmitCorrectionModal';
import { WatchlistDrawer } from './components/WatchlistDrawer';
import { IntelligenceAlertsDrawer } from './components/IntelligenceAlertsDrawer';
import { evaluateAlertRules, getReadAlertIds } from './services/alertRules';
import {
  evaluatePriceTargets,
  getBrowserNotifEnabled,
  getFavoriteCoinIds,
  getPriceTargets,
  toggleFavoriteCoin,
} from './services/retentionStore';
import { AlphaHub } from './components/modules/AlphaHub';
import { ArticlesAcademy } from './components/modules/ArticlesAcademy';
import { DefiExplorer } from './components/modules/DefiExplorer';
import { DeveloperTools } from './components/modules/DeveloperTools';
import { EcosystemsHub } from './components/modules/EcosystemsHub';
import { EventsCalendar } from './components/modules/EventsCalendar';
import { ExchangesLeaderboard } from './components/modules/ExchangesLeaderboard';
import { FundraisingHub } from './components/modules/FundraisingHub';
import { IntelligenceOS } from './components/modules/IntelligenceOS';
import { LaunchpadsTracker } from './components/modules/LaunchpadsTracker';
import { MarketPulse, type MarketSubTab } from './components/modules/MarketPulse';
import { NewsAggregator } from './components/modules/NewsAggregator';
import { PointsProgramme } from './components/modules/PointsProgramme';
import { ProjectsDirectory } from './components/modules/ProjectsDirectory';
import { QryntexNetwork } from './components/modules/QryntexNetwork';
import { GlobalMarkets } from './components/modules/GlobalMarkets';
import { SecurityScanner } from './components/modules/SecurityScanner';
import { SwapTerminal } from './components/modules/SwapTerminal';
import { VcDirectory } from './components/modules/VcDirectory';
import { WalletProfiler } from './components/modules/WalletProfiler';
import {
  FALLBACK_CHAIN_TVLS,
  FALLBACK_COINS,
  FALLBACK_DEX_PAIRS,
  FALLBACK_FEAR_GREED,
  FALLBACK_GAS_MATRIX,
  FALLBACK_GLOBAL_MARKET,
  FALLBACK_PROTOCOLS,
  FALLBACK_SNAPSHOT_PROPOSALS,
  FALLBACK_STABLECOINS,
  FALLBACK_VC_RAISES,
  FALLBACK_YIELDS,
  REFERENCE_TOKEN_PRICES,
} from './data/fallbackData';
import { INSTITUTIONAL_VC_RAISES } from './data/institutionalData';
import {
  DEFAULT_MASTER_CONFIG,
  FALLBACK_CEX_EXCHANGES,
  FALLBACK_CRYPTO_NEWS,
  FALLBACK_DEX_OVERVIEW,
  SHOW_PRO_PUBLIC,
} from './data/masterConfig';
import { useWallet } from './hooks/useWallet';
import {
  fetchBinanceLaunchpadBenchmarks,
  fetchBitcoinMempoolStats,
  fetchCexExchanges,
  fetchChainTvls,
  fetchClankerLaunches,
  fetchCoinbaseLobstarPair,
  fetchCoinPaprikaGlobal,
  fetchCryptoNews,
  fetchDefiFeesOverview,
  fetchDefiHacks,
  fetchDefiProtocols,
  fetchDefiYields,
  fetchDerivativesExchanges,
  fetchDexAggregatorsOverview,
  fetchDexOverview,
  fetchDexPairsByChain,
  fetchDexProtocolSuite,
  fetchFearAndGreed,
  fetchFourMemePairs,
  fetchGlobalMarketData,
  fetchLifiLiveRoutingSummary,
  fetchLiveBaseTokenPrices,
  fetchLiveLaunchpadEcosystemTokens,
  fetchLiveTokenLaunchNotices,
  fetchLiveWeb3EventsFeed,
  fetchMultiChainGasMatrix,
  fetchOnChainStocks,
  fetchPumpFunPools,
  fetchRpcInfraStatus,
  fetchSnapshotProposals,
  fetchSolanaNetworkPerf,
  fetchStablecoinChainLiquidity,
  fetchStablecoins,
  fetchTopCoins,
  fetchTrendingTokens,
  fetchVcRaises,
  getHealthLogs,
} from './services/api';
import { detectStablecoinDepegAnomalies, getCanonicalHealthMap } from './services/healthRegistry';
import { fetchMultiExchangeAssetMatrix } from './services/multiExchange';
import type { SpotVenueId } from './types/venueTerminals';
import { fetchIntelligenceFeeds } from './utils/newsEngine';
import type {
  CexExchangeItem,
  ChainKey,
  ChainTvlItem,
  CoinMarketItem,
  CryptoNewsItem,
  DataSourceStatus,
  DefiProtocol,
  DefiYieldPool,
  DexOverviewItem,
  DexPairItem,
  FearGreedData,
  GasMatrixEntry,
  GlobalMarketStats,
  MasterConfig,
  ModuleId,
  ProMembershipState,
  ProjectProfile,
  SnapshotProposal,
  SpecificChainKey,
  StablecoinAsset,
  ThemeMode,
  UserAccount,
  VcRaiseItem,
} from './types';
import {
  buildShareUrl,
  isValidChainKey,
  isValidModuleId,
  MODULE_SEO_META,
} from './utils/share';
import {
  loadActiveUserAccount,
  loadMasterConfig,
  loadProStatus,
  loadThemeMode,
  saveMasterConfig,
  saveProStatus,
  saveThemeMode,
} from './utils/storage';

function readInitialUrlParams() {
  try {
    const params = new URLSearchParams(window.location.search);
    const modParam = params.get('module');
    const chainParam = params.get('chain');
    const projectParam = params.get('project');
    const addressParam = params.get('address');
    const qParam = params.get('q');
    const resolvedModule: ModuleId =
      modParam === 'binance'
        ? 'market'
        : isValidModuleId(modParam)
        ? modParam
        : qParam
        ? 'intelligence'
        : 'market';
    const initialMarketSubTab: MarketSubTab | null =
      modParam === 'binance' ? 'spot-terminal' : null;

    return {
      module: resolvedModule,
      initialMarketSubTab,
      chain: isValidChainKey(chainParam) ? chainParam : ('all' as ChainKey),
      project: projectParam?.trim() || null,
      address: addressParam?.trim() || null,
      q: qParam?.trim() || null,
    };
  } catch {
    return {
      module: 'market' as ModuleId,
      initialMarketSubTab: null,
      chain: 'all' as ChainKey,
      project: null,
      address: null,
      q: null,
    };
  }
}

export default function App() {
  const [initialUrl] = useState(readInitialUrlParams);
  const [activeModule, setActiveModule] = useState<ModuleId>(initialUrl.module);
  const [initialIntelQuestion, setInitialIntelQuestion] = useState<string | null>(initialUrl.q);
  const [marketSubTabRequest, setMarketSubTabRequest] = useState<{
    tab: MarketSubTab;
    symbol?: string;
    seq: number;
  } | null>(() =>
    initialUrl.initialMarketSubTab
      ? { tab: initialUrl.initialMarketSubTab, symbol: 'BTCUSDT', seq: 1 }
      : null
  );
  const [selectedChain, setSelectedChain] = useState<ChainKey>(initialUrl.chain);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [theme, setTheme] = useState<ThemeMode>(() => loadThemeMode());
  const [userAccount, setUserAccount] = useState<UserAccount | null>(() =>
    loadActiveUserAccount()
  );

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [sponsorModalOpen, setSponsorModalOpen] = useState(false);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareModalTab, setShareModalTab] = useState<'share' | 'launch'>('share');
  const [legalModalTab, setLegalModalTab] = useState<LegalTab | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminInitialSection, setAdminInitialSection] = useState<AdminSection>('overview');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alertsTab, setAlertsTab] = useState<'inbox' | 'targets' | 'rules'>('inbox');
  const [alertTargetCoinId, setAlertTargetCoinId] = useState<string | null>(null);
  const [alertsTick, setAlertsTick] = useState(0);
  const [favoriteCoinIds, setFavoriteCoinIds] = useState<string[]>(() => getFavoriteCoinIds());
  const [scrollToSourcesSignal, setScrollToSourcesSignal] = useState(0);
  const [scrollToSqrynmSignal, setScrollToSqrynmSignal] = useState(0);

  const [masterConfig, setMasterConfig] = useState<MasterConfig>(() =>
    loadMasterConfig()
  );
  const [selectedProject, setSelectedProject] = useState<ProjectProfile | null>(() => {
    if (!initialUrl.project) return null;
    const key = initialUrl.project.toLowerCase();
    return (
      loadMasterConfig().unifiedProjects.find(
        (p) => p.slug.toLowerCase() === key || p.id.toLowerCase() === key
      ) || null
    );
  });
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitInitialProject, setSubmitInitialProject] = useState('');
  const [proState, setProState] = useState<ProMembershipState>(() =>
    loadProStatus()
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveThemeMode(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const handleOpenSubmitCorrection = useCallback((projectName = '') => {
    setSubmitInitialProject(projectName);
    setSubmitModalOpen(true);
  }, []);

  const handleActivatePro = useCallback((next: ProMembershipState) => {
    setProState(next);
    saveProStatus(next);
  }, []);

  const handleUpdateMasterConfig = useCallback((next: MasterConfig) => {
    setMasterConfig(next);
    saveMasterConfig(next);
  }, []);

  const handleResetMasterConfig = useCallback(() => {
    setMasterConfig(DEFAULT_MASTER_CONFIG);
    saveMasterConfig(DEFAULT_MASTER_CONFIG);
  }, []);

  // Cross-module handoffs (also initialized from URL address deep-link if present)
  const [scanTarget, setScanTarget] = useState<{
    address: string;
    chainKey: SpecificChainKey;
  } | null>(() =>
    initialUrl.module === 'security' && initialUrl.address
      ? {
          address: initialUrl.address,
          chainKey:
            initialUrl.chain !== 'all' ? (initialUrl.chain as SpecificChainKey) : 'ethereum',
        }
      : null
  );
  const [profileTarget, setProfileTarget] = useState<{
    address: string;
    chainKey: SpecificChainKey;
  } | null>(() =>
    initialUrl.module === 'profiler' && initialUrl.address
      ? {
          address: initialUrl.address,
          chainKey:
            initialUrl.chain !== 'all' ? (initialUrl.chain as SpecificChainKey) : 'ethereum',
        }
      : null
  );
  const [vcFilterForFundraising, setVcFilterForFundraising] = useState<string | null>(null);
  const [vcSearchForDirectory, setVcSearchForDirectory] = useState<string | null>(null);

  const {
    wallet,
    hasBrowserProvider,
    connectBrowserWallet,
    connectDemoWallet,
    disconnectWallet,
    signProofMessage,
    signAdminChallenge,
  } = useWallet();

  // Live API states with resilient fallback defaults
  const [fearGreed, setFearGreed] = useState<FearGreedData>(FALLBACK_FEAR_GREED);
  const [gasMatrix, setGasMatrix] = useState<GasMatrixEntry[]>(FALLBACK_GAS_MATRIX);
  const [globalStats, setGlobalStats] = useState<GlobalMarketStats>(FALLBACK_GLOBAL_MARKET);
  const [coins, setCoins] = useState<CoinMarketItem[]>(FALLBACK_COINS);
  const [dexPairs, setDexPairs] = useState<DexPairItem[]>(FALLBACK_DEX_PAIRS);
  const [stablecoins, setStablecoins] = useState<StablecoinAsset[]>(FALLBACK_STABLECOINS);
  const [vcRaises, setVcRaises] = useState<VcRaiseItem[]>(
    INSTITUTIONAL_VC_RAISES.length > 0 ? INSTITUTIONAL_VC_RAISES : FALLBACK_VC_RAISES
  );
  const [protocols, setProtocols] = useState<DefiProtocol[]>(FALLBACK_PROTOCOLS);
  const [yields, setYields] = useState<DefiYieldPool[]>(FALLBACK_YIELDS);
  const [chainTvls, setChainTvls] = useState<ChainTvlItem[]>(FALLBACK_CHAIN_TVLS);
  const [proposals, setProposals] = useState<SnapshotProposal[]>(FALLBACK_SNAPSHOT_PROPOSALS);
  const [cexExchanges, setCexExchanges] = useState<CexExchangeItem[]>(FALLBACK_CEX_EXCHANGES);
  const [dexOverview, setDexOverview] = useState<DexOverviewItem[]>(FALLBACK_DEX_OVERVIEW);
  const [cryptoNews, setCryptoNews] = useState<CryptoNewsItem[]>(FALLBACK_CRYPTO_NEWS);
  const [livePrices, setLivePrices] = useState<Record<string, number>>(() => ({
    ...REFERENCE_TOKEN_PRICES,
  }));

  // Single unified live price map merging direct CoinGecko/Binance spot feed with top-100 coins table
  const unifiedLivePrices = useMemo(() => {
    const merged: Record<string, number> = { ...REFERENCE_TOKEN_PRICES, ...livePrices };
    for (const c of coins) {
      const sym = c.symbol?.toUpperCase();
      if (sym && Number.isFinite(c.current_price) && c.current_price > 0) {
        merged[sym] = c.current_price;
      }
    }
    if (!livePrices.cbBTC && merged.BTC) {
      merged.cbBTC = merged.BTC;
    }
    return merged;
  }, [livePrices, coins]);

  const livePricesRef = useRef(unifiedLivePrices);
  const selectedChainRef = useRef(selectedChain);
  useEffect(() => {
    livePricesRef.current = unifiedLivePrices;
  }, [unifiedLivePrices]);
  useEffect(() => {
    selectedChainRef.current = selectedChain;
  }, [selectedChain]);

  const [marketLoading, setMarketLoading] = useState(true);
  const [defiLoading, setDefiLoading] = useState(true);
  const [proposalsLoading, setProposalsLoading] = useState(true);
  const [exchangesLoading, setExchangesLoading] = useState(true);
  const [newsLoading, setNewsLoading] = useState(true);
  const [liveFeedCount, setLiveFeedCount] = useState(0);
  const [feedStatus, setFeedStatus] = useState<DataSourceStatus>('loading');

  useEffect(() => {
    injectQryntexFavicon();
  }, []);

  // Sync URL query params + document title + SEO meta tags cleanly
  useEffect(() => {
    const seo = MODULE_SEO_META[activeModule];
    const nextTitle = selectedProject
      ? `${selectedProject.name} ($${selectedProject.ticker}) — Qryntex Intelligence`
      : seo.title;
    const nextDesc = selectedProject
      ? `${selectedProject.name}: ${selectedProject.tagline}`
      : seo.description;

    document.title = nextTitle;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', nextDesc);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', nextTitle);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', nextDesc);
    const twTitle = document.querySelector('meta[name="twitter:title"]');
    if (twTitle) twTitle.setAttribute('content', nextTitle);
    const twDesc = document.querySelector('meta[name="twitter:description"]');
    if (twDesc) twDesc.setAttribute('content', nextDesc);

    try {
      const currentSearch = new URLSearchParams(window.location.search);
      const adminFlag = currentSearch.get('admin');
      const nextUrl = buildShareUrl({
        module: activeModule,
        chain: selectedChain,
        projectSlug: selectedProject?.slug,
        address:
          activeModule === 'security'
            ? scanTarget?.address
            : activeModule === 'profiler'
            ? profileTarget?.address
            : undefined,
      });
      const parsed = new URL(nextUrl);
      if (adminFlag === '1') {
        parsed.searchParams.set('admin', '1');
      }
      const relative = parsed.pathname + parsed.search;
      window.history.replaceState(null, '', relative);
      const canonicalEl = document.querySelector('link[rel="canonical"]');
      if (canonicalEl) canonicalEl.setAttribute('href', parsed.toString());
    } catch {
      // Ignore history errors in sandboxed iframes
    }
  }, [activeModule, selectedChain, selectedProject, scanTarget, profileTarget]);

  // Hidden Admin Gate (?admin=1 or Ctrl+Shift+A) + Command Palette (Ctrl/Cmd+K)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('admin') === '1') {
        setAdminOpen(true);
      }
    } catch {
      // Ignore query parse failures
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAdminOpen((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadHeaderTelemetry = useCallback(
    async (
      ethUsd = REFERENCE_TOKEN_PRICES.ETH,
      polUsd = REFERENCE_TOKEN_PRICES.POL,
      bnbUsd = REFERENCE_TOKEN_PRICES.BNB,
      avaxUsd = REFERENCE_TOKEN_PRICES.AVAX
    ) => {
      const [fngRes, gasRes] = await Promise.all([
        fetchFearAndGreed(),
        fetchMultiChainGasMatrix(ethUsd, polUsd, bnbUsd, avaxUsd),
      ]);
      setFearGreed(fngRes.data);
      setGasMatrix(gasRes.data);
      return [fngRes.isLive, gasRes.isLive];
    },
    []
  );

  const loadMarketFeeds = useCallback(async (chain: ChainKey, forceRefresh = false) => {
    setMarketLoading(true);
    const [globalRes, coinsRes, dexRes, stablesRes, raisesRes, pricesRes] =
      await Promise.all([
        fetchGlobalMarketData(forceRefresh),
        fetchTopCoins(),
        fetchDexPairsByChain(chain),
        fetchStablecoins(),
        fetchVcRaises(),
        fetchLiveBaseTokenPrices(),
      ]);
    setGlobalStats(globalRes.data);
    setCoins(coinsRes.data);
    setDexPairs(dexRes.data);
    setStablecoins(stablesRes.data);
    detectStablecoinDepegAnomalies(stablesRes.data);
    setVcRaises(raisesRes.data);
    setLivePrices(pricesRes);
    setMarketLoading(false);
    return [
      globalRes.isLive,
      coinsRes.isLive,
      dexRes.isLive,
      stablesRes.isLive,
      raisesRes.isLive,
    ];
  }, []);

  const loadDefiFeeds = useCallback(async () => {
    setDefiLoading(true);
    const [protoRes, yieldRes, chainTvlRes] = await Promise.all([
      fetchDefiProtocols(),
      fetchDefiYields(),
      fetchChainTvls(),
    ]);
    setProtocols(protoRes.data);
    setYields(yieldRes.data);
    setChainTvls(chainTvlRes.data);
    setDefiLoading(false);
    return [protoRes.isLive, yieldRes.isLive, chainTvlRes.isLive];
  }, []);

  const loadProposalFeeds = useCallback(async () => {
    setProposalsLoading(true);
    const propRes = await fetchSnapshotProposals();
    setProposals(propRes.data);
    setProposalsLoading(false);
    return [propRes.isLive];
  }, []);

  const loadExchangeFeeds = useCallback(async () => {
    setExchangesLoading(true);
    const [cexRes, dexOverRes] = await Promise.all([
      fetchCexExchanges(),
      fetchDexOverview(),
    ]);
    setCexExchanges(cexRes.data);
    setDexOverview(dexOverRes.data);
    setExchangesLoading(false);
    return [cexRes.isLive, dexOverRes.isLive];
  }, []);

  const loadNewsFeeds = useCallback(async () => {
    setNewsLoading(true);
    const newsRes = await fetchCryptoNews(masterConfig.newsFeeds);
    setCryptoNews(newsRes.data);
    setNewsLoading(false);
    return [newsRes.isLive];
  }, [masterConfig.newsFeeds]);

  const syncHealthSummary = useCallback(() => {
    const canonicalLive = Array.from(getCanonicalHealthMap().values()).filter(
      (l) => l.status === 'live'
    ).length;
    const fallbackLive = getHealthLogs().filter((l) => l.status === 'live').length;
    const count = Math.max(canonicalLive, fallbackLive > 0 ? canonicalLive : 0);
    setLiveFeedCount(count);
    setFeedStatus(count > 0 ? 'live' : 'cached');
  }, []);

  const bootstrapAll = useCallback(async () => {
    setFeedStatus('loading');
    const prices = await fetchLiveBaseTokenPrices();
    setLivePrices(prices);

    await Promise.all([
      loadHeaderTelemetry(prices.ETH, prices.POL, prices.BNB, prices.AVAX),
      loadMarketFeeds(selectedChain),
      loadDefiFeeds(),
      loadProposalFeeds(),
      loadExchangeFeeds(),
      loadNewsFeeds(),
    ]);
    syncHealthSummary();

    // Hydrate secondary telemetry & article wires asynchronously so every active feed reports live health cleanly
    void Promise.allSettled([
      fetchMultiExchangeAssetMatrix('BTC'),
      fetchOnChainStocks(),
      fetchBitcoinMempoolStats(),
      fetchSolanaNetworkPerf(),
      fetchCoinPaprikaGlobal(),
      fetchTrendingTokens(),
      fetchLiveLaunchpadEcosystemTokens(),
      fetchLiveTokenLaunchNotices(),
      fetchBinanceLaunchpadBenchmarks(),
      fetchClankerLaunches(),
      fetchPumpFunPools(),
      fetchFourMemePairs(),
      fetchCoinbaseLobstarPair(),
      fetchDexProtocolSuite(),
      fetchRpcInfraStatus(),
      fetchLiveWeb3EventsFeed(),
      fetchDerivativesExchanges(),
      fetchDefiHacks(),
      fetchDefiFeesOverview(),
      fetchStablecoinChainLiquidity(),
      fetchDexAggregatorsOverview(),
      fetchLifiLiveRoutingSummary(),
      fetchIntelligenceFeeds(masterConfig.articleSources ?? [], masterConfig.articles),
    ]).then(() => {
      syncHealthSummary();
    });
  }, [
    loadHeaderTelemetry,
    loadMarketFeeds,
    loadDefiFeeds,
    loadProposalFeeds,
    loadExchangeFeeds,
    loadNewsFeeds,
    syncHealthSummary,
    selectedChain,
    masterConfig.articleSources,
    masterConfig.articles,
  ]);

  useEffect(() => {
    let mounted = true;
    bootstrapAll();

    const gasInterval = window.setInterval(() => {
      if (document.hidden) return;
      const px = livePricesRef.current;
      fetchMultiChainGasMatrix(px.ETH, px.POL, px.BNB, px.AVAX).then((res) => {
        if (mounted) setGasMatrix(res.data);
      });
    }, 30000);

    // Visibility-aware incremental market/health sync every 5 minutes (pauses on hidden tabs)
    const incrementalSyncInterval = window.setInterval(() => {
      if (document.hidden || !mounted) return;
      const px = livePricesRef.current;
      void Promise.allSettled([
        loadHeaderTelemetry(px.ETH, px.POL, px.BNB, px.AVAX),
        loadMarketFeeds(selectedChainRef.current, false),
        fetchMultiExchangeAssetMatrix('BTC'),
      ]).then(() => {
        if (mounted) syncHealthSummary();
      });
    }, 5 * 60 * 1000);

    return () => {
      mounted = false;
      window.clearInterval(gasInterval);
      window.clearInterval(incrementalSyncInterval);
    };
  }, []);

  const handleSelectChain = useCallback((nextChain: ChainKey) => {
    setSelectedChain(nextChain);
    fetchDexPairsByChain(nextChain).then((res) => {
      setDexPairs(res.data);
    });
  }, []);

  const handleScanTokenFromMarket = (address: string, chainKey: SpecificChainKey) => {
    setScanTarget({ address, chainKey });
    setActiveModule('security');
  };

  const handleAskIntelligence = useCallback((question: string) => {
    setInitialIntelQuestion(question);
    setActiveModule('intelligence');
  }, []);

  const handleRequireWallet = () => {
    if (hasBrowserProvider) {
      connectBrowserWallet();
    } else {
      connectDemoWallet();
    }
  };

  const handleOpenSpotTerminal = useCallback((symbol = 'BTCUSDT') => {
    setActiveModule('market');
    setMarketSubTabRequest((prev) => ({
      tab: 'spot-terminal',
      symbol,
      seq: (prev?.seq || 0) + 1,
    }));
  }, []);

  const handleOpenVenueTerminal = useCallback((venueId: SpotVenueId, asset = 'BTC') => {
    setActiveModule('market');
    const tabMap: Record<SpotVenueId, MarketSubTab> = {
      coinbase: 'coinbase-terminal',
      kraken: 'kraken-terminal',
      bybit: 'bybit-terminal',
    };
    setMarketSubTabRequest((prev) => ({
      tab: tabMap[venueId],
      symbol: asset,
      seq: (prev?.seq || 0) + 1,
    }));
  }, []);

  const handleSelectModule = useCallback(
    (nextModule: ModuleId) => {
      if (nextModule === 'binance') {
        handleOpenSpotTerminal('BTCUSDT');
        return;
      }
      setActiveModule(nextModule);
    },
    [handleOpenSpotTerminal]
  );

  const handleOpenDataSources = () => {
    setActiveModule('company');
    setScrollToSourcesSignal((s) => s + 1);
  };

  const handleOpenSqrynm = () => {
    setActiveModule('company');
    setScrollToSqrynmSignal((s) => s + 1);
  };

  const btcPriceUsd =
    unifiedLivePrices.BTC || unifiedLivePrices.cbBTC || REFERENCE_TOKEN_PRICES.BTC;

  const priceTargetsCount = useMemo(() => getPriceTargets().length, [alertsTick]);

  const triggeredAlerts = useMemo(() => {
    const macro = evaluateAlertRules({
      coins,
      protocols,
      stablecoins,
      vcRaises: [...masterConfig.customRaises, ...vcRaises],
      globalStats,
      fearGreed,
    });
    const personal = evaluatePriceTargets(coins, getReadAlertIds());
    return [...personal, ...macro];
  }, [coins, protocols, stablecoins, masterConfig.customRaises, vcRaises, globalStats, fearGreed, alertsTick]);

  const unreadAlertsCount = useMemo(
    () => triggeredAlerts.filter((a) => !a.read).length,
    [triggeredAlerts]
  );

  useEffect(() => {
    if (!getBrowserNotifEnabled() || typeof window === 'undefined' || !('Notification' in window)) {
      return;
    }
    if (Notification.permission !== 'granted') return;
    const unreadPersonal = triggeredAlerts.filter(
      (a) => a.ruleName === 'Personal Price Target' && !a.read
    );
    if (unreadPersonal.length === 0) return;
    try {
      const notifiedKey = 'qryntex:notified_targets_v1';
      const raw = window.sessionStorage.getItem(notifiedKey);
      const seen = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
      let changed = false;
      for (const al of unreadPersonal) {
        if (seen.has(al.id)) continue;
        new Notification(`Qryntex Alert: ${al.entity}`, { body: al.summary });
        seen.add(al.id);
        changed = true;
      }
      if (changed) {
        window.sessionStorage.setItem(notifiedKey, JSON.stringify(Array.from(seen)));
      }
    } catch {
      // ignore Notification or sessionStorage errors
    }
  }, [triggeredAlerts]);

  const handleToggleFavoriteCoin = useCallback((coinId: string) => {
    setFavoriteCoinIds(toggleFavoriteCoin(coinId));
  }, []);

  const handleOpenPriceTarget = useCallback((coinId?: string) => {
    setAlertTargetCoinId(coinId || null);
    setAlertsTab('targets');
    setAlertsOpen(true);
  }, []);

  const stablecoinTotalUsd = useMemo(
    () =>
      stablecoins.reduce(
        (sum, s) => sum + (Number.isFinite(s.circulatingUsd) ? s.circulatingUsd : 0),
        0
      ),
    [stablecoins]
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070B12] text-slate-900 dark:text-slate-100 flex transition-colors duration-150">
      <Sidebar
        activeModule={activeModule}
        onSelectModule={handleSelectModule}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onOpenSqrynm={handleOpenSqrynm}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <Header
          activeModule={activeModule}
          selectedChain={selectedChain}
          onSelectChain={handleSelectChain}
          fearGreed={fearGreed}
          gasMatrix={gasMatrix}
          wallet={wallet}
          hasBrowserProvider={hasBrowserProvider}
          banner={masterConfig.banner}
          isPro={SHOW_PRO_PUBLIC ? proState.isPro : false}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          userAccount={userAccount}
          onOpenAuthModal={() => setAuthModalOpen(true)}
          onConnectBrowser={connectBrowserWallet}
          onConnectDemo={connectDemoWallet}
          onDisconnect={disconnectWallet}
          onOpenSponsorModal={() => setSponsorModalOpen(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenWatchlist={() => setWatchlistOpen(true)}
          onOpenAlerts={() => {
            setAlertsTab('inbox');
            setAlertTargetCoinId(null);
            setAlertsOpen(true);
          }}
          unreadAlertsCount={unreadAlertsCount}
          onOpenShareModal={() => {
            setShareModalTab('share');
            setShareModalOpen(true);
          }}
          onOpenPoints={() => setActiveModule('points')}
          coins={coins}
          stablecoinTotalUsd={stablecoinTotalUsd}
          onAskIntelligence={handleAskIntelligence}
        />

        <main className="qryntex-main flex-1 px-5 py-6 md:px-8 md:py-7 max-w-[1440px] w-full mx-auto">

          {activeModule === 'intelligence' && (
            <IntelligenceOS
              config={masterConfig}
              coins={coins}
              protocols={protocols}
              chainTvls={chainTvls}
              dexOverview={dexOverview}
              stablecoins={stablecoins}
              vcRaises={[...masterConfig.customRaises, ...vcRaises]}
              cryptoNews={[...masterConfig.customNews, ...cryptoNews]}
              yields={yields}
              globalStats={globalStats}
              fearGreed={fearGreed}
              initialQuestion={initialIntelQuestion}
              onClearInitialQuestion={() => setInitialIntelQuestion(null)}
              onSelectModule={setActiveModule}
              onSelectProject={setSelectedProject}
              onSelectChain={handleSelectChain}
            />
          )}

          {activeModule === 'market' && (
            <MarketPulse
              selectedChain={selectedChain}
              globalStats={globalStats}
              fearGreed={fearGreed}
              coins={coins}
              dexPairs={dexPairs}
              stablecoins={stablecoins}
              vcRaises={[...masterConfig.customRaises, ...vcRaises]}
              featuredItems={masterConfig.featuredItems}
              projects={masterConfig.unifiedProjects}
              isLoading={marketLoading}
              onRefresh={() => loadMarketFeeds(selectedChain, true)}
              onScanToken={handleScanTokenFromMarket}
              onSelectProject={setSelectedProject}
              onOpenBinanceModule={handleOpenSpotTerminal}
              onOpenSourcesPage={handleOpenDataSources}
              onOpenIntelligenceOs={() => setActiveModule('intelligence')}
              onOpenAlerts={() => {
                setAlertsTab('inbox');
                setAlertTargetCoinId(null);
                setAlertsOpen(true);
              }}
              onOpenPriceTarget={handleOpenPriceTarget}
              onOpenWatchlist={() => setWatchlistOpen(true)}
              favoriteCoinIds={favoriteCoinIds}
              onToggleFavoriteCoin={handleToggleFavoriteCoin}
              priceTargetsCount={priceTargetsCount}
              unreadAlertsCount={unreadAlertsCount}
              chainTvls={chainTvls}
              onAskIntelligence={handleAskIntelligence}
              requestedSubTab={marketSubTabRequest}
            />
          )}

          {activeModule === 'projects' && (
            <ProjectsDirectory
              projects={masterConfig.unifiedProjects}
              coins={coins}
              globalSelectedChain={selectedChain}
              onSelectProject={setSelectedProject}
              onOpenSubmitCorrection={() => handleOpenSubmitCorrection('')}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'ecosystems' && (
            <EcosystemsHub
              chainTvls={chainTvls}
              gasMatrix={gasMatrix}
              projects={masterConfig.unifiedProjects}
              onSelectChain={handleSelectChain}
              onSelectProject={setSelectedProject}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'defi' && (
            <DefiExplorer
              selectedChain={selectedChain}
              onSelectChain={handleSelectChain}
              protocols={protocols}
              yields={yields}
              chainTvls={chainTvls}
              rwaAssets={masterConfig.rwaAssets}
              projects={masterConfig.unifiedProjects}
              isLoading={defiLoading}
              isPro={SHOW_PRO_PUBLIC ? proState.isPro : true}
              onRefresh={loadDefiFeeds}
              onOpenProModal={() => setProModalOpen(true)}
              onSelectProject={setSelectedProject}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'security' && (
            <SecurityScanner
              globalSelectedChain={selectedChain}
              initialTarget={scanTarget}
              isPro={SHOW_PRO_PUBLIC ? proState.isPro : true}
              hardwareWalletUrl={masterConfig.monetization.hardwareWalletUrl}
              approvalRevokerUrl={masterConfig.monetization.approvalRevokerUrl}
              onOpenRoutersDirectory={() => setActiveModule('swap')}
              onOpenProModal={() => setProModalOpen(true)}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'exchanges' && (
            <ExchangesLeaderboard
              cexExchanges={cexExchanges}
              dexOverview={dexOverview}
              btcPriceUsd={btcPriceUsd}
              cexAffiliateUrl={masterConfig.monetization.cexAffiliateUrl}
              fiatOnRampUrl={masterConfig.monetization.fiatOnRampUrl}
              isLoading={exchangesLoading}
              onRefresh={loadExchangeFeeds}
              onOpenBinanceModule={() => handleOpenSpotTerminal('BTCUSDT')}
              onOpenVenueTerminal={handleOpenVenueTerminal}
              onOpenSourcesPage={handleOpenDataSources}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'alpha' && (
            <AlphaHub
              globalSelectedChain={selectedChain}
              walletAddress={wallet.address}
              isDemoWallet={wallet.isDemo}
              isPro={SHOW_PRO_PUBLIC ? proState.isPro : true}
              airdrops={masterConfig.airdrops}
              idoSales={masterConfig.idoSales}
              tokenUnlocks={masterConfig.tokenUnlocks}
              grants={masterConfig.grants}
              projects={masterConfig.unifiedProjects}
              proposals={proposals}
              isProposalsLoading={proposalsLoading}
              onRefreshProposals={loadProposalFeeds}
              onSignMessage={signProofMessage}
              onRequireWallet={handleRequireWallet}
              onOpenProModal={() => setProModalOpen(true)}
              onSelectProject={setSelectedProject}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'launchpads' && (
            <LaunchpadsTracker
              globalSelectedChain={selectedChain}
              walletAddress={wallet.address}
              idoSales={masterConfig.idoSales}
              launchpadPlatforms={masterConfig.launchpadPlatforms}
              projects={masterConfig.unifiedProjects}
              onSelectProject={setSelectedProject}
              onScanToken={handleScanTokenFromMarket}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'fundraising' && (
            <FundraisingHub
              liveRaises={vcRaises}
              customRaises={masterConfig.customRaises}
              projects={masterConfig.unifiedProjects}
              isLoading={marketLoading}
              isPro={SHOW_PRO_PUBLIC ? proState.isPro : true}
              initialVcFilter={vcFilterForFundraising}
              onClearVcFilter={() => setVcFilterForFundraising(null)}
              onViewVcProfile={(vcName) => {
                setVcSearchForDirectory(vcName);
                setActiveModule('vcs');
              }}
              onSelectProject={setSelectedProject}
              onRefresh={() => loadMarketFeeds(selectedChain)}
              onOpenProModal={() => setProModalOpen(true)}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'vcs' && (
            <VcDirectory
              vcInvestors={masterConfig.vcInvestors}
              liveRaises={vcRaises}
              initialSearch={vcSearchForDirectory}
              onClearInitialSearch={() => setVcSearchForDirectory(null)}
              onViewPortfolioRounds={(vcName) => {
                setVcFilterForFundraising(vcName);
                setActiveModule('fundraising');
              }}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'news' && (
            <NewsAggregator
              articles={cryptoNews}
              customNews={masterConfig.customNews}
              isLoading={newsLoading}
              onRefresh={loadNewsFeeds}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'articles' && (
            <ArticlesAcademy
              articles={masterConfig.articles}
              researchFeeds={masterConfig.researchFeeds}
              articleSources={masterConfig.articleSources}
              onUpdateArticleSources={(nextSources) =>
                handleUpdateMasterConfig({
                  ...masterConfig,
                  articleSources: nextSources,
                })
              }
              globalSelectedChain={selectedChain}
              projects={masterConfig.unifiedProjects}
              onSelectProject={setSelectedProject}
              onNavigateToPoints={() => setActiveModule('points')}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'events' && (
            <EventsCalendar
              globalSelectedChain={selectedChain}
              walletAddress={wallet.address}
              events={masterConfig.events}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'points' && (
            <ErrorBoundary fallbackTitle="Points & Community Dashboard Unavailable">
              <PointsProgramme
                onOpenAdminPoints={() => {
                  setAdminInitialSection('points');
                  setAdminOpen(true);
                }}
              />
            </ErrorBoundary>
          )}

          {activeModule === 'profiler' && (
            <WalletProfiler
              globalSelectedChain={selectedChain}
              connectedAddress={wallet.address}
              initialTarget={profileTarget}
              livePrices={unifiedLivePrices}
              isPro={SHOW_PRO_PUBLIC ? proState.isPro : true}
              hardwareWalletUrl={masterConfig.monetization.hardwareWalletUrl}
              fiatOnRampUrl={masterConfig.monetization.fiatOnRampUrl}
              approvalRevokerUrl={masterConfig.monetization.approvalRevokerUrl}
              onOpenProModal={() => setProModalOpen(true)}
              onScanToken={handleScanTokenFromMarket}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'swap' && (
            <SwapTerminal
              verifiedRouters={masterConfig.verifiedRouters}
              monetization={masterConfig.monetization}
              featuredItems={masterConfig.featuredItems}
              onOpenSponsorModal={() => setSponsorModalOpen(true)}
              onOpenSubmitCorrection={() => handleOpenSubmitCorrection('')}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'tools' && (
            <DeveloperTools
              livePrices={unifiedLivePrices}
              gasMatrix={gasMatrix}
              chainTvls={chainTvls}
              onAskIntelligence={handleAskIntelligence}
            />
          )}

          {activeModule === 'network' && <QryntexNetwork />}

          {activeModule === 'global-markets' && <GlobalMarkets />}

          {activeModule === 'company' && (
            <CompanySourcesPage
              config={masterConfig}
              scrollToSourcesSignal={scrollToSourcesSignal}
              scrollToSqrynmSignal={scrollToSqrynmSignal}
              onBackToMain={() => setActiveModule('market')}
              onOpenSponsorModal={() => setSponsorModalOpen(true)}
              onOpenFeedbackModal={() => setFeedbackModalOpen(true)}
              onOpenSubmitCorrection={() => handleOpenSubmitCorrection('')}
            />
          )}
        </main>

        <Footer
          liveFeedCount={liveFeedCount}
          totalFeeds={Math.max(masterConfig.sources.length, getHealthLogs().length)}
          feedStatus={feedStatus}
          socialLinks={masterConfig.socialLinks}
          isPro={SHOW_PRO_PUBLIC ? proState.isPro : false}
          monetization={masterConfig.monetization}
          onOpenProModal={() => setProModalOpen(true)}
          onOpenSponsorModal={() => setSponsorModalOpen(true)}
          onOpenFeedbackModal={() => setFeedbackModalOpen(true)}
          onOpenShareKit={() => {
            setShareModalTab('launch');
            setShareModalOpen(true);
          }}
          onOpenSubmitCorrection={() => handleOpenSubmitCorrection('')}
          onOpenCompany={() => setActiveModule('company')}
          onOpenDataSources={handleOpenDataSources}
          onOpenSqrynm={handleOpenSqrynm}
          onOpenLegalModal={setLegalModalTab}
          onTriggerAdmin={() => setAdminOpen(true)}
        />
      </div>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        userAccount={userAccount}
        onAuthChange={setUserAccount}
        wallet={wallet}
        onConnectWallet={handleRequireWallet}
      />

      <ProjectProfileDrawer
        project={selectedProject}
        onClose={() => setSelectedProject(null)}
        userAccount={userAccount}
        walletAddress={wallet.address}
        onOpenSubmitCorrection={(name) => {
          setSelectedProject(null);
          handleOpenSubmitCorrection(name);
        }}
        onOpenAuthModal={() => setAuthModalOpen(true)}
        onAskIntelligence={handleAskIntelligence}
      />

      <SubmitCorrectionModal
        isOpen={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
        initialProjectName={submitInitialProject}
      />

      <PilotFeedbackModal
        isOpen={feedbackModalOpen}
        onClose={() => setFeedbackModalOpen(false)}
        contactEmail={masterConfig.companyProfile.contactEmail}
        socialLinks={masterConfig.socialLinks}
      />

      {SHOW_PRO_PUBLIC && (
        <ProModal
          isOpen={proModalOpen}
          onClose={() => setProModalOpen(false)}
          proState={proState}
          onActivatePro={handleActivatePro}
          monetization={masterConfig.monetization}
          socialLinks={masterConfig.socialLinks}
        />
      )}

      <LegalModal
        activeTab={legalModalTab}
        onSelectTab={setLegalModalTab}
        onClose={() => setLegalModalTab(null)}
        contactEmail={masterConfig.companyProfile.contactEmail}
      />

      {SHOW_PRO_PUBLIC ? (
        <SponsorModal
          isOpen={sponsorModalOpen}
          onClose={() => setSponsorModalOpen(false)}
          feeRecipientWallet={masterConfig.monetization.feeRecipientWallet}
          sponsorTiers={masterConfig.monetization.sponsorTiers}
          contactEmail={masterConfig.companyProfile.contactEmail}
          socialLinks={masterConfig.socialLinks}
        />
      ) : (
        <ContactModal
          isOpen={sponsorModalOpen}
          onClose={() => setSponsorModalOpen(false)}
          contactEmail={masterConfig.companyProfile.contactEmail}
          socialLinks={masterConfig.socialLinks}
        />
      )}

      <AdminCenter
        isOpen={adminOpen}
        onClose={() => {
          setAdminOpen(false);
          setAdminInitialSection('overview');
        }}
        wallet={wallet}
        onConnectBrowserWallet={connectBrowserWallet}
        onSignAdminChallenge={signAdminChallenge}
        config={masterConfig}
        onUpdateConfig={handleUpdateMasterConfig}
        onResetConfig={handleResetMasterConfig}
        onForceRefreshAllFeeds={bootstrapAll}
        initialSection={adminInitialSection}
      />

      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        coins={coins}
        protocols={protocols}
        yields={yields}
        cryptoNews={cryptoNews}
        config={masterConfig}
        onSelectModule={handleSelectModule}
        onSelectChain={handleSelectChain}
        onSelectProject={setSelectedProject}
        onAskIntelligence={handleAskIntelligence}
        onToggleTheme={handleToggleTheme}
        onOpenShareKit={() => {
          setShareModalTab('share');
          setShareModalOpen(true);
        }}
        onOpenAlerts={() => setAlertsOpen(true)}
        onInspectAddress={(address, target, chainKey) => {
          if (target === 'security') {
            setScanTarget({ address, chainKey });
            setActiveModule('security');
          } else {
            setProfileTarget({ address, chainKey });
            setActiveModule('profiler');
          }
        }}
      />

      <IntelligenceAlertsDrawer
        open={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        triggeredAlerts={triggeredAlerts}
        coins={coins}
        initialTab={alertsTab}
        initialTargetCoinId={alertTargetCoinId}
        onAlertsChanged={() => setAlertsTick((t) => t + 1)}
        onOpenIntelligenceOs={() => setActiveModule('intelligence')}
        onAskIntelligence={handleAskIntelligence}
      />

      <WatchlistDrawer
        isOpen={watchlistOpen}
        onClose={() => setWatchlistOpen(false)}
        walletAddress={wallet.address}
        config={masterConfig}
        coins={coins}
        onSelectModule={handleSelectModule}
        onAskIntelligence={handleAskIntelligence}
        onInspectWallet={(address, chainKey) => {
          setProfileTarget({ address, chainKey });
          setActiveModule('profiler');
        }}
      />

      <ShareModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        activeModule={activeModule}
        selectedChain={selectedChain}
        selectedProject={selectedProject}
        globalStats={globalStats}
        fearGreed={fearGreed}
        coins={coins}
        protocols={protocols}
        stablecoins={stablecoins}
        initialTab={shareModalTab}
        onSelectModule={handleSelectModule}
      />
    </div>
  );
}
