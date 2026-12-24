import type {
  AnomalyEvent,
  GlobalMarketStats,
  MasterConfig,
  VcRaiseItem,
} from '../types';
import type { TriggeredAlert } from './alertRules';
import type { IntelligenceGraphSnapshot } from './intelligenceGraph';
import { getAgentRunHistory } from './intelligenceMemory';
import type { SignalEngineSnapshot } from './signalEngine';
import { computeQualityEvaluation } from './scenarioLab';
import { formatPercent, formatUsd } from '../utils/format';

export interface ExecutiveBriefing {
  generatedAt: string;
  title: string;
  markdown: string;
  html: string;
  summaryText: string;
}

export function generateExecutiveBriefing(params: {
  config: MasterConfig;
  graph: IntelligenceGraphSnapshot;
  signals: SignalEngineSnapshot;
  globalStats: GlobalMarketStats | null;
  vcRaises: VcRaiseItem[];
  anomalies: AnomalyEvent[];
  triggeredAlerts: TriggeredAlert[];
}): ExecutiveBriefing {
  const { config, graph, signals, globalStats, vcRaises, anomalies, triggeredAlerts } = params;
  const nowIso = new Date().toISOString();
  const dateStr = nowIso.slice(0, 10);
  const quality = computeQualityEvaluation(config.sources.length, graph);
  const latestAgentRun = getAgentRunHistory(1)[0] ?? null;

  const topNarratives = signals.narratives.slice(0, 3);
  const topChains = signals.ecosystemMomentum.slice(0, 4);
  const topRaises = vcRaises
    .filter((r) => (r.amount || 0) > 0 && Boolean(r.sourceUrl))
    .sort((a, b) => (b.date || 0) - (a.date || 0))
    .slice(0, 4);
  const upcomingUnlocks = config.tokenUnlocks
    .filter((u) => u.daysUntil >= 0 && u.daysUntil <= 30)
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .slice(0, 5);

  const title = `QRYNTEX Executive Intelligence Briefing — ${dateStr}`;
  const summaryText = `Market Regime: ${signals.marketRegime.regime} (${signals.marketRegime.compositeScore}/100) · Leading Narrative: ${
    topNarratives[0]?.name || 'N/A'
  } (${topNarratives[0]?.score ?? 0}/100) · ${triggeredAlerts.length} smart alert(s) triggered · Overall Quality Score: ${quality.overallQualityScore}/100.`;

  const mdLines = [
    `# ${title}`,
    `Generated: ${nowIso} | Platform: QRYNTEX 3.0 (${config.sources.length} canonical sources)`,
    '',
    `## 1. Market Regime Summary`,
    `- **Regime:** ${signals.marketRegime.regime} (${signals.marketRegime.compositeScore}/100)`,
    globalStats
      ? `- **Global Market Cap:** ${formatUsd(globalStats.totalMarketCapUsd, true)} (${formatPercent(globalStats.marketCapChange24h)} 24h) | **BTC Dominance:** ${globalStats.btcDominance.toFixed(1)}%`
      : '- Global stats unavailable in current snapshot.',
    `- **Methodology:** ${signals.marketRegime.formulaNote}`,
    '',
    `## 2. Leading Multi-Signal Narratives`,
    ...topNarratives.map(
      (n) =>
        `- **${n.name}** — ${n.score}/100 (${n.stage}, ${n.independentSourceCount} sources): ${n.whyTriggered}`
    ),
    '',
    `## 3. Ecosystem Momentum Leaders`,
    ...topChains.map(
      (c) =>
        `- **${c.chain}** — ${c.score}/100 | TVL ${formatUsd(c.tvlUsd, true)} (${formatPercent(c.avgChange7d)} avg 7d Δ) | ${c.protocolCount} protocols | ${c.recentRounds} VC rounds`
    ),
    '',
    `## 4. Notable Disclosed VC Rounds`,
    ...(topRaises.length > 0
      ? topRaises.map(
          (r) =>
            `- **${r.name} (${r.round})** — $${r.amount}M led by ${r.leadInvestors.join(', ') || 'Undisclosed'} ([Source](${r.sourceUrl}))`
        )
      : ['- No fully disclosed rounds indexed in this window.']),
    '',
    ...(latestAgentRun
      ? [
          `## 5. Latest Autonomous 10-Agent Cycle Snapshot`,
          `- **Run ID:** ${latestAgentRun.runId} · **Mission:** ${latestAgentRun.mission} · **Consensus:** ${latestAgentRun.consensusScore}/100`,
          `- **Diversified Risk Basket:** ${latestAgentRun.optimizedBasket.join(', ') || 'N/A'}`,
          `- **Structural Outlier:** ${latestAgentRun.outlierSymbol || 'None flagged'} · **Avg Network Key-Resilience:** ${latestAgentRun.resilienceAvgScore}/100`,
          '',
        ]
      : []),
    `## ${latestAgentRun ? '6' : '5'}. Active Alerts & Anomalies (${triggeredAlerts.length + anomalies.length})`,
    ...triggeredAlerts.slice(0, 6).map(
      (a) => `- **[${a.severity.toUpperCase()}] ${a.entity}:** ${a.summary}`
    ),
    ...anomalies.slice(0, 4).map(
      (a) => `- **[ANOMALY · ${a.severity.toUpperCase()}] ${a.entity}:** ${a.summary}`
    ),
    ...(triggeredAlerts.length === 0 && anomalies.length === 0
      ? ['- Zero smart alerts or telemetry anomalies triggered right now.']
      : []),
    '',
    `## ${latestAgentRun ? '7' : '6'}. Upcoming 30-Day Token Unlocks`,
    ...(upcomingUnlocks.length > 0
      ? upcomingUnlocks.map(
          (u) =>
            `- **${u.token}** in ${u.daysUntil}d (${u.unlockDate}): ${formatUsd(u.unlockValueUsd, true)} (${u.percentOfSupply}% supply · ${u.allocationType})`
        )
      : ['- No major unlocks scheduled within 30 days.']),
    '',
    `## ${latestAgentRun ? '8' : '7'}. Data Quality & Self-Evaluation`,
    `- **Overall Quality Score:** ${quality.overallQualityScore}/100`,
    `- **Citation Coverage:** ${quality.evidenceCoverage.citationCoveragePct}% (${quality.evidenceCoverage.nodesWithCitations}/${quality.evidenceCoverage.totalNodes} graph nodes)`,
    `- **Contradictions Flagged:** ${quality.evidenceCoverage.contradictedNodes}`,
    `- **Live Canonical Sources:** ${quality.sourceReliability.liveCount}/${quality.sourceReliability.canonicalTotal}`,
    '',
    `---`,
    `*Evidence-first analytical report produced by QRYNTEX 3.0. Informational only — never investment advice or guaranteed returns.*`,
  ];

  const markdown = mdLines.join('\n');

  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(title)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; max-width: 840px; margin: 36px auto; padding: 0 20px; line-height: 1.55; }
  h1 { font-size: 24px; margin-bottom: 4px; color: #0052FF; }
  h2 { font-size: 14px; text-transform: uppercase; letter-spacing: .04em; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-top: 26px; }
  .meta { font-size: 12px; color: #64748b; margin-bottom: 18px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; margin: 14px 0; }
  .kpi { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; background: #f8fafc; }
  .kpi .lbl { font-size: 11px; color: #64748b; text-transform: uppercase; }
  .kpi .val { font-size: 16px; font-weight: 700; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e2e8f0; }
  th { font-size: 11px; color: #64748b; text-transform: uppercase; }
  ul { padding-left: 18px; }
  li { margin-bottom: 6px; font-size: 13px; }
  .footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; }
  @media print { body { margin: 12px auto; } .kpi { background: #fff; } }
</style>
</head>
<body>
  <h1>${esc(title)}</h1>
  <div class="meta">Generated ${esc(nowIso)} · QRYNTEX 3.0 · ${esc(String(config.sources.length))} Canonical Sources</div>
  <p><strong>Executive Summary:</strong> ${esc(summaryText)}</p>
  <div class="grid">
    <div class="kpi"><div class="lbl">Regime</div><div class="val">${esc(signals.marketRegime.regime)}</div></div>
    <div class="kpi"><div class="lbl">Composite</div><div class="val">${signals.marketRegime.compositeScore}/100</div></div>
    <div class="kpi"><div class="lbl">Quality Score</div><div class="val">${quality.overallQualityScore}/100</div></div>
    <div class="kpi"><div class="lbl">Active Alerts</div><div class="val">${triggeredAlerts.length + anomalies.length}</div></div>
  </div>
  <h2>Leading Multi-Signal Narratives</h2>
  <ul>${topNarratives.map((n) => `<li><strong>${esc(n.name)}</strong> (${n.score}/100 · ${esc(n.stage)}): ${esc(n.whyTriggered)}</li>`).join('')}</ul>
  <h2>Ecosystem Momentum Leaders</h2>
  <ul>${topChains.map((c) => `<li><strong>${esc(c.chain)}</strong> — ${c.score}/100 | TVL ${esc(formatUsd(c.tvlUsd, true))} (${esc(formatPercent(c.avgChange7d))} avg 7d Δ)</li>`).join('')}</ul>
  ${
    latestAgentRun
      ? `<h2>Latest Autonomous 10-Agent Cycle</h2>
         <p style="font-size:13px;">Run <strong>${esc(latestAgentRun.runId)}</strong> (${esc(latestAgentRun.mission)}) · Consensus: <strong>${latestAgentRun.consensusScore}/100</strong> · Risk Basket: <strong>${esc(latestAgentRun.optimizedBasket.join(', ') || 'N/A')}</strong> · Outlier: <strong>${esc(latestAgentRun.outlierSymbol || 'None')}</strong></p>`
      : ''
  }
  <h2>Notable Disclosed VC Rounds</h2>
  <ul>${topRaises.map((r) => `<li><strong>${esc(r.name)} (${esc(r.round)})</strong> — $${esc(String(r.amount))}M · Lead: ${esc(r.leadInvestors.join(', ') || 'Undisclosed')}</li>`).join('') || '<li>None disclosed in window.</li>'}</ul>
  <h2>Upcoming 30-Day Token Unlocks</h2>
  ${
    upcomingUnlocks.length > 0
      ? `<table><thead><tr><th>Token</th><th>Date</th><th>Value</th><th>% Supply</th><th>Allocation</th></tr></thead><tbody>${upcomingUnlocks
          .map(
            (u) =>
              `<tr><td><strong>${esc(u.token)}</strong></td><td>${esc(u.unlockDate)} (${u.daysUntil}d)</td><td>${esc(formatUsd(u.unlockValueUsd, true))}</td><td>${u.percentOfSupply}%</td><td>${esc(u.allocationType)}</td></tr>`
          )
          .join('')}</tbody></table>`
      : '<p style="font-size:13px;">No major unlocks scheduled within 30 days.</p>'
  }
  <h2>Active Smart Alerts (${triggeredAlerts.length})</h2>
  <ul>${triggeredAlerts.slice(0, 8).map((a) => `<li><strong>[${esc(a.severity.toUpperCase())}] ${esc(a.entity)}:</strong> ${esc(a.summary)}</li>`).join('') || '<li>Zero alerts triggered.</li>'}</ul>
  <h2>Data Quality Score</h2>
  <p style="font-size:13px;">Overall Quality: <strong>${quality.overallQualityScore}/100</strong> · Citation Coverage: <strong>${quality.evidenceCoverage.citationCoveragePct}%</strong> · Contradictions: <strong>${quality.evidenceCoverage.contradictedNodes}</strong></p>
  <div class="footer">Evidence-first briefing produced by QRYNTEX 3.0. Informational only — not investment advice.</div>
</body>
</html>`;

  return { generatedAt: nowIso, title, markdown, html, summaryText };
}
