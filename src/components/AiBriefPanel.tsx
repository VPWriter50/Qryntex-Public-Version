import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Share2, Sparkles, X } from 'lucide-react';
import type { AiResearchBrief } from '../utils/aiBrief';
import { openExternalUrl, sanitizeExternalUrl } from '../utils/links';
import { buildShareUrl, buildSocialIntentUrls, copyTextToClipboard, formatAiBriefAsText } from '../utils/share';

interface AiBriefPanelProps {
  brief: AiResearchBrief;
  onClose: () => void;
}

export const AiBriefPanel: React.FC<AiBriefPanelProps> = ({ brief, onClose }) => {
  const [copied, setCopied] = useState(false);

  const verdictColor =
    brief.verdictTone === 'safe'
      ? 'text-[#10B981]'
      : brief.verdictTone === 'caution'
      ? 'text-amber-600 dark:text-[#F59E0B]'
      : brief.verdictTone === 'danger'
      ? 'text-red-600 dark:text-[#EF4444]'
      : 'text-[#0052FF] dark:text-[#38BDF8]';

  const impactColor =
    brief.marketImpact === 'High'
      ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
      : brief.marketImpact === 'Medium'
      ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
      : 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30';

  const currentUrl =
    typeof window !== 'undefined' ? window.location.href : buildShareUrl({ module: 'market' });
  const intents = buildSocialIntentUrls(
    currentUrl,
    `${brief.title} (${brief.scopeLabel}) — Verdict: ${brief.verdict}. ${brief.executiveSummary}`,
    brief.title
  );

  const handleCopyBrief = async () => {
    const ok = await copyTextToClipboard(formatAiBriefAsText(brief, currentUrl));
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <section
      aria-label={brief.title}
      className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-[#0052FF]/40 space-y-4 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#1E293B]">
        <div className="flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8] shrink-0 mt-0.5" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{brief.title}</h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">· {brief.scopeLabel}</span>
              <span className={`text-xs font-semibold ${verdictColor}`}>· {brief.verdict}</span>
              <span className={`px-2 py-0.5 rounded border text-xs font-semibold ${impactColor}`}>
                Impact: {brief.marketImpact}
              </span>
              {typeof brief.confidenceScore === 'number' && (
                <span className="px-2 py-0.5 rounded border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] text-xs font-mono font-semibold text-slate-700 dark:text-slate-200">
                  Confidence: {brief.confidenceScore}/100
                </span>
              )}
              {brief.dataQualityStatus && (
                <span className="px-2 py-0.5 rounded border border-[#10B981]/30 bg-[#10B981]/10 text-xs font-semibold capitalize text-emerald-700 dark:text-[#10B981]">
                  Quality: {brief.dataQualityStatus}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {brief.attributionLabel} · Generated at {brief.generatedAt}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={handleCopyBrief}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-[#10B981]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3 text-[#0052FF]" />
                <span>Copy Brief</span>
              </>
            )}
          </button>
          <a
            href={intents.x}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => openExternalUrl(e, intents.x)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
          >
            <Share2 className="w-3 h-3 text-[#0052FF]" />
            <span>Share on X</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Research Brief"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E293B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
        {brief.executiveSummary}
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {brief.metrics.map((m) => {
          const valColor =
            m.tone === 'safe'
              ? 'text-[#10B981]'
              : m.tone === 'caution'
              ? 'text-amber-600 dark:text-[#F59E0B]'
              : m.tone === 'danger'
              ? 'text-red-600 dark:text-[#EF4444]'
              : 'text-slate-900 dark:text-white';
          return (
            <div
              key={m.label}
              className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]"
            >
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{m.label}</div>
              <div className={`mt-1 text-sm font-bold font-mono tabular-nums ${valColor}`}>
                {m.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Strict 4-Part Structure */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2">
          <div className="font-semibold text-[#10B981] uppercase tracking-wide text-[11px]">
            1) Verified Facts
          </div>
          <ul className="space-y-2 text-slate-700 dark:text-slate-300">
            {brief.verifiedFacts.map((item, idx) => {
              const safeUrl = item.sourceUrl ? sanitizeExternalUrl(item.sourceUrl) : '';
              return (
                <li key={idx} className="leading-relaxed">
                  <span>• {item.text}</span>{' '}
                  {safeUrl ? (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => openExternalUrl(e, safeUrl)}
                      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                    >
                      <span>[{item.sourceLabel}]</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      [{item.sourceLabel}]
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2">
          <div className="font-semibold text-[#0052FF] dark:text-[#38BDF8] uppercase tracking-wide text-[11px]">
            2) Interpretation
          </div>
          <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
            {brief.interpretation.map((item, idx) => (
              <li key={idx} className="leading-relaxed">
                • {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="p-3.5 rounded-lg bg-amber-50/60 dark:bg-[#F59E0B]/5 border border-amber-200 dark:border-[#F59E0B]/25 space-y-2">
          <div className="font-semibold text-amber-700 dark:text-[#F59E0B] uppercase tracking-wide text-[11px]">
            3) Risks &amp; Uncertainties
          </div>
          <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
            {brief.risksAndUncertainties.map((item, idx) => (
              <li key={idx} className="leading-relaxed">
                • {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2">
          <div className="font-semibold text-slate-800 dark:text-slate-200 uppercase tracking-wide text-[11px]">
            4) Further Research
          </div>
          <ul className="space-y-2 text-slate-700 dark:text-slate-300">
            {brief.furtherResearch.map((item, idx) => {
              const safeUrl = item.url ? sanitizeExternalUrl(item.url) : '';
              return (
                <li key={idx} className="leading-relaxed">
                  <span>• {item.text}</span>
                  {safeUrl && (
                    <>
                      {' '}
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, safeUrl)}
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                      >
                        <span>{item.linkLabel || 'Open Reference'}</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="pt-2.5 border-t border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span>{brief.attributionLabel}</span>
        <span>Strictly informational · Not financial advice</span>
      </div>
    </section>
  );
};
