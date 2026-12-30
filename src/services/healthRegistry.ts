import type {
  AnomalyEvent,
  DataHealthLog,
  DataProvenance,
  DataProvenanceState,
  DataQualityStatus,
  FailedIngestionTask,
  StablecoinAsset,
  StandardizedIntelRecord,
  VerificationStatus,
} from '../types';

const HEALTH_STORAGE_KEY = 'qryntex:health-registry-v2';
const ANOMALY_STORAGE_KEY = 'qryntex:anomaly-events-v1';
const FAILURE_QUEUE_KEY = 'qryntex:failure-queue-v1';
const MAX_STORED_ANOMALIES = 40;
const STALE_THRESHOLD_MS = 20 * 60 * 1000;

/**
 * Maps sub-endpoint / legacy health log IDs cleanly to the 67 canonical DEFAULT_SOURCES entries
 * (+ 9 direct protocol adapters = 76 total registered APIs) so telemetry reconciliation stays accurate.
 */
export const CANONICAL_SOURCE_ALIAS: Record<string, string> = {
  'src-coingecko-global': 'src-coingecko',
  'src-coingecko-prices': 'src-coingecko',
  'src-coingecko-exchanges': 'src-coingecko',
  'src-coinpaprika-global': 'src-coinpaprika',
  'src-defillama-stables': 'src-defillama',
  'src-defillama-protocols': 'src-defillama',
  'src-defillama-dex': 'src-defillama-dexs',
  'src-solana-publicnode': 'src-solana-rpc',
  'src-research-rss': 'src-cryptocompare',
  'src-coinmarketcap-articles': 'src-coingecko',
  'src-cryptorank-articles': 'src-cryptorank',
};

/**
 * Sources intentionally flagged as reference-only (require paid/personal API key)
 * or known upstream redirects/overlaps verified during live audit.
 */
export const SOURCE_AUDIT_METADATA: Record<
  string,
  { isReferenceOnly?: boolean; overlapNote?: string; accessTier: 'keyless' | 'proxy_rss' | 'reference_only' }
> = {
  'src-rootdata': {
    isReferenceOnly: true,
    overlapNote: 'Public API requires paid key; UI links out to official RootData pages.',
    accessTier: 'reference_only',
  },
  'src-freecryptoapi': {
    isReferenceOnly: true,
    overlapNote: 'Requires personal API key; omitted from browser calls under strict $0 policy.',
    accessTier: 'reference_only',
  },
  'src-messari': {
    overlapNote: 'Direct RSS returns HTTP 403 (Cloudflare); auto-routes via Google News site-scoped RSS.',
    accessTier: 'proxy_rss',
  },
  'src-coingecko-learn': {
    overlapNote: 'Direct RSS returns HTTP 403 (Cloudflare); auto-routes via Google News site-scoped RSS.',
    accessTier: 'proxy_rss',
  },
  'src-cryptocompare': {
    overlapNote: 'Legacy alias consolidating first-party /api/rss multi-publisher news wire.',
    accessTier: 'proxy_rss',
  },
  'src-coinmarketcal': {
    overlapNote: 'Direct RSS returns HTTP 403 (Cloudflare); auto-routes via Google News site-scoped RSS.',
    accessTier: 'proxy_rss',
  },
  'src-cryptorank': {
    overlapNote: 'Direct RSS returns HTTP 403 (Cloudflare); auto-routes via Google News site-scoped RSS.',
    accessTier: 'proxy_rss',
  },
};

const healthLogsMap = new Map<string, DataHealthLog>();
let anomalyList: AnomalyEvent[] = [];
const failureQueueMap = new Map<string, FailedIngestionTask>();
let hydratedFromStorage = false;

function hydrateRegistryOnce(): void {
  if (hydratedFromStorage || typeof window === 'undefined' || !window.localStorage) return;
  hydratedFromStorage = true;
  try {
    const rawLogs = window.localStorage.getItem(HEALTH_STORAGE_KEY);
    if (rawLogs) {
      const parsed = JSON.parse(rawLogs) as DataHealthLog[];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.sourceId) healthLogsMap.set(item.sourceId, item);
        }
      }
    }
    const rawAnom = window.localStorage.getItem(ANOMALY_STORAGE_KEY);
    if (rawAnom) {
      const parsed = JSON.parse(rawAnom) as AnomalyEvent[];
      if (Array.isArray(parsed)) anomalyList = parsed.slice(0, MAX_STORED_ANOMALIES);
    }
    const rawFail = window.localStorage.getItem(FAILURE_QUEUE_KEY);
    if (rawFail) {
      const parsed = JSON.parse(rawFail) as FailedIngestionTask[];
      if (Array.isArray(parsed)) {
        for (const task of parsed) {
          if (task?.sourceId) failureQueueMap.set(task.sourceId, task);
        }
      }
    }
  } catch {
    // ignore storage parse failures
  }
}

function persistRegistrySafely(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      HEALTH_STORAGE_KEY,
      JSON.stringify(Array.from(healthLogsMap.values()).slice(0, 120))
    );
    window.localStorage.setItem(
      ANOMALY_STORAGE_KEY,
      JSON.stringify(anomalyList.slice(0, MAX_STORED_ANOMALIES))
    );
    window.localStorage.setItem(
      FAILURE_QUEUE_KEY,
      JSON.stringify(Array.from(failureQueueMap.values()).slice(0, 40))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function resolveCanonicalSourceId(sourceId: string): string {
  return CANONICAL_SOURCE_ALIAS[sourceId] || sourceId;
}

export function resolveCanonicalEntityKey(
  kind: 'token' | 'chain' | 'protocol' | 'project' | 'org',
  raw: string,
  identity?: { chain?: string; contractAddress?: string }
): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\-_]/g, '');
  // Only map true ticker rebrands/symbol conventions — never merge wrapped or staked derivatives (wbtc, cbbtc, weth, steth, wbnb, wsol) with native tokens.
  const tokenAliases: Record<string, string> = {
    xbt: 'btc',
    matic: 'pol',
  };
  const resolved = kind === 'token' ? tokenAliases[cleaned] || cleaned : cleaned;
  if (kind === 'token' && identity?.chain && identity?.contractAddress) {
    const chainNorm = identity.chain.trim().toLowerCase().replace(/[^a-z0-9\-_]/g, '');
    const addrNorm = identity.contractAddress.trim().toLowerCase();
    return `${kind}:${chainNorm}:${addrNorm}`;
  }
  return `${kind}:${resolved}`;
}

export function computeConfidenceScore(params: {
  status: DataProvenanceState;
  lastFetchedIso?: string;
  recordCount?: number;
  hasOverlap?: boolean;
  isReferenceOnly?: boolean;
}): number {
  if (params.isReferenceOnly) return 50;
  let score =
    params.status === 'live'
      ? 92
      : params.status === 'cached'
      ? 76
      : params.status === 'fallback'
      ? 42
      : 10;

  if (params.lastFetchedIso) {
    const ageMs = Date.now() - Date.parse(params.lastFetchedIso);
    if (Number.isFinite(ageMs)) {
      if (ageMs > 60 * 60 * 1000) score -= 22;
      else if (ageMs > STALE_THRESHOLD_MS) score -= 12;
    }
  }
  if ((params.recordCount ?? 0) > 0 && params.status === 'live') {
    score += 6;
  }
  if (params.hasOverlap) score -= 8;
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function classifyDataQualityStatus(
  status: DataProvenanceState,
  lastFetchedIso?: string,
  confidenceScore?: number
): DataQualityStatus {
  if (status === 'unavailable') return 'unavailable';
  if (status === 'fallback') return 'degraded';
  if (lastFetchedIso) {
    const ageMs = Date.now() - Date.parse(lastFetchedIso);
    if (Number.isFinite(ageMs) && ageMs > STALE_THRESHOLD_MS) return 'stale';
  }
  if ((confidenceScore ?? 0) >= 88 && status === 'live') return 'optimal';
  if (status === 'live' || status === 'cached') return 'good';
  return 'degraded';
}

export function standardizeIntelRecord<T>(params: {
  kind: 'token' | 'chain' | 'protocol' | 'project' | 'org';
  entityName: string;
  sourceName: string;
  sourceUrl: string;
  collectedAt?: string;
  updatedAt?: string;
  status: DataProvenanceState;
  verificationStatus?: VerificationStatus;
  recordCount?: number;
  payload: T;
}): StandardizedIntelRecord<T> {
  const nowIso = new Date().toISOString();
  const collected = params.collectedAt || nowIso;
  const updated = params.updatedAt || collected;
  const confidence = computeConfidenceScore({
    status: params.status,
    lastFetchedIso: updated,
    recordCount: params.recordCount ?? 1,
  });
  const quality = classifyDataQualityStatus(params.status, updated, confidence);
  const verification: VerificationStatus =
    params.verificationStatus ||
    (params.status === 'live'
      ? 'source_reported'
      : params.status === 'cached'
      ? 'source_reported'
      : params.status === 'fallback'
      ? 'estimated'
      : 'unverified');

  return {
    entity_key: resolveCanonicalEntityKey(params.kind, params.entityName),
    source_name: params.sourceName,
    source_url: params.sourceUrl,
    collected_at: collected,
    updated_at: updated,
    verification_status: verification,
    confidence_score: confidence,
    data_quality_status: quality,
    payload: params.payload,
  };
}

export function recordAnomaly(event: Omit<AnomalyEvent, 'detectedAt'> & { detectedAt?: string }): void {
  hydrateRegistryOnce();
  const stamped: AnomalyEvent = {
    ...event,
    detectedAt: event.detectedAt || new Date().toISOString(),
  };
  const existingIdx = anomalyList.findIndex((a) => a.id === stamped.id);
  if (existingIdx >= 0) {
    anomalyList[existingIdx] = stamped;
  } else {
    anomalyList.unshift(stamped);
    if (anomalyList.length > MAX_STORED_ANOMALIES) {
      anomalyList = anomalyList.slice(0, MAX_STORED_ANOMALIES);
    }
  }
  persistRegistrySafely();
}

export function getAnomalyEvents(): AnomalyEvent[] {
  hydrateRegistryOnce();
  return [...anomalyList].sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
}

export function detectStablecoinDepegAnomalies(stablecoins: StablecoinAsset[]): AnomalyEvent[] {
  const detected: AnomalyEvent[] = [];
  for (const s of stablecoins) {
    if (!Number.isFinite(s.price) || s.circulatingUsd < 50_000_000) continue;
    const driftPct = Math.abs(s.price - 1) * 100;
    if (driftPct >= 0.75) {
      const severity = driftPct >= 2.0 ? 'critical' : 'warning';
      const ev: AnomalyEvent = {
        id: `depeg:${s.symbol.toLowerCase()}`,
        kind: 'stablecoin_depeg',
        severity,
        entity: s.symbol,
        summary: `${s.name} (${s.symbol}) trading at $${s.price.toFixed(4)} (${driftPct.toFixed(2)}% deviation from $1.00 peg).`,
        sourceName: 'DefiLlama Stablecoins',
        sourceUrl: 'https://defillama.com/stablecoins',
        detectedAt: new Date().toISOString(),
        metricValue: `${driftPct.toFixed(2)}% drift`,
      };
      recordAnomaly(ev);
      detected.push(ev);
    }
  }
  return detected;
}

export function detectPriceDispersionAnomaly(params: {
  asset: string;
  minVenue: string;
  maxVenue: string;
  dispersionBps: number;
  sourceUrl?: string;
}): void {
  if (!Number.isFinite(params.dispersionBps) || params.dispersionBps < 35) return;
  recordAnomaly({
    id: `disp:${params.asset.toLowerCase()}`,
    kind: 'price_dispersion',
    severity: params.dispersionBps >= 80 ? 'warning' : 'info',
    entity: params.asset.toUpperCase(),
    summary: `Informational cross-venue price difference of ${params.dispersionBps.toFixed(1)} bps between ${params.minVenue} (low) and ${params.maxVenue} (high), before fees and USD/USDT quote basis.`,
    sourceName: 'Multi-Exchange Spot Matrix',
    sourceUrl: params.sourceUrl,
    metricValue: `${params.dispersionBps.toFixed(1)} bps`,
  });
}

export function recordHealthLog(entry: Omit<DataHealthLog, 'lastFetched'>): void {
  hydrateRegistryOnce();
  const nowIso = new Date().toISOString();
  const canonicalId = resolveCanonicalSourceId(entry.sourceId);
  const meta = SOURCE_AUDIT_METADATA[canonicalId] || SOURCE_AUDIT_METADATA[entry.sourceId];
  const confidenceScore =
    entry.confidenceScore ??
    computeConfidenceScore({
      status: entry.status,
      lastFetchedIso: nowIso,
      recordCount: entry.recordCount,
      hasOverlap: Boolean(meta?.overlapNote),
      isReferenceOnly: meta?.isReferenceOnly,
    });
  const dataQualityStatus =
    entry.dataQualityStatus ??
    classifyDataQualityStatus(entry.status, nowIso, confidenceScore);

  const enriched: DataHealthLog = {
    ...entry,
    canonicalSourceId: canonicalId,
    lastFetched: nowIso,
    confidenceScore,
    dataQualityStatus,
    isReferenceOnly: meta?.isReferenceOnly,
    overlapNote: entry.overlapNote || meta?.overlapNote,
  };

  healthLogsMap.set(entry.sourceId, enriched);

  // Track retry/failure queue for degraded or unavailable sources
  if (entry.status === 'unavailable' || entry.status === 'fallback') {
    const prev = failureQueueMap.get(canonicalId);
    const attempts = (prev?.attempts || 0) + 1;
    const backoffMs = Math.min(30 * 60 * 1000, 60_000 * Math.pow(2, Math.min(attempts, 5)));
    failureQueueMap.set(canonicalId, {
      sourceId: canonicalId,
      sourceName: entry.sourceName,
      endpointUrl: entry.endpointUrl,
      attempts,
      lastError: entry.errorDetail || `Status degraded to ${entry.status}`,
      lastFailedAt: nowIso,
      nextRetryAt: new Date(Date.now() + backoffMs).toISOString(),
    });
    if (/429/.test(entry.errorDetail || '')) {
      recordAnomaly({
        id: `ratelimit:${canonicalId}`,
        kind: 'rate_limit',
        severity: 'warning',
        entity: entry.sourceName,
        summary: `Upstream rate limit (HTTP 429) detected; client pacing queue engaged with exponential backoff.`,
        sourceName: entry.sourceName,
        sourceUrl: entry.endpointUrl,
        metricValue: 'HTTP 429',
      });
    }
  } else if (entry.status === 'live') {
    failureQueueMap.delete(canonicalId);
  }

  persistRegistrySafely();
}

export function getHealthLogs(): DataHealthLog[] {
  hydrateRegistryOnce();
  return Array.from(healthLogsMap.values()).sort((a, b) =>
    b.lastFetched.localeCompare(a.lastFetched)
  );
}

export function getCanonicalHealthMap(): Map<string, DataHealthLog> {
  hydrateRegistryOnce();
  const priority: Record<DataProvenanceState, number> = {
    live: 4,
    cached: 3,
    fallback: 2,
    unavailable: 1,
  };
  const out = new Map<string, DataHealthLog>();
  for (const log of healthLogsMap.values()) {
    const cid = log.canonicalSourceId || resolveCanonicalSourceId(log.sourceId);
    const prev = out.get(cid);
    if (!prev || priority[log.status] > priority[prev.status] || (priority[log.status] === priority[prev.status] && log.lastFetched > prev.lastFetched)) {
      out.set(cid, log);
    }
  }
  return out;
}

export function getFailureQueue(): FailedIngestionTask[] {
  hydrateRegistryOnce();
  return Array.from(failureQueueMap.values()).sort((a, b) =>
    b.lastFailedAt.localeCompare(a.lastFailedAt)
  );
}

export function clearHealthTelemetry(): void {
  healthLogsMap.clear();
  anomalyList = [];
  failureQueueMap.clear();
  persistRegistrySafely();
}

export function getModuleProvenance(
  sourceIds: string[],
  fallbackSourceName = 'Public Telemetry'
): DataProvenance {
  hydrateRegistryOnce();
  const logs = sourceIds
    .flatMap((id) => [healthLogsMap.get(id), healthLogsMap.get(resolveCanonicalSourceId(id))])
    .filter((entry): entry is DataHealthLog => Boolean(entry));

  if (logs.length === 0) {
    return {
      state: 'unavailable',
      sourceName: fallbackSourceName,
      lastObserved: 'Not yet checked',
      lastFetched: '',
    };
  }

  const priority: Record<DataProvenanceState, number> = {
    live: 4,
    cached: 3,
    fallback: 2,
    unavailable: 1,
  };
  const primary = [...logs].sort((a, b) => priority[b.status] - priority[a.status])[0];
  return {
    state: primary.status,
    sourceName: primary.sourceName,
    lastObserved: primary.lastObserved,
    lastFetched: primary.lastFetched,
    note: primary.errorDetail,
  };
}
