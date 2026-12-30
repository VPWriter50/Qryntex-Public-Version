import { DEFAULT_SOURCES } from '../data/masterConfig';
import { getCanonicalHealthMap, SOURCE_AUDIT_METADATA } from './healthRegistry';
import type { DataProvenanceState, DataSourceAttribution } from '../types';

export type ProviderAccessTier =
  | 'live_api'
  | 'rss_proxy'
  | 'reference_only'
  | 'requires_key_omitted'
  | 'static_curated';

export interface ProviderPolicy {
  id: string;
  name: string;
  category: string;
  domain: string;
  endpointUrl: string;
  accessTier: ProviderAccessTier;
  timeoutMs: number;
  cacheTtlMs: number;
  enabled: boolean;
  isDirectProtocolAdapter?: boolean;
  overlapNote?: string;
  lastSessionStatus: DataProvenanceState | 'standby';
  lastFetched: string | null;
}

export interface ProviderRegistrySummary {
  totalRegistered: number;
  canonicalSources: number;
  protocolAdapters: number;
  enabledCount: number;
  disabledCount: number;
  byTier: Record<ProviderAccessTier, number>;
  observedLiveInSession: number;
  observedCachedInSession: number;
  observedFallbackOrUnavailable: number;
}

const OVERRIDES_STORAGE_KEY = 'qryntex:provider_overrides_v1';

const DIRECT_PROTOCOL_ADAPTERS: Array<{
  id: string;
  name: string;
  domain: string;
  endpointUrl: string;
  timeoutMs: number;
  cacheTtlMs: number;
}> = [
  {
    id: 'adapter-aave',
    name: 'Aave V3/V4 Markets (Official GraphQL)',
    domain: 'api.v3.aave.com',
    endpointUrl: 'https://api.v3.aave.com/graphql',
    timeoutMs: 12000,
    cacheTtlMs: 3 * 60 * 1000,
  },
  {
    id: 'adapter-morpho',
    name: 'Morpho Blue Markets (Official v0 API)',
    domain: 'api.morpho.org',
    endpointUrl: 'https://api.morpho.org/v0/blue/markets',
    timeoutMs: 12000,
    cacheTtlMs: 3 * 60 * 1000,
  },
  {
    id: 'adapter-uniswap',
    name: 'Uniswap Pools (DexScreener)',
    domain: 'api.dexscreener.com',
    endpointUrl: 'https://api.dexscreener.com/latest/dex/search?q=uniswap',
    timeoutMs: 12000,
    cacheTtlMs: 3 * 60 * 1000,
  },
  {
    id: 'adapter-lido',
    name: 'Lido stETH APR (Official API)',
    domain: 'eth-api.lido.fi',
    endpointUrl: 'https://eth-api.lido.fi/v1/protocol/steth/apr/sma',
    timeoutMs: 10000,
    cacheTtlMs: 3 * 60 * 1000,
  },
  {
    id: 'adapter-circle',
    name: 'Circle / USDC Supply (DefiLlama Stablecoins)',
    domain: 'stablecoins.llama.fi',
    endpointUrl: 'https://stablecoins.llama.fi/stablecoin/2',
    timeoutMs: 12000,
    cacheTtlMs: 3 * 60 * 1000,
  },
  {
    id: 'adapter-pendle',
    name: 'Pendle Yield Markets (Official API v2)',
    domain: 'api-v2.pendle.finance',
    endpointUrl: 'https://api-v2.pendle.finance/core/v2/markets/all',
    timeoutMs: 12000,
    cacheTtlMs: 3 * 60 * 1000,
  },
  {
    id: 'adapter-raydium',
    name: 'Raydium Solana Pools (Official API v3)',
    domain: 'api-v3.raydium.io',
    endpointUrl: 'https://api-v3.raydium.io/pools/info/list?poolType=all&poolSortField=default&sortType=desc&pageSize=5&page=1',
    timeoutMs: 12000,
    cacheTtlMs: 3 * 60 * 1000,
  },
  {
    id: 'adapter-jupiter',
    name: 'Jupiter Solana Token Index (v2 Lite API)',
    domain: 'lite-api.jup.ag',
    endpointUrl: 'https://lite-api.jup.ag/tokens/v2/toporganicscore/24h?limit=5',
    timeoutMs: 10000,
    cacheTtlMs: 3 * 60 * 1000,
  },
  {
    id: 'adapter-hyperliquid',
    name: 'Hyperliquid Perpetuals (Official /info)',
    domain: 'api.hyperliquid.xyz',
    endpointUrl: 'https://api.hyperliquid.xyz/info',
    timeoutMs: 12000,
    cacheTtlMs: 3 * 60 * 1000,
  },
];

function loadProviderOverrides(): Record<string, boolean> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'boolean') clean[k] = v;
    }
    return clean;
  } catch {
    return {};
  }
}

function saveProviderOverrides(overrides: Record<string, boolean>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // ignore quota errors
  }
}

export function inferAccessTier(src: DataSourceAttribution): ProviderAccessTier {
  const meta = SOURCE_AUDIT_METADATA[src.id];
  if (src.id === 'src-freecryptoapi') return 'requires_key_omitted';
  if (meta?.isReferenceOnly) return 'reference_only';
  if (meta?.accessTier === 'proxy_rss') return 'rss_proxy';
  const ep = src.endpointUrl.toLowerCase();
  if (ep.startsWith('local://')) return 'static_curated';
  if (ep.includes('/api/rss') || ep.includes('rss') || ep.includes('/feed')) return 'rss_proxy';
  if (
    ep.includes('api.') ||
    ep.includes('/api/') ||
    ep.includes('.llama.fi') ||
    ep.includes('rpc') ||
    ep.includes('graphql') ||
    ep.includes('mainnet.base.org') ||
    ep.includes('/v1') ||
    ep.includes('/v2') ||
    ep.includes('/v3') ||
    ep.includes('/v5') ||
    ep.includes('mempool.space')
  ) {
    return 'live_api';
  }
  return 'static_curated';
}

export function validateProviderConfig(policy: Partial<ProviderPolicy>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!policy.id || !/^[a-zA-Z0-9_-]{2,80}$/.test(policy.id)) {
    errors.push('Invalid provider identifier');
  }
  if (!policy.name || policy.name.trim().length < 2) {
    errors.push('Provider name is required');
  }
  if (!policy.endpointUrl || !/^(https:\/\/|\/api\/|local:\/\/)/i.test(policy.endpointUrl)) {
    errors.push('Endpoint must use https://, /api/, or local:// scheme');
  }
  if (typeof policy.timeoutMs !== 'number' || !Number.isFinite(policy.timeoutMs) || policy.timeoutMs <= 0 || policy.timeoutMs > 60000) {
    errors.push('Timeout must be between 1ms and 60000ms');
  }
  if (typeof policy.cacheTtlMs !== 'number' || !Number.isFinite(policy.cacheTtlMs) || policy.cacheTtlMs < 0 || policy.cacheTtlMs > 24 * 60 * 60 * 1000) {
    errors.push('Cache TTL must be between 0ms and 86400000ms');
  }
  return { valid: errors.length === 0, errors };
}

export function deduplicateProviders(providers: ProviderPolicy[]): { unique: ProviderPolicy[]; duplicateIds: string[] } {
  const seen = new Set<string>();
  const unique: ProviderPolicy[] = [];
  const duplicateIds: string[] = [];
  for (const p of providers) {
    if (seen.has(p.id)) {
      duplicateIds.push(p.id);
    } else {
      seen.add(p.id);
      unique.push(p);
    }
  }
  return { unique, duplicateIds };
}

export function classifyProviderError(err: unknown, hasStaleCache: boolean): {
  status: DataProvenanceState;
  code: 'TIMEOUT' | 'RATE_LIMITED' | 'BLOCKED' | 'MISSING_DATA' | 'NETWORK_ERROR';
  staleServed: boolean;
} {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const name = err instanceof Error ? err.name : '';
  const code =
    name === 'TimeoutError' || /timeout|aborted/i.test(msg)
      ? 'TIMEOUT'
      : /429|rate.?limit/i.test(msg)
      ? 'RATE_LIMITED'
      : /403|forbidden|blocked/i.test(msg)
      ? 'BLOCKED'
      : /empty|missing|no data|404/i.test(msg)
      ? 'MISSING_DATA'
      : 'NETWORK_ERROR';

  return {
    status: hasStaleCache ? 'cached' : 'unavailable',
    code,
    staleServed: hasStaleCache,
  };
}

export function isProviderEnabled(providerId: string): boolean {
  const overrides = loadProviderOverrides();
  if (Object.prototype.hasOwnProperty.call(overrides, providerId)) {
    return overrides[providerId];
  }
  return providerId !== 'src-freecryptoapi';
}

export function setProviderEnabled(providerId: string, enabled: boolean): void {
  const overrides = loadProviderOverrides();
  overrides[providerId] = enabled;
  saveProviderOverrides(overrides);
}

export function resetProviderOverrides(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(OVERRIDES_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function listRegisteredProviders(
  sources: DataSourceAttribution[] = DEFAULT_SOURCES
): ProviderPolicy[] {
  const overrides = loadProviderOverrides();
  const healthMap = getCanonicalHealthMap();

  const canonicalPolicies: ProviderPolicy[] = sources.map((src) => {
    const tier = inferAccessTier(src);
    const meta = SOURCE_AUDIT_METADATA[src.id];
    const log = healthMap.get(src.id);
    const defaultEnabled = tier !== 'requires_key_omitted';
    const enabled = Object.prototype.hasOwnProperty.call(overrides, src.id)
      ? overrides[src.id]
      : defaultEnabled;

    return {
      id: src.id,
      name: src.name,
      category: src.category,
      domain: src.domain,
      endpointUrl: src.endpointUrl,
      accessTier: tier,
      timeoutMs: tier === 'rss_proxy' ? 8500 : 12000,
      cacheTtlMs: tier === 'rss_proxy' ? 4 * 60 * 1000 : 3 * 60 * 1000,
      enabled,
      isDirectProtocolAdapter: false,
      overlapNote: meta?.overlapNote,
      lastSessionStatus: log ? log.status : 'standby',
      lastFetched: log?.lastFetched ?? null,
    };
  });

  const adapterPolicies: ProviderPolicy[] = DIRECT_PROTOCOL_ADAPTERS.map((ad) => {
    const enabled = Object.prototype.hasOwnProperty.call(overrides, ad.id)
      ? overrides[ad.id]
      : true;
    const log = healthMap.get(ad.id);
    return {
      id: ad.id,
      name: ad.name,
      category: 'DeFi Protocol Adapter',
      domain: ad.domain,
      endpointUrl: ad.endpointUrl,
      accessTier: 'live_api',
      timeoutMs: ad.timeoutMs,
      cacheTtlMs: ad.cacheTtlMs,
      enabled,
      isDirectProtocolAdapter: true,
      lastSessionStatus: log ? log.status : 'standby',
      lastFetched: log?.lastFetched ?? null,
    };
  });

  return [...canonicalPolicies, ...adapterPolicies];
}

export function getProviderRegistrySummary(
  sources: DataSourceAttribution[] = DEFAULT_SOURCES
): ProviderRegistrySummary {
  const policies = listRegisteredProviders(sources);
  const byTier: Record<ProviderAccessTier, number> = {
    live_api: 0,
    rss_proxy: 0,
    reference_only: 0,
    requires_key_omitted: 0,
    static_curated: 0,
  };
  let enabledCount = 0;
  let observedLiveInSession = 0;
  let observedCachedInSession = 0;
  let observedFallbackOrUnavailable = 0;

  for (const p of policies) {
    byTier[p.accessTier] += 1;
    if (p.enabled) enabledCount += 1;
    if (p.lastSessionStatus === 'live') observedLiveInSession += 1;
    else if (p.lastSessionStatus === 'cached') observedCachedInSession += 1;
    else if (p.lastSessionStatus === 'fallback' || p.lastSessionStatus === 'unavailable') {
      observedFallbackOrUnavailable += 1;
    }
  }

  return {
    totalRegistered: policies.length,
    canonicalSources: sources.length,
    protocolAdapters: DIRECT_PROTOCOL_ADAPTERS.length,
    enabledCount,
    disabledCount: policies.length - enabledCount,
    byTier,
    observedLiveInSession,
    observedCachedInSession,
    observedFallbackOrUnavailable,
  };
}
