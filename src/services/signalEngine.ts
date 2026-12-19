import type {
  AnomalyEvent,
  ChainTvlItem,
  CoinMarketItem,
  CryptoNewsItem,
  DefiProtocol,
  FearGreedData,
  GlobalMarketStats,
  MasterConfig,
  StablecoinAsset,
  VcRaiseItem,
} from '../types';
import { formatPercent, formatUsd } from '../utils/format';

export interface NarrativeSignal {
  id: string;
  name: string;
  score: number; // 0-100 multi-signal composite
  stage: 'Accelerating' | 'Building' | 'Established' | 'Emerging Watch';
  newsMentions: number;
  fundingRounds: number;
  fundingTotalM: number;
  protocolCount: number;
  tvlUsd: number;
  avgProtocolChange7d: number;
  campaignAndUnlockCount: number;
  independentSourceCount: number;
  independentSources: string[];
  whyTriggered: string;
  supportingEvidence: Array<{ label: string; url: string; source: string }>;
  confidenceScore: number;
  limitations: string;
}

export interface EcosystemMomentumScore {
  chain: string;
  score: number; // 0-100
  tvlUsd: number;
  protocolCount: number;
  avgChange7d: number;
  activeCampaigns: number;
  recentRounds: number;
  components: {
    tvlDepth: number;
    tvlVelocity: number;
    activityBreadth: number;
    fundingInterest: number;
  };
  confidenceScore: number;
  methodologyNote: string;
}

export interface MarketRegimeAssessment {
  regime:
    | 'Risk-On Expansion'
    | 'Balanced Rotation'
    | 'Defensive Consolidation'
    | 'Stress / De-Risking';
  compositeScore: number; // 0-100
  summary: string;
  signals: Array<{
    label: string;
    value: string;
    contribution: 'positive' | 'neutral' | 'negative';
    source: string;
  }>;
  formulaNote: string;
  limitations: string;
}

export interface IntelligenceSignalAlert {
  id: string;
  category:
    | 'Narrative Surge'
    | 'Ecosystem Momentum'
    | 'Funding Concentration'
    | 'Market Regime'
    | 'On-Chain / Peg Anomaly'
    | 'TVL Velocity';
  severity: 'info' | 'notable' | 'high';
  title: string;
  whyGenerated: string;
  evidence: Array<{ label: string; url?: string }>;
  independentSignalsCount: number;
  confidenceScore: number;
  detectedAt: string;
  disclaimer: string;
}

export interface SignalEngineSnapshot {
  generatedAt: string;
  marketRegime: MarketRegimeAssessment;
  narratives: NarrativeSignal[];
  ecosystemMomentum: EcosystemMomentumScore[];
  alerts: IntelligenceSignalAlert[];
  methodologySummary: string;
}

interface NarrativeDefinition {
  id: string;
  name: string;
  keywords: RegExp;
  protocolCategories: RegExp;
}

const NARRATIVE_DEFS: NarrativeDefinition[] = [
  {
    id: 'ai-agents',
    name: 'AI & Autonomous Agents',
    keywords: /\b(ai|agent|autonomous|llm|inference|compute|gpu|bittensor|tao|render|virtuals|fetch|agix)\b/i,
    protocolCategories: /\b(ai|compute|agent)\b/i,
  },
  {
    id: 'l2-modular',
    name: 'Layer-2 & Modular Scaling',
    keywords: /\b(layer-?2|l2|rollup|base|arbitrum|optimism|zksync|starknet|scroll|linea|celestia|modular|da layer|blob)\b/i,
    protocolCategories: /\b(rollup|layer 2|bridge|modular|chain)\b/i,
  },
  {
    id: 'restaking',
    name: 'Restaking & Shared Security',
    keywords: /\b(restak|eigenlayer|eigen|avs|symbiotic|karak|liquid restaking|lrt|shared security)\b/i,
    protocolCategories: /\b(restaking|liquid restaking)\b/i,
  },
  {
    id: 'rwa-treasuries',
    name: 'RWA & Tokenized Treasuries',
    keywords: /\b(rwa|tokenized|treasury|treasuries|ondo|buidl|blackrock|private credit|real world asset|bond|t-bill)\b/i,
    protocolCategories: /\b(rwa|real world|treasury)\b/i,
  },
  {
    id: 'defi-yield',
    name: 'DeFi Yield & Liquidity',
    keywords: /\b(dex|amm|perp|perpetual|lending|aave|uniswap|jupiter|morpho|pendle|ethena|tvl|liquidity|yield)\b/i,
    protocolCategories: /\b(dexs|lending|derivatives|yield|cdp|liquid staking)\b/i,
  },
  {
    id: 'stablecoins-payments',
    name: 'Stablecoins & Payments',
    keywords: /\b(stablecoin|usdc|usdt|usds|dai|pyusd|payment|settlement|remittance|circle|tether|genius act|mica)\b/i,
    protocolCategories: /\b(stablecoin|payments|cdp)\b/i,
  },
  {
    id: 'btcfi',
    name: 'BTCFi & Bitcoin L2',
    keywords: /\b(btcfi|bitcoin l2|babylon|stacks|runes|ordinals|btc yield|wrapped bitcoin|cbbtc|wbtc|bitvm)\b/i,
    protocolCategories: /\b(bitcoin|btc|staking)\b/i,
  },
  {
    id: 'security-exploits',
    name: 'Security & Risk Incidents',
    keywords: /\b(exploit|hack|drain|vulnerability|audit|breach|phishing|depeg|insolvency|post-mortem|bounty)\b/i,
    protocolCategories: /\b(insurance|security)\b/i,
  },
];

export interface SignalEngineInput {
  config: MasterConfig;
  coins: CoinMarketItem[];
  protocols: DefiProtocol[];
  chainTvls: ChainTvlItem[];
  stablecoins: StablecoinAsset[];
  vcRaises: VcRaiseItem[];
  cryptoNews: CryptoNewsItem[];
  globalStats: GlobalMarketStats | null;
  fearGreed: FearGreedData | null;
  anomalies: AnomalyEvent[];
}

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function computeSignalEngine(input: SignalEngineInput): SignalEngineSnapshot {
  const {
    config,
    coins,
    protocols,
    chainTvls,
    stablecoins,
    vcRaises,
    cryptoNews,
    globalStats,
    fearGreed,
    anomalies,
  } = input;
  const nowIso = new Date().toISOString();

  // 1. Market Regime Assessment (strictly explainable rule-based composite)
  const fngVal = fearGreed?.value ?? 50;
  const mcapChg = globalStats?.marketCapChange24h ?? 0;
  const btcDom = globalStats?.btcDominance ?? 55;
  const turnoverRatio =
    globalStats && globalStats.totalMarketCapUsd > 0
      ? (globalStats.totalVolume24hUsd / globalStats.totalMarketCapUsd) * 100
      : 0;
  const maxPegDrift = stablecoins.reduce(
    (mx, st) => Math.max(mx, Math.abs((st.price || 1) - 1) * 100),
    0
  );
  const topCoinBreadthPos =
    coins.length > 0
      ? (coins.slice(0, 30).filter((c) => c.price_change_percentage_24h > 0).length /
          Math.min(30, coins.length)) *
        100
      : 50;

  // Weights: Sentiment 25%, 24h Market Cap Delta 25%, Spot Breadth 25%, Turnover 15%, Peg Stability 10%
  const fngScore = clamp(fngVal);
  const mcapScore = clamp(50 + mcapChg * 7);
  const breadthScore = clamp(topCoinBreadthPos);
  const turnoverScore = clamp(turnoverRatio * 14);
  const pegPenalty = maxPegDrift >= 1.0 ? 25 : maxPegDrift >= 0.5 ? 12 : 0;
  const compositeScore = clamp(
    fngScore * 0.25 +
      mcapScore * 0.25 +
      breadthScore * 0.25 +
      turnoverScore * 0.15 +
      (100 - pegPenalty * 3) * 0.1
  );

  let regime: MarketRegimeAssessment['regime'] = 'Balanced Rotation';
  if (maxPegDrift >= 1.2 || (fngVal < 28 && mcapChg < -3)) {
    regime = 'Stress / De-Risking';
  } else if (compositeScore >= 66) {
    regime = 'Risk-On Expansion';
  } else if (compositeScore <= 42) {
    regime = 'Defensive Consolidation';
  }

  const marketRegime: MarketRegimeAssessment = {
    regime,
    compositeScore,
    summary: `Derived from ${[
      fearGreed ? 'Fear & Greed' : null,
      globalStats ? 'Global Mcap/Volume' : null,
      coins.length > 0 ? 'Top-30 Spot Breadth' : null,
      stablecoins.length > 0 ? 'Stablecoin Peg Monitor' : null,
    ]
      .filter(Boolean)
      .join(', ')}. Signals reflect descriptive market structure only — never a price forecast.`,
    signals: [
      {
        label: 'Fear & Greed Index',
        value: fearGreed ? `${fearGreed.value} (${fearGreed.classification})` : 'Unavailable',
        contribution: fngVal >= 60 ? 'positive' : fngVal <= 35 ? 'negative' : 'neutral',
        source: 'Alternative.me',
      },
      {
        label: 'Total Market Cap 24h Δ',
        value: globalStats ? formatPercent(globalStats.marketCapChange24h) : 'Unavailable',
        contribution: mcapChg >= 1.5 ? 'positive' : mcapChg <= -1.5 ? 'negative' : 'neutral',
        source: 'CoinGecko Global',
      },
      {
        label: 'Top-30 Spot Breadth',
        value: coins.length > 0 ? `${Math.round(topCoinBreadthPos)}% positive` : 'Unavailable',
        contribution: topCoinBreadthPos >= 60 ? 'positive' : topCoinBreadthPos <= 35 ? 'negative' : 'neutral',
        source: 'CoinGecko Markets',
      },
      {
        label: 'Volume / Market Cap Ratio',
        value: globalStats ? `${turnoverRatio.toFixed(2)}%` : 'Unavailable',
        contribution: turnoverRatio >= 4.5 ? 'positive' : turnoverRatio <= 2.0 ? 'negative' : 'neutral',
        source: 'CoinGecko Global',
      },
      {
        label: 'BTC Dominance',
        value: globalStats ? `${btcDom.toFixed(1)}%` : 'Unavailable',
        contribution: 'neutral',
        source: 'CoinGecko Global',
      },
      {
        label: 'Max Stablecoin Peg Drift',
        value: stablecoins.length > 0 ? `${maxPegDrift.toFixed(2)}%` : 'Unavailable',
        contribution: maxPegDrift >= 0.75 ? 'negative' : 'positive',
        source: 'DefiLlama Stablecoins',
      },
    ],
    formulaNote:
      'Composite = 0.25·FearGreed + 0.25·McapDeltaScore + 0.25·Top30Breadth + 0.15·TurnoverScore + 0.10·PegStability.',
    limitations:
      'Snapshot-based heuristic using free public spot/DeFi APIs; excludes derivatives funding rates, CEX order-book depth, and macro liquidity prints.',
  };

  // 2. Narrative Intelligence (multi-signal cross-checking across RSS news, VC raises, DefiLlama protocols, campaigns & unlocks)
  const narratives: NarrativeSignal[] = NARRATIVE_DEFS.map((def) => {
    const matchedNews = cryptoNews.filter((n) =>
      def.keywords.test(`${n.title} ${n.body} ${n.categories}`)
    );
    const matchedRaises = vcRaises.filter((r) =>
      def.keywords.test(`${r.name} ${r.category} ${r.chains.join(' ')}`)
    );
    const matchedProtocols = protocols.filter(
      (p) =>
        def.protocolCategories.test(p.category) ||
        def.keywords.test(`${p.name} ${p.category}`)
    );
    const matchedCampaigns = config.airdrops.filter((a) =>
      def.keywords.test(`${a.name} ${a.category} ${a.description} ${a.ecosystemLabel}`)
    );
    const matchedUnlocks = config.tokenUnlocks.filter((u) =>
      def.keywords.test(`${u.token} ${u.name} ${u.allocationType}`)
    );

    const fundingTotalM = matchedRaises.reduce((s, r) => s + (r.amount || 0), 0);
    const tvlUsd = matchedProtocols.reduce((s, p) => s + (p.tvl || 0), 0);
    const avgProtocolChange7d =
      matchedProtocols.length > 0
        ? matchedProtocols.reduce((s, p) => s + (p.change_7d || 0), 0) / matchedProtocols.length
        : 0;

    const sourceSet = new Set<string>();
    const supportingEvidence: NarrativeSignal['supportingEvidence'] = [];

    matchedNews.slice(0, 3).forEach((n) => {
      sourceSet.add(n.source);
      supportingEvidence.push({ label: n.title.slice(0, 80), url: n.url, source: n.source });
    });
    matchedRaises.slice(0, 2).forEach((r) => {
      sourceSet.add(r.source || 'Fundraising Feed');
      if (r.sourceUrl) {
        supportingEvidence.push({
          label: `${r.name} (${r.round}${r.amount !== null ? ` · $${r.amount}M` : ''})`,
          url: r.sourceUrl,
          source: r.source || 'Fundraising Feed',
        });
      }
    });
    matchedProtocols.slice(0, 2).forEach((p) => {
      sourceSet.add('DefiLlama Protocols');
      supportingEvidence.push({
        label: `${p.name} TVL ${formatUsd(p.tvl, true)} (${formatPercent(p.change_7d || 0)} 7d)`,
        url: p.url || 'https://defillama.com',
        source: 'DefiLlama',
      });
    });

    if (matchedCampaigns.length > 0) sourceSet.add('QRYNTEX Campaigns Register');
    if (matchedUnlocks.length > 0) sourceSet.add('Token Unlock Register');

    const independentSourceCount = sourceSet.size;
    // Balanced multi-signal scoring (prevents single-source hype from dominating)
    const newsComponent = Math.min(30, matchedNews.length * 6);
    const fundingComponent = Math.min(25, matchedRaises.length * 6 + Math.min(10, fundingTotalM / 20));
    const tvlComponent = Math.min(25, matchedProtocols.length * 3 + (avgProtocolChange7d > 0 ? Math.min(10, avgProtocolChange7d * 0.8) : 0));
    const ecoActivityComponent = Math.min(10, (matchedCampaigns.length + matchedUnlocks.length) * 3);
    const independenceBonus = Math.min(10, independentSourceCount * 2.5);
    const score = clamp(newsComponent + fundingComponent + tvlComponent + ecoActivityComponent + independenceBonus);

    const stage: NarrativeSignal['stage'] =
      score >= 70 && independentSourceCount >= 3
        ? 'Accelerating'
        : score >= 48
        ? 'Building'
        : score >= 28
        ? 'Established'
        : 'Emerging Watch';

    const reasons: string[] = [];
    if (matchedNews.length > 0) reasons.push(`${matchedNews.length} RSS news mentions`);
    if (matchedRaises.length > 0)
      reasons.push(
        `${matchedRaises.length} funding rounds${fundingTotalM > 0 ? ` ($${fundingTotalM.toFixed(1)}M disclosed)` : ''}`
      );
    if (matchedProtocols.length > 0)
      reasons.push(
        `${matchedProtocols.length} DeFi protocols (${formatUsd(tvlUsd, true)} TVL, ${formatPercent(
          avgProtocolChange7d
        )} avg 7d)`
      );
    if (matchedCampaigns.length + matchedUnlocks.length > 0) {
      reasons.push(
        `${matchedCampaigns.length} campaigns & ${matchedUnlocks.length} unlocks tracked`
      );
    }

    const confidenceScore = clamp(
      35 + independentSourceCount * 11 + (matchedNews.length >= 2 ? 10 : 0) + (matchedProtocols.length > 0 ? 10 : 0)
    );

    return {
      id: def.id,
      name: def.name,
      score,
      stage,
      newsMentions: matchedNews.length,
      fundingRounds: matchedRaises.length,
      fundingTotalM: Math.round(fundingTotalM * 10) / 10,
      protocolCount: matchedProtocols.length,
      tvlUsd,
      avgProtocolChange7d: Math.round(avgProtocolChange7d * 10) / 10,
      campaignAndUnlockCount: matchedCampaigns.length + matchedUnlocks.length,
      independentSourceCount,
      independentSources: Array.from(sourceSet),
      whyTriggered:
        reasons.length > 0
          ? `Triggered by ${reasons.join(', ')} across ${independentSourceCount} independent source(s).`
          : 'Insufficient multi-source activity in current refresh window; retained on radar.',
      supportingEvidence: supportingEvidence.slice(0, 5),
      confidenceScore,
      limitations:
        independentSourceCount < 2
          ? 'Single-source signal — treat as low-confidence observation until corroborated.'
          : 'Keyword + category attribution may undercount stealth projects without ticker/sector tags.',
    };
  }).sort((a, b) => b.score - a.score);

  // 3. Ecosystem Momentum Scores (Top Chains from DefiLlama + Campaigns + VC Raises)
  const ecosystemMomentum: EcosystemMomentumScore[] = chainTvls
    .slice(0, 14)
    .map((ch) => {
      const chLower = ch.name.toLowerCase();
      const chProtocols = protocols.filter((p) =>
        p.chains.some((c) => c.toLowerCase() === chLower)
      );
      const avgChange7d =
        chProtocols.length > 0
          ? chProtocols.reduce((s, p) => s + (p.change_7d || 0), 0) / chProtocols.length
          : 0;
      const activeCampaigns = config.airdrops.filter(
        (a) =>
          a.ecosystem.toLowerCase() === chLower ||
          a.ecosystemLabel.toLowerCase().includes(chLower)
      ).length;
      const recentRounds = vcRaises.filter((r) =>
        r.chains.some((c) => c.toLowerCase() === chLower)
      ).length;

      const tvlDepth = clamp(Math.log10(Math.max(10_000_000, ch.tvl)) * 11 - 65, 5, 35);
      const tvlVelocity = clamp(15 + avgChange7d * 1.4, 0, 25);
      const activityBreadth = clamp(chProtocols.length * 1.6 + activeCampaigns * 4, 0, 25);
      const fundingInterest = clamp(recentRounds * 5, 0, 15);
      const score = clamp(tvlDepth + tvlVelocity + activityBreadth + fundingInterest);

      return {
        chain: ch.name,
        score,
        tvlUsd: ch.tvl,
        protocolCount: chProtocols.length,
        avgChange7d: Math.round(avgChange7d * 10) / 10,
        activeCampaigns,
        recentRounds,
        components: {
          tvlDepth: Math.round(tvlDepth),
          tvlVelocity: Math.round(tvlVelocity),
          activityBreadth: Math.round(activityBreadth),
          fundingInterest: Math.round(fundingInterest),
        },
        confidenceScore: clamp(55 + (chProtocols.length > 0 ? 20 : 0) + (recentRounds > 0 ? 15 : 0)),
        methodologyNote:
          'Weighted score: TVL depth (35) + 7d TVL velocity (25) + protocol/campaign breadth (25) + recent VC rounds (15).',
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  // 4. Explainable Multi-Signal Alerts (STRICTLY no guaranteed trading-opportunity claims)
  const alerts: IntelligenceSignalAlert[] = [];
  const DISCLAIMER =
    'Analytical observation only — not investment advice or a guaranteed trading opportunity.';

  // Top narrative alerts
  for (const nar of narratives.filter((n) => n.score >= 52 && n.independentSourceCount >= 2).slice(0, 2)) {
    alerts.push({
      id: `alert-nar-${nar.id}`,
      category: 'Narrative Surge',
      severity: nar.score >= 70 ? 'high' : 'notable',
      title: `${nar.name} — ${nar.stage} (${nar.score}/100)`,
      whyGenerated: nar.whyTriggered,
      evidence: nar.supportingEvidence.slice(0, 3).map((e) => ({ label: e.label, url: e.url })),
      independentSignalsCount: nar.independentSourceCount,
      confidenceScore: nar.confidenceScore,
      detectedAt: nowIso,
      disclaimer: DISCLAIMER,
    });
  }

  // Fastest TVL momentum protocol
  const fastProto = protocols
    .filter((p) => p.tvl >= 50_000_000 && (p.change_7d || 0) >= 15)
    .sort((a, b) => (b.change_7d || 0) - (a.change_7d || 0))[0];
  if (fastProto) {
    alerts.push({
      id: `alert-tvl-${fastProto.slug || fastProto.name}`,
      category: 'TVL Velocity',
      severity: (fastProto.change_7d || 0) >= 35 ? 'high' : 'notable',
      title: `${fastProto.name} TVL ${formatPercent(fastProto.change_7d || 0)} (7d)`,
      whyGenerated: `Protocol secures ${formatUsd(fastProto.tvl, true)} on ${fastProto.chains
        .slice(0, 3)
        .join(', ')} with 7d TVL expansion exceeding +15% threshold.`,
      evidence: [
        { label: `DefiLlama: ${fastProto.name}`, url: fastProto.url || 'https://defillama.com' },
      ],
      independentSignalsCount: 1,
      confidenceScore: 84,
      detectedAt: nowIso,
      disclaimer: DISCLAIMER,
    });
  }

  // Top funding concentration alert
  const disclosedRaises = vcRaises.filter((r) => (r.amount || 0) > 0);
  if (disclosedRaises.length >= 3) {
    const sectorTotals = new Map<string, { sum: number; count: number; url?: string }>();
    for (const r of disclosedRaises) {
      const cur = sectorTotals.get(r.category) || { sum: 0, count: 0, url: r.sourceUrl };
      cur.sum += r.amount || 0;
      cur.count += 1;
      sectorTotals.set(r.category, cur);
    }
    const topSec = Array.from(sectorTotals.entries()).sort((a, b) => b[1].sum - a[1].sum)[0];
    if (topSec) {
      alerts.push({
        id: `alert-funding-${topSec[0].toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        category: 'Funding Concentration',
        severity: topSec[1].sum >= 100 ? 'notable' : 'info',
        title: `Capital concentration in ${topSec[0]} ($${topSec[1].sum.toFixed(1)}M)`,
        whyGenerated: `${topSec[1].count} disclosed funding round(s) clustered in ${topSec[0]} inside the active fundraising ledger.`,
        evidence: topSec[1].url ? [{ label: `${topSec[0]} filings`, url: topSec[1].url }] : [],
        independentSignalsCount: Math.min(4, topSec[1].count),
        confidenceScore: 78,
        detectedAt: nowIso,
        disclaimer: DISCLAIMER,
      });
    }
  }

  // Forward live anomaly alerts (stablecoin depegs, venue dispersion)
  for (const anom of anomalies.slice(0, 3)) {
    alerts.push({
      id: `alert-anom-${anom.id}`,
      category: 'On-Chain / Peg Anomaly',
      severity: anom.severity === 'critical' ? 'high' : anom.severity === 'warning' ? 'notable' : 'info',
      title: `${anom.entity}: ${anom.kind.replace('_', ' ')}`,
      whyGenerated: anom.summary,
      evidence: anom.sourceUrl ? [{ label: anom.sourceName, url: anom.sourceUrl }] : [],
      independentSignalsCount: 1,
      confidenceScore: 86,
      detectedAt: anom.detectedAt,
      disclaimer: DISCLAIMER,
    });
  }

  // Market regime alert
  alerts.push({
    id: 'alert-regime-now',
    category: 'Market Regime',
    severity: marketRegime.regime === 'Stress / De-Risking' ? 'high' : 'info',
    title: `Current Regime: ${marketRegime.regime} (${marketRegime.compositeScore}/100)`,
    whyGenerated: marketRegime.summary,
    evidence: [
      { label: 'CoinGecko Global', url: 'https://www.coingecko.com' },
      { label: 'Alternative.me Fear & Greed', url: 'https://alternative.me/crypto/fear-and-greed-index/' },
    ],
    independentSignalsCount: marketRegime.signals.filter((s) => s.value !== 'Unavailable').length,
    confidenceScore: 85,
    detectedAt: nowIso,
    disclaimer: DISCLAIMER,
  });

  return {
    generatedAt: nowIso,
    marketRegime,
    narratives,
    ecosystemMomentum,
    alerts,
    methodologySummary:
      'All scores are deterministic, transparent formulas computed client-side from live public APIs (CoinGecko, DefiLlama, Alternative.me) and QRYNTEX first-party RSS/curated registers. Zero hidden black-box weights or paid signals.',
  };
}
