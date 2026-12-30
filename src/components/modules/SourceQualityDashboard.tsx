import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type {
  ArticleSourceConfig,
  SourceFetchTelemetry,
  SourceOperationalStatus,
} from '../../types/articles';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';

interface SourceQualityDashboardProps {
  sources: ArticleSourceConfig[];
  telemetry: SourceFetchTelemetry[];
  isLoading?: boolean;
  onRefresh?: () => void;
  onToggleSource?: (sourceId: string) => void;
  onDeleteSource?: (sourceId: string) => void;
  allowDelete?: boolean;
}

function getStatusBadgeClass(status: SourceOperationalStatus): string {
  switch (status) {
    case 'live':
      return 'bg-[#10B981]/15 border-[#10B981]/40 text-emerald-700 dark:text-[#10B981]';
    case 'cached':
      return 'bg-[#0052FF]/10 border-[#0052FF]/35 text-[#0052FF] dark:text-[#38BDF8]';
    case 'stale':
      return 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-amber-700 dark:text-[#F59E0B]';
    case 'restricted':
      return 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-amber-700 dark:text-[#F59E0B]';
    case 'unavailable':
    default:
      return 'bg-[#EF4444]/10 border-[#EF4444]/35 text-red-700 dark:text-[#EF4444]';
  }
}

function formatShortStamp(iso: string | null): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const SourceQualityDashboard: React.FC<SourceQualityDashboardProps> = ({
  sources,
  telemetry,
  isLoading = false,
  onRefresh,
  onToggleSource,
  onDeleteSource,
  allowDelete = false,
}) => {
  const telemetryById = new Map<string, SourceFetchTelemetry>(
    telemetry.map((t) => [t.sourceId, t])
  );

  const liveCount = telemetry.filter((t) => t.status === 'live').length;
  const cachedOrStaleCount = telemetry.filter(
    (t) => t.status === 'cached' || t.status === 'stale'
  ).length;
  const unavailableCount = telemetry.filter(
    (t) => t.status === 'unavailable' || t.status === 'restricted'
  ).length;
  const totalDuplicates = telemetry.reduce((sum, t) => sum + (t.duplicatesRemoved || 0), 0);

  return (
    <div className="space-y-4">
      {/* Explicit Browser-Session Disclosure Banner */}
      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8] shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-white">
              Browser-Session Checks (Not Global 24/7 Monitoring):
            </span>{' '}
            Statuses below reflect live client-side RSS/API checks executed in your current browser
            session at $0 cost. Paywalled or CORS/bot-protected feeds degrade cleanly to{' '}
            <span className="font-mono">restricted</span> or{' '}
            <span className="font-mono">unavailable</span> without scraping or fabrication.
          </div>
        </div>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-[#0045D8] disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'Checking...' : 'Run Session Check'}</span>
          </button>
        )}
      </div>

      {/* Source Status Distribution Bar */}
      {(() => {
        const total = Math.max(1, sources.length);
        const livePct = Math.round((liveCount / total) * 100);
        const cachedPct = Math.round((cachedOrStaleCount / total) * 100);
        const downPct = Math.max(0, 100 - livePct - cachedPct);
        return (
          <div className="p-3 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Session Source Health Distribution
              </span>
              <span className="font-mono tabular-nums text-emerald-700 dark:text-[#10B981]">
                {livePct}% Live Hit Rate ({liveCount}/{sources.length})
              </span>
            </div>
            <div className="h-2 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-[#070B12]">
              <div className="h-full bg-[#10B981]" style={{ width: `${livePct}%` }} />
              <div className="h-full bg-[#0052FF] dark:bg-[#38BDF8]" style={{ width: `${cachedPct}%` }} />
              <div className="h-full bg-[#F59E0B]" style={{ width: `${downPct}%` }} />
            </div>
          </div>
        );
      })()}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Live in Session</div>
          <div className="text-lg font-semibold text-emerald-700 dark:text-[#10B981] tabular-nums">
            {liveCount} / {sources.length}
          </div>
        </div>
        <div className="p-3 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Cached / Stale</div>
          <div className="text-lg font-semibold text-[#0052FF] dark:text-[#38BDF8] tabular-nums">
            {cachedOrStaleCount}
          </div>
        </div>
        <div className="p-3 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Unavailable / Restricted
          </div>
          <div className="text-lg font-semibold text-amber-700 dark:text-[#F59E0B] tabular-nums">
            {unavailableCount}
          </div>
        </div>
        <div className="p-3 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Duplicates Removed</div>
          <div className="text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
            {totalDuplicates}
          </div>
        </div>
      </div>

      {/* Per-Source Telemetry Table */}
      <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0B0F17]">
              <th className="py-2.5 px-3 font-semibold">Source &amp; Category</th>
              <th className="py-2.5 px-3 font-semibold">Session Status</th>
              <th className="py-2.5 px-3 font-semibold text-right">Retrieved</th>
              <th className="py-2.5 px-3 font-semibold text-right">Dupes Dropped</th>
              <th className="py-2.5 px-3 font-semibold">Last Fetch / Latest Item</th>
              <th className="py-2.5 px-3 font-semibold">Notes</th>
              <th className="py-2.5 px-3 font-semibold text-right">Control</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B]">
            {sources.map((src) => {
              const row = telemetryById.get(src.id);
              const status: SourceOperationalStatus = !src.enabled
                ? 'unavailable'
                : row?.status || 'unavailable';

              return (
                <tr
                  key={src.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-[#131C2B]/60 transition-colors"
                >
                  <td className="py-3.5 px-3 align-top">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {src.name}
                      </span>
                      <a
                        href={sanitizeExternalUrl(src.siteUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, src.siteUrl)}
                        aria-label={`Visit ${src.name}`}
                        className="text-slate-400 hover:text-[#0052FF] dark:hover:text-[#38BDF8]"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {src.sourceCategory} · {src.feedType.toUpperCase()}
                    </div>
                  </td>

                  <td className="py-3.5 px-3 align-top whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-semibold capitalize ${getStatusBadgeClass(
                        status
                      )}`}
                    >
                      {status === 'live' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : status === 'restricted' ? (
                        <ShieldAlert className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      <span>{status}</span>
                    </span>
                  </td>

                  <td className="py-3.5 px-3 align-top text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {row?.retrievedCount ?? 0}
                  </td>

                  <td className="py-3.5 px-3 align-top text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {row?.duplicatesRemoved ?? 0}
                  </td>

                  <td className="py-3.5 px-3 align-top tabular-nums text-xs text-slate-600 dark:text-slate-300">
                    <div>Fetch: {formatShortStamp(row?.lastSuccessfulFetch || null)}</div>
                    <div className="text-slate-500 dark:text-slate-400">
                      Latest: {formatShortStamp(row?.latestPublishedAt || null)}
                    </div>
                  </td>

                  <td className="py-3.5 px-3 align-top max-w-[220px] text-xs text-slate-500 dark:text-slate-400">
                    {row?.errorNote || (!row ? 'Not yet checked in this session.' : src.notes || 'Active feed')}
                  </td>

                  <td className="py-3.5 px-3 align-top text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {onToggleSource && (
                        <button
                          type="button"
                          onClick={() => onToggleSource(src.id)}
                          className={`px-2 py-1 rounded border text-xs font-semibold ${
                            src.enabled
                              ? 'bg-[#10B981]/10 border-[#10B981]/40 text-emerald-700 dark:text-[#10B981]'
                              : 'border-slate-300 dark:border-[#1E293B] text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {src.enabled ? 'Active' : 'Paused'}
                        </button>
                      )}
                      {allowDelete && onDeleteSource && src.feedType !== 'internal' && (
                        <button
                          type="button"
                          onClick={() => onDeleteSource(src.id)}
                          aria-label={`Remove ${src.name}`}
                          className="p-1 rounded border border-slate-200 dark:border-[#1E293B] text-slate-400 hover:text-[#EF4444] hover:border-[#EF4444]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
