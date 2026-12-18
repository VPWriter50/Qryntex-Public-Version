import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, Mail, MessageSquarePlus, Send, X } from 'lucide-react';
import type { SocialLinksConfig } from '../types';
import { openExternalUrl } from '../utils/links';
import { savePendingSubmission } from '../utils/storage';

type FeedbackKind = 'Bug Report' | 'Feature Request' | 'Pilot Suggestion';

interface PilotFeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  contactEmail?: string;
  socialLinks?: SocialLinksConfig;
}

export const PilotFeedbackModal: React.FC<PilotFeedbackModalProps> = ({
  isOpen,
  onClose,
  contactEmail = 'qryntexbusiness@gmail.com',
  socialLinks,
}) => {
  const [kind, setKind] = useState<FeedbackKind>('Bug Report');
  const [topic, setTopic] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [details, setDetails] = useState('');
  const [submittedBrief, setSubmittedBrief] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const telegramBase = socialLinks?.telegramUrl || 'https://t.me/qryntex';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || !details.trim()) return;

    savePendingSubmission({
      id: `fb_${Date.now()}`,
      kind,
      projectName: topic.trim(),
      sourceUrl: window.location.href,
      submitterEmail: userEmail.trim() || undefined,
      details: details.trim(),
      submittedAt: new Date().toISOString(),
      status: 'pending',
    });

    const formatted = [
      `QRYNTEX PILOT FEEDBACK (${kind})`,
      `Subject / Area: ${topic.trim()}`,
      `From: ${userEmail.trim() || 'Anonymous Pilot Tester'}`,
      `Details: ${details.trim()}`,
    ].join('\n');

    setSubmittedBrief(formatted);
    setTopic('');
    setDetails('');
  };

  const handleCopy = () => {
    if (!submittedBrief) return;
    navigator.clipboard.writeText(submittedBrief);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const activeMailHref = submittedBrief
    ? `mailto:${contactEmail}?subject=${encodeURIComponent(
        `[Qryntex Pilot ${kind}]`
      )}&body=${encodeURIComponent(submittedBrief)}`
    : `mailto:${contactEmail}?subject=${encodeURIComponent(
        `[Qryntex Pilot ${kind}] ${topic.trim()}`
      )}&body=${encodeURIComponent(details.trim())}`;

  const activeTelegramShareHref = submittedBrief
    ? `https://t.me/share/url?url=${encodeURIComponent(telegramBase)}&text=${encodeURIComponent(
        submittedBrief
      )}`
    : telegramBase;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pilot-feedback-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
            <div>
              <h2
                id="pilot-feedback-title"
                className="text-sm font-semibold text-slate-900 dark:text-white"
              >
                Pilot Feedback
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Submit Bug Reports, Feature Requests &amp; Suggestions during the Early-Stage Pilot.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSubmittedBrief(null);
              onClose();
            }}
            aria-label="Close pilot feedback modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {submittedBrief ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-[#10B981]/10 border border-emerald-200 dark:border-[#10B981]/30 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Feedback Saved to Admin Review Queue
                  </div>
                  <p>
                    You can also send this formatted feedback directly to the Qryntex team in 1 click via Email or Telegram, or claim <strong>+3 Points</strong> under <strong>Points &amp; Community</strong> once verified.
                  </p>
                </div>
              </div>

              <pre className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                {submittedBrief}
              </pre>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={activeMailHref}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Send via Email</span>
                  </a>
                  <a
                    href={activeTelegramShareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, activeTelegramShareHref)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#38BDF8] text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <Send className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                    <span>Send via Telegram</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#1E293B] text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSubmittedBrief(null)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  New Note
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                {(['Bug Report', 'Feature Request', 'Pilot Suggestion'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setKind(item)}
                    className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors ${
                      kind === item
                        ? 'bg-[#0052FF] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item === 'Pilot Suggestion' ? 'Suggestions' : item}
                  </button>
                ))}
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Module / Topic
                </label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Wallet Profiler, Research Feeds, Security Scanner..."
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Your Email or Handle (Optional)
                </label>
                <input
                  type="text"
                  value={userEmail}
                  onChange={(e) => setUserEmail(e.target.value)}
                  placeholder="name@domain.com or @handle"
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Feedback Details
                </label>
                <textarea
                  rows={4}
                  required
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Share steps to reproduce, missing data sources, or ideas to improve Qryntex..."
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <a
                    href={activeMailHref}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-[#0052FF]"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email Direct</span>
                  </a>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <a
                    href={telegramBase}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, telegramBase)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-[#0052FF]"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Telegram</span>
                  </a>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-white font-semibold"
                  >
                    Submit Feedback
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
