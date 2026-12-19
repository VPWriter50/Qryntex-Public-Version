import type {
  ChainTvlItem,
  DefiProtocol,
  GlobalMarketStats,
} from '../types';
import { getCanonicalHealthMap, getFailureQueue } from './healthRegistry';
import type { IntelligenceGraphSnapshot } from './intelligenceGraph';
import {
  loadIntelligenceMemory,
  saveForecast,
  type ScenarioForecast,
} from './intelligenceMemory';
import type { SignalEngineSnapshot } from './signalEngine';

export interface ScenarioBandResult {
  targetName: string;
  targetType: ScenarioForecast['targetType'];
  metricLabel: string;
  baselineValue: number;
  horizonDays: number;
  downsideValue: number;
  baseValue: number;
  upsideValue: number;
  downsidePct: number;
  basePct: number;
  upsidePct: number;
  regimeAdjustment: number;
  methodology: string;
  limitations: string;
  historicalSamplesAvailable: number;
  analogStatus: 'Insufficient history' | 'Preliminary analog window';
}

export interface QualityEvaluationReport {
  evaluatedAt: string;
  overallQualityScore: number;
  sourceReliability: {
    canonicalTotal: number;
    liveCount: number;
    cachedCount: number;
    degradedOrUnavailable: number;
    retryQueueCount: number;
    avgConfidence: number;
  };
  evidenceCoverage: {
    totalNodes: number;
    nodesWithCitations: number;
    citationCoveragePct: number;
    verifiedNodesPct: number;
    contradictedNodes: number;
    incompleteDisclosureNodes: number;
  };
  feedbackLoop: {
    totalCorrections: number;
    approvedCount: number;
    falsePositiveCount: number;
    disputedFlagCount: number;
  };
  forecastCalibration: {
    totalForecasts: number;
    evaluatedCount: number;
    meanAbsErrorPct: number | null;
    status: 'Insufficient history' | 'Preliminary tracking';
  };
  recommendations: string[];
}

/**
 * Generates transparent, deterministic range-based scenario bands (Downside / Base / Upside).
 * Never produces fake point probabilities or guaranteed returns.
 */
export function buildScenarioModel(params: {
  targetType: ScenarioForecast['targetType'];
  targetId?: string;
  horizonDays: 7 | 30 | 90;
  globalStats: GlobalMarketStats | null;
  chainTvls: ChainTvlItem[];
  protocols: DefiProtocol[];
  signals: SignalEngineSnapshot;
}): ScenarioBandResult {
  const { targetType, targetId, horizonDays, globalStats, chainTvls, protocols, signals } = params;
  const mem = loadIntelligenceMemory();
  const regimeScore = signals.marketRegime.compositeScore;
  // Transparent regime tilt: neutral at 50, ±8% max over 30d horizon
  const horizonScale = Math.sqrt(horizonDays / 30);
  const regimeAdjustment = ((regimeScore - 50) / 50) * 0.08 * horizonScale;

  let targetName = 'Total Crypto Market Cap';
  let metricLabel = 'Market Cap (USD)';
  let baselineValue = globalStats?.totalMarketCapUsd || 0;
  let baseDrift = (globalStats?.marketCapChange24h || 0) * 0.005 * horizonScale;
  let volBand = 0.14 * horizonScale;

  if (targetType === 'ecosystem_tvl') {
    const chain = chainTvls.find((c) => c.name === targetId) || chainTvls[0];
    if (chain) {
      targetName = `${chain.name} DeFi TVL`;
      metricLabel = 'TVL (USD)';
      baselineValue = chain.tvl;
      const eco = signals.ecosystemMomentum.find((e) => e.chain === chain.name);
      baseDrift = ((eco?.avgChange7d || 0) / 100) * 0.45 * horizonScale;
      volBand = 0.18 * horizonScale;
    }
  } else if (targetType === 'protocol_tvl') {
    const proto = protocols.find((p) => (p.slug || p.name) === targetId) || protocols[0];
    if (proto) {
      targetName = `${proto.name} Protocol TVL`;
      metricLabel = 'TVL (USD)';
      baselineValue = proto.tvl;
      baseDrift = ((proto.change_7d || 0) / 100) * 0.35 * horizonScale;
      volBand = 0.24 * horizonScale;
    }
  }

  // Clamp drifts strictly so outliers never explode scenario ranges
  const clampedBase = Math.max(-0.25, Math.min(0.25, baseDrift + regimeAdjustment));
  const downsidePct = Math.round(Math.max(-0.65, clampedBase - volBand) * 1000) / 10;
  const basePct = Math.round(clampedBase * 1000) / 10;
  const upsidePct = Math.round(Math.min(0.85, clampedBase + volBand) * 1000) / 10;

  const downsideValue = Math.max(0, baselineValue * (1 + downsidePct / 100));
  const baseValue = Math.max(0, baselineValue * (1 + basePct / 100));
  const upsideValue = Math.max(0, baselineValue * (1 + upsidePct / 100));

  const samples = mem.signalHistory.length;

  return {
    targetName,
    targetType,
    metricLabel,
    baselineValue,
    horizonDays,
    downsideValue,
    baseValue,
    upsideValue,
    downsidePct,
    basePct,
    upsidePct,
    regimeAdjustment: Math.round(regimeAdjustment * 1000) / 10,
    methodology: `Symmetric √(horizon/30) volatility band around clamped trailing velocity + regime tilt (${regimeScore}/100). No hidden Monte Carlo weights or fabricated probabilities.`,
    limitations:
      'Scenario bands illustrate structural dispersion only — black-swan exploits, regulatory shocks, and liquidity cascades can breach bounds immediately. Not financial advice.',
    historicalSamplesAvailable: samples,
    analogStatus: samples >= 5 ? 'Preliminary analog window' : 'Insufficient history',
  };
}

export function recordScenarioForecast(result: ScenarioBandResult): ScenarioForecast {
  const createdAt = new Date();
  const targetDate = new Date(createdAt.getTime() + result.horizonDays * 24 * 60 * 60 * 1000);
  const fc: ScenarioForecast = {
    id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    targetName: result.targetName,
    targetType: result.targetType,
    metricLabel: result.metricLabel,
    baselineValue: result.baselineValue,
    horizonDays: result.horizonDays,
    downsideValue: result.downsideValue,
    baseValue: result.baseValue,
    upsideValue: result.upsideValue,
    methodology: result.methodology,
    limitations: result.limitations,
    createdAt: createdAt.toISOString(),
    targetDate: targetDate.toISOString().slice(0, 10),
    status: 'open',
  };
  saveForecast(fc);
  return fc;
}

export function computeQualityEvaluation(
  canonicalSourceTotal: number,
  graph: IntelligenceGraphSnapshot
): QualityEvaluationReport {
  const mem = loadIntelligenceMemory();
  const healthMap = getCanonicalHealthMap();
  const failureQueue = getFailureQueue();

  let liveCount = 0;
  let cachedCount = 0;
  let degradedOrUnavailable = 0;
  let confSum = 0;

  for (const log of healthMap.values()) {
    if (log.status === 'live') liveCount += 1;
    else if (log.status === 'cached') cachedCount += 1;
    else degradedOrUnavailable += 1;
    confSum += log.confidenceScore ?? 50;
  }
  const avgSourceConf = healthMap.size > 0 ? Math.round(confSum / healthMap.size) : 0;

  const totalNodes = graph.stats.totalNodes;
  const nodesWithCitations = graph.nodes.filter((n) => n.evidenceRefs.length > 0).length;
  const verifiedNodes = graph.nodes.filter((n) => n.evidenceStatus === 'Verified').length;
  const citationCoveragePct = totalNodes > 0 ? Math.round((nodesWithCitations / totalNodes) * 100) : 0;
  const verifiedNodesPct = totalNodes > 0 ? Math.round((verifiedNodes / totalNodes) * 100) : 0;

  const approvedCount = mem.corrections.filter((c) => c.action === 'approve').length;
  const falsePositiveCount = mem.corrections.filter((c) => c.action === 'false_positive').length;
  const disputedFlagCount = mem.corrections.filter((c) => c.action === 'flag_disputed').length;

  const evaluatedForecasts = mem.forecasts.filter(
    (f) => f.status === 'evaluated' && typeof f.errorPct === 'number'
  );
  const meanAbsErrorPct =
    evaluatedForecasts.length > 0
      ? Math.round(
          (evaluatedForecasts.reduce((s, f) => s + Math.abs(f.errorPct || 0), 0) /
            evaluatedForecasts.length) *
            100
        ) / 100
      : null;

  const overallQualityScore = Math.round(
    citationCoveragePct * 0.35 +
      verifiedNodesPct * 0.25 +
      avgSourceConf * 0.25 +
      Math.max(0, 100 - graph.stats.nodesWithContradictions * 8 - failureQueue.length * 6) * 0.15
  );

  const recommendations: string[] = [];
  if (failureQueue.length > 0) {
    recommendations.push(`Retry queue holds ${failureQueue.length} degraded feed(s); inspect Telemetry Centre.`);
  }
  if (graph.stats.nodesWithContradictions > 0) {
    recommendations.push(`Resolve ${graph.stats.nodesWithContradictions} contradicted entity node(s) in the Human Review Queue.`);
  }
  if (citationCoveragePct < 90) {
    recommendations.push(`Citation coverage is ${citationCoveragePct}%; add primary URLs to unlinked curated entries.`);
  }
  if (mem.signalHistory.length < 5) {
    recommendations.push(`Accumulate ${5 - mem.signalHistory.length} more signal snapshot(s) to unlock preliminary backtest analogs.`);
  }
  if (falsePositiveCount > 0) {
    recommendations.push(`${falsePositiveCount} discovery/investigation item(s) marked false positive — review threshold tuning.`);
  }
  if (recommendations.length === 0) {
    recommendations.push('Data coverage, source health, and citation integrity meet QRYNTEX 3.0 baseline criteria.');
  }

  return {
    evaluatedAt: new Date().toISOString(),
    overallQualityScore: Math.max(0, Math.min(100, overallQualityScore)),
    sourceReliability: {
      canonicalTotal: canonicalSourceTotal,
      liveCount,
      cachedCount,
      degradedOrUnavailable,
      retryQueueCount: failureQueue.length,
      avgConfidence: avgSourceConf,
    },
    evidenceCoverage: {
      totalNodes,
      nodesWithCitations,
      citationCoveragePct,
      verifiedNodesPct,
      contradictedNodes: graph.stats.nodesWithContradictions,
      incompleteDisclosureNodes: graph.stats.nodesWithMissingEvidence,
    },
    feedbackLoop: {
      totalCorrections: mem.corrections.length,
      approvedCount,
      falsePositiveCount,
      disputedFlagCount,
    },
    forecastCalibration: {
      totalForecasts: mem.forecasts.length,
      evaluatedCount: evaluatedForecasts.length,
      meanAbsErrorPct,
      status: evaluatedForecasts.length >= 3 ? 'Preliminary tracking' : 'Insufficient history',
    },
    recommendations,
  };
}
