import React, { useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ExternalLink,
  Fuel,
  Gauge,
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
  FearGreedData,
  GasMatrixEntry,
  MasterConfig,
  ModuleId,
  ThemeMode,
  UserAccount,
  WalletState,
} from '../types';
import { formatNumber, formatUsd, shortenAddress } from '../utils/format';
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
}

const MODULE_TITLES: Record<ModuleId, string> = {
  market: 'Multi-Chain Market & Pulse',
  binance: 'Binance Markets Intelligence',
  projects: 'Unified Projects Intelligence',
  ecosystems: 'Ecosystems & Chains Hub',
  defi: 'Multi-Chain DeFi, Yields & RWA',
  security: 'Multi-Chain Security Scanner',
  exchanges: 'Crypto Exchanges (CEX & DEX)',
  alpha: 'Airdrops, Unlocks & Grants Hub',
  launchpads: 'Launchpads & IDO/ICO/IEO Hub',
  fundraising: 'Fundraising & VC Rounds',
  vcs: 'VCs & Investors Directory',
  news: 'Live Crypto News & Alpha',
  articles: 'Articles & Research Academy',
  events: 'Global Web3 Events & Hackathons',
  profiler: 'Wallet Profiler & Resolver',
  swap: 'Verified Swap & Bridge Directory',
  tools: 'Developer & Trader Tools Suite',
  company: 'Company Profile & Data Sources',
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
}) => {
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);
  const [gasPopoverOpen, setGasPopoverOpen] = useState(false);

  const fngTone =
    fearGreed.value >= 60
      ? 'text-[#10B981]'
      : fearGreed.value >= 40
      ? 'text-amber-600 dark:text-[#F59E0B]'
      : 'text-red-600 dark:text-[#EF4444]';

  const ethGas = gasMatrix.find((g) => g.chainKey === 'ethereum') || gasMatrix[0];
  const baseGas = gasMatrix.find((g) => g.chainKey === 'base');

  return (
    <header className="bg-white dark:bg-[#070B12] border-b border-slate-200 dark:border-[#1E293B] md:sticky md:top-0 z-30">
      {banner.enabled && !bannerDismissed && !isPro && (
        <div className="bg-slate-50 dark:bg-[#0F1623] border-b border-slate-200 dark:border-[#1E293B] px-4 py-1.5 flex items-center justify-between gap-3 text-xs">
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

      <div className="px-4 md:px-6 h-16 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="md:hidden shrink-0">
            <QryntexWordmark logoSize={26} />
          </div>
          <span className="md:hidden text-slate-300 dark:text-slate-600" aria-hidden="true">/</span>
          <h1 className="text-sm md:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
            {MODULE_TITLES[activeModule]}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Global Ctrl+K Search */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="inline-flex items-center gap-2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors min-h-[38px]"
            title="Global Terminal Search (Ctrl+K)"
            aria-label="Global Terminal Search"
          >
            <Search className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8] shrink-0" />
            <span className="hidden lg:inline">Search</span>
            <span className="hidden xl:inline text-[10px] font-mono text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-[#1E293B] rounded px-1">
              Ctrl+K
            </span>
          </button>

          {/* Persistent Watchlist Drawer Button */}
          <button
            type="button"
            onClick={onOpenWatchlist}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#F59E0B] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors min-h-[38px]"
            title="Open Saved Watchlist Drawer"
            aria-label="Open Watchlist Drawer"
          >
            <Bookmark className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
            <span className="hidden 2xl:inline">Watchlist</span>
          </button>

          {/* Share & Launch Distribution Kit */}
          <button
            type="button"
            onClick={onOpenShareModal}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors min-h-[38px]"
            title="Share deep link & growth kit"
            aria-label="Share deep link"
          >
            <Share2 className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8] shrink-0" />
            <span className="hidden 2xl:inline">Share</span>
          </button>

          {/* 1-Click Light / Dark Mode Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center justify-center p-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-slate-700 dark:text-slate-200 transition-colors min-h-[38px] min-w-[38px]"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#F59E0B]" />
            ) : (
              <Moon className="w-4 h-4 text-[#0052FF]" />
            )}
          </button>

          {/* Global 30+ Chain Selector */}
          <div className="relative hidden sm:flex items-center">
            <Globe className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8] absolute left-2.5 pointer-events-none" />
            <select
              aria-label="Global Chain Focus"
              value={selectedChain}
              onChange={(e) => onSelectChain(e.target.value as ChainKey)}
              className="pl-8 pr-7 py-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 dark:hover:border-slate-600 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0052FF] appearance-none cursor-pointer min-h-[38px] max-w-[145px]"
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
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 dark:hover:border-slate-600 text-xs transition-colors min-h-[38px]"
              title="Compare live multi-chain gas prices and USD transfer costs"
            >
              <Fuel className="w-3.5 h-3.5 text-[#0052FF] shrink-0" />
              <span className="text-slate-500 dark:text-slate-400">ETH</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {ethGas ? ethGas.gwei.toFixed(1) : '12.0'}
              </span>
              {baseGas && (
                <>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="text-slate-500 dark:text-slate-400">Base</span>
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    {baseGas.gwei < 0.1 ? baseGas.gwei.toFixed(3) : baseGas.gwei.toFixed(1)}
                  </span>
                </>
              )}
              <span className="text-slate-500 dark:text-slate-400">Gwei</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {gasPopoverOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-2xl p-3 z-50">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200 dark:border-[#1E293B]">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    Live Multi-Chain Gas Matrix (7 RPCs)
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">21k Transfer</span>
                </div>
                <div className="space-y-1.5">
                  {gasMatrix.map((entry) => (
                    <div
                      key={entry.chainKey}
                      className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {entry.name}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">
                          {entry.isLive ? 'RPC Live' : 'Cached'}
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

          {/* Fear & Greed Index */}
          <div
            className="hidden 2xl:flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs min-h-[38px]"
            title="Live Crypto Fear & Greed Index (alternative.me)"
          >
            <Gauge className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">F&amp;G</span>
            <span className={`font-mono font-semibold tabular-nums whitespace-nowrap ${fngTone}`}>
              {fearGreed.value} ({fearGreed.classification})
            </span>
          </div>

          {/* Side-by-Side Workspace Email Account + Web3 Connect Wallet */}
          <button
            type="button"
            onClick={onOpenAuthModal}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors min-h-[38px] whitespace-nowrap ${
              userAccount
                ? 'bg-emerald-50 dark:bg-[#10B981]/10 border-emerald-200 dark:border-[#10B981]/30 text-emerald-700 dark:text-[#10B981]'
                : 'bg-slate-50 dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-slate-700 dark:text-slate-200'
            }`}
            title="Sign in or manage your local workspace email account"
          >
            <UserCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline max-w-[96px] truncate">
              {userAccount ? userAccount.name : 'Account'}
            </span>
          </button>

          {wallet.isConnected && wallet.address ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setWalletMenuOpen((v) => !v)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 dark:hover:border-slate-600 text-xs font-medium text-slate-900 dark:text-slate-100 transition-colors min-h-[38px] whitespace-nowrap"
              >
                <span className="hidden sm:inline font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  {wallet.isDemo
                    ? `Sample ${formatNumber(wallet.ethBalance ?? 0, 4)} ETH`
                    : wallet.ethBalance !== null
                    ? `${formatNumber(wallet.ethBalance, 4)} ETH`
                    : 'Balance Unavailable'}
                </span>
                <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {shortenAddress(wallet.address)}
                </span>
                {wallet.isDemo && (
                  <span className="text-[11px] text-[#0052FF] dark:text-[#38BDF8] font-medium">Demo</span>
                )}
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {walletMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-xl p-2 z-50">
                  <div className="px-3 py-2 border-b border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {wallet.isDemo ? 'Demo Wallet Mode' : 'Connected EVM Wallet'}
                    </div>
                    <div className="mt-1 text-xs font-mono text-slate-900 dark:text-slate-100 break-all">
                      {wallet.address}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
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
                      className="w-full mt-1 flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors text-left"
                    >
                      <Wallet className="w-3.5 h-3.5 text-[#0052FF]" />
                      <span>Switch to Browser Wallet</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setWalletMenuOpen(false);
                      onDisconnect();
                    }}
                    className="w-full mt-1 flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-red-600 dark:text-[#EF4444] hover:bg-red-50 dark:hover:bg-[#1E293B] transition-colors text-left"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Disconnect</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onConnectDemo}
                className="hidden sm:inline-flex px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 dark:hover:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors min-h-[38px] whitespace-nowrap"
              >
                Demo Wallet
              </button>
              <button
                type="button"
                onClick={() => {
                  onConnectBrowser();
                }}
                disabled={wallet.isConnecting}
                title={
                  userAccount
                    ? 'Connect Web3 wallet alongside your email account for on-chain profiling and receipts'
                    : 'Connect a Web3 wallet for on-chain analytics'
                }
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors min-h-[38px] whitespace-nowrap disabled:opacity-60"
              >
                <Wallet className="w-3.5 h-3.5 shrink-0" />
                <span>{wallet.isConnecting ? 'Connecting...' : 'Connect Wallet'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {wallet.error && (
        <div className="px-4 md:px-6 py-2 bg-red-50 dark:bg-[#EF4444]/10 border-t border-red-200 dark:border-[#EF4444]/30 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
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
