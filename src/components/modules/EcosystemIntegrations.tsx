import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowUpRight, ExternalLink, RefreshCw, ShieldCheck, Waves } from 'lucide-react';
import { fetchStablecoins } from '../../services/api';
import { formatUsd } from '../../utils/format';
import type { DefiProtocol, DefiYieldPool } from '../../types';

type PercentValue = { formatted?: string; value?: string };
type AaveReserve = {
  underlyingToken?: { name?: string; symbol?: string; address?: string };
  supplyInfo?: { apy?: PercentValue; canBeCollateral?: boolean };
  borrowInfo?: { apy?: PercentValue; utilizationRate?: PercentValue; availableLiquidity?: { usd?: string } };
  isFrozen?: boolean;
  isPaused?: boolean;
};
type AaveMarket = {
  name: string;
  address: string;
  totalMarketSize?: string;
  totalAvailableLiquidity?: string;
  chain: { name: string; chainId: number };
  supplyReserves?: AaveReserve[];
  borrowReserves?: AaveReserve[];
};
type DexPair = {
  chainId?: string;
  dexId?: string;
  url?: string;
  pairAddress?: string;
  baseToken?: { symbol?: string; name?: string; address?: string };
  quoteToken?: { symbol?: string; name?: string; address?: string };
  priceUsd?: string;
  liquidity?: { usd?: number };
  volume?: { h24?: number };
  priceChange?: { h24?: number };
};
type MorphoMarket = {
  chain_id: number;
  market_id: string;
  loan_token: string;
  collateral_token: string;
  listed?: boolean;
};
type MorphoMarketMetric = { chain_id: number; market_id: string; supplyApy7d: number | null; borrowApy7d: number | null; totalSupplyAssets: string | null; totalBorrowAssets: string | null };
type MorphoVault = {
  chain_id: number;
  vault_address: string;
  name?: string;
  symbol?: string;
  asset_address?: string;
  curator?: string;
};
type PendleMarket = { name?: string; protocol?: string; address?: string; expiry?: string; details?: { totalTvl?: number; tradingVolume?: number; impliedApy?: number } };
type RaydiumPool = { id?: string; mintA?: { symbol?: string }; mintB?: { symbol?: string }; tvl?: number; day?: { volume?: number; apr?: number } };
type JupiterToken = { id?: string; name?: string; symbol?: string; usdPrice?: number; mcap?: number; liquidity?: number; holderCount?: number; isVerified?: boolean; organicScore?: number };
type HyperliquidMeta = { universe?: Array<{ name: string; maxLeverage?: number }> };
type HyperliquidContext = { markPx?: string; funding?: string; openInterest?: string; dayNtlVlm?: string; prevDayPx?: string };
type IntegrationState = {
  aave: AaveMarket[];
  aaveV4Chains: Array<{ name: string; chainId: number }>;
  morphoMarkets: MorphoMarket[];
  morphoVaults: MorphoVault[];
  morphoMetrics: MorphoMarketMetric[];
  uniswapPairs: DexPair[];
  lidoApr: number | null;
  lidoObservedAt: string | null;
  usdcSupply: number | null;
  usdcChains: number | null;
  pendleMarkets: PendleMarket[];
  raydiumPools: RaydiumPool[];
  jupiterToken: JupiterToken | null;
  hyperliquidMarkets: Array<{ name: string; markPx?: string; funding?: string; openInterest?: string; dayNtlVlm?: string; maxLeverage?: number }>;
};

const EMPTY: IntegrationState = {
  aave: [],
  aaveV4Chains: [],
  morphoMarkets: [],
  morphoVaults: [],
  morphoMetrics: [],
  uniswapPairs: [],
  lidoApr: null,
  lidoObservedAt: null,
  usdcSupply: null,
  usdcChains: null,
  pendleMarkets: [],
  raydiumPools: [],
  jupiterToken: null,
  hyperliquidMarkets: [],
};

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as T;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return (await response.json()) as T;
}

async function postGraphql<T>(url: string, query: string): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = (await response.json()) as { data?: T; errors?: Array<{ message?: string }> };
  if (payload.errors?.length) throw new Error(payload.errors.map((item) => item.message || 'GraphQL error').join('; '));
  if (!payload.data) throw new Error('Empty GraphQL response');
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

function shortAddress(value?: string) {
  if (!value) return '—';
  return value.length > 14 ? `${value.slice(0, 7)}…${value.slice(-5)}` : value;
}

function numberValue(value?: string | number | null) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const sourceLinks = [
  { name: 'Aave', detail: 'V3 markets and V4 chain coverage', url: 'https://aave.com/docs' },
  { name: 'Morpho', detail: 'Blue markets and vault directory', url: 'https://docs.morpho.org/api/' },
  { name: 'Uniswap', detail: 'Pools indexed through DEX Screener', url: 'https://developers.uniswap.org/docs/ecosystem/subgraphs/overview' },
  { name: 'Lido', detail: 'Official staking APR endpoint', url: 'https://docs.lido.fi/integrations/api/' },
  { name: 'Circle / USDC', detail: 'Supply and chain coverage via DefiLlama', url: 'https://www.circle.com/usdc' },
  { name: 'Pendle', detail: 'Fixed-yield and yield-trading markets', url: 'https://docs.pendle.finance/pendle-v2-dev/Backend/ApiOverview' },
  { name: 'Raydium', detail: 'Solana pools, liquidity and volume', url: 'https://docs.raydium.io/api-reference/api-v3/overview' },
  { name: 'Jupiter', detail: 'Solana token trust and market data', url: 'https://developers.jup.ag/docs/tokens' },
  { name: 'Hyperliquid', detail: 'Perpetual mark, funding and open interest', url: 'https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals' },
];

export const EcosystemIntegrations: React.FC<{ protocols: DefiProtocol[]; yields: DefiYieldPool[] }> = ({ protocols, yields }) => {
  const [data, setData] = useState<IntegrationState>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const nextErrors: Record<string, string> = {};
    const next: IntegrationState = { ...EMPTY };

    const tasks = await Promise.allSettled([
      postGraphql<{ markets?: AaveMarket[] }>('https://api.v3.aave.com/graphql', AAVE_V3_QUERY),
      postGraphql<{ chains?: Array<{ name: string; chainId: number }> }>('https://api.v4.aave.com/graphql', AAVE_V4_CHAINS_QUERY),
      getJson<{ data?: MorphoMarket[] }>('https://api.morpho.org/v0/blue/markets?limit=100&listed=true'),
      getJson<{ data?: MorphoVault[] }>('https://api.morpho.org/v0/vaults-v2?limit=50&sort_by=creation_timestamp&sort_direction=desc'),
      Promise.all(['WETH USDC', 'WBTC USDC', 'USDC USDT'].map((pair) =>
        getJson<{ pairs?: DexPair[] }>(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(pair)}`)
      )),
      getJson<{ data?: { smaApr?: number; aprs?: Array<{ timeUnix?: number; apr?: number }> } }>('https://eth-api.lido.fi/v1/protocol/steth/apr/sma'),
      fetchStablecoins(),
      getJson<{ results?: PendleMarket[] }>('https://api-v2.pendle.finance/core/v2/markets/all?skip=0&limit=12'),
      getJson<{ success?: boolean; data?: { data?: RaydiumPool[] } }>('https://api-v3.raydium.io/pools/info/list?poolType=all&poolSortField=liquidity&sortType=desc&pageSize=8&page=1'),
      getJson<JupiterToken[]>('https://api.jup.ag/tokens/v2/search?query=JUP'),
      postJson<[HyperliquidMeta, HyperliquidContext[]]>('https://api.hyperliquid.xyz/info', { type: 'metaAndAssetCtxs' }),
    ]);

    if (tasks[0].status === 'fulfilled') next.aave = tasks[0].value.markets || [];
    else nextErrors.aaveV3 = String(tasks[0].reason);
    if (tasks[1].status === 'fulfilled') next.aaveV4Chains = tasks[1].value.chains || [];
    else nextErrors.aaveV4 = String(tasks[1].reason);
    if (tasks[2].status === 'fulfilled') next.morphoMarkets = tasks[2].value.data || [];
    else nextErrors.morphoMarkets = String(tasks[2].reason);
    if (tasks[3].status === 'fulfilled') next.morphoVaults = tasks[3].value.data || [];
    else nextErrors.morphoVaults = String(tasks[3].reason);
    if (tasks[2].status === 'fulfilled') {
      const sampleMarkets = (tasks[2].value.data || []).slice(0, 5);
      const metricResults = await Promise.allSettled(sampleMarkets.map(async (market) => {
        const selector = `${market.chain_id}:${market.market_id}`;
        const [state, apy] = await Promise.all([
          getJson<{ data?: { total_supply_assets?: string; total_borrow_assets?: string } }>(`https://api.morpho.org/v0/blue/markets/${selector}/state`),
          getJson<{ data?: { supply_apy_averages?: Record<string, number>; borrow_apy_averages?: Record<string, number> } }>(`https://api.morpho.org/v0/blue/markets/${selector}/apy-averages`),
        ]);
        return {
          chain_id: market.chain_id,
          market_id: market.market_id,
          supplyApy7d: numberValue(apy.data?.supply_apy_averages?.['7d']),
          borrowApy7d: numberValue(apy.data?.borrow_apy_averages?.['7d']),
          totalSupplyAssets: state.data?.total_supply_assets ?? null,
          totalBorrowAssets: state.data?.total_borrow_assets ?? null,
        };
      }));
      next.morphoMetrics = metricResults.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
      if (sampleMarkets.length && !next.morphoMetrics.length) nextErrors.morphoMetrics = 'Market state or realized APY history unavailable.';
    }
    if (tasks[4].status === 'fulfilled') {
      const pairs = tasks[4].value.flatMap((item) => item.pairs || []);
      const unique = new Map<string, DexPair>();
      pairs.filter((pair) => (pair.dexId || '').toLowerCase().includes('uniswap')).forEach((pair) => {
        const key = `${pair.chainId}:${pair.pairAddress}`;
        if (pair.pairAddress && !unique.has(key)) unique.set(key, pair);
      });
      next.uniswapPairs = Array.from(unique.values())
        .sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))
        .slice(0, 12);
      if (!next.uniswapPairs.length) nextErrors.uniswap = 'No matching Uniswap pools returned for the selected search pairs.';
    } else nextErrors.uniswap = String(tasks[4].reason);
    if (tasks[5].status === 'fulfilled') {
      next.lidoApr = numberValue(tasks[5].value.data?.smaApr);
      const last = tasks[5].value.data?.aprs?.slice(-1)[0]?.timeUnix;
      next.lidoObservedAt = last ? new Date(last * 1000).toISOString() : null;
      if (next.lidoApr === null) nextErrors.lido = 'APR field unavailable in response.';
    } else nextErrors.lido = String(tasks[5].reason);
    if (tasks[7].status === 'fulfilled') {
      next.pendleMarkets = tasks[7].value.results || [];
      if (!next.pendleMarkets.length) nextErrors.pendle = 'No markets returned by Pendle.';
    } else nextErrors.pendle = String(tasks[7].reason);
    if (tasks[8].status === 'fulfilled') {
      next.raydiumPools = tasks[8].value.success ? tasks[8].value.data?.data || [] : [];
      if (!next.raydiumPools.length) nextErrors.raydium = 'Raydium returned no pool records.';
    } else nextErrors.raydium = String(tasks[8].reason);
    if (tasks[9].status === 'fulfilled') {
      next.jupiterToken = tasks[9].value.find((token) => token.symbol?.toUpperCase() === 'JUP') || tasks[9].value[0] || null;
      if (!next.jupiterToken) nextErrors.jupiter = 'Jupiter token search returned no match.';
    } else nextErrors.jupiter = String(tasks[9].reason);
    if (tasks[10].status === 'fulfilled') {
      const [meta, contexts] = tasks[10].value;
      next.hyperliquidMarkets = (meta.universe || []).map((asset, index) => ({ name: asset.name, maxLeverage: asset.maxLeverage, ...(contexts[index] || {}) })).filter((market) => market.markPx).sort((a, b) => Number(b.dayNtlVlm || 0) - Number(a.dayNtlVlm || 0)).slice(0, 10);
      if (!next.hyperliquidMarkets.length) nextErrors.hyperliquid = 'No active perpetual markets returned.';
    } else nextErrors.hyperliquid = String(tasks[10].reason);
    if (tasks[6].status === 'fulfilled') {
      const usdc = tasks[6].value.data.find((coin) => coin.symbol.toUpperCase() === 'USDC' && /usd coin/i.test(coin.name));
      next.usdcSupply = usdc?.circulatingUsd ?? null;
      next.usdcChains = usdc?.chainsCount ?? null;
      if (!usdc) nextErrors.usdc = 'USDC not returned by the stablecoin dataset.';
    } else nextErrors.usdc = String(tasks[6].reason);

    setData(next);
    setErrors(nextErrors);
    setUpdatedAt(new Date().toISOString());
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const aaveReserveCount = useMemo(
    () => data.aave.reduce((sum, market) => sum + (market.supplyReserves?.length || 0), 0),
    [data.aave]
  );

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#1E293B] dark:bg-[#0F1623]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#0052FF]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Protocol & Ecosystem Integrations</h3>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">READ-ONLY</span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Public data adapters. No wallet approvals, transaction building, custody or paid API keys.
            </p>
          </div>
          <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-[#0052FF] disabled:opacity-60 dark:border-[#334155] dark:text-slate-200">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh integrations
          </button>
        </div>
        {updatedAt && <p className="mt-2 text-[10px] text-slate-400">Fetched {new Date(updatedAt).toLocaleString()} · Each source has its own upstream update cadence.</p>}
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Aave V3 markets</div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{data.aave.length}</div>
          <div className="mt-1 text-xs text-slate-500">{aaveReserveCount} supply-reserve records · {data.aaveV4Chains.length} V4 chain records</div>
          {errors.aaveV3 && <p className="mt-2 text-[10px] text-amber-600">V3: {errors.aaveV3}</p>}
          {errors.aaveV4 && <p className="mt-1 text-[10px] text-amber-600">V4: {errors.aaveV4}</p>}
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Morpho coverage</div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{data.morphoMarkets.length}</div>
          <div className="mt-1 text-xs text-slate-500">Listed Blue markets · {data.morphoVaults.length} recent V2 vaults</div>
          {errors.morphoMarkets && <p className="mt-2 text-[10px] text-amber-600">{errors.morphoMarkets}</p>}
          {errors.morphoVaults && <p className="mt-1 text-[10px] text-amber-600">{errors.morphoVaults}</p>}
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Uniswap pools indexed</div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{data.uniswapPairs.length}</div>
          <div className="mt-1 text-xs text-slate-500">DEX Screener search results filtered to Uniswap venues</div>
          {errors.uniswap && <p className="mt-2 text-[10px] text-amber-600">{errors.uniswap}</p>}
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Lido stETH 7-day SMA APR</div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{data.lidoApr === null ? '—' : `${data.lidoApr.toFixed(2)}%`}</div>
          <div className="mt-1 text-xs text-slate-500">Official Lido read-only API</div>
          {errors.lido && <p className="mt-2 text-[10px] text-amber-600">{errors.lido}</p>}
        </article>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#1E293B] dark:bg-[#0F1623]">
        <div className="flex items-center gap-2 border-b border-slate-200 p-4 dark:border-[#1E293B]">
          <Waves className="h-4 w-4 text-[#0052FF]" />
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Aave Lending Markets</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">V3 market size, available liquidity and selected reserve supply/borrow rates.</p>
          </div>
          <a className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-[#0052FF]" href="https://app.aave.com/" target="_blank" rel="noreferrer">Aave app <ArrowUpRight className="h-3 w-3" /></a>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 dark:bg-[#070B12] dark:text-slate-400">
              <tr><th className="p-3">Market / chain</th><th className="p-3 text-right">Market size</th><th className="p-3 text-right">Available liquidity</th><th className="p-3">Reserve rates by asset</th><th className="p-3">Market contract</th></tr>
            </thead>
            <tbody>
              {data.aave.slice(0, 16).map((market) => {
                return <tr key={`${market.chain.chainId}-${market.address}`} className="border-t border-slate-100 dark:border-[#1E293B]">
                  <td className="p-3"><div className="font-semibold text-slate-900 dark:text-white">{market.name}</div><div className="text-[10px] text-slate-500">{market.chain.name} · {market.chain.chainId}</div></td>
                  <td className="p-3 text-right font-mono">{formatUsd(numberValue(market.totalMarketSize) || 0, true)}</td>
                  <td className="p-3 text-right font-mono">{formatUsd(numberValue(market.totalAvailableLiquidity) || 0, true)}</td>
                  <td className="p-3 text-slate-600 dark:text-slate-300">
                    {[...(market.supplyReserves || [])].slice(0, 5).map((reserve) => {
                      const symbol = reserve.underlyingToken?.symbol || 'Asset';
                      const supply = reserve.supplyInfo?.apy?.formatted;
                      const borrow = market.borrowReserves?.find((item) => item.underlyingToken?.address === reserve.underlyingToken?.address)?.borrowInfo?.apy?.formatted;
                      return <div key={reserve.underlyingToken?.address || symbol} className="whitespace-nowrap text-[10px]">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{symbol}</span>
                        <span className="ml-1">Supply {supply ? `${supply}%` : '—'} · Borrow {borrow ? `${borrow}%` : '—'}</span>
                      </div>;
                    })}
                    {!market.supplyReserves?.length && '—'}
                  </td>
                  <td className="p-3 font-mono text-[10px] text-slate-500">{shortAddress(market.address)}</td>
                </tr>;
              })}
              {!data.aave.length && <tr><td colSpan={5} className="p-5 text-center text-slate-500">Aave market data unavailable. Refresh or check the source status above.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#1E293B] dark:bg-[#0F1623]">
          <div className="border-b border-slate-200 p-4 dark:border-[#1E293B]">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Uniswap pool intelligence</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">DEX Screener indexed pools matching selected major pairs. Liquidity and volume are venue-reported.</p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
            {data.uniswapPairs.slice(0, 8).map((pair) => <a key={`${pair.chainId}-${pair.pairAddress}`} href={pair.url || 'https://app.uniswap.org/'} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 p-3 hover:bg-slate-50 dark:hover:bg-[#111C2D]">
              <div className="min-w-0"><div className="text-xs font-semibold text-slate-900 dark:text-white">{pair.baseToken?.symbol || 'Token'} / {pair.quoteToken?.symbol || 'Quote'}</div><div className="mt-0.5 text-[10px] text-slate-500">{pair.chainId} · {pair.dexId} · {shortAddress(pair.pairAddress)}</div></div>
              <div className="shrink-0 text-right"><div className="font-mono text-xs text-slate-900 dark:text-white">{pair.priceUsd ? `$${Number(pair.priceUsd).toLocaleString(undefined, { maximumFractionDigits: 6 })}` : '—'}</div><div className="text-[10px] text-slate-500">Liq {formatUsd(pair.liquidity?.usd || 0, true)} · Vol {formatUsd(pair.volume?.h24 || 0, true)}</div></div>
            </a>)}
            {!data.uniswapPairs.length && <p className="p-4 text-xs text-slate-500">No Uniswap pools available for these pair searches right now.</p>}
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#1E293B] dark:bg-[#0F1623]">
          <div className="border-b border-slate-200 p-4 dark:border-[#1E293B]">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Morpho market & vault directory</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">Public API discovery records. Market configuration is not a live APY or liquidity quote.</p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
            {data.morphoMetrics.map((metric) => <div key={`${metric.chain_id}-${metric.market_id}`} className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0"><div className="text-xs font-semibold text-slate-900 dark:text-white">Blue market · chain {metric.chain_id}</div><div className="truncate text-[10px] text-slate-500">{shortAddress(metric.market_id)} · 7-day realized APY (rewards excluded)</div></div>
              <div className="shrink-0 text-right text-[10px] text-slate-600 dark:text-slate-300"><div>Supply {metric.supplyApy7d === null ? '—' : `${(metric.supplyApy7d * 100).toFixed(2)}%`}</div><div>Borrow {metric.borrowApy7d === null ? '—' : `${(metric.borrowApy7d * 100).toFixed(2)}%`}</div></div>
            </div>)}
            {errors.morphoMetrics && <p className="px-3 pt-2 text-[10px] text-amber-600">{errors.morphoMetrics}</p>}
            {data.morphoVaults.slice(0, 7).map((vault) => <div key={`${vault.chain_id}-${vault.vault_address}`} className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0"><div className="truncate text-xs font-semibold text-slate-900 dark:text-white">{vault.name || vault.symbol || 'Morpho Vault'}</div><div className="text-[10px] text-slate-500">Chain {vault.chain_id} · {vault.symbol || 'Vault'} · {shortAddress(vault.vault_address)}</div></div>
              <a href="https://app.morpho.org/" target="_blank" rel="noreferrer" className="shrink-0 text-[10px] font-semibold text-[#0052FF]">View <ExternalLink className="inline h-3 w-3" /></a>
            </div>)}
            {!data.morphoVaults.length && <p className="p-4 text-xs text-slate-500">Morpho vault directory unavailable.</p>}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#0052FF]" />
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Circle / USDC supply context</h4>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div><div className="text-xs text-slate-500">USDC circulating supply (USD)</div><div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{data.usdcSupply === null ? '—' : formatUsd(data.usdcSupply, true)}</div></div>
          <div><div className="text-xs text-slate-500">Reported chain coverage</div><div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{data.usdcChains ?? '—'}</div></div>
          <div className="col-span-2 text-[10px] leading-relaxed text-slate-500 sm:col-span-1">Supply and chain count are sourced from DefiLlama's stablecoin dataset, not a direct Circle issuer attestation. They are not proof of reserves.</div>
        </div>
        {errors.usdc && <p className="mt-2 text-xs text-amber-600">{errors.usdc}</p>}
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#1E293B] dark:bg-[#0F1623]">
        <div className="border-b border-slate-200 p-4 dark:border-[#1E293B]">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Broader DeFi protocol coverage already indexed by QRYNTEX</h4>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Live protocol TVL and yield coverage from the existing DefiLlama connectors. This extends beyond the direct integrations above without duplicating API calls.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3">
          {protocols.filter((protocol) => /aave|morpho|uniswap|curve|compound|maker|sky|spark|pendle|lido|rocket pool|eigenlayer|ether\.fi|balancer|aerodrome|gmx|hyperliquid|jupiter|raydium|kamino|ondo/i.test(protocol.name))
            .sort((a, b) => b.tvl - a.tvl).slice(0, 21).map((protocol) => (
              <div key={protocol.id} className="rounded-lg border border-slate-100 p-3 dark:border-[#1E293B]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><div className="truncate text-xs font-semibold text-slate-900 dark:text-white">{protocol.name}</div><div className="mt-0.5 truncate text-[10px] text-slate-500">{protocol.category} · {protocol.chains.slice(0, 3).join(', ')}</div></div>
                  <div className="shrink-0 text-right font-mono text-xs text-slate-900 dark:text-white">{formatUsd(protocol.tvl, true)}</div>
                </div>
                <a href={protocol.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-[#0052FF]">Protocol source <ExternalLink className="h-3 w-3" /></a>
              </div>
            ))}
          {!protocols.length && <p className="p-3 text-xs text-slate-500">Protocol index is currently unavailable.</p>}
        </div>
        <div className="border-t border-slate-200 p-3 text-[10px] text-slate-500 dark:border-[#1E293B]">
          Existing live yield connector currently indexes {yields.length.toLocaleString()} pools. APY comparisons should be checked for pool, chain, token pair, TVL and reward composition before interpretation.
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2"><Activity className="h-4 w-4 text-[#0052FF]" /><h4 className="text-sm font-semibold text-slate-900 dark:text-white">Additional market integrations</h4></div>
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <article className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#1E293B] dark:bg-[#0F1623]">
            <div className="border-b border-slate-200 p-4 dark:border-[#1E293B]"><h5 className="text-sm font-semibold text-slate-900 dark:text-white">Pendle yield markets</h5><p className="text-xs text-slate-500">Cross-chain PT/YT markets, TVL, volume and implied yield.</p></div>
            <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
              {data.pendleMarkets.slice(0, 6).map((market) => <div key={market.address} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0"><div className="truncate text-xs font-semibold text-slate-900 dark:text-white">{market.name || "Pendle market"} · {market.protocol || "Underlying"}</div><div className="text-[10px] text-slate-500">TVL {formatUsd(market.details?.totalTvl || 0, true)} · Expires {market.expiry ? new Date(market.expiry).toLocaleDateString() : "—"}</div></div>
                <div className="shrink-0 text-right text-[10px] text-slate-600 dark:text-slate-300"><div>Implied APY {market.details?.impliedApy === undefined ? "—" : (market.details.impliedApy * 100).toFixed(2) + "%"}</div><div>Volume {formatUsd(market.details?.tradingVolume || 0, true)}</div></div>
              </div>)}
              {!data.pendleMarkets.length && <p className="p-4 text-xs text-slate-500">{errors.pendle || "Pendle data unavailable."}</p>}
            </div>
          </article>
          <article className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#1E293B] dark:bg-[#0F1623]">
            <div className="border-b border-slate-200 p-4 dark:border-[#1E293B]"><h5 className="text-sm font-semibold text-slate-900 dark:text-white">Raydium Solana liquidity pools</h5><p className="text-xs text-slate-500">Top pools by reported liquidity, 24-hour volume and APR.</p></div>
            <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
              {data.raydiumPools.slice(0, 6).map((pool) => <div key={pool.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0"><div className="truncate text-xs font-semibold text-slate-900 dark:text-white">{pool.mintA?.symbol || "Token A"} / {pool.mintB?.symbol || "Token B"}</div><div className="text-[10px] text-slate-500">{shortAddress(pool.id)} · {formatUsd(pool.tvl || 0, true)} TVL</div></div>
                <div className="shrink-0 text-right text-[10px] text-slate-600 dark:text-slate-300"><div>24h Vol {formatUsd(pool.day?.volume || 0, true)}</div><div>Reported APR {pool.day?.apr === undefined ? "—" : pool.day.apr.toFixed(2) + "%"}</div></div>
              </div>)}
              {!data.raydiumPools.length && <p className="p-4 text-xs text-slate-500">{errors.raydium || "Raydium data unavailable."}</p>}
            </div>
          </article>
          <article className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
            <h5 className="text-sm font-semibold text-slate-900 dark:text-white">Jupiter token intelligence · Solana</h5>
            {data.jupiterToken ? <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div><div className="text-slate-500">Token</div><div className="mt-1 font-semibold text-slate-900 dark:text-white">{data.jupiterToken.name} ({data.jupiterToken.symbol})</div></div>
              <div><div className="text-slate-500">Verification / organic score</div><div className="mt-1 font-semibold text-slate-900 dark:text-white">{data.jupiterToken.isVerified ? "Verified" : "Unverified"} · {data.jupiterToken.organicScore?.toFixed(0) ?? "—"}/100</div></div>
              <div><div className="text-slate-500">USD price / market cap</div><div className="mt-1 font-semibold text-slate-900 dark:text-white">{data.jupiterToken.usdPrice ? "$" + data.jupiterToken.usdPrice.toLocaleString(undefined, { maximumFractionDigits: 6 }) : "—"} · {formatUsd(data.jupiterToken.mcap || 0, true)}</div></div>
              <div><div className="text-slate-500">Liquidity / holders</div><div className="mt-1 font-semibold text-slate-900 dark:text-white">{formatUsd(data.jupiterToken.liquidity || 0, true)} · {(data.jupiterToken.holderCount || 0).toLocaleString()}</div></div>
            </div> : <p className="mt-3 text-xs text-slate-500">{errors.jupiter || "Jupiter data unavailable."}</p>}
            <p className="mt-3 text-[10px] text-slate-500">One keyless token lookup per refresh; Jupiter applies a low unauthenticated request limit.</p>
          </article>
          <article className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#1E293B] dark:bg-[#0F1623]">
            <div className="border-b border-slate-200 p-4 dark:border-[#1E293B]"><h5 className="text-sm font-semibold text-slate-900 dark:text-white">Hyperliquid perpetual markets</h5><p className="text-xs text-slate-500">Mark price, funding, open interest and 24-hour notional volume. No account data or trading.</p></div>
            <div className="overflow-x-auto"><table className="w-full min-w-[440px] text-left text-[10px]"><thead className="bg-slate-50 text-slate-500 dark:bg-[#070B12]"><tr><th className="p-2">Asset</th><th className="p-2 text-right">Mark</th><th className="p-2 text-right">Funding</th><th className="p-2 text-right">Open interest</th><th className="p-2 text-right">24h volume</th></tr></thead><tbody>
              {data.hyperliquidMarkets.map((market) => <tr key={market.name} className="border-t border-slate-100 dark:border-[#1E293B]"><td className="p-2 font-semibold text-slate-900 dark:text-white">{market.name}</td><td className="p-2 text-right font-mono">{market.markPx || "—"}</td><td className="p-2 text-right font-mono">{market.funding ? (Number(market.funding) * 100).toFixed(4) + "%" : "—"}</td><td className="p-2 text-right font-mono">{market.openInterest || "—"}</td><td className="p-2 text-right font-mono">{formatUsd(numberValue(market.dayNtlVlm) || 0, true)}</td></tr>)}
              {!data.hyperliquidMarkets.length && <tr><td colSpan={5} className="p-4 text-center text-slate-500">{errors.hyperliquid || "Hyperliquid data unavailable."}</td></tr>}
            </tbody></table></div>
          </article>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Connected ecosystem sources</h4>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {sourceLinks.map((source) => <a key={source.name} href={source.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 p-3 hover:border-[#0052FF]/50 dark:border-[#1E293B]">
            <div><div className="text-xs font-semibold text-slate-900 dark:text-white">{source.name}</div><div className="mt-0.5 text-[10px] text-slate-500">{source.detail}</div></div>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          </a>)}
        </div>
        <p className="mt-3 text-[10px] leading-relaxed text-slate-500">
          Binance and Coinbase spot market feeds, DefiLlama TVL/fees/yields, DEX aggregators and LI.FI routing summaries remain in their existing QRYNTEX modules. This panel adds protocol-level reads; it does not enable trading, bridging, lending or wallet transactions.
        </p>
      </section>
    </div>
  );
};
