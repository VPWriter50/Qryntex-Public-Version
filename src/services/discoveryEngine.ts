import type {
  AnomalyEvent,
  CoinMarketItem,
  CryptoNewsItem,
  DefiProtocol,
  MasterConfig,
  StablecoinAsset,
  VcRaiseItem,
} from '../types';
import {
  getEntityNeighbours,
  type IntelligenceGraphSnapshot,
} from './intelligenceGraph';
import {
  getEntityRevisions,
  loadIntelligenceMemory,
  updateDiscoveryStatus,
  upsertDiscoveries,
  upsertInvestigation,
  type DiscoveryItem,
  type InvestigationRecord,
  type InvestigationStep,
} from './intelligenceMemory';
import type { SignalEngineSnapshot } from './signalEngine';
import { formatPercent, formatUsd } from '../utils/format';

export interface DiscoveryInput {
  config: MasterConfig;
  coins: CoinMarketItem[];
  protocols: DefiProtocol[];
  stablecoins: StablecoinAsset[];
  vcRaises: VcRaiseItem[];
  cryptoNews: CryptoNewsItem[];
  anomalies: AnomalyEvent[];
  graph: IntelligenceGraphSnapshot;
  signals: SignalEngineSnapshot;
}

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function dayBucket(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Autonomous Discovery Engine:
 * Scans live telemetry, funding disclosures, protocols, stablecoin pegs, campaigns,
 * and narratives, deduplicating against Continuous Intelligence Memory by canonical fingerprint.
 */
export function runDiscoveryScan(input: DiscoveryInput): {
  scannedCount: number;
  addedCount: number;
  allDiscoveries: DiscoveryItem[];
} {
  const { config, coins, protocols, stablecoins, vcRaises, anomalies, signals } = input;
  const nowIso = new Date().toISOString();
  const bucket = dayBucket();
  const candidates: DiscoveryItem[] = [];

  // 1. Notable TVL shifts (>= 12% 7d change on >= $25M TVL)
  for (const proto of protocols
    .filter((p) => p.tvl >= 25_000_000 && Math.abs(p.change_7d || 0) >= 12)
    .sort((a, b) => Math.abs(b.change_7d || 0) - Math.abs(a.change_7d || 0))
    .slice(0, 5)) {
    const chg = proto.change_7d || 0;
    const relevance = clamp(62 + Math.min(30, proto.tvl / 50_000_000));
    const credibility = 88;
    const significance = clamp(50 + Math.abs(chg) * 1.1);
    const urgency = clamp(Math.abs(chg) >= 30 ? 84 : 62);
    candidates.push({
      id: `disc-tvl-${proto.slug || proto.name}-${bucket}`,
      fingerprint: `tvl:${(proto.slug || proto.name).toLowerCase()}:${bucket}`,
      entityId: `protocol:${(proto.slug || proto.name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      title: `${proto.name} TVL ${formatPercent(chg)} (7d)`,
      kind: 'tvl_shift',
      summary: `${proto.name} (${proto.category}) on ${proto.chains.slice(0, 3).join(', ')} moved ${formatPercent(chg)} over 7 days to ${formatUsd(proto.tvl, true)}.`,
      stage: Math.abs(chg) >= 25 ? 'Confirmed Trend' : 'Early Observation',
      relevance,
      credibility,
      significance,
      urgency,
      compositeScore: clamp(relevance * 0.25 + credibility * 0.25 + significance * 0.3 + urgency * 0.2),
      sources: [{ label: 'DefiLlama Protocols', url: proto.url || 'https://defillama.com' }],
      detectedAt: nowIso,
      status: 'new',
    });
  }

  // 2. Credible recent funding rounds
  for (const r of vcRaises
    .filter((x) => (x.amount || 0) >= 2 || x.leadInvestors.length > 0)
    .sort((a, b) => (b.date || 0) - (a.date || 0))
    .slice(0, 5)) {
    const key = `${r.name}-${r.round}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const hasUrl = Boolean(r.sourceUrl);
    const credibility = clamp(45 + (hasUrl ? 28 : 0) + (r.amount !== null ? 15 : 0) + (r.leadInvestors.length > 0 ? 10 : 0));
    const significance = clamp(45 + Math.min(45, (r.amount || 5) * 0.7));
    const urgency = clamp(hasUrl && (r.amount || 0) >= 20 ? 78 : 58);
    const relevance = clamp(70 + (r.chains.length > 0 ? 12 : 0));
    candidates.push({
      id: `disc-fund-${key}-${bucket}`,
      fingerprint: `fund:${key}`,
      entityId: `round:${key}`,
      title: `${r.name} raised ${r.amount !== null ? `$${r.amount}M` : 'undisclosed'} (${r.round})`,
      kind: 'funding_round',
      summary: `${r.category} raise led by ${r.leadInvestors.join(', ') || 'undisclosed investors'} across ${r.chains.join(', ') || 'multi-chain'}.`,
      stage: hasUrl && r.leadInvestors.length > 0 ? 'Confirmed Trend' : 'Early Observation',
      relevance,
      credibility,
      significance,
      urgency,
      compositeScore: clamp(relevance * 0.25 + credibility * 0.25 + significance * 0.3 + urgency * 0.2),
      sources: r.sourceUrl ? [{ label: r.source || 'Funding Filing', url: r.sourceUrl }] : [],
      detectedAt: nowIso,
      status: 'new',
    });
  }

  // 3. Large spot movers (>= 8% 24h in top 40)
  for (const c of coins
    .slice(0, 40)
    .filter((x) => Math.abs(x.price_change_percentage_24h) >= 8)
    .sort((a, b) => Math.abs(b.price_change_percentage_24h) - Math.abs(a.price_change_percentage_24h))
    .slice(0, 4)) {
    const chg = c.price_change_percentage_24h;
    const relevance = clamp(65 + Math.max(0, 25 - c.market_cap_rank * 0.5));
    const credibility = 90;
    const significance = clamp(50 + Math.abs(chg) * 1.4);
    const urgency = clamp(Math.abs(chg) >= 15 ? 86 : 66);
    candidates.push({
      id: `disc-mkt-${c.symbol.toLowerCase()}-${bucket}`,
      fingerprint: `mkt:${c.symbol.toLowerCase()}:${bucket}`,
      entityId: `token:${c.symbol.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      title: `${c.name} (${c.symbol.toUpperCase()}) ${formatPercent(chg)} in 24h`,
      kind: 'market_move',
      summary: `Rank #${c.market_cap_rank} trading at ${formatUsd(c.current_price)} with ${formatUsd(c.total_volume, true)} 24h spot volume.`,
      stage: c.total_volume > c.market_cap * 0.08 ? 'Confirmed Trend' : 'Early Observation',
      relevance,
      credibility,
      significance,
      urgency,
      compositeScore: clamp(relevance * 0.25 + credibility * 0.25 + significance * 0.3 + urgency * 0.2),
      sources: [{ label: 'CoinGecko Markets', url: `https://www.coingecko.com/en/coins/${c.id}` }],
      detectedAt: nowIso,
      status: 'new',
    });
  }

  // 4. Stablecoin peg deviations & live telemetry anomalies
  for (const st of stablecoins.filter((s) => s.circulatingUsd >= 50_000_000 && Math.abs(s.price - 1) * 100 >= 0.4).slice(0, 3)) {
    const drift = Math.abs(st.price - 1) * 100;
    candidates.push({
      id: `disc-peg-${st.symbol.toLowerCase()}-${bucket}`,
      fingerprint: `peg:${st.symbol.toLowerCase()}:${bucket}`,
      entityId: `token:${st.symbol.toLowerCase()}`,
      title: `${st.symbol} peg drift detected (${drift.toFixed(2)}%)`,
      kind: 'peg_anomaly',
      summary: `${st.name} trading at $${st.price.toFixed(4)} across ${st.chainsCount} chains (${formatUsd(st.circulatingUsd, true)} supply).`,
      stage: drift >= 1.0 ? 'Confirmed Trend' : 'Early Observation',
      relevance: 92,
      credibility: 88,
      significance: clamp(55 + drift * 22),
      urgency: clamp(drift >= 1.0 ? 96 : 74),
      compositeScore: clamp(92 * 0.25 + 88 * 0.25 + Math.min(100, 55 + drift * 22) * 0.3 + (drift >= 1 ? 96 : 74) * 0.2),
      sources: [{ label: 'DefiLlama Stablecoins', url: 'https://defillama.com/stablecoins' }],
      detectedAt: nowIso,
      status: 'new',
    });
  }

  for (const anom of anomalies.slice(0, 3)) {
    candidates.push({
      id: `disc-anom-${anom.id}-${bucket}`,
      fingerprint: `anom:${anom.id}:${bucket}`,
      title: `${anom.entity}: ${anom.kind.replace('_', ' ')}`,
      kind: 'peg_anomaly',
      summary: anom.summary,
      stage: anom.severity === 'critical' ? 'Confirmed Trend' : 'Early Observation',
      relevance: 82,
      credibility: 84,
      significance: anom.severity === 'critical' ? 92 : 70,
      urgency: anom.severity === 'critical' ? 94 : 68,
      compositeScore: anom.severity === 'critical' ? 90 : 75,
      sources: anom.sourceUrl ? [{ label: anom.sourceName, url: anom.sourceUrl }] : [],
      detectedAt: anom.detectedAt,
      status: 'new',
    });
  }

  // 5. Emerging narrative spikes
  for (const nar of signals.narratives.filter((n) => n.score >= 48).slice(0, 3)) {
    candidates.push({
      id: `disc-nar-${nar.id}-${bucket}`,
      fingerprint: `nar:${nar.id}:${bucket}`,
      title: `Narrative: ${nar.name} (${nar.score}/100)`,
      kind: 'narrative_event',
      summary: nar.whyTriggered,
      stage: nar.independentSourceCount >= 3 && nar.score >= 65 ? 'Confirmed Trend' : 'Early Observation',
      relevance: clamp(nar.score + 8),
      credibility: nar.confidenceScore,
      significance: nar.score,
      urgency: nar.score >= 70 ? 78 : 54,
      compositeScore: clamp(nar.score * 0.7 + nar.confidenceScore * 0.3),
      sources: nar.supportingEvidence.slice(0, 3).map((e) => ({ label: e.source, url: e.url })),
      detectedAt: nowIso,
      status: 'new',
    });
  }

  // 6. Upcoming significant unlocks / active campaigns
  for (const unl of config.tokenUnlocks.filter((u) => u.daysUntil >= 0 && u.daysUntil <= 14).slice(0, 2)) {
    candidates.push({
      id: `disc-unl-${unl.id}-${bucket}`,
      fingerprint: `unl:${unl.id}:${bucket}`,
      entityId: `token:${unl.token.toLowerCase()}`,
      title: `${unl.token} unlock in ${unl.daysUntil}d (${unl.percentOfSupply}% supply)`,
      kind: 'campaign_or_unlock',
      summary: `Scheduled ${unl.allocationType} unlock valued at ${formatUsd(unl.unlockValueUsd, true)} on ${unl.unlockDate}.`,
      stage: 'Confirmed Trend',
      relevance: 76,
      credibility: unl.sourceUrl ? 82 : 60,
      significance: clamp(50 + unl.percentOfSupply * 6),
      urgency: clamp(90 - unl.daysUntil * 3),
      compositeScore: clamp(72 + Math.min(20, unl.percentOfSupply * 2)),
      sources: unl.sourceUrl ? [{ label: 'Unlock Schedule', url: unl.sourceUrl }] : [],
      detectedAt: nowIso,
      status: 'new',
    });
  }

  candidates.sort((a, b) => b.compositeScore - a.compositeScore);
  const added = upsertDiscoveries(candidates);
  const allDiscoveries = loadIntelligenceMemory().discoveries;
  return {
    scannedCount: candidates.length,
    addedCount: added.length,
    allDiscoveries,
  };
}

/**
 * 10-Step Cross-Source Investigation Pipeline:
 * Produces a fully auditable, evidence-backed InvestigationRecord and stores it in memory.
 */
export function investigateDiscovery(
  discovery: DiscoveryItem,
  graph: IntelligenceGraphSnapshot,
  signals: SignalEngineSnapshot
): InvestigationRecord {
  const nowIso = new Date().toISOString();
  const matchedNode = discovery.entityId ? graph.nodesById.get(discovery.entityId) : undefined;
  const neighbours = matchedNode ? getEntityNeighbours(graph, matchedNode.id) : [];
  const revisions = matchedNode ? getEntityRevisions(matchedNode.id, 10) : [];

  const uniqueUrls = new Map<string, { label: string; url: string; status: string }>();
  for (const s of discovery.sources) {
    uniqueUrls.set(s.url, { label: s.label, url: s.url, status: 'Source-Reported' });
  }
  if (matchedNode) {
    for (const ref of matchedNode.evidenceRefs) {
      uniqueUrls.set(ref.url, { label: ref.label, url: ref.url, status: ref.status });
    }
  }
  for (const rel of neighbours.slice(0, 4)) {
    if (rel.node.primaryUrl && !uniqueUrls.has(rel.node.primaryUrl)) {
      uniqueUrls.set(rel.node.primaryUrl, {
        label: rel.node.name,
        url: rel.node.primaryUrl,
        status: rel.node.evidenceStatus,
      });
    }
  }

  const evidenceTrail = Array.from(uniqueUrls.values());
  const conflicts = matchedNode ? [...matchedNode.contradictions] : [];
  const unresolvedClaims = matchedNode ? [...matchedNode.missingFields] : [];
  if (evidenceTrail.length < 2) {
    unresolvedClaims.push('Only single-source or zero external URLs linked; corroboration incomplete.');
  }

  const historicalDeltaSummary =
    revisions.length > 0
      ? `Observed ${revisions.length} historical field revision(s), latest: ${revisions[0].field} changed from ${revisions[0].previousValue} to ${revisions[0].newValue}.`
      : 'No prior field revisions stored yet; current snapshot establishes the baseline.';

  const corroborationCount = evidenceTrail.length;
  const avgConfidence = clamp(
    (discovery.credibility + (matchedNode?.confidenceScore ?? discovery.credibility)) / 2 -
      conflicts.length * 10 -
      (corroborationCount < 2 ? 12 : 0)
  );

  const steps: InvestigationStep[] = [
    {
      stepNumber: 1,
      name: 'Identify Relevant Entities',
      status: matchedNode ? 'completed' : 'warning',
      finding: matchedNode
        ? `Resolved canonical entity ${matchedNode.name} (${matchedNode.type}, ${matchedNode.canonicalKey}).`
        : 'No direct graph entity match; tracked as standalone discovery record.',
    },
    {
      stepNumber: 2,
      name: 'Retrieve Related Graph Records',
      status: neighbours.length > 0 ? 'completed' : 'warning',
      finding: `Retrieved ${neighbours.length} connected graph relationship(s) across chains, investors, protocols, and news.`,
    },
    {
      stepNumber: 3,
      name: 'Corroborate Across Independent Sources',
      status: corroborationCount >= 2 ? 'completed' : 'gap',
      finding: `${corroborationCount} distinct evidence source URL(s) linked to this investigation.`,
    },
    {
      stepNumber: 4,
      name: 'Detect Conflicting Information',
      status: conflicts.length > 0 ? 'warning' : 'completed',
      finding:
        conflicts.length > 0
          ? `Detected ${conflicts.length} contradiction(s): ${conflicts.join(' · ')}`
          : 'Zero cross-source numeric/status contradictions detected.',
    },
    {
      stepNumber: 5,
      name: 'Compare Current vs Historical Data',
      status: revisions.length > 0 ? 'completed' : 'warning',
      finding: historicalDeltaSummary,
    },
    {
      stepNumber: 6,
      name: 'Evaluate Source Reliability',
      status: avgConfidence >= 70 ? 'completed' : 'warning',
      finding: `Combined reliability & freshness confidence computed at ${avgConfidence}/100 within current ${signals.marketRegime.regime} regime.`,
    },
    {
      stepNumber: 7,
      name: 'Assemble Evidence Trail',
      status: evidenceTrail.length > 0 ? 'completed' : 'gap',
      finding: `Locked ${evidenceTrail.length} clickable source citation(s) with verification tier tags.`,
    },
    {
      stepNumber: 8,
      name: 'Assign Confidence & Significance',
      status: 'completed',
      finding: `Confidence ${avgConfidence}/100 · Significance ${discovery.significance}/100 · Stage: ${discovery.stage}.`,
    },
    {
      stepNumber: 9,
      name: 'Flag Unresolved Claims',
      status: unresolvedClaims.length > 0 ? 'warning' : 'completed',
      finding:
        unresolvedClaims.length > 0
          ? `${unresolvedClaims.length} unresolved gap(s): ${unresolvedClaims.join(' · ')}`
          : 'No critical disclosure gaps flagged.',
    },
    {
      stepNumber: 10,
      name: 'Persist to Intelligence Memory',
      status: 'completed',
      finding: 'Investigation saved to local Continuous Intelligence Memory (awaiting human approval to promote).',
    },
  ];

  const record: InvestigationRecord = {
    id: `inv-${discovery.id}`,
    discoveryId: discovery.id,
    title: discovery.title,
    entityIds: matchedNode ? [matchedNode.id, ...neighbours.slice(0, 4).map((n) => n.node.id)] : [],
    steps,
    corroborationCount,
    conflicts,
    unresolvedClaims,
    historicalDeltaSummary,
    conclusion:
      `${discovery.stage}: ${discovery.summary} Backed by ${corroborationCount} source URL(s) ` +
      `(confidence ${avgConfidence}/100). ${
        conflicts.length > 0
          ? 'Contradictions require manual verification before reliance.'
          : 'Informational research finding — not investment advice.'
      }`,
    confidenceScore: avgConfidence,
    significanceScore: discovery.significance,
    evidenceTrail,
    status: 'candidate_review',
    createdAt: nowIso,
  };

  upsertInvestigation(record);
  updateDiscoveryStatus(discovery.id, 'investigated');
  return record;
}
