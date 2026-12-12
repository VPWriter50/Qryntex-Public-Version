import { useCallback, useEffect, useState } from 'react';
import { AdminCenter } from './components/AdminCenter';
import { AuthModal } from './components/AuthModal';
import { CommandPalette } from './components/CommandPalette';
import { CompanySourcesPage } from './components/CompanySourcesPage';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { LegalModal, type LegalTab } from './components/LegalModal';
import { ProjectProfileDrawer } from './components/ProjectProfileDrawer';
import { ProModal } from './components/ProModal';
import { injectQryntexFavicon } from './components/QryntexLogo';
import { Sidebar } from './components/Sidebar';
import { SponsorModal } from './components/SponsorModal';
import { SubmitCorrectionModal } from './components/SubmitCorrectionModal';
import { WatchlistDrawer } from './components/WatchlistDrawer';
import { AlphaHub } from './components/modules/AlphaHub';
import { ArticlesAcademy } from './components/modules/ArticlesAcademy';
import { DefiExplorer } from './components/modules/DefiExplorer';
import { DeveloperTools } from './components/modules/DeveloperTools';
import { EcosystemsHub } from './components/modules/EcosystemsHub';
import { EventsCalendar } from './components/modules/EventsCalendar';
import { ExchangesLeaderboard } from './components/modules/ExchangesLeaderboard';
import { FundraisingHub } from './components/modules/FundraisingHub';
import { LaunchpadsTracker } from './components/modules/LaunchpadsTracker';
import { MarketPulse } from './components/modules/MarketPulse';
import { NewsAggregator } from './components/modules/NewsAggregator';
import { ProjectsDirectory } from './components/modules/ProjectsDirectory';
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
} from './data/fallbackData';
import { INSTITUTIONAL_VC_RAISES } from './data/institutionalData';
import {
  DEFAULT_MASTER_CONFIG,
  FALLBACK_CEX_EXCHANGES,
  FALLBACK_CRYPTO_NEWS,
  FALLBACK_DEX_OVERVIEW,
} from './data/masterConfig';
import { useWallet } from './hooks/useWallet';
import {
  fetchCexExchanges,
  fetchChainTvls,
  fetchCryptoNews,
  fetchDefiProtocols,
  fetchDefiYields,
  fetchDexOverview,
  fetchDexPairsByChain,
  fetchFearAndGreed,
  fetchGlobalMarketData,
  fetchLiveBaseTokenPrices,
  fetchMultiChainGasMatrix,
  fetchSnapshotProposals,
  fetchStablecoins,
  fetchTopCoins,
  fetchVcRaises,
} from './services/api';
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
  loadActiveUserAccount,
  loadMasterConfig,
  loadProStatus,
  loadThemeMode,
  saveMasterConfig,
  saveProStatus,
  saveThemeMode,
} from './utils/storage';

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>('market');
  const [selectedChain, setSelectedChain] = useState<ChainKey>('all');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [theme, setTheme] = useState<ThemeMode>(() => loadThemeMode());
  const [userAccount, setUserAccount] = useState<UserAccount | null>(() =>
    loadActiveUserAccount()
  );

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [sponsorModalOpen, setSponsorModalOpen] = useState(false);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalTab | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [scrollToSourcesSignal, setScrollToSourcesSignal] = useState(0);

  const [selectedProject, setSelectedProject] = useState<ProjectProfile | null>(null);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitInitialProject, setSubmitInitialProject] = useState('');

  const [masterConfig, setMasterConfig] = useState<MasterConfig>(() =>
    loadMasterConfig()
  );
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

  // Cross-module handoffs
  const [scanTarget, setScanTarget] = useState<{
    address: string;
    chainKey: SpecificChainKey;
  } | null>(null);
  const [profileTarget, setProfileTarget] = useState<{
    address: string;
    chainKey: SpecificChainKey;
  } | null>(null);
  const [vcFilterForFundraising, setVcFilterForFundraising] = useState<string | null>(null);
  const [vcSearchForDirectory, setVcSearchForDirectory] = useState<string | null>(null);

  const {
    wallet,
    hasBrowserProvider,
    connectBrowserWallet,
    connectDemoWallet,
    disconnectWallet,
    signProofMessage,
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
  const [livePrices, setLivePrices] = useState<Record<string, number>>({
    ETH: 3380,
    USDC: 1.0,
    cbBTC: 96400,
    AERO: 1.48,
    DEGEN: 0.0114,
    SOL: 214,
    BNB: 684,
    POL: 0.56,
    ARB: 0.94,
    AVAX: 36.2,
  });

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
    async (ethUsd = 3380, polUsd = 0.56, bnbUsd = 684, avaxUsd = 36.2) => {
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

  const loadMarketFeeds = useCallback(async (chain: ChainKey) => {
    setMarketLoading(true);
    const [globalRes, coinsRes, dexRes, stablesRes, raisesRes, pricesRes] =
      await Promise.all([
        fetchGlobalMarketData(),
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

  const bootstrapAll = useCallback(async () => {
    setFeedStatus('loading');
    const prices = await fetchLiveBaseTokenPrices();
    setLivePrices(prices);

    const results = await Promise.all([
      loadHeaderTelemetry(prices.ETH, prices.POL, prices.BNB, prices.AVAX),
      loadMarketFeeds(selectedChain),
      loadDefiFeeds(),
      loadProposalFeeds(),
      loadExchangeFeeds(),
      loadNewsFeeds(),
    ]);
    const flat = results.flat();
    const liveTotal = flat.filter(Boolean).length;
    setLiveFeedCount(liveTotal);
    setFeedStatus(liveTotal > 0 ? 'live' : 'cached');
  }, [
    loadHeaderTelemetry,
    loadMarketFeeds,
    loadDefiFeeds,
    loadProposalFeeds,
    loadExchangeFeeds,
    loadNewsFeeds,
    selectedChain,
  ]);

  useEffect(() => {
    let mounted = true;
    bootstrapAll();

    const gasInterval = window.setInterval(() => {
      fetchMultiChainGasMatrix(
        livePrices.ETH,
        livePrices.POL,
        livePrices.BNB,
        livePrices.AVAX
      ).then((res) => {
        if (mounted) setGasMatrix(res.data);
      });
    }, 30000);

    return () => {
      mounted = false;
      window.clearInterval(gasInterval);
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

  const handleRequireWallet = () => {
    if (hasBrowserProvider) {
      connectBrowserWallet();
    } else {
      connectDemoWallet();
    }
  };

  const handleOpenDataSources = () => {
    setActiveModule('company');
    setScrollToSourcesSignal((s) => s + 1);
  };

  const btcPriceUsd =
    coins.find((c) => c.symbol.toLowerCase() === 'btc')?.current_price ||
    livePrices.cbBTC ||
    96400;

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070B12] text-slate-900 dark:text-slate-100 flex transition-colors duration-150">
      <Sidebar
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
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
          isPro={proState.isPro}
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
        />

        <main className="flex-1 p-4 md:p-6 max-w-[1440px] w-full mx-auto">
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
              onRefresh={() => loadMarketFeeds(selectedChain)}
              onScanToken={handleScanTokenFromMarket}
              onSelectProject={setSelectedProject}
            />
          )}

          {activeModule === 'projects' && (
            <ProjectsDirectory
              projects={masterConfig.unifiedProjects}
              globalSelectedChain={selectedChain}
              onSelectProject={setSelectedProject}
              onOpenSubmitCorrection={() => handleOpenSubmitCorrection('')}
            />
          )}

          {activeModule === 'ecosystems' && (
            <EcosystemsHub
              chainTvls={chainTvls}
              gasMatrix={gasMatrix}
              projects={masterConfig.unifiedProjects}
              onSelectChain={handleSelectChain}
              onSelectProject={setSelectedProject}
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
              isPro={proState.isPro}
              onRefresh={loadDefiFeeds}
              onOpenProModal={() => setProModalOpen(true)}
              onSelectProject={setSelectedProject}
            />
          )}

          {activeModule === 'security' && (
            <SecurityScanner
              globalSelectedChain={selectedChain}
              initialTarget={scanTarget}
              isPro={proState.isPro}
              hardwareWalletUrl={masterConfig.monetization.hardwareWalletUrl}
              approvalRevokerUrl={masterConfig.monetization.approvalRevokerUrl}
              onOpenRoutersDirectory={() => setActiveModule('swap')}
              onOpenProModal={() => setProModalOpen(true)}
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
            />
          )}

          {activeModule === 'alpha' && (
            <AlphaHub
              globalSelectedChain={selectedChain}
              walletAddress={wallet.address}
              isDemoWallet={wallet.isDemo}
              isPro={proState.isPro}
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
            />
          )}

          {activeModule === 'fundraising' && (
            <FundraisingHub
              liveRaises={vcRaises}
              customRaises={masterConfig.customRaises}
              projects={masterConfig.unifiedProjects}
              isLoading={marketLoading}
              isPro={proState.isPro}
              initialVcFilter={vcFilterForFundraising}
              onClearVcFilter={() => setVcFilterForFundraising(null)}
              onViewVcProfile={(vcName) => {
                setVcSearchForDirectory(vcName);
                setActiveModule('vcs');
              }}
              onSelectProject={setSelectedProject}
              onRefresh={() => loadMarketFeeds(selectedChain)}
              onOpenProModal={() => setProModalOpen(true)}
            />
          )}

          {activeModule === 'vcs' && (
            <VcDirectory
              vcInvestors={masterConfig.vcInvestors}
              initialSearch={vcSearchForDirectory}
              onClearInitialSearch={() => setVcSearchForDirectory(null)}
              onViewPortfolioRounds={(vcName) => {
                setVcFilterForFundraising(vcName);
                setActiveModule('fundraising');
              }}
            />
          )}

          {activeModule === 'news' && (
            <NewsAggregator
              articles={cryptoNews}
              customNews={masterConfig.customNews}
              isLoading={newsLoading}
              onRefresh={loadNewsFeeds}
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
            />
          )}

          {activeModule === 'events' && (
            <EventsCalendar
              globalSelectedChain={selectedChain}
              walletAddress={wallet.address}
              events={masterConfig.events}
            />
          )}

          {activeModule === 'profiler' && (
            <WalletProfiler
              globalSelectedChain={selectedChain}
              connectedAddress={wallet.address}
              initialTarget={profileTarget}
              livePrices={livePrices}
              isPro={proState.isPro}
              hardwareWalletUrl={masterConfig.monetization.hardwareWalletUrl}
              fiatOnRampUrl={masterConfig.monetization.fiatOnRampUrl}
              approvalRevokerUrl={masterConfig.monetization.approvalRevokerUrl}
              onOpenProModal={() => setProModalOpen(true)}
            />
          )}

          {activeModule === 'swap' && (
            <SwapTerminal
              verifiedRouters={masterConfig.verifiedRouters}
              monetization={masterConfig.monetization}
              featuredItems={masterConfig.featuredItems}
              onOpenSponsorModal={() => setSponsorModalOpen(true)}
              onOpenSubmitCorrection={() => handleOpenSubmitCorrection('')}
            />
          )}

          {activeModule === 'tools' && (
            <DeveloperTools livePrices={livePrices} gasMatrix={gasMatrix} />
          )}

          {activeModule === 'company' && (
            <CompanySourcesPage
              config={masterConfig}
              scrollToSourcesSignal={scrollToSourcesSignal}
              onOpenSponsorModal={() => setSponsorModalOpen(true)}
              onOpenSubmitCorrection={() => handleOpenSubmitCorrection('')}
            />
          )}
        </main>

        <Footer
          liveFeedCount={liveFeedCount}
          totalFeeds={19}
          feedStatus={feedStatus}
          socialLinks={masterConfig.socialLinks}
          isPro={proState.isPro}
          monetization={masterConfig.monetization}
          onOpenProModal={() => setProModalOpen(true)}
          onOpenSponsorModal={() => setSponsorModalOpen(true)}
          onOpenSubmitCorrection={() => handleOpenSubmitCorrection('')}
          onOpenCompany={() => setActiveModule('company')}
          onOpenDataSources={handleOpenDataSources}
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
      />

      <SubmitCorrectionModal
        isOpen={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
        initialProjectName={submitInitialProject}
      />

      <ProModal
        isOpen={proModalOpen}
        onClose={() => setProModalOpen(false)}
        proState={proState}
        onActivatePro={handleActivatePro}
        monetization={masterConfig.monetization}
        socialLinks={masterConfig.socialLinks}
      />

      <LegalModal
        activeTab={legalModalTab}
        onSelectTab={setLegalModalTab}
        onClose={() => setLegalModalTab(null)}
        contactEmail={masterConfig.companyProfile.contactEmail}
      />

      <SponsorModal
        isOpen={sponsorModalOpen}
        onClose={() => setSponsorModalOpen(false)}
        feeRecipientWallet={masterConfig.monetization.feeRecipientWallet}
        sponsorTiers={masterConfig.monetization.sponsorTiers}
        contactEmail={masterConfig.companyProfile.contactEmail}
        socialLinks={masterConfig.socialLinks}
      />

      <AdminCenter
        isOpen={adminOpen}
        onClose={() => setAdminOpen(false)}
        wallet={wallet}
        onConnectBrowserWallet={connectBrowserWallet}
        config={masterConfig}
        onUpdateConfig={handleUpdateMasterConfig}
        onResetConfig={handleResetMasterConfig}
        onForceRefreshAllFeeds={bootstrapAll}
      />

      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        coins={coins}
        config={masterConfig}
        onSelectModule={setActiveModule}
        onSelectChain={handleSelectChain}
        onSelectProject={setSelectedProject}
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

      <WatchlistDrawer
        isOpen={watchlistOpen}
        onClose={() => setWatchlistOpen(false)}
        walletAddress={wallet.address}
        config={masterConfig}
        onSelectModule={setActiveModule}
        onInspectWallet={(address, chainKey) => {
          setProfileTarget({ address, chainKey });
          setActiveModule('profiler');
        }}
      />
    </div>
  );
}
