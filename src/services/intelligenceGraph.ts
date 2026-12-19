import { CHAIN_CONFIGS } from '../data/chains';
import { DEFAULT_ECOSYSTEM_PROFILES } from '../data/projectsData';
import type {
  AnomalyEvent,
  ChainTvlItem,
  CoinMarketItem,
  CryptoNewsItem,
  DefiProtocol,
  DexOverviewItem,
  MasterConfig,
  ProjectProfile,
  StablecoinAsset,
  VcRaiseItem,
} from '../types';
import { normalizeEvidenceStatus } from '../components/EvidenceBadge';
import { resolveCanonicalEntityKey } from './healthRegistry';
import { formatCompactNumber, formatPercent, formatUsd } from '../utils/format';

export type GraphEntityType =
  | 'project'
  | 'token'
  | 'protocol'
  | 'chain'
  | 'investor'
  | 'funding_round'
  | 'founder'
  | 'exchange'
  | 'campaign'
  | 'event'
  | 'news';

export type GraphRelationType =
  | 'deployed_on'
  | 'invested_in'
  | 'raised_in'
  | 'founded_by'
  | 'token_of'
  | 'traded_on'
  | 'hosted_on'
  | 'reported_about'
  | 'tracks_sector';

export interface GraphEvidenceRef {
  label: string;
  url: string;
  sourceType: 'on_chain' | 'public_api' | 'curated_register' | 'rss_wire';
  status: 'Verified' | 'Source-Reported' | 'Estimated' | 'Unavailable';
  observedAt: string;
}

export interface GraphTimelineEvent {
  date: string;
  label: string;
  detail: string;
  sourceLabel: string;
  sourceUrl?: string;
  kind: 'funding' | 'unlock' | 'launch' | 'news' | 'event' | 'market' | 'audit';
}

export interface IntelligenceNode {
  id: string;
  canonicalKey: string;
  type: GraphEntityType;
  name: string;
  symbol?: string;
  sector?: string;
  summary: string;
  confidenceScore: number;
  freshnessLabel: string;
  evidenceStatus: 'Verified' | 'Estimated' | 'Disputed' | 'Unavailable';
  metrics: Record<string, string | number>;
  evidenceRefs: GraphEvidenceRef[];
  missingFields: string[];
  contradictions: string[];
  timeline: GraphTimelineEvent[];
  sourceModules: string[];
  primaryUrl?: string;
  projectRef?: ProjectProfile;
}

export interface IntelligenceEdge {
  id: string;
  from: string;
  to: string;
  relation: GraphRelationType;
  label: string;
  confidenceScore: number;
  sourceUrl?: string;
  sourceName?: string;
  observedAt?: string;
  validFrom?: string;
  validTo?: string | null;
  verificationStatus?: 'verified' | 'source_reported' | 'estimated' | 'disputed';
}

export interface IntelligenceGraphSnapshot {
  builtAt: string;
  nodes: IntelligenceNode[];
  edges: IntelligenceEdge[];
  nodesById: Map<string, IntelligenceNode>;
  edgesByNodeId: Map<string, IntelligenceEdge[]>;
  stats: {
    totalNodes: number;
    totalEdges: number;
    duplicatesMerged: number;
    avgConfidence: number;
    nodesWithMissingEvidence: number;
    nodesWithContradictions: number;
    byType: Record<string, number>;
  };
}

export interface IntelligenceGraphInput {
  config: MasterConfig;
  coins: CoinMarketItem[];
  protocols: DefiProtocol[];
  chainTvls: ChainTvlItem[];
  dexOverview: DexOverviewItem[];
  stablecoins: StablecoinAsset[];
  vcRaises: VcRaiseItem[];
  cryptoNews: CryptoNewsItem[];
  anomalies: AnomalyEvent[];
}

function safeSlug(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
}

function makeChainNodeId(rawChain: string): string {
  const clean = rawChain.trim().toLowerCase();
  const alias: Record<string, string> = {
    eth: 'ethereum',
    'ethereum mainnet': 'ethereum',
    bsc: 'bnb',
    'bnb chain': 'bnb',
    'binance smart chain': 'bnb',
    arb: 'arbitrum',
    op: 'optimism',
    matic: 'polygon',
    pol: 'polygon',
    sol: 'solana',
    avax: 'avalanche',
  };
  return `chain:${alias[clean] || safeSlug(clean)}`;
}

export function buildIntelligenceGraph(input: IntelligenceGraphInput): IntelligenceGraphSnapshot {
  const { config, coins, protocols, chainTvls, dexOverview, stablecoins, vcRaises, cryptoNews } =
    input;

  const nodesById = new Map<string, IntelligenceNode>();
  const edges: IntelligenceEdge[] = [];
  const edgeSeen = new Set<string>();
  let duplicatesMerged = 0;

  const upsertNode = (node: IntelligenceNode): IntelligenceNode => {
    const existing = nodesById.get(node.id);
    if (!existing) {
      nodesById.set(node.id, node);
      return node;
    }
    duplicatesMerged += 1;
    // Merge metrics, evidence, timeline, modules safely without duplicating records
    const mergedRefs = [...existing.evidenceRefs];
    const seenUrls = new Set(existing.evidenceRefs.map((r) => `${r.label}|${r.url}`));
    for (const ref of node.evidenceRefs) {
      const k = `${ref.label}|${ref.url}`;
      if (!seenUrls.has(k)) {
        seenUrls.add(k);
        mergedRefs.push(ref);
      }
    }
    const mergedModules = Array.from(new Set([...existing.sourceModules, ...node.sourceModules]));
    const mergedTimeline = [...existing.timeline, ...node.timeline].slice(0, 20);
    const mergedMissing = Array.from(new Set([...existing.missingFields, ...node.missingFields]));
    const mergedContradictions = Array.from(
      new Set([...existing.contradictions, ...node.contradictions])
    );

    const updated: IntelligenceNode = {
      ...existing,
      summary: existing.summary.length >= node.summary.length ? existing.summary : node.summary,
      symbol: existing.symbol || node.symbol,
      sector: existing.sector || node.sector,
      primaryUrl: existing.primaryUrl || node.primaryUrl,
      projectRef: existing.projectRef || node.projectRef,
      confidenceScore: Math.round((existing.confidenceScore + node.confidenceScore) / 2),
      metrics: { ...existing.metrics, ...node.metrics },
      evidenceRefs: mergedRefs,
      sourceModules: mergedModules,
      timeline: mergedTimeline,
      missingFields: mergedMissing,
      contradictions: mergedContradictions,
    };
    nodesById.set(node.id, updated);
    return updated;
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  const addEdge = (
    from: string,
    to: string,
    relation: GraphRelationType,
    label: string,
    confidenceScore = 80,
    sourceUrl?: string,
    sourceName?: string
  ) => {
    if (from === to || !nodesById.has(from) || !nodesById.has(to)) return;
    const id = `${from}|${relation}|${to}`;
    if (edgeSeen.has(id)) return;
    edgeSeen.add(id);
    const derivedSource =
      sourceName ||
      (sourceUrl
        ? (() => {
            try {
              return new URL(sourceUrl).hostname.replace(/^www\./, '');
            } catch {
              return 'QRYNTEX Register';
            }
          })()
        : 'QRYNTEX Graph');
    edges.push({
      id,
      from,
      to,
      relation,
      label,
      confidenceScore,
      sourceUrl,
      sourceName: derivedSource,
      observedAt: todayIso,
      validFrom: todayIso,
      validTo: null,
      verificationStatus:
        confidenceScore >= 86
          ? 'verified'
          : confidenceScore >= 72
          ? 'source_reported'
          : 'estimated',
    });
  };

  // 1. Ecosystems & Chains (DefiLlama + curated profiles)
  for (const eco of DEFAULT_ECOSYSTEM_PROFILES) {
    const id = makeChainNodeId(eco.key);
    const tvlMatch = chainTvls.find(
      (c) =>
        c.name.toLowerCase() === eco.name.toLowerCase() ||
        c.name.toLowerCase() === eco.key.toLowerCase()
    );
    upsertNode({
      id,
      canonicalKey: resolveCanonicalEntityKey('chain', eco.key),
      type: 'chain',
      name: eco.name,
      symbol: eco.nativeToken,
      sector: eco.category,
      summary: eco.summary,
      confidenceScore: tvlMatch ? 94 : 80,
      freshnessLabel: tvlMatch ? 'Live TVL Sync' : 'Curated Profile',
      evidenceStatus: normalizeEvidenceStatus(eco.evidenceStatus),
      metrics: {
        TVL: tvlMatch ? formatUsd(tvlMatch.tvl, true) : 'Unavailable',
        tvlUsd: tvlMatch?.tvl || 0,
        Stack: eco.consensusOrStack,
        Grants: eco.grantsProgram,
      },
      evidenceRefs: [
        {
          label: `${eco.name} Official Docs`,
          url: eco.docsUrl,
          sourceType: 'curated_register',
          status: 'Verified',
          observedAt: todayIso,
        },
        ...(tvlMatch
          ? [
              {
                label: 'DefiLlama Chain TVL',
                url: 'https://defillama.com/chains',
                sourceType: 'public_api' as const,
                status: 'Source-Reported' as const,
                observedAt: todayIso,
              },
            ]
          : []),
      ],
      missingFields: tvlMatch ? [] : ['Live TVL feed not matched'],
      contradictions: [],
      timeline: [],
      sourceModules: ['ecosystems', ...(tvlMatch ? ['defi'] : [])],
      primaryUrl: eco.docsUrl || eco.explorerUrl,
    });
  }

  for (const c of chainTvls.slice(0, 20)) {
    const id = makeChainNodeId(c.name);
    if (!nodesById.has(id)) {
      upsertNode({
        id,
        canonicalKey: resolveCanonicalEntityKey('chain', c.name),
        type: 'chain',
        name: c.name,
        symbol: c.tokenSymbol || undefined,
        sector: 'Blockchain Network',
        summary: `Tracked blockchain ecosystem with ${formatUsd(c.tvl, true)} DeFi TVL indexed via DefiLlama.`,
        confidenceScore: 86,
        freshnessLabel: 'Live TVL Sync',
        evidenceStatus: 'Verified',
        metrics: { TVL: formatUsd(c.tvl, true), tvlUsd: c.tvl },
        evidenceRefs: [
          {
            label: 'DefiLlama Chain TVL',
            url: 'https://defillama.com/chains',
            sourceType: 'public_api',
            status: 'Source-Reported',
            observedAt: todayIso,
          },
        ],
        missingFields: [],
        contradictions: [],
        timeline: [],
        sourceModules: ['ecosystems', 'defi'],
        primaryUrl: 'https://defillama.com/chains',
      });
    }
  }

  // 2. Unified Projects (linked to chains, founders, investors, audits, tokenomics)
  for (const proj of config.unifiedProjects || []) {
    const pid = `project:${safeSlug(proj.slug || proj.name)}`;
    const missing: string[] = [];
    const contradictions: string[] = [];
    if (!proj.fundingTotalLabel || /undisclosed|unknown/i.test(proj.fundingTotalLabel)) {
      missing.push('Funding total undisclosed');
    }
    if (!proj.valuationLabel || /undisclosed|unknown/i.test(proj.valuationLabel)) {
      missing.push('Valuation undisclosed');
    }
    if (!proj.securityAudits.length || proj.securityAudits.every((a) => /none|pending/i.test(a))) {
      missing.push('No third-party security audit indexed');
    }
    if (!proj.governanceUrl) {
      missing.push('No public governance portal linked');
    }
    if (!proj.foundersOrTeam.length || proj.foundersOrTeam.every((f) => /undisclosed|anon/i.test(f))) {
      missing.push('Core team not publicly attributed');
    }

    const coinMatch = coins.find(
      (c) =>
        c.symbol.toLowerCase() === proj.ticker.toLowerCase() ||
        c.name.toLowerCase() === proj.name.toLowerCase()
    );
    const protocolMatch = protocols.find(
      (p) =>
        p.name.toLowerCase().includes(proj.name.toLowerCase()) ||
        (p.symbol && p.symbol.toLowerCase() === proj.ticker.toLowerCase())
    );

    if (coinMatch && proj.tokenomics.fdvLabel && coinMatch.fully_diluted_valuation) {
      const liveFdv = coinMatch.fully_diluted_valuation;
      if (/\$[0-9.]+B/i.test(proj.tokenomics.fdvLabel) && liveFdv < 100_000_000) {
        contradictions.push(
          `Curated FDV (${proj.tokenomics.fdvLabel}) diverges materially from live CoinGecko FDV (${formatUsd(liveFdv, true)}).`
        );
      }
    }

    const status = normalizeEvidenceStatus(proj.primaryEvidenceStatus);
    const confidence = Math.max(
      35,
      Math.min(
        96,
        (status === 'Verified' ? 88 : status === 'Estimated' ? 68 : 48) -
          missing.length * 4 +
          (coinMatch ? 5 : 0) +
          (protocolMatch ? 5 : 0)
      )
    );

    const timeline: GraphTimelineEvent[] = [];
    if (proj.securityAudits.length > 0 && !/none/i.test(proj.securityAudits[0])) {
      timeline.push({
        date: proj.lastChecked || todayIso,
        label: 'Security Audits Indexed',
        detail: `Audited by ${proj.securityAudits.join(', ')}`,
        sourceLabel: 'Security Register',
        sourceUrl: proj.docsUrl || proj.websiteUrl,
        kind: 'audit',
      });
    }
    if (coinMatch) {
      timeline.push({
        date: todayIso,
        label: 'Live Spot Telemetry',
        detail: `${coinMatch.symbol.toUpperCase()} at ${formatUsd(coinMatch.current_price)} (${formatPercent(
          coinMatch.price_change_percentage_24h
        )} 24h)`,
        sourceLabel: 'CoinGecko Markets',
        sourceUrl: `https://www.coingecko.com/en/coins/${coinMatch.id}`,
        kind: 'market',
      });
    }

    upsertNode({
      id: pid,
      canonicalKey: resolveCanonicalEntityKey('project', proj.slug || proj.name),
      type: 'project',
      name: proj.name,
      symbol: proj.ticker,
      sector: proj.category,
      summary: proj.overview,
      confidenceScore: confidence,
      freshnessLabel: coinMatch || protocolMatch ? 'Live + Curated' : `Checked ${proj.lastChecked}`,
      evidenceStatus: status,
      metrics: {
        Status: proj.productStatus,
        Funding: proj.fundingTotalLabel || 'Undisclosed',
        Valuation: proj.valuationLabel || 'Undisclosed',
        ...(coinMatch
          ? {
              Price: formatUsd(coinMatch.current_price),
              '24h Δ': formatPercent(coinMatch.price_change_percentage_24h),
              'Market Cap': formatUsd(coinMatch.market_cap, true),
              priceChange24h: coinMatch.price_change_percentage_24h,
            }
          : {}),
        ...(protocolMatch
          ? {
              TVL: formatUsd(protocolMatch.tvl, true),
              'TVL 7d Δ': formatPercent(protocolMatch.change_7d || 0),
              tvlUsd: protocolMatch.tvl,
            }
          : {}),
      },
      evidenceRefs: proj.evidenceSources.map((s) => ({
        label: s.label,
        url: s.url,
        sourceType: 'curated_register',
        status: normalizeEvidenceStatus(s.status) === 'Verified' ? 'Verified' : 'Source-Reported',
        observedAt: s.lastChecked || todayIso,
      })),
      missingFields: missing,
      contradictions,
      timeline,
      sourceModules: [
        'projects',
        ...(coinMatch ? ['market'] : []),
        ...(protocolMatch ? ['defi'] : []),
      ],
      primaryUrl: proj.websiteUrl || proj.docsUrl,
      projectRef: proj,
    });

    // Link chains
    for (const c of proj.chains) {
      const cid = makeChainNodeId(c);
      if (nodesById.has(cid)) {
        addEdge(pid, cid, 'deployed_on', `Deployed on ${c}`, 90, proj.explorerUrl);
      }
    }

    // Link founders/teams
    for (const member of proj.foundersOrTeam) {
      if (/undisclosed|anonymous|unknown/i.test(member)) continue;
      const fid = `founder:${safeSlug(member)}`;
      upsertNode({
        id: fid,
        canonicalKey: resolveCanonicalEntityKey('org', member),
        type: 'founder',
        name: member,
        sector: 'Core Team / Founder',
        summary: `Publicly attributed contributor or organization associated with ${proj.name}.`,
        confidenceScore: 76,
        freshnessLabel: `Checked ${proj.lastChecked}`,
        evidenceStatus: 'Estimated',
        metrics: { Project: proj.name },
        evidenceRefs: [
          {
            label: `${proj.name} Team Attribution`,
            url: proj.docsUrl || proj.websiteUrl,
            sourceType: 'curated_register',
            status: 'Source-Reported',
            observedAt: proj.lastChecked || todayIso,
          },
        ],
        missingFields: [],
        contradictions: [],
        timeline: [],
        sourceModules: ['projects'],
        primaryUrl: proj.websiteUrl,
      });
      addEdge(pid, fid, 'founded_by', 'Built by', 78, proj.docsUrl);
    }
  }

  // 3. VC Investors & Fundraising Rounds
  for (const vc of config.vcInvestors || []) {
    const vid = `investor:${safeSlug(vc.name)}`;
    upsertNode({
      id: vid,
      canonicalKey: resolveCanonicalEntityKey('org', vc.name),
      type: 'investor',
      name: vc.name,
      sector: vc.primarySectors.slice(0, 2).join(', '),
      summary: vc.description || `${vc.tier} Web3 venture investor based in ${vc.hqRegion} focusing on ${vc.primarySectors.join(', ')}.`,
      confidenceScore: 84,
      freshnessLabel: 'Curated Directory',
      evidenceStatus: 'Verified',
      metrics: {
        Tier: vc.tier,
        Focus: vc.aumOrFocus,
        'Recent Deals': vc.recentInvestmentCount,
        Region: vc.hqRegion,
      },
      evidenceRefs: [
        {
          label: `${vc.name} Official`,
          url: vc.websiteUrl,
          sourceType: 'curated_register',
          status: 'Verified',
          observedAt: todayIso,
        },
      ],
      missingFields: [],
      contradictions: [],
      timeline: [],
      sourceModules: ['vcs', 'fundraising'],
      primaryUrl: vc.websiteUrl,
    });

    for (const portfolio of vc.notablePortfolio) {
      const targetProj = `project:${safeSlug(portfolio)}`;
      if (nodesById.has(targetProj)) {
        addEdge(vid, targetProj, 'invested_in', 'Portfolio Backer', 82, vc.sourceUrl);
      }
    }
  }

  for (const raise of vcRaises.slice(0, 45)) {
    const rid = `round:${safeSlug(raise.name)}-${safeSlug(raise.round)}`;
    const dateStr = raise.date ? new Date(raise.date * 1000).toISOString().slice(0, 10) : todayIso;
    const pid = `project:${safeSlug(raise.name)}`;
    upsertNode({
      id: rid,
      canonicalKey: resolveCanonicalEntityKey('org', `${raise.name}-${raise.round}`),
      type: 'funding_round',
      name: `${raise.name} — ${raise.round}`,
      sector: raise.category,
      summary: `${raise.name} raised ${
        raise.amount !== null ? `$${raise.amount}M` : 'an undisclosed amount'
      } in ${raise.round} (${dateStr}).`,
      confidenceScore: raise.sourceUrl ? 85 : 65,
      freshnessLabel: `Round ${dateStr}`,
      evidenceStatus: raise.amount !== null ? 'Verified' : 'Estimated',
      metrics: {
        Amount: raise.amount !== null ? `$${raise.amount}M` : 'Undisclosed',
        Round: raise.round,
        Date: dateStr,
        ...(raise.valuation ? { Valuation: raise.valuation } : {}),
      },
      evidenceRefs: raise.sourceUrl
        ? [
            {
              label: raise.source || 'Funding Disclosure',
              url: raise.sourceUrl,
              sourceType: 'public_api',
              status: 'Source-Reported',
              observedAt: dateStr,
            },
          ]
        : [],
      missingFields: [
        ...(raise.amount === null ? ['Raise amount undisclosed'] : []),
        ...(raise.leadInvestors.length === 0 ? ['Lead investors undisclosed'] : []),
        ...(!raise.sourceUrl ? ['Primary round source link missing'] : []),
      ],
      contradictions: [],
      timeline: [
        {
          date: dateStr,
          label: `${raise.round} Round`,
          detail: `${raise.amount !== null ? `$${raise.amount}M` : 'Undisclosed'} · Lead: ${
            raise.leadInvestors.join(', ') || 'Undisclosed'
          }`,
          sourceLabel: raise.source || 'Fundraising Feed',
          sourceUrl: raise.sourceUrl,
          kind: 'funding',
        },
      ],
      sourceModules: ['fundraising'],
      primaryUrl: raise.sourceUrl,
    });

    if (nodesById.has(pid)) {
      addEdge(pid, rid, 'raised_in', `${raise.round} Round`, 86, raise.sourceUrl);
      const pNode = nodesById.get(pid);
      pNode?.timeline.push({
        date: dateStr,
        label: `${raise.round} Funding`,
        detail: `${raise.amount !== null ? `$${raise.amount}M` : 'Undisclosed'}`,
        sourceLabel: raise.source || 'Fundraising Register',
        sourceUrl: raise.sourceUrl,
        kind: 'funding',
      });
    }

    for (const inv of raise.leadInvestors) {
      const invId = `investor:${safeSlug(inv)}`;
      if (!nodesById.has(invId)) {
        upsertNode({
          id: invId,
          canonicalKey: resolveCanonicalEntityKey('org', inv),
          type: 'investor',
          name: inv,
          sector: 'Venture Investor',
          summary: `Lead investor observed in ${raise.name} ${raise.round}.`,
          confidenceScore: 75,
          freshnessLabel: `Seen ${dateStr}`,
          evidenceStatus: 'Estimated',
          metrics: { 'Latest Deal': raise.name },
          evidenceRefs: raise.sourceUrl
            ? [
                {
                  label: raise.source || 'Round Filing',
                  url: raise.sourceUrl,
                  sourceType: 'public_api',
                  status: 'Source-Reported',
                  observedAt: dateStr,
                },
              ]
            : [],
          missingFields: [],
          contradictions: [],
          timeline: [],
          sourceModules: ['fundraising', 'vcs'],
          primaryUrl: raise.sourceUrl,
        });
      }
      addEdge(invId, rid, 'invested_in', 'Led / Participated', 82, raise.sourceUrl);
      if (nodesById.has(pid)) {
        addEdge(invId, pid, 'invested_in', `Backed (${raise.round})`, 80, raise.sourceUrl);
      }
    }

    for (const ch of raise.chains) {
      const cid = makeChainNodeId(ch);
      if (nodesById.has(cid)) {
        addEdge(rid, cid, 'deployed_on', `Ecosystem: ${ch}`, 78, raise.sourceUrl);
      }
    }
  }

  // 4. Live Market Tokens (CoinGecko Top 40)
  for (const coin of coins.slice(0, 40)) {
    const tid = `token:${safeSlug(coin.symbol)}`;
    upsertNode({
      id: tid,
      canonicalKey: resolveCanonicalEntityKey('token', coin.symbol),
      type: 'token',
      name: coin.name,
      symbol: coin.symbol.toUpperCase(),
      sector: 'Digital Asset',
      summary: `${coin.name} (${coin.symbol.toUpperCase()}) ranked #${
        coin.market_cap_rank
      } with live spot price ${formatUsd(coin.current_price)} (${formatPercent(
        coin.price_change_percentage_24h
      )} 24h) and ${formatUsd(coin.market_cap, true)} market cap.`,
      confidenceScore: 92,
      freshnessLabel: 'Live Market Feed',
      evidenceStatus: 'Verified',
      metrics: {
        Rank: `#${coin.market_cap_rank}`,
        Price: formatUsd(coin.current_price),
        '24h Δ': formatPercent(coin.price_change_percentage_24h),
        'Market Cap': formatUsd(coin.market_cap, true),
        Volume: formatUsd(coin.total_volume, true),
        priceChange24h: coin.price_change_percentage_24h,
        marketCapUsd: coin.market_cap,
      },
      evidenceRefs: [
        {
          label: 'CoinGecko Spot Markets',
          url: `https://www.coingecko.com/en/coins/${coin.id}`,
          sourceType: 'public_api',
          status: 'Source-Reported',
          observedAt: todayIso,
        },
      ],
      missingFields: [],
      contradictions: [],
      timeline: [
        {
          date: todayIso,
          label: '24h Market Snapshot',
          detail: `${formatUsd(coin.current_price)} (${formatPercent(coin.price_change_percentage_24h)}) · Vol ${formatUsd(coin.total_volume, true)}`,
          sourceLabel: 'CoinGecko',
          sourceUrl: `https://www.coingecko.com/en/coins/${coin.id}`,
          kind: 'market',
        },
      ],
      sourceModules: ['market'],
      primaryUrl: `https://www.coingecko.com/en/coins/${coin.id}`,
    });

    // Connect token -> project if symbol matches
    for (const n of nodesById.values()) {
      if (n.type === 'project' && n.symbol?.toLowerCase() === coin.symbol.toLowerCase()) {
        addEdge(tid, n.id, 'token_of', 'Native Token', 92, `https://www.coingecko.com/en/coins/${coin.id}`);
      }
    }
  }

  // 5. DeFi Protocols (Top 30 by TVL)
  for (const proto of protocols.slice(0, 30)) {
    const id = `protocol:${safeSlug(proto.slug || proto.name)}`;
    upsertNode({
      id,
      canonicalKey: resolveCanonicalEntityKey('protocol', proto.name),
      type: 'protocol',
      name: proto.name,
      symbol: proto.symbol && proto.symbol !== '-' ? proto.symbol : undefined,
      sector: proto.category,
      summary: `${proto.name} (${proto.category}) secures ${formatUsd(
        proto.tvl,
        true
      )} TVL across ${proto.chains.slice(0, 4).join(', ')} (${formatPercent(
        proto.change_7d || 0
      )} 7d).`,
      confidenceScore: 91,
      freshnessLabel: 'Live DefiLlama TVL',
      evidenceStatus: 'Verified',
      metrics: {
        TVL: formatUsd(proto.tvl, true),
        '1d Δ': proto.change_1d !== null ? formatPercent(proto.change_1d) : '—',
        '7d Δ': proto.change_7d !== null ? formatPercent(proto.change_7d) : '—',
        tvlUsd: proto.tvl,
        change7d: proto.change_7d || 0,
      },
      evidenceRefs: [
        {
          label: 'DefiLlama Protocol TVL',
          url: proto.url || 'https://defillama.com',
          sourceType: 'public_api',
          status: 'Source-Reported',
          observedAt: todayIso,
        },
      ],
      missingFields: [],
      contradictions: [],
      timeline: [],
      sourceModules: ['defi'],
      primaryUrl: proto.url || 'https://defillama.com',
    });

    for (const ch of proto.chains.slice(0, 5)) {
      const cid = makeChainNodeId(ch);
      if (nodesById.has(cid)) {
        addEdge(id, cid, 'deployed_on', `TVL on ${ch}`, 89, proto.url);
      }
    }
  }

  // 6. Exchanges & DEXs
  for (const dex of dexOverview.slice(0, 10)) {
    const eid = `exchange:${safeSlug(dex.name)}`;
    upsertNode({
      id: eid,
      canonicalKey: resolveCanonicalEntityKey('protocol', dex.displayName || dex.name),
      type: 'exchange',
      name: dex.displayName || dex.name,
      sector: 'Decentralized Exchange',
      summary: `DEX venue clearing ${formatUsd(dex.total24h, true)} 24h volume across ${dex.chains.slice(0, 4).join(', ')}.`,
      confidenceScore: 89,
      freshnessLabel: 'Live DEX Volume',
      evidenceStatus: 'Verified',
      metrics: {
        '24h Vol': formatUsd(dex.total24h, true),
        '1d Δ': dex.change_1d !== null ? formatPercent(dex.change_1d) : '—',
        Chains: dex.chains.length,
      },
      evidenceRefs: [
        {
          label: 'DefiLlama DEX Overview',
          url: dex.url || 'https://defillama.com/dexs',
          sourceType: 'public_api',
          status: 'Source-Reported',
          observedAt: todayIso,
        },
      ],
      missingFields: [],
      contradictions: [],
      timeline: [],
      sourceModules: ['exchanges', 'defi'],
      primaryUrl: dex.url || 'https://defillama.com/dexs',
    });
    for (const ch of dex.chains.slice(0, 4)) {
      const cid = makeChainNodeId(ch);
      if (nodesById.has(cid)) {
        addEdge(eid, cid, 'hosted_on', `Trades on ${ch}`, 85, dex.url);
      }
    }
  }

  // 7. Token Unlocks, Launches & Airdrops (Campaigns)
  for (const air of config.airdrops.slice(0, 12)) {
    const id = `campaign:${safeSlug(air.id)}`;
    upsertNode({
      id,
      canonicalKey: resolveCanonicalEntityKey('project', air.name),
      type: 'campaign',
      name: air.name,
      sector: air.campaignType || 'Airdrop Campaign',
      summary: air.description,
      confidenceScore: 78,
      freshnessLabel: air.lastChecked ? `Checked ${air.lastChecked}` : 'Active Tracker',
      evidenceStatus: normalizeEvidenceStatus(air.evidenceStatus || 'Estimated'),
      metrics: {
        Status: air.status,
        Cost: air.estimatedCost,
        Tasks: air.tasks.length,
      },
      evidenceRefs: air.sourceUrl
        ? [
            {
              label: 'Official Campaign Source',
              url: air.sourceUrl,
              sourceType: 'curated_register',
              status: 'Source-Reported',
              observedAt: air.lastChecked || todayIso,
            },
          ]
        : [],
      missingFields: air.sourceUrl ? [] : ['Official campaign URL missing'],
      contradictions: [],
      timeline: [],
      sourceModules: ['alpha'],
      primaryUrl: air.sourceUrl,
    });
    const cid = makeChainNodeId(air.ecosystem);
    if (nodesById.has(cid)) addEdge(id, cid, 'hosted_on', `Runs on ${air.ecosystemLabel}`, 84);
  }

  for (const unl of config.tokenUnlocks.slice(0, 12)) {
    const cid = makeChainNodeId(unl.chain);
    const tid = `token:${safeSlug(unl.token)}`;
    if (nodesById.has(tid)) {
      nodesById.get(tid)?.timeline.push({
        date: unl.unlockDate,
        label: `Token Unlock (${unl.percentOfSupply}%)`,
        detail: `${formatUsd(unl.unlockValueUsd, true)} · ${unl.allocationType}`,
        sourceLabel: 'Unlock Schedule',
        sourceUrl: unl.sourceUrl,
        kind: 'unlock',
      });
    } else if (nodesById.has(cid)) {
      const chCfg = CHAIN_CONFIGS[unl.chain];
      nodesById.get(cid)?.timeline.push({
        date: unl.unlockDate,
        label: `${unl.token} Unlock (${unl.percentOfSupply}%)`,
        detail: `${formatUsd(unl.unlockValueUsd, true)} on ${chCfg?.shortName || unl.chain}`,
        sourceLabel: 'Unlock Schedule',
        sourceUrl: unl.sourceUrl,
        kind: 'unlock',
      });
    }
  }

  // 8. Global Events
  for (const evt of config.events.slice(0, 15)) {
    const id = `event:${safeSlug(evt.name)}`;
    upsertNode({
      id,
      canonicalKey: resolveCanonicalEntityKey('org', evt.name),
      type: 'event',
      name: evt.name,
      sector: evt.eventType,
      summary: evt.description,
      confidenceScore: 84,
      freshnessLabel: evt.dateRange,
      evidenceStatus: 'Verified',
      metrics: { Dates: evt.dateRange, Location: evt.location, Type: evt.eventType },
      evidenceRefs: [
        {
          label: 'Event Portal',
          url: evt.url,
          sourceType: 'curated_register',
          status: 'Verified',
          observedAt: todayIso,
        },
      ],
      missingFields: [],
      contradictions: [],
      timeline: [],
      sourceModules: ['events'],
      primaryUrl: evt.url,
    });
    if (evt.chain !== 'all') {
      const cid = makeChainNodeId(evt.chain);
      if (nodesById.has(cid)) addEdge(id, cid, 'hosted_on', `Ecosystem Event`, 84, evt.url);
    }
  }

  // 9. Stablecoins linked into graph (peg anomalies & supply)
  for (const st of stablecoins.slice(0, 8)) {
    const sid = `token:${safeSlug(st.symbol)}`;
    const driftPct = Math.abs((st.price || 1) - 1) * 100;
    upsertNode({
      id: sid,
      canonicalKey: resolveCanonicalEntityKey('token', st.symbol),
      type: 'token',
      name: st.name,
      symbol: st.symbol.toUpperCase(),
      sector: 'Stablecoin',
      summary: `${st.name} (${st.symbol}) stablecoin with ${formatUsd(
        st.circulatingUsd,
        true
      )} circulating supply (${st.pegMechanism}).`,
      confidenceScore: driftPct >= 0.75 ? 72 : 93,
      freshnessLabel: 'Live Peg Monitor',
      evidenceStatus: driftPct >= 0.75 ? 'Disputed' : 'Verified',
      metrics: {
        Price: `$${st.price.toFixed(4)}`,
        Supply: formatUsd(st.circulatingUsd, true),
        Chains: st.chainsCount,
        'Peg Drift': `${driftPct.toFixed(2)}%`,
      },
      evidenceRefs: [
        {
          label: 'DefiLlama Stablecoins',
          url: 'https://defillama.com/stablecoins',
          sourceType: 'public_api',
          status: 'Source-Reported',
          observedAt: todayIso,
        },
      ],
      missingFields: [],
      contradictions:
        driftPct >= 0.75
          ? [`Stablecoin peg deviation detected: $${st.price.toFixed(4)} (${driftPct.toFixed(2)}% off $1.00).`]
          : [],
      timeline: [],
      sourceModules: ['market', 'defi'],
      primaryUrl: 'https://defillama.com/stablecoins',
    });
  }

  // 10. Link recent News wires to matching entity nodes
  const matchableEntities = Array.from(nodesById.values()).filter(
    (n) => n.type === 'project' || n.type === 'chain' || n.type === 'protocol'
  );
  for (const item of cryptoNews.slice(0, 20)) {
    const nid = `news:${safeSlug(item.id || item.title)}`;
    const pubDate = item.published_on
      ? new Date(item.published_on * 1000).toISOString().slice(0, 10)
      : todayIso;
    const hay = `${item.title} ${item.body}`.toLowerCase();

    const matched: IntelligenceNode[] = [];
    for (const ent of matchableEntities) {
      if (ent.name.length >= 4 && hay.includes(ent.name.toLowerCase())) {
        matched.push(ent);
      }
      if (matched.length >= 3) break;
    }

    if (matched.length > 0) {
      upsertNode({
        id: nid,
        canonicalKey: `news:${safeSlug(item.title)}`,
        type: 'news',
        name: item.title,
        sector: item.source,
        summary: item.body.slice(0, 220),
        confidenceScore: 79,
        freshnessLabel: `Published ${pubDate}`,
        evidenceStatus: 'Estimated',
        metrics: { Source: item.source, Date: pubDate },
        evidenceRefs: [
          {
            label: item.source,
            url: item.url,
            sourceType: 'rss_wire',
            status: 'Source-Reported',
            observedAt: pubDate,
          },
        ],
        missingFields: [],
        contradictions: [],
        timeline: [],
        sourceModules: ['news'],
        primaryUrl: item.url,
      });

      for (const ent of matched) {
        addEdge(nid, ent.id, 'reported_about', `Mentions ${ent.name}`, 74, item.url);
        ent.timeline.push({
          date: pubDate,
          label: item.title.slice(0, 72),
          detail: item.source,
          sourceLabel: item.source,
          sourceUrl: item.url,
          kind: 'news',
        });
      }
    }
  }

  // Sort timelines descending
  for (const node of nodesById.values()) {
    node.timeline.sort((a, b) => b.date.localeCompare(a.date));
  }

  const edgesByNodeId = new Map<string, IntelligenceEdge[]>();
  for (const e of edges) {
    if (!edgesByNodeId.has(e.from)) edgesByNodeId.set(e.from, []);
    if (!edgesByNodeId.has(e.to)) edgesByNodeId.set(e.to, []);
    edgesByNodeId.get(e.from)!.push(e);
    edgesByNodeId.get(e.to)!.push(e);
  }

  const allNodes = Array.from(nodesById.values()).sort(
    (a, b) => b.confidenceScore - a.confidenceScore
  );
  const byType: Record<string, number> = {};
  for (const n of allNodes) {
    byType[n.type] = (byType[n.type] || 0) + 1;
  }

  return {
    builtAt: new Date().toISOString(),
    nodes: allNodes,
    edges,
    nodesById,
    edgesByNodeId,
    stats: {
      totalNodes: allNodes.length,
      totalEdges: edges.length,
      duplicatesMerged,
      avgConfidence:
        allNodes.length > 0
          ? Math.round(allNodes.reduce((s, n) => s + n.confidenceScore, 0) / allNodes.length)
          : 0,
      nodesWithMissingEvidence: allNodes.filter((n) => n.missingFields.length > 0).length,
      nodesWithContradictions: allNodes.filter((n) => n.contradictions.length > 0).length,
      byType,
    },
  };
}

export function searchIntelligenceGraph(
  graph: IntelligenceGraphSnapshot,
  query: string,
  typeFilter: GraphEntityType | 'all' = 'all',
  limit = 40
): IntelligenceNode[] {
  const q = query.trim().toLowerCase();
  return graph.nodes
    .filter((n) => {
      if (typeFilter !== 'all' && n.type !== typeFilter) return false;
      if (!q) return true;
      return `${n.name} ${n.symbol || ''} ${n.sector || ''} ${n.summary}`.toLowerCase().includes(q);
    })
    .slice(0, limit);
}

export function getEntityNeighbours(
  graph: IntelligenceGraphSnapshot,
  nodeId: string
): Array<{ edge: IntelligenceEdge; node: IntelligenceNode; direction: 'outgoing' | 'incoming' }> {
  const relEdges = graph.edgesByNodeId.get(nodeId) || [];
  const out: Array<{
    edge: IntelligenceEdge;
    node: IntelligenceNode;
    direction: 'outgoing' | 'incoming';
  }> = [];
  for (const edge of relEdges) {
    const otherId = edge.from === nodeId ? edge.to : edge.from;
    const node = graph.nodesById.get(otherId);
    if (!node) continue;
    out.push({ edge, node, direction: edge.from === nodeId ? 'outgoing' : 'incoming' });
  }
  return out;
}

export function formatEntityReportMarkdown(
  node: IntelligenceNode,
  neighbours: Array<{ edge: IntelligenceEdge; node: IntelligenceNode }>
): string {
  const metricLines = Object.entries(node.metrics)
    .filter(([k]) => !/Usd$|change7d$|priceChange24h$/.test(k))
    .map(([k, v]) => `- **${k}:** ${v}`)
    .join('\n');
  const relLines = neighbours
    .slice(0, 12)
    .map((r) => `- ${r.edge.label} → **${r.node.name}** (${r.node.type})`)
    .join('\n');
  const srcLines = node.evidenceRefs
    .map((r) => `- [${r.label}](${r.url}) — *${r.status}* (${r.observedAt})`)
    .join('\n');
  const missingLines =
    node.missingFields.length > 0
      ? node.missingFields.map((m) => `- ${m}`).join('\n')
      : '- No critical disclosure gaps flagged.';
  const contraLines =
    node.contradictions.length > 0
      ? node.contradictions.map((c) => `- ${c}`).join('\n')
      : '- None detected across indexed feeds.';

  return [
    `# QRYNTEX Intelligence Brief: ${node.name}${node.symbol ? ` (${node.symbol})` : ''}`,
    `**Entity Type:** ${node.type} | **Confidence:** ${node.confidenceScore}/100 | **Status:** ${node.evidenceStatus} | **Freshness:** ${node.freshnessLabel}`,
    '',
    `## Executive Summary`,
    node.summary,
    '',
    `## Key Metrics (${Object.keys(node.metrics).length} fields)`,
    metricLines || '- No live metrics attached.',
    '',
    `## Graph Relationships (${neighbours.length})`,
    relLines || '- No linked entities yet.',
    '',
    `## Missing or Incomplete Evidence`,
    missingLines,
    '',
    `## Contradictory Signals`,
    contraLines,
    '',
    `## Primary Evidence & Sources`,
    srcLines || '- No external source URLs indexed.',
    '',
    `*Generated strictly from QRYNTEX evidence graph (${formatCompactNumber(node.evidenceRefs.length)} sources). Informational only — not financial advice.*`,
  ].join('\n');
}
