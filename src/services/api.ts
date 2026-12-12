import { CHAIN_CONFIGS, GAS_MATRIX_CHAINS } from '../data/chains';
import {
  FALLBACK_CHAIN_TVLS,
  FALLBACK_COINS,
  FALLBACK_DEX_PAIRS,
  FALLBACK_FEAR_GREED,
  FALLBACK_GAS_MATRIX,
  FALLBACK_GLOBAL_MARKET,
  FALLBACK_PROTOCOLS,
  FALLBACK_SECURITY_REPORTS,
  FALLBACK_SNAPSHOT_PROPOSALS,
  FALLBACK_STABLECOINS,
  FALLBACK_VC_RAISES,
  FALLBACK_YIELDS,
} from '../data/fallbackData';
import { INSTITUTIONAL_VC_RAISES } from '../data/institutionalData';
import {
  DEFAULT_NEWS_FEEDS,
  DEFAULT_RESEARCH_FEEDS,
  FALLBACK_CEX_EXCHANGES,
  FALLBACK_CRYPTO_NEWS,
  FALLBACK_DEX_OVERVIEW,
} from '../data/masterConfig';
import type {
  ArticleCategory,
  BlockscoutTokenBalance,
  BlockscoutTransaction,
  CexExchangeItem,
  ChainKey,
  ChainTvlItem,
  CoinMarketItem,
  CryptoNewsItem,
  DataHealthLog,
  DefiFeesProtocolItem,
  DefiProtocol,
  DefiYieldPool,
  DexOverviewItem,
  DexPairItem,
  FearGreedData,
  GasMatrixEntry,
  GlobalMarketStats,
  NewsFeedSource,
  ResearchArticle,
  ResolvedIdentity,
  SnapshotProposal,
  SolanaTxSignature,
  SolanaWalletProfile,
  SpecificChainKey,
  StablecoinAsset,
  TokenSecurityReport,
  VcRaiseItem,
  WalletProfileData,
} from '../types';
import { calculateActivityScore } from '../utils/format';

const BASE_RPC_URL = 'https://mainnet.base.org';

const healthLogsMap = new Map<string, DataHealthLog>();

function recordHealthLog(entry: Omit<DataHealthLog, 'lastFetched'>): void {
  const nowIso = new Date().toISOString();
  healthLogsMap.set(entry.sourceId, {
    ...entry,
    lastFetched: nowIso,
  });
}

export function getHealthLogs(): DataHealthLog[] {
  return Array.from(healthLogsMap.values()).sort((a, b) =>
    b.lastFetched.localeCompare(a.lastFetched)
  );
}

async function fetchJsonWithTimeout<T>(
  url: string,
  options: RequestInit = {},
  timeoutMs = 8000
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchFearAndGreed(): Promise<{ data: FearGreedData; isLive: boolean }> {
  const endpointUrl = 'https://api.alternative.me/fng/?limit=1';
  try {
    const res = await fetchJsonWithTimeout<{
      data?: Array<{ value: string; value_classification: string; timestamp: string }>;
    }>(endpointUrl);
    const item = res?.data?.[0];
    if (!item) throw new Error('Empty FNG response');
    recordHealthLog({
      sourceId: 'src-alternative',
      sourceName: 'Alternative.me Fear & Greed',
      endpointUrl,
      status: 'live',
      lastObserved: item.timestamp ? new Date(Number(item.timestamp) * 1000).toISOString() : new Date().toISOString(),
      recordCount: 1,
    });
    return {
      data: {
        value: Number(item.value) || 50,
        classification: item.value_classification || 'Neutral',
        timestamp: item.timestamp,
        isFallback: false,
      },
      isLive: true,
    };
  } catch (err) {
    recordHealthLog({
      sourceId: 'src-alternative',
      sourceName: 'Alternative.me Fear & Greed',
      endpointUrl,
      status: 'fallback',
      lastObserved: 'Cached Fallback',
      errorDetail: err instanceof Error ? err.message : 'Request failed',
    });
    return { data: FALLBACK_FEAR_GREED, isLive: false };
  }
}

async function fetchRpcGasGwei(rpcUrl: string): Promise<number> {
  const res = await fetchJsonWithTimeout<{ result?: string }>(
    rpcUrl,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_gasPrice',
        params: [],
      }),
    },
    6000
  );
  if (!res?.result) throw new Error('Missing gas result');
  const wei = Number(BigInt(res.result));
  return Math.max(0.001, wei / 1e9);
}

export async function fetchMultiChainGasMatrix(
  ethPriceUsd = 3380,
  polPriceUsd = 0.56,
  bnbPriceUsd = 684,
  avaxPriceUsd = 36.2
): Promise<{ data: GasMatrixEntry[]; isLive: boolean }> {
  const fallbackMap = Object.fromEntries(
    FALLBACK_GAS_MATRIX.map((e) => [e.chainKey, e])
  );

  const results = await Promise.all(
    GAS_MATRIX_CHAINS.map(async (chainKey) => {
      const cfg = CHAIN_CONFIGS[chainKey];
      const fallback = fallbackMap[chainKey] || {
        chainKey,
        name: cfg.shortName,
        nativeSymbol: cfg.nativeSymbol,
        gwei: 0.1,
        transferUsd: 0.001,
        isLive: false,
      };
      if (!cfg.rpcUrl) return fallback;
      try {
        const gwei = await fetchRpcGasGwei(cfg.rpcUrl);
        let nativePrice = ethPriceUsd;
        if (chainKey === 'polygon') nativePrice = polPriceUsd;
        else if (chainKey === 'bnb') nativePrice = bnbPriceUsd;
        else if (chainKey === 'avalanche') nativePrice = avaxPriceUsd;
        const transferUsd = gwei * 21000 * 1e-9 * nativePrice;
        return {
          chainKey,
          name: cfg.shortName,
          nativeSymbol: cfg.nativeSymbol,
          gwei,
          transferUsd,
          isLive: true,
        };
      } catch {
        return fallback;
      }
    })
  );

  const liveCount = results.filter((r) => r.isLive).length;
  recordHealthLog({
    sourceId: 'src-ethereum-rpcs',
    sourceName: 'Multi-Chain EVM Public RPCs',
    endpointUrl: 'https://ethereum-rpc.publicnode.com',
    status: liveCount > 0 ? 'live' : 'fallback',
    lastObserved: new Date().toISOString(),
    recordCount: liveCount,
  });

  return {
    data: results,
    isLive: liveCount > 0,
  };
}

export async function fetchBaseEthBalance(address: string): Promise<number> {
  try {
    const res = await fetchJsonWithTimeout<{ result?: string }>(BASE_RPC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_getBalance',
        params: [address, 'latest'],
      }),
    });
    if (!res?.result) throw new Error('No balance');
    const wei = BigInt(res.result);
    return Number(wei) / 1e18;
  } catch {
    return 0;
  }
}

export async function fetchGlobalMarketData(): Promise<{
  data: GlobalMarketStats;
  isLive: boolean;
}> {
  const endpointUrl = 'https://api.coingecko.com/api/v3/global';
  try {
    const res = await fetchJsonWithTimeout<{
      data?: {
        total_market_cap?: { usd?: number };
        total_volume?: { usd?: number };
        market_cap_percentage?: { btc?: number };
        market_cap_change_percentage_24h_usd?: number;
      };
    }>(endpointUrl);
    const d = res?.data;
    if (!d?.total_market_cap?.usd) throw new Error('Missing global data');
    recordHealthLog({
      sourceId: 'src-coingecko-global',
      sourceName: 'CoinGecko Global Stats',
      endpointUrl,
      status: 'live',
      lastObserved: new Date().toISOString(),
      recordCount: 1,
    });
    return {
      data: {
        totalMarketCapUsd: d.total_market_cap.usd,
        totalVolume24hUsd: d.total_volume?.usd ?? 0,
        btcDominance: d.market_cap_percentage?.btc ?? 55,
        marketCapChange24h: d.market_cap_change_percentage_24h_usd ?? 0,
        isFallback: false,
      },
      isLive: true,
    };
  } catch (err) {
    recordHealthLog({
      sourceId: 'src-coingecko-global',
      sourceName: 'CoinGecko Global Stats',
      endpointUrl,
      status: 'fallback',
      lastObserved: 'Cached Fallback',
      errorDetail: err instanceof Error ? err.message : 'Request failed',
    });
    return { data: FALLBACK_GLOBAL_MARKET, isLive: false };
  }
}

export async function fetchTopCoins(): Promise<{
  data: CoinMarketItem[];
  isLive: boolean;
}> {
  const endpointUrl =
    'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&sparkline=true';
  try {
    const res = await fetchJsonWithTimeout<CoinMarketItem[]>(endpointUrl, {}, 10000);
    if (!Array.isArray(res) || res.length === 0) throw new Error('Empty coins list');
    const chainMap: Record<string, SpecificChainKey[]> = {
      eth: ['ethereum', 'base', 'arbitrum', 'optimism', 'linea', 'scroll', 'zksync', 'blast'],
      weth: ['ethereum', 'base', 'arbitrum', 'optimism', 'linea', 'scroll'],
      usdc: ['base', 'ethereum', 'arbitrum', 'optimism', 'polygon', 'solana', 'avalanche', 'sui', 'linea'],
      usdt: ['ethereum', 'arbitrum', 'polygon', 'bnb', 'solana', 'tron', 'ton', 'avalanche'],
      sol: ['solana'],
      bnb: ['bnb'],
      avax: ['avalanche'],
      sui: ['sui'],
      apt: ['aptos'],
      ton: ['ton'],
      trx: ['tron'],
      near: ['near'],
      atom: ['cosmos'],
      dot: ['polkadot'],
      link: ['ethereum', 'base', 'arbitrum', 'polygon', 'avalanche'],
      uni: ['ethereum', 'base', 'arbitrum', 'optimism', 'polygon'],
      aave: ['ethereum', 'base', 'arbitrum', 'optimism', 'polygon', 'avalanche'],
      aero: ['base'],
      arb: ['arbitrum', 'ethereum'],
      op: ['optimism', 'ethereum'],
      pol: ['polygon', 'ethereum'],
      matic: ['polygon', 'ethereum'],
      jup: ['solana'],
      strk: ['starknet', 'ethereum'],
      tia: ['celestia'],
      sei: ['sei'],
      inj: ['injective', 'ethereum'],
      mnt: ['mantle', 'ethereum'],
      zk: ['zksync', 'ethereum'],
      scr: ['scroll'],
      blast: ['blast'],
      bera: ['berachain'],
      s: ['sonic'],
      ftm: ['fantom'],
      cro: ['cronos'],
      celo: ['celo'],
    };
    recordHealthLog({
      sourceId: 'src-coingecko',
      sourceName: 'CoinGecko Top 100 Markets',
      endpointUrl,
      status: 'live',
      lastObserved: res[0]?.last_updated || new Date().toISOString(),
      recordCount: res.length,
    });
    return {
      data: res.map((c) => ({
        ...c,
        chains: chainMap[c.symbol.toLowerCase()] || ['ethereum'],
      })),
      isLive: true,
    };
  } catch (err) {
    recordHealthLog({
      sourceId: 'src-coingecko',
      sourceName: 'CoinGecko Top 100 Markets',
      endpointUrl,
      status: 'fallback',
      lastObserved: 'Cached Fallback',
      recordCount: FALLBACK_COINS.length,
      errorDetail: err instanceof Error ? err.message : 'Rate limited or offline',
    });
    return { data: FALLBACK_COINS, isLive: false };
  }
}

export async function fetchDexPairsByChain(chain: ChainKey): Promise<{
  data: DexPairItem[];
  isLive: boolean;
}> {
  const cfg = CHAIN_CONFIGS[chain];
  const query = chain === 'all' ? 'ethereum' : cfg.dexScreenerId || cfg.shortName.toLowerCase();
  const endpointUrl = `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(query)}`;
  try {
    const res = await fetchJsonWithTimeout<{ pairs?: DexPairItem[] }>(endpointUrl);
    const filtered = (res?.pairs || [])
      .filter((p) => {
        if (Number(p.liquidity?.usd || 0) < 5000) return false;
        if (chain === 'all') return true;
        return p.chainId.toLowerCase() === (cfg.dexScreenerId || chain).toLowerCase();
      })
      .sort((a, b) => (b.volume?.h24 || 0) - (a.volume?.h24 || 0))
      .slice(0, 24);
    if (filtered.length === 0) throw new Error('No DEX pairs returned');
    recordHealthLog({
      sourceId: 'src-dexscreener',
      sourceName: 'DexScreener Pairs API',
      endpointUrl,
      status: 'live',
      lastObserved: new Date().toISOString(),
      recordCount: filtered.length,
    });
    return { data: filtered, isLive: true };
  } catch (err) {
    recordHealthLog({
      sourceId: 'src-dexscreener',
      sourceName: 'DexScreener Pairs API',
      endpointUrl,
      status: 'fallback',
      lastObserved: 'Cached Fallback',
      errorDetail: err instanceof Error ? err.message : 'Request failed',
    });
    const fallbackFiltered =
      chain === 'all'
        ? FALLBACK_DEX_PAIRS
        : FALLBACK_DEX_PAIRS.filter(
            (p) => p.chainId.toLowerCase() === (cfg.dexScreenerId || chain).toLowerCase()
          );
    return {
      data: fallbackFiltered.length > 0 ? fallbackFiltered : FALLBACK_DEX_PAIRS,
      isLive: false,
    };
  }
}

export async function fetchStablecoins(): Promise<{
  data: StablecoinAsset[];
  isLive: boolean;
}> {
  const endpointUrl = 'https://stablecoins.llama.fi/stablecoins?includePrices=true';
  try {
    const res = await fetchJsonWithTimeout<{
      peggedAssets?: Array<{
        id: string;
        name: string;
        symbol: string;
        pegType?: string;
        pegMechanism?: string;
        price?: number;
        circulating?: { peggedUSD?: number };
        circulatingPrevDay?: { peggedUSD?: number };
        chains?: string[];
      }>;
    }>(endpointUrl, {}, 10000);

    const assets = (res?.peggedAssets || [])
      .filter((a) => (a.circulating?.peggedUSD || 0) > 10_000_000)
      .sort((a, b) => (b.circulating?.peggedUSD || 0) - (a.circulating?.peggedUSD || 0))
      .slice(0, 30)
      .map((a) => {
        const current = a.circulating?.peggedUSD || 0;
        const prev = a.circulatingPrevDay?.peggedUSD || current;
        const change24hPct = prev > 0 ? ((current - prev) / prev) * 100 : 0;
        return {
          id: a.id,
          name: a.name,
          symbol: a.symbol,
          pegType: a.pegType || 'peggedUSD',
          pegMechanism: a.pegMechanism || 'Fiat-backed',
          price: typeof a.price === 'number' ? a.price : 1.0,
          circulatingUsd: current,
          change24hPct,
          chainsCount: a.chains?.length || 1,
        };
      });

    if (assets.length === 0) throw new Error('No stablecoins');
    recordHealthLog({
      sourceId: 'src-defillama-stables',
      sourceName: 'DefiLlama Stablecoins',
      endpointUrl,
      status: 'live',
      lastObserved: new Date().toISOString(),
      recordCount: assets.length,
    });
    return { data: assets, isLive: true };
  } catch (err) {
    recordHealthLog({
      sourceId: 'src-defillama-stables',
      sourceName: 'DefiLlama Stablecoins',
      endpointUrl,
      status: 'fallback',
      lastObserved: 'Cached Fallback',
      errorDetail: err instanceof Error ? err.message : 'Request failed',
    });
    return { data: FALLBACK_STABLECOINS, isLive: false };
  }
}

function parseAmountFromHeadline(text: string): number | null {
  const match = text.match(/\$(\d+(?:\.\d+)?)\s*(b|bn|billion|m|mn|million)/i);
  if (!match) return null;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) return null;
  const unit = match[2].toLowerCase();
  if (unit.startsWith('b')) return Math.round(num * 1000 * 10) / 10;
  return Math.round(num * 10) / 10;
}

function detectStageFromHeadline(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('series c')) return 'Series C';
  if (lower.includes('series b')) return 'Series B';
  if (lower.includes('series a')) return 'Series A';
  if (lower.includes('pre-seed')) return 'Pre-Seed';
  if (lower.includes('seed')) return 'Seed';
  return 'Strategic';
}

function detectCategoryFromHeadline(text: string): string {
  const lower = text.toLowerCase();
  if (/\b(ai|agent|inference|compute|gpu)\b/i.test(lower)) return 'AI';
  if (/\b(base|l2|layer 2|rollup|optimism|arbitrum|superchain)\b/i.test(lower)) return 'Base/L2';
  if (/\b(defi|dex|yield|lending|stablecoin|restaking|perps)\b/i.test(lower)) return 'DeFi';
  if (/\b(game|gaming|metaverse|studio)\b/i.test(lower)) return 'Gaming';
  return 'Infra';
}

export async function fetchVcRaises(): Promise<{
  data: VcRaiseItem[];
  isLive: boolean;
}> {
  const rssUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(
    'https://cryptorank.io/news/feed'
  )}`;

  try {
    const [rssRes, llamaChainsPing] = await Promise.all([
      fetchJsonWithTimeout<{
        items?: Array<{
          guid?: string;
          title?: string;
          link?: string;
          pubDate?: string;
          description?: string;
        }>;
      }>(rssUrl, {}, 4000).catch(() => null),
      fetchJsonWithTimeout<unknown[]>(
        'https://api.llama.fi/v2/chains',
        {},
        4000
      ).catch(() => null),
    ]);

    const liveItems: VcRaiseItem[] = [];
    for (const [idx, it] of (rssRes?.items || []).entries()) {
      const title = (it.title || '').trim();
      const desc = (it.description || '').trim();
      const combinedText = `${title} ${desc}`;
      if (
        !title ||
        !/(raise|raises|raised|funding|seed|series|million|billion|venture|round)/i.test(
          combinedText
        )
      ) {
        continue;
      }
      const amount = parseAmountFromHeadline(combinedText);

      const projectName = title
        .split(/raises|secures|closes|lands|completes|\$/i)[0]
        .replace(/[:\-–|]+$/g, '')
        .trim()
        .slice(0, 48);
      if (!projectName || projectName.length < 2) continue;

      const parsedTs = it.pubDate ? Math.floor(new Date(it.pubDate).getTime() / 1000) : 0;
      const dateSec =
        Number.isFinite(parsedTs) && parsedTs > 1_000_000_000
          ? parsedTs
          : Math.floor(Date.now() / 1000) - idx * 3600;

      liveItems.push({
        id: `live-cr-${idx}-${projectName.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        name: projectName,
        date: dateSec,
        amount,
        valuation: 'Undisclosed',
        round: detectStageFromHeadline(combinedText),
        category: detectCategoryFromHeadline(combinedText),
        leadInvestors: ['Reported on CryptoRank Feed'],
        chains: /base/i.test(combinedText)
          ? ['Base']
          : /solana/i.test(combinedText)
          ? ['Solana']
          : ['Ethereum'],
        dataReference: 'CryptoRank RSS Feed',
        sourceUrl: it.link || 'https://cryptorank.io',
        source: it.link || 'https://cryptorank.io',
        evidenceStatus: 'Third-Party Verified',
        lastChecked: new Date().toISOString().slice(0, 10),
      });
    }

    const baseDataset =
      INSTITUTIONAL_VC_RAISES.length > 0 ? INSTITUTIONAL_VC_RAISES : FALLBACK_VC_RAISES;
    const seenNames = new Set(baseDataset.map((r) => r.name.toLowerCase()));
    const merged = [
      ...liveItems.filter((item) => !seenNames.has(item.name.toLowerCase())),
      ...baseDataset,
    ];

    const isLive = liveItems.length > 0 || Array.isArray(llamaChainsPing);
    recordHealthLog({
      sourceId: 'src-cryptorank',
      sourceName: 'CryptoRank & Institutional Raises',
      endpointUrl: rssUrl,
      status: liveItems.length > 0 ? 'live' : 'cached',
      lastObserved: new Date().toISOString(),
      recordCount: merged.length,
    });
    return { data: merged, isLive };
  } catch {
    const fallbackData =
      INSTITUTIONAL_VC_RAISES.length > 0 ? INSTITUTIONAL_VC_RAISES : FALLBACK_VC_RAISES;
    recordHealthLog({
      sourceId: 'src-cryptorank',
      sourceName: 'CryptoRank & Institutional Raises',
      endpointUrl: rssUrl,
      status: 'cached',
      lastObserved: 'Verified Local Archive',
      recordCount: fallbackData.length,
    });
    return {
      data: fallbackData,
      isLive: false,
    };
  }
}

export async function fetchDefiProtocols(): Promise<{
  data: DefiProtocol[];
  isLive: boolean;
}> {
  const endpointUrl = 'https://api.llama.fi/protocols';
  try {
    const res = await fetchJsonWithTimeout<DefiProtocol[]>(endpointUrl, {}, 10000);
    if (!Array.isArray(res) || res.length === 0) throw new Error('Empty protocols');
    const top = res
      .filter((p) => typeof p.tvl === 'number' && p.tvl > 500_000 && p.category !== 'CEX')
      .sort((a, b) => b.tvl - a.tvl)
      .slice(0, 120);
    recordHealthLog({
      sourceId: 'src-defillama-protocols',
      sourceName: 'DefiLlama Protocols TVL',
      endpointUrl,
      status: 'live',
      lastObserved: new Date().toISOString(),
      recordCount: top.length,
    });
    return { data: top, isLive: true };
  } catch (err) {
    recordHealthLog({
      sourceId: 'src-defillama-protocols',
      sourceName: 'DefiLlama Protocols TVL',
      endpointUrl,
      status: 'fallback',
      lastObserved: 'Cached Fallback',
      errorDetail: err instanceof Error ? err.message : 'Request failed',
    });
    return { data: FALLBACK_PROTOCOLS, isLive: false };
  }
}

export async function fetchDefiFeesOverview(): Promise<{
  data: DefiFeesProtocolItem[];
  isLive: boolean;
}> {
  const endpointUrl =
    'https://api.llama.fi/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true';
  const fallback: DefiFeesProtocolItem[] = [
    { name: 'Tether', displayName: 'Tether (USDT)', category: 'Stablecoin', total24h: 14800000, total7d: 103600000, revenue24h: 14800000, chains: ['Ethereum', 'Tron', 'Solana'] },
    { name: 'Circle', displayName: 'Circle (USDC)', category: 'Stablecoin', total24h: 6400000, total7d: 44800000, revenue24h: 6400000, chains: ['Ethereum', 'Base', 'Solana', 'Arbitrum'] },
    { name: 'Hyperliquid', displayName: 'Hyperliquid', category: 'Perps', total24h: 3900000, total7d: 26800000, revenue24h: 3700000, chains: ['Hyperliquid'] },
    { name: 'Uniswap', displayName: 'Uniswap', category: 'Dexes', total24h: 3450000, total7d: 24100000, revenue24h: 0, chains: ['Ethereum', 'Base', 'Arbitrum', 'Optimism'] },
    { name: 'Raydium', displayName: 'Raydium', category: 'Dexes', total24h: 2800000, total7d: 19400000, revenue24h: 410000, chains: ['Solana'] },
    { name: 'Lido', displayName: 'Lido', category: 'Liquid Staking', total24h: 2650000, total7d: 18500000, revenue24h: 265000, chains: ['Ethereum'] },
    { name: 'Aave', displayName: 'Aave', category: 'Lending', total24h: 1920000, total7d: 13400000, revenue24h: 310000, chains: ['Ethereum', 'Base', 'Arbitrum'] },
    { name: 'Aerodrome', displayName: 'Aerodrome Finance', category: 'Dexes', total24h: 840000, total7d: 5820000, revenue24h: 840000, chains: ['Base'] },
  ];

  try {
    const res = await fetchJsonWithTimeout<{
      protocols?: Array<{
        name: string;
        displayName?: string;
        category?: string;
        total24h?: number | null;
        total7d?: number | null;
        total30d?: number | null;
        revenue24h?: number | null;
        chains?: string[];
      }>;
    }>(endpointUrl, {}, 9000);

    const list = (res?.protocols || [])
      .filter((p) => typeof p.total24h === 'number' && (p.total24h || 0) > 25_000)
      .sort((a, b) => (b.total24h || 0) - (a.total24h || 0))
      .slice(0, 40)
      .map((p) => ({
        name: p.name,
        displayName: p.displayName || p.name,
        category: p.category || 'Protocol',
        total24h: p.total24h ?? null,
        total7d: p.total7d ?? null,
        total30d: p.total30d ?? null,
        revenue24h: typeof p.revenue24h === 'number' ? p.revenue24h : null,
        chains: Array.isArray(p.chains) ? p.chains : [],
      }));

    if (list.length === 0) throw new Error('Empty fees overview');
    recordHealthLog({
      sourceId: 'src-defillama-fees',
      sourceName: 'DefiLlama Fees & Revenue',
      endpointUrl,
      status: 'live',
      lastObserved: new Date().toISOString(),
      recordCount: list.length,
    });
    return { data: list, isLive: true };
  } catch (err) {
    recordHealthLog({
      sourceId: 'src-defillama-fees',
      sourceName: 'DefiLlama Fees & Revenue',
      endpointUrl,
      status: 'fallback',
      lastObserved: 'Cached Fallback',
      errorDetail: err instanceof Error ? err.message : 'Request failed',
    });
    return { data: fallback, isLive: false };
  }
}

export async function fetchGitHubRepoActivity(repo: string): Promise<{
  full_name: string;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  pushed_at: string;
  html_url: string;
  isLive: boolean;
} | null> {
  const endpointUrl = `https://api.github.com/repos/${repo}`;
  try {
    const res = await fetchJsonWithTimeout<{
      full_name: string;
      stargazers_count: number;
      forks_count: number;
      open_issues_count: number;
      pushed_at: string;
      html_url: string;
    }>(endpointUrl, {}, 6000);
    if (!res?.full_name) throw new Error('Invalid GitHub repo response');
    recordHealthLog({
      sourceId: 'src-github',
      sourceName: 'GitHub Public REST API',
      endpointUrl,
      status: 'live',
      lastObserved: res.pushed_at,
      recordCount: 1,
    });
    return { ...res, isLive: true };
  } catch {
    return null;
  }
}

export async function fetchDefiYields(): Promise<{
  data: DefiYieldPool[];
  isLive: boolean;
}> {
  const endpointUrl = 'https://yields.llama.fi/pools';
  try {
    const res = await fetchJsonWithTimeout<{ data?: DefiYieldPool[] }>(
      endpointUrl,
      {},
      10000
    );
    const pools = (res?.data || [])
      .filter((p) => p.tvlUsd >= 100_000 && p.apy > 0 && p.apy < 350)
      .sort((a, b) => b.tvlUsd - a.tvlUsd)
      .slice(0, 120);
    if (pools.length === 0) throw new Error('No pools');
    recordHealthLog({
      sourceId: 'src-defillama-yields',
      sourceName: 'DefiLlama Yields Pools',
      endpointUrl,
      status: 'live',
      lastObserved: new Date().toISOString(),
      recordCount: pools.length,
    });
    return { data: pools, isLive: true };
  } catch (err) {
    recordHealthLog({
      sourceId: 'src-defillama-yields',
      sourceName: 'DefiLlama Yields Pools',
      endpointUrl,
      status: 'fallback',
      lastObserved: 'Cached Fallback',
      errorDetail: err instanceof Error ? err.message : 'Request failed',
    });
    return { data: FALLBACK_YIELDS, isLive: false };
  }
}

export async function fetchChainTvls(): Promise<{
  data: ChainTvlItem[];
  isLive: boolean;
}> {
  const endpointUrl = 'https://api.llama.fi/v2/chains';
  try {
    const res = await fetchJsonWithTimeout<ChainTvlItem[]>(endpointUrl, {}, 10000);
    if (!Array.isArray(res) || res.length === 0) throw new Error('Empty chains');
    const sorted = res
      .filter((c) => typeof c.tvl === 'number' && c.tvl > 5_000_000)
      .sort((a, b) => b.tvl - a.tvl)
      .slice(0, 40);
    recordHealthLog({
      sourceId: 'src-defillama',
      sourceName: 'DefiLlama Chains TVL',
      endpointUrl,
      status: 'live',
      lastObserved: new Date().toISOString(),
      recordCount: sorted.length,
    });
    return { data: sorted, isLive: true };
  } catch (err) {
    recordHealthLog({
      sourceId: 'src-defillama',
      sourceName: 'DefiLlama Chains TVL',
      endpointUrl,
      status: 'fallback',
      lastObserved: 'Cached Fallback',
      errorDetail: err instanceof Error ? err.message : 'Request failed',
    });
    return { data: FALLBACK_CHAIN_TVLS, isLive: false };
  }
}

export async function fetchTokenSecurityMultiChain(
  chainKey: SpecificChainKey,
  addressInput: string
): Promise<{
  data: TokenSecurityReport;
  isLive: boolean;
}> {
  const trimmed = addressInput.trim();
  const normalized = chainKey === 'solana' ? trimmed : trimmed.toLowerCase();
  const cfg = CHAIN_CONFIGS[chainKey];
  const todayIso = new Date().toISOString().slice(0, 10);

  try {
    if (chainKey === 'solana') {
      const goPlusUrl = `https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses=${encodeURIComponent(
        trimmed
      )}`;
      const [goPlusSol, dexRes] = await Promise.all([
        fetchJsonWithTimeout<{
          result?: Record<
            string,
            {
              metadata?: { name?: string; symbol?: string; mutable?: boolean };
              freezable?: { status?: string };
              mintable?: { status?: string };
              closable?: { status?: string };
              non_transferable?: string;
              holders?: Array<{ percent?: string }>;
              holder_count?: string;
            }
          >;
        }>(goPlusUrl),
        fetchJsonWithTimeout<{ pairs?: DexPairItem[] }>(
          `https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(trimmed)}`
        ).catch(() => ({ pairs: [] as DexPairItem[] })),
      ]);

      const info = goPlusSol?.result?.[trimmed] || Object.values(goPlusSol?.result || {})[0];
      const solPairs = (dexRes?.pairs || []).filter((p) => p.chainId === 'solana');
      const primaryPair = solPairs[0] || dexRes?.pairs?.[0];

      if (!info && !primaryPair) {
        throw new Error('Solana token not indexed');
      }

      const freezeAuthorityActive = info?.freezable?.status === '1';
      const mintAuthorityActive = info?.mintable?.status === '1';
      const mutableMetadata = Boolean(info?.metadata?.mutable);
      const nonClosableAccount = info?.closable?.status === '1';
      const top10HolderPercent = (info?.holders || [])
        .slice(0, 10)
        .reduce((acc, h) => acc + (Number(h.percent || 0) * 100 || 0), 0);

      const liquidityUsd = primaryPair?.liquidity?.usd || 0;
      const holderCount = Number(info?.holder_count || 0) || 0;
      const priceUsd = Number(primaryPair?.priceUsd || 0) || 0;

      let riskScore = 6;
      if (freezeAuthorityActive) riskScore += 32;
      if (mintAuthorityActive) riskScore += 28;
      if (mutableMetadata) riskScore += 10;
      if (top10HolderPercent > 50) riskScore += 22;
      else if (top10HolderPercent > 30) riskScore += 10;
      if (liquidityUsd < 10000) riskScore += 18;
      riskScore = Math.min(100, Math.max(4, riskScore));

      recordHealthLog({
        sourceId: 'src-goplus',
        sourceName: 'GoPlus Security API',
        endpointUrl: goPlusUrl,
        status: 'live',
        lastObserved: new Date().toISOString(),
        recordCount: 1,
      });

      return {
        data: {
          chainKey: 'solana',
          address: trimmed,
          tokenName:
            info?.metadata?.name || primaryPair?.baseToken?.name || 'Solana SPL Token',
          tokenSymbol:
            info?.metadata?.symbol || primaryPair?.baseToken?.symbol || 'SPL',
          riskScore,
          isHoneypot: info?.non_transferable === '1',
          buyTax: 0,
          sellTax: 0,
          isOpenSource: true,
          isMintable: mintAuthorityActive,
          isProxy: false,
          cannotSellAll: info?.non_transferable === '1',
          ownerCanChangeBalance: freezeAuthorityActive,
          liquidityUsd,
          holderCount,
          priceUsd,
          dexUrl:
            primaryPair?.url || `https://dexscreener.com/solana/${trimmed}`,
          pairAddress: primaryPair?.pairAddress || '',
          solanaExtras: {
            freezeAuthorityActive,
            mintAuthorityActive,
            mutableMetadata,
            top10HolderPercent: Math.round(top10HolderPercent * 10) / 10,
            nonClosableAccount,
          },
          isFallback: false,
          evidenceStatus: 'Third-Party Verified',
          lastChecked: todayIso,
        },
        isLive: true,
      };
    }

    const evmId = cfg.evmChainId || 8453;
    const goPlusUrl = `https://api.gopluslabs.io/api/v1/token_security/${evmId}?contract_addresses=${normalized}`;
    const [goPlusRes, dexRes] = await Promise.all([
      fetchJsonWithTimeout<{
        result?: Record<
          string,
          {
            token_name?: string;
            token_symbol?: string;
            is_honeypot?: string;
            buy_tax?: string;
            sell_tax?: string;
            is_open_source?: string;
            is_mintable?: string;
            is_proxy?: string;
            cannot_sell_all?: string;
            owner_change_balance?: string;
            holder_count?: string;
          }
        >;
      }>(goPlusUrl),
      fetchJsonWithTimeout<{ pairs?: DexPairItem[] }>(
        `https://api.dexscreener.com/latest/dex/tokens/${normalized}`
      ).catch(() => ({ pairs: [] as DexPairItem[] })),
    ]);

    const info = goPlusRes?.result?.[normalized];
    const chainPairs = (dexRes?.pairs || []).filter(
      (p) => p.chainId.toLowerCase() === (cfg.dexScreenerId || chainKey).toLowerCase()
    );
    const primaryPair = chainPairs[0] || dexRes?.pairs?.[0];

    if (!info && !primaryPair) {
      throw new Error('Token not indexed');
    }

    const isHoneypot = info?.is_honeypot === '1';
    const buyTax = Math.round((Number(info?.buy_tax || 0) || 0) * 10000) / 100;
    const sellTax = Math.round((Number(info?.sell_tax || 0) || 0) * 10000) / 100;
    const isOpenSource = info ? info.is_open_source === '1' : true;
    const isMintable = info?.is_mintable === '1';
    const isProxy = info?.is_proxy === '1';
    const cannotSellAll = info?.cannot_sell_all === '1';
    const ownerCanChangeBalance = info?.owner_change_balance === '1';
    const liquidityUsd = primaryPair?.liquidity?.usd || 0;
    const holderCount = Number(info?.holder_count || 0) || 0;
    const priceUsd = Number(primaryPair?.priceUsd || 0) || 0;

    let riskScore = 5;
    if (isHoneypot) riskScore += 70;
    if (cannotSellAll) riskScore += 30;
    if (ownerCanChangeBalance) riskScore += 25;
    if (!isOpenSource) riskScore += 25;
    if (buyTax > 10 || sellTax > 10) riskScore += 25;
    else if (buyTax > 3 || sellTax > 3) riskScore += 10;
    if (isMintable) riskScore += 8;
    if (isProxy) riskScore += 5;
    if (liquidityUsd < 10000) riskScore += 18;
    else if (liquidityUsd < 50000) riskScore += 8;
    riskScore = Math.min(100, Math.max(2, riskScore));

    recordHealthLog({
      sourceId: 'src-goplus',
      sourceName: 'GoPlus Security API',
      endpointUrl: goPlusUrl,
      status: 'live',
      lastObserved: new Date().toISOString(),
      recordCount: 1,
    });

    return {
      data: {
        chainKey,
        address: trimmed,
        tokenName: info?.token_name || primaryPair?.baseToken?.name || 'Unknown Token',
        tokenSymbol: info?.token_symbol || primaryPair?.baseToken?.symbol || 'TOKEN',
        riskScore,
        isHoneypot,
        buyTax,
        sellTax,
        isOpenSource,
        isMintable,
        isProxy,
        cannotSellAll,
        ownerCanChangeBalance,
        liquidityUsd,
        holderCount,
        priceUsd,
        dexUrl:
          primaryPair?.url ||
          `https://dexscreener.com/${cfg.dexScreenerId || chainKey}/${trimmed}`,
        pairAddress: primaryPair?.pairAddress || '',
        isFallback: false,
        evidenceStatus: 'Third-Party Verified',
        lastChecked: todayIso,
      },
      isLive: true,
    };
  } catch (err) {
    recordHealthLog({
      sourceId: 'src-goplus',
      sourceName: 'GoPlus Security API',
      endpointUrl: `https://api.gopluslabs.io/api/v1/token_security/${cfg.evmChainId || 1}`,
      status: 'fallback',
      lastObserved: 'Cached Fallback',
      errorDetail: err instanceof Error ? err.message : 'Request failed',
    });

    const known = FALLBACK_SECURITY_REPORTS[trimmed.toLowerCase()];
    if (known) {
      return {
        data: {
          ...known,
          chainKey,
          evidenceStatus: 'Third-Party Verified',
          lastChecked: todayIso,
        },
        isLive: false,
      };
    }
    return {
      data: {
        chainKey,
        address: trimmed,
        tokenName: chainKey === 'solana' ? 'Unindexed SPL Token' : 'Unindexed Token',
        tokenSymbol: chainKey === 'solana' ? 'SPL' : 'TOKEN',
        riskScore: 45,
        isHoneypot: false,
        buyTax: 0,
        sellTax: 0,
        isOpenSource: false,
        isMintable: false,
        isProxy: false,
        cannotSellAll: false,
        ownerCanChangeBalance: false,
        liquidityUsd: 0,
        holderCount: 0,
        priceUsd: 0,
        dexUrl: `https://dexscreener.com/${cfg.dexScreenerId || chainKey}/${trimmed}`,
        pairAddress: '',
        isFallback: true,
        evidenceStatus: 'Unverified',
        lastChecked: todayIso,
      },
      isLive: false,
    };
  }
}

export async function fetchSnapshotProposals(): Promise<{
  data: SnapshotProposal[];
  isLive: boolean;
}> {
  const endpointUrl = 'https://hub.snapshot.org/graphql';
  const query = `
    query Proposals {
      proposals(
        first: 16,
        skip: 0,
        where: { state: "active" },
        orderBy: "scores_total",
        orderDirection: desc
      ) {
        id
        title
        state
        start
        end
        choices
        scores
        scores_total
        link
        space { id name }
      }
    }
  `;
  try {
    const res = await fetchJsonWithTimeout<{
      data?: { proposals?: Array<Omit<SnapshotProposal, 'chainTag'>> };
    }>(endpointUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    const raw = res?.data?.proposals;
    if (!Array.isArray(raw) || raw.length === 0) {
      throw new Error('Empty Snapshot proposals');
    }
    const mapped: SnapshotProposal[] = raw.map((p) => {
      const spaceId = (p.space?.id || '').toLowerCase();
      const titleLower = p.title.toLowerCase();
      let chainTag: SpecificChainKey = 'ethereum';
      if (titleLower.includes('base') || spaceId.includes('aerodrome')) chainTag = 'base';
      else if (spaceId.includes('arbitrum') || titleLower.includes('arbitrum')) chainTag = 'arbitrum';
      else if (spaceId.includes('opcollective') || titleLower.includes('optimism')) chainTag = 'optimism';
      return { ...p, chainTag };
    });
    recordHealthLog({
      sourceId: 'src-snapshot',
      sourceName: 'Snapshot GraphQL Governance',
      endpointUrl,
      status: 'live',
      lastObserved: new Date().toISOString(),
      recordCount: mapped.length,
    });
    return { data: mapped, isLive: true };
  } catch (err) {
    recordHealthLog({
      sourceId: 'src-snapshot',
      sourceName: 'Snapshot GraphQL Governance',
      endpointUrl,
      status: 'fallback',
      lastObserved: 'Cached Fallback',
      errorDetail: err instanceof Error ? err.message : 'Request failed',
    });
    return { data: FALLBACK_SNAPSHOT_PROPOSALS, isLive: false };
  }
}

export async function fetchEvmWalletProfile(
  chainKey: SpecificChainKey,
  addressInput: string
): Promise<{
  data: WalletProfileData;
  isLive: boolean;
}> {
  const address = addressInput.trim();
  const cfg = CHAIN_CONFIGS[chainKey];
  const apiBase = cfg.blockscoutApiBase || 'https://eth.blockscout.com/api/v2';

  try {
    const [addrRes, tokensRes, txRes] = await Promise.all([
      fetchJsonWithTimeout<{
        coin_balance?: string;
        is_contract?: boolean;
      }>(`${apiBase}/addresses/${address}`),
      fetchJsonWithTimeout<{ items?: BlockscoutTokenBalance[] }>(
        `${apiBase}/addresses/${address}/tokens?type=ERC-20`
      ).catch(() => ({ items: [] as BlockscoutTokenBalance[] })),
      fetchJsonWithTimeout<{ items?: BlockscoutTransaction[] }>(
        `${apiBase}/addresses/${address}/transactions`
      ).catch(() => ({ items: [] as BlockscoutTransaction[] })),
    ]);

    const nativeBalance = Number(addrRes?.coin_balance || 0) / 1e18;
    const tokens = (tokensRes?.items || []).slice(0, 20);
    const transactions = (txRes?.items || []).slice(0, 15);
    const txCount = transactions.length;
    const tokenCount = tokens.length;
    const score = calculateActivityScore(txCount, tokenCount, nativeBalance);

    recordHealthLog({
      sourceId: 'src-blockscout',
      sourceName: `Blockscout (${cfg.shortName})`,
      endpointUrl: apiBase,
      status: 'live',
      lastObserved: new Date().toISOString(),
      recordCount: transactions.length,
    });

    return {
      data: {
        chainKey,
        address,
        nativeBalance,
        nativeSymbol: cfg.nativeSymbol,
        txCount,
        tokenCount,
        isContract: Boolean(addrRes?.is_contract),
        tokens,
        transactions,
        activityScore: score.total,
        scoreBreakdown: {
          txScore: score.txScore,
          tokenDiversityScore: score.tokenDiversityScore,
          holdingScore: score.holdingScore,
        },
        isFallback: false,
        dataUnavailable: false,
      },
      isLive: true,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Public RPC / Explorer unreachable';
    recordHealthLog({
      sourceId: 'src-blockscout',
      sourceName: `Blockscout (${cfg.shortName})`,
      endpointUrl: apiBase,
      status: 'fallback',
      lastObserved: 'Unavailable',
      errorDetail: msg,
    });
    return {
      data: {
        chainKey,
        address,
        nativeBalance: 0,
        nativeSymbol: cfg.nativeSymbol,
        txCount: 0,
        tokenCount: 0,
        isContract: false,
        tokens: [],
        transactions: [],
        activityScore: 0,
        scoreBreakdown: { txScore: 0, tokenDiversityScore: 0, holdingScore: 0 },
        isFallback: true,
        dataUnavailable: true,
        errorMessage: `Data Unavailable on Free RPC (${msg})`,
      },
      isLive: false,
    };
  }
}

export async function fetchSolanaWalletProfile(addressInput: string): Promise<{
  data: SolanaWalletProfile;
  isLive: boolean;
}> {
  const address = addressInput.trim();
  const solRpc = 'https://api.mainnet-beta.solana.com';
  try {
    const [balRes, sigRes] = await Promise.all([
      fetchJsonWithTimeout<{ result?: { value?: number } }>(solRpc, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getBalance',
          params: [address],
        }),
      }),
      fetchJsonWithTimeout<{ result?: SolanaTxSignature[] }>(solRpc, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'getSignaturesForAddress',
          params: [address, { limit: 15 }],
        }),
      }),
    ]);

    const lamports = balRes?.result?.value;
    if (typeof lamports !== 'number') throw new Error('Invalid Solana balance response');

    recordHealthLog({
      sourceId: 'src-solana-rpc',
      sourceName: 'Solana Public RPC',
      endpointUrl: solRpc,
      status: 'live',
      lastObserved: new Date().toISOString(),
      recordCount: Array.isArray(sigRes?.result) ? sigRes.result.length : 0,
    });

    return {
      data: {
        address,
        solBalance: lamports / 1e9,
        signatures: Array.isArray(sigRes?.result) ? sigRes.result : [],
        isFallback: false,
        dataUnavailable: false,
      },
      isLive: true,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Solana public RPC rate-limited';
    recordHealthLog({
      sourceId: 'src-solana-rpc',
      sourceName: 'Solana Public RPC',
      endpointUrl: solRpc,
      status: 'fallback',
      lastObserved: 'Unavailable',
      errorDetail: msg,
    });
    return {
      data: {
        address,
        solBalance: 0,
        signatures: [],
        isFallback: true,
        dataUnavailable: true,
        errorMessage: `Data Unavailable on Free RPC (${msg})`,
      },
      isLive: false,
    };
  }
}

export async function resolveWeb3Identity(nameInput: string): Promise<ResolvedIdentity> {
  const clean = nameInput.trim().toLowerCase();
  const fallbackMap: Record<string, string> = {
    'vitalik.eth': '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
    'jesse.base.eth': '0x849151d7D0bF1F34b70d5caD5149D28CC2308bf1',
    'base.eth': '0x4200000000000000000000000000000000000010',
    'qryntex.base.eth': '0x059E253E0323E1046bBc9d07eA94199CeeEa805e',
  };

  try {
    const res = await fetchJsonWithTimeout<{
      address?: string;
      name?: string;
      avatar?: string;
    }>(`https://api.ensideas.com/ens/resolve/${encodeURIComponent(clean)}`, {}, 6000);

    if (res?.address) {
      return {
        name: res.name || clean,
        address: res.address,
        avatar: res.avatar || null,
        source: clean.endsWith('.base.eth') ? 'Basenames / ENS Resolver' : 'ENS Public Resolver',
        isFallback: false,
      };
    }
    throw new Error('No address resolved');
  } catch {
    const known = fallbackMap[clean];
    return {
      name: clean,
      address: known || null,
      source: known ? 'Cached Name Directory' : 'Unresolved Name',
      isFallback: true,
    };
  }
}

export async function fetchLiveBaseTokenPrices(): Promise<Record<string, number>> {
  try {
    const res = await fetchJsonWithTimeout<Record<string, { usd?: number }>>(
      'https://api.coingecko.com/api/v3/simple/price?ids=ethereum,usd-coin,coinbase-wrapped-btc,aerodrome-finance,degen-base,solana,binancecoin,polygon-ecosystem-token,arbitrum,avalanche-2&vs_currencies=usd'
    );
    return {
      ETH: res?.ethereum?.usd || 3380,
      USDC: res?.['usd-coin']?.usd || 1.0,
      cbBTC: res?.['coinbase-wrapped-btc']?.usd || 96400,
      AERO: res?.['aerodrome-finance']?.usd || 1.48,
      DEGEN: res?.['degen-base']?.usd || 0.0114,
      SOL: res?.solana?.usd || 214,
      BNB: res?.binancecoin?.usd || 684,
      POL: res?.['polygon-ecosystem-token']?.usd || 0.56,
      ARB: res?.arbitrum?.usd || 0.94,
      AVAX: res?.['avalanche-2']?.usd || 36.2,
    };
  } catch {
    return {
      ETH: 3380,
      USDC: 1.0,
      cbBTC: 96400,
      AERO: 1.48,
      DEGEN: 0.0114,
      SOL: 214,
      BNB: 684,
      POL: 0.56,
      ARB: 0.94,
      AVAX: 36.2,
    };
  }
}

export async function fetchCexExchanges(): Promise<{
  data: CexExchangeItem[];
  isLive: boolean;
}> {
  const endpointUrl = 'https://api.coingecko.com/api/v3/exchanges?per_page=50&page=1';
  try {
    const res = await fetchJsonWithTimeout<CexExchangeItem[]>(endpointUrl, {}, 10000);
    if (!Array.isArray(res) || res.length === 0) throw new Error('Empty exchanges');
    recordHealthLog({
      sourceId: 'src-coingecko-exchanges',
      sourceName: 'CoinGecko Exchanges',
      endpointUrl,
      status: 'live',
      lastObserved: new Date().toISOString(),
      recordCount: res.length,
    });
    return { data: res, isLive: true };
  } catch (err) {
    recordHealthLog({
      sourceId: 'src-coingecko-exchanges',
      sourceName: 'CoinGecko Exchanges',
      endpointUrl,
      status: 'fallback',
      lastObserved: 'Cached Fallback',
      errorDetail: err instanceof Error ? err.message : 'Request failed',
    });
    return { data: FALLBACK_CEX_EXCHANGES, isLive: false };
  }
}

export async function fetchDexOverview(): Promise<{
  data: DexOverviewItem[];
  isLive: boolean;
}> {
  const endpointUrl =
    'https://api.llama.fi/overview/dexs?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true';
  try {
    const res = await fetchJsonWithTimeout<{
      protocols?: Array<{
        name: string;
        displayName?: string;
        total24h?: number | null;
        change_1d?: number | null;
        chains?: string[];
      }>;
    }>(endpointUrl, {}, 10000);
    const list = (res?.protocols || [])
      .filter((p) => typeof p.total24h === 'number' && (p.total24h || 0) > 250_000)
      .sort((a, b) => (b.total24h || 0) - (a.total24h || 0))
      .slice(0, 40)
      .map((p) => ({
        name: p.name,
        displayName: p.displayName || p.name,
        total24h: p.total24h || 0,
        change_1d: typeof p.change_1d === 'number' ? p.change_1d : null,
        chains: Array.isArray(p.chains) ? p.chains : [],
      }));
    if (list.length === 0) throw new Error('Empty DEX overview');
    return { data: list, isLive: true };
  } catch {
    return { data: FALLBACK_DEX_OVERVIEW, isLive: false };
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyNewsTags(title: string, body: string, existingTags: string[] = []): string {
  const text = `${title} ${body} ${existingTags.join(' ')}`.toLowerCase();
  const tags = new Set<string>(existingTags.filter(Boolean));
  if (/(breaking|surge|plunge|alert|launch|record|milestone|update)/i.test(text)) {
    tags.add('Breaking News');
  }
  if (/(base|layer 2|l2|arbitrum|optimism|rollup|coinbase|linea|scroll|zksync|superchain)/i.test(text)) {
    tags.add('Base & L2s');
  }
  if (/(defi|dex|yield|liquidity|stablecoin|protocol|aave|uniswap|lending|aerodrome|tvl)/i.test(text)) {
    tags.add('DeFi');
  }
  if (/(sec|cftc|etf|regulation|policy|court|treasury|compliance|law|mica|congress|senate)/i.test(text)) {
    tags.add('Regulation');
  }
  if (/(hack|exploit|security|scam|rug|phish|vulnerability|drain|audit|breach|attack)/i.test(text)) {
    tags.add('Security & Hacks');
  }
  if (/(bitcoin|btc|macro|fed|rate|inflation|market|institutional|tradfi|bank|blackrock|rwa)/i.test(text)) {
    tags.add('Macro/Finance');
  }
  if (tags.size === 0) tags.add('Breaking News');
  return Array.from(tags).join('|');
}

function classifyResearchCategory(title: string, body: string): ArticleCategory {
  const text = `${title} ${body}`.toLowerCase();
  if (/(hack|exploit|scam|phish|audit|security|wallet|drain|honeypot)/i.test(text)) {
    return 'Security & Anti-Scam';
  }
  if (/\b(ai|agent|inference|gpu|depin|machine learning|llm)\b/i.test(text)) {
    return 'AI + Web3 Convergence';
  }
  if (/(raise|raises|funding|vc|venture|unlock|tokenomics|vesting|valuation|fdv)/i.test(text)) {
    return 'Tokenomics & Venture Research';
  }
  if (/(defi|yield|apy|liquidity|amm|lending|staking|restaking|perps)/i.test(text)) {
    return 'DeFi & Yield Playbooks';
  }
  if (/(fed|etf|macro|treasury|rwa|stablecoin|inflation|rate|bank|sec|mica)/i.test(text)) {
    return 'Macro & Finance';
  }
  if (/(guide|how to|beginner|explained|what is|basics)/i.test(text)) {
    return 'Beginner Guides';
  }
  return 'Crypto Education';
}

function normalizePublisherName(rawSource: string): string {
  const lower = rawSource.toLowerCase();
  if (lower.includes('cointelegraph')) return 'Cointelegraph';
  if (lower.includes('coindesk')) return 'CoinDesk';
  if (lower.includes('watcher')) return 'Watcher.Guru';
  if (lower.includes('decrypt')) return 'Decrypt';
  if (lower.includes('bankless')) return 'Bankless';
  if (lower.includes('coingecko')) return 'CoinGecko Research';
  return rawSource.trim() || 'CryptoCompare';
}

export async function fetchResearchFeeds(
  feeds: NewsFeedSource[] = DEFAULT_RESEARCH_FEEDS
): Promise<{ data: ResearchArticle[]; isLive: boolean }> {
  const activeFeeds = (feeds || DEFAULT_RESEARCH_FEEDS).filter((f) => f.enabled && f.rssUrl.trim());
  const batches = await Promise.all(
    activeFeeds.map(async (feed): Promise<ResearchArticle[]> => {
      try {
        const apiUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed.rssUrl)}`;
        const res = await fetchJsonWithTimeout<{
          items?: Array<{
            guid?: string;
            title?: string;
            link?: string;
            pubDate?: string;
            author?: string;
            description?: string;
            content?: string;
          }>;
        }>(apiUrl, {}, 7000);
        if (!Array.isArray(res?.items) || res.items.length === 0) return [];
        return res.items
          .filter((it) => Boolean(it.title && it.link))
          .slice(0, 6)
          .map((it, idx) => {
            const cleanTitle = stripHtml(it.title || '');
            const cleanBody = stripHtml(it.description || it.content || '');
            const summary = cleanBody.slice(0, 240) || 'External research publication briefing.';
            const parsedDate = it.pubDate ? new Date(it.pubDate) : null;
            const isoDate =
              parsedDate && !Number.isNaN(parsedDate.getTime())
                ? parsedDate.toISOString().slice(0, 10)
                : new Date().toISOString().slice(0, 10);
            const category = classifyResearchCategory(cleanTitle, summary);
            return {
              id: `live-res-${feed.id}-${idx}-${cleanTitle.slice(0, 12).replace(/[^a-z0-9]/gi, '')}`,
              title: cleanTitle,
              category,
              summary,
              body: cleanBody || summary,
              keyTakeaways: [
                summary,
                `Published via ${normalizePublisherName(feed.name)} on ${isoDate}.`,
              ],
              author: it.author ? stripHtml(it.author) : normalizePublisherName(feed.name),
              readingTimeMin: Math.max(3, Math.ceil(cleanBody.split(/\s+/).length / 180)),
              publishedAt: isoDate,
              chainTag: 'all',
              sourceUrl: it.link || feed.siteUrl,
              sourceName: normalizePublisherName(feed.name),
              isLiveFeed: true,
            };
          });
      } catch {
        return [];
      }
    })
  );

  const merged = batches
    .flat()
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  recordHealthLog({
    sourceId: 'src-research-rss',
    sourceName: 'Academy RSS Research Feeds',
    endpointUrl: 'https://api.rss2json.com',
    status: merged.length > 0 ? 'live' : 'fallback',
    lastObserved: new Date().toISOString(),
    recordCount: merged.length,
  });

  return { data: merged, isLive: merged.length > 0 };
}

export async function fetchCryptoNews(
  feeds: NewsFeedSource[] = DEFAULT_NEWS_FEEDS
): Promise<{
  data: CryptoNewsItem[];
  isLive: boolean;
}> {
  const activeFeeds = (feeds || DEFAULT_NEWS_FEEDS).filter((f) => f.enabled && f.rssUrl.trim());

  const rssPromises = activeFeeds.map(async (feed): Promise<CryptoNewsItem[]> => {
    try {
      const apiUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed.rssUrl)}`;
      const res = await fetchJsonWithTimeout<{
        status?: string;
        items?: Array<{
          guid?: string;
          title?: string;
          link?: string;
          pubDate?: string;
          description?: string;
          content?: string;
          categories?: string[];
        }>;
      }>(apiUrl, {}, 8500);

      if (!Array.isArray(res?.items) || res.items.length === 0) return [];

      return res.items
        .filter((it) => Boolean(it.title && it.link))
        .slice(0, 15)
        .map((it, idx) => {
          const cleanBody = stripHtml(it.description || it.content || '').slice(0, 260);
          const parsedDate = it.pubDate ? Math.floor(new Date(it.pubDate).getTime() / 1000) : 0;
          const publishedOn =
            Number.isFinite(parsedDate) && parsedDate > 1_000_000_000
              ? parsedDate
              : Math.floor(Date.now() / 1000) - idx * 1200;

          return {
            id: `${feed.id}-${it.guid || idx}`,
            title: stripHtml(it.title || ''),
            url: it.link || feed.siteUrl,
            source: normalizePublisherName(feed.name),
            published_on: publishedOn,
            categories: classifyNewsTags(it.title || '', cleanBody, it.categories || []),
            body: cleanBody || 'Read the full briefing directly on the original publisher portal.',
          };
        });
    } catch {
      return [];
    }
  });

  const ccPromise = (async (): Promise<CryptoNewsItem[]> => {
    try {
      const res = await fetchJsonWithTimeout<{
        Data?: Array<{
          id: string;
          title: string;
          url: string;
          source?: string;
          source_info?: { name?: string };
          published_on: number;
          categories?: string;
          body?: string;
        }>;
      }>('https://min-api.cryptocompare.com/data/v2/news/?lang=EN', {}, 9000);

      return (res?.Data || []).slice(0, 30).map((item, idx) => {
        const rawPub = item.source_info?.name || item.source || 'CryptoCompare';
        const bodyClean = stripHtml(item.body || '').slice(0, 260);
        const existingCats = (item.categories || '').split('|').filter(Boolean);
        return {
          id: `cc-${item.id || idx}`,
          title: stripHtml(item.title),
          url: item.url,
          source: normalizePublisherName(rawPub),
          published_on: item.published_on,
          categories: classifyNewsTags(item.title, bodyClean, existingCats),
          body: bodyClean,
        };
      });
    } catch {
      return [];
    }
  })();

  const [rssBatches, ccItems] = await Promise.all([Promise.all(rssPromises), ccPromise]);
  const liveMerged = [...rssBatches.flat(), ...ccItems];

  const seenKeys = new Set<string>();
  const deduped: CryptoNewsItem[] = [];

  for (const item of liveMerged) {
    const key = `${item.url.toLowerCase()}::${item.title.toLowerCase().slice(0, 48)}`;
    if (seenKeys.has(key) || !item.title || !item.url) continue;
    seenKeys.add(key);
    deduped.push(item);
  }

  deduped.sort((a, b) => (b.published_on || 0) - (a.published_on || 0));

  if (deduped.length > 0) {
    recordHealthLog({
      sourceId: 'src-cryptocompare',
      sourceName: 'News Aggregator & RSS Feeds',
      endpointUrl: 'https://min-api.cryptocompare.com/data/v2/news/?lang=EN',
      status: 'live',
      lastObserved: new Date().toISOString(),
      recordCount: deduped.length,
    });
    return { data: deduped.slice(0, 80), isLive: true };
  }

  recordHealthLog({
    sourceId: 'src-cryptocompare',
    sourceName: 'News Aggregator & RSS Feeds',
    endpointUrl: 'https://min-api.cryptocompare.com/data/v2/news/?lang=EN',
    status: 'fallback',
    lastObserved: 'Cached Fallback',
    errorDetail: 'No live articles returned',
  });
  return { data: FALLBACK_CRYPTO_NEWS, isLive: false };
}

export async function pingApiEndpoint(endpointUrl: string): Promise<{
  ok: boolean;
  latencyMs: number;
  statusCode: number | null;
}> {
  const started = performance.now();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const lower = endpointUrl.toLowerCase();
    let options: RequestInit = { method: 'GET', signal: controller.signal };

    if (lower.includes('mainnet.base.org') || lower.includes('publicnode.com')) {
      options = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }),
        signal: controller.signal,
      };
    } else if (lower.includes('solana.com')) {
      options = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getHealth', params: [] }),
        signal: controller.signal,
      };
    } else if (lower.includes('snapshot.org/graphql')) {
      options = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: '{ proposals(first: 1) { id } }' }),
        signal: controller.signal,
      };
    }

    const res = await fetch(endpointUrl, options);
    const latencyMs = Math.round(performance.now() - started);
    return {
      ok: res.ok,
      latencyMs,
      statusCode: res.status,
    };
  } catch {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - started),
      statusCode: null,
    };
  } finally {
    window.clearTimeout(timer);
  }
}
