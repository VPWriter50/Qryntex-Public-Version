import { CHAIN_CONFIGS } from '../data/chains';
import type { ChainKey, ModuleId } from '../types';
import type { AiResearchBrief } from './aiBrief';
import { sanitizeExternalUrl } from './links';

export const PUBLIC_APP_URL =
  'https://ais-pre-xklr3e3nn5skrz4a34oer4-349114588874.asia-east1.run.app';

export const MODULE_SEO_META: Record<
  ModuleId,
  { title: string; description: string; shortName: string }
> = {
  intelligence: {
    shortName: 'QRYNTEX 3.0 Intelligence OS',
    title: 'Qryntex — Crypto Intelligence OS, Live AI Q&A & Entity Graph',
    description:
      'Ask any crypto question grounded in live prices, DeFi yields, stablecoin pegs, VC rounds, entity graph links, and multi-signal alerts across 76 free APIs and protocol adapters.',
  },
  market: {
    shortName: 'Multi-Chain Market Pulse',
    title: 'Qryntex — Live 9-Exchange Crypto Markets, DEX & VC Pulse',
    description:
      'Live Binance, Coinbase, Kraken, OKX, Crypto.com, Bybit, Bitget, Gate.io & KuCoin Spot price matrix plus global market cap, stablecoins, DEX pairs, and VC rounds.',
  },
  binance: {
    shortName: 'Binance Markets Intelligence',
    title: 'Qryntex — Binance Spot Markets, Charts & Order Book',
    description:
      'Live read-only Binance Spot pairs, OHLCV candlestick charts, synchronized order books, trades, and quantitative indicators.',
  },
  projects: {
    shortName: 'Projects Intelligence',
    title: 'Qryntex — Web3 Projects 360° Evidence Directory',
    description:
      'Explore 360-degree project scorecards, team transparency, tokenomics, and verified source registers across Web3.',
  },
  ecosystems: {
    shortName: 'Ecosystems & Chains Hub',
    title: 'Qryntex — Top 30+ Blockchains TVL & Gas Tracker',
    description:
      'Compare chain TVL, live RPC gas costs, and active protocols across Ethereum, Base, Solana, Arbitrum, and 30+ networks.',
  },
  defi: {
    shortName: 'DeFi, Yields & RWA',
    title: 'Qryntex — Multi-Chain DeFi Yields, TVL & RWA Explorer',
    description:
      'Analyze multi-chain DeFi protocol TVL, APY yield pools, and tokenized Real-World Assets with provenance checks.',
  },
  security: {
    shortName: 'Security & Rug Scanner',
    title: 'Qryntex — Contract Security Scanner & Exploit Feed',
    description:
      'Scan ERC-20 and Solana SPL token contracts for honeypots, taxes, and mint authority alongside live DefiLlama DeFi exploit alerts.',
  },
  exchanges: {
    shortName: 'Exchanges Leaderboard',
    title: 'Qryntex — Spot, Derivatives & DEX Venue Leaderboard',
    description:
      'Compare Spot CEX trust metrics, Perpetual & Futures Derivatives open interest, DEX volume, and direct venue terminals.',
  },
  alpha: {
    shortName: 'Airdrops, Unlocks & Grants',
    title: 'Qryntex — Web3 Airdrops, Token Unlocks & DAO Grants',
    description:
      'Track active ecosystem airdrops, upcoming token unlocks, DAO governance votes, and builder grant programs.',
  },
  launchpads: {
    shortName: 'Launchpads & IDO/ICO',
    title: 'Qryntex — Web3 Launchpads & Verified Token Sales',
    description:
      'Monitor active and upcoming IDO, ICO, and IEO token sales alongside vetted Web3 launchpad platforms.',
  },
  fundraising: {
    shortName: 'Fundraising & VC Rounds',
    title: 'Qryntex — Crypto VC Fundraising & Rounds Tracker',
    description:
      'Track Seed, Series A, and strategic crypto venture rounds with lead investors, valuations, and source links.',
  },
  vcs: {
    shortName: 'VCs & Investors Directory',
    title: 'Qryntex — Crypto VC & Institutional Investors Directory',
    description:
      'Browse active Web3 venture funds, investment focus areas, portfolio rounds, and verified links.',
  },
  news: {
    shortName: 'Live Crypto News',
    title: 'Qryntex — Real-Time Multi-Source Crypto News Feed',
    description:
      'Follow real-time crypto headlines aggregated from trusted publications and ecosystem announcement channels.',
  },
  articles: {
    shortName: 'Articles & Research Academy',
    title: 'Qryntex — Crypto Research Intelligence & Academy',
    description:
      'Read curated Web3 research notes, multi-publisher story groupings, and structured AI research summaries.',
  },
  events: {
    shortName: 'Events & Hackathons',
    title: 'Qryntex — Global Web3 Conferences & Hackathons',
    description:
      'Discover upcoming global blockchain summits, developer hackathons, and builder ecosystem meetups.',
  },
  points: {
    shortName: 'Points & Community',
    title: 'Qryntex — Points & Community Engagement Programme',
    description:
      'Earn verified contributor points across X (@QryntexHQ), LinkedIn, Telegram, daily check-ins, and original Web3 research.',
  },
  profiler: {
    shortName: 'Wallet Profiler & Resolver',
    title: 'Qryntex — Multi-Chain Wallet Profiler & ENS Resolver',
    description:
      'Inspect wallet balances, ENS names, and token holdings across Ethereum, Base, Arbitrum, Optimism, and Polygon.',
  },
  swap: {
    shortName: 'Swap & Bridge Directory',
    title: 'Qryntex — Verified DEX Aggregators & Cross-Chain Bridges',
    description:
      'Find vetted non-custodial DEX aggregators, native DEXs, and cross-chain bridges with direct official links.',
  },
  tools: {
    shortName: 'Trader & Dev Tools',
    title: 'Qryntex — Web3 Developer & Trader Utilities Suite',
    description:
      'Calculate Impermanent Loss, convert Wei/Gwei/ETH, compute Keccak256 hashes, and encode EVM calldata free.',
  },
  'global-markets': {
    shortName: 'Global Markets',
    title: 'Qryntex Global Markets Intelligence',
    description: 'Historical macroeconomic intelligence and a 14-region exchange coverage and licensing register.',
  },
  network: {
    shortName: 'Qryntex Network Testnet',
    title: 'Qryntex Network — Experimental L2 Testnet',
    description: 'Qryntex OP Stack Layer 2 development roadmap and non-commercial testnet status.',
  },
  company: {
    shortName: 'Company & Data Sources',
    title: 'Qryntex — Platform Methodology & 76 Open Data Sources',
    description:
      'Review Qryntex early-stage pilot scope, methodology, official channels, and live health probe across 76 public data APIs and DeFi protocol adapters.',
  },
};

const VALID_MODULES = new Set<ModuleId>(Object.keys(MODULE_SEO_META) as ModuleId[]);

export function isValidModuleId(value: string | null): value is ModuleId {
  return Boolean(value && VALID_MODULES.has(value as ModuleId));
}

export function isValidChainKey(value: string | null): value is ChainKey {
  return Boolean(value && Object.prototype.hasOwnProperty.call(CHAIN_CONFIGS, value));
}

export function getAppOriginBase(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${window.location.pathname}`;
  }
  return `${PUBLIC_APP_URL}/`;
}

export interface ShareUrlParams {
  module?: ModuleId;
  chain?: ChainKey;
  projectSlug?: string;
  address?: string;
  q?: string;
}

export function buildShareUrl(params: ShareUrlParams): string {
  const base = getAppOriginBase();
  const query = new URLSearchParams();
  if (params.module && params.module !== 'market') {
    query.set('module', params.module);
  } else if (params.module === 'market' && (params.chain && params.chain !== 'all')) {
    query.set('module', 'market');
  }
  if (params.chain && params.chain !== 'all') {
    query.set('chain', params.chain);
  }
  if (params.projectSlug) {
    query.set('project', params.projectSlug);
  }
  if (params.address) {
    query.set('address', params.address);
  }
  if (params.q && params.q.trim()) {
    query.set('q', params.q.trim().slice(0, 180));
  }
  const qs = query.toString();
  return qs ? `${base}?${qs}` : base;
}

export function buildSocialIntentUrls(shareUrl: string, text: string, title = 'Qryntex Intelligence') {
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(text);
  const encodedTitle = encodeURIComponent(title);

  return {
    x: sanitizeExternalUrl(`https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`),
    telegram: sanitizeExternalUrl(`https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`),
    linkedin: sanitizeExternalUrl(`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`),
    reddit: sanitizeExternalUrl(`https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedTitle}`),
  };
}

export function formatAiBriefAsText(brief: AiResearchBrief, shareUrl: string): string {
  const facts = brief.verifiedFacts.map((f) => `- ${f.text} [${f.sourceLabel}]`).join('\n');
  const interp = brief.interpretation.map((i) => `- ${i}`).join('\n');
  const risks = brief.risksAndUncertainties.map((r) => `- ${r}`).join('\n');
  return [
    `${brief.title} (${brief.scopeLabel})`,
    `Verdict: ${brief.verdict} | Market Impact: ${brief.marketImpact}`,
    '',
    brief.executiveSummary,
    '',
    '1) Verified Facts:',
    facts,
    '',
    '2) Interpretation:',
    interp,
    '',
    '3) Risks & Uncertainties:',
    risks,
    '',
    `${brief.attributionLabel}`,
    `Explore live terminal: ${shareUrl}`,
  ].join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): void {
  const escapeCell = (val: string | number | null | undefined): string => {
    const raw = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(raw)) {
      return `"${raw.replace(/"/g, '""')}"`;
    }
    return raw;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
