import React, { useState } from 'react';
import {
  Award,
  Bell,
  Bookmark,
  ChevronDown,
  ExternalLink,
  Fuel,
  Globe,
  LogOut,
  Moon,
  Search,
  Share2,
  Sun,
  UserCircle2,
  Wallet,
  X,
} from 'lucide-react';
import { CHAIN_CONFIGS, HEADER_CHAIN_LIST } from '../data/chains';
import type {
  ChainKey,
  CoinMarketItem,
  FearGreedData,
  GasMatrixEntry,
  MasterConfig,
  ModuleId,
  ThemeMode,
  UserAccount,
  WalletState,
} from '../types';
import { formatNumber, formatPercent, formatUsd, shortenAddress } from '../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../utils/links';
import { QryntexWordmark } from './QryntexLogo';

interface HeaderProps {
  activeModule: ModuleId;
  selectedChain: ChainKey;
  onSelectChain: (chain: ChainKey) => void;
  fearGreed: FearGreedData;
  gasMatrix: GasMatrixEntry[];
  wallet: WalletState;
  hasBrowserProvider: boolean;
  banner: MasterConfig['banner'];
  isPro: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  userAccount: UserAccount | null;
  onOpenAuthModal: () => void;
  onConnectBrowser: () => Promise<boolean>;
  onConnectDemo: () => void;
  onDisconnect: () => void;
  onOpenSponsorModal: () => void;
  onOpenCommandPalette: () => void;
  onOpenWatchlist: () => void;
  onOpenShareModal: () => void;
  onOpenPoints?: () => void;
  onOpenAlerts?: () => void;
  unreadAlertsCount?: number;
  coins?: CoinMarketItem[];
  stablecoinTotalUsd?: number;
  onAskIntelligence?: (question: string) => void;
}

const MODULE_TITLES: Record<ModuleId, string> = {
  intelligence: 'Intelligence OS',
  market: 'Market & Pulse',
  binance: 'Binance Markets Intelligence',
  projects: 'Projects Intelligence',
  ecosystems: 'Ecosystems & Chains',
  defi: 'DeFi, Yields & RWA',
  security: 'Security Scanner',
  exchanges: 'Exchanges (CEX & DEX)',
  alpha: 'Airdrops & Unlocks',
  launchpads: 'Launchpads & IDO/ICO',
  fundraising: 'Fundraising & VC Rounds',
  vcs: 'VCs & Investors',
  news: 'Crypto News & Alpha',
  articles: 'Articles & Research',
  events: 'Events & Hackathons',
  points: 'Points & Community',
  profiler: 'Wallet Profiler',
  swap: 'Swap & Bridge Directory',
  tools: 'Trader & Dev Tools',
  company: 'Company Profile & Sources',
};

export const Header: React.FC<HeaderProps> = ({
  activeModule,
  selectedChain,
  onSelectChain,
  fearGreed,
  gasMatrix,
  wallet,
  hasBrowserProvider,
  banner,
  isPro,
  theme,
  onToggleTheme,
  userAccount,
  onOpenAuthModal,
  onConnectBrowser,
  onConnectDemo,
  onDisconnect,
  onOpenSponsorModal,
  onOpenCommandPalette,
  onOpenWatchlist,
  onOpenShareModal,
  onOpenPoints,
  onOpenAlerts,
  unreadAlertsCount = 0,
  coins = [],
  stablecoinTotalUsd = 0,
  onAskIntelligence,
}) => {
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);
  const [gasPopoverOpen, setGasPopoverOpen] = useState(false);

  const tickerCoins = React.useMemo(() => {
    const preferred = ['btc', 'eth', 'sol', 'bnb', 'xrp', 'avax', 'link', 'sui'];
    const result: CoinMarketItem[] = [];
    for (const sym of preferred) {
      const hit = coins.find((c) => c.symbol.toLowerCase() === sym && c.current_price > 0);
      if (hit) result.push(hit);
    }
    return result;
  }, [coins]);

  const ethGas = gasMatrix.find((g) => g.chainKey === 'ethereum') || gasMatrix[0];

  return (
    <header className="bg-white dark:bg-[#070B12] border-b border-slate-200 dark:border-[#1E293B] md:sticky md:top-0 z-30">
      {banner.enabled && !bannerDismissed && !isPro && (
        <div className="bg-slate-50 dark:bg-[#0F1623] border-b border-slate-200 dark:border-[#1E293B] px-5 md:px-8 py-1.5 flex items-center justify-between gap-3 text-[13px]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-[#0052FF] dark:text-[#38BDF8] font-semibold shrink-0">
              Notice
            </span>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <p className="text-slate-600 dark:text-slate-300 truncate">{banner.text}</p>
            {banner.ctaUrl ? (
              <a
                href={sanitizeExternalUrl(banner.ctaUrl)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => openExternalUrl(e, banner.ctaUrl)}
                className="hidden sm:inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium whitespace-nowrap shrink-0"
              >
                <span>{banner.ctaLabel}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            ) : (
              <button
                type="button"
                onClick={onOpenSponsorModal}
                className="hidden sm:inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium whitespace-nowrap shrink-0"
              >
                <span>{banner.ctaLabel}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss notice banner"
            className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 p-1 rounded shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="px-3.5 sm:px-5 md:px-6 xl:px-7 py-2.5 md:py-0 min-h-[64px] md:h-16 flex flex-wrap md:flex-nowrap items-center justify-between gap-2 md:gap-3">
        <div className="order-1 flex items-center gap-2 min-w-0 flex-1">
          <div className="md:hidden shrink-0">
            <QryntexWordmark logoSize={24} />
          </div>
          <span className="md:hidden text-slate-300 dark:text-slate-600 shrink-0" aria-hidden="true">/</span>
          <span className="text-sm sm:text-base md:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
            {MODULE_TITLES[activeModule]}
          </span>
        </div>

        <div className="order-3 md:order-2 w-full md:w-auto flex flex-wrap md:flex-nowrap items-center justify-between sm:justify-end gap-1 sm:gap-1.5 xl:gap-2 min-w-0 md:shrink-0">
          {/* Global Ctrl+K Search */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="inline-flex items-center justify-center gap-2 p-1.5 sm:px-3 sm:py-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[13px] text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px]"
            title="Global Terminal Search (Ctrl+K)"
            aria-label="Global Terminal Search"
          >
            <Search className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8] shrink-0" />
            <span className="hidden lg:inline">Search</span>
            <span className="hidden xl:inline text-xs font-mono text-slate-400 dark:text-slate-500">
              ⌘K
            </span>
          </button>

          {/* Global Chain Focus */}
          <div className="relative hidden sm:flex items-center">
            <Globe className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8] absolute left-2.5 pointer-events-none" />
            <select
              aria-label="Global Chain Focus"
              value={selectedChain}
              onChange={(e) => onSelectChain(e.target.value as ChainKey)}
              className="pl-8 pr-7 py-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 dark:hover:border-slate-600 text-[13px] font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0052FF] appearance-none cursor-pointer min-h-[38px] max-w-[148px]"
            >
              {HEADER_CHAIN_LIST.map((key) => (
                <option key={key} value={key} className="bg-white dark:bg-[#0F1623]">
                  {CHAIN_CONFIGS[key].name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 pointer-events-none" />
          </div>

          {/* Live Multi-Chain Gas Matrix Popover */}
          <div className="relative hidden xl:block">
            <button
              type="button"
              onClick={() => setGasPopoverOpen((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 dark:hover:border-slate-600 text-[13px] transition-colors min-h-[38px]"
              title="Compare live multi-chain gas prices"
            >
              <Fuel className="w-3.5 h-3.5 text-[#0052FF] shrink-0" />
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {ethGas ? ethGas.gwei.toFixed(1) : '12.0'} Gwei
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {gasPopoverOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-2xl p-3.5 z-50">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200 dark:border-[#1E293B]">
                  <span className="text-[13px] font-semibold text-slate-900 dark:text-white">
                    Live Multi-Chain Gas
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">21k Transfer</span>
                </div>
                <div className="space-y-1.5">
                  {gasMatrix.map((entry) => (
                    <div
                      key={entry.chainKey}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px]"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {entry.name}
                        </span>
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          {entry.isLive ? 'Live' : 'Cached'}
                        </span>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <span className="text-slate-900 dark:text-slate-100 font-semibold">
                          {entry.gwei < 0.1 ? entry.gwei.toFixed(3) : entry.gwei.toFixed(1)} Gwei
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-[#10B981]">
                          {entry.transferUsd < 0.01 ? '<$0.01' : formatUsd(entry.transferUsd)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Smart Alerts Inbox */}
          {onOpenAlerts && (
            <button
              type="button"
              onClick={onOpenAlerts}
              className="relative inline-flex items-center justify-center p-1.5 sm:p-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-slate-700 dark:text-slate-200 transition-colors min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px]"
              title="Open Smart Alerts & Rule Builder"
              aria-label="Open Smart Alerts"
            >
              <Bell className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
              {unreadAlertsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
                </span>
              )}
            </button>
          )}

          {/* Watchlist Drawer */}
          <button
            type="button"
            onClick={onOpenWatchlist}
            className="inline-flex items-center justify-center p-1.5 sm:p-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#F59E0B] text-slate-700 dark:text-slate-200 transition-colors min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px]"
            title="Open Saved Watchlist Drawer"
            aria-label="Open Watchlist Drawer"
          >
            <Bookmark className="w-4 h-4 text-[#F59E0B]" />
          </button>

          {/* Share */}
          <button
            type="button"
            onClick={onOpenShareModal}
            className="inline-flex items-center justify-center p-1.5 sm:p-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-slate-700 dark:text-slate-200 transition-colors min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px]"
            title="Share deep link & growth kit"
            aria-label="Share deep link"
          >
            <Share2 className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center justify-center p-1.5 sm:p-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-slate-700 dark:text-slate-200 transition-colors min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px]"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#F59E0B]" />
            ) : (
              <Moon className="w-4 h-4 text-[#0052FF]" />
            )}
          </button>

          {/* Quick Points Trigger */}
          {onOpenPoints && (
            <button
              type="button"
              onClick={onOpenPoints}
              className={`inline-flex items-center justify-center gap-1.5 p-1.5 sm:px-3 sm:py-2 rounded-lg border text-[13px] font-semibold transition-colors min-h-[34px] min-w-[34px] sm:min-h-[38px] whitespace-nowrap ${
                activeModule === 'points'
                  ? 'bg-[#0052FF] border-[#0052FF] text-white'
                  : 'bg-slate-50 dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
              }`}
              title="Open Points & Community Engagement Programme"
              aria-label="Open Points & Community Engagement Programme"
            >
              <Award className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Points</span>
            </button>
          )}

          {/* Account */}
          <button
            type="button"
            onClick={onOpenAuthModal}
            className={`inline-flex items-center justify-center gap-1.5 p-1.5 sm:px-3 sm:py-2 rounded-lg border text-[13px] font-medium transition-colors min-h-[34px] min-w-[34px] sm:min-h-[38px] whitespace-nowrap ${
              userAccount
                ? 'bg-emerald-50 dark:bg-[#10B981]/10 border-emerald-200 dark:border-[#10B981]/30 text-emerald-700 dark:text-[#10B981]'
                : 'bg-slate-50 dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-slate-700 dark:text-slate-200'
            }`}
            title="Sign in or manage your workspace account"
            aria-label="Sign in or manage your workspace account"
          >
            <UserCircle2 className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline max-w-[96px] truncate">
              {userAccount ? userAccount.name : 'Account'}
            </span>
          </button>
        </div>

        {/* Wallet */}
        <div className="order-2 md:order-3 shrink-0">
          {wallet.isConnected && wallet.address ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setWalletMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 dark:hover:border-slate-600 text-xs sm:text-[13px] font-medium text-slate-900 dark:text-slate-100 transition-colors min-h-[34px] sm:min-h-[38px] whitespace-nowrap"
              >
                <span className="hidden sm:inline font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  {wallet.ethBalance !== null ? `${formatNumber(wallet.ethBalance, 4)} ETH` : 'ETH'}
                </span>
                <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {shortenAddress(wallet.address)}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {walletMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-xl p-2.5 z-50">
                  <div className="px-3 py-2 border-b border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {wallet.isDemo ? 'Demo Wallet Mode' : 'Connected EVM Wallet'}
                    </div>
                    <div className="mt-1 text-xs font-mono text-slate-900 dark:text-slate-100 break-all">
                      {wallet.address}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
                      Chain ID: {wallet.chainId || 'Multi-Chain Read-Only'}
                    </div>
                  </div>
                  {wallet.isDemo && hasBrowserProvider && (
                    <button
                      type="button"
                      onClick={async () => {
                        setWalletMenuOpen(false);
                        await onConnectBrowser();
                      }}
                      className="w-full mt-1 flex items-center gap-2 px-3 py-2 rounded-md text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors text-left"
                    >
                      <Wallet className="w-4 h-4 text-[#0052FF]" />
                      <span>Switch to Browser Wallet</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setWalletMenuOpen(false);
                      onDisconnect();
                    }}
                    className="w-full mt-1 flex items-center gap-2 px-3 py-2 rounded-md text-[13px] font-medium text-red-600 dark:text-[#EF4444] hover:bg-red-50 dark:hover:bg-[#1E293B] transition-colors text-left"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Disconnect</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (hasBrowserProvider) {
                  void onConnectBrowser();
                } else {
                  onConnectDemo();
                }
              }}
              disabled={wallet.isConnecting}
              title={
                hasBrowserProvider
                  ? 'Connect Web3 wallet for read-only on-chain profiling'
                  : 'Launch Demo Wallet (or connect a Web3 wallet extension)'
              }
              className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs sm:text-[13px] font-semibold text-white transition-colors min-h-[34px] sm:min-h-[38px] whitespace-nowrap disabled:opacity-60"
            >
              <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>{wallet.isConnecting ? 'Connecting...' : 'Connect Wallet'}</span>
            </button>
          )}
        </div>
      </div>

      {tickerCoins.length > 0 && (
        <div
          className="border-t border-slate-200 dark:border-[#1E293B] bg-slate-50/90 dark:bg-[#0B101B] px-3.5 sm:px-5 md:px-6 xl:px-7 py-1.5 overflow-x-auto ticker-fade"
          aria-label="Live Market Ticker Strip"
        >
          <div className="flex items-center gap-4 min-w-max text-[11px] font-mono tabular-nums px-1">
            {tickerCoins.map((c) => {
              const chg = Number(c.price_change_percentage_24h) || 0;
              const isUp = chg >= 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    onAskIntelligence?.(
                      `Give a concise live analysis of ${c.name} (${c.symbol.toUpperCase()}): price ${formatUsd(c.current_price)}, 24h change ${formatPercent(chg)}, and key levels or risks.`
                    )
                  }
                  title={`Ask Intelligence OS about ${c.name}`}
                  className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors whitespace-nowrap"
                >
                  <span className="font-bold text-slate-900 dark:text-white uppercase">
                    {c.symbol}
                  </span>
                  <span>{formatUsd(c.current_price)}</span>
                  <span
                    className={
                      isUp
                        ? 'text-emerald-600 dark:text-[#10B981]'
                        : 'text-rose-600 dark:text-[#EF4444]'
                    }
                  >
                    {formatPercent(chg)}
                  </span>
                </button>
              );
            })}
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">|</span>
            {ethGas && (
              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                <Fuel className="w-3 h-3 text-[#0052FF] dark:text-[#38BDF8]" />
                <span>Gas</span>
                <strong className="text-slate-900 dark:text-white">
                  {ethGas.gwei.toFixed(1)} Gwei
                </strong>
              </span>
            )}
            {stablecoinTotalUsd > 0 && (
              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                <span>Stables</span>
                <strong className="text-slate-900 dark:text-white">
                  {formatUsd(stablecoinTotalUsd, true)}
                </strong>
              </span>
            )}
            {fearGreed && Number.isFinite(fearGreed.value) && (
              <button
                type="button"
                onClick={() =>
                  onAskIntelligence?.(
                    `Analyze current Crypto Fear & Greed sentiment at ${fearGreed.value}/100 (${fearGreed.classification}). What does this historically signal for risk management and positioning?`
                  )
                }
                title="Analyze market sentiment in Intelligence OS"
                className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors whitespace-nowrap"
              >
                <span>F&amp;G</span>
                <strong
                  className={
                    fearGreed.value >= 60
                      ? 'text-emerald-600 dark:text-[#10B981]'
                      : fearGreed.value >= 40
                        ? 'text-amber-600 dark:text-[#F59E0B]'
                        : 'text-rose-600 dark:text-[#EF4444]'
                  }
                >
                  {fearGreed.value} {fearGreed.classification}
                </strong>
              </button>
            )}
          </div>
        </div>
      )}

      {wallet.error && (
        <div className="px-5 md:px-8 py-2 bg-red-50 dark:bg-[#EF4444]/10 border-t border-red-200 dark:border-[#EF4444]/30 flex items-center justify-between gap-3 text-[13px] text-red-700 dark:text-red-300">
          <span>{wallet.error}</span>
          <button
            type="button"
            onClick={onConnectDemo}
            className="font-semibold underline whitespace-nowrap shrink-0"
          >
            Launch Demo Wallet
          </button>
        </div>
      )}
    </header>
  );
};
