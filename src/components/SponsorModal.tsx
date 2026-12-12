import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Mail, Megaphone, Send, X } from 'lucide-react';
import { FEE_RECIPIENT_WALLET } from '../data/chains';
import { DEFAULT_SOCIAL_LINKS } from '../data/masterConfig';
import type { SocialLinksConfig, SponsorSubmission, SponsorTierConfig } from '../types';
import { openExternalUrl } from '../utils/links';
import { loadSponsorSubmissions, saveSponsorSubmission } from '../utils/storage';
import { SocialLinksRow } from './SocialLinksRow';

interface SponsorModalProps {
  isOpen: boolean;
  onClose: () => void;
  feeRecipientWallet?: string;
  sponsorTiers?: SponsorTierConfig[];
  contactEmail?: string;
  socialLinks?: SocialLinksConfig;
}

const DEFAULT_TIERS: SponsorTierConfig[] = [
  { id: 'pin', label: 'Featured Project / IDO Placement', priceUsdc: 'Custom / Set in Admin' },
  { id: 'spotlight', label: 'Ecosystem Spotlight Placement', priceUsdc: 'Custom / Set in Admin' },
  { id: 'header', label: 'Global Header Notice Placement', priceUsdc: 'Custom / Set in Admin' },
  { id: 'grant', label: 'Verified Public Goods / Ecosystem Grant', priceUsdc: 'Request Rate Card / Grant Review' },
];

export const SponsorModal: React.FC<SponsorModalProps> = ({
  isOpen,
  onClose,
  feeRecipientWallet = FEE_RECIPIENT_WALLET,
  sponsorTiers = DEFAULT_TIERS,
  contactEmail: partnerEmail = 'qryntexbusiness@gmail.com',
  socialLinks = DEFAULT_SOCIAL_LINKS,
}) => {
  const activeTiers = sponsorTiers.length > 0 ? sponsorTiers : DEFAULT_TIERS;
  const [projectName, setProjectName] = useState('');
  const [listingType, setListingType] = useState<SponsorSubmission['listingType']>('Sponsored Banner');
  const [contactEmail, setContactEmail] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [txHash, setTxHash] = useState('');
  const [tier, setTier] = useState(activeTiers[0].label);
  const [notes, setNotes] = useState('');
  const [submissions, setSubmissions] = useState<SponsorSubmission[]>(() => loadSponsorSubmissions());
  const [justSubmitted, setJustSubmitted] = useState<SponsorSubmission | null>(null);
  const [walletCopied, setWalletCopied] = useState(false);
  const [messageCopied, setMessageCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopyWallet = () => {
    navigator.clipboard.writeText(feeRecipientWallet);
    setWalletCopied(true);
    window.setTimeout(() => setWalletCopied(false), 2000);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim() || !contactEmail.trim()) return;
    const item: SponsorSubmission = {
      id: `sub_${Date.now()}`,
      projectName: projectName.trim(),
      listingType,
      contactEmail: contactEmail.trim(),
      websiteUrl: websiteUrl.trim(),
      txHash: txHash.trim() || 'Rate Card / Pending Settlement',
      tier,
      notes: notes.trim(),
      submittedAt: new Date().toISOString(),
    };
    const updated = saveSponsorSubmission(item);
    setSubmissions(updated);
    setJustSubmitted(item);
    setProjectName('');
    setContactEmail('');
    setWebsiteUrl('');
    setTxHash('');
    setNotes('');
  };

  const outreachMessage = justSubmitted
    ? `QRYNTEX B2B SPONSORSHIP & LISTING BRIEF\nProject: ${justSubmitted.projectName}\nPlacement: ${justSubmitted.listingType}\nPackage: ${justSubmitted.tier}\nWebsite / Contract: ${justSubmitted.websiteUrl || 'N/A'}\nSettlement Ref: ${justSubmitted.txHash}\nContact: ${justSubmitted.contactEmail}\nNotes: ${justSubmitted.notes || 'None'}`
    : '';

  const handleCopyOutreach = () => {
    if (!outreachMessage) return;
    navigator.clipboard.writeText(outreachMessage);
    setMessageCopied(true);
    window.setTimeout(() => setMessageCopied(false), 2000);
  };

  const telegramShareUrl = justSubmitted
    ? `https://t.me/share/url?url=${encodeURIComponent(
        justSubmitted.websiteUrl || 'https://qryntex.app'
      )}&text=${encodeURIComponent(outreachMessage)}`
    : socialLinks.telegramUrl || 'https://t.me/qryntex';

  const xIntentUrl = justSubmitted
    ? `https://twitter.com/intent/tweet?text=${encodeURIComponent(
        `Submitting ${justSubmitted.projectName} for Qryntex Partner Placement (${justSubmitted.tier}) via @QryntexHQ`
      )}`
    : socialLinks.xUrl || 'https://x.com/QryntexHQ';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sponsor-modal-title"
    >
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between bg-slate-50 dark:bg-[#070B12]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#0052FF]/10 dark:bg-[#0052FF]/15 border border-[#0052FF]/30 flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
            </div>
            <div>
              <h2 id="sponsor-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
                Qryntex Partnerships &amp; Sponsorship Portal
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Dynamic placement packages for protocols, launchpads, and multi-chain ecosystem campaigns.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1E293B] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 max-h-[82vh] overflow-y-auto space-y-5">
          {/* Dynamic Tier Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {activeTiers.map((pkg) => {
              const selected = tier === pkg.label;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setTier(pkg.label)}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    selected
                      ? 'bg-[#0052FF]/10 dark:bg-[#0052FF]/15 border-[#0052FF]'
                      : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#10B981]">
                      {pkg.priceUsdc || 'Custom / Set in Admin'}
                    </span>
                    {selected && (
                      <span className="text-[11px] text-[#0052FF] dark:text-[#38BDF8] font-medium">
                        Selected
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-medium text-slate-900 dark:text-white mt-1">
                    {pkg.label}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Treasury Settlement Wallet */}
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Partner Treasury Settlement Wallet (EVM)
              </span>
              <span className="text-[#10B981] font-medium">Direct On-Chain Settlement</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <code className="text-xs font-mono text-[#0052FF] dark:text-[#38BDF8] break-all">
                {feeRecipientWallet}
              </code>
              <button
                type="button"
                onClick={handleCopyWallet}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-white shrink-0"
              >
                {walletCopied ? (
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{walletCopied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {justSubmitted ? (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-emerald-50 dark:bg-[#10B981]/10 border border-emerald-200 dark:border-[#10B981]/30">
                <div className="text-sm font-semibold text-emerald-700 dark:text-[#10B981]">
                  Campaign Brief Generated
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">
                  Saved locally for <strong className="text-slate-900 dark:text-white">{justSubmitted.projectName}</strong>. Dispatch your pre-filled verification brief via Telegram, X (@QryntexHQ), or Email ({partnerEmail}).
                </p>
              </div>

              <pre className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                {outreachMessage}
              </pre>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyOutreach}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-200 dark:bg-[#1E293B] hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-medium text-slate-900 dark:text-white"
                  >
                    {messageCopied ? (
                      <Check className="w-3.5 h-3.5 text-[#10B981]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{messageCopied ? 'Copied Brief' : 'Copy Brief'}</span>
                  </button>
                  <a
                    href={telegramShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, telegramShareUrl)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#38BDF8] text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <Send className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                    <span>Telegram</span>
                  </a>
                  <a
                    href={xIntentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, xIntentUrl)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#38BDF8] text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Post on X</span>
                  </a>
                  <a
                    href={`mailto:${partnerEmail}?subject=${encodeURIComponent(
                      `Qryntex Sponsor Listing: ${justSubmitted.projectName}`
                    )}&body=${encodeURIComponent(outreachMessage)}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#0052FF]" />
                    <span>Email</span>
                  </a>
                </div>

                <button
                  type="button"
                  onClick={() => setJustSubmitted(null)}
                  className="px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white"
                >
                  New Campaign
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Protocol / Project Name
                  </label>
                  <input
                    type="text"
                    required
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="e.g. PrismFi Protocol"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Listing Type
                  </label>
                  <select
                    value={listingType}
                    onChange={(e) =>
                      setListingType(e.target.value as SponsorSubmission['listingType'])
                    }
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                  >
                    <option value="Sponsored Banner">Sponsored Banner</option>
                    <option value="Airdrop Campaign">Airdrop / IDO Pin</option>
                    <option value="Grant Listing">Grant Listing</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Contact Handle or Email
                  </label>
                  <input
                    type="text"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="@handle or bd@protocol.xyz"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Website / Token Contract
                  </label>
                  <input
                    type="text"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://protocol.xyz"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Settlement TxHash (Optional for Rate Card Request)
                </label>
                <input
                  type="text"
                  value={txHash}
                  onChange={(e) => setTxHash(e.target.value)}
                  placeholder="0x..."
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Campaign Copy &amp; Target Chains
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Target launch window, headline copy, or ecosystem focus..."
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white min-h-[40px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors min-h-[40px]"
                >
                  Request Rate Card / Generate Brief
                </button>
              </div>
            </form>
          )}

          {submissions.length > 0 && !justSubmitted && (
            <div className="pt-4 border-t border-slate-200 dark:border-[#1E293B]">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Recent Local Submissions ({submissions.length})
              </div>
              <div className="space-y-1.5">
                {submissions.slice(0, 2).map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]"
                  >
                    <span className="text-slate-800 dark:text-slate-200 font-medium">{sub.projectName}</span>
                    <span className="text-slate-500 dark:text-slate-400">{sub.listingType}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Official Qryntex Partner Channels ({partnerEmail}):
            </span>
            <SocialLinksRow socialLinks={socialLinks} compact />
          </div>
        </div>
      </div>
    </div>
  );
};
