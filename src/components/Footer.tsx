import React from 'react';
import { AlertTriangle, Crown, FileEdit, Mail, MessageSquarePlus, Share2 } from 'lucide-react';
import { SHOW_PRO_PUBLIC } from '../data/masterConfig';
import type { DataSourceStatus, MasterConfig, SocialLinksConfig } from '../types';
import type { LegalTab } from './LegalModal';
import { QryntexWordmark } from './QryntexLogo';
import { SocialLinksRow } from './SocialLinksRow';

interface FooterProps {
  liveFeedCount: number;
  totalFeeds: number;
  feedStatus: DataSourceStatus;
  socialLinks: SocialLinksConfig;
  isPro: boolean;
  monetization: MasterConfig['monetization'];
  onOpenProModal: () => void;
  onOpenSponsorModal: () => void;
  onOpenFeedbackModal?: () => void;
  onOpenShareKit?: () => void;
  onOpenSubmitCorrection: () => void;
  onOpenCompany: () => void;
  onOpenDataSources: () => void;
  onOpenSqrynm?: () => void;
  onOpenLegalModal: (tab: LegalTab) => void;
  onTriggerAdmin: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  liveFeedCount,
  totalFeeds,
  feedStatus,
  socialLinks,
  isPro,
  monetization,
  onOpenProModal,
  onOpenSponsorModal,
  onOpenFeedbackModal,
  onOpenShareKit,
  onOpenSubmitCorrection,
  onOpenCompany,
  onOpenDataSources,
  onOpenSqrynm,
  onOpenLegalModal,
  onTriggerAdmin,
}) => {
  const statusLabel =
    feedStatus === 'loading'
      ? 'Syncing Multi-Chain Feeds'
      : liveFeedCount > 0
      ? `Live Data Active (${liveFeedCount}/${totalFeeds} APIs)`
      : 'Cached Fallback Mode (Offline Resilient)';

  const statusColor =
    feedStatus === 'loading'
      ? 'text-amber-600 dark:text-[#F59E0B]'
      : liveFeedCount > 0
      ? 'text-[#10B981]'
      : 'text-amber-600 dark:text-[#F59E0B]';

  const dynamicProLabel =
    monetization.proPriceLabel.trim() ||
    monetization.proAnnualPriceLabel.trim() ||
    'Flexible Membership';

  return (
    <footer className="border-t border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#070B12] px-5 md:px-8 py-7 mt-8 mb-14 md:mb-0 space-y-5">
      {/* Bottom Showcase: Pilot Feedback & Open Inquiries */}
      <section className="p-5 sm:p-6 rounded-xl bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {SHOW_PRO_PUBLIC
              ? 'Qryntex Pro & Ecosystem Partnerships'
              : 'Early-Stage Pilot Feedback & Open Inquiries'}
          </h2>
          <p className="text-[13px] text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            {SHOW_PRO_PUBLIC
              ? `Core intelligence remains strictly $0/month free access. Unlock institutional exports via Qryntex Pro (${dynamicProLabel}), collaborate via ecosystem sponsorships, or submit project data corrections.`
              : 'Qryntex operates under a strict $0/month free-access policy during its early-stage pilot. Share bug reports or suggestions, submit project corrections, or contact our team directly.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {SHOW_PRO_PUBLIC && (
            <button
              type="button"
              onClick={onOpenProModal}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border text-[13px] font-semibold transition-colors min-h-[40px] ${
                isPro
                  ? 'bg-emerald-50 dark:bg-[#10B981]/15 border-emerald-200 dark:border-[#10B981]/40 text-emerald-700 dark:text-[#10B981]'
                  : 'bg-amber-50 dark:bg-[#F59E0B]/15 border-amber-200 dark:border-[#F59E0B]/40 text-amber-700 dark:text-[#F59E0B] hover:border-[#F59E0B]'
              }`}
            >
              <Crown className="w-4 h-4" />
              <span>{isPro ? 'Qryntex Pro Active' : 'Upgrade to Qryntex Pro'}</span>
            </button>
          )}

          {onOpenShareKit && (
            <button
              type="button"
              onClick={onOpenShareKit}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[13px] font-semibold text-slate-800 dark:text-slate-200 transition-colors min-h-[40px]"
            >
              <Share2 className="w-4 h-4 text-[#0052FF]" />
              <span>Share &amp; Launch Kit</span>
            </button>
          )}

          {onOpenFeedbackModal && (
            <button
              type="button"
              onClick={onOpenFeedbackModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[13px] font-semibold text-slate-800 dark:text-slate-200 transition-colors min-h-[40px]"
            >
              <MessageSquarePlus className="w-4 h-4 text-[#0052FF]" />
              <span>Pilot Feedback</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSubmitCorrection}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[13px] font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[40px]"
          >
            <FileEdit className="w-4 h-4 text-[#0052FF]" />
            <span>Submit Project / Correction</span>
          </button>

          <button
            type="button"
            onClick={onOpenSponsorModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-[13px] font-semibold text-white transition-colors min-h-[40px]"
          >
            <Mail className="w-4 h-4" />
            <span>Contact Us</span>
          </button>
        </div>
      </section>

      {/* Platform Coverage Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
          <div className="font-semibold text-slate-900 dark:text-white">20 Intelligence Modules</div>
          <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
            Live markets, Binance spot, DeFi yields, security scanner, VCs, launchpads, news, and AI Q&amp;A.
          </p>
        </div>
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
          <div className="font-semibold text-slate-900 dark:text-white">30+ Blockchain Networks</div>
          <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
            Cross-chain TVL, live transfer gas comparison, RPC health, and wallet profiling.
          </p>
        </div>
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
          <div className="font-semibold text-slate-900 dark:text-white">9 Live Spot Exchanges</div>
          <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
            Real-time quotes across Binance, Coinbase, Kraken, OKX, Crypto.com, Bybit, Bitget, Gate.io &amp; KuCoin.
          </p>
        </div>
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
          <div className="font-semibold text-slate-900 dark:text-white">76 APIs · $0 Free Access</div>
          <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
            Non-custodial research powered by 67 canonical feeds &amp; 9 direct DeFi protocol adapters.
          </p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
          <QryntexWordmark logoSize={22} />
          <button
            type="button"
            onClick={onTriggerAdmin}
            className="text-xs font-mono text-slate-400 hover:text-slate-700 dark:text-slate-600 dark:hover:text-slate-400 transition-colors"
            title="Qryntex Terminal Build v1.0"
          >
            v1.0
          </button>
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
          <span className={`font-medium ${statusColor}`}>{statusLabel}</span>
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenCompany}
            className="text-slate-600 dark:text-slate-300 hover:text-[#0052FF] dark:hover:text-[#38BDF8] font-medium transition-colors"
          >
            Company &amp; Sources
          </button>
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenDataSources}
            className="text-slate-600 dark:text-slate-300 hover:text-[#0052FF] dark:hover:text-[#38BDF8] font-medium transition-colors"
          >
            Data Sources
          </button>
          {onOpenSqrynm && (
            <>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onOpenSqrynm}
                className="text-slate-600 dark:text-slate-300 hover:text-[#0052FF] dark:hover:text-[#38BDF8] font-medium transition-colors"
              >
                Support the Build · SQRYNM
              </button>
            </>
          )}
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onOpenLegalModal('terms')}
            className="text-slate-600 dark:text-slate-300 hover:text-[#0052FF] dark:hover:text-[#38BDF8] font-medium transition-colors"
          >
            Terms of Service
          </button>
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onOpenLegalModal('privacy')}
            className="text-slate-600 dark:text-slate-300 hover:text-[#0052FF] dark:hover:text-[#38BDF8] font-medium transition-colors"
          >
            Privacy Policy
          </button>
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-600 dark:text-slate-300 hover:text-[#0052FF] dark:hover:text-[#38BDF8] font-medium transition-colors"
          >
            Sitemap
          </a>
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
          <a
            href="/llms.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-600 dark:text-slate-300 hover:text-[#0052FF] dark:hover:text-[#38BDF8] font-medium transition-colors"
          >
            llms.txt
          </a>
        </div>

        <SocialLinksRow socialLinks={socialLinks} compact />
      </div>

      <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-2 text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-[#1E293B]">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Pilot Version · Not Yet Commercially Launched
          </span>
          {onOpenFeedbackModal && (
            <button
              type="button"
              onClick={onOpenFeedbackModal}
              className="text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
            >
              Share Pilot Feedback
            </button>
          )}
        </div>
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
          <p className="space-y-1">
            <span className="block font-medium text-slate-900 dark:text-slate-200">
              QRYNTEX is an experimental, non-commercial technology pilot. Data may be incomplete, delayed or inaccurate. No investment recommendation, financial return or token allocation is promised.
            </span>
            <span className="block">
              Always verify primary sources and contract addresses independently.
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
};
