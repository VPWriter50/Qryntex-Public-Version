import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { SQRYNM_CONFIG } from '../data/sqrynmConfig';
import { openExternalUrl, sanitizeExternalUrl } from '../utils/links';

interface SqrynmSectionProps {
  onBackToMain?: () => void;
}

interface SqrynmOnChainState {
  statusLabel: string;
  clearingPrice: string;
  auctionProgress: string;
  auctionSupply: string;
  bidVolume: string;
  totalCommittedEth: string;
  auctionEndInfo: string;
  graduationStatus: string;
  holdersCount: string | null;
  verifiedSupply: string | null;
  lastCheckedIso: string | null;
  loading: boolean;
  sourceLabel: string;
}

const INITIAL_AUCTION_STATE: SqrynmOnChainState = {
  statusLabel: 'Checking Ethereum Mainnet...',
  clearingPrice: 'Data unavailable',
  auctionProgress: 'Data unavailable',
  auctionSupply: `${SQRYNM_CONFIG.ccaAllocationDisplay} (Allocation)`,
  bidVolume: 'Data unavailable',
  totalCommittedEth: 'Data unavailable',
  auctionEndInfo: 'Data unavailable',
  graduationStatus: 'Data unavailable',
  holdersCount: null,
  verifiedSupply: null,
  lastCheckedIso: null,
  loading: true,
  sourceLabel: 'Ethereum Mainnet Blockscout + PublicNode RPC',
};

const ETH_RPC_URL = 'https://ethereum-rpc.publicnode.com';
const BLOCKSCOUT_TOKEN_URL = `https://eth.blockscout.com/api/v2/tokens/${SQRYNM_CONFIG.tokenContract}`;
const BLOCKSCOUT_AUCTION_URL = `https://eth.blockscout.com/api/v2/addresses/${SQRYNM_CONFIG.auctionContract}`;

function formatBigIntTokenBalance(weiStr: string, decimals = 18): string {
  try {
    const val = BigInt(weiStr);
    if (val === 0n) return '0';
    const base = 10n ** BigInt(decimals);
    const whole = val / base;
    return whole.toLocaleString('en-US');
  } catch {
    return 'Data unavailable';
  }
}

export const SqrynmSection: React.FC<SqrynmSectionProps> = ({ onBackToMain }) => {
  const [copiedField, setCopiedField] = useState<'token' | 'auction' | null>(null);
  const [auctionState, setAuctionState] = useState<SqrynmOnChainState>(INITIAL_AUCTION_STATE);

  const fetchOnChainAuctionTelemetry = useCallback(async () => {
    setAuctionState((prev) => ({ ...prev, loading: true }));
    const nowIso = new Date().toISOString();

    try {
      const [tokenRes, addrRes, rpcBalanceRes] = await Promise.all([
        fetch(BLOCKSCOUT_TOKEN_URL, { signal: AbortSignal.timeout(7000) })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch(BLOCKSCOUT_AUCTION_URL, { signal: AbortSignal.timeout(7000) })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch(ETH_RPC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'eth_call',
            params: [
              {
                to: SQRYNM_CONFIG.tokenContract,
                // balanceOf(SQRYNM_CONFIG.auctionContract)
                data: `0x70a08231000000000000000000000000${SQRYNM_CONFIG.auctionContract
                  .replace(/^0x/i, '')
                  .toLowerCase()}`,
              },
              'latest',
            ],
          }),
          signal: AbortSignal.timeout(7000),
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      const tokenTotalSupply =
        tokenRes?.total_supply
          ? `${formatBigIntTokenBalance(String(tokenRes.total_supply), SQRYNM_CONFIG.decimals)} SQRYNM`
          : null;
      const holdersCount = tokenRes?.holders_count ? String(tokenRes.holders_count) : null;

      let auctionTokenBalStr = `${SQRYNM_CONFIG.ccaAllocationDisplay} (Allocated)`;
      if (rpcBalanceRes?.result && typeof rpcBalanceRes.result === 'string') {
        try {
          const bal = BigInt(rpcBalanceRes.result);
          if (bal > 0n) {
            auctionTokenBalStr = `${(bal / 10n ** 18n).toLocaleString('en-US')} SQRYNM (On-Chain Balance)`;
          } else {
            auctionTokenBalStr = `${SQRYNM_CONFIG.ccaAllocationDisplay} allocated (0 SQRYNM funded on-chain yet)`;
          }
        } catch {
          // keep default allocation string
        }
      }

      let committedEthDisplay = 'Data unavailable';
      let statusDisplay = 'Data unavailable';
      let bidVolDisplay = 'Data unavailable';

      if (addrRes) {
        const ethWei = BigInt(addrRes.coin_balance || '0');
        const ethFloat = Number(ethWei) / 1e18;
        const blockNum = addrRes.block_number_balance_updated_at
          ? ` (Block #${Number(addrRes.block_number_balance_updated_at).toLocaleString('en-US')})`
          : '';
        committedEthDisplay = `${ethFloat.toLocaleString('en-US', {
          maximumFractionDigits: 6,
        })} ETH${blockNum}`;

        if (addrRes.creation_status === 'success') {
          statusDisplay =
            addrRes.has_logs || addrRes.has_token_transfers || ethWei > 0n
              ? 'Contract Deployed · Activity Logged On-Chain'
              : 'Contract Deployed · Awaiting Funded Auction Bids';
        }
        if (!addrRes.has_logs && ethWei === 0n) {
          bidVolDisplay = '0 ETH (No on-chain bid logs yet)';
        }
      }

      setAuctionState({
        statusLabel: statusDisplay,
        clearingPrice: 'Data unavailable',
        auctionProgress: 'Data unavailable',
        auctionSupply: auctionTokenBalStr,
        bidVolume: bidVolDisplay,
        totalCommittedEth: committedEthDisplay,
        auctionEndInfo: 'Data unavailable',
        graduationStatus: 'Data unavailable',
        holdersCount,
        verifiedSupply: tokenTotalSupply,
        lastCheckedIso: nowIso,
        loading: false,
        sourceLabel:
          tokenRes || addrRes
            ? 'Live Ethereum Mainnet (Blockscout + PublicNode RPC)'
            : 'Ethereum Mainnet RPC Unavailable',
      });
    } catch {
      setAuctionState({
        ...INITIAL_AUCTION_STATE,
        statusLabel: 'Data unavailable',
        auctionSupply: SQRYNM_CONFIG.ccaAllocationDisplay,
        loading: false,
        lastCheckedIso: nowIso,
        sourceLabel: 'Ethereum Mainnet Read Failed',
      });
    }
  }, []);

  useEffect(() => {
    void fetchOnChainAuctionTelemetry();
  }, [fetchOnChainAuctionTelemetry]);

  const handleCopy = (field: 'token' | 'auction', value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedField(field);
    window.setTimeout(() => {
      setCopiedField((curr) => (curr === field ? null : curr));
    }, 1800);
  };

  const safeTokenEtherscan = sanitizeExternalUrl(SQRYNM_CONFIG.tokenEtherscanUrl);
  const safeAuctionEtherscan = sanitizeExternalUrl(SQRYNM_CONFIG.auctionEtherscanUrl);
  const safeVerifiedUniswap = SQRYNM_CONFIG.verifiedUniswapAuctionUrl
    ? sanitizeExternalUrl(SQRYNM_CONFIG.verifiedUniswapAuctionUrl)
    : null;

  return (
    <section
      id="sqrynm-section"
      aria-labelledby="sqrynm-heading"
      className="p-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-6 shadow-sm dark:shadow-none"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-2 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
              {SQRYNM_CONFIG.network}
            </span>
            <span aria-hidden="true">·</span>
            <span>{SQRYNM_CONFIG.standard} ({SQRYNM_CONFIG.decimals} Decimals)</span>
            <span aria-hidden="true">·</span>
            <span>Secondary Community Support Initiative</span>
          </div>

          <h2
            id="sqrynm-heading"
            className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight"
          >
            {SQRYNM_CONFIG.sectionTitle}
          </h2>

          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {SQRYNM_CONFIG.introCopy}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onBackToMain && (
            <button
              type="button"
              onClick={onBackToMain}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors min-h-[38px] whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
              <span>Return to Main QRYNTEX View</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchOnChainAuctionTelemetry()}
            disabled={auctionState.loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors min-h-[38px] whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${auctionState.loading ? 'animate-spin' : ''}`} />
            <span>Refresh On-Chain</span>
          </button>
        </div>
      </div>

      {/* Token Specification & Contracts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Core Constants & Allocation Split */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Token Name / Ticker</div>
              <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {SQRYNM_CONFIG.name} ({SQRYNM_CONFIG.symbol})
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Total Supply</div>
              <div className="mt-1 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {auctionState.verifiedSupply || SQRYNM_CONFIG.totalSupplyDisplay}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Network · Holders</div>
              <div className="mt-1 text-sm font-bold font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                {SQRYNM_CONFIG.network}
                {auctionState.holdersCount ? ` · ${auctionState.holdersCount} Holders` : ''}
              </div>
            </div>
          </div>

          {/* Allocation Split */}
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-3">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Fixed Supply Allocation Split (1,000,000,000 SQRYNM)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  50% · {SQRYNM_CONFIG.ccaAllocationDisplay}
                </div>
                <div className="text-slate-600 dark:text-slate-400">
                  Allocated for Uniswap Continuous Clearing Auction (CCA)
                </div>
              </div>
              <div className="space-y-1">
                <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  50% · {SQRYNM_CONFIG.reservedAllocationDisplay}
                </div>
                <div className="text-slate-600 dark:text-slate-400">
                  Strictly <strong className="text-amber-600 dark:text-[#F59E0B]">Planned / Reserved</strong> for future liquidity migration (not deployed unless verified on-chain)
                </div>
              </div>
            </div>
          </div>

          {/* Contract Copy Rows & Etherscan Links */}
          <div className="space-y-2.5 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <div className="min-w-0">
                <span className="text-slate-500 dark:text-slate-400 block">
                  SQRYNM Token Contract (ERC-20)
                </span>
                <span className="font-mono text-slate-900 dark:text-white break-all">
                  {SQRYNM_CONFIG.tokenContract}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy('token', SQRYNM_CONFIG.tokenContract)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
                >
                  {copiedField === 'token' ? (
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedField === 'token' ? 'Copied' : 'Copy Address'}</span>
                </button>
                <a
                  href={safeTokenEtherscan}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, safeTokenEtherscan)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#0052FF] hover:bg-blue-600 font-semibold text-white whitespace-nowrap"
                >
                  <span>Token Etherscan</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <div className="min-w-0">
                <span className="text-slate-500 dark:text-slate-400 block">
                  Uniswap CCA Auction Contract
                </span>
                <span className="font-mono text-slate-900 dark:text-white break-all">
                  {SQRYNM_CONFIG.auctionContract}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy('auction', SQRYNM_CONFIG.auctionContract)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
                >
                  {copiedField === 'auction' ? (
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedField === 'auction' ? 'Copied' : 'Copy Address'}</span>
                </button>
                <a
                  href={safeAuctionEtherscan}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, safeAuctionEtherscan)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-slate-900 dark:bg-[#1E293B] hover:bg-slate-800 font-semibold text-white whitespace-nowrap"
                >
                  <span>Auction Etherscan</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                {safeVerifiedUniswap && (
                  <a
                    href={safeVerifiedUniswap}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, safeVerifiedUniswap)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#0052FF] hover:bg-blue-600 font-semibold text-white whitespace-nowrap"
                  >
                    <span>Official Uniswap Auction</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
            <strong className="text-slate-800 dark:text-slate-200">About Uniswap CCA: </strong>
            {SQRYNM_CONFIG.ccaPlainExplanation}
          </p>
        </div>

        {/* Right: Compact Auction Info Panel */}
        <div className="lg:col-span-5 p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-[#1E293B]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                CCA Auction On-Chain Telemetry
              </h3>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {auctionState.lastCheckedIso
                  ? `Checked ${new Date(auctionState.lastCheckedIso).toLocaleTimeString()}`
                  : 'Syncing...'}
              </span>
            </div>

            <dl className="divide-y divide-slate-200 dark:divide-[#1E293B] text-xs">
              {(
                [
                  { label: 'Auction status', value: auctionState.statusLabel },
                  { label: 'Current clearing price', value: auctionState.clearingPrice },
                  { label: 'Auction progress', value: auctionState.auctionProgress },
                  { label: 'Auction supply', value: auctionState.auctionSupply },
                  { label: 'Bid volume', value: auctionState.bidVolume },
                  { label: 'Total committed ETH', value: auctionState.totalCommittedEth },
                  { label: 'Auction end info', value: auctionState.auctionEndInfo },
                  { label: 'Graduation status', value: auctionState.graduationStatus },
                ] as const
              ).map((row) => {
                const isUnavailable = row.value === 'Data unavailable';
                return (
                  <div
                    key={row.label}
                    className="py-2 flex items-center justify-between gap-3"
                  >
                    <dt className="text-slate-500 dark:text-slate-400 shrink-0">{row.label}</dt>
                    <dd className="text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                      {isUnavailable ? (
                        <a
                          href={safeAuctionEtherscan}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, safeAuctionEtherscan)}
                          className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-[#0052FF] dark:hover:text-[#38BDF8] underline"
                        >
                          <span>Data unavailable (Etherscan)</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        row.value
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{auctionState.sourceLabel}</span>
            <a
              href={safeAuctionEtherscan}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => openExternalUrl(e, safeAuctionEtherscan)}
              className="inline-flex items-center gap-1 font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline whitespace-nowrap"
            >
              <span>Inspect Auction Contract</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>

      {/* Verbatim Risk & Non-Utility Disclosure */}
      <div className="p-3.5 rounded-lg bg-amber-50/70 dark:bg-[#070B12] border border-amber-200 dark:border-[#F59E0B]/40 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
        <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
        <p>{SQRYNM_CONFIG.disclosureText}</p>
      </div>
    </section>
  );
};
