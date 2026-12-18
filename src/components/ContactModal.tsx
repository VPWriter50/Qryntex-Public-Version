import React, { useState } from 'react';
import { Check, Copy, Mail, MessageCircle, Send, X } from 'lucide-react';
import { DEFAULT_SOCIAL_LINKS } from '../data/masterConfig';
import type { SocialLinksConfig } from '../types';
import { openExternalUrl } from '../utils/links';
import { SocialLinksRow } from './SocialLinksRow';

type InquiryCategory =
  | 'General Inquiry'
  | 'Research Collaboration'
  | 'Bug Report'
  | 'Media / Ecosystem';

interface ContactModalProps {
  isOpen: boolean;
  onClose: () => void;
  contactEmail?: string;
  socialLinks?: SocialLinksConfig;
}

export const ContactModal: React.FC<ContactModalProps> = ({
  isOpen,
  onClose,
  contactEmail = 'qryntexbusiness@gmail.com',
  socialLinks = DEFAULT_SOCIAL_LINKS,
}) => {
  const [category, setCategory] = useState<InquiryCategory>('General Inquiry');
  const [senderName, setSenderName] = useState('');
  const [replyContact, setReplyContact] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const formattedBody = [
    `QRYNTEX CONTACT INQUIRY (${category})`,
    `Name / Team: ${senderName.trim() || 'Not specified'}`,
    `Reply Contact: ${replyContact.trim() || 'Not specified'}`,
    '',
    message.trim() || 'Hello Qryntex team,',
  ].join('\n');

  const mailtoUrl = `mailto:${contactEmail}?subject=${encodeURIComponent(
    `[Qryntex Pilot] ${category}${senderName.trim() ? ` — ${senderName.trim()}` : ''}`
  )}&body=${encodeURIComponent(formattedBody)}`;

  const telegramBase = socialLinks.telegramUrl || 'https://t.me/qryntex';
  const telegramShareUrl = `https://t.me/share/url?url=${encodeURIComponent(
    telegramBase
  )}&text=${encodeURIComponent(formattedBody)}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(formattedBody);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between bg-slate-50 dark:bg-[#070B12]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#0052FF]/10 dark:bg-[#0052FF]/15 border border-[#0052FF]/30 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
            </div>
            <div>
              <h2
                id="contact-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-white"
              >
                Contact Qryntex
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Official channels &amp; direct inquiry routing for the Qryntex Early-Stage Pilot.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contact modal"
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1E293B] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 max-h-[82vh] overflow-y-auto space-y-5 text-xs">
          {/* Official Channels */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Official Email
                </div>
                <a
                  href={`mailto:${contactEmail}`}
                  className="text-sm font-mono font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                >
                  {contactEmail}
                </a>
              </div>
              <SocialLinksRow socialLinks={socialLinks} compact />
            </div>
          </div>

          {/* Direct Inquiry Form */}
          <div className="space-y-3.5">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Inquiry Category
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(
                  [
                    'General Inquiry',
                    'Research Collaboration',
                    'Bug Report',
                    'Media / Ecosystem',
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold transition-colors ${
                      category === cat
                        ? 'bg-[#0052FF] border-[#0052FF] text-white'
                        : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Name or Organization
                </label>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="e.g. Research Desk / Team"
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Your Email or Handle
                </label>
                <input
                  type="text"
                  value={replyContact}
                  onChange={(e) => setReplyContact(e.target.value)}
                  placeholder="name@domain.com or @handle"
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Message
              </label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your question, research collaboration proposal, bug details, or ecosystem note..."
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-[#1E293B]">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={mailtoUrl}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white min-h-[38px]"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Open Pre-Filled Email</span>
                </a>
                <a
                  href={telegramShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, telegramShareUrl)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#38BDF8] text-xs font-semibold text-slate-800 dark:text-slate-200 min-h-[38px]"
                >
                  <Send className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                  <span>Send via Telegram</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#1E293B] text-xs font-medium text-slate-800 dark:text-slate-200 min-h-[38px]"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy Text'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
