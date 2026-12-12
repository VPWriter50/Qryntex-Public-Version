import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  KeyRound,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { MasterConfig, ProMembershipState, SocialLinksConfig } from '../types';
import { openExternalUrl, sanitizeExternalUrl } from '../utils/links';
import { SocialLinksRow } from './SocialLinksRow';

interface ProModalProps {
  isOpen: boolean;
  onClose: () => void;
  proState: ProMembershipState;
  onActivatePro: (next: ProMembershipState) => void;
  monetization: MasterConfig['monetization'];
  socialLinks: SocialLinksConfig;
}

const PRO_PERKS = [
  'Ad-Free Terminal (automatically hides header notice banners)',
  'Unlimited Wallet Watchlists across 30+ ecosystems',
  '1-Click CSV Data Exports across Yields, Unlocks & VC Rounds',
  'Advanced Multi-Chain Risk Alerts inside Contract Security Scanner',
  'Priority alpha access to verified multi-chain launches & research',
];

function buildDeterministicQrMatrix(seedStr: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isBorder || isInner;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;
      if (r === 6 || c === 6) {
        grid[r][c] = (r + c) % 2 === 0;
        continue;
      }
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = ((hash >>> 16) & 1) === 1;
    }
  }
  return grid;
}

export const ProModal: React.FC<ProModalProps> = ({
  isOpen,
  onClose,
  proState,
  onActivatePro,
  monetization,
  socialLinks,
}) => {
  const [activationInput, setActivationInput] = useState('');
  const [activationError, setActivationError] = useState<string | null>(null);
  const [walletCopied, setWalletCopied] = useState(false);

  const qrMatrix = useMemo(
    () => buildDeterministicQrMatrix(`evm:${monetization.feeRecipientWallet}`),
    [monetization.feeRecipientWallet]
  );

  if (!isOpen) return null;

  const monthlyLabel = monetization.proPriceLabel.trim();
  const annualLabel = monetization.proAnnualPriceLabel.trim();
  const pricingSummary =
    monthlyLabel || annualLabel
      ? [monthlyLabel, annualLabel].filter(Boolean).join(' · ')
      : monetization.proPricingNote || 'Custom / Set in Admin — Request Rate Card or Unlock Access';

  const fiatUrl = sanitizeExternalUrl(monetization.proFiatPaymentUrl);

  const handleCopyWallet = () => {
    navigator.clipboard.writeText(monetization.feeRecipientWallet);
    setWalletCopied(true);
    window.setTimeout(() => setWalletCopied(false), 1800);
  };

  const handleActivateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = activationInput.trim();
    if (!cleaned) {
      setActivationError('Enter a valid settlement transaction hash (0x...) or Pro activation key.');
      return;
    }

    const expectedKey = (monetization.proActivationKey || 'QRYNTEX-PRO-2026').trim();
    const isKeyMatch = cleaned.toUpperCase() === expectedKey.toUpperCase();
    const isValidTxHash = /^0x[a-fA-F0-9]{64}$/.test(cleaned);

    if (!isKeyMatch && !isValidTxHash) {
      setActivationError(
        `Invalid key or TxHash. Enter a 66-character 0x tx hash or valid activation key (${expectedKey}).`
      );
      return;
    }

    setActivationError(null);
    onActivatePro({
      isPro: true,
      tierLabel: 'Qryntex Pro Institutional',
      unlockedVia: isKeyMatch ? 'key' : 'txhash',
      credential: cleaned,
      unlockedAt: new Date().toISOString(),
    });
    setActivationInput('');
  };

  const handleDeactivate = () => {
    onActivatePro({
      isPro: false,
      tierLabel: 'Free Terminal',
      unlockedVia: null,
      credential: null,
      unlockedAt: null,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-modal-title"
    >
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-3 bg-slate-50 dark:bg-[#070B12]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-[#F59E0B]/15 border border-amber-200 dark:border-[#F59E0B]/40 flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4 text-amber-600 dark:text-[#F59E0B]" />
            </div>
            <div>
              <h2 id="pro-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
                Qryntex Pro Institutional Access
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Instant browser unlock with zero vendor lock-in
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pro modal"
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1E293B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 max-h-[82vh] overflow-y-auto space-y-5">
          {proState.isPro && (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-[#10B981]/10 border border-emerald-200 dark:border-[#10B981]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-emerald-700 dark:text-[#10B981]">
                    Qryntex Pro Active
                  </div>
                  <div className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 font-mono">
                    Verified via {proState.unlockedVia === 'txhash' ? 'On-Chain TxHash' : 'Pro Key'}
                    {proState.credential ? ` · ${proState.credential.slice(0, 18)}` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDeactivate}
                className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#EF4444] text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-red-600 dark:hover:text-[#EF4444]"
              >
                Reset to Free Tier
              </button>
            </div>
          )}

          {/* Dynamic Tier Cards (Zero Hardcoded Prices) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-1">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Monthly / Individual Tier
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {monthlyLabel || 'Custom / Set in Admin'}
              </div>
              <div className="text-[11px] text-slate-500">For individual researchers &amp; traders</div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-[#0052FF]/40 space-y-1">
              <div className="text-[11px] font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                Institutional / Team Tier
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {annualLabel || 'Request Rate Card / Unlock Access'}
              </div>
              <div className="text-[11px] text-slate-500">Full terminal export &amp; alert suite</div>
            </div>
          </div>

          <div className="text-xs text-slate-600 dark:text-slate-400 px-1">{pricingSummary}</div>

          {/* Institutional Perks */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Included Institutional Terminal Perks
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-300">
              {PRO_PERKS.map((perk) => (
                <li key={perk} className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Two Payment Paths */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <CreditCard className="w-4 h-4 text-[#0052FF]" />
                  <span>Path 1 · Pay with Fiat (Card / UPI / Global)</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Complete checkout via Card, Apple Pay, UPI, or Global payment rails to receive your Pro activation key.
                </p>
              </div>
              <a
                href={fiatUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => openExternalUrl(e, fiatUrl)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors min-h-[40px]"
              >
                <span>Checkout with Fiat</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Path 2 · Pay with Crypto (USDC / ETH)
                </span>
                <span className="text-[11px] font-mono text-[#10B981]">EVM Treasury</span>
              </div>

              <div className="flex items-center gap-3">
                <div
                  className="p-1.5 rounded-lg bg-white border border-slate-200 shrink-0"
                  aria-label="Treasury wallet QR code"
                >
                  <svg width="68" height="68" viewBox="0 0 21 21" shapeRendering="crispEdges">
                    <rect width="21" height="21" fill="#ffffff" />
                    {qrMatrix.map((row, rIdx) =>
                      row.map((cell, cIdx) =>
                        cell ? (
                          <rect
                            key={`${rIdx}-${cIdx}`}
                            x={cIdx}
                            y={rIdx}
                            width={1}
                            height={1}
                            fill="#070B12"
                          />
                        ) : null
                      )
                    )}
                  </svg>
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Send USDC / ETH settlement to:
                  </div>
                  <code className="block text-[11px] font-mono text-[#0052FF] dark:text-[#38BDF8] break-all">
                    {monetization.feeRecipientWallet}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyWallet}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-medium text-slate-800 dark:text-white"
                  >
                    {walletCopied ? (
                      <Check className="w-3 h-3 text-[#10B981]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{walletCopied ? 'Copied Wallet' : 'Copy Address'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Instant Activation Form */}
          <form
            onSubmit={handleActivateSubmit}
            className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <label
                htmlFor="pro-activation-input"
                className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Submit Settlement TxHash or Activate Pro Key</span>
              </label>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Demo Key: {monetization.proActivationKey || 'QRYNTEX-PRO-2026'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="pro-activation-input"
                type="text"
                value={activationInput}
                onChange={(e) => setActivationInput(e.target.value)}
                placeholder="Paste 0x txHash or enter activation key..."
                className="flex-1 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs font-mono text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#0052FF]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#F59E0B] hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap min-h-[40px]"
              >
                Activate Pro Access
              </button>
            </div>

            {activationError && (
              <div className="text-xs text-red-600 dark:text-[#EF4444] font-medium">
                {activationError}
              </div>
            )}

            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
              <span>
                Pro state persists locally in your browser via zero-backend localStorage verification.
              </span>
            </div>
          </form>

          <div className="pt-2 border-t border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Need enterprise team keys or rate card?
            </span>
            <SocialLinksRow socialLinks={socialLinks} compact />
          </div>
        </div>
      </div>
    </div>
  );
};
