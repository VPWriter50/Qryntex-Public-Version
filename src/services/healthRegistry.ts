import type { DataHealthLog, DataProvenance, DataProvenanceState } from '../types';

const healthLogsMap = new Map<string, DataHealthLog>();

export function recordHealthLog(entry: Omit<DataHealthLog, 'lastFetched'>): void {
  const nowIso = new Date().toISOString();
  healthLogsMap.set(entry.sourceId, {
    ...entry,
    lastFetched: nowIso,
  });
}

export function getHealthLogs(): DataHealthLog[] {
  return Array.from(healthLogsMap.values()).sort((a, b) =>
    b.lastFetched.localeCompare(a.lastFetched)
  );
}

export function getModuleProvenance(
  sourceIds: string[],
  fallbackSourceName = 'Public Telemetry'
): DataProvenance {
  const logs = sourceIds
    .map((id) => healthLogsMap.get(id))
    .filter((entry): entry is DataHealthLog => Boolean(entry));

  if (logs.length === 0) {
    return {
      state: 'cached',
      sourceName: fallbackSourceName,
      lastObserved: 'Initial Sync',
      lastFetched: new Date().toISOString(),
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
