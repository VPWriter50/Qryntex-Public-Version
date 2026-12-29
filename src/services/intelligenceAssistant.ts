import type {
  AnomalyEvent,
  ChainTvlItem,
  CoinMarketItem,
  CryptoNewsItem,
  DefiProtocol,
  DefiYieldPool,
  DexOverviewItem,
  FearGreedData,
  GlobalMarketStats,
  RwaAssetItem,
  StablecoinAsset,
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
  stablecoins?: StablecoinAsset[];
  chainTvls?: ChainTvlItem[];
  dexOverview?: DexOverviewItem[];
  cryptoNews?: CryptoNewsItem[];
  yields?: DefiYieldPool[];
  rwaAssets?: RwaAssetItem[];
}

export const STARTER_PROMPTS = [
  'Which crypto narratives show the strongest multi-signal momentum right now?',
  'Which DeFi pools offer the highest risk-adjusted yields today?',
  'Check stablecoin pegs, supply leaders, and any active drift.',
  'What are today’s top gainers, losers, and BTC/ETH/SOL prices?',
  'Which DEXs lead 24h trading volume right now?',
  'Compare Ethereum vs Solana across TVL, activity, and evidence.',
  'Which assets form an optimal diversified risk-balanced basket right now?',
  'Summarize today’s breaking crypto news and active anomalies.',
];

export function buildLiveAssistantContextSnapshot(ctx: AssistantContext): Record<string, unknown> {
  const coins = (ctx.coins ?? []).slice(0, 15).map((c) => ({
    symbol: c.symbol.toUpperCase(),
    name: c.name,
    priceUsd: c.current_price,
    change24hPct: Number((c.price_change_percentage_24h ?? 0).toFixed(2)),
    marketCapUsd: c.market_cap,
    volume24hUsd: c.total_volume,
  }));
  const protocols = (ctx.protocols ?? []).slice(0, 15).map((p) => ({
    name: p.name,
    category: p.category,
    tvlUsd: Math.round(p.tvl),
    change7dPct: p.change_7d != null ? Number(p.change_7d.toFixed(2)) : null,
    chains: (p.chains || []).slice(0, 5),
  }));
  const chains = (ctx.chainTvls ?? []).slice(0, 12).map((ch) => ({
    name: ch.name,
    tvlUsd: Math.round(ch.tvl),
  }));
  const stablecoins = (ctx.stablecoins ?? []).slice(0, 10).map((s) => ({
    symbol: s.symbol,
    name: s.name,
    priceUsd: s.price,
    supplyUsd: Math.round(s.circulatingUsd || 0),
    pegDeviationPct:
      s.price !== null && s.price !== undefined
        ? Number((Math.abs(s.price - 1) * 100).toFixed(3))
        : null,
  }));
  const dexs = (ctx.dexOverview ?? []).slice(0, 10).map((d) => ({
    name: d.displayName || d.name,
    total24hUsd: d.total24h,
    change1dPct: d.change_1d,
    chains: (d.chains || []).slice(0, 4),
  }));
  const yields = [...(ctx.yields ?? [])]
    .filter((y) => (y.tvlUsd || 0) >= 5_000_000 && (y.apy || 0) > 0 && (y.apy || 0) < 250)
    .sort((a, b) => (b.apy || 0) - (a.apy || 0))
    .slice(0, 10)
    .map((y) => ({
      project: y.project,
      chain: y.chain,
      symbol: y.symbol,
      apyPct: Number((y.apy || 0).toFixed(2)),
      tvlUsd: Math.round(y.tvlUsd || 0),
      stablecoin: Boolean(y.stablecoin),
    }));
  const raises = (ctx.vcRaises ?? [])
    .filter((r) => (r.amount || 0) > 0)
    .slice(0, 8)
    .map((r) => ({
      name: r.name,
      round: r.round,
      amountMillionUsd: r.amount,
      leadInvestors: r.leadInvestors,
      category: r.category,
      sourceUrl: r.sourceUrl,
    }));
  const news = (ctx.cryptoNews ?? []).slice(0, 8).map((n) => ({
    title: n.title,
    source: n.source,
    url: n.url,
  }));
  const rwa = (ctx.rwaAssets ?? []).slice(0, 8).map((a) => ({
    name: a.name,
    ticker: a.tokenTicker,
    issuer: a.issuer,
    assetClass: a.assetClass,
    chains: a.chains,
    tvlUsd: a.tvlUsd,
    apyLabel: a.apyLabel,
  }));

  return {
    asOf: new Date().toISOString(),
    marketRegime: {
      label: ctx.signals.marketRegime.regime,
      compositeScore: ctx.signals.marketRegime.compositeScore,
      summary: ctx.signals.marketRegime.summary,
    },
    globalStats: ctx.globalStats
      ? {
          totalMarketCapUsd: ctx.globalStats.totalMarketCapUsd,
          totalVolume24hUsd: ctx.globalStats.totalVolume24hUsd,
          btcDominancePct: ctx.globalStats.btcDominance,
          marketCapChange24hPct: ctx.globalStats.marketCapChange24h,
        }
      : null,
    fearGreed: ctx.fearGreed
      ? { value: ctx.fearGreed.value, classification: ctx.fearGreed.classification }
      : null,
    topCoins: coins,
    topProtocols: protocols,
    topChains: chains,
    stablecoins,
    topDexs: dexs,
    topYieldPools: yields,
    topNarratives: ctx.signals.narratives.slice(0, 6).map((n) => ({
      name: n.name,
      score: n.score,
      stage: n.stage,
      independentSourceCount: n.independentSourceCount,
    })),
    activeAnomalies: ctx.anomalies.slice(0, 6).map((a) => ({
      severity: a.severity,
      entity: a.entity,
      summary: a.summary,
      sourceName: a.sourceName,
      sourceUrl: a.sourceUrl,
    })),
    recentRaises: raises,
    latestNews: news,
    rwaAssets: rwa,
    graphStats: ctx.graph.stats,
  };
}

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

  // 2d. Live DeFi Yields & APY opportunities
  if (/\b(yield|yields|apy|apr|farm|farming|staking|lending|lend|borrow|earn)\b/i.test(ql)) {
    const pools = [...(ctx.yields ?? [])]
      .filter((y) => (y.tvlUsd || 0) >= 1_000_000 && (y.apy || 0) > 0 && (y.apy || 0) < 300)
      .sort((a, b) => (b.tvlUsd || 0) - (a.tvlUsd || 0))
      .slice(0, 6);
    if (pools.length > 0) {
      const bestApy = [...pools].sort((a, b) => (b.apy || 0) - (a.apy || 0))[0];
      const stablePools = pools.filter((p) => p.stablecoin);
      return {
        intentMatched: 'yield_opportunities',
        directAnswer:
          `Tracking ${ctx.yields?.length || 0} live DeFi yield pools. Among top liquid pools (>= $1M TVL), highest APY is **${bestApy.project} ${bestApy.symbol}** on ${bestApy.chain} at **${bestApy.apy.toFixed(2)}% APY** (${formatUsd(bestApy.tvlUsd, true)} TVL).`,
        verifiedFacts: pools.map((y) => ({
          text: `${y.project} — ${y.symbol} (${y.chain}): ${y.apy.toFixed(2)}% APY · ${formatUsd(y.tvlUsd, true)} TVL${y.stablecoin ? ' · Stablecoin' : ''}.`,
          citation: {
            label: 'DefiLlama Yields',
            url: 'https://defillama.com/yields',
            sourceName: 'DefiLlama',
            status: 'Source-Reported',
          },
        })),
        calculatedSignals: [
          `Liquid stablecoin pools in top cohort: ${stablePools.length}/${pools.length}.`,
          `Average APY across featured high-TVL pools: ${(pools.reduce((s, p) => s + p.apy, 0) / pools.length).toFixed(2)}%.`,
        ],
        interpretation:
          'High TVL pools typically carry deeper liquidity and lower exit slippage than ultra-high APY incentive farms. Always inspect smart-contract audits and impermanent loss before allocating.',
        missingEvidence: [
          'Reward-token emission decay and protocol governance changes can alter net realized APY rapidly.',
        ],
        confidenceScore: 86,
        dataCoverageLabel: `${ctx.yields?.length || 0} live yield pools indexed`,
        suggestedFollowUps: [
          'Check stablecoin pegs, supply leaders, and any active drift.',
          'Which DEXs lead 24h trading volume right now?',
          'Which assets form an optimal diversified risk-balanced basket right now?',
        ],
        referencedNodeIds: [],
      };
    }
  }

  // 2e. Stablecoin Pegs & Supply Leaders
  if (/\b(stablecoin|stablecoins|usdt|usdc|dai|usde|pyusd|peg|depeg|tether|circle)\b/i.test(ql)) {
    const stables = [...(ctx.stablecoins ?? [])]
      .sort((a, b) => (b.circulatingUsd || 0) - (a.circulatingUsd || 0))
      .slice(0, 6);
    if (stables.length > 0) {
      const totalSupply = (ctx.stablecoins ?? []).reduce((s, x) => s + (x.circulatingUsd || 0), 0);
      const drifting = (ctx.stablecoins ?? []).filter(
        (s) => s.price !== null && s.price !== undefined && Math.abs(s.price - 1) >= 0.004
      );
      return {
        intentMatched: 'stablecoin_peg_supply',
        directAnswer:
          `Tracked stablecoin supply stands at **${formatUsd(totalSupply, true)}** across ${ctx.stablecoins?.length || 0} assets led by ${stables[0].symbol} (${formatUsd(stables[0].circulatingUsd, true)}). ` +
          (drifting.length > 0
            ? `Active peg drift (>=0.4%): ${drifting.slice(0, 3).map((d) => `${d.symbol} at $${(d.price ?? 1).toFixed(4)}`).join(', ')}.`
            : 'All major tracked stablecoins are currently holding tightly near their $1.00 peg.'),
        verifiedFacts: stables.map((s) => ({
          text: `${s.name} (${s.symbol}): ${formatUsd(s.circulatingUsd, true)} supply · Price $${(s.price ?? 1).toFixed(4)} (${(Math.abs((s.price ?? 1) - 1) * 100).toFixed(2)}% off $1).`,
          citation: {
            label: 'DefiLlama Stablecoins',
            url: 'https://defillama.com/stablecoins',
            sourceName: 'DefiLlama',
            status: 'Source-Reported',
          },
        })),
        calculatedSignals: [
          `Top-2 dominance (${stables.slice(0, 2).map((s) => s.symbol).join(' + ')}): ${totalSupply > 0 ? (((stables[0].circulatingUsd + (stables[1]?.circulatingUsd || 0)) / totalSupply) * 100).toFixed(1) : '0'}%.`,
          `Drifting assets (>=0.4% from $1.00): ${drifting.length}.`,
        ],
        interpretation:
          'Stablecoin supply expansion typically reflects fresh on-chain dry powder and liquidity velocity, while sustained secondary-market peg discounts warrant checking redemption queues and reserve attestations.',
        missingEvidence: [
          'Real-time bank reserve attestations update monthly or quarterly per issuer disclosures.',
        ],
        confidenceScore: 88,
        dataCoverageLabel: `${ctx.stablecoins?.length || 0} live stablecoins monitored`,
        suggestedFollowUps: [
          'Which DeFi pools offer the highest risk-adjusted yields today?',
          'What significant market, protocol, or peg anomalies are active?',
          'Summarize the current market regime and risk signals.',
        ],
        referencedNodeIds: [],
      };
    }
  }

  // 2f. DEX 24h Volume Leaderboard
  if (/\b(dex|dexs|dexes|swap volume|trading volume|uniswap|raydium|jupiter|hyperliquid|pancake)\b/i.test(ql)) {
    const dexs = [...(ctx.dexOverview ?? [])]
      .filter((d) => (d.total24h || 0) > 0)
      .sort((a, b) => (b.total24h || 0) - (a.total24h || 0))
      .slice(0, 6);
    if (dexs.length > 0) {
      const total24h = dexs.reduce((s, d) => s + (d.total24h || 0), 0);
      return {
        intentMatched: 'dex_volume_leaderboard',
        directAnswer:
          `Leading decentralized venues over 24h are **${dexs.slice(0, 3).map((d) => `${d.displayName || d.name} (${formatUsd(d.total24h || 0, true)})`).join(', ')}**. Combined 24h turnover among top-6 DEXs: **${formatUsd(total24h, true)}**.`,
        verifiedFacts: dexs.map((d) => ({
          text: `${d.displayName || d.name}: ${formatUsd(d.total24h || 0, true)} (24h)${d.chains?.length ? ` · ${d.chains.slice(0, 3).join(', ')}` : ''}${d.change_1d !== null && d.change_1d !== undefined ? ` · ${formatPercent(d.change_1d)} 1d Δ` : ''}.`,
          citation: {
            label: 'DefiLlama DEXs',
            url: d.url || 'https://defillama.com/dexs',
            sourceName: 'DefiLlama',
            status: 'Source-Reported',
          },
        })),
        calculatedSignals: [
          `Leader share inside top-6: ${total24h > 0 ? (((dexs[0].total24h || 0) / total24h) * 100).toFixed(1) : '0'}% (${dexs[0].displayName || dexs[0].name}).`,
        ],
        interpretation:
          'DEX turnover concentration reveals where active retail and MEV/arbitrage order flow is settling. Compare volume alongside TVL efficiency inside DeFi, Yields & RWA.',
        missingEvidence: [
          'Wash-trading filters rely on DefiLlama venue attribution and may lag newly launched perps venues.',
        ],
        confidenceScore: 87,
        dataCoverageLabel: `${ctx.dexOverview?.length || 0} live DEX venues tracked`,
        suggestedFollowUps: [
          'Which blockchain ecosystems are gaining the most activity?',
          'Which DeFi pools offer the highest risk-adjusted yields today?',
          'What are today’s top gainers, losers, and BTC/ETH/SOL prices?',
        ],
        referencedNodeIds: [],
      };
    }
  }

  // 2g. Token Prices, Top Gainers & Losers
  if (/\b(gainer|gainers|loser|losers|pump|dump|top coin|best performing|worst performing|price of|how much is|prices|btc price|eth price|sol price|spot)\b/i.test(ql)) {
    const coins = (ctx.coins ?? []).filter((c) => typeof c.current_price === 'number' && c.current_price > 0);
    if (coins.length > 0) {
      const majSymbols = ['btc', 'eth', 'sol', 'bnb', 'xrp'];
      const majors = majSymbols
        .map((s) => coins.find((c) => c.symbol.toLowerCase() === s))
        .filter((c): c is CoinMarketItem => Boolean(c));
      const sorted = [...coins].sort(
        (a, b) => (b.price_change_percentage_24h || 0) - (a.price_change_percentage_24h || 0)
      );
      const gainers = sorted.slice(0, 3);
      const losers = sorted.slice(-3).reverse();
      return {
        intentMatched: 'token_movers_and_prices',
        directAnswer:
          `Live spot majors: ${majors.slice(0, 4).map((m) => `**${m.symbol.toUpperCase()} ${formatUsd(m.current_price)}** (${formatPercent(m.price_change_percentage_24h || 0)})`).join(' · ')}. ` +
          `24h top gainer: **${gainers[0].symbol.toUpperCase()}** (${formatPercent(gainers[0].price_change_percentage_24h || 0)}). Weakest mover: **${losers[0].symbol.toUpperCase()}** (${formatPercent(losers[0].price_change_percentage_24h || 0)}).`,
        verifiedFacts: [
          ...majors.map((m) => ({
            text: `${m.name} (${m.symbol.toUpperCase()}): ${formatUsd(m.current_price)} · 24h ${formatPercent(m.price_change_percentage_24h || 0)} · Mcap ${formatUsd(m.market_cap, true)} · Vol ${formatUsd(m.total_volume, true)}.`,
            citation: {
              label: 'CoinGecko / Spot Feeds',
              url: `https://www.coingecko.com/en/coins/${m.id}`,
              sourceName: 'CoinGecko',
              status: 'Source-Reported' as const,
            },
          })),
        ],
        calculatedSignals: [
          `Top 3 Gainers (24h): ${gainers.map((g) => `${g.symbol.toUpperCase()} ${formatPercent(g.price_change_percentage_24h || 0)}`).join(', ')}.`,
          `Top 3 Laggards (24h): ${losers.map((l) => `${l.symbol.toUpperCase()} ${formatPercent(l.price_change_percentage_24h || 0)}`).join(', ')}.`,
          `Positive 24h breadth in tracked list: ${Math.round((coins.filter((c) => (c.price_change_percentage_24h || 0) >= 0).length / coins.length) * 100)}%.`,
        ],
        interpretation:
          'Breadth across top spot assets helps separate isolated token catalysts from broad macro risk-on or risk-off rotation.',
        missingEvidence: [
          'Intraday tick-level order book spreads live inside Market & Pulse → Spot Terminal.',
        ],
        confidenceScore: 89,
        dataCoverageLabel: `${coins.length} live spot assets tracked`,
        suggestedFollowUps: [
          'Which assets form an optimal diversified risk-balanced basket right now?',
          'Summarize the current market regime and risk signals.',
          'Which DEXs lead 24h trading volume right now?',
        ],
        referencedNodeIds: [],
      };
    }
  }

  // 2h. Latest Crypto News Headlines
  if (/\b(news|headline|headlines|breaking|happening|story|stories|today in crypto)\b/i.test(ql)) {
    const items = (ctx.cryptoNews ?? []).slice(0, 6);
    if (items.length > 0) {
      return {
        intentMatched: 'latest_crypto_news',
        directAnswer:
          `Latest aggregated headlines across ${new Set(items.map((i) => i.source)).size} live wire source(s): leading with **"${items[0].title}"** (${items[0].source}).`,
        verifiedFacts: items.map((n) => ({
          text: `${n.title} (${n.source})`,
          citation: {
            label: n.source,
            url: n.url,
            sourceName: n.source,
            status: 'Source-Reported',
          },
        })),
        calculatedSignals: [
          `Active market regime alongside wire flow: ${signals.marketRegime.regime} (${signals.marketRegime.compositeScore}/100).`,
          `Active anomaly count: ${anomalies.length}.`,
        ],
        interpretation:
          'Always cross-check breaking headlines across at least two independent publications or primary protocol announcements before acting.',
        missingEvidence: [
          'Social-only rumors from unverified accounts are excluded from QRYNTEX RSS intelligence wires.',
        ],
        confidenceScore: 85,
        dataCoverageLabel: `${ctx.cryptoNews?.length || 0} live news items indexed`,
        suggestedFollowUps: [
          'Which crypto narratives show the strongest multi-signal momentum right now?',
          'What significant market, protocol, or peg anomalies are active?',
          'Which projects have credible recent funding information?',
        ],
        referencedNodeIds: [],
      };
    }
  }

  // 2i. Real-World Assets (RWA) & Tokenized Treasuries
  if (/\b(rwa|real[- ]world|treasury|treasuries|tokenized stock|ondo|buidl|blackrock|tbill|t-bill)\b/i.test(ql)) {
    const assets = (ctx.rwaAssets ?? []).slice(0, 6);
    if (assets.length > 0) {
      return {
        intentMatched: 'rwa_tokenized_assets',
        directAnswer:
          `Tracking **${ctx.rwaAssets?.length || 0} tokenized Real-World Assets (RWA)** across Treasuries, private credit, commodities, and equities — including ${assets.slice(0, 3).map((a) => `${a.name} (${a.issuer})`).join(', ')}.`,
        verifiedFacts: assets.map((a) => ({
          text: `${a.name} (${a.tokenTicker}) — ${a.assetClass} issued by ${a.issuer} on ${a.chains.slice(0, 3).join(', ')} · ${formatUsd(a.tvlUsd, true)} TVL (${a.apyLabel}).`,
          citation: {
            label: a.issuer,
            url: a.sourceUrl || 'https://defillama.com/protocols/rwa',
            sourceName: a.issuer,
            status: 'Source-Reported',
          },
        })),
        calculatedSignals: [
          `Open DeFi, Yields & RWA → RWA view for live issuer metrics, chain breakdown, and custody provenance.`,
        ],
        interpretation:
          'Tokenized Treasuries and RWA vehicles remain heavily sensitive to jurisdictional KYC/accreditation rules, redemption windows, and off-chain custodian audits.',
        missingEvidence: [
          'On-chain secondary liquidity depth varies sharply by venue and investor whitelist status.',
        ],
        confidenceScore: 83,
        dataCoverageLabel: `${ctx.rwaAssets?.length || 0} curated RWA profiles`,
        suggestedFollowUps: [
          'Check stablecoin pegs, supply leaders, and any active drift.',
          'Which DeFi pools offer the highest risk-adjusted yields today?',
          'Summarize the current market regime and risk signals.',
        ],
        referencedNodeIds: [],
      };
    }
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
  if (
    !/\b(explain|how does|what is|why is|define|difference between|tutorial|guide)\b/i.test(ql) &&
    /\b(regime|market|macro|sentiment|fear|greed|overview|summary|dominance)\b/i.test(ql)
  ) {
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
    directAnswer: `No exact local rule matched "${q}" inside the ${graph.stats.totalNodes} indexed nodes. Switching to live AI analysis over real QRYNTEX telemetry...`,
    verifiedFacts: [],
    calculatedSignals: [
      `Active Intelligence Graph: ${graph.stats.totalNodes} entities, ${graph.stats.totalEdges} relationships, ${graph.stats.duplicatesMerged} duplicates merged.`,
      `Avg Graph Confidence: ${graph.stats.avgConfidence}/100.`,
    ],
    interpretation:
      'Use live AI Q&A to answer open-ended, multi-source, or educational crypto questions grounded strictly in live QRYNTEX data.',
    missingEvidence: [`No direct local keyword match for: "${q}".`],
    confidenceScore: 30,
    dataCoverageLabel: `${graph.stats.totalNodes} indexed entities searched`,
    suggestedFollowUps: STARTER_PROMPTS.slice(0, 3),
    referencedNodeIds: [],
  };
}
