import { fetchStablecoins } from './api';
import { recordHealthLog } from './healthRegistry';
import type { DataProvenanceState } from '../types';

export type ProtocolKey =
  | 'aave'
  | 'morpho'
  | 'uniswap'
  | 'lido'
  | 'circle'
  | 'pendle'
  | 'raydium'
  | 'jupiter'
  | 'hyperliquid';

export interface ProtocolSourceMeta {
  key: ProtocolKey;
  label: string;
  sourceName: string;
  sourceUrl: string;
  docsUrl: string;
  status: DataProvenanceState;
  fetchedAt: string;
  observedAt: string | null;
  latencyMs: number | null;
  recordCount: number;
  errorDetail?: string;
  methodology: string;
  cadenceNote: string;
  rateType: 'instantaneous' | '7d_sma' | '7d_realized' | 'snapshot' | 'mixed';
}

export interface AaveReserveRow {
  id: string;
  chainName: string;
  chainId: number;
  marketName: string;
  marketAddress: string;
  marketSizeUsd: number | null;
  marketAvailableLiquidityUsd: number | null;
  symbol: string;
  tokenName: string;
  tokenAddress: string;
  supplyApyPct: number | null;
  borrowApyPct: number | null;
  utilizationPct: number | null;
  availableLiquidityUsd: number | null;
  canBeCollateral: boolean;
  isFrozen: boolean;
  isPaused: boolean;
}

export interface AaveMarketSummary {
  name: string;
  address: string;
  chainName: string;
  chainId: number;
  totalMarketSizeUsd: number | null;
  totalAvailableLiquidityUsd: number | null;
  reserveCount: number;
}

export interface AaveV4Chain {
  name: string;
  chainId: number;
}

export interface MorphoBlueMarket {
  chainId: number;
  chainName: string;
  marketId: string;
  loanToken: string;
  collateralToken: string;
  oracleAddress: string;
  irmAddress: string;
  lltvPct: number | null;
  createdAt: string | null;
  supplyApy6hPct: number | null;
  supplyApy24hPct: number | null;
  supplyApy7dPct: number | null;
  supplyApy30dPct: number | null;
  borrowApy6hPct: number | null;
  borrowApy24hPct: number | null;
  borrowApy7dPct: number | null;
  borrowApy30dPct: number | null;
  /** Raw loan-token base units (wei / decimals) — NOT USD normalized. */
  totalSupplyRaw: string | null;
  /** Raw loan-token base units (wei / decimals) — NOT USD normalized. */
  totalBorrowRaw: string | null;
  /** Unitless ratio (borrow / supply * 100), valid since both share loan-token decimals. */
  utilizationPct: number | null;
  lastAccrualAt: string | null;
  lastIndexedBlock: string | null;
}

export interface MorphoVaultV2 {
  chainId: number;
  chainName: string;
  vaultAddress: string;
  name: string;
  symbol: string;
  version: string;
  assetAddress: string;
  curator: string;
  performanceFeePct: number | null;
  managementFeePct: number | null;
  createdAt: string | null;
}

export interface UniswapPoolRow {
  key: string;
  chainId: string;
  chainName: string;
  dexId: string;
  versionLabel: string | null;
  pairAddress: string;
  baseSymbol: string;
  quoteSymbol: string;
  baseAddress: string;
  quoteAddress: string;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  priceChange24hPct: number | null;
  /** DexScreener search endpoint does not reliably expose pool fee tiers. */
  feeTierLabel: null;
  url: string | null;
}

export interface LidoAprPoint {
  timeUnix: number;
  dateLabel: string;
  aprPct: number;
}

export interface LidoStakingData {
  smaApr7dPct: number | null;
  latestDailyAprPct: number | null;
  aprs: LidoAprPoint[];
  observedAt: string | null;
}

export interface UsdcChainBalance {
  chain: string;
  usd: number;
  sharePct: number;
}

export interface CircleUsdcData {
  circulatingUsd: number | null;
  activeChainsCount: number | null;
  reportedPriceUsd: number | null;
  pegMechanism: string | null;
  auditLinks: string[];
  topChains: UsdcChainBalance[];
  distributionAvailable: boolean;
}

export interface PendleMarketRow {
  address: string;
  name: string;
  protocol: string;
  chainId: number;
  chainName: string;
  ptAddress: string;
  ytAddress: string;
  expiry: string | null;
  daysToMaturity: number | null;
  isExpired: boolean;
  totalTvlUsd: number | null;
  liquidityUsd: number | null;
  volumeUsd: number | null;
  impliedApyPct: number | null;
  underlyingApyPct: number | null;
  aggregatedApyPct: number | null;
  swapFeeApyPct: number | null;
}

export interface RaydiumPoolRow {
  id: string;
  type: string;
  mintASymbol: string;
  mintBSymbol: string;
  mintAAddress: string;
  mintBAddress: string;
  tvlUsd: number | null;
  feeRatePct: number | null;
  volume24hUsd: number | null;
  volumeFee24hUsd: number | null;
  reportedAprPct: number | null;
  feeAprPct: number | null;
}

export interface JupiterTokenRow {
  id: string;
  symbol: string;
  name: string;
  usdPrice: number | null;
  mcapUsd: number | null;
  liquidityUsd: number | null;
  holderCount: number | null;
  isVerified: boolean;
  organicScore: number | null;
  organicScoreLabel: string | null;
  priceChange24hPct: number | null;
  buyVolume24hUsd: number | null;
  sellVolume24hUsd: number | null;
  traders24h: number | null;
  updatedAt: string | null;
}

export interface HyperliquidMarketRow {
  name: string;
  maxLeverage: number | null;
  markPx: number | null;
  oraclePx: number | null;
  prevDayPx: number | null;
  change24hPct: number | null;
  fundingHourlyPct: number | null;
  fundingAnnualizedPct: number | null;
  /** Raw base-asset units returned by Hyperliquid API. */
  openInterestBase: number | null;
  /** Calculated notional USD = openInterestBase * markPx. */
  openInterestNotionalUsd: number | null;
  volume24hNotionalUsd: number | null;
  premiumPct: number | null;
}

export interface ProtocolIntelligenceSnapshot {
  fetchedAt: string;
  fromCache: boolean;
  aaveMarkets: AaveMarketSummary[];
  aaveReserves: AaveReserveRow[];
  aaveV4Chains: AaveV4Chain[];
  morphoMarkets: MorphoBlueMarket[];
  morphoVaults: MorphoVaultV2[];
  uniswapPools: UniswapPoolRow[];
  lido: LidoStakingData;
  circle: CircleUsdcData;
  pendleMarkets: PendleMarketRow[];
  pendleTotalCount: number | null;
  raydiumPools: RaydiumPoolRow[];
  jupiterToken: JupiterTokenRow | null;
  hyperliquidMarkets: HyperliquidMarketRow[];
  sources: Record<ProtocolKey, ProtocolSourceMeta>;
}

const CACHE_KEY = 'qryntex_protocol_intel_v2';
const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes
export const REFRESH_COOLDOWN_MS = 15 * 1000; // 15 seconds

let inflightPromise: Promise<ProtocolIntelligenceSnapshot> | null = null;
let lastJupiterSearchAt = 0;

const CHAIN_ID_NAMES: Record<number, string> = {
  1: 'Ethereum',
  10: 'Optimism',
  56: 'BNB Chain',
  100: 'Gnosis',
  130: 'Unichain',
  137: 'Polygon',
  146: 'Sonic',
  250: 'Fantom',
  324: 'zkSync Era',
  5042: 'Arc',
  5000: 'Mantle',
  8453: 'Base',
  999: 'HyperEVM',
  42161: 'Arbitrum',
  43114: 'Avalanche',
  59144: 'Linea',
  80094: 'Berachain',
  81457: 'Blast',
  534352: 'Scroll',
};

export function chainNameFromId(chainId: number): string {
  return CHAIN_ID_NAMES[chainId] || `Chain ${chainId}`;
}

export function shortAddr(value?: string | null): string {
  if (!value) return '—';
  const clean = value.includes('-') ? value.split('-').slice(1).join('-') : value;
  return clean.length > 14 ? `${clean.slice(0, 6)}…${clean.slice(-4)}` : clean;
}

function num(value?: string | number | null): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function cleanSymbol(value?: string | null, fallback = 'UNKNOWN'): string {
  if (!value) return fallback;
  const stripped = value.replace(/\s+/g, ' ').trim();
  if (!stripped) return fallback;
  if (stripped.length > 22) return `${stripped.slice(0, 18)}…`;
  return stripped;
}

function prettyChainSlug(slug?: string | null): string {
  if (!slug) return 'Unknown';
  const map: Record<string, string> = {
    ethereum: 'Ethereum',
    base: 'Base',
    arbitrum: 'Arbitrum',
    optimism: 'Optimism',
    polygon: 'Polygon',
    avalanche: 'Avalanche',
    bsc: 'BNB Chain',
    solana: 'Solana',
    unichain: 'Unichain',
    blast: 'Blast',
    linea: 'Linea',
  };
  return map[slug.toLowerCase()] || slug.charAt(0).toUpperCase() + slug.slice(1);
}

async function getJson<T>(url: string, timeoutMs = 12000): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as T;
}

async function postJson<T>(url: string, body: unknown, timeoutMs = 14000): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as T;
}

async function postGraphql<T>(url: string, query: string, timeoutMs = 14000): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = (await response.json()) as { data?: T; errors?: Array<{ message?: string }> };
  if (payload.errors?.length) {
    throw new Error(payload.errors.map((e) => e.message || 'GraphQL error').join('; '));
  }
  if (!payload.data) throw new Error('Empty GraphQL payload');
  return payload.data;
}

const AAVE_V3_QUERY = `
  query QryntexAaveMarkets {
    markets(request: { chainIds: [1, 8453, 42161, 10, 137, 56, 43114] }) {
      name
      chain { name chainId }
      address
      totalMarketSize
      totalAvailableLiquidity
      supplyReserves: reserves(request: { reserveType: SUPPLY }) {
        underlyingToken { name symbol address }
        supplyInfo { apy { formatted } canBeCollateral }
        isFrozen
        isPaused
      }
      borrowReserves: reserves(request: { reserveType: BORROW }) {
        underlyingToken { name symbol address }
        borrowInfo { apy { formatted } utilizationRate { formatted } availableLiquidity { usd } }
        isFrozen
        isPaused
      }
    }
  }
`;

const AAVE_V4_CHAINS_QUERY = `
  query QryntexAaveV4Chains {
    chains(request: { query: { filter: ALL } }) { name chainId }
  }
`;

function defaultMeta(key: ProtocolKey): ProtocolSourceMeta {
  const cfg: Record<ProtocolKey, Omit<ProtocolSourceMeta, 'key' | 'status' | 'fetchedAt' | 'observedAt' | 'latencyMs' | 'recordCount'>> = {
    aave: {
      label: 'Aave V3 / V4',
      sourceName: 'Aave Official GraphQL API',
      sourceUrl: 'https://api.v3.aave.com/graphql',
      docsUrl: 'https://aave.com/docs',
      methodology: 'Instantaneous supply & variable borrow APY across Aave V3 reserves plus V4 chain registry.',
      cadenceNote: 'Real-time on-chain index',
      rateType: 'instantaneous',
    },
    morpho: {
      label: 'Morpho',
      sourceName: 'Morpho Public API v0',
      sourceUrl: 'https://api.morpho.org/v0/blue/markets',
      docsUrl: 'https://docs.morpho.org/api/',
      methodology: '7-day realized APY averages (rewards excluded). Raw supply/borrow amounts are token base units, not USD.',
      cadenceNote: 'Periodic block indexer',
      rateType: '7d_realized',
    },
    uniswap: {
      label: 'Uniswap',
      sourceName: 'DexScreener Search Index',
      sourceUrl: 'https://api.dexscreener.com/latest/dex/search',
      docsUrl: 'https://developers.uniswap.org/docs/ecosystem/subgraphs/overview',
      methodology: 'Public DEX Screener pair search filtered to Uniswap venues. Fee tier is not provided by this endpoint.',
      cadenceNote: 'Near real-time venue feed',
      rateType: 'snapshot',
    },
    lido: {
      label: 'Lido',
      sourceName: 'Lido Staking APR API',
      sourceUrl: 'https://eth-api.lido.fi/v1/protocol/steth/apr/sma',
      docsUrl: 'https://docs.lido.fi/integrations/api/',
      methodology: 'Protocol 7-day simple moving average (SMA) APR derived from daily stETH rebase observations.',
      cadenceNote: 'Daily oracle rebase',
      rateType: '7d_sma',
    },
    circle: {
      label: 'Circle / USDC',
      sourceName: 'DefiLlama Stablecoins API',
      sourceUrl: 'https://stablecoins.llama.fi/stablecoin/2',
      docsUrl: 'https://www.circle.com/usdc',
      methodology: 'On-chain circulating USDC supply aggregated by DefiLlama. Not a Circle issuer attestation or proof of reserves.',
      cadenceNote: 'Periodic chain snapshots',
      rateType: 'snapshot',
    },
    pendle: {
      label: 'Pendle',
      sourceName: 'Pendle Core V2 API',
      sourceUrl: 'https://api-v2.pendle.finance/core/v2/markets/all',
      docsUrl: 'https://docs.pendle.finance/pendle-v2-dev/Backend/ApiOverview',
      methodology: 'Fixed-maturity PT/YT market implied APY, underlying APY, TVL and trading volume in USD.',
      cadenceNote: 'Live market state',
      rateType: 'mixed',
    },
    raydium: {
      label: 'Raydium',
      sourceName: 'Raydium API v3',
      sourceUrl: 'https://api-v3.raydium.io/pools/info/list',
      docsUrl: 'https://docs.raydium.io/api-reference/api-v3/overview',
      methodology: 'Top Solana pools by reported TVL with 24h swap volume, pool fee rate, and venue-reported 24h APR.',
      cadenceNote: 'Rolling 24h window',
      rateType: 'instantaneous',
    },
    jupiter: {
      label: 'Jupiter',
      sourceName: 'Jupiter Tokens API v2',
      sourceUrl: 'https://api.jup.ag/tokens/v2/search',
      docsUrl: 'https://developers.jup.ag/docs/tokens',
      methodology: 'Single keyless lookup per refresh to respect public rate limits. Shows verification and organic score indicators.',
      cadenceNote: 'Rate-limited on demand',
      rateType: 'snapshot',
    },
    hyperliquid: {
      label: 'Hyperliquid',
      sourceName: 'Hyperliquid Info API',
      sourceUrl: 'https://api.hyperliquid.xyz/info',
      docsUrl: 'https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals',
      methodology: 'Perpetual mark/oracle price, 1-hour funding rate, raw OI units, and calculated notional OI (OI × markPx).',
      cadenceNote: 'Real-time perp state',
      rateType: 'instantaneous',
    },
  };

  return {
    key,
    ...cfg[key],
    status: 'unavailable',
    fetchedAt: '',
    observedAt: null,
    latencyMs: null,
    recordCount: 0,
  };
}

function createEmptySources(): Record<ProtocolKey, ProtocolSourceMeta> {
  return {
    aave: defaultMeta('aave'),
    morpho: defaultMeta('morpho'),
    uniswap: defaultMeta('uniswap'),
    lido: defaultMeta('lido'),
    circle: defaultMeta('circle'),
    pendle: defaultMeta('pendle'),
    raydium: defaultMeta('raydium'),
    jupiter: defaultMeta('jupiter'),
    hyperliquid: defaultMeta('hyperliquid'),
  };
}

export function createEmptySnapshot(): ProtocolIntelligenceSnapshot {
  return {
    fetchedAt: '',
    fromCache: false,
    aaveMarkets: [],
    aaveReserves: [],
    aaveV4Chains: [],
    morphoMarkets: [],
    morphoVaults: [],
    uniswapPools: [],
    lido: { smaApr7dPct: null, latestDailyAprPct: null, aprs: [], observedAt: null },
    circle: {
      circulatingUsd: null,
      activeChainsCount: null,
      reportedPriceUsd: null,
      pegMechanism: null,
      auditLinks: [],
      topChains: [],
      distributionAvailable: false,
    },
    pendleMarkets: [],
    pendleTotalCount: null,
    raydiumPools: [],
    jupiterToken: null,
    hyperliquidMarkets: [],
    sources: createEmptySources(),
  };
}

export function readCachedProtocolSnapshot(): ProtocolIntelligenceSnapshot | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProtocolIntelligenceSnapshot;
    if (!parsed?.fetchedAt) return null;
    const age = Date.now() - new Date(parsed.fetchedAt).getTime();
    if (!Number.isFinite(age) || age > CACHE_TTL_MS) return null;
    const cachedSources = { ...parsed.sources };
    (Object.keys(cachedSources) as ProtocolKey[]).forEach((k) => {
      if (cachedSources[k].status === 'live') {
        cachedSources[k] = { ...cachedSources[k], status: 'cached' };
      }
    });
    return { ...parsed, fromCache: true, sources: cachedSources };
  } catch {
    return null;
  }
}

function saveCachedSnapshot(snapshot: ProtocolIntelligenceSnapshot): void {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors
  }
}

function logProtocolHealth(meta: ProtocolSourceMeta): void {
  recordHealthLog({
    sourceId: `src-proto-${meta.key}`,
    sourceName: meta.sourceName,
    endpointUrl: meta.sourceUrl,
    status: meta.status,
    lastObserved: meta.observedAt || meta.fetchedAt,
    recordCount: meta.recordCount,
    latencyMs: meta.latencyMs ?? undefined,
    errorDetail: meta.errorDetail,
  });
}

type RawAaveReserve = {
  underlyingToken?: { name?: string; symbol?: string; address?: string };
  supplyInfo?: { apy?: { formatted?: string }; canBeCollateral?: boolean };
  borrowInfo?: {
    apy?: { formatted?: string };
    utilizationRate?: { formatted?: string };
    availableLiquidity?: { usd?: string };
  };
  isFrozen?: boolean;
  isPaused?: boolean;
};

type RawAaveMarket = {
  name: string;
  address: string;
  totalMarketSize?: string;
  totalAvailableLiquidity?: string;
  chain: { name: string; chainId: number };
  supplyReserves?: RawAaveReserve[];
  borrowReserves?: RawAaveReserve[];
};

type RawDexPair = {
  chainId?: string;
  dexId?: string;
  labels?: string[];
  url?: string;
  pairAddress?: string;
  baseToken?: { symbol?: string; address?: string };
  quoteToken?: { symbol?: string; address?: string };
  priceUsd?: string;
  liquidity?: { usd?: number };
  volume?: { h24?: number };
  priceChange?: { h24?: number };
};

type RawMorphoMarket = {
  chain_id: number;
  market_id: string;
  loan_token: string;
  collateral_token: string;
  oracle_address?: string;
  irm_address?: string;
  lltv_wad?: string;
  creation_timestamp?: number;
};

type RawMorphoVault = {
  chain_id: number;
  vault_address: string;
  version?: string;
  name?: string;
  symbol?: string;
  asset_address?: string;
  curator?: string;
  performance_fee_wad?: string | null;
  management_fee_wad?: string | null;
  creation_timestamp?: number;
};

type RawPendleMarket = {
  name?: string;
  protocol?: string;
  address?: string;
  chainId?: number;
  pt?: string;
  yt?: string;
  expiry?: string;
  details?: {
    totalTvl?: number;
    liquidity?: number;
    tradingVolume?: number;
    impliedApy?: number;
    underlyingApy?: number;
    aggregatedApy?: number;
    swapFeeApy?: number;
  };
};

type RawRaydiumPool = {
  id?: string;
  type?: string;
  mintA?: { symbol?: string; address?: string };
  mintB?: { symbol?: string; address?: string };
  tvl?: number;
  feeRate?: number;
  day?: { volume?: number; volumeFee?: number; apr?: number; feeApr?: number };
};

type RawJupiterToken = {
  id?: string;
  name?: string;
  symbol?: string;
  usdPrice?: number;
  mcap?: number;
  liquidity?: number;
  holderCount?: number;
  isVerified?: boolean;
  organicScore?: number;
  organicScoreLabel?: string;
  stats24h?: {
    priceChange?: number;
    buyVolume?: number;
    sellVolume?: number;
    numTraders?: number;
  };
  updatedAt?: string;
};

type RawHlMeta = { universe?: Array<{ name: string; maxLeverage?: number }> };
type RawHlCtx = {
  markPx?: string;
  oraclePx?: string;
  prevDayPx?: string;
  funding?: string;
  openInterest?: string;
  dayNtlVlm?: string;
  premium?: string;
};

type RawUsdcDetail = {
  price?: number;
  pegMechanism?: string;
  auditLinks?: string[];
  currentChainBalances?: Record<string, { peggedUSD?: number }>;
};

export function mapJupiterToken(raw: RawJupiterToken): JupiterTokenRow {
  return {
    id: raw.id || '',
    symbol: cleanSymbol(raw.symbol, '—'),
    name: raw.name || 'Unknown Token',
    usdPrice: num(raw.usdPrice),
    mcapUsd: num(raw.mcap),
    liquidityUsd: num(raw.liquidity),
    holderCount: num(raw.holderCount),
    isVerified: Boolean(raw.isVerified),
    organicScore: num(raw.organicScore),
    organicScoreLabel: raw.organicScoreLabel || null,
    priceChange24hPct: num(raw.stats24h?.priceChange),
    buyVolume24hUsd: num(raw.stats24h?.buyVolume),
    sellVolume24hUsd: num(raw.stats24h?.sellVolume),
    traders24h: num(raw.stats24h?.numTraders),
    updatedAt: raw.updatedAt || null,
  };
}

export async function searchJupiterSingleToken(
  query: string
): Promise<{ token: JupiterTokenRow | null; error?: string; cooldownMs?: number }> {
  const clean = query.trim();
  if (!clean) return { token: null, error: 'Enter a Solana token symbol or mint address.' };
  const elapsed = Date.now() - lastJupiterSearchAt;
  if (elapsed < 10_000) {
    return {
      token: null,
      error: `Rate-limit cooldown active (${Math.ceil((10_000 - elapsed) / 1000)}s remaining).`,
      cooldownMs: 10_000 - elapsed,
    };
  }
  lastJupiterSearchAt = Date.now();
  try {
    const res = await getJson<RawJupiterToken[]>(
      `https://api.jup.ag/tokens/v2/search?query=${encodeURIComponent(clean)}`
    );
    if (!Array.isArray(res) || res.length === 0) {
      return { token: null, error: `No Jupiter token found matching "${clean}".` };
    }
    const exact =
      res.find((t) => t.symbol?.toUpperCase() === clean.toUpperCase()) ||
      res.find((t) => t.id === clean) ||
      res[0];
    return { token: mapJupiterToken(exact) };
  } catch (err) {
    return { token: null, error: err instanceof Error ? err.message : 'Jupiter search failed.' };
  }
}

export async function fetchProtocolIntelligence(options?: {
  force?: boolean;
}): Promise<ProtocolIntelligenceSnapshot> {
  if (!options?.force) {
    const cached = readCachedProtocolSnapshot();
    if (cached) return cached;
  }

  if (inflightPromise) return inflightPromise;

  inflightPromise = (async () => {
    const snap = createEmptySnapshot();
    const nowIso = new Date().toISOString();
    snap.fetchedAt = nowIso;

    const timed = async <T,>(fn: () => Promise<T>): Promise<{ value: T; ms: number }> => {
      const start = performance.now();
      const value = await fn();
      return { value, ms: Math.round(performance.now() - start) };
    };

    const [
      aaveV3Res,
      aaveV4Res,
      morphoMktRes,
      morphoVaultRes,
      uniswapRes,
      lidoRes,
      usdcDetailRes,
      pendleRes,
      raydiumRes,
      jupiterRes,
      hlRes,
    ] = await Promise.allSettled([
      timed(() => postGraphql<{ markets?: RawAaveMarket[] }>('https://api.v3.aave.com/graphql', AAVE_V3_QUERY)),
      timed(() =>
        postGraphql<{ chains?: AaveV4Chain[] }>('https://api.v4.aave.com/graphql', AAVE_V4_CHAINS_QUERY)
      ),
      timed(() =>
        getJson<{ data?: RawMorphoMarket[] }>('https://api.morpho.org/v0/blue/markets?limit=60&listed=true')
      ),
      timed(() =>
        getJson<{ data?: RawMorphoVault[] }>(
          'https://api.morpho.org/v0/vaults-v2?limit=40&sort_by=creation_timestamp&sort_direction=desc'
        )
      ),
      timed(() =>
        Promise.all(
          ['WETH USDC', 'WBTC USDC', 'USDC USDT', 'SOL USDC'].map((q) =>
            getJson<{ pairs?: RawDexPair[] }>(
              `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(q)}`
            ).catch(() => ({ pairs: [] as RawDexPair[] }))
          )
        )
      ),
      timed(() =>
        getJson<{ data?: { smaApr?: number; aprs?: Array<{ timeUnix?: number; apr?: number }> } }>(
          'https://eth-api.lido.fi/v1/protocol/steth/apr/sma'
        )
      ),
      timed(() => getJson<RawUsdcDetail>('https://stablecoins.llama.fi/stablecoin/2')),
      timed(() =>
        getJson<{ total?: number; results?: RawPendleMarket[] }>(
          'https://api-v2.pendle.finance/core/v2/markets/all?skip=0&limit=50'
        )
      ),
      timed(() =>
        getJson<{ success?: boolean; data?: { data?: RawRaydiumPool[] } }>(
          'https://api-v3.raydium.io/pools/info/list?poolType=all&poolSortField=liquidity&sortType=desc&pageSize=25&page=1'
        )
      ),
      timed(() => getJson<RawJupiterToken[]>('https://api.jup.ag/tokens/v2/search?query=JUP')),
      timed(() =>
        postJson<[RawHlMeta, RawHlCtx[]]>('https://api.hyperliquid.xyz/info', {
          type: 'metaAndAssetCtxs',
        })
      ),
    ]);

    // 1. Aave V3 & V4
    const aaveMeta = snap.sources.aave;
    aaveMeta.fetchedAt = nowIso;
    if (aaveV3Res.status === 'fulfilled') {
      const markets = aaveV3Res.value.value.markets || [];
      aaveMeta.latencyMs = aaveV3Res.value.ms;
      const summaries: AaveMarketSummary[] = [];
      const reserves: AaveReserveRow[] = [];

      markets.forEach((m) => {
        const size = num(m.totalMarketSize);
        const avail = num(m.totalAvailableLiquidity);
        summaries.push({
          name: m.name,
          address: m.address,
          chainName: m.chain?.name || chainNameFromId(m.chain?.chainId),
          chainId: m.chain?.chainId || 0,
          totalMarketSizeUsd: size,
          totalAvailableLiquidityUsd: avail,
          reserveCount: m.supplyReserves?.length || 0,
        });

        const borrowByAddr = new Map<string, RawAaveReserve>();
        (m.borrowReserves || []).forEach((b) => {
          const addr = b.underlyingToken?.address?.toLowerCase();
          if (addr) borrowByAddr.set(addr, b);
        });

        (m.supplyReserves || []).forEach((sr) => {
          const addr = sr.underlyingToken?.address || '';
          const sym = cleanSymbol(sr.underlyingToken?.symbol, 'ASSET');
          const br = borrowByAddr.get(addr.toLowerCase());
          reserves.push({
            id: `${m.chain.chainId}-${m.address}-${addr || sym}`,
            chainName: m.chain?.name || chainNameFromId(m.chain?.chainId),
            chainId: m.chain?.chainId || 0,
            marketName: m.name,
            marketAddress: m.address,
            marketSizeUsd: size,
            marketAvailableLiquidityUsd: avail,
            symbol: sym,
            tokenName: sr.underlyingToken?.name || sym,
            tokenAddress: addr,
            supplyApyPct: num(sr.supplyInfo?.apy?.formatted),
            borrowApyPct: num(br?.borrowInfo?.apy?.formatted),
            utilizationPct: num(br?.borrowInfo?.utilizationRate?.formatted),
            availableLiquidityUsd: num(br?.borrowInfo?.availableLiquidity?.usd),
            canBeCollateral: Boolean(sr.supplyInfo?.canBeCollateral),
            isFrozen: Boolean(sr.isFrozen),
            isPaused: Boolean(sr.isPaused),
          });
        });
      });

      snap.aaveMarkets = summaries.sort((a, b) => (b.totalMarketSizeUsd || 0) - (a.totalMarketSizeUsd || 0));
      snap.aaveReserves = reserves.sort(
        (a, b) => (b.availableLiquidityUsd || 0) - (a.availableLiquidityUsd || 0)
      );
      aaveMeta.status = markets.length > 0 ? 'live' : 'unavailable';
      aaveMeta.recordCount = reserves.length;
      aaveMeta.observedAt = nowIso;
    } else {
      aaveMeta.status = 'unavailable';
      aaveMeta.errorDetail = `V3: ${String(aaveV3Res.reason)}`;
    }
    if (aaveV4Res.status === 'fulfilled') {
      snap.aaveV4Chains = aaveV4Res.value.value.chains || [];
    } else {
      aaveMeta.errorDetail = [aaveMeta.errorDetail, `V4 chains: ${String(aaveV4Res.reason)}`]
        .filter(Boolean)
        .join(' · ');
    }
    logProtocolHealth(aaveMeta);

    // 2. Morpho Blue + Vaults V2 (enrich top 8 markets with state + apy-averages)
    const morphoMeta = snap.sources.morpho;
    morphoMeta.fetchedAt = nowIso;
    if (morphoMktRes.status === 'fulfilled') {
      morphoMeta.latencyMs = morphoMktRes.value.ms;
      const rawMarkets = morphoMktRes.value.value.data || [];
      const enrichSample = rawMarkets.slice(0, 8);
      const enriched = await Promise.allSettled(
        enrichSample.map(async (m) => {
          const sel = `${m.chain_id}:${m.market_id}`;
          const [st, apy] = await Promise.all([
            getJson<{
              data?: {
                total_supply_assets?: string;
                total_borrow_assets?: string;
                last_accrual_timestamp?: number;
                last_indexed_block?: string;
              };
            }>(`https://api.morpho.org/v0/blue/markets/${sel}/state`, 9000).catch(() => null),
            getJson<{
              data?: {
                supply_apy_averages?: Record<string, number | null>;
                borrow_apy_averages?: Record<string, number | null>;
              };
            }>(`https://api.morpho.org/v0/blue/markets/${sel}/apy-averages`, 9000).catch(() => null),
          ]);
          return { id: sel, st: st?.data || null, apy: apy?.data || null };
        })
      );
      const enrichMap = new Map<
        string,
        {
          st: {
            total_supply_assets?: string;
            total_borrow_assets?: string;
            last_accrual_timestamp?: number;
            last_indexed_block?: string;
          } | null;
          apy: {
            supply_apy_averages?: Record<string, number | null>;
            borrow_apy_averages?: Record<string, number | null>;
          } | null;
        }
      >();
      enriched.forEach((r) => {
        if (r.status === 'fulfilled') enrichMap.set(r.value.id, { st: r.value.st, apy: r.value.apy });
      });

      const pctFromRatio = (val?: number | null) => {
        const n = num(val);
        return n === null ? null : n * 100;
      };

      snap.morphoMarkets = rawMarkets.map((m) => {
        const sel = `${m.chain_id}:${m.market_id}`;
        const extra = enrichMap.get(sel);
        const rawSupply = extra?.st?.total_supply_assets ?? null;
        const rawBorrow = extra?.st?.total_borrow_assets ?? null;
        const supBig = rawSupply && /^\d+$/.test(rawSupply) ? Number(rawSupply) : null;
        const borBig = rawBorrow && /^\d+$/.test(rawBorrow) ? Number(rawBorrow) : null;
        const utilPct =
          supBig !== null && borBig !== null && supBig > 0 && Number.isFinite(borBig / supBig)
            ? Math.min(100, Math.max(0, (borBig / supBig) * 100))
            : null;
        const lltv = num(m.lltv_wad);
        const accrual = extra?.st?.last_accrual_timestamp;
        return {
          chainId: m.chain_id,
          chainName: chainNameFromId(m.chain_id),
          marketId: m.market_id,
          loanToken: m.loan_token,
          collateralToken: m.collateral_token,
          oracleAddress: m.oracle_address || '',
          irmAddress: m.irm_address || '',
          lltvPct: lltv === null ? null : lltv / 1e16,
          createdAt: m.creation_timestamp ? new Date(m.creation_timestamp * 1000).toISOString() : null,
          supplyApy6hPct: pctFromRatio(extra?.apy?.supply_apy_averages?.['6h']),
          supplyApy24hPct: pctFromRatio(extra?.apy?.supply_apy_averages?.['24h']),
          supplyApy7dPct: pctFromRatio(extra?.apy?.supply_apy_averages?.['7d']),
          supplyApy30dPct: pctFromRatio(extra?.apy?.supply_apy_averages?.['30d']),
          borrowApy6hPct: pctFromRatio(extra?.apy?.borrow_apy_averages?.['6h']),
          borrowApy24hPct: pctFromRatio(extra?.apy?.borrow_apy_averages?.['24h']),
          borrowApy7dPct: pctFromRatio(extra?.apy?.borrow_apy_averages?.['7d']),
          borrowApy30dPct: pctFromRatio(extra?.apy?.borrow_apy_averages?.['30d']),
          totalSupplyRaw: rawSupply,
          totalBorrowRaw: rawBorrow,
          utilizationPct: utilPct,
          lastAccrualAt: accrual ? new Date(accrual * 1000).toISOString() : null,
          lastIndexedBlock: extra?.st?.last_indexed_block ?? null,
        };
      });
      morphoMeta.observedAt = snap.morphoMarkets.find((m) => m.lastAccrualAt)?.lastAccrualAt || nowIso;
    } else {
      morphoMeta.errorDetail = `Markets: ${String(morphoMktRes.reason)}`;
    }
    if (morphoVaultRes.status === 'fulfilled') {
      const vaults = morphoVaultRes.value.value.data || [];
      snap.morphoVaults = vaults.map((v) => ({
        chainId: v.chain_id,
        chainName: chainNameFromId(v.chain_id),
        vaultAddress: v.vault_address,
        name: v.name || v.symbol || 'Morpho Vault',
        symbol: v.symbol || 'Vault',
        version: v.version || '2.0',
        assetAddress: v.asset_address || '',
        curator: v.curator || '',
        performanceFeePct: v.performance_fee_wad ? (num(v.performance_fee_wad) ?? 0) / 1e16 : null,
        managementFeePct: v.management_fee_wad ? (num(v.management_fee_wad) ?? 0) / 1e16 : null,
        createdAt: v.creation_timestamp ? new Date(v.creation_timestamp * 1000).toISOString() : null,
      }));
    } else {
      morphoMeta.errorDetail = [morphoMeta.errorDetail, `Vaults: ${String(morphoVaultRes.reason)}`]
        .filter(Boolean)
        .join(' · ');
    }
    morphoMeta.recordCount = snap.morphoMarkets.length + snap.morphoVaults.length;
    morphoMeta.status = morphoMeta.recordCount > 0 ? 'live' : 'unavailable';
    logProtocolHealth(morphoMeta);

    // 3. Uniswap via DexScreener
    const uniMeta = snap.sources.uniswap;
    uniMeta.fetchedAt = nowIso;
    if (uniswapRes.status === 'fulfilled') {
      uniMeta.latencyMs = uniswapRes.value.ms;
      const allPairs = uniswapRes.value.value.flatMap((item) => item.pairs || []);
      const unique = new Map<string, UniswapPoolRow>();
      allPairs
        .filter((pair) => (pair.dexId || '').toLowerCase().includes('uniswap') && pair.pairAddress)
        .forEach((pair) => {
          const baseSymRaw = pair.baseToken?.symbol || '';
          const quoteSymRaw = pair.quoteToken?.symbol || '';
          // Drop extreme spam ticker payloads returned occasionally by open search
          if (baseSymRaw.length > 48 || quoteSymRaw.length > 48) return;
          const key = `${pair.chainId}:${pair.pairAddress}`;
          if (unique.has(key)) return;
          const vLabel =
            pair.labels?.find((l) => /^v\d+$/i.test(l))?.toUpperCase() || null;
          unique.set(key, {
            key,
            chainId: pair.chainId || 'unknown',
            chainName: prettyChainSlug(pair.chainId),
            dexId: pair.dexId || 'uniswap',
            versionLabel: vLabel,
            pairAddress: pair.pairAddress || '',
            baseSymbol: cleanSymbol(baseSymRaw, 'TOKEN'),
            quoteSymbol: cleanSymbol(quoteSymRaw, 'QUOTE'),
            baseAddress: pair.baseToken?.address || '',
            quoteAddress: pair.quoteToken?.address || '',
            priceUsd: num(pair.priceUsd),
            liquidityUsd: num(pair.liquidity?.usd),
            volume24hUsd: num(pair.volume?.h24),
            priceChange24hPct: num(pair.priceChange?.h24),
            feeTierLabel: null,
            url: pair.url || null,
          });
        });
      snap.uniswapPools = Array.from(unique.values())
        .sort((a, b) => (b.liquidityUsd || 0) - (a.liquidityUsd || 0))
        .slice(0, 30);
      uniMeta.status = snap.uniswapPools.length > 0 ? 'live' : 'unavailable';
      uniMeta.recordCount = snap.uniswapPools.length;
      uniMeta.observedAt = nowIso;
      if (!snap.uniswapPools.length) {
        uniMeta.errorDetail = 'No matching Uniswap pools returned for search queries.';
      }
    } else {
      uniMeta.status = 'unavailable';
      uniMeta.errorDetail = String(uniswapRes.reason);
    }
    logProtocolHealth(uniMeta);

    // 4. Lido stETH 7d SMA APR + series
    const lidoMeta = snap.sources.lido;
    lidoMeta.fetchedAt = nowIso;
    if (lidoRes.status === 'fulfilled') {
      lidoMeta.latencyMs = lidoRes.value.ms;
      const d = lidoRes.value.value.data;
      const aprs: LidoAprPoint[] = (d?.aprs || [])
        .filter((p) => typeof p.timeUnix === 'number' && typeof p.apr === 'number')
        .map((p) => ({
          timeUnix: p.timeUnix!,
          dateLabel: new Date(p.timeUnix! * 1000).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
          }),
          aprPct: p.apr!,
        }));
      const lastPt = aprs[aprs.length - 1];
      snap.lido = {
        smaApr7dPct: num(d?.smaApr),
        latestDailyAprPct: lastPt ? lastPt.aprPct : null,
        aprs,
        observedAt: lastPt ? new Date(lastPt.timeUnix * 1000).toISOString() : null,
      };
      lidoMeta.status = snap.lido.smaApr7dPct !== null ? 'live' : 'unavailable';
      lidoMeta.recordCount = aprs.length;
      lidoMeta.observedAt = snap.lido.observedAt;
      if (snap.lido.smaApr7dPct === null) lidoMeta.errorDetail = 'SMA APR field missing.';
    } else {
      lidoMeta.status = 'unavailable';
      lidoMeta.errorDetail = String(lidoRes.reason);
    }
    logProtocolHealth(lidoMeta);

    // 5. Circle / USDC supply + chain distribution (fallback to existing fetchStablecoins)
    const circleMeta = snap.sources.circle;
    circleMeta.fetchedAt = nowIso;
    if (usdcDetailRes.status === 'fulfilled') {
      circleMeta.latencyMs = usdcDetailRes.value.ms;
      const detail = usdcDetailRes.value.value;
      const entries = Object.entries(detail.currentChainBalances || {})
        .map(([chain, obj]) => ({ chain, usd: num(obj?.peggedUSD) ?? 0 }))
        .filter((e) => e.usd > 0)
        .sort((a, b) => b.usd - a.usd);
      const totalUsd = entries.reduce((sum, e) => sum + e.usd, 0);
      snap.circle = {
        circulatingUsd: totalUsd > 0 ? totalUsd : null,
        activeChainsCount: entries.length,
        reportedPriceUsd: num(detail.price),
        pegMechanism: detail.pegMechanism || null,
        auditLinks: Array.isArray(detail.auditLinks) ? detail.auditLinks : [],
        topChains: entries.slice(0, 20).map((e) => ({
          chain: e.chain,
          usd: e.usd,
          sharePct: totalUsd > 0 ? (e.usd / totalUsd) * 100 : 0,
        })),
        distributionAvailable: entries.length > 0,
      };
      circleMeta.status = totalUsd > 0 ? 'live' : 'unavailable';
      circleMeta.recordCount = entries.length;
      circleMeta.observedAt = nowIso;
    } else {
      // Fallback to existing app helper to preserve compatibility
      try {
        const fallback = await fetchStablecoins();
        const usdc = fallback.data.find(
          (c) => c.symbol.toUpperCase() === 'USDC' && /usd coin/i.test(c.name)
        );
        if (usdc) {
          snap.circle = {
            circulatingUsd: usdc.circulatingUsd,
            activeChainsCount: usdc.chainsCount,
            reportedPriceUsd: null,
            pegMechanism: 'fiat-backed',
            auditLinks: [],
            topChains: [],
            distributionAvailable: false,
          };
          circleMeta.status = 'live';
          circleMeta.recordCount = 1;
          circleMeta.observedAt = nowIso;
          circleMeta.errorDetail = 'Aggregate supply loaded; per-chain distribution endpoint unavailable.';
        } else {
          circleMeta.status = 'unavailable';
          circleMeta.errorDetail = String(usdcDetailRes.reason);
        }
      } catch (e) {
        circleMeta.status = 'unavailable';
        circleMeta.errorDetail = String(e);
      }
    }
    logProtocolHealth(circleMeta);

    // 6. Pendle V2 markets
    const pendleMeta = snap.sources.pendle;
    pendleMeta.fetchedAt = nowIso;
    if (pendleRes.status === 'fulfilled') {
      pendleMeta.latencyMs = pendleRes.value.ms;
      const results = pendleRes.value.value.results || [];
      snap.pendleTotalCount = num(pendleRes.value.value.total);
      const nowMs = Date.now();
      snap.pendleMarkets = results
        .filter((m) => Boolean(m.address))
        .map((m) => {
          const expMs = m.expiry ? new Date(m.expiry).getTime() : null;
          const days =
            expMs && Number.isFinite(expMs) ? Math.ceil((expMs - nowMs) / (1000 * 60 * 60 * 24)) : null;
          const imp = num(m.details?.impliedApy);
          const und = num(m.details?.underlyingApy);
          const agg = num(m.details?.aggregatedApy);
          const fee = num(m.details?.swapFeeApy);
          return {
            address: m.address || '',
            name: m.name || 'Pendle Market',
            protocol: m.protocol || 'Unknown',
            chainId: m.chainId || 0,
            chainName: chainNameFromId(m.chainId || 0),
            ptAddress: m.pt || '',
            ytAddress: m.yt || '',
            expiry: m.expiry || null,
            daysToMaturity: days,
            isExpired: days !== null ? days < 0 : false,
            totalTvlUsd: num(m.details?.totalTvl),
            liquidityUsd: num(m.details?.liquidity),
            volumeUsd: num(m.details?.tradingVolume),
            impliedApyPct: imp === null ? null : imp * 100,
            underlyingApyPct: und === null ? null : und * 100,
            aggregatedApyPct: agg === null ? null : agg * 100,
            swapFeeApyPct: fee === null ? null : fee * 100,
          };
        })
        .sort((a, b) => (b.totalTvlUsd || 0) - (a.totalTvlUsd || 0));
      pendleMeta.status = snap.pendleMarkets.length > 0 ? 'live' : 'unavailable';
      pendleMeta.recordCount = snap.pendleMarkets.length;
      pendleMeta.observedAt = nowIso;
    } else {
      pendleMeta.status = 'unavailable';
      pendleMeta.errorDetail = String(pendleRes.reason);
    }
    logProtocolHealth(pendleMeta);

    // 7. Raydium V3 Solana pools
    const rayMeta = snap.sources.raydium;
    rayMeta.fetchedAt = nowIso;
    if (raydiumRes.status === 'fulfilled') {
      rayMeta.latencyMs = raydiumRes.value.ms;
      const rawPools = raydiumRes.value.value.success ? raydiumRes.value.value.data?.data || [] : [];
      snap.raydiumPools = rawPools
        .filter((p) => Boolean(p.id))
        .map((p) => {
          const feeRate = num(p.feeRate);
          return {
            id: p.id || '',
            type: p.type || 'Standard',
            mintASymbol: cleanSymbol(p.mintA?.symbol, 'TOKEN A'),
            mintBSymbol: cleanSymbol(p.mintB?.symbol, 'TOKEN B'),
            mintAAddress: p.mintA?.address || '',
            mintBAddress: p.mintB?.address || '',
            tvlUsd: num(p.tvl),
            feeRatePct: feeRate === null ? null : feeRate * 100,
            volume24hUsd: num(p.day?.volume),
            volumeFee24hUsd: num(p.day?.volumeFee),
            reportedAprPct: num(p.day?.apr),
            feeAprPct: num(p.day?.feeApr),
          };
        });
      rayMeta.status = snap.raydiumPools.length > 0 ? 'live' : 'unavailable';
      rayMeta.recordCount = snap.raydiumPools.length;
      rayMeta.observedAt = nowIso;
    } else {
      rayMeta.status = 'unavailable';
      rayMeta.errorDetail = String(raydiumRes.reason);
    }
    logProtocolHealth(rayMeta);

    // 8. Jupiter Tokens V2
    const jupMeta = snap.sources.jupiter;
    jupMeta.fetchedAt = nowIso;
    if (jupiterRes.status === 'fulfilled') {
      jupMeta.latencyMs = jupiterRes.value.ms;
      const list = Array.isArray(jupiterRes.value.value) ? jupiterRes.value.value : [];
      const match = list.find((t) => t.symbol?.toUpperCase() === 'JUP') || list[0] || null;
      if (match) {
        snap.jupiterToken = mapJupiterToken(match);
        jupMeta.status = 'live';
        jupMeta.recordCount = 1;
        jupMeta.observedAt = match.updatedAt || nowIso;
      } else {
        jupMeta.status = 'unavailable';
        jupMeta.errorDetail = 'No token match returned by Jupiter.';
      }
    } else {
      jupMeta.status = 'unavailable';
      jupMeta.errorDetail = String(jupiterRes.reason);
    }
    logProtocolHealth(jupMeta);

    // 9. Hyperliquid perpetuals
    const hlMeta = snap.sources.hyperliquid;
    hlMeta.fetchedAt = nowIso;
    if (hlRes.status === 'fulfilled') {
      hlMeta.latencyMs = hlRes.value.ms;
      const [meta, ctxs] = hlRes.value.value;
      const rows: HyperliquidMarketRow[] = (meta.universe || [])
        .map((asset, idx) => {
          const ctx = ctxs[idx] || {};
          const mark = num(ctx.markPx);
          const oracle = num(ctx.oraclePx);
          const prev = num(ctx.prevDayPx);
          const funding = num(ctx.funding);
          const oiBase = num(ctx.openInterest);
          const prem = num(ctx.premium);
          const change24h =
            mark !== null && prev !== null && prev > 0 ? ((mark - prev) / prev) * 100 : null;
          return {
            name: asset.name,
            maxLeverage: num(asset.maxLeverage),
            markPx: mark,
            oraclePx: oracle,
            prevDayPx: prev,
            change24hPct: change24h,
            fundingHourlyPct: funding === null ? null : funding * 100,
            fundingAnnualizedPct: funding === null ? null : funding * 24 * 365 * 100,
            openInterestBase: oiBase,
            openInterestNotionalUsd: oiBase !== null && mark !== null ? oiBase * mark : null,
            volume24hNotionalUsd: num(ctx.dayNtlVlm),
            premiumPct: prem === null ? null : prem * 100,
          };
        })
        .filter((r) => r.markPx !== null)
        .sort((a, b) => (b.volume24hNotionalUsd || 0) - (a.volume24hNotionalUsd || 0))
        .slice(0, 40);

      snap.hyperliquidMarkets = rows;
      hlMeta.status = rows.length > 0 ? 'live' : 'unavailable';
      hlMeta.recordCount = rows.length;
      hlMeta.observedAt = nowIso;
    } else {
      hlMeta.status = 'unavailable';
      hlMeta.errorDetail = String(hlRes.reason);
    }
    logProtocolHealth(hlMeta);

    saveCachedSnapshot(snap);
    return snap;
  })().finally(() => {
    inflightPromise = null;
  });

  return inflightPromise;
}
