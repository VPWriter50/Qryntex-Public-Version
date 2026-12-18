import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Layers,
  X,
} from 'lucide-react';
import { SQRYNM_CONFIG } from '../data/sqrynmConfig';
import { openExternalUrl, sanitizeExternalUrl } from '../utils/links';

interface SqrynmTopHighlightProps {
  onOpenFullSqrynm: () => void;
  variant?: 'sidebar' | 'drawer';
}

export const SqrynmTopHighlight: React.FC<SqrynmTopHighlightProps> = ({
  onOpenFullSqrynm,
  variant = 'sidebar',
}) => {
  const [minimized, setMinimized] = useState(false);
  const [copiedAuction, setCopiedAuction] = useState(false);
  const [onChainMeta, setOnChainMeta] = useState<{
    ethBalance: string | null;
    contractLive: boolean;
  }>({
    ethBalance: null,
    contractLive: false,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const addrRes = await fetch(
          `https://eth.blockscout.com/api/v2/addresses/${SQRYNM_CONFIG.auctionContract}`,
          { signal: AbortSignal.timeout(6500) }
        )
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);

        if (cancelled || !addrRes) return;
        const ethWei = addrRes?.coin_balance ? BigInt(addrRes.coin_balance) : 0n;
        const ethNum = Number(ethWei) / 1e18;
        setOnChainMeta({
          ethBalance: `${ethNum.toLocaleString('en-US', { maximumFractionDigits: 4 })} ETH`,
          contractLive: addrRes?.creation_status === 'success',
        });
      } catch {
        // Keep static constants if RPC unreachable
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCopyAuction = () => {
    navigator.clipboard.writeText(SQRYNM_CONFIG.auctionContract);
    setCopiedAuction(true);
    window.setTimeout(() => setCopiedAuction(false), 1800);
  };

  const safeAuctionEtherscan = sanitizeExternalUrl(SQRYNM_CONFIG.auctionEtherscanUrl);
  const safeVerifiedUniswap = SQRYNM_CONFIG.verifiedUniswapAuctionUrl
    ? sanitizeExternalUrl(SQRYNM_CONFIG.verifiedUniswapAuctionUrl)
    : null;

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-left transition-colors"
      >
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
          <Layers className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8] shrink-0" />
          <span className="truncate">Uniswap CCA · SQRYNM</span>
        </span>
        <span className="text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] shrink-0">
          Show
        </span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Uniswap CCA Community Support Highlight"
      className={`rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-[#1E293B] p-3 space-y-2 ${
        variant === 'drawer' ? 'w-full' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8]">
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Uniswap CCA</span>
          </div>
          <div className="text-xs font-medium text-slate-800 dark:text-slate-100 mt-0.5 truncate">
            Community Support · SQRYNM
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMinimized(true)}
          aria-label="Minimize Uniswap CCA box"
          className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="text-xs text-slate-600 dark:text-slate-400 leading-snug tabular-nums">
        <div>500M CCA · 500M Reserved</div>
        <div className="font-mono text-slate-700 dark:text-slate-300 mt-0.5">
          {onChainMeta.contractLive
            ? `Mainnet${onChainMeta.ethBalance ? ` · ${onChainMeta.ethBalance}` : ''}`
            : 'Ethereum Mainnet · ERC-20'}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={handleCopyAuction}
          title={SQRYNM_CONFIG.auctionContract}
          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-mono text-slate-700 dark:text-slate-200 transition-colors"
        >
          {copiedAuction ? (
            <Check className="w-3 h-3 text-[#10B981] shrink-0" />
          ) : (
            <Copy className="w-3 h-3 text-slate-400 shrink-0" />
          )}
          <span className="truncate">{copiedAuction ? 'Copied' : 'Contract'}</span>
        </button>

        <a
          href={safeAuctionEtherscan}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => openExternalUrl(e, safeAuctionEtherscan)}
          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
        >
          <span className="truncate">Etherscan</span>
          <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
        </a>
      </div>

      {safeVerifiedUniswap && (
        <a
          href={safeVerifiedUniswap}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => openExternalUrl(e, safeVerifiedUniswap)}
          className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md bg-[#8B5CF6] hover:bg-violet-600 text-xs font-semibold text-white transition-colors"
        >
          <span>Open Uniswap CCA</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      )}

      <button
        type="button"
        onClick={onOpenFullSqrynm}
        className="w-full inline-flex items-center justify-between px-2.5 py-1.5 rounded-md bg-[#0052FF]/10 hover:bg-[#0052FF]/15 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] transition-colors"
      >
        <span>Auction Telemetry</span>
        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
      </button>
    </aside>
  );
};
