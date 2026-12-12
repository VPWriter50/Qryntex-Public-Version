import React from 'react';
import { AlertTriangle, Crown, FileEdit, Megaphone } from 'lucide-react';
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
  onOpenSubmitCorrection: () => void;
  onOpenCompany: () => void;
  onOpenDataSources: () => void;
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
  onOpenSubmitCorrection,
  onOpenCompany,
  onOpenDataSources,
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
    <footer className="border-t border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#070B12] px-4 md:px-6 py-6 mt-8 mb-14 md:mb-0 space-y-5">
      {/* Bottom Showcase: Qryntex Pro & Ecosystem Partnerships */}
      <section className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Qryntex Pro &amp; Ecosystem Partnerships
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
            Core intelligence remains strictly $0/month free access. Unlock institutional exports via Qryntex Pro ({dynamicProLabel}), collaborate via ecosystem sponsorships, or submit project data corrections.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenProModal}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors min-h-[38px] ${
              isPro
                ? 'bg-emerald-50 dark:bg-[#10B981]/15 border-emerald-200 dark:border-[#10B981]/40 text-emerald-700 dark:text-[#10B981]'
                : 'bg-amber-50 dark:bg-[#F59E0B]/15 border-amber-200 dark:border-[#F59E0B]/40 text-amber-700 dark:text-[#F59E0B] hover:border-[#F59E0B]'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>{isPro ? 'Qryntex Pro Active' : 'Upgrade to Qryntex Pro'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSponsorModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors min-h-[38px]"
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Partner With Us / Advertise</span>
          </button>

          <button
            type="button"
            onClick={onOpenSubmitCorrection}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[38px]"
          >
            <FileEdit className="w-3.5 h-3.5 text-[#0052FF]" />
            <span>Submit Project / Correction</span>
          </button>
        </div>
      </section>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <QryntexWordmark logoSize={22} />
          <button
            type="button"
            onClick={onTriggerAdmin}
            className="text-[11px] font-mono text-slate-400 hover:text-slate-700 dark:text-slate-600 dark:hover:text-slate-400 transition-colors"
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
        </div>

        <SocialLinksRow socialLinks={socialLinks} compact />
      </div>

      <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
        <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
        <p>
          <strong className="text-slate-900 dark:text-slate-200">
            Not Financial Advice (NFA) / DYOR Risk Disclaimer:
          </strong>{' '}
          Qryntex aggregates keyless public on-chain, DeFi, and market APIs strictly for informational research purposes. Nothing on this platform constitutes financial, investment, tax, or legal advice. Digital assets and smart contracts carry high risk of loss—always verify primary sources and contract addresses independently.
        </p>
      </div>
    </footer>
  );
};
