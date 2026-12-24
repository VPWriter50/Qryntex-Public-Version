import { runDiscoveryScan, investigateDiscovery, type DiscoveryInput } from './discoveryEngine';
import {
  getAgentRunHistory,
  recordAgentRunHistory,
  recordGraphSnapshotToMemory,
  type DiscoveryItem,
  type InvestigationRecord,
} from './intelligenceMemory';
import {
  runQuantumIntelligenceSuite,
  type QuantumIntelligenceBundle,
} from './quantumEngine';
import { formatPercent, formatUsd } from '../utils/format';

export type AgentRole =
  | 'IntelligenceCoordinator'
  | 'DiscoveryAgent'
  | 'MarketAgent'
  | 'OnchainAgent'
  | 'FundingAgent'
  | 'NarrativeAgent'
  | 'RiskAgent'
  | 'OptimizationAgent'
  | 'VerificationAgent'
  | 'ResearchAgent';

export type AgentMission =
  | 'balanced'
  | 'risk_defense'
  | 'alpha_discovery'
  | 'security_risk_audit';

export interface AgentRunReport {
  agent: AgentRole;
  status: 'completed' | 'skipped' | 'capped';
  summary: string;
  findingsCount: number;
  durationMs: number;
}

export interface IntelligenceBlackboard {
  runId: string;
  mission: AgentMission;
  startedAt: string;
  completedAt: string;
  stepCount: number;
  maxSteps: number;
  writeBoundary: 'candidate_only';
  observations: string[];
  conflicts: string[];
  critiqueNotes: string[];
  replanSuggestions: string[];
  consensusScore: number; // 0-100 agreement index across agent checks
  evidenceCount: number;
}

export interface CycleDiffSummary {
  previousRunId: string | null;
  discoveriesDelta: number;
  conflictsDelta: number;
  consensusDelta: number;
}

export interface PublicOptimizationSummary {
  basketSymbols: string[];
  objectiveScore: number;
  benchmarkGap: number;
  improvementVsBaseline: number;
  riskAversionLambda: number;
  regimeStateLabel: string;
  regimeProbabilityPct: number;
  factorDispersionBits: number;
  outlierSymbol: string | null;
  closestPairLabel: string | null;
  resilienceAvgScore: number;
  chainsAudited: number;
  exposedKeyCount: number;
}

export interface AutonomousCycleResult {
  blackboard: IntelligenceBlackboard;
  agentReports: AgentRunReport[];
  discoveriesScanned: number;
  discoveriesAdded: number;
  investigationsCreated: InvestigationRecord[];
  revisionsAdded: number;
  topDiscoveries: DiscoveryItem[];
  optimizationSummary: PublicOptimizationSummary;
  recommendedMission: AgentMission;
  deltaFromPrevious: CycleDiffSummary;
  totalDurationMs: number;
}

const MAX_AGENT_STEPS = 14;
const MAX_AUTO_INVESTIGATIONS = 3;

export const MISSION_LABELS: Record<
  AgentMission,
  { label: string; description: string; riskLambda: number }
> = {
  balanced: {
    label: 'Balanced Research',
    description: 'Balances TVL, funding, market regime, anomalies, and diversified risk optimization.',
    riskLambda: 1.2,
  },
  risk_defense: {
    label: 'Risk & Contradiction Defense',
    description: 'Prioritizes peg drifts, cross-source conflicts, higher risk aversion (λ=2.6), and verified disclosures.',
    riskLambda: 2.6,
  },
  alpha_discovery: {
    label: 'Alpha & Narrative Discovery',
    description: 'Prioritizes accelerating narratives, TVL velocity shifts, and disclosed VC rounds (λ=0.6).',
    riskLambda: 0.6,
  },
  security_risk_audit: {
    label: 'Security & Optimization Audit',
    description: 'Prioritizes optimal basket verification, structural outlier detection, and chain key-exposure resilience.',
    riskLambda: 1.8,
  },
};

function prioritizeByMission(items: DiscoveryItem[], mission: AgentMission): DiscoveryItem[] {
  const scored = items.map((d) => {
    let bonus = 0;
    if (mission === 'risk_defense') {
      if (d.kind === 'peg_anomaly') bonus += 24;
      if (d.kind === 'tvl_shift') bonus += 10;
    } else if (mission === 'alpha_discovery') {
      if (d.kind === 'narrative_event' || d.kind === 'funding_round') bonus += 20;
      if (d.kind === 'market_move') bonus += 10;
    } else if (mission === 'security_risk_audit') {
      if (d.kind === 'peg_anomaly' || d.kind === 'market_move') bonus += 16;
    }
    return { item: d, weight: d.compositeScore + bonus };
  });
  scored.sort((a, b) => b.weight - a.weight);
  return scored.map((s) => s.item);
}

function summarizeOptimization(bundle: QuantumIntelligenceBundle): PublicOptimizationSummary {
  const basketSymbols = bundle.quboOptimization.selectedIndicesSqa
    .map((i) => bundle.quboOptimization.assets[i]?.symbol)
    .filter((s): s is string => Boolean(s));

  const closestPair = bundle.quantumKernel.mostCorrelatedPair
    ? `${bundle.quantumKernel.mostCorrelatedPair.a} ↔ ${bundle.quantumKernel.mostCorrelatedPair.b} (${(bundle.quantumKernel.mostCorrelatedPair.fidelity * 100).toFixed(1)}%)`
    : null;

  return {
    basketSymbols,
    objectiveScore: bundle.quboOptimization.sqaEnergy,
    benchmarkGap: Math.max(0, bundle.quboOptimization.optimalityGap),
    improvementVsBaseline: bundle.quboOptimization.improvementVsGreedy,
    riskAversionLambda: bundle.quboOptimization.riskAversionLambda,
    regimeStateLabel: bundle.regimeCircuit.dominantState.label,
    regimeProbabilityPct: Math.round(bundle.regimeCircuit.dominantState.probability * 1000) / 10,
    factorDispersionBits: bundle.regimeCircuit.shannonEntropyBits,
    outlierSymbol: bundle.quantumKernel.mostAnomalousSymbol,
    closestPairLabel: closestPair,
    resilienceAvgScore: bundle.pqcSummary.avgReadinessScore,
    chainsAudited: bundle.pqcSummary.chainsTracked,
    exposedKeyCount: bundle.pqcSummary.exposedPubkeyCount,
  };
}

/**
 * QRYNTEX 3.5 Multi-Agent Autonomous Intelligence Coordinator:
 * Orchestrates 10 specialized agents over a shared bounded Blackboard with reflexive critique,
 * consensus scoring, mission steering, persistent run history, and cycle-to-cycle diff tracking.
 *
 * Internal optimization math executes privately via the internal engine module while public
 * reports expose clean institutional portfolio, anomaly, and security-resilience metrics.
 * Hard execution caps prevent runaway loops; writeBoundary='candidate_only' guarantees agents
 * never overwrite human-verified records.
 */
export function runAutonomousIntelligenceCycle(
  input: DiscoveryInput,
  options?: {
    mission?: AgentMission;
    previousRun?: AutonomousCycleResult | null;
  }
): AutonomousCycleResult {
  const mission: AgentMission = options?.mission ?? 'balanced';
  const missionCfg = MISSION_LABELS[mission];
  const prevRun = options?.previousRun ?? null;
  const persistedPrev = !prevRun ? getAgentRunHistory(1)[0] ?? null : null;

  const tStart = performance.now();
  const runId = `run-${Date.now()}`;
  const startedAt = new Date().toISOString();
  const reports: AgentRunReport[] = [];
  const observations: string[] = [];
  const conflicts: string[] = [];
  const critiqueNotes: string[] = [];
  const replanSuggestions: string[] = [];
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

  // 1. Coordinator initializes memory diff & mission parameters
  let revisionsAdded = 0;
  exec('IntelligenceCoordinator', () => {
    const snap = recordGraphSnapshotToMemory(input.graph, input.signals);
    revisionsAdded = snap.revisionsAdded;
    observations.push(`Mission=${mission} · Recorded temporal snapshot (${snap.revisionsAdded} new field revision(s)).`);
    return {
      summary: `Initialized blackboard ${runId} (${missionCfg.label}) · ${input.graph.stats.totalNodes} nodes · ${revisionsAdded} new revision(s).`,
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
  let pegAlerts = 0;
  exec('OnchainAgent', () => {
    const totalTvl = input.protocols.reduce((s, p) => s + (p.tvl || 0), 0);
    pegAlerts = input.stablecoins.filter((s) => Math.abs((s.price || 1) - 1) * 100 >= 0.5).length;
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

  // 8. OptimizationAgent (Internally powered by our private multi-factor optimization engine)
  let internalSummary: PublicOptimizationSummary | null = null;
  exec('OptimizationAgent', () => {
    const bundle = runQuantumIntelligenceSuite({
      signals: input.signals,
      coins: input.coins,
      protocols: input.protocols,
      stablecoins: input.stablecoins,
      cardinalityK: 3,
      riskAversionLambda: missionCfg.riskLambda,
    });
    const summary = summarizeOptimization(bundle);
    internalSummary = summary;
    const line =
      `Risk basket (${summary.riskAversionLambda}λ): [${summary.basketSymbols.join(', ')}] ` +
      `score=${summary.objectiveScore.toFixed(3)} (gap ${summary.benchmarkGap.toFixed(4)} vs optimal). ` +
      `Dominant profile: ${summary.regimeStateLabel} (${summary.regimeProbabilityPct.toFixed(1)}%) · ` +
      `Key resilience avg ${summary.resilienceAvgScore}/100.`;
    observations.push(line);
    if (summary.outlierSymbol) {
      observations.push(
        `Correlation outlier: ${summary.outlierSymbol} shows the lowest mean structural similarity across top-6 liquid assets.`
      );
    }
    if (summary.exposedKeyCount > 0) {
      critiqueNotes.push(
        `Security resilience audit: ${summary.exposedKeyCount} tracked chain(s) directly expose raw public keys on-chain (upgrade-path monitoring advised).`
      );
    }
    return {
      summary: line,
      findingsCount: summary.basketSymbols.length + summary.chainsAudited,
    };
  });

  // 9. ResearchAgent auto-investigates top mission-prioritized discoveries (capped)
  const prioritized = prioritizeByMission(scanRes.allDiscoveries, mission);
  const investigationsCreated: InvestigationRecord[] = [];
  exec('ResearchAgent', () => {
    const targets = prioritized.filter((d) => d.status === 'new').slice(0, MAX_AUTO_INVESTIGATIONS);
    for (const disc of targets) {
      investigationsCreated.push(investigateDiscovery(disc, input.graph, input.signals));
    }
    return {
      summary: `Completed ${investigationsCreated.length} 10-step investigation(s) prioritized for "${missionCfg.label}" (cap ${MAX_AUTO_INVESTIGATIONS}/cycle).`,
      findingsCount: investigationsCreated.length,
    };
  });

  const optimizationSummary: PublicOptimizationSummary =
    internalSummary ??
    summarizeOptimization(
      runQuantumIntelligenceSuite({
        signals: input.signals,
        coins: input.coins,
        protocols: input.protocols,
        stablecoins: input.stablecoins,
        cardinalityK: 3,
        riskAversionLambda: missionCfg.riskLambda,
      })
    );

  // 10. VerificationAgent executes reflexive critique & computes Blackboard Consensus Score
  let consensusScore = 75;
  let recommendedMission: AgentMission = mission;
  exec('VerificationAgent', () => {
    const verifiedCount = input.graph.nodes.filter((n) => n.evidenceStatus === 'Verified').length;
    const ratio =
      input.graph.stats.totalNodes > 0
        ? Math.round((verifiedCount / input.graph.stats.totalNodes) * 100)
        : 0;

    const singleSourceInvs = investigationsCreated.filter((i) => i.corroborationCount < 2).length;
    if (singleSourceInvs > 0) {
      critiqueNotes.push(
        `${singleSourceInvs}/${investigationsCreated.length} new investigation(s) have fewer than 2 independent source URLs — flagged candidate-only.`
      );
      replanSuggestions.push('Run secondary corroboration across DefiLlama, primary docs, and RSS wires for single-source items.');
    }
    if (pegAlerts > 0 && input.signals.marketRegime.compositeScore >= 60) {
      conflicts.push('Regime signal divergence: macro score is elevated while stablecoin peg drift >=0.50% is active.');
      replanSuggestions.push('Switch next autonomous cycle to "Risk & Contradiction Defense" (λ=2.6) until peg normalizes.');
      recommendedMission = 'risk_defense';
    } else if (pegAlerts > 0 && mission !== 'risk_defense') {
      recommendedMission = 'risk_defense';
      replanSuggestions.push('Active peg drift detected — consider switching next cycle to "Risk & Contradiction Defense".');
    } else if (input.graph.stats.nodesWithContradictions > 0) {
      recommendedMission = 'risk_defense';
      replanSuggestions.push(`Manually review ${input.graph.stats.nodesWithContradictions} contradicted graph node(s) in Research Desk.`);
    } else if (
      input.signals.narratives[0]?.score >= 75 &&
      input.signals.marketRegime.compositeScore >= 58 &&
      mission === 'balanced'
    ) {
      recommendedMission = 'alpha_discovery';
    } else if (optimizationSummary.exposedKeyCount > 0 && mission === 'balanced') {
      recommendedMission = 'security_risk_audit';
    }

    if (optimizationSummary.benchmarkGap > 0.001) {
      critiqueNotes.push(
        `Diversified basket gap (${optimizationSummary.benchmarkGap.toFixed(4)}) vs optimal benchmark — tighten optimization replicas in Scenario & Quality.`
      );
    }
    if (replanSuggestions.length === 0) {
      replanSuggestions.push('No urgent conflict escalations; continue routine monitoring with candidate-only write guard.');
    }

    consensusScore = Math.max(
      20,
      Math.min(
        100,
        Math.round(
          92 -
            conflicts.length * 10 -
            singleSourceInvs * 7 -
            (optimizationSummary.factorDispersionBits > 3.2 ? 6 : 0) +
            Math.round(ratio * 0.08)
        )
      )
    );

    return {
      summary: `Verified coverage ${verifiedCount}/${input.graph.stats.totalNodes} (${ratio}%) · Cycle consensus ${consensusScore}/100 · ${critiqueNotes.length} critique note(s).`,
      findingsCount: verifiedCount,
    };
  });

  const evidenceCount = investigationsCreated.reduce(
    (sum, inv) => sum + inv.evidenceTrail.length,
    0
  );

  const deltaFromPrevious: CycleDiffSummary = prevRun
    ? {
        previousRunId: prevRun.blackboard.runId,
        discoveriesDelta: scanRes.addedCount - prevRun.discoveriesAdded,
        conflictsDelta: conflicts.length - prevRun.blackboard.conflicts.length,
        consensusDelta: consensusScore - prevRun.blackboard.consensusScore,
      }
    : persistedPrev
    ? {
        previousRunId: persistedPrev.runId,
        discoveriesDelta: scanRes.addedCount - persistedPrev.discoveriesAdded,
        conflictsDelta: conflicts.length - persistedPrev.conflictsCount,
        consensusDelta: consensusScore - persistedPrev.consensusScore,
      }
    : {
        previousRunId: null,
        discoveriesDelta: scanRes.addedCount,
        conflictsDelta: conflicts.length,
        consensusDelta: 0,
      };

  const completedAt = new Date().toISOString();

  // Persist compact cycle summary for cross-session trends & Executive Briefings
  recordAgentRunHistory({
    runId,
    mission,
    completedAt,
    consensusScore,
    discoveriesScanned: scanRes.scannedCount,
    discoveriesAdded: scanRes.addedCount,
    conflictsCount: conflicts.length,
    investigationsCount: investigationsCreated.length,
    optimizedBasket: optimizationSummary.basketSymbols,
    outlierSymbol: optimizationSummary.outlierSymbol,
    resilienceAvgScore: optimizationSummary.resilienceAvgScore,
    critiqueCount: critiqueNotes.length,
  });

  return {
    blackboard: {
      runId,
      mission,
      startedAt,
      completedAt,
      stepCount,
      maxSteps: MAX_AGENT_STEPS,
      writeBoundary: 'candidate_only',
      observations,
      conflicts,
      critiqueNotes,
      replanSuggestions,
      consensusScore,
      evidenceCount,
    },
    agentReports: reports,
    discoveriesScanned: scanRes.scannedCount,
    discoveriesAdded: scanRes.addedCount,
    investigationsCreated,
    revisionsAdded,
    topDiscoveries: prioritized.slice(0, 12),
    optimizationSummary,
    recommendedMission,
    deltaFromPrevious,
    totalDurationMs: Math.round((performance.now() - tStart) * 10) / 10,
  };
}
