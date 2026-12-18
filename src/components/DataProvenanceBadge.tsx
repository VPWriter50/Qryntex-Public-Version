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
  return new Date(parsed).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const DataProvenanceBadge: React.FC<DataProvenanceBadgeProps> = ({
  provenance,
  state,
  sourceName,
  lastObserved,
  lastFetched,
  compact = false,
}) => {
  const effectiveState: DataProvenanceState = provenance?.state || state || 'cached';
  const effectiveSource = provenance?.sourceName || sourceName || 'Telemetry';
  const observedRaw = provenance?.lastObserved || lastObserved;
  const fetchedRaw = provenance?.lastFetched || lastFetched;

  const observedLabel = formatProvenanceTimestamp(observedRaw);
  const fetchedLabel = formatProvenanceTimestamp(fetchedRaw);

  const meta: Record<
    DataProvenanceState,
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

  const entry = meta[effectiveState] || meta.cached;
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
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${entry.classes}`}
    >
      <Icon className={compact ? 'w-2.5 h-2.5 shrink-0' : 'w-3 h-3 shrink-0'} />
      <span>{entry.label}</span>
      {!compact && effectiveSource && (
        <span className="opacity-80 hidden sm:inline">· {effectiveSource}</span>
      )}
      {!compact && (observedRaw || fetchedRaw) && (
        <span className="opacity-75 font-mono text-[10px] inline-flex items-center gap-1">
          <Database className="w-2.5 h-2.5 opacity-70" />
          <span>Obs {observedLabel}</span>
          {fetchedRaw && fetchedLabel !== observedLabel && (
            <span>/ Fetch {fetchedLabel}</span>
          )}
        </span>
      )}
    </span>
  );
};
