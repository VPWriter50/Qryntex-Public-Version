import type {
  AnomalyEvent,
  CoinMarketItem,
  DefiProtocol,
  FearGreedData,
  GlobalMarketStats,
  VcRaiseItem,
} from '../types';
import {
  getEntityNeighbours,
  type IntelligenceGraphSnapshot,
  type IntelligenceNode,
} from './intelligenceGraph';
import type { SignalEngineSnapshot } from './signalEngine';
import {
  PQC_CHAIN_PROFILES,
  buildQuboAssets,
  computeQuantumKernelMatrix,
  solveQuboPortfolioSqa,
} from './quantumEngine';
import { formatPercent, formatUsd } from '../utils/format';

export const SAVED_RESEARCH_KEY = 'qryntex:saved-research-v1';
export const ASSISTANT_HISTORY_KEY = 'qryntex:assistant-history-v1';

export interface AssistantCitation {
  label: string;
  url: string;
  sourceName: string;
  status: 'Verified' | 'Source-Reported' | 'Estimated' | 'Unavailable';
}

export interface AssistantResponsePayload {
  directAnswer: string;
  verifiedFacts: Array<{ text: string; citation?: AssistantCitation }>;
  calculatedSignals: string[];
  interpretation: string;
  missingEvidence: string[];
  confidenceScore: number;
  dataCoverageLabel: string;
  suggestedFollowUps: string[];
  referencedNodeIds: string[];
  intentMatched: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  payload?: AssistantResponsePayload;
}

export interface SavedResearchReport {
  id: string;
  title: string;
  kind: 'entity_profile' | 'assistant_brief' | 'comparison';
  markdown: string;
  summary: string;
  confidenceScore: number;
  sourcesCount: number;
  createdAt: string;
  entityIds?: string[];
}

export interface EntityComparisonResult {
  nodeA: IntelligenceNode;
  nodeB: IntelligenceNode;
  rows: Array<{ label: string; valueA: string; valueB: string }>;
  sharedNeighbours: IntelligenceNode[];
  summary: string;
  gapsNote: string;
  markdown: string;
}

export interface AssistantContext {
  graph: IntelligenceGraphSnapshot;
  signals: SignalEngineSnapshot;
  anomalies: AnomalyEvent[];
  globalStats: GlobalMarketStats | null;
  fearGreed: FearGreedData | null;
  vcRaises: VcRaiseItem[];
  coins?: CoinMarketItem[];
  protocols?: DefiProtocol[];
}

export const STARTER_PROMPTS = [
  'Which crypto narratives show the strongest multi-signal momentum right now?',
  'Which blockchain ecosystems are gaining the most activity?',
  'Which projects have credible recent funding information?',
  'What significant market, protocol, or peg anomalies are active?',
  'Compare Ethereum vs Solana across TVL, activity, and evidence.',
  'Summarize the current market regime and risk signals.',
  'Which assets form an optimal diversified risk-balanced basket right now?',
];

export function loadSavedResearch(): SavedResearchReport[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(SAVED_RESEARCH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedResearchReport[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSavedResearch(items: SavedResearchReport[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(SAVED_RESEARCH_KEY, JSON.stringify(items.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}

export function loadAssistantHistory(): AssistantMessage[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(ASSISTANT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AssistantMessage[];
    return Array.isArray(parsed) ? parsed.slice(-30) : [];
  } catch {
    return [];
  }
}

export function saveAssistantHistory(items: AssistantMessage[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(ASSISTANT_HISTORY_KEY, JSON.stringify(items.slice(-30)));
  } catch {
    // ignore storage quota errors
  }
}

function findBestNodeMatch(query: string, graph: IntelligenceGraphSnapshot): IntelligenceNode | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;

  // Prefer exact name or symbol match on richer types first
  const typePriority: Record<string, number> = {
    project: 10,
    chain: 9,
    protocol: 8,
    token: 7,
    investor: 6,
    exchange: 5,
    campaign: 4,
    funding_round: 3,
    event: 2,
    founder: 1,
    news: 0,
  };

  const candidates = graph.nodes.filter((n) => {
    const nm = n.name.toLowerCase();
    const sym = (n.symbol || '').toLowerCase();
    return nm === q || sym === q || (q.length >= 3 && (nm.includes(q) || q.includes(nm)));
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const exactA = a.name.toLowerCase() === q || (a.symbol || '').toLowerCase() === q ? 1 : 0;
    const exactB = b.name.toLowerCase() === q || (b.symbol || '').toLowerCase() === q ? 1 : 0;
    if (exactA !== exactB) return exactB - exactA;
    const pDiff = (typePriority[b.type] || 0) - (typePriority[a.type] || 0);
    if (pDiff !== 0) return pDiff;
    return b.confidenceScore - a.confidenceScore;
  });
  return candidates[0];
}

export function compareTwoEntities(
  nodeA: IntelligenceNode,
  nodeB: IntelligenceNode,
  graph: IntelligenceGraphSnapshot
): EntityComparisonResult {
  const nA = getEntityNeighbours(graph, nodeA.id);
  const nB = getEntityNeighbours(graph, nodeB.id);
  const setA = new Set(nA.map((x) => x.node.id));
  const sharedNeighbours = nB
    .filter((x) => setA.has(x.node.id))
    .map((x) => x.node)
    .filter((node, idx, arr) => arr.findIndex((i) => i.id === node.id) === idx);

  const metricKeys = Array.from(
    new Set([
      ...Object.keys(nodeA.metrics).filter((k) => !/Usd$|change7d$|priceChange24h$/.test(k)),
      ...Object.keys(nodeB.metrics).filter((k) => !/Usd$|change7d$|priceChange24h$/.test(k)),
    ])
  ).slice(0, 10);

  const rows: Array<{ label: string; valueA: string; valueB: string }> = [
    { label: 'Entity Type', valueA: nodeA.type, valueB: nodeB.type },
    { label: 'Sector / Category', valueA: nodeA.sector || '—', valueB: nodeB.sector || '—' },
    { label: 'Confidence Score', valueA: `${nodeA.confidenceScore}/100`, valueB: `${nodeB.confidenceScore}/100` },
    { label: 'Evidence Status', valueA: nodeA.evidenceStatus, valueB: nodeB.evidenceStatus },
    { label: 'Freshness', valueA: nodeA.freshnessLabel, valueB: nodeB.freshnessLabel },
    { label: 'Graph Connections', valueA: `${nA.length}`, valueB: `${nB.length}` },
    { label: 'Evidence Sources', valueA: `${nodeA.evidenceRefs.length}`, valueB: `${nodeB.evidenceRefs.length}` },
    { label: 'Missing Disclosures', valueA: `${nodeA.missingFields.length}`, valueB: `${nodeB.missingFields.length}` },
    ...metricKeys.map((k) => ({
      label: k,
      valueA: nodeA.metrics[k] !== undefined ? String(nodeA.metrics[k]) : '—',
      valueB: nodeB.metrics[k] !== undefined ? String(nodeB.metrics[k]) : '—',
    })),
  ];

  const summary =
    `${nodeA.name} (${nodeA.confidenceScore}/100 confidence, ${nA.length} graph links) vs ` +
    `${nodeB.name} (${nodeB.confidenceScore}/100 confidence, ${nB.length} graph links). ` +
    `They share ${sharedNeighbours.length} common connected entit${sharedNeighbours.length === 1 ? 'y' : 'ies'}` +
    (sharedNeighbours.length > 0
      ? ` (including ${sharedNeighbours.slice(0, 4).map((s) => s.name).join(', ')}).`
      : '.');

  const gaps: string[] = [];
  if (nodeA.missingFields.length > 0) {
    gaps.push(`${nodeA.name} missing: ${nodeA.missingFields.join(', ')}`);
  }
  if (nodeB.missingFields.length > 0) {
    gaps.push(`${nodeB.name} missing: ${nodeB.missingFields.join(', ')}`);
  }
  if (nodeA.contradictions.length > 0 || nodeB.contradictions.length > 0) {
    gaps.push(`Contradictions flagged across ${[...nodeA.contradictions, ...nodeB.contradictions].length} check(s).`);
  }
  const gapsNote =
    gaps.length > 0
      ? gaps.join(' · ')
      : 'No critical missing disclosures or contradictory metrics flagged on either entity.';

  const mdRows = rows.map((r) => `| ${r.label} | ${r.valueA} | ${r.valueB} |`).join('\n');
  const markdown = [
    `# QRYNTEX Entity Comparison: ${nodeA.name} vs ${nodeB.name}`,
    '',
    summary,
    '',
    `| Metric | ${nodeA.name} | ${nodeB.name} |`,
    `| --- | --- | --- |`,
    mdRows,
    '',
    `## Shared Graph Connections (${sharedNeighbours.length})`,
    sharedNeighbours.length > 0
      ? sharedNeighbours.map((s) => `- **${s.name}** (${s.type})`).join('\n')
      : '- No direct shared neighbours in the active graph window.',
    '',
    `## Evidence Gaps & Contradictions`,
    gapsNote,
    '',
    `*Generated strictly from QRYNTEX live intelligence graph. Informational only — not financial advice.*`,
  ].join('\n');

  return { nodeA, nodeB, rows, sharedNeighbours, summary, gapsNote, markdown };
}

export function formatAssistantBriefMarkdown(
  question: string,
  payload: AssistantResponsePayload
): string {
  const facts = payload.verifiedFacts
    .map((f) =>
      f.citation
        ? `- ${f.text} — [${f.citation.label}](${f.citation.url}) (*${f.citation.status}*)`
        : `- ${f.text}`
    )
    .join('\n');
  const sigs = payload.calculatedSignals.map((s) => `- ${s}`).join('\n');
  const missing =
    payload.missingEvidence.length > 0
      ? payload.missingEvidence.map((m) => `- ${m}`).join('\n')
      : '- None flagged for this query window.';

  return [
    `# QRYNTEX Intelligence Brief`,
    `**Query:** ${question}`,
    `**Confidence:** ${payload.confidenceScore}/100 | **Coverage:** ${payload.dataCoverageLabel}`,
    '',
    `## Direct Answer`,
    payload.directAnswer,
    '',
    `## Supporting Facts & Sources`,
    facts || '- No direct factual records matched.',
    '',
    `## Calculated Signals`,
    sigs || '- None computed.',
    '',
    `## Analytical Interpretation (AI-Synthesized Label)`,
    payload.interpretation,
    '',
    `## Missing Evidence / Limitations`,
    missing,
    '',
    `*Evidence-first output from QRYNTEX Intelligence OS ($0 deterministic retrieval engine). Not financial advice.*`,
  ].join('\n');
}

export function askIntelligenceAssistant(
  question: string,
  ctx: AssistantContext
): AssistantResponsePayload {
  const q = question.trim();
  const ql = q.toLowerCase();
  const { graph, signals, anomalies, globalStats, fearGreed, vcRaises } = ctx;

  // 1. Compare X vs Y intent
  const compareMatch = q.match(/(?:compare\s+)?([a-z0-9\s.-]{2,32}?)\s+(?:vs\.?|versus|compared to|and)\s+([a-z0-9\s.-]{2,32}?)(?:\s+(?:across|on|by|in|for)\b.*|[?.!]*)$/i);
  if (compareMatch && (/\b(compare|vs\.?|versus|compared)\b/i.test(q))) {
    const rawA = compareMatch[1].replace(/^compare\s+/i, '').trim();
    const rawB = compareMatch[2].trim();
    const nodeA = findBestNodeMatch(rawA, graph);
    const nodeB = findBestNodeMatch(rawB, graph);
    if (nodeA && nodeB && nodeA.id !== nodeB.id) {
      const cmp = compareTwoEntities(nodeA, nodeB, graph);
      return {
        intentMatched: 'entity_comparison',
        directAnswer: cmp.summary,
        verifiedFacts: [
          {
            text: `${nodeA.name}: ${nodeA.summary}`,
            citation: nodeA.evidenceRefs[0]
              ? {
                  label: nodeA.evidenceRefs[0].label,
                  url: nodeA.evidenceRefs[0].url,
                  sourceName: nodeA.evidenceRefs[0].label,
                  status: nodeA.evidenceRefs[0].status,
                }
              : undefined,
          },
          {
            text: `${nodeB.name}: ${nodeB.summary}`,
            citation: nodeB.evidenceRefs[0]
              ? {
                  label: nodeB.evidenceRefs[0].label,
                  url: nodeB.evidenceRefs[0].url,
                  sourceName: nodeB.evidenceRefs[0].label,
                  status: nodeB.evidenceRefs[0].status,
                }
              : undefined,
          },
        ],
        calculatedSignals: cmp.rows
          .slice(0, 8)
          .map((r) => `${r.label}: ${nodeA.name} = ${r.valueA} | ${nodeB.name} = ${r.valueB}`),
        interpretation: `Analytical comparison strictly reflects live graph records and curated disclosures. Use the Research Desk → Compare Matrix for the full side-by-side table and Markdown export.`,
        missingEvidence: [cmp.gapsNote],
        confidenceScore: Math.round((nodeA.confidenceScore + nodeB.confidenceScore) / 2),
        dataCoverageLabel: `${nodeA.evidenceRefs.length + nodeB.evidenceRefs.length} linked source(s) across 2 entities`,
        suggestedFollowUps: [
          `What changed recently for ${nodeA.name}?`,
          `List primary sources for ${nodeB.name}`,
          'Which ecosystems are gaining the most activity?',
        ],
        referencedNodeIds: [nodeA.id, nodeB.id],
      };
    }
  }

  // 2. Emerging narratives & momentum
  if (/\b(narrative|narratives|trend|trends|momentum|emerging|sector|sectors|rotation)\b/i.test(ql)) {
    const top = signals.narratives.slice(0, 4);
    const verifiedFacts = top.flatMap((n) =>
      n.supportingEvidence.slice(0, 1).map((e) => ({
        text: `${n.name} (${n.stage}, ${n.score}/100): ${e.label}`,
        citation: {
          label: e.source,
          url: e.url,
          sourceName: e.source,
          status: 'Source-Reported' as const,
        },
      }))
    );
    const weakest = signals.narratives.filter((n) => n.independentSourceCount < 2);
    return {
      intentMatched: 'narrative_momentum',
      directAnswer:
        top.length > 0
          ? `Top multi-signal narratives right now are ${top
              .slice(0, 3)
              .map((n) => `${n.name} (${n.score}/100 · ${n.stage})`)
              .join(', ')}. Scores blend RSS wire mentions, disclosed VC rounds, DefiLlama TVL velocity, and tracked campaigns/unlocks.`
          : 'No narrative signals computed yet — wait for live feeds to complete initial sync.',
      verifiedFacts,
      calculatedSignals: top.map(
        (n) =>
          `${n.name}: ${n.score}/100 across ${n.independentSourceCount} independent source(s) — ${n.whyTriggered}`
      ),
      interpretation:
        'High multi-signal scores indicate elevated cross-source attention and capital/TVL clustering, NOT guaranteed forward returns. Narratives corroborated by >=3 independent sources carry materially lower single-headline bias.',
      missingEvidence:
        weakest.length > 0
          ? weakest.map(
              (w) => `${w.name} currently has only ${w.independentSourceCount} independent source(s) — insufficient corroboration.`
            )
          : ['On-chain social velocity (X/Farcaster firehose) and paid derivatives funding data are intentionally excluded under $0 policy.'],
      confidenceScore:
        top.length > 0
          ? Math.round(top.reduce((s, n) => s + n.confidenceScore, 0) / top.length)
          : 40,
      dataCoverageLabel: `${signals.narratives.length} tracked narratives · ${graph.stats.totalNodes} graph nodes`,
      suggestedFollowUps: [
        'Which blockchain ecosystems are gaining the most activity?',
        'Which projects have credible recent funding information?',
        'Summarize the current market regime and risk signals.',
      ],
      referencedNodeIds: [],
    };
  }

  // 2b. Multi-Factor Diversified Risk Basket & Outlier Analysis (internal engine, public institutional framing)
  if (/\b(optimal|diversif|risk[- ]balanced|basket|portfolio|correlat|outlier|allocat|rebalanc)\b/i.test(ql)) {
    const coins = ctx.coins ?? [];
    const protocols = ctx.protocols ?? [];
    const candidates = buildQuboAssets(coins, protocols, 8);
    if (candidates.length >= 2) {
      const k = Math.min(3, candidates.length);
      const opt = solveQuboPortfolioSqa({
        assets: candidates,
        cardinalityK: k,
        riskAversionLambda: signals.marketRegime.compositeScore < 50 ? 2.0 : 1.2,
      });
      const sim = computeQuantumKernelMatrix(opt.assets);
      const picked = opt.selectedIndicesSqa.map((i) => opt.assets[i]).filter(Boolean);
      const diffLabel =
        opt.improvementVsGreedy > 0
          ? `improved objective score by ${opt.improvementVsGreedy.toFixed(4)} vs naive baseline`
          : `matched naive baseline (${opt.sqaEnergy.toFixed(4)})`;

      return {
        intentMatched: 'risk_basket_optimization',
        directAnswer:
          `Across ${opt.assets.length} liquid live assets, the multi-factor risk optimizer selected a ${k}-asset diversified research basket: ` +
          `**${picked.map((a) => a.symbol).join(', ')}** (λ=${opt.riskAversionLambda}, ${diffLabel}). ` +
          (sim.mostAnomalousSymbol
            ? `Structural outlier detected: **${sim.mostAnomalousSymbol}** exhibits the lowest average similarity against top peers.`
            : ''),
        verifiedFacts: picked.map((a) => ({
          text: `${a.symbol} (${a.name}): ${a.sourceType === 'coin' ? `Spot ${formatUsd(a.priceUsd)}` : `TVL ${formatUsd(a.priceUsd, true)}`} · Liquidity score ${Math.round(a.liquidityScore * 100)}/100 · Dispersion proxy ${a.volatilityProxy.toFixed(2)}.`,
        })),
        calculatedSignals: [
          `Optimized Objective Score: ${opt.sqaEnergy.toFixed(4)} (Exact benchmark: ${opt.exactGroundEnergy.toFixed(4)}, gap ${Math.max(0, opt.optimalityGap).toFixed(4)}).`,
          sim.mostCorrelatedPair
            ? `Closest structural pair: ${sim.mostCorrelatedPair.a} ↔ ${sim.mostCorrelatedPair.b} (${(sim.mostCorrelatedPair.fidelity * 100).toFixed(1)}% similarity).`
            : 'Insufficient assets for pairwise similarity ranking.',
          `Active macro regime tilt: ${signals.marketRegime.regime} (${signals.marketRegime.compositeScore}/100) adjusted risk aversion to λ=${opt.riskAversionLambda}.`,
        ],
        interpretation:
          'Lower-correlation diversification reduces single-asset dispersion during rotating or defensive regimes. Open **Scenario & Quality** to adjust basket size (k) and risk aversion (λ) interactively.',
        missingEvidence: [
          'Uses trailing 24h/7d public market proxies rather than long-horizon realized covariance matrices; research analysis only — never financial advice.',
        ],
        confidenceScore: 80,
        dataCoverageLabel: `${opt.assets.length} live liquid asset proxies · Multi-factor optimizer`,
        suggestedFollowUps: [
          'What significant market, protocol, or peg anomalies are active?',
          'Summarize the current market regime and risk signals.',
          'Which crypto narratives show the strongest multi-signal momentum right now?',
        ],
        referencedNodeIds: [],
      };
    }
  }

  // 2c. Chain Cryptographic Architecture & Key-Exposure Readiness (clean public framing)
  if (/\b(key exposure|signature scheme|cryptograph|wallet security|ed25519|ecdsa|schnorr|bls|upgradeability)\b/i.test(ql)) {
    const sorted = [...PQC_CHAIN_PROFILES].sort((a, b) => b.readinessScore - a.readinessScore);
    const avg = Math.round(sorted.reduce((s, p) => s + p.readinessScore, 0) / sorted.length);
    const exposed = sorted.filter((p) => p.shorExposure.startsWith('Exposed'));
    return {
      intentMatched: 'chain_cryptography_readiness',
      directAnswer:
        `Across ${sorted.length} tracked blockchains, average cryptographic upgradeability & key-resilience readiness is ${avg}/100. ` +
        `Highest modular flexibility: ${sorted[0].chain} (${sorted[0].readinessScore}/100, ${sorted[0].pqcRoadmapStatus}). ` +
        `Networks whose address model directly exposes raw public keys: ${exposed.map((e) => e.chain).join(', ') || 'None directly flagged'}.`,
      verifiedFacts: sorted.slice(0, 5).map((p) => ({
        text: `${p.chain} (${p.symbol}): ${p.signatureScheme} · Hash: ${p.hashScheme} · Readiness ${p.readinessScore}/100 (${p.pqcRoadmapStatus}).`,
        citation: {
          label: `${p.chain} Docs`,
          url: p.referenceUrl,
          sourceName: p.chain,
          status: 'Source-Reported',
        },
      })),
      calculatedSignals: [
        `Smart-account abstraction (ERC-4337/EIP-7702) and multi-scheme authenticators currently offer the most modular wallet upgrade paths.`,
        `Addresses that hash or delay public-key reveal limit passive on-chain key exposure prior to first spend.`,
      ],
      interpretation:
        'Chain security posture depends on both signature agility and wallet-level key hygiene (avoiding unnecessary address reuse and verifying official multisig/hardware standards).',
      missingEvidence: [
        'Protocol hard-fork timelines for next-generation validator signature schemes remain subject to governance consensus.',
      ],
      confidenceScore: 84,
      dataCoverageLabel: `${sorted.length} major network cryptography profiles`,
      suggestedFollowUps: [
        'Compare Ethereum vs Solana across TVL, activity, and evidence.',
        'What significant market, protocol, or peg anomalies are active?',
        'Which assets form an optimal diversified risk-balanced basket right now?',
      ],
      referencedNodeIds: [],
    };
  }

  // 3. Ecosystems gaining activity
  if (/\b(ecosystem|ecosystems|chain|chains|blockchain|l1|l2|network|networks)\b/i.test(ql) && !/\bcompare\b/i.test(ql)) {
    const topEco = signals.ecosystemMomentum.slice(0, 5);
    return {
      intentMatched: 'ecosystem_activity',
      directAnswer:
        topEco.length > 0
          ? `Highest-scoring ecosystems by QRYNTEX's transparent momentum model are ${topEco
              .slice(0, 3)
              .map((e) => `${e.chain} (${e.score}/100 · ${formatUsd(e.tvlUsd, true)} TVL)`)
              .join(', ')}.`
          : 'Ecosystem TVL data has not loaded yet.',
      verifiedFacts: topEco.map((e) => ({
        text: `${e.chain}: ${formatUsd(e.tvlUsd, true)} TVL · ${e.protocolCount} top protocols tracked (${formatPercent(
          e.avgChange7d
        )} avg 7d Δ) · ${e.activeCampaigns} campaigns · ${e.recentRounds} recent VC rounds.`,
        citation: {
          label: 'DefiLlama Chain TVL',
          url: 'https://defillama.com/chains',
          sourceName: 'DefiLlama',
          status: 'Source-Reported',
        },
      })),
      calculatedSignals: topEco.map(
        (e) =>
          `${e.chain} Score Breakdown: Depth ${e.components.tvlDepth}/35 + Velocity ${e.components.tvlVelocity}/25 + Breadth ${e.components.activityBreadth}/25 + Funding ${e.components.fundingInterest}/15 = ${e.score}/100.`
      ),
      interpretation:
        'Large base chains naturally dominate TVL Depth; examine the Velocity (7d TVL Δ) and Funding sub-scores to spot smaller ecosystems experiencing relative expansion.',
      missingEvidence: [
        'Daily active addresses and sequencer revenue per chain require third-party RPC/indexer credits not enabled in keyless $0 mode.',
      ],
      confidenceScore: 84,
      dataCoverageLabel: `${signals.ecosystemMomentum.length} ecosystems scored from live DefiLlama + QRYNTEX registers`,
      suggestedFollowUps: [
        'Compare Ethereum vs Solana across TVL, activity, and evidence.',
        'Which crypto narratives show the strongest multi-signal momentum right now?',
        'What significant market, protocol, or peg anomalies are active?',
      ],
      referencedNodeIds: topEco
        .map((e) => `chain:${e.chain.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`)
        .filter((id) => graph.nodesById.has(id)),
    };
  }

  // 4. Funding & VC credibility
  if (/\b(fund|funding|raise|raises|vc|vcs|investor|investors|round|rounds|capital|backed)\b/i.test(ql)) {
    const credible = vcRaises
      .filter((r) => (r.amount || 0) > 0 && r.leadInvestors.length > 0 && Boolean(r.sourceUrl))
      .sort((a, b) => (b.date || 0) - (a.date || 0))
      .slice(0, 6);
    const undisclosedCount = vcRaises.filter((r) => r.amount === null).length;
    const totalDisclosed = credible.reduce((s, r) => s + (r.amount || 0), 0);

    return {
      intentMatched: 'funding_intelligence',
      directAnswer:
        credible.length > 0
          ? `Found ${credible.length} top verifiable recent rounds totaling $${totalDisclosed.toFixed(
              1
            )}M with disclosed amounts, named lead investors, and primary source URLs (out of ${vcRaises.length} tracked rounds).`
          : 'No fully disclosed funding rounds are loaded in the current session.',
      verifiedFacts: credible.map((r) => ({
        text: `${r.name} — ${r.round}: $${r.amount}M led by ${r.leadInvestors.join(', ')} (${r.category}).`,
        citation: r.sourceUrl
          ? {
              label: r.source || 'Primary Disclosure',
              url: r.sourceUrl,
              sourceName: r.source || 'Fundraising Feed',
              status: 'Source-Reported',
            }
          : undefined,
      })),
      calculatedSignals: [
        `Disclosure completeness: ${vcRaises.length - undisclosedCount}/${vcRaises.length} rounds disclose dollar amount.`,
        `Graph investor linkages: ${graph.stats.byType['investor'] || 0} investor nodes and ${
          graph.stats.byType['funding_round'] || 0
        } round nodes mapped.`,
      ],
      interpretation:
        'Rounds backed by cited disclosures and named institutional leads carry stronger provenance than rumour-stage or undisclosed raises. Verify whether token warrants or equity rights apply before valuing protocols.',
      missingEvidence:
        undisclosedCount > 0
          ? [`${undisclosedCount} tracked round(s) omit raise amounts or valuations; flagged as incomplete in the Research Desk Review Queue.`]
          : [],
      confidenceScore: credible.length > 0 ? 83 : 45,
      dataCoverageLabel: `${vcRaises.length} rounds inspected · ${credible.length} fully disclosed with URLs`,
      suggestedFollowUps: [
        'Which crypto narratives show the strongest multi-signal momentum right now?',
        'Which blockchain ecosystems are gaining the most activity?',
        'What significant market, protocol, or peg anomalies are active?',
      ],
      referencedNodeIds: credible
        .map((r) => `round:${r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${r.round.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`)
        .filter((id) => graph.nodesById.has(id)),
    };
  }

  // 5. Anomalies, risks & significant changes
  if (/\b(anomal|alert|risk|depeg|spread|dispersion|change|changes|significant|exploit|hack|security|issue)\b/i.test(ql)) {
    const topAlerts = signals.alerts.slice(0, 6);
    const contradictionNodes = graph.nodes.filter((n) => n.contradictions.length > 0).slice(0, 4);
    return {
      intentMatched: 'anomaly_and_changes',
      directAnswer:
        anomalies.length > 0 || topAlerts.length > 0
          ? `Monitoring ${anomalies.length} active telemetry anomaly event(s), ${topAlerts.length} signal engine alert(s), and ${graph.stats.nodesWithContradictions} entity node(s) with cross-source contradictions.`
          : 'No active anomalies or cross-source contradictions triggered in the current refresh window.',
      verifiedFacts: [
        ...anomalies.slice(0, 4).map((a) => ({
          text: `[${a.severity.toUpperCase()}] ${a.entity}: ${a.summary}`,
          citation: a.sourceUrl
            ? {
                label: a.sourceName,
                url: a.sourceUrl,
                sourceName: a.sourceName,
                status: 'Source-Reported' as const,
              }
            : undefined,
        })),
        ...contradictionNodes.map((n) => ({
          text: `Contradiction on ${n.name}: ${n.contradictions[0]}`,
          citation: n.evidenceRefs[0]
            ? {
                label: n.evidenceRefs[0].label,
                url: n.evidenceRefs[0].url,
                sourceName: n.evidenceRefs[0].label,
                status: 'Source-Reported' as const,
              }
            : undefined,
        })),
      ],
      calculatedSignals: topAlerts.map((al) => `[${al.category}] ${al.title} — ${al.whyGenerated}`),
      interpretation:
        'Anomalies highlight structural deviations (stablecoin peg drift >=0.75%, cross-venue spot spreads >=35 bps, TVL swings >=15%, or FDV discrepancies). Treat them as research prompts to verify directly on block explorers before taking action.',
      missingEvidence: [
        `${graph.stats.nodesWithMissingEvidence} graph entities still have incomplete disclosures (e.g., undisclosed team, audit, or valuation). Inspect the Research Desk Review Queue.`,
      ],
      confidenceScore: 86,
      dataCoverageLabel: `${anomalies.length} telemetry anomalies · ${topAlerts.length} signal alerts`,
      suggestedFollowUps: [
        'Summarize the current market regime and risk signals.',
        'Which crypto narratives show the strongest multi-signal momentum right now?',
        'Which projects have credible recent funding information?',
      ],
      referencedNodeIds: contradictionNodes.map((n) => n.id),
    };
  }

  // 6. Market Regime / Macro overview
  if (/\b(regime|market|macro|sentiment|fear|greed|overview|summary|dominance|today|now)\b/i.test(ql)) {
    const r = signals.marketRegime;
    return {
      intentMatched: 'market_regime',
      directAnswer: `Current market regime is classified as **${r.regime}** (Composite Score: ${r.compositeScore}/100). ${r.summary}`,
      verifiedFacts: r.signals.map((s) => ({
        text: `${s.label}: ${s.value} (${s.contribution} signal contribution)`,
        citation: {
          label: s.source,
          url:
            s.source === 'Alternative.me'
              ? 'https://alternative.me/crypto/fear-and-greed-index/'
              : s.source.includes('DefiLlama')
              ? 'https://defillama.com/stablecoins'
              : 'https://www.coingecko.com',
          sourceName: s.source,
          status: 'Source-Reported',
        },
      })),
      calculatedSignals: [
        `Formula: ${r.formulaNote}`,
        globalStats
          ? `Spot Market Cap: ${formatUsd(globalStats.totalMarketCapUsd, true)} | 24h Volume: ${formatUsd(
              globalStats.totalVolume24hUsd,
              true
            )}`
          : 'Global market stats currently loading.',
        fearGreed ? `Sentiment Index: ${fearGreed.value}/100 (${fearGreed.classification})` : 'Sentiment loading.',
      ],
      interpretation:
        'Regime classifications summarize trailing spot breadth, sentiment, turnover, and peg stability. They are descriptive state labels rather than directional price predictions.',
      missingEvidence: [r.limitations],
      confidenceScore: 87,
      dataCoverageLabel: `${r.signals.filter((s) => s.value !== 'Unavailable').length}/6 regime indicators live`,
      suggestedFollowUps: [
        'Which crypto narratives show the strongest multi-signal momentum right now?',
        'What significant market, protocol, or peg anomalies are active?',
        'Which blockchain ecosystems are gaining the most activity?',
      ],
      referencedNodeIds: [],
    };
  }

  // 7. Specific entity lookup ("what changed in X", "sources for X", or keyword match)
  const cleanedTokens = q
    .replace(/\b(what|changed|in|last|days|30|sources|supporting|for|tell|me|about|summarize|show|profile|of|the|is|are|latest|news|data|evidence|on|project|protocol|token)\b/gi, ' ')
    .replace(/[?.!,]/g, '')
    .trim();
  const matchedNode = findBestNodeMatch(cleanedTokens || q, graph);

  if (matchedNode) {
    const neighbours = getEntityNeighbours(graph, matchedNode.id);
    const metricSummary = Object.entries(matchedNode.metrics)
      .filter(([k]) => !/Usd$|change7d$|priceChange24h$/.test(k))
      .slice(0, 8)
      .map(([k, v]) => `${k}: ${v}`);

    return {
      intentMatched: 'entity_deep_dive',
      directAnswer: `${matchedNode.name}${matchedNode.symbol ? ` (${matchedNode.symbol})` : ''} [${matchedNode.type}] — ${matchedNode.summary} Confidence: ${matchedNode.confidenceScore}/100 (${matchedNode.evidenceStatus}).`,
      verifiedFacts: matchedNode.evidenceRefs.map((ref) => ({
        text: `${ref.label} (${ref.sourceType.replace('_', ' ')} · observed ${ref.observedAt})`,
        citation: {
          label: ref.label,
          url: ref.url,
          sourceName: ref.label,
          status: ref.status,
        },
      })),
      calculatedSignals: [
        ...metricSummary,
        `Connected Graph Entities: ${neighbours.length} (${neighbours
          .slice(0, 5)
          .map((n) => `${n.edge.label} → ${n.node.name}`)
          .join('; ') || 'none'})`,
        ...matchedNode.timeline.slice(0, 4).map((t) => `Timeline [${t.date}]: ${t.label} (${t.sourceLabel})`),
      ],
      interpretation:
        matchedNode.contradictions.length > 0
          ? `Caution: ${matchedNode.contradictions.join(' ')} Verify live contract/market state before relying on legacy disclosures.`
          : `Entity record consolidates ${matchedNode.sourceModules.join(', ')} module(s) with ${matchedNode.evidenceRefs.length} primary reference(s). No cross-source contradictions detected.`,
      missingEvidence:
        matchedNode.missingFields.length > 0
          ? matchedNode.missingFields
          : ['No critical disclosure gaps flagged for this entity.'],
      confidenceScore: matchedNode.confidenceScore,
      dataCoverageLabel: `${matchedNode.evidenceRefs.length} source(s) · ${neighbours.length} link(s) · ${matchedNode.timeline.length} timeline event(s)`,
      suggestedFollowUps: [
        `Compare ${matchedNode.name} vs Ethereum`,
        'Which crypto narratives show the strongest multi-signal momentum right now?',
        'What significant market, protocol, or peg anomalies are active?',
      ],
      referencedNodeIds: [matchedNode.id, ...neighbours.slice(0, 4).map((n) => n.node.id)],
    };
  }

  // 8. Honest fallback when no strong match exists
  return {
    intentMatched: 'no_match_fallback',
    directAnswer: `No exact entity matched "${q}" inside the ${graph.stats.totalNodes} indexed nodes right now. Try asking about a specific chain (Ethereum, Solana, Base), protocol (Aave, Uniswap, Lido), narrative, ecosystem momentum, funding rounds, or active anomalies.`,
    verifiedFacts: [],
    calculatedSignals: [
      `Active Intelligence Graph: ${graph.stats.totalNodes} entities, ${graph.stats.totalEdges} relationships, ${graph.stats.duplicatesMerged} duplicates merged.`,
      `Avg Graph Confidence: ${graph.stats.avgConfidence}/100.`,
    ],
    interpretation:
      'To prevent hallucinations, the QRYNTEX Intelligence Assistant refuses to fabricate figures when no matching evidence exists in the live dataset.',
    missingEvidence: [`No live or curated record matched query term: "${q}".`],
    confidenceScore: 30,
    dataCoverageLabel: `${graph.stats.totalNodes} indexed entities searched`,
    suggestedFollowUps: STARTER_PROMPTS.slice(0, 3),
    referencedNodeIds: [],
  };
}
