import { runDiscoveryScan, investigateDiscovery, type DiscoveryInput } from './discoveryEngine';
import {
  recordGraphSnapshotToMemory,
  type DiscoveryItem,
  type InvestigationRecord,
} from './intelligenceMemory';
import { formatPercent, formatUsd } from '../utils/format';

export type AgentRole =
  | 'IntelligenceCoordinator'
  | 'DiscoveryAgent'
  | 'MarketAgent'
  | 'OnchainAgent'
  | 'FundingAgent'
  | 'NarrativeAgent'
  | 'RiskAgent'
  | 'VerificationAgent'
  | 'ResearchAgent';

export interface AgentRunReport {
  agent: AgentRole;
  status: 'completed' | 'skipped' | 'capped';
  summary: string;
  findingsCount: number;
  durationMs: number;
}

export interface IntelligenceBlackboard {
  runId: string;
  startedAt: string;
  completedAt: string;
  stepCount: number;
  maxSteps: number;
  writeBoundary: 'candidate_only';
  observations: string[];
  conflicts: string[];
  evidenceCount: number;
}

export interface AutonomousCycleResult {
  blackboard: IntelligenceBlackboard;
  agentReports: AgentRunReport[];
  discoveriesScanned: number;
  discoveriesAdded: number;
  investigationsCreated: InvestigationRecord[];
  revisionsAdded: number;
  topDiscoveries: DiscoveryItem[];
  totalDurationMs: number;
}

const MAX_AGENT_STEPS = 12;
const MAX_AUTO_INVESTIGATIONS = 3;

/**
 * QRYNTEX 3.0 Multi-Agent Intelligence Coordinator:
 * Orchestrates 9 specialized deterministic agents over a shared typed Blackboard.
 * Hard execution caps prevent loops; writeBoundary='candidate_only' guarantees agents
 * never overwrite human-verified records.
 */
export function runAutonomousIntelligenceCycle(input: DiscoveryInput): AutonomousCycleResult {
  const tStart = performance.now();
  const runId = `run-${Date.now()}`;
  const startedAt = new Date().toISOString();
  const reports: AgentRunReport[] = [];
  const observations: string[] = [];
  const conflicts: string[] = [];
  let stepCount = 0;

  const exec = (agent: AgentRole, fn: () => { summary: string; findingsCount: number }) => {
    if (stepCount >= MAX_AGENT_STEPS) {
      reports.push({
        agent,
        status: 'capped',
        summary: `Skipped: run reached MAX_AGENT_STEPS (${MAX_AGENT_STEPS}).`,
        findingsCount: 0,
        durationMs: 0,
      });
      return;
    }
    stepCount += 1;
    const t0 = performance.now();
    const res = fn();
    reports.push({
      agent,
      status: 'completed',
      summary: res.summary,
      findingsCount: res.findingsCount,
      durationMs: Math.round((performance.now() - t0) * 10) / 10,
    });
  };

  // 1. Coordinator initializes memory diff
  let revisionsAdded = 0;
  exec('IntelligenceCoordinator', () => {
    const snap = recordGraphSnapshotToMemory(input.graph, input.signals);
    revisionsAdded = snap.revisionsAdded;
    observations.push(`Recorded temporal snapshot (${snap.revisionsAdded} new field revision(s)).`);
    return {
      summary: `Initialized blackboard ${runId} · ${input.graph.stats.totalNodes} graph nodes · ${revisionsAdded} new revision(s).`,
      findingsCount: revisionsAdded,
    };
  });

  // 2. DiscoveryAgent scans feeds & deduplicates
  let scanRes = { scannedCount: 0, addedCount: 0, allDiscoveries: [] as DiscoveryItem[] };
  exec('DiscoveryAgent', () => {
    scanRes = runDiscoveryScan(input);
    observations.push(`Discovery scan found ${scanRes.scannedCount} candidates (${scanRes.addedCount} net new).`);
    return {
      summary: `Scanned ${scanRes.scannedCount} candidate signal(s), added ${scanRes.addedCount} deduplicated discovery item(s).`,
      findingsCount: scanRes.addedCount,
    };
  });

  // 3. MarketAgent
  exec('MarketAgent', () => {
    const regime = input.signals.marketRegime;
    const topMover = input.coins
      .slice(0, 30)
      .sort((a, b) => Math.abs(b.price_change_percentage_24h) - Math.abs(a.price_change_percentage_24h))[0];
    const line = `Regime: ${regime.regime} (${regime.compositeScore}/100).${
      topMover ? ` Largest top-30 swing: ${topMover.symbol.toUpperCase()} ${formatPercent(topMover.price_change_percentage_24h)}.` : ''
    }`;
    observations.push(line);
    return { summary: line, findingsCount: regime.signals.length };
  });

  // 4. OnchainAgent
  exec('OnchainAgent', () => {
    const totalTvl = input.protocols.reduce((s, p) => s + (p.tvl || 0), 0);
    const pegAlerts = input.stablecoins.filter((s) => Math.abs((s.price || 1) - 1) * 100 >= 0.5).length;
    const line = `Indexed ${input.protocols.length} protocols (${formatUsd(totalTvl, true)} TVL); ${pegAlerts} stablecoin(s) >=0.5% off peg.`;
    observations.push(line);
    if (pegAlerts > 0) conflicts.push(`${pegAlerts} stablecoin(s) show elevated peg deviation >=0.50%.`);
    return { summary: line, findingsCount: input.protocols.length + pegAlerts };
  });

  // 5. FundingAgent
  exec('FundingAgent', () => {
    const disclosed = input.vcRaises.filter((r) => (r.amount || 0) > 0 && Boolean(r.sourceUrl));
    const totalM = disclosed.reduce((s, r) => s + (r.amount || 0), 0);
    const line = `${disclosed.length}/${input.vcRaises.length} rounds disclose amount + primary URL ($${totalM.toFixed(1)}M total).`;
    observations.push(line);
    return { summary: line, findingsCount: disclosed.length };
  });

  // 6. NarrativeAgent
  exec('NarrativeAgent', () => {
    const top = input.signals.narratives[0];
    const confirmed = input.signals.narratives.filter((n) => n.independentSourceCount >= 3 && n.score >= 60).length;
    const line = top
      ? `Leading narrative: ${top.name} (${top.score}/100, ${top.independentSourceCount} sources). ${confirmed} confirmed trend(s).`
      : 'No active narratives scored.';
    observations.push(line);
    return { summary: line, findingsCount: input.signals.narratives.length };
  });

  // 7. RiskAgent
  exec('RiskAgent', () => {
    const disputed = input.graph.stats.nodesWithContradictions;
    const missing = input.graph.stats.nodesWithMissingEvidence;
    const line = `${disputed} contradicted entity node(s), ${missing} incomplete disclosure(s), ${input.anomalies.length} telemetry anomaly event(s).`;
    if (disputed > 0) conflicts.push(`${disputed} entity node(s) carry cross-source contradictions.`);
    return { summary: line, findingsCount: disputed + input.anomalies.length };
  });

  // 8. VerificationAgent
  exec('VerificationAgent', () => {
    const verifiedCount = input.graph.nodes.filter((n) => n.evidenceStatus === 'Verified').length;
    const ratio =
      input.graph.stats.totalNodes > 0
        ? Math.round((verifiedCount / input.graph.stats.totalNodes) * 100)
        : 0;
    return {
      summary: `Verified coverage: ${verifiedCount}/${input.graph.stats.totalNodes} nodes (${ratio}%). Agents restricted to candidate staging.`,
      findingsCount: verifiedCount,
    };
  });

  // 9. ResearchAgent auto-investigates top priority discoveries (capped at MAX_AUTO_INVESTIGATIONS)
  const investigationsCreated: InvestigationRecord[] = [];
  exec('ResearchAgent', () => {
    const targets = scanRes.allDiscoveries
      .filter((d) => d.status === 'new')
      .slice(0, MAX_AUTO_INVESTIGATIONS);
    for (const disc of targets) {
      investigationsCreated.push(investigateDiscovery(disc, input.graph, input.signals));
    }
    return {
      summary: `Completed ${investigationsCreated.length} 10-step cross-source investigation(s) (cap ${MAX_AUTO_INVESTIGATIONS}/cycle).`,
      findingsCount: investigationsCreated.length,
    };
  });

  const evidenceCount = investigationsCreated.reduce(
    (sum, inv) => sum + inv.evidenceTrail.length,
    0
  );

  return {
    blackboard: {
      runId,
      startedAt,
      completedAt: new Date().toISOString(),
      stepCount,
      maxSteps: MAX_AGENT_STEPS,
      writeBoundary: 'candidate_only',
      observations,
      conflicts,
      evidenceCount,
    },
    agentReports: reports,
    discoveriesScanned: scanRes.scannedCount,
    discoveriesAdded: scanRes.addedCount,
    investigationsCreated,
    revisionsAdded,
    topDiscoveries: scanRes.allDiscoveries.slice(0, 12),
    totalDurationMs: Math.round((performance.now() - tStart) * 10) / 10,
  };
}
