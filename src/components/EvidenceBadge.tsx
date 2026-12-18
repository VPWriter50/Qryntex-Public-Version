import React from 'react';
import {
  AlertTriangle,
  ExternalLink,
  HelpCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AnyEvidenceStatus, EvidenceStatus } from '../types';
import { openExternalUrl, sanitizeExternalUrl } from '../utils/links';

export function normalizeEvidenceStatus(status?: AnyEvidenceStatus): EvidenceStatus {
  if (!status) return 'Estimated';
  if (status === 'Verified' || status === 'Estimated' || status === 'Disputed' || status === 'Unavailable') {
    return status;
  }
  if (status === 'Official Source' || status === 'Third-Party Verified') {
    return 'Verified';
  }
  if (status === 'Conflicting Data') {
    return 'Disputed';
  }
  return 'Unavailable';
}

interface EvidenceBadgeProps {
  status?: AnyEvidenceStatus;
  lastChecked?: string;
  sourceUrl?: string;
  compact?: boolean;
}

export const EvidenceBadge: React.FC<EvidenceBadgeProps> = ({
  status,
  lastChecked,
  sourceUrl,
  compact = false,
}) => {
  const normalized = normalizeEvidenceStatus(status);

  const config: Record<
    EvidenceStatus,
    { classes: string; icon: React.ComponentType<{ className?: string }> }
  > = {
    Verified: {
      classes:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
      icon: ShieldCheck,
    },
    Estimated: {
      classes:
        'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
      icon: Sparkles,
    },
    Disputed: {
      classes:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
      icon: AlertTriangle,
    },
    Unavailable: {
      classes:
        'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
      icon: HelpCircle,
    },
  };

  const entry = config[normalized];
  const Icon = entry.icon;
  const safeUrl = sourceUrl && /^https?:\/\//i.test(sourceUrl) ? sanitizeExternalUrl(sourceUrl) : '';

  const content = (
    <>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{normalized}</span>
      {lastChecked && !compact && (
        <span className="opacity-75 font-mono text-xs">· {lastChecked}</span>
      )}
      {safeUrl && <ExternalLink className="w-3 h-3 opacity-75 shrink-0" />}
    </>
  );

  const badgeCls = `inline-flex items-center gap-1.5 rounded-md border font-medium whitespace-nowrap ${
    compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
  } ${entry.classes}`;

  if (safeUrl) {
    return (
      <a
        href={safeUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          e.stopPropagation();
          openExternalUrl(e, safeUrl);
        }}
        title={`${normalized}${lastChecked ? ` · Checked ${lastChecked}` : ''} · Open source`}
        className={`${badgeCls} hover:opacity-85 transition-opacity`}
      >
        {content}
      </a>
    );
  }

  return (
    <span
      title={lastChecked ? `${normalized} · Last checked ${lastChecked}` : normalized}
      className={badgeCls}
    >
      {content}
    </span>
  );
};
