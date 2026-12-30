import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  Flag,
  Mail,
  Map,
  MessageSquarePlus,
  Palette,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  getAnomalyEvents,
  getCanonicalHealthMap,
  getFailureQueue,
  getHealthLogs,
  recordHealthLog,
  SOURCE_AUDIT_METADATA,
} from '../services/healthRegistry';
import {
  getProviderRegistrySummary,
  listRegisteredProviders,
  resetProviderOverrides,
  setProviderEnabled,
  type ProviderAccessTier,
} from '../services/providerRegistry';
import type {
  AnomalyEvent,
  DataHealthLog,
  FailedIngestionTask,
  MasterConfig,
} from '../types';
import {
  generateAnomalyDigestBrief,
  type AiResearchBrief,
} from '../utils/aiBrief';
import { openExternalUrl, sanitizeExternalUrl } from '../utils/links';
import { AiBriefPanel } from './AiBriefPanel';
import { QRYNTEX_FAVICON_SVG, QryntexWordmark } from './QryntexLogo';
import { SocialLinksRow } from './SocialLinksRow';
import { SqrynmSection } from './SqrynmSection';

interface CompanySourcesPageProps {
  config: MasterConfig;
  scrollToSourcesSignal: number;
  scrollToSqrynmSignal?: number;
  onBackToMain?: () => void;
  onOpenSponsorModal: () => void;
  onOpenFeedbackModal?: () => void;
  onOpenSubmitCorrection?: () => void;
}

const BRAND_COLORS = [
  { name: 'Light Canvas', hex: '#F8FAFC' },
  { name: 'Obsidian Dark', hex: '#070B12' },
  { name: 'Primary Cobalt', hex: '#0052FF' },
  { name: 'Cyan Telemetry', hex: '#38BDF8' },
  { name: 'Emerald Verified', hex: '#10B981' },
  { name: 'Amber Alert', hex: '#F59E0B' },
] as const;

export const CompanySourcesPage: React.FC<CompanySourcesPageProps> = ({
  config,
  scrollToSourcesSignal,
  scrollToSqrynmSignal = 0,
  onBackToMain,
  onOpenSponsorModal,
  onOpenFeedbackModal,
  onOpenSubmitCorrection,
}) => {
  const [svgCopied, setSvgCopied] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [healthLogs, setHealthLogs] = useState<DataHealthLog[]>(() => getHealthLogs());
  const [canonicalMap, setCanonicalMap] = useState<Map<string, DataHealthLog>>(() =>
    getCanonicalHealthMap()
  );
  const [anomalies, setAnomalies] = useState<AnomalyEvent[]>(() => getAnomalyEvents());
  const [failureQueue, setFailureQueue] = useState<FailedIngestionTask[]>(() =>
    getFailureQueue()
  );
  const [telemetryFilter, setTelemetryFilter] = useState<
    'all' | 'live' | 'cached' | 'reference' | 'issues'
  >('all');
  const [sourceQuery, setSourceQuery] = useState('');
  const [anomalyBrief, setAnomalyBrief] = useState<AiResearchBrief | null>(null);
  const [registryVersion, setRegistryVersion] = useState(0);
  const [probeBusy, setProbeBusy] = useState(false);
  const [probeSummary, setProbeSummary] = useState<{
    probedAt: string;
    totalRegistered: number;
    canonicalCount: number;
    adapterCount: number;
    liveCount: number;
    cachedCount: number;
    referenceCount: number;
    unavailableCount: number;
  } | null>(null);
  const [probeMap, setProbeMap] = useState<
    Record<string, { status: 'live' | 'cached' | 'reference' | 'unavailable'; httpStatus: number | string; latencyMs: number; checkedAt: string }>
  >({});

  const refreshAllTelemetry = () => {
    setHealthLogs(getHealthLogs());
    setCanonicalMap(getCanonicalHealthMap());
    setAnomalies(getAnomalyEvents());
    setFailureQueue(getFailureQueue());
    setRegistryVersion((v) => v + 1);
  };

  const runLiveProbe = async (force = false) => {
    setProbeBusy(true);
    try {
      const resp = await fetch(`/api/v1/intel/probe-sources${force ? '?force=1' : ''}`);
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        ok: boolean;
        probedAt: string;
        totalRegistered: number;
        canonicalCount: number;
        adapterCount: number;
        liveCount: number;
        cachedCount: number;
        referenceCount: number;
        unavailableCount: number;
        results: Array<{
          id: string;
          name: string;
          kind: 'canonical' | 'adapter';
          status: 'live' | 'cached' | 'reference' | 'unavailable';
          httpStatus: number | string;
          latencyMs: number;
          checkedAt: string;
        }>;
      };
      if (!data.ok || !Array.isArray(data.results)) return;
      const nextMap: Record<
        string,
        { status: 'live' | 'cached' | 'reference' | 'unavailable'; httpStatus: number | string; latencyMs: number; checkedAt: string }
      > = {};
      for (const r of data.results) {
        nextMap[r.id] = {
          status: r.status,
          httpStatus: r.httpStatus,
          latencyMs: r.latencyMs,
          checkedAt: r.checkedAt,
        };
        if (r.status === 'live') {
          recordHealthLog({
            sourceId: r.id,
            sourceName: r.name,
            endpointUrl: r.id,
            status: 'live',
            lastObserved: `${r.httpStatus} · ${r.latencyMs}ms`,
            recordCount: 1,
          });
        } else if (r.status === 'cached') {
          recordHealthLog({
            sourceId: r.id,
            sourceName: r.name,
            endpointUrl: r.id,
            status: 'cached',
            lastObserved: `HTTP ${r.httpStatus} (cached)`,
            errorDetail: `Upstream rate-limit pacing active (HTTP ${r.httpStatus}).`,
          });
        }
      }
      setProbeMap(nextMap);
      setProbeSummary({
        probedAt: data.probedAt,
        totalRegistered: data.totalRegistered,
        canonicalCount: data.canonicalCount,
        adapterCount: data.adapterCount,
        liveCount: data.liveCount,
        cachedCount: data.cachedCount,
        referenceCount: data.referenceCount,
        unavailableCount: data.unavailableCount,
      });
      refreshAllTelemetry();
    } catch {
      // keep existing browser telemetry on transient network error
    } finally {
      setProbeBusy(false);
    }
  };

  useEffect(() => {
    refreshAllTelemetry();
    void runLiveProbe(false);
    const timer = window.setInterval(refreshAllTelemetry, 4000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  useEffect(() => {
    if (scrollToSourcesSignal > 0) {
      const el = document.getElementById('sources-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [scrollToSourcesSignal]);

  useEffect(() => {
    if (scrollToSqrynmSignal > 0) {
      const el = document.getElementById('sqrynm-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [scrollToSqrynmSignal]);

  const handleCopySvg = () => {
    navigator.clipboard.writeText(QRYNTEX_FAVICON_SVG);
    setSvgCopied(true);
    window.setTimeout(() => setSvgCopied(false), 1800);
  };

  const handleCopyHex = (hex: string) => {
    navigator.clipboard.writeText(hex);
    setCopiedHex(hex);
    window.setTimeout(() => setCopiedHex(null), 1400);
  };

  const { companyProfile, sources, monetization } = config;

  return (
    <div className="space-y-8">
      <section className="p-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-sm dark:shadow-none">
        <div className="space-y-2">
          <QryntexWordmark logoSize={46} />
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight mt-1">
              {companyProfile.name}
            </h2>
            <p className="text-sm text-[#0052FF] dark:text-[#38BDF8] font-medium mt-0.5">
              {companyProfile.tagline}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-2 max-w-2xl leading-relaxed">
              Chain-neutral, evidence-based AI crypto intelligence, Web3 infrastructure, and future finance research platform operating across 30+ blockchains under a strict $0 Free-Access Policy.
            </p>
            <div className="mt-3">
              <SocialLinksRow socialLinks={config.socialLinks} compact />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={`mailto:${companyProfile.contactEmail}`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[40px]"
          >
            <Mail className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
            <span>{companyProfile.contactEmail}</span>
          </a>
          {onOpenSubmitCorrection && (
            <button
              type="button"
              onClick={onOpenSubmitCorrection}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-800 dark:text-white min-h-[40px]"
            >
              <Flag className="w-3.5 h-3.5 text-[#0052FF]" />
              <span>Submit Project / Correction</span>
            </button>
          )}
          {onOpenFeedbackModal && (
            <button
              type="button"
              onClick={onOpenFeedbackModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-800 dark:text-white min-h-[40px]"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 text-[#0052FF]" />
              <span>Pilot Feedback</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSponsorModal}
            className="px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white min-h-[40px]"
          >
            Contact Us
          </button>
        </div>
      </section>

      {/* Live Telemetry Health Distribution */}
      {(() => {
        const regSummary = getProviderRegistrySummary(sources);
        const totalRegistered = probeSummary?.totalRegistered ?? regSummary.totalRegistered;
        const allLogs = Array.from(canonicalMap.values());
        const liveCnt = probeSummary ? probeSummary.liveCount : allLogs.filter((l) => l.status === 'live').length;
        const cachedCnt = probeSummary ? probeSummary.cachedCount : allLogs.filter((l) => l.status === 'cached').length;
        const refCnt = probeSummary ? probeSummary.referenceCount : allLogs.filter((l) => l.status === 'fallback').length;
        const issueCnt = probeSummary ? probeSummary.unavailableCount : allLogs.filter((l) => l.status === 'unavailable').length;
        const total = Math.max(1, totalRegistered);
        const livePct = Math.round((liveCnt / total) * 100);
        const cachedPct = Math.round((cachedCnt / total) * 100);
        const refPct = Math.round((refCnt / total) * 100);
        const issuePct = Math.max(0, 100 - livePct - cachedPct - refPct);
        return (
          <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Platform Data Health &amp; Live {totalRegistered}-API Coverage
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Server-verified probe across {regSummary.canonicalSources} canonical sources + {regSummary.protocolAdapters} direct DeFi protocol adapters ({totalRegistered} total).
                  {probeSummary && (
                    <span className="ml-1 font-mono">
                      Last probe: {new Date(probeSummary.probedAt).toLocaleTimeString()}
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={probeBusy}
                onClick={() => void runLiveProbe(true)}
                className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 disabled:opacity-60 text-xs font-semibold text-white whitespace-nowrap transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${probeBusy ? 'animate-spin' : ''}`} />
                <span>{probeBusy ? 'Probing 76 APIs...' : 'Probe All 76 APIs'}</span>
              </button>
            </div>

            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-[#070B12]">
              <div className="h-full bg-emerald-500 dark:bg-[#10B981]" style={{ width: `${livePct}%` }} />
              <div className="h-full bg-[#0052FF] dark:bg-[#38BDF8]" style={{ width: `${cachedPct}%` }} />
              <div className="h-full bg-slate-400 dark:bg-slate-500" style={{ width: `${refPct}%` }} />
              <div className="h-full bg-rose-500 dark:bg-[#EF4444]" style={{ width: `${issuePct}%` }} />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <p className="text-xs text-slate-500 dark:text-slate-400">Live Responding</p>
                <p className="text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-[#10B981] mt-0.5">
                  {liveCnt} / {totalRegistered}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">{livePct}% HTTP 200 OK</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <p className="text-xs text-slate-500 dark:text-slate-400">Cached / Reference</p>
                <p className="text-lg font-bold font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8] mt-0.5">
                  {cachedCnt + refCnt}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {cachedCnt} paced/cached · {refCnt} key-req
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <p className="text-xs text-slate-500 dark:text-slate-400">Anomalies Detected</p>
                <p className="text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                  {anomalies.length}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Automated checks</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <p className="text-xs text-slate-500 dark:text-slate-400">Open Feed Issues</p>
                <p className="text-lg font-bold font-mono tabular-nums text-rose-600 dark:text-[#EF4444] mt-0.5">
                  {issueCnt + failureQueue.length}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {failureQueue.length} queued retries
                </p>
              </div>
            </div>
          </section>
        );
      })()}

      {/* Current Development Stage (Early-Stage Pilot) */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#0F1623] border border-[#0052FF]/30 dark:border-[#38BDF8]/30 space-y-4 shadow-sm dark:shadow-none">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Current Development Stage (Early-Stage Pilot)
          </h3>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#0052FF]/10 dark:bg-[#38BDF8]/10 text-[#0052FF] dark:text-[#38BDF8] border border-[#0052FF]/25 w-fit">
            Pilot Version · Not Yet Commercially Launched
          </span>
        </div>
        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          Qryntex is currently available as an early-stage pilot (MVP). We&apos;re developing a multi-chain crypto and Web3 intelligence platform focused on market insights, project research, ecosystem intelligence, fundraising data, on-chain analytics and AI-powered research. The platform is actively evolving. Some features, data sources and analytical capabilities may be experimental, limited or subject to change. We&apos;re inviting early users, researchers, developers and industry professionals to explore the platform and share feedback as we shape its next phase. Qryntex is not yet a commercial release.
        </p>
        <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            <strong className="text-slate-900 dark:text-white">Pilot Feedback:</strong>{' '}
            Submit bug reports, feature requests, or research suggestions directly to the Admin review queue or message us.
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenFeedbackModal && (
              <button
                type="button"
                onClick={onOpenFeedbackModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>Submit Pilot Feedback</span>
              </button>
            )}
            <a
              href={`mailto:${companyProfile.contactEmail}?subject=${encodeURIComponent(
                'Qryntex Early-Stage Pilot Feedback'
              )}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <Mail className="w-3.5 h-3.5 text-[#0052FF]" />
              <span>Email</span>
            </a>
            <a
              href={sanitizeExternalUrl(config.socialLinks?.telegramUrl || 'https://t.me/qryntex')}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) =>
                openExternalUrl(e, config.socialLinks?.telegramUrl || 'https://t.me/qryntex')
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#38BDF8] text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <Send className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
              <span>Telegram</span>
            </a>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <article className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-2 shadow-sm dark:shadow-none">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Mission</h3>
          <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
            {companyProfile.mission}
          </p>
        </article>
        <article className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-2 shadow-sm dark:shadow-none">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Vision</h3>
          <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
            {companyProfile.vision}
          </p>
        </article>
        <article className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-emerald-200 dark:border-[#10B981]/30 space-y-2 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-[#10B981]">
            <ShieldCheck className="w-4 h-4" />
            <span>$0 Free-Access &amp; Non-Custodial Policy</span>
          </div>
          <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
            {companyProfile.securityStatement}
          </p>
          <div className="pt-2 text-xs font-mono text-slate-500 dark:text-slate-400 break-all">
            Public Treasury / Verification Wallet: {monetization.feeRecipientWallet}
          </div>
        </article>
      </section>

      {/* Secondary Community Support Initiative: SQRYNM */}
      <SqrynmSection onBackToMain={onBackToMain} />

      {/* Live API Data Quality & Health Telemetry */}
      <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
        {(() => {
          const reconciledRows = sources.map((src) => {
            const log = canonicalMap.get(src.id);
            const meta = SOURCE_AUDIT_METADATA[src.id];
            const isRef = Boolean(meta?.isReferenceOnly);
            const status = log?.status || (isRef ? 'cached' : 'cached');
            const confidence = log?.confidenceScore ?? (isRef ? 50 : 70);
            const quality = log?.dataQualityStatus ?? (isRef ? 'good' : 'stale');
            return { src, log, meta, isRef, status, confidence, quality };
          });
          const liveCount = reconciledRows.filter((r) => r.log?.status === 'live').length;
          const refCount = reconciledRows.filter((r) => r.isRef).length;
          const issueCount = reconciledRows.filter(
            (r) =>
              r.log?.status === 'fallback' ||
              r.log?.status === 'unavailable' ||
              Boolean(r.meta?.overlapNote)
          ).length;
          const avgConfidence =
            reconciledRows.length > 0
              ? Math.round(
                  reconciledRows.reduce((s, r) => s + r.confidence, 0) /
                    reconciledRows.length
                )
              : 0;
          const q = sourceQuery.trim().toLowerCase();
          const visibleRows = reconciledRows.filter((r) => {
            if (telemetryFilter === 'live' && r.log?.status !== 'live') return false;
            if (telemetryFilter === 'cached' && r.log?.status === 'live') return false;
            if (telemetryFilter === 'reference' && !r.isRef) return false;
            if (
              telemetryFilter === 'issues' &&
              r.log?.status !== 'fallback' &&
              r.log?.status !== 'unavailable' &&
              !r.meta?.overlapNote
            ) {
              return false;
            }
            if (
              q &&
              !`${r.src.name} ${r.src.category} ${r.src.domain} ${r.src.id}`
                .toLowerCase()
                .includes(q)
            ) {
              return false;
            }
            return true;
          });

          const handleExportAuditJson = () => {
            const payload = {
              exportedAt: new Date().toISOString(),
              canonicalSourceCount: sources.length,
              liveObservedCount: liveCount,
              referenceOnlyCount: refCount,
              avgConfidenceScore: avgConfidence,
              anomalies,
              failureQueue,
              rawLogsCount: healthLogs.length,
              sources: reconciledRows.map((r) => ({
                id: r.src.id,
                name: r.src.name,
                category: r.src.category,
                endpointUrl: r.src.endpointUrl,
                accessTier: r.meta?.accessTier || 'keyless',
                status: r.log?.status || 'unobserved',
                confidenceScore: r.confidence,
                dataQualityStatus: r.quality,
                lastObserved: r.log?.lastObserved || null,
                recordCount: r.log?.recordCount ?? null,
                overlapNote: r.meta?.overlapNote || null,
              })),
            };
            const blob = new Blob([JSON.stringify(payload, null, 2)], {
              type: 'application/json;charset=utf-8',
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `qryntex-data-audit-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
          };

          return (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#10B981]" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Canonical {sources.length}-Source Data Health, Quality &amp; Anomaly Centre
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Browser-session reconciliation with confidence scoring, overlap flags, and retry queue tracking
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAnomalyBrief(generateAnomalyDigestBrief(anomalies))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF]/10 border border-[#0052FF]/30 hover:bg-[#0052FF]/15 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Anomaly Brief</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportAuditJson}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Audit JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={refreshAllTelemetry}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              {anomalyBrief && (
                <AiBriefPanel brief={anomalyBrief} onClose={() => setAnomalyBrief(null)} />
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Live Observed</div>
                  <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-[#10B981]">
                    {liveCount} / {sources.length}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Avg Confidence</div>
                  <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                    {avgConfidence}/100
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Reference-Only</div>
                  <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {refCount}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Overlaps / Issues</div>
                  <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-[#F59E0B]">
                    {issueCount}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Anomalies / Queue</div>
                  <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {anomalies.length} / {failureQueue.length}
                  </div>
                </div>
              </div>

              {(anomalies.length > 0 || failureQueue.length > 0) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {anomalies.length > 0 && (
                    <div className="p-3.5 rounded-lg bg-amber-50/70 dark:bg-amber-500/5 border border-amber-200 dark:border-amber-500/25 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Active Market &amp; Telemetry Anomalies ({anomalies.length})</span>
                      </div>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {anomalies.slice(0, 6).map((a) => (
                          <div key={a.id} className="text-xs text-slate-700 dark:text-slate-300">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {a.entity}
                            </span>{' '}
                            — {a.summary}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {failureQueue.length > 0 && (
                    <div className="p-3.5 rounded-lg bg-red-50/60 dark:bg-red-500/5 border border-red-200 dark:border-red-500/25 space-y-2">
                      <div className="text-xs font-semibold text-red-700 dark:text-red-400">
                        Retry &amp; Failure Recovery Queue ({failureQueue.length})
                      </div>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {failureQueue.slice(0, 6).map((t) => (
                          <div key={t.sourceId} className="text-xs text-slate-700 dark:text-slate-300">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {t.sourceName}
                            </span>{' '}
                            ({t.attempts} attempt{t.attempts === 1 ? '' : 's'}) — {t.lastError}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', `All (${sources.length})`],
                      ['live', `Live (${liveCount})`],
                      ['cached', 'Standby / Cached'],
                      ['reference', `Reference (${refCount})`],
                      ['issues', `Issues / Notes (${issueCount})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTelemetryFilter(key)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors ${
                        telemetryFilter === key
                          ? 'bg-[#0052FF] border-[#0052FF] text-white'
                          : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-[#0052FF]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={sourceQuery}
                    onChange={(e) => setSourceQuery(e.target.value)}
                    placeholder="Filter sources..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3">Source &amp; Category</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Quality</th>
                      <th className="py-2.5 px-3 text-right">Confidence</th>
                      <th className="py-2.5 px-3 text-right">Records</th>
                      <th className="py-2.5 px-3">Audit Notes / Diagnostics</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B]">
                    {visibleRows.map(({ src, log, meta, isRef, status, confidence, quality }) => (
                      <tr key={src.id} className="hover:bg-slate-50/70 dark:hover:bg-[#131C2B]/40">
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-900 dark:text-white">{src.name}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {src.category} · {src.domain}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-xs font-semibold capitalize ${
                              isRef
                                ? 'bg-slate-100 text-slate-700 dark:bg-slate-700/40 dark:text-slate-300'
                                : status === 'live'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : status === 'cached'
                                ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                            }`}
                          >
                            {isRef ? 'reference' : log ? log.status : 'standby'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-xs capitalize font-medium text-slate-700 dark:text-slate-300">
                          {quality}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-800 dark:text-slate-200">
                          {confidence}/100
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                          {log?.recordCount ?? '—'}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-500 dark:text-slate-400 max-w-[290px]">
                          {log?.errorDetail || meta?.overlapNote || 'Nominal keyless integration'}
                        </td>
                      </tr>
                    ))}
                    {visibleRows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-xs text-slate-500">
                          No sources match your current filter criteria.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          );
        })()}
      </section>

      <section id="sources-section" className="space-y-4 scroll-mt-24">
        {(() => {
          void registryVersion;
          const summary = getProviderRegistrySummary(sources);
          const policies = listRegisteredProviders(sources);
          const tierLabels: Record<ProviderAccessTier, string> = {
            live_api: 'Keyless Live API',
            rss_proxy: 'RSS via /api/rss',
            reference_only: 'Reference Link Only',
            requires_key_omitted: 'Requires Key (Omitted)',
            static_curated: 'Curated / Static',
          };
          const tierClasses: Record<ProviderAccessTier, string> = {
            live_api: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30',
            rss_proxy: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:border-sky-500/30',
            reference_only: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-700/30 dark:text-slate-300 dark:border-slate-600/40',
            requires_key_omitted: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30',
            static_curated: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-300 dark:border-indigo-500/30',
          };
          const handleToggleProvider = (id: string, next: boolean) => {
            setProviderEnabled(id, next);
            setRegistryVersion((v) => v + 1);
          };
          const handleResetProviders = () => {
            resetProviderOverrides();
            setRegistryVersion((v) => v + 1);
          };

          return (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-[#0052FF]" />
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white tracking-tight">
                      Central Provider Registry &amp; Attribution
                    </h3>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-1">
                    {summary.canonicalSources} canonical sources + {summary.protocolAdapters} direct DeFi protocol adapters ({summary.totalRegistered} total registered). Access tiers distinguish live keyless APIs from RSS feeds, reference-only links, and key-gated providers omitted under the $0 policy.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {summary.enabledCount}/{summary.totalRegistered} Enabled
                  </span>
                  <button
                    type="button"
                    onClick={handleResetProviders}
                    className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Reset Overrides
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {(Object.keys(tierLabels) as ProviderAccessTier[]).map((tier) => (
                  <div
                    key={tier}
                    className="p-3 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]"
                  >
                    <div className="text-xs text-slate-500 dark:text-slate-400">{tierLabels[tier]}</div>
                    <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {summary.byTier[tier]}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {sources.map((src, idx) => {
                  const safeUrl = sanitizeExternalUrl(src.url);
                  const policy = policies.find((p) => p.id === src.id);
                  const tier = policy?.accessTier || 'static_curated';
                  const isEnabled = policy ? policy.enabled : true;

                  return (
                    <article
                      key={`${src.id}-${idx}`}
                      className={`p-4 rounded-xl bg-white dark:bg-[#0F1623] border flex flex-col justify-between gap-3 shadow-sm dark:shadow-none ${
                        isEnabled
                          ? 'border-slate-200 dark:border-[#1E293B]'
                          : 'border-amber-200/70 dark:border-amber-500/30 opacity-75'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                            {src.category}
                          </span>
                          <span className={`px-2 py-0.5 rounded border text-[11px] font-medium ${tierClasses[tier]}`}>
                            {tierLabels[tier]}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                            {src.name}
                          </h4>
                          <button
                            type="button"
                            onClick={() => handleToggleProvider(src.id, !isEnabled)}
                            className={`px-2 py-0.5 rounded border text-[11px] font-semibold transition-colors shrink-0 ${
                              isEnabled
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-300'
                                : 'bg-slate-100 border-slate-300 text-slate-600 dark:bg-slate-800 dark:border-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {isEnabled ? 'Enabled' : 'Paused'}
                          </button>
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {src.description}
                        </p>
                      </div>
                      <div className="pt-2.5 border-t border-slate-200 dark:border-[#1E293B] flex items-center justify-between text-xs gap-2">
                        <span className="font-mono text-xs text-slate-500 truncate max-w-[190px]">
                          {policy ? `${Math.round(policy.timeoutMs / 1000)}s timeout · ${Math.round(policy.cacheTtlMs / 60000)}m cache` : src.domain}
                        </span>
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, safeUrl)}
                          className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium shrink-0"
                        >
                          <span>Visit</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* 9 Direct DeFi Protocol Adapters */}
              {(() => {
                const adapters = policies.filter((p) => p.isDirectProtocolAdapter);
                if (adapters.length === 0) return null;
                return (
                  <div className="pt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                          Direct DeFi Protocol Adapters ({adapters.length})
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Dedicated keyless GraphQL and REST protocol feeds powering live yields, lending pools, and perps telemetry.
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                      {adapters.map((ad) => {
                        const pr = probeMap[ad.id];
                        const statusColor =
                          pr?.status === 'live'
                            ? 'text-emerald-600 dark:text-[#10B981]'
                            : pr?.status === 'cached'
                            ? 'text-[#0052FF] dark:text-[#38BDF8]'
                            : pr?.status === 'unavailable'
                            ? 'text-rose-600 dark:text-[#EF4444]'
                            : 'text-slate-500 dark:text-slate-400';
                        return (
                          <article
                            key={ad.id}
                            className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                                Direct Protocol Adapter
                              </span>
                              <span className={`font-mono font-semibold tabular-nums ${statusColor}`}>
                                {pr
                                  ? `${pr.status === 'live' ? `HTTP ${pr.httpStatus}` : pr.status} · ${pr.latencyMs}ms`
                                  : ad.lastSessionStatus}
                              </span>
                            </div>
                            <h5 className="text-sm font-semibold text-slate-900 dark:text-white">
                              {ad.name}
                            </h5>
                            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                              {ad.domain} · {Math.round(ad.timeoutMs / 1000)}s timeout
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </>
          );
        })()}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Users className="w-4 h-4 text-[#0052FF]" />
            <span>Core Team &amp; Contributors</span>
          </div>
          <div className="space-y-3">
            {companyProfile.team.map((member, idx) => (
              <div
                key={`${member.name}-${idx}`}
                className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {member.name}
                  </span>
                  <span className="text-xs text-[#0052FF] dark:text-[#38BDF8]">{member.role}</span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-1 leading-relaxed">
                  {member.bio}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Map className="w-4 h-4 text-[#10B981]" />
            <span>Ecosystem Roadmap</span>
          </div>
          <div className="space-y-3">
            {companyProfile.roadmap.map((item, idx) => {
              const statusColor =
                item.status === 'Completed'
                  ? 'text-emerald-600 dark:text-[#10B981]'
                  : item.status === 'In Progress'
                  ? 'text-[#0052FF] dark:text-[#38BDF8]'
                  : 'text-slate-500 dark:text-slate-400';
              return (
                <div
                  key={`${item.quarter}-${idx}`}
                  className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {item.quarter} · {item.title}
                    </span>
                    <span className={`font-semibold ${statusColor}`}>{item.status}</span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-1 leading-relaxed">
                    {item.summary}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Palette className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
            <span>Brand Assets &amp; Official Hex Palette</span>
          </div>
          <button
            type="button"
            onClick={handleCopySvg}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-white"
          >
            {svgCopied ? (
              <Check className="w-3.5 h-3.5 text-[#10B981]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{svgCopied ? 'Copied Qryntex SVG' : 'Copy Qryntex SVG Mark'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {BRAND_COLORS.map((swatch) => (
            <button
              key={swatch.hex}
              type="button"
              onClick={() => handleCopyHex(swatch.hex)}
              className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-left transition-colors"
            >
              <div
                className="w-full h-8 rounded border border-slate-200 dark:border-white/10 mb-2"
                style={{ backgroundColor: swatch.hex }}
              />
              <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                {swatch.name}
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                {copiedHex === swatch.hex ? 'Copied!' : swatch.hex}
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
