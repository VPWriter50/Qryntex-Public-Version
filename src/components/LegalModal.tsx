import React from 'react';
import { FileText, ShieldCheck, X } from 'lucide-react';

export type LegalTab = 'terms' | 'privacy';

interface LegalModalProps {
  activeTab: LegalTab | null;
  onSelectTab: (tab: LegalTab) => void;
  onClose: () => void;
  contactEmail: string;
}

export const LegalModal: React.FC<LegalModalProps> = ({
  activeTab,
  onSelectTab,
  onClose,
  contactEmail,
}) => {
  if (!activeTab) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-3 bg-slate-50 dark:bg-[#070B12]">
          <div className="flex items-center gap-2.5">
            {activeTab === 'terms' ? (
              <FileText className="w-4 h-4 text-[#0052FF]" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#10B981]" />
            )}
            <h2 id="legal-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
              {activeTab === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => onSelectTab('terms')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  activeTab === 'terms'
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Terms
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('privacy')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  activeTab === 'privacy'
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Privacy
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close legal modal"
              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1E293B]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 max-h-[78vh] overflow-y-auto space-y-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {activeTab === 'terms' ? (
            <>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  1. Informational Terminal Only (NFA / DYOR)
                </h3>
                <p>
                  Qryntex provides aggregated multi-chain market telemetry, smart contract security heuristics, DeFi/RWA analytics, token unlock calendars, and verified swap &amp; bridge directory links strictly for informational and research purposes. Nothing displayed constitutes investment, financial, tax, or legal advice.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  2. Strict Non-Custodial &amp; Directory-Only Routing
                </h3>
                <p>
                  Qryntex never holds custody of digital assets, never requests seed phrases or private keys, and never executes swaps or bridge transfers on-site. Verified Swap &amp; Bridge Directory links send you directly to external, independent protocols where any wallet actions occur strictly between you and those third-party contracts.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  3. Third-Party Public APIs &amp; Evidence Attribution
                </h3>
                <p>
                  Market prices, TVL, security scores, and developer metrics originate from independent third-party public APIs (CoinGecko, DefiLlama, GoPlus, DexScreener, Blockscout, Snapshot, GitHub, CryptoCompare, and public blockchain RPCs). Qryntex separates Facts, Estimates, and Interpretations transparently and makes no warranty of uninterrupted uptime.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  4. Pilot Access &amp; Contact Inquiries
                </h3>
                <p>
                  QRYNTEX is an experimental, non-commercial technology pilot. Data may be incomplete, delayed or inaccurate. Testnet features are experimental. No investment recommendation, financial return or token allocation is promised. Core analytical modules remain free ($0) during the pilot. Contact{' '}
                  <a href={`mailto:${contactEmail}`} className="text-[#0052FF] dark:text-[#38BDF8] hover:underline">
                    {contactEmail}
                  </a>{' '}
                  for research collaborations, bug reports, or general inquiries.
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  1. Minimal Backend &amp; Zero Ad-Tech Tracking
                </h3>
                <p>
                  Qryntex runs primarily client-side with a thin read-only Express proxy for allowlisted RSS feeds and optional server-side AI synthesis, plus Firebase Auth/Firestore strictly for the Community Points programme. No tracking pixels or behavioral advertising trackers are used.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  2. Browser localStorage Persistence
                </h3>
                <p>
                  Your workspace email profile hash (SHA-256 salted), project due diligence notes, airdrop checklists, Proof-of-Activity receipts, wallet watchlists, bookmarked grants/sales, and theme preference are stored exclusively inside your browser&apos;s{' '}
                  <code className="text-slate-900 dark:text-slate-100">localStorage</code>. Clearing site storage removes these records permanently.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  3. Public API &amp; RPC Network Requests
                </h3>
                <p>
                  When inspecting a token contract or wallet address, your browser sends read-only requests directly to public infrastructure providers (such as Ethereum, Base, Arbitrum, Solana RPCs, Blockscout, GoPlus, DefiLlama, GitHub, and CoinGecko). Standard network metadata is governed by those third-party providers&apos; policies.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  4. Contact
                </h3>
                <p>
                  Questions regarding privacy, project corrections, or data attribution can be directed to{' '}
                  <a href={`mailto:${contactEmail}`} className="text-[#0052FF] dark:text-[#38BDF8] hover:underline">
                    {contactEmail}
                  </a>
                  .
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
