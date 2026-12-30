import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  AtSign,
  Bookmark,
  CheckCircle2,
  CreditCard,
  Crown,
  ExternalLink,
  HardDrive,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldOff,
  Sparkles,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import { CHAIN_CONFIGS, EVM_BLOCKSCOUT_CHAINS } from '../../data/chains';
import { SHOW_PRO_PUBLIC } from '../../data/masterConfig';
import {
  DEMO_SOLANA_ADDRESS,
  DEMO_WALLET_ADDRESS,
  FALLBACK_SOLANA_PROFILE,
  FALLBACK_WALLET_PROFILE,
} from '../../data/fallbackData';
import {
  fetchEvmWalletProfile,
  fetchSolanaWalletProfile,
  getModuleProvenance,
  resolveWeb3Identity,
} from '../../services/api';
import type {
  BlockscoutChainKey,
  ChainKey,
  ResolvedIdentity,
  SolanaWalletProfile,
  SpecificChainKey,
  WalletProfileData,
} from '../../types';
import {
  formatNumber,
  formatTimeAgo,
  formatTokenAmount,
  formatUsd,
  isValidEvmAddress,
  isValidSolanaAddress,
  shortenAddress,
} from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import {
  loadWalletWatchlist,
  saveWalletWatchlist,
  type WatchlistedWallet,
} from '../../utils/storage';
import { DataProvenanceBadge } from '../DataProvenanceBadge';
import {
  clearRecentWalletLookups,
  getRecentWalletLookups,
  recordRecentWalletLookup,
  type RecentWalletLookup,
} from '../../services/retentionStore';

interface WalletProfilerProps {
  globalSelectedChain: ChainKey;
  connectedAddress: string | null;
  initialTarget?: { address: string; chainKey: SpecificChainKey } | null;
  livePrices: Record<string, number>;
  isPro: boolean;
  hardwareWalletUrl: string;
  fiatOnRampUrl: string;
  approvalRevokerUrl: string;
  onOpenProModal: () => void;
  onScanToken?: (address: string, chainKey: SpecificChainKey) => void;
  onAskIntelligence?: (question: string) => void;
}

function toBlockscoutChain(chain: ChainKey | SpecificChainKey | undefined): BlockscoutChainKey {
  if (chain && EVM_BLOCKSCOUT_CHAINS.includes(chain as BlockscoutChainKey)) {
    return chain as BlockscoutChainKey;
  }
  return 'ethereum';
}

export const WalletProfiler: React.FC<WalletProfilerProps> = ({
  globalSelectedChain,
  connectedAddress,
  initialTarget,
  livePrices,
  isPro,
  hardwareWalletUrl,
  fiatOnRampUrl,
  approvalRevokerUrl,
  onOpenProModal,
  onScanToken,
  onAskIntelligence,
}) => {
  const initialEvmChain: BlockscoutChainKey = toBlockscoutChain(
    initialTarget?.chainKey || globalSelectedChain
  );

  const [addressInput, setAddressInput] = useState(
    initialTarget?.address || connectedAddress || DEMO_WALLET_ADDRESS
  );
  const [evmChain, setEvmChain] = useState<BlockscoutChainKey>(initialEvmChain);
  const [detectedMode, setDetectedMode] = useState<'evm' | 'solana'>(
    initialTarget?.chainKey === 'solana' ? 'solana' : 'evm'
  );

  const [evmProfile, setEvmProfile] = useState<WalletProfileData | null>(null);
  const [solanaProfile, setSolanaProfile] = useState<SolanaWalletProfile | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [nameInput, setNameInput] = useState('vitalik.eth');
  const [resolvedId, setResolvedId] = useState<ResolvedIdentity | null>(null);
  const [resolving, setResolving] = useState(false);

  const [watchlist, setWatchlist] = useState<WatchlistedWallet[]>(() =>
    loadWalletWatchlist(connectedAddress)
  );
  const [recentLookups, setRecentLookups] = useState<RecentWalletLookup[]>(() =>
    getRecentWalletLookups()
  );
  const [watchLabel, setWatchLabel] = useState('');

  useEffect(() => {
    setWatchlist(loadWalletWatchlist(connectedAddress));
  }, [connectedAddress]);

  const handleAddToWatchlist = () => {
    const cleanAddr = addressInput.trim();
    if (!isValidEvmAddress(cleanAddr) && !isValidSolanaAddress(cleanAddr)) return;
    if (watchlist.some((w) => w.address.toLowerCase() === cleanAddr.toLowerCase())) return;
    if (!isPro && watchlist.length >= 2) {
      onOpenProModal();
      return;
    }
    const next: WatchlistedWallet[] = [
      {
        address: cleanAddr,
        label: watchLabel.trim() || shortenAddress(cleanAddr, 5),
        chain: isValidSolanaAddress(cleanAddr) ? 'solana' : evmChain,
        addedAt: new Date().toISOString(),
      },
      ...watchlist,
    ];
    setWatchlist(next);
    saveWalletWatchlist(next, connectedAddress);
    setWatchLabel('');
  };

  const handleRemoveWatchlist = (addr: string) => {
    const next = watchlist.filter((w) => w.address.toLowerCase() !== addr.toLowerCase());
    setWatchlist(next);
    saveWalletWatchlist(next, connectedAddress);
  };

  const inspectAddress = async (target: string, preferredEvmChain?: BlockscoutChainKey) => {
    const trimmed = target.trim();
    if (isValidEvmAddress(trimmed)) {
      setErrorMsg(null);
      setDetectedMode('evm');
      setIsLoading(true);
      const targetChain = preferredEvmChain || evmChain;
      setEvmChain(targetChain);
      const res = await fetchEvmWalletProfile(targetChain, trimmed);
      setEvmProfile(res.data);
      setSolanaProfile(null);
      if (res.data) {
        setRecentLookups(
          recordRecentWalletLookup({
            address: trimmed,
            chain: targetChain,
            nativeBalance: formatNumber(res.data.nativeBalance || 0, 3),
            nativeSymbol: res.data.nativeSymbol || 'ETH',
            txCount: res.data.txCount || 0,
            inspectedAt: new Date().toISOString(),
          })
        );
      }
      setIsLoading(false);
      return;
    }

    if (isValidSolanaAddress(trimmed)) {
      setErrorMsg(null);
      setDetectedMode('solana');
      setIsLoading(true);
      const res = await fetchSolanaWalletProfile(trimmed);
      setSolanaProfile(res.data);
      setEvmProfile(null);
      if (res.data) {
        setRecentLookups(
          recordRecentWalletLookup({
            address: trimmed,
            chain: 'solana',
            nativeBalance: formatNumber(res.data.solBalance || 0, 3),
            nativeSymbol: 'SOL',
            txCount: res.data.signatures?.length || 0,
            inspectedAt: new Date().toISOString(),
          })
        );
      }
      setIsLoading(false);
      return;
    }

    setErrorMsg('Enter a valid EVM (0x...) or Solana (Base58) wallet address.');
  };

  useEffect(() => {
    if (initialTarget) {
      setAddressInput(initialTarget.address);
      if (initialTarget.chainKey === 'solana') {
        inspectAddress(initialTarget.address);
      } else {
        const bChain = toBlockscoutChain(initialTarget.chainKey);
        inspectAddress(initialTarget.address, bChain);
      }
      return;
    }
    const initial = connectedAddress || DEMO_WALLET_ADDRESS;
    setAddressInput(initial);
    inspectAddress(initial, toBlockscoutChain(globalSelectedChain));
  }, [initialTarget, connectedAddress]);

  const handleSubmitAddress = (e: React.FormEvent) => {
    e.preventDefault();
    inspectAddress(addressInput);
  };

  const handleResolveIdentity = async (targetName: string) => {
    const clean = targetName.trim();
    if (!clean) return;
    setResolving(true);
    const res = await resolveWeb3Identity(clean);
    setResolvedId(res);
    setResolving(false);
  };

  const nativeUsdPrice =
    evmProfile?.nativeSymbol === 'POL'
      ? livePrices.POL || 0.0559
      : evmProfile?.nativeSymbol === 'BNB'
      ? livePrices.BNB || 460.63
      : evmProfile?.nativeSymbol === 'AVAX'
      ? livePrices.AVAX || 5.62
      : evmProfile?.nativeSymbol === 'MNT'
      ? livePrices.MNT || 0.1838
      : livePrices.ETH || 1577.21;

  const safeHwUrl = sanitizeExternalUrl(hardwareWalletUrl);
  const safeOnRampUrl = sanitizeExternalUrl(fiatOnRampUrl);
  const safeRevokeUrl = sanitizeExternalUrl(approvalRevokerUrl);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Multi-Chain Wallet Profiler &amp; Name Resolver
          </h2>
          <DataProvenanceBadge
            provenance={
              evmProfile?.provenance ||
              solanaProfile?.provenance ||
              getModuleProvenance(['src-blockscout', 'src-solana-rpc'], 'Blockscout / Solana RPC')
            }
          />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Auto-detects EVM (8 Blockscout networks) and Solana (Base58) addresses, plus resolves .eth and .base.eth Web3 identities.
        </p>
      </div>

      {/* Wallet Intelligence & Quick Benchmarks */}
      <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Wallet Intelligence &amp; Quick Benchmarks
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Jump directly to reference EVM/Solana wallets or analyze portfolio risk across {EVM_BLOCKSCOUT_CHAINS.length + 1} supported networks.
            </p>
          </div>
          {onAskIntelligence && (
            <button
              type="button"
              onClick={() =>
                onAskIntelligence(
                  `Provide a smart on-chain wallet hygiene and portfolio allocation review framework covering approval revocations, hardware storage isolation, stablecoin yield reserves, and multi-chain diversification${
                    addressInput ? ` for ${shortenAddress(addressInput, 5)}` : ''
                  }.`
                )
              }
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF]/20 border border-[#0052FF]/25 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI Wallet Strategy</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          <div className="lg:col-span-5 grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Networks</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {EVM_BLOCKSCOUT_CHAINS.length + 1}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">EVM + SOL</p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Watchlist</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8] mt-0.5">
                {watchlist.length}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Saved locally</p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Active Mode</p>
              <p className="text-sm font-bold font-mono text-emerald-600 dark:text-[#10B981] mt-1">
                {detectedMode === 'solana' ? 'Solana' : CHAIN_CONFIGS[evmChain].shortName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Auto-detect</p>
            </div>
          </div>

          <div className="lg:col-span-7 p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              One-Click Reference Wallets
            </span>
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Vitalik (EVM)', address: DEMO_WALLET_ADDRESS, chain: 'ethereum' as const },
                { label: 'Base Benchmark', address: DEMO_WALLET_ADDRESS, chain: 'base' as const },
                { label: 'Arbitrum Benchmark', address: DEMO_WALLET_ADDRESS, chain: 'arbitrum' as const },
                { label: 'Solana Reference', address: DEMO_SOLANA_ADDRESS, chain: 'solana' as const },
                ...(connectedAddress
                  ? [{ label: 'My Connected Wallet', address: connectedAddress, chain: evmChain }]
                  : []),
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setAddressInput(preset.address);
                    void inspectAddress(
                      preset.address,
                      preset.chain === 'solana' ? undefined : preset.chain
                    );
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {recentLookups.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Recent Wallet Lookups ({recentLookups.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  clearRecentWalletLookups();
                  setRecentLookups([]);
                }}
                className="text-xs text-slate-500 hover:text-rose-500 dark:text-slate-400 dark:hover:text-rose-400"
              >
                Clear History
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {recentLookups.map((item) => (
                <button
                  key={`${item.chain}:${item.address}`}
                  type="button"
                  onClick={() => {
                    setAddressInput(item.address);
                    void inspectAddress(
                      item.address,
                      item.chain === 'solana' ? undefined : (item.chain as BlockscoutChainKey)
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <span className="font-sans font-semibold text-[#0052FF] dark:text-[#38BDF8] uppercase">
                    {item.chain === 'ethereum' ? 'ETH' : item.chain === 'solana' ? 'SOL' : item.chain}
                  </span>
                  <span>{shortenAddress(item.address, 4)}</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {item.nativeBalance} {item.nativeSymbol}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Address Inspector + Identity Resolver Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3.5 shadow-sm dark:shadow-none">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              Wallet Address Inspector (EVM &amp; Solana Auto-Detect)
            </span>
            <span className="text-xs text-[#0052FF] dark:text-[#38BDF8] font-mono">
              Mode:{' '}
              {detectedMode === 'solana'
                ? 'Solana Mainnet RPC'
                : `${CHAIN_CONFIGS[evmChain].shortName} Blockscout`}
            </span>
          </div>

          <form onSubmit={handleSubmitAddress} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={addressInput}
                onChange={(e) => setAddressInput(e.target.value)}
                placeholder="Paste EVM (0x...) or Solana address..."
                className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="px-5 py-2.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-sm font-semibold text-white transition-colors whitespace-nowrap min-h-[42px] disabled:opacity-60"
            >
              {isLoading ? 'Scanning...' : 'Inspect'}
            </button>
          </form>

          {/* EVM Chain Switcher */}
          <div className="flex flex-wrap items-center gap-1.5">
            {EVM_BLOCKSCOUT_CHAINS.map((cKey) => (
              <button
                key={cKey}
                type="button"
                onClick={() => {
                  setEvmChain(cKey);
                  if (isValidEvmAddress(addressInput)) {
                    inspectAddress(addressInput, cKey);
                  } else {
                    setAddressInput(connectedAddress || DEMO_WALLET_ADDRESS);
                    inspectAddress(connectedAddress || DEMO_WALLET_ADDRESS, cKey);
                  }
                }}
                className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors ${
                  detectedMode === 'evm' && evmChain === cKey
                    ? 'bg-[#0052FF] border-[#0052FF] text-white'
                    : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:text-white'
                }`}
              >
                {CHAIN_CONFIGS[cKey].shortName}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                setAddressInput(DEMO_SOLANA_ADDRESS);
                inspectAddress(DEMO_SOLANA_ADDRESS);
              }}
              className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors ${
                detectedMode === 'solana'
                  ? 'bg-[#0052FF]/15 border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                  : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-slate-400'
              }`}
            >
              Solana Sample
            </button>

            {connectedAddress && (
              <button
                type="button"
                onClick={() => {
                  setAddressInput(connectedAddress);
                  inspectAddress(connectedAddress);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs text-slate-700 dark:text-slate-200"
              >
                <Wallet className="w-3 h-3 text-[#0052FF]" />
                <span>Connected ({shortenAddress(connectedAddress)})</span>
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="text-xs text-rose-600 dark:text-[#EF4444] font-medium">
              {errorMsg}
            </div>
          )}
        </section>

        {/* Web3 Identity Resolver */}
        <section className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
            <AtSign className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
            <span>Web3 Identity Resolver (.eth &amp; .base.eth)</span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleResolveIdentity(nameInput);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="vitalik.eth or jesse.base.eth"
              className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
            />
            <button
              type="submit"
              disabled={resolving}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-[#1E293B] hover:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              {resolving ? 'Resolving...' : 'Resolve'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {['vitalik.eth', 'jesse.base.eth', 'base.eth'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setNameInput(sample);
                  handleResolveIdentity(sample);
                }}
                className="px-2.5 py-1 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] font-mono text-slate-700 dark:text-slate-300"
              >
                {sample}
              </button>
            ))}
          </div>

          {resolvedId && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">{resolvedId.source}</span>
                {resolvedId.address && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!resolvedId.address) return;
                      setAddressInput(resolvedId.address);
                      inspectAddress(resolvedId.address);
                    }}
                    className="text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
                  >
                    Inspect Address →
                  </button>
                )}
              </div>
              <div className="font-mono text-slate-900 dark:text-white break-all">
                {resolvedId.address || 'No address bound to this name.'}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Saved Wallet Watchlist */}
      <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3 shadow-sm dark:shadow-none">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
            <Bookmark className="w-4 h-4 text-[#0052FF]" />
            <span>Saved Wallet Watchlist</span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              ·{' '}
              {!SHOW_PRO_PUBLIC
                ? `${watchlist.length} Saved`
                : isPro
                ? `${watchlist.length} Saved (Unlimited Pro)`
                : `${watchlist.length}/2 Free Slots`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={watchLabel}
              onChange={(e) => setWatchLabel(e.target.value)}
              placeholder="Label (e.g. Research Wallet)"
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[13px] text-slate-900 dark:text-white placeholder-slate-400 w-44 focus:outline-none focus:border-[#0052FF]"
            />
            <button
              type="button"
              onClick={handleAddToWatchlist}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-white whitespace-nowrap"
            >
              {!isPro && watchlist.length >= 2 ? (
                <>
                  <Crown className="w-3.5 h-3.5 text-[#F59E0B]" />
                  <span>Unlock Unlimited</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Save Active Wallet</span>
                </>
              )}
            </button>
          </div>
        </div>

        {watchlist.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {watchlist.map((w) => (
              <div
                key={w.address}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    setAddressInput(w.address);
                    inspectAddress(
                      w.address,
                      w.chain !== 'solana' ? toBlockscoutChain(w.chain as SpecificChainKey) : undefined
                    );
                  }}
                  className="text-left hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                >
                  <span className="font-medium text-slate-900 dark:text-white">{w.label}</span>
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {shortenAddress(w.address, 4)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveWatchlist(w.address)}
                  aria-label={`Remove ${w.label}`}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No wallets watchlisted yet. Save any EVM or Solana address above for 1-click balance tracking.
          </p>
        )}
      </section>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] animate-pulse"
            />
          ))}
        </div>
      )}

      {/* DATA UNAVAILABLE BANNER (EVM or Solana) */}
      {!isLoading &&
        ((detectedMode === 'evm' && evmProfile?.dataUnavailable) ||
          (detectedMode === 'solana' && solanaProfile?.dataUnavailable)) && (
          <section className="p-5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Data Unavailable on Free RPC</span>
            </div>
            <p className="text-xs text-amber-900/80 dark:text-amber-200/80 leading-relaxed">
              {(detectedMode === 'evm' ? evmProfile?.errorMessage : solanaProfile?.errorMessage) ||
                'The public Blockscout or Solana JSON-RPC endpoint is temporarily unreachable or rate-limited. Qryntex refuses to display fabricated wallet balances.'}
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => inspectAddress(addressInput)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0052FF] text-xs font-semibold text-white"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Live Lookup</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (detectedMode === 'solana') {
                    setSolanaProfile({ ...FALLBACK_SOLANA_PROFILE, isFallback: true, dataUnavailable: false });
                  } else {
                    setEvmProfile({ ...FALLBACK_WALLET_PROFILE, chainKey: evmChain, isFallback: true, dataUnavailable: false });
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-amber-300 dark:border-amber-500/40 text-xs font-semibold text-amber-800 dark:text-amber-300"
              >
                Load Sample Demo Snapshot
              </button>
            </div>
          </section>
        )}

      {/* EVM PROFILE VIEW */}
      {!isLoading && detectedMode === 'evm' && evmProfile && !evmProfile.dataUnavailable && (
        <>
          {evmProfile.isFallback && (
            <div className="px-4 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
              Showing explicit Demo Snapshot data for layout preview. Connect or retry when public Blockscout APIs respond.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-sm dark:shadow-none">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Native {CHAIN_CONFIGS[evmProfile.chainKey].shortName} Balance
              </div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {formatNumber(evmProfile.nativeBalance, 4)} {evmProfile.nativeSymbol}
              </div>
              <div className="mt-1.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                ≈ {formatUsd(evmProfile.nativeBalance * nativeUsdPrice)}
              </div>
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-sm dark:shadow-none">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Indexed ERC-20 &amp; Activity
              </div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {evmProfile.tokenCount} Tokens · {evmProfile.txCount} Recent Txs
              </div>
              <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{evmProfile.isContract ? 'Smart Contract' : 'EOA Wallet'}</span>
                <span aria-hidden="true">·</span>
                {(() => {
                  const explorerAddrUrl = sanitizeExternalUrl(
                    `${CHAIN_CONFIGS[evmProfile.chainKey].explorerUrl}/address/${evmProfile.address}`
                  );
                  return (
                    <a
                      href={explorerAddrUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => openExternalUrl(e, explorerAddrUrl)}
                      className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                    >
                      <span>Blockscout</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  );
                })()}
              </div>
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-sm dark:shadow-none">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {CHAIN_CONFIGS[evmProfile.chainKey].shortName} Activity Score
                </span>
                <Activity className="w-4 h-4 text-[#0052FF]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-[#10B981]">
                  {evmProfile.activityScore}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">/ 100</span>
              </div>
              <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Txs {evmProfile.scoreBreakdown.txScore}/50 · Tokens{' '}
                {evmProfile.scoreBreakdown.tokenDiversityScore}/30 · Balance{' '}
                {evmProfile.scoreBreakdown.holdingScore}/20
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <section className="xl:col-span-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
              <div className="p-4 border-b border-slate-200 dark:border-[#1E293B]">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  ERC-20 Token Portfolio
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Token balances on {CHAIN_CONFIGS[evmProfile.chainKey].shortName} for{' '}
                  {shortenAddress(evmProfile.address)}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                      <th className="py-3 px-4">Token</th>
                      <th className="py-3 px-4 text-right">Balance</th>
                      <th className="py-3 px-4 text-right">Price</th>
                      <th className="py-3 px-4 text-right">Value</th>
                      {onScanToken && <th className="py-3 px-4 text-right">Safety</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                    {evmProfile.tokens.map((item, idx) => {
                      const decimals = Number(item.token?.decimals || 18);
                      const amount = formatTokenAmount(item.value, decimals);
                      const rate = Number(item.token?.exchange_rate || 0);
                      const usdValue = amount * rate;
                      const tokenAddr =
                        item.token?.address ||
                        item.token?.address_hash ||
                        '';
                      const tokenKey = tokenAddr || item.token?.symbol || 'token';
                      return (
                        <tr
                          key={`${tokenKey}-${idx}`}
                          className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-11"
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {item.token?.symbol || 'TOKEN'}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                              {item.token?.name || 'Unknown ERC-20'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-200">
                            {formatNumber(amount, amount > 100 ? 2 : 4)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                            {rate > 0 ? formatUsd(rate) : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-medium text-slate-900 dark:text-white">
                            {usdValue > 0 ? formatUsd(usdValue) : '—'}
                          </td>
                          {onScanToken && (
                            <td className="py-3.5 px-4 text-right">
                              {isValidEvmAddress(tokenAddr) ? (
                                <button
                                  type="button"
                                  onClick={() => onScanToken(tokenAddr, evmProfile.chainKey)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0052FF]/10 hover:bg-[#0052FF] text-[#0052FF] dark:text-[#38BDF8] hover:text-white border border-[#0052FF]/30 text-xs font-semibold transition-colors"
                                >
                                  <ShieldAlert className="w-3 h-3" />
                                  <span>Scan</span>
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                    {evmProfile.tokens.length === 0 && (
                      <tr>
                        <td
                          colSpan={onScanToken ? 5 : 4}
                          className="py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                        >
                          No ERC-20 token holdings indexed on{' '}
                          {CHAIN_CONFIGS[evmProfile.chainKey].shortName}.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="xl:col-span-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
              <div className="p-4 border-b border-slate-200 dark:border-[#1E293B]">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Recent Transactions
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Latest calls &amp; transfers on {CHAIN_CONFIGS[evmProfile.chainKey].shortName}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                      <th className="py-3 px-4">Tx Hash</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                    {evmProfile.transactions.map((tx, idx) => {
                      const ok = tx.status === 'ok';
                      const txUrl = sanitizeExternalUrl(
                        `${CHAIN_CONFIGS[evmProfile.chainKey].explorerUrl}/tx/${tx.hash}`
                      );
                      return (
                        <tr
                          key={`${tx.hash || 'tx'}-${idx}`}
                          className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-11"
                        >
                          <td className="py-3.5 px-4 font-mono text-xs">
                            <a
                              href={txUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => openExternalUrl(e, txUrl)}
                              className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                            >
                              <span>{shortenAddress(tx.hash, 5)}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono text-slate-600 dark:text-slate-300 truncate max-w-[140px]">
                            {tx.method || tx.tx_types?.[0] || 'transfer'}
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 font-medium ${
                                ok
                                  ? 'text-emerald-600 dark:text-[#10B981]'
                                  : 'text-rose-600 dark:text-[#EF4444]'
                              }`}
                            >
                              {ok ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5" />
                              )}
                              <span>{ok ? 'Confirmed' : 'Reverted'}</span>
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                            {formatTimeAgo(tx.timestamp)}
                          </td>
                        </tr>
                      );
                    })}
                    {evmProfile.transactions.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                          No recent transactions indexed on{' '}
                          {CHAIN_CONFIGS[evmProfile.chainKey].shortName}.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}

      {/* SOLANA PROFILE VIEW */}
      {!isLoading &&
        detectedMode === 'solana' &&
        solanaProfile &&
        !solanaProfile.dataUnavailable && (
          <div className="space-y-6">
            {solanaProfile.isFallback && (
              <div className="px-4 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
                Showing explicit Demo Snapshot data for Solana preview.
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-sm dark:shadow-none">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Native Solana Balance
                </div>
                <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatNumber(solanaProfile.solBalance, 4)} SOL
                </div>
                <div className="mt-1.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  ≈ {formatUsd(solanaProfile.solBalance * (livePrices.SOL || 60.31))}
                </div>
              </div>

              <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-sm dark:shadow-none">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Recent Signatures Indexed
                </div>
                <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {solanaProfile.signatures.length} Transactions
                </div>
                <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  Via Solana Mainnet-Beta JSON-RPC
                </div>
              </div>

              <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-sm dark:shadow-none">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Solana Account Explorer
                </div>
                <div className="mt-2 text-xs font-mono text-slate-700 dark:text-slate-200 break-all">
                  {solanaProfile.address}
                </div>
                {(() => {
                  const solscanAccUrl = sanitizeExternalUrl(
                    `https://solscan.io/account/${solanaProfile.address}`
                  );
                  return (
                    <a
                      href={solscanAccUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => openExternalUrl(e, solscanAccUrl)}
                      className="mt-2 inline-flex items-center gap-1 text-xs text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                    >
                      <span>Open on Solscan</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  );
                })()}
              </div>
            </div>

            <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
              <div className="p-4 border-b border-slate-200 dark:border-[#1E293B]">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Recent Solana Transaction Signatures
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Live slot confirmations for {shortenAddress(solanaProfile.address, 6)}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                      <th className="py-3 px-4">Signature</th>
                      <th className="py-3 px-4 text-right">Slot</th>
                      <th className="py-3 px-4">Confirmation</th>
                      <th className="py-3 px-4 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                    {solanaProfile.signatures.map((sig, idx) => {
                      const ok = sig.err === null;
                      const solTxUrl = sanitizeExternalUrl(
                        `https://solscan.io/tx/${sig.signature}`
                      );
                      return (
                        <tr
                          key={`${sig.signature || 'sig'}-${idx}`}
                          className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-11"
                        >
                          <td className="py-3.5 px-4 font-mono text-xs">
                            <a
                              href={solTxUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => openExternalUrl(e, solTxUrl)}
                              className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                            >
                              <span>{shortenAddress(sig.signature, 8)}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                            {sig.slot.toLocaleString()}
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 font-medium ${
                                ok
                                  ? 'text-emerald-600 dark:text-[#10B981]'
                                  : 'text-rose-600 dark:text-[#EF4444]'
                              }`}
                            >
                              {ok ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5" />
                              )}
                              <span>{ok ? sig.confirmationStatus || 'Finalized' : 'Error'}</span>
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                            {sig.blockTime ? formatTimeAgo(sig.blockTime) : 'Recent'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

      {/* Partner Security & On-Ramp Toolkit */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <a
          href={safeHwUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => openExternalUrl(e, safeHwUrl)}
          className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] flex items-center justify-between gap-3 transition-colors shadow-sm dark:shadow-none"
        >
          <div className="flex items-center gap-3">
            <HardDrive className="w-4 h-4 text-[#0052FF] shrink-0" />
            <div className="text-xs">
              <div className="font-semibold text-slate-900 dark:text-white">
                Hardware Cold Storage
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                Secure EVM &amp; Solana keys offline
              </div>
            </div>
          </div>
          <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </a>

        <a
          href={safeOnRampUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => openExternalUrl(e, safeOnRampUrl)}
          className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#10B981] flex items-center justify-between gap-3 transition-colors shadow-sm dark:shadow-none"
        >
          <div className="flex items-center gap-3">
            <CreditCard className="w-4 h-4 text-[#10B981] shrink-0" />
            <div className="text-xs">
              <div className="font-semibold text-slate-900 dark:text-white">
                Fiat On-Ramp Guides
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                Direct multi-chain fiat onboarding rails
              </div>
            </div>
          </div>
          <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </a>

        <a
          href={safeRevokeUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => openExternalUrl(e, safeRevokeUrl)}
          className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#F59E0B] flex items-center justify-between gap-3 transition-colors shadow-sm dark:shadow-none"
        >
          <div className="flex items-center gap-3">
            <ShieldOff className="w-4 h-4 text-[#F59E0B] shrink-0" />
            <div className="text-xs">
              <div className="font-semibold text-slate-900 dark:text-white">
                Token Approval Guard
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                Revoke stale ERC-20 allowances
              </div>
            </div>
          </div>
          <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </a>
      </section>
    </div>
  );
};
