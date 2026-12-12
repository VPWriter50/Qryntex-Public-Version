import React from 'react';
import { Sparkles, X } from 'lucide-react';
import type { AiResearchBrief } from '../utils/aiBrief';

interface AiBriefPanelProps {
  brief: AiResearchBrief;
  onClose: () => void;
}

export const AiBriefPanel: React.FC<AiBriefPanelProps> = ({ brief, onClose }) => {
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
              <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${impactColor}`}>
                Market Impact: {brief.marketImpact}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Evidence-based synthesis · Generated at {brief.generatedAt}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI Research Brief"
          className="self-start sm:self-auto p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E293B]"
        >
          <X className="w-4 h-4" />
        </button>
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

      {/* Strict Separation: Facts, Estimates, Interpretations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-1.5">
          <div className="font-semibold text-[#10B981] uppercase tracking-wide text-[11px]">
            Verified Facts
          </div>
          <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
            {brief.facts.map((item, idx) => (
              <li key={idx} className="leading-relaxed">• {item}</li>
            ))}
          </ul>
        </div>

        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-1.5">
          <div className="font-semibold text-amber-600 dark:text-[#F59E0B] uppercase tracking-wide text-[11px]">
            Heuristic Estimates
          </div>
          <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
            {brief.estimates.map((item, idx) => (
              <li key={idx} className="leading-relaxed">• {item}</li>
            ))}
          </ul>
        </div>

        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-1.5">
          <div className="font-semibold text-[#0052FF] dark:text-[#38BDF8] uppercase tracking-wide text-[11px]">
            Interpretations
          </div>
          <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
            {brief.interpretations.map((item, idx) => (
              <li key={idx} className="leading-relaxed">• {item}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="pt-2.5 border-t border-slate-200 dark:border-[#1E293B] text-xs text-slate-600 dark:text-slate-300">
        <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">Analyst Guidance: </span>
        {brief.actionNote}
      </div>
    </section>
  );
};
