import React from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, ShieldCheck } from 'lucide-react';
import type { EvidenceStatus } from '../types';

interface EvidenceBadgeProps {
  status?: EvidenceStatus;
  lastChecked?: string;
  compact?: boolean;
}

export const EvidenceBadge: React.FC<EvidenceBadgeProps> = ({
  status = 'Third-Party Verified',
  lastChecked,
  compact = false,
}) => {
  const config: Record<
    EvidenceStatus,
    { classes: string; icon: React.ComponentType<{ className?: string }> }
  > = {
    'Official Source': {
      classes:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
      icon: ShieldCheck,
    },
    'Third-Party Verified': {
      classes:
        'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
      icon: CheckCircle2,
    },
    'Conflicting Data': {
      classes:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
      icon: AlertTriangle,
    },
    Unverified: {
      classes:
        'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
      icon: HelpCircle,
    },
  };

  const entry = config[status] || config['Third-Party Verified'];
  const Icon = entry.icon;

  return (
    <span
      title={lastChecked ? `${status} · Last checked ${lastChecked}` : status}
      className={`inline-flex items-center gap-1 rounded-md border font-medium whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${entry.classes}`}
    >
      <Icon className={compact ? 'w-2.5 h-2.5 shrink-0' : 'w-3 h-3 shrink-0'} />
      <span>{status}</span>
      {lastChecked && !compact && (
        <span className="opacity-70 font-mono text-[10px]">· {lastChecked}</span>
      )}
    </span>
  );
};
