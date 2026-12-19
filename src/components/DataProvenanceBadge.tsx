import React from 'react';
import { AlertTriangle, Clock, Database, Radio, WifiOff } from 'lucide-react';
import type { DataProvenance, DataProvenanceState } from '../types';

interface DataProvenanceBadgeProps {
  provenance?: DataProvenance;
  state?: DataProvenanceState;
  sourceName?: string;
  lastObserved?: string;
  lastFetched?: string;
  compact?: boolean;
}

export function formatProvenanceTimestamp(value?: string): string {
  if (!value) return '—';
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return value;
  const d = new Date(parsed);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const STALE_BADGE_THRESHOLD_MS = 20 * 60 * 1000;

export const DataProvenanceBadge: React.FC<DataProvenanceBadgeProps> = ({
  provenance,
  state,
  sourceName,
  lastObserved,
  lastFetched,
  compact = false,
}) => {
  const effectiveState: DataProvenanceState = provenance?.state || state || 'unavailable';
  const effectiveSource = provenance?.sourceName || sourceName || 'Telemetry';
  const observedRaw = provenance?.lastObserved || lastObserved;
  const fetchedRaw = provenance?.lastFetched || lastFetched;

  const refStamp = fetchedRaw || observedRaw;
  const refMs = refStamp ? Date.parse(refStamp) : NaN;
  const isStale =
    (effectiveState === 'live' || effectiveState === 'cached') &&
    Number.isFinite(refMs) &&
    Date.now() - refMs > STALE_BADGE_THRESHOLD_MS;

  const observedLabel = formatProvenanceTimestamp(observedRaw);
  const fetchedLabel = formatProvenanceTimestamp(fetchedRaw);

  const meta: Record<
    DataProvenanceState | 'stale',
    {
      label: string;
      classes: string;
      icon: React.ComponentType<{ className?: string }>;
    }
  > = {
    live: {
      label: 'Live',
      classes:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-[#10B981]/15 dark:text-[#10B981] dark:border-[#10B981]/30',
      icon: Radio,
    },
    cached: {
      label: 'Cached',
      classes:
        'bg-sky-50 text-sky-700 border-sky-200 dark:bg-[#38BDF8]/15 dark:text-[#38BDF8] dark:border-[#38BDF8]/30',
      icon: Clock,
    },
    stale: {
      label: 'Stale',
      classes:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-[#F59E0B]/15 dark:text-[#F59E0B] dark:border-[#F59E0B]/30',
      icon: AlertTriangle,
    },
    fallback: {
      label: 'Fallback',
      classes:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-[#F59E0B]/15 dark:text-[#F59E0B] dark:border-[#F59E0B]/30',
      icon: AlertTriangle,
    },
    unavailable: {
      label: 'Unavailable',
      classes:
        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-[#EF4444]/15 dark:text-[#EF4444] dark:border-[#EF4444]/30',
      icon: WifiOff,
    },
  };

  const entry = isStale ? meta.stale : meta[effectiveState] || meta.unavailable;
  const Icon = entry.icon;

  const tooltip = `${effectiveSource} · Status: ${entry.label}${
    observedRaw ? ` · Last Observed: ${observedLabel}` : ''
  }${fetchedRaw ? ` · Last Fetched: ${fetchedLabel}` : ''}${
    provenance?.note ? ` · ${provenance.note}` : ''
  }`;

  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1.5 rounded-md border font-medium whitespace-nowrap ${
        compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
      } ${entry.classes}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{entry.label}</span>
      {!compact && effectiveSource && (
        <span className="opacity-85 hidden sm:inline">· {effectiveSource}</span>
      )}
      {!compact && (observedRaw || fetchedRaw) && (
        <span className="opacity-80 font-mono text-xs inline-flex items-center gap-1">
          <Database className="w-3 h-3 opacity-70" />
          <span>Obs {observedLabel}</span>
          {fetchedRaw && fetchedLabel !== observedLabel && (
            <span>/ Fetch {fetchedLabel}</span>
          )}
        </span>
      )}
    </span>
  );
};
