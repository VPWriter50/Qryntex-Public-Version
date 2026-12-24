import type { IntelligenceGraphSnapshot } from './intelligenceGraph';
import type { SignalEngineSnapshot } from './signalEngine';

export const INTEL_MEMORY_KEY = 'qryntex:intel-memory-v1';

export interface EntitySnapshotRecord {
  entityId: string;
  canonicalKey: string;
  name: string;
  type: string;
  confidenceScore: number;
  evidenceStatus: string;
  metrics: Record<string, string>;
  observedAt: string;
}

export interface EntityRevision {
  id: string;
  entityId: string;
  entityName: string;
  field: string;
  previousValue: string;
  newValue: string;
  observedAt: string;
  sourceUrl?: string;
}

export interface DiscoveryItem {
  id: string;
  fingerprint: string;
  entityId?: string;
  title: string;
  kind:
    | 'new_project'
    | 'tvl_shift'
    | 'funding_round'
    | 'peg_anomaly'
    | 'market_move'
    | 'campaign_or_unlock'
    | 'narrative_event';
  summary: string;
  stage: 'Early Observation' | 'Confirmed Trend';
  relevance: number;
  credibility: number;
  significance: number;
  urgency: number;
  compositeScore: number;
  sources: Array<{ label: string; url: string }>;
  detectedAt: string;
  status: 'new' | 'investigated' | 'dismissed' | 'false_positive';
}

export interface InvestigationStep {
  stepNumber: number;
  name: string;
  status: 'completed' | 'warning' | 'gap';
  finding: string;
}

export interface InvestigationRecord {
  id: string;
  discoveryId: string;
  title: string;
  entityIds: string[];
  steps: InvestigationStep[];
  corroborationCount: number;
  conflicts: string[];
  unresolvedClaims: string[];
  historicalDeltaSummary: string;
  conclusion: string;
  confidenceScore: number;
  significanceScore: number;
  evidenceTrail: Array<{ label: string; url: string; status: string }>;
  status: 'candidate_review' | 'approved' | 'false_positive';
  createdAt: string;
}

export interface SignalHistoryEntry {
  capturedAt: string;
  regime: string;
  regimeScore: number;
  topNarrativeId: string;
  topNarrativeScore: number;
  narratives: Array<{ id: string; score: number; sources: number }>;
  ecosystems: Array<{ chain: string; score: number; tvlUsd: number }>;
}

export interface ScenarioForecast {
  id: string;
  targetName: string;
  targetType: 'market_regime' | 'ecosystem_tvl' | 'protocol_tvl';
  metricLabel: string;
  baselineValue: number;
  horizonDays: number;
  downsideValue: number;
  baseValue: number;
  upsideValue: number;
  methodology: string;
  limitations: string;
  createdAt: string;
  targetDate: string;
  status: 'open' | 'evaluated';
  outcomeValue?: number;
  errorPct?: number;
}

export interface QualityCorrection {
  id: string;
  targetType: 'discovery' | 'investigation' | 'entity' | 'source';
  targetId: string;
  action: 'approve' | 'false_positive' | 'flag_disputed' | 'source_trust_note';
  note: string;
  createdAt: string;
  actor: string;
}

export interface AgentRunHistoryEntry {
  runId: string;
  mission: string;
  completedAt: string;
  consensusScore: number;
  discoveriesScanned: number;
  discoveriesAdded: number;
  conflictsCount: number;
  investigationsCount: number;
  optimizedBasket: string[];
  outlierSymbol: string | null;
  resilienceAvgScore: number;
  critiqueCount: number;
}

export interface IntelligenceMemoryStore {
  version: 1;
  updatedAt: string;
  entitySnapshots: Record<string, EntitySnapshotRecord>;
  revisions: EntityRevision[];
  discoveries: DiscoveryItem[];
  investigations: InvestigationRecord[];
  signalHistory: SignalHistoryEntry[];
  forecasts: ScenarioForecast[];
  corrections: QualityCorrection[];
  agentRunHistory: AgentRunHistoryEntry[];
}

function emptyMemory(): IntelligenceMemoryStore {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    entitySnapshots: {},
    revisions: [],
    discoveries: [],
    investigations: [],
    signalHistory: [],
    forecasts: [],
    corrections: [],
    agentRunHistory: [],
  };
}

let cachedMemory: IntelligenceMemoryStore | null = null;

export function loadIntelligenceMemory(): IntelligenceMemoryStore {
  if (cachedMemory) return cachedMemory;
  if (typeof window === 'undefined' || !window.localStorage) {
    cachedMemory = emptyMemory();
    return cachedMemory;
  }
  try {
    const raw = window.localStorage.getItem(INTEL_MEMORY_KEY);
    if (!raw) {
      cachedMemory = emptyMemory();
      return cachedMemory;
    }
    const parsed = JSON.parse(raw) as Partial<IntelligenceMemoryStore>;
    cachedMemory = {
      version: 1,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      entitySnapshots: parsed.entitySnapshots || {},
      revisions: Array.isArray(parsed.revisions) ? parsed.revisions.slice(0, 200) : [],
      discoveries: Array.isArray(parsed.discoveries) ? parsed.discoveries.slice(0, 120) : [],
      investigations: Array.isArray(parsed.investigations) ? parsed.investigations.slice(0, 60) : [],
      signalHistory: Array.isArray(parsed.signalHistory) ? parsed.signalHistory.slice(0, 60) : [],
      forecasts: Array.isArray(parsed.forecasts) ? parsed.forecasts.slice(0, 40) : [],
      corrections: Array.isArray(parsed.corrections) ? parsed.corrections.slice(0, 120) : [],
      agentRunHistory: Array.isArray(parsed.agentRunHistory) ? parsed.agentRunHistory.slice(0, 15) : [],
    };
    return cachedMemory;
  } catch {
    cachedMemory = emptyMemory();
    return cachedMemory;
  }
}

export function persistIntelligenceMemory(next: IntelligenceMemoryStore): void {
  const capped: IntelligenceMemoryStore = {
    ...next,
    updatedAt: new Date().toISOString(),
    revisions: next.revisions.slice(0, 200),
    discoveries: next.discoveries.slice(0, 120),
    investigations: next.investigations.slice(0, 60),
    signalHistory: next.signalHistory.slice(0, 60),
    forecasts: next.forecasts.slice(0, 40),
    corrections: next.corrections.slice(0, 120),
    agentRunHistory: (next.agentRunHistory || []).slice(0, 15),
  };
  cachedMemory = capped;
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(INTEL_MEMORY_KEY, JSON.stringify(capped));
  } catch {
    // Trim aggressively on storage quota limit
    try {
      const trimmed: IntelligenceMemoryStore = {
        ...capped,
        revisions: capped.revisions.slice(0, 80),
        discoveries: capped.discoveries.slice(0, 60),
        investigations: capped.investigations.slice(0, 30),
        signalHistory: capped.signalHistory.slice(0, 30),
      };
      cachedMemory = trimmed;
      window.localStorage.setItem(INTEL_MEMORY_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore if storage completely blocked
    }
  }
}

const TRACKED_DIFF_KEYS = new Set([
  'Price',
  'TVL',
  'Market Cap',
  'Status',
  'Funding',
  'Peg Drift',
  '24h Δ',
  '7d Δ',
]);

export function recordGraphSnapshotToMemory(
  graph: IntelligenceGraphSnapshot,
  signals: SignalEngineSnapshot
): { revisionsAdded: number; snapshotSaved: boolean } {
  const mem = loadIntelligenceMemory();
  const nowIso = new Date().toISOString();
  const nextSnapshots = { ...mem.entitySnapshots };
  const newRevisions: EntityRevision[] = [];

  for (const node of graph.nodes) {
    if (node.type === 'news') continue;
    const prev = nextSnapshots[node.id];
    const stringMetrics: Record<string, string> = {};
    for (const [k, v] of Object.entries(node.metrics)) {
      if (TRACKED_DIFF_KEYS.has(k)) stringMetrics[k] = String(v);
    }

    if (prev) {
      for (const [k, val] of Object.entries(stringMetrics)) {
        if (prev.metrics[k] !== undefined && prev.metrics[k] !== val) {
          newRevisions.push({
            id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            entityId: node.id,
            entityName: node.name,
            field: k,
            previousValue: prev.metrics[k],
            newValue: val,
            observedAt: nowIso,
            sourceUrl: node.primaryUrl || node.evidenceRefs[0]?.url,
          });
        }
      }
      if (prev.evidenceStatus !== node.evidenceStatus) {
        newRevisions.push({
          id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          entityId: node.id,
          entityName: node.name,
          field: 'Evidence Status',
          previousValue: prev.evidenceStatus,
          newValue: node.evidenceStatus,
          observedAt: nowIso,
          sourceUrl: node.primaryUrl,
        });
      }
    }

    nextSnapshots[node.id] = {
      entityId: node.id,
      canonicalKey: node.canonicalKey,
      name: node.name,
      type: node.type,
      confidenceScore: node.confidenceScore,
      evidenceStatus: node.evidenceStatus,
      metrics: stringMetrics,
      observedAt: nowIso,
    };
  }

  // Throttle signal history snapshots to at most once every 30 minutes
  const lastSig = mem.signalHistory[0];
  const canAppendSignal =
    !lastSig || Date.now() - Date.parse(lastSig.capturedAt) >= 30 * 60 * 1000;

  const nextSignalHistory = canAppendSignal
    ? [
        {
          capturedAt: nowIso,
          regime: signals.marketRegime.regime,
          regimeScore: signals.marketRegime.compositeScore,
          topNarrativeId: signals.narratives[0]?.id || '',
          topNarrativeScore: signals.narratives[0]?.score || 0,
          narratives: signals.narratives.slice(0, 8).map((n) => ({
            id: n.id,
            score: n.score,
            sources: n.independentSourceCount,
          })),
          ecosystems: signals.ecosystemMomentum.slice(0, 8).map((e) => ({
            chain: e.chain,
            score: e.score,
            tvlUsd: e.tvlUsd,
          })),
        },
        ...mem.signalHistory,
      ]
    : mem.signalHistory;

  if (newRevisions.length > 0 || canAppendSignal || Object.keys(mem.entitySnapshots).length === 0) {
    persistIntelligenceMemory({
      ...mem,
      entitySnapshots: nextSnapshots,
      revisions: [...newRevisions, ...mem.revisions],
      signalHistory: nextSignalHistory,
    });
  }

  return { revisionsAdded: newRevisions.length, snapshotSaved: canAppendSignal };
}

export function getEntityRevisions(entityId: string, limit = 15): EntityRevision[] {
  return loadIntelligenceMemory()
    .revisions.filter((r) => r.entityId === entityId)
    .slice(0, limit);
}

export function upsertDiscoveries(items: DiscoveryItem[]): DiscoveryItem[] {
  const mem = loadIntelligenceMemory();
  const seen = new Set(mem.discoveries.map((d) => d.fingerprint));
  const added: DiscoveryItem[] = [];
  for (const item of items) {
    if (!seen.has(item.fingerprint)) {
      seen.add(item.fingerprint);
      added.push(item);
    }
  }
  if (added.length > 0) {
    persistIntelligenceMemory({
      ...mem,
      discoveries: [...added, ...mem.discoveries],
    });
  }
  return added;
}

export function updateDiscoveryStatus(
  id: string,
  status: DiscoveryItem['status']
): void {
  const mem = loadIntelligenceMemory();
  const discoveries = mem.discoveries.map((d) => (d.id === id ? { ...d, status } : d));
  persistIntelligenceMemory({ ...mem, discoveries });
}

export function upsertInvestigation(record: InvestigationRecord): void {
  const mem = loadIntelligenceMemory();
  const existingIdx = mem.investigations.findIndex((x) => x.id === record.id);
  const investigations =
    existingIdx >= 0
      ? mem.investigations.map((x, i) => (i === existingIdx ? record : x))
      : [record, ...mem.investigations];
  persistIntelligenceMemory({ ...mem, investigations });
}

export function updateInvestigationStatus(
  id: string,
  status: InvestigationRecord['status']
): void {
  const mem = loadIntelligenceMemory();
  const investigations = mem.investigations.map((x) =>
    x.id === id ? { ...x, status } : x
  );
  persistIntelligenceMemory({ ...mem, investigations });
}

export function saveForecast(forecast: ScenarioForecast): void {
  const mem = loadIntelligenceMemory();
  persistIntelligenceMemory({
    ...mem,
    forecasts: [forecast, ...mem.forecasts],
  });
}

export function resolveForecastOutcome(id: string, actualValue: number): void {
  const mem = loadIntelligenceMemory();
  const forecasts = mem.forecasts.map((f) => {
    if (f.id !== id) return f;
    const denom = Math.max(1e-9, Math.abs(f.baseValue));
    const errorPct = ((actualValue - f.baseValue) / denom) * 100;
    return {
      ...f,
      status: 'evaluated' as const,
      outcomeValue: actualValue,
      errorPct: Math.round(errorPct * 100) / 100,
    };
  });
  persistIntelligenceMemory({ ...mem, forecasts });
}

export function recordQualityCorrection(
  entry: Omit<QualityCorrection, 'id' | 'createdAt'>
): QualityCorrection {
  const mem = loadIntelligenceMemory();
  const item: QualityCorrection = {
    ...entry,
    id: `corr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  persistIntelligenceMemory({
    ...mem,
    corrections: [item, ...mem.corrections],
  });
  return item;
}

export function recordAgentRunHistory(entry: AgentRunHistoryEntry): void {
  const mem = loadIntelligenceMemory();
  persistIntelligenceMemory({
    ...mem,
    agentRunHistory: [entry, ...(mem.agentRunHistory || []).filter((r) => r.runId !== entry.runId)].slice(0, 15),
  });
}

export function getAgentRunHistory(limit = 10): AgentRunHistoryEntry[] {
  return (loadIntelligenceMemory().agentRunHistory || []).slice(0, limit);
}

export function getMemoryStats() {
  const mem = loadIntelligenceMemory();
  return {
    trackedEntities: Object.keys(mem.entitySnapshots).length,
    revisionsCount: mem.revisions.length,
    discoveriesCount: mem.discoveries.length,
    investigationsCount: mem.investigations.length,
    signalSnapshotsCount: mem.signalHistory.length,
    forecastsCount: mem.forecasts.length,
    evaluatedForecastsCount: mem.forecasts.filter((f) => f.status === 'evaluated').length,
    correctionsCount: mem.corrections.length,
    agentRunsCount: (mem.agentRunHistory || []).length,
    updatedAt: mem.updatedAt,
  };
}

export function clearIntelligenceMemory(): void {
  const fresh = emptyMemory();
  persistIntelligenceMemory(fresh);
}
