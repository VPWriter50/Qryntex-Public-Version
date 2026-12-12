import { CHAIN_CONFIGS } from '../data/chains';
import type {
  ChainKey,
  ChainTvlItem,
  CoinMarketItem,
  DefiProtocol,
  DefiYieldPool,
  DexPairItem,
  FearGreedData,
  GlobalMarketStats,
  ProjectProfile,
  ResearchArticle,
  StablecoinAsset,
  TokenSecurityReport,
} from '../types';
import { formatCompactNumber, formatPercent, formatUsd } from './format';

export interface AiResearchBrief {
  title: string;
  scopeLabel: string;
  generatedAt: string;
  verdict: string;
  verdictTone: 'safe' | 'caution' | 'danger' | 'neutral';
  marketImpact: 'High' | 'Medium' | 'Low' | 'Informational';
  executiveSummary: string;
  metrics: Array<{ label: string; value: string; tone?: 'safe' | 'caution' | 'danger' | 'neutral' }>;
  facts: string[];
  estimates: string[];
  interpretations: string[];
  findings: string[];
  actionNote: string;
}

export function generateSecurityAiBrief(report: TokenSecurityReport): AiResearchBrief {
  const chainName = CHAIN_CONFIGS[report.chainKey]?.shortName || report.chainKey.toUpperCase();
  const isSolana = report.chainKey === 'solana';

  let verdict = 'Low-Risk Profile';
  let verdictTone: AiResearchBrief['verdictTone'] = 'safe';
  let marketImpact: AiResearchBrief['marketImpact'] = 'Low';

  if (report.isHoneypot || report.cannotSellAll || report.riskScore >= 60) {
    verdict = 'Critical Contract Hazard';
    verdictTone = 'danger';
    marketImpact = 'High';
  } else if (report.riskScore >= 30 || report.buyTax > 3 || report.sellTax > 3) {
    verdict = 'Moderate Caution Advised';
    verdictTone = 'caution';
    marketImpact = 'Medium';
  }

  const facts: string[] = [];
  const estimates: string[] = [];
  const interpretations: string[] = [];

  if (report.isHoneypot) {
    facts.push('Honeypot execution flag triggered — sells through standard AMM routers may revert.');
  } else {
    facts.push('Bidirectional transfer simulation passed with no hard honeypot lock reported.');
  }

  if (isSolana && report.solanaExtras) {
    facts.push(
      `Solana SPL Authorities: Freeze=${report.solanaExtras.freezeAuthorityActive ? 'ACTIVE' : 'Revoked'}, Mint=${
        report.solanaExtras.mintAuthorityActive ? 'ACTIVE' : 'Revoked'
      }.`
    );
    facts.push(
      `Observed Top-10 holder concentration: ${report.solanaExtras.top10HolderPercent.toFixed(1)}% of circulating supply.`
    );
  } else {
    facts.push(
      `EVM Tax Telemetry: ${report.buyTax.toFixed(1)}% buy / ${report.sellTax.toFixed(1)}% sell across ${
        report.isOpenSource ? 'verified source code' : 'UNVERIFIED bytecode'
      }.`
    );
    facts.push(
      `Contract Privileges: Mint=${report.isMintable ? 'Present' : 'Disabled'}, Proxy=${
        report.isProxy ? 'Upgradeable' : 'Immutable'
      }, Balance Override=${report.ownerCanChangeBalance ? 'Enabled' : 'Disabled'}.`
    );
  }

  estimates.push(
    `Composite Heuristic Risk Score estimated at ${report.riskScore}/100 based on GoPlus authority flags and pool liquidity depth.`
  );
  estimates.push(
    report.liquidityUsd > 0
      ? `Observed primary DEX liquidity (${formatUsd(report.liquidityUsd, true)}) implies ${
          report.liquidityUsd >= 500_000 ? 'lower' : report.liquidityUsd >= 25_000 ? 'moderate' : 'elevated'
        } slippage sensitivity on mid-size orders.`
      : 'Pool depth is currently unindexed on DexScreener; effective slippage cannot be reliably bounded.'
  );

  interpretations.push(
    verdictTone === 'danger'
      ? 'Severe transferability or custody asymmetry makes interaction unsuitable without independent code audit.'
      : verdictTone === 'caution'
      ? 'Elevated privileges or shallow liquidity require conservative order sizing and explicit allowance limits.'
      : 'On-chain contract telemetry aligns with standard non-malicious token baselines; normal self-custody precautions still apply.'
  );

  const actionNote =
    verdictTone === 'danger'
      ? 'Avoid granting token approvals or routing capital until ownership, tax setters, or transfer restrictions are resolved.'
      : verdictTone === 'caution'
      ? 'Verify LP locks independently, avoid infinite uint256 approvals, and cap single-order trade size.'
      : 'Contract heuristics show low immediate contract risk; confirm canonical contract addresses on the chain explorer.';

  return {
    title: `AI Security Brief · ${report.tokenSymbol}`,
    scopeLabel: `${chainName} Contract Telemetry`,
    generatedAt: new Date().toLocaleTimeString(),
    verdict,
    verdictTone,
    marketImpact,
    executiveSummary: `${report.tokenName} (${report.tokenSymbol}) on ${chainName} registers an estimated risk score of ${report.riskScore}/100 with ${
      report.holderCount > 0 ? `${formatCompactNumber(report.holderCount)} indexed holders` : 'unindexed holder count'
    } and ${report.liquidityUsd > 0 ? formatUsd(report.liquidityUsd, true) : 'unindexed'} liquidity depth.`,
    metrics: [
      { label: 'Risk Score', value: `${report.riskScore} / 100`, tone: verdictTone },
      {
        label: 'Liquidity Depth',
        value: report.liquidityUsd > 0 ? formatUsd(report.liquidityUsd, true) : 'Unindexed',
        tone: report.liquidityUsd >= 100_000 ? 'safe' : 'caution',
      },
      {
        label: isSolana ? 'Top 10 Share' : 'Buy / Sell Tax',
        value:
          isSolana && report.solanaExtras
            ? `${report.solanaExtras.top10HolderPercent.toFixed(1)}%`
            : `${report.buyTax.toFixed(1)}% / ${report.sellTax.toFixed(1)}%`,
      },
      {
        label: 'Holders',
        value: report.holderCount > 0 ? formatCompactNumber(report.holderCount) : 'Unavailable',
      },
    ],
    facts,
    estimates,
    interpretations,
    findings: [...facts, ...estimates, ...interpretations],
    actionNote,
  };
}

export function generateMarketAiBrief(params: {
  selectedChain: ChainKey;
  globalStats: GlobalMarketStats;
  fearGreed: FearGreedData;
  coins: CoinMarketItem[];
  dexPairs: DexPairItem[];
  stablecoins: StablecoinAsset[];
}): AiResearchBrief {
  const { selectedChain, globalStats, fearGreed, coins, dexPairs, stablecoins } = params;
  const chainName = CHAIN_CONFIGS[selectedChain]?.name || selectedChain;

  const verdictTone: AiResearchBrief['verdictTone'] =
    fearGreed.value >= 60 ? 'safe' : fearGreed.value >= 40 ? 'neutral' : 'caution';
  const verdict =
    fearGreed.value >= 60
      ? 'Constructive Risk Appetite'
      : fearGreed.value >= 40
      ? 'Balanced Macro Equilibrium'
      : 'Defensive Sentiment Caution';

  const topGainer = [...coins].sort(
    (a, b) => (b.price_change_percentage_24h || 0) - (a.price_change_percentage_24h || 0)
  )[0];
  const topPair = [...dexPairs].sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
  const totalStableUsd = stablecoins.reduce((sum, s) => sum + (s.circulatingUsd || 0), 0);
  const driftedStables = stablecoins.filter((s) => Math.abs((s.price || 1) - 1) > 0.005);

  const facts: string[] = [
    `Observed global crypto market capitalization: ${formatUsd(globalStats.totalMarketCapUsd, true)} (${formatPercent(
      globalStats.marketCapChange24h
    )} 24h) with ${globalStats.btcDominance.toFixed(2)}% BTC dominance.`,
    `Alternative.me Fear & Greed Index reads ${fearGreed.value}/100 (${fearGreed.classification}).`,
    `Top ${stablecoins.length} dollar stablecoins represent ${formatUsd(totalStableUsd, true)} circulating supply (${
      driftedStables.length === 0 ? 'primary pegs within 0.5% of $1.00' : `${driftedStables.length} showing >0.5% peg deviation`
    }).`,
  ];

  if (topPair) {
    facts.push(
      `Deepest indexed DEX pool for ${CHAIN_CONFIGS[selectedChain].shortName}: ${topPair.baseToken.symbol}/${
        topPair.quoteToken.symbol
      } (${topPair.dexId}) with ${formatUsd(topPair.liquidity?.usd || 0, true)} TVL.`
    );
  }
  if (topGainer) {
    facts.push(
      `Strongest 24h spot performer among indexed assets: ${topGainer.name} (${topGainer.symbol.toUpperCase()}) at ${formatUsd(
        topGainer.current_price
      )} (${formatPercent(topGainer.price_change_percentage_24h)}).`
    );
  }

  const estimates: string[] = [
    `24h spot volume-to-market-cap turnover ratio is approximately ${(
      (globalStats.totalVolume24hUsd / Math.max(1, globalStats.totalMarketCapUsd)) *
      100
    ).toFixed(2)}%, indicating ${
      globalStats.totalVolume24hUsd / Math.max(1, globalStats.totalMarketCapUsd) > 0.04 ? 'active' : 'moderate'
    } capital velocity.`,
  ];

  const interpretations: string[] = [
    driftedStables.length > 0
      ? 'Stablecoin peg dispersion warrants caution before allocating into multi-asset AMM liquidity pools.'
      : 'Stablecoin peg stability and broad market capitalization provide an orderly liquidity backdrop for multi-chain research.',
  ];

  return {
    title: `AI Market Brief · ${CHAIN_CONFIGS[selectedChain].shortName}`,
    scopeLabel: `${chainName} Telemetry`,
    generatedAt: new Date().toLocaleTimeString(),
    verdict,
    verdictTone,
    marketImpact: Math.abs(globalStats.marketCapChange24h) >= 3 ? 'High' : 'Medium',
    executiveSummary: `Evidence-based synthesis of live global market capitalization, Fear & Greed sentiment, ${stablecoins.length} stablecoin pegs, and DEX pool depth focused on ${chainName}.`,
    metrics: [
      {
        label: 'Total Market Cap',
        value: formatUsd(globalStats.totalMarketCapUsd, true),
        tone: globalStats.marketCapChange24h >= 0 ? 'safe' : 'danger',
      },
      { label: 'BTC Dominance', value: `${globalStats.btcDominance.toFixed(1)}%` },
      { label: 'Fear & Greed', value: `${fearGreed.value} · ${fearGreed.classification}`, tone: verdictTone },
      { label: 'Stablecoin Supply', value: formatUsd(totalStableUsd, true) },
    ],
    facts,
    estimates,
    interpretations,
    findings: [...facts, ...estimates, ...interpretations],
    actionNote:
      driftedStables.length > 0
        ? 'Inspect deviating stablecoins in the Stablecoin Pegs tab before deploying capital.'
        : 'Market conditions are orderly; inspect individual token contracts in Security Scanner before routing swaps externally.',
  };
}

export function generateDefiAiBrief(params: {
  selectedChain: ChainKey;
  protocols: DefiProtocol[];
  yields: DefiYieldPool[];
  chainTvls: ChainTvlItem[];
}): AiResearchBrief {
  const { selectedChain, protocols, yields, chainTvls } = params;
  const targetLlama =
    selectedChain === 'all'
      ? null
      : (CHAIN_CONFIGS[selectedChain].llamaName || selectedChain).toLowerCase();

  const scopedProtocols = targetLlama
    ? protocols.filter((p) => p.chains.some((c) => c.toLowerCase() === targetLlama))
    : protocols;
  const scopedYields = targetLlama
    ? yields.filter((y) => y.chain.toLowerCase() === targetLlama)
    : yields;

  const activeProtocols = scopedProtocols.length > 0 ? scopedProtocols : protocols;
  const activeYields = scopedYields.length > 0 ? scopedYields : yields;

  const topProtocol = [...activeProtocols].sort((a, b) => b.tvl - a.tvl)[0];
  const avg7dChange =
    activeProtocols.length > 0
      ? activeProtocols.reduce((sum, p) => sum + (p.change_7d || 0), 0) / activeProtocols.length
      : 0;

  const highTvlYields = activeYields.filter((y) => y.tvlUsd >= 1_000_000);
  const stableYields = highTvlYields.filter((y) => y.stablecoin);
  const bestStable = [...stableYields].sort((a, b) => b.apy - a.apy)[0];

  const avgBaseShare =
    highTvlYields.length > 0
      ? (highTvlYields.reduce((acc, y) => {
          const base = y.apyBase ?? 0;
          return acc + (y.apy > 0 ? base / y.apy : 0);
        }, 0) /
          highTvlYields.length) *
        100
      : 0;

  const topChain = [...chainTvls].sort((a, b) => b.tvl - a.tvl)[0];
  const verdictTone: AiResearchBrief['verdictTone'] = avg7dChange >= 0 ? 'safe' : 'caution';
  const verdict = avg7dChange >= 0 ? 'Net TVL Inflow Trend' : 'Mild TVL Consolidation';

  const facts: string[] = [];
  if (topProtocol) {
    facts.push(
      `Observed TVL Leader: ${topProtocol.name} (${topProtocol.category}) holds ${formatUsd(
        topProtocol.tvl,
        true
      )} TVL (${formatPercent(topProtocol.change_7d ?? 0)} 7-day movement).`
    );
  }
  if (bestStable) {
    facts.push(
      `Highest-APYs among >$1M TVL stablecoin pools: ${bestStable.project} ${bestStable.symbol} on ${bestStable.chain} at ${bestStable.apy.toFixed(
        2
      )}% APY (${formatUsd(bestStable.tvlUsd, true)} TVL).`
    );
  }
  if (topChain) {
    facts.push(`Largest indexed network TVL: ${topChain.name} (${formatUsd(topChain.tvl, true)}).`);
  }

  const estimates: string[] = [
    `Across ${highTvlYields.length} pools above $1M TVL, an estimated ${avgBaseShare.toFixed(
      0
    )}% of headline APY originates from organic base fee/borrow revenue rather than token emissions.`,
  ];

  const interpretations: string[] = [
    avgBaseShare < 45
      ? 'Headline yields rely heavily on governance token emissions; effective realized APR may compress rapidly as TVL enters or reward tokens decline.'
      : 'Organic utilization fees comprise a strong share of total yield; verify smart contract audits and oracle models before allocating size.',
  ];

  return {
    title: `AI DeFi Brief · ${CHAIN_CONFIGS[selectedChain].shortName}`,
    scopeLabel: `${activeProtocols.length} Protocols · ${activeYields.length} Pools`,
    generatedAt: new Date().toLocaleTimeString(),
    verdict,
    verdictTone,
    marketImpact: 'Medium',
    executiveSummary: `Telemetry synthesis of protocol TVL momentum, organic Base APY vs. reward emission ratios, and stablecoin pool depth across ${CHAIN_CONFIGS[selectedChain].name}.`,
    metrics: [
      { label: '7d Avg Protocol Δ', value: formatPercent(avg7dChange), tone: avg7dChange >= 0 ? 'safe' : 'caution' },
      { label: 'Organic APY Share', value: `${avgBaseShare.toFixed(0)}%`, tone: avgBaseShare >= 50 ? 'safe' : 'caution' },
      { label: 'Pools > $1M TVL', value: String(highTvlYields.length) },
      { label: 'Stable Pools > $1M', value: String(stableYields.length) },
    ],
    facts,
    estimates,
    interpretations,
    findings: [...facts, ...estimates, ...interpretations],
    actionNote:
      avgBaseShare < 45
        ? 'Separate Base APY from Reward APY and check for high-APY / low-TVL warning flags before committing liquidity.'
        : 'Confirm protocol audits and smart contract permissions inside the Unified Project Hub prior to deployment.',
  };
}

export function generateArticleAiBrief(article: ResearchArticle): AiResearchBrief {
  const highImpactTerms = /(sec|etf|fed|hack|exploit|upgrade|liquidation|treasury|blackrock|stablecoin)/i.test(
    `${article.title} ${article.summary}`
  );
  const marketImpact: AiResearchBrief['marketImpact'] = highImpactTerms
    ? 'High'
    : article.category === 'Beginner Guides' || article.category === 'Crypto Education'
    ? 'Informational'
    : 'Medium';

  const facts: string[] = [
    `Published ${article.publishedAt} under "${article.category}" by ${article.author}.`,
    ...(article.keyTakeaways.slice(0, 3).length > 0
      ? article.keyTakeaways.slice(0, 3)
      : [article.summary]),
  ];

  const estimates: string[] = [
    `Estimated study time: ~${article.readingTimeMin} minutes (${article.isLiveFeed ? 'external RSS synopsis' : 'in-depth curriculum guide'}).`,
    `Relevant ecosystem scope: ${
      article.chainTag && article.chainTag !== 'all'
        ? CHAIN_CONFIGS[article.chainTag]?.name || article.chainTag
        : 'Multi-Chain / Global Web3'
    }.`,
  ];

  const interpretations: string[] = [
    article.isLiveFeed
      ? 'External industry research feeds provide rapid directional updates; verify cited primary metrics directly on the original publisher portal.'
      : 'Apply the operational framework outlined in this guide alongside live CoinGecko, DefiLlama, and GoPlus telemetry in Qryntex.',
  ];

  return {
    title: `AI Research Brief · ${article.category}`,
    scopeLabel: article.sourceName || article.author,
    generatedAt: new Date().toLocaleTimeString(),
    verdict: `${marketImpact} Relevance`,
    verdictTone: marketImpact === 'High' ? 'caution' : 'neutral',
    marketImpact,
    executiveSummary: article.summary,
    metrics: [
      { label: 'Category', value: article.category },
      { label: 'Market Impact', value: marketImpact, tone: marketImpact === 'High' ? 'caution' : 'neutral' },
      { label: 'Published', value: article.publishedAt },
      { label: 'Read Time', value: `${article.readingTimeMin} min` },
    ],
    facts,
    estimates,
    interpretations,
    findings: [...facts, ...estimates, ...interpretations],
    actionNote: article.sourceUrl
      ? 'Open the original primary source link to review full charts, citations, and updates.'
      : 'Bookmark this research brief or cross-reference cited protocols in Qryntex Projects.',
  };
}

export function generateProjectAiBrief(project: ProjectProfile): AiResearchBrief {
  const facts: string[] = [
    `${project.name} (${project.ticker}) operates in ${project.category} with status "${project.productStatus}" across ${project.chains.join(', ')}.`,
    `Funding: ${project.fundingTotalLabel} · Valuation: ${project.valuationLabel}.`,
    `Circulating Supply: ${project.tokenomics.circulatingSupply} · Total Supply: ${project.tokenomics.totalSupply}.`,
    `Audits indexed: ${project.securityAudits.length > 0 ? project.securityAudits.join(', ') : 'None disclosed'}.`,
  ];

  const estimates: string[] = [
    `Evidence verification level sits at "${project.primaryEvidenceStatus}" based on ${project.evidenceSources.length} indexed source URL(s) (last checked ${project.lastChecked}).`,
  ];

  const interpretations: string[] = [
    project.fundingTotalLabel.toLowerCase().includes('undisclosed')
      ? 'Undisclosed fundraising metrics require heightened scrutiny of circulating float and vesting transparency.'
      : 'Compare disclosed investor allocations and vesting timelines against active protocol adoption and TVL.',
  ];

  return {
    title: `AI Project Brief · ${project.name}`,
    scopeLabel: `${project.category} · ${project.primaryEvidenceStatus}`,
    generatedAt: new Date().toLocaleTimeString(),
    verdict: project.primaryEvidenceStatus,
    verdictTone:
      project.primaryEvidenceStatus === 'Official Source'
        ? 'safe'
        : project.primaryEvidenceStatus === 'Third-Party Verified'
        ? 'neutral'
        : 'caution',
    marketImpact: 'Medium',
    executiveSummary: project.overview,
    metrics: [
      { label: 'Status', value: project.productStatus, tone: 'safe' },
      { label: 'Funding', value: project.fundingTotalLabel },
      { label: 'Valuation', value: project.valuationLabel },
      { label: 'Evidence', value: project.primaryEvidenceStatus },
    ],
    facts,
    estimates,
    interpretations,
    findings: [...facts, ...estimates, ...interpretations],
    actionNote: 'Review all primary Evidence & Source Register links and save due diligence notes in your workspace.',
  };
}
