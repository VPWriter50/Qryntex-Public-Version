import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Calculator,
  Compass,
  CreditCard,
  ExternalLink,
  FileEdit,
  HardDrive,
  Megaphone,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Star,
} from 'lucide-react';
import type {
  DexAggregatorOverviewItem,
  FeaturedCatalogItem,
  LifiRoutingSummary,
  MasterConfig,
  VerifiedRouterItem,
} from '../../types';
import {
  fetchDexAggregatorsOverview,
  fetchDexProtocolSuite,
  fetchLifiLiveRoutingSummary,
  getModuleProvenance,
  type DexProtocolSuiteData,
} from '../../services/api';
import { formatCompactNumber, formatPercent, formatUsd } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { DataProvenanceBadge } from '../DataProvenanceBadge';
import { EvidenceBadge } from '../EvidenceBadge';

export const PARTNER_LINKS = {
  hardwareWallet: {
    name: 'Ledger & Trezor Cold Storage',
    description: 'Sign multi-chain EVM & Solana transactions offline with dedicated hardware key isolation.',
    url: 'https://shop.ledger.com/?r=qryntex',
    cta: 'Hardware Security Guide',
  },
  fiatOnRamp: {
    name: 'Coinbase / Onramper Fiat Bridge',
    description: 'Compare compliant card, Apple Pay, and SEPA fiat-to-USDC rails across major ecosystems.',
    url: 'https://www.coinbase.com/onramp',
    cta: 'Open On-Ramp Provider',
  },
  approvalRevoker: {
    name: 'Revoke.cash Approval Guard',
    description: 'Audit and revoke unlimited ERC-20 token approvals across EVM chains.',
    url: 'https://revoke.cash',
    cta: 'Revoke Approvals',
  },
};

interface SwapTerminalProps {
  verifiedRouters: VerifiedRouterItem[];
  monetization?: MasterConfig['monetization'];
  featuredItems?: FeaturedCatalogItem[];
  onOpenSponsorModal: () => void;
  onOpenSubmitCorrection: () => void;
  onAskIntelligence?: (question: string) => void;
}

type CategoryTab = 'All' | 'DEX Aggregator' | 'Native DEX' | 'Cross-Chain Bridge';
type UtilityTab = 'wei' | 'apy' | 'il';

export const SwapTerminal: React.FC<SwapTerminalProps> = ({
  verifiedRouters,
  monetization,
  featuredItems = [],
  onOpenSponsorModal,
  onOpenSubmitCorrection,
  onAskIntelligence,
}) => {
  const [categoryTab, setCategoryTab] = useState<CategoryTab>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [aggregators, setAggregators] = useState<DexAggregatorOverviewItem[]>([]);
  const [aggTotal24h, setAggTotal24h] = useState(0);
  const [lifiSummary, setLifiSummary] = useState<LifiRoutingSummary | null>(null);
  const [dexSuite, setDexSuite] = useState<DexProtocolSuiteData | null>(null);
  const [dexSuiteTab, setDexSuiteTab] = useState<'uniswap' | 'jupiter' | 'pancakeswap'>('uniswap');
  const [liveSyncing, setLiveSyncing] = useState(false);
  const [swapSizeUsd, setSwapSizeUsd] = useState<string>('5000');
  const [poolFeePct, setPoolFeePct] = useState<number>(0.05);
  const [slippagePct, setSlippagePct] = useState<number>(0.5);
  const [poolLiquidityTier, setPoolLiquidityTier] = useState<'deep' | 'medium' | 'thin'>('deep');

  const swapImpact = useMemo(() => {
    const raw = Number(swapSizeUsd.replace(/[^0-9.]/g, ''));
    const tradeUsd = Number.isFinite(raw) && raw > 0 ? Math.min(raw, 50_000_000) : 5000;
    const poolDepthUsd =
      poolLiquidityTier === 'deep'
        ? 50_000_000
        : poolLiquidityTier === 'medium'
          ? 2_000_000
          : 250_000;
    // Constant-product AMM approx price impact (x*y=k)
    const estImpactPct = Math.min(40, (tradeUsd / (poolDepthUsd + tradeUsd)) * 100);
    const feeUsd = tradeUsd * (poolFeePct / 100);
    const impactUsd = tradeUsd * (estImpactPct / 100);
    const maxSlippageUsd = tradeUsd * (slippagePct / 100);
    const minReceivedUsd = Math.max(0, tradeUsd - feeUsd - impactUsd - maxSlippageUsd);
    const totalWorstPct = ((tradeUsd - minReceivedUsd) / Math.max(1, tradeUsd)) * 100;
    return { tradeUsd, poolDepthUsd, estImpactPct, feeUsd, impactUsd, minReceivedUsd, totalWorstPct };
  }, [swapSizeUsd, poolFeePct, slippagePct, poolLiquidityTier]);

  const loadRoutingTelemetry = useCallback(async () => {
    setLiveSyncing(true);
    try {
      const [aggRes, lifiRes, suiteRes] = await Promise.all([
        fetchDexAggregatorsOverview().catch(() => ({ data: [], total24h: 0, isLive: false })),
        fetchLifiLiveRoutingSummary().catch(() => null),
        fetchDexProtocolSuite().catch(() => null),
      ]);
      if (aggRes.data.length > 0) {
        setAggregators(aggRes.data);
        setAggTotal24h(aggRes.total24h);
      }
      if (lifiRes) setLifiSummary(lifiRes);
      if (suiteRes) setDexSuite(suiteRes);
    } finally {
      setLiveSyncing(false);
    }
  }, []);

  useEffect(() => {
    void loadRoutingTelemetry();
  }, [loadRoutingTelemetry]);

  const hwUrl = monetization?.hardwareWalletUrl || PARTNER_LINKS.hardwareWallet.url;
  const onRampUrl = monetization?.fiatOnRampUrl || PARTNER_LINKS.fiatOnRamp.url;
  const revokeUrl = monetization?.approvalRevokerUrl || PARTNER_LINKS.approvalRevoker.url;

  const filteredRouters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...verifiedRouters]
      .filter((r) => {
        if (categoryTab !== 'All' && r.category !== categoryTab) return false;
        if (q) {
          const hay = `${r.name} ${r.category} ${r.supportedChains.join(' ')} ${r.securityTier} ${r.keyAdvantage}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
  }, [verifiedRouters, categoryTab, searchQuery]);

  const routerAnalytics = useMemo(() => {
    const total = verifiedRouters.length || 1;
    const aggCount = verifiedRouters.filter((r) => r.category === 'DEX Aggregator').length;
    const dexCount = verifiedRouters.filter((r) => r.category === 'Native DEX').length;
    const bridgeCount = verifiedRouters.filter((r) => r.category === 'Cross-Chain Bridge').length;
    const uniqueChains = new Set<string>();
    for (const r of verifiedRouters) {
      for (const ch of r.supportedChains) {
        if (ch.trim()) uniqueChains.add(ch.trim());
      }
    }
    return {
      uniqueChainCount: uniqueChains.size,
      bars: [
        { label: 'DEX Aggregator' as const, count: aggCount, pct: Math.round((aggCount / total) * 100), color: 'bg-[#0052FF] dark:bg-[#38BDF8]' },
        { label: 'Native DEX' as const, count: dexCount, pct: Math.round((dexCount / total) * 100), color: 'bg-emerald-500 dark:bg-[#10B981]' },
        { label: 'Cross-Chain Bridge' as const, count: bridgeCount, pct: Math.round((bridgeCount / total) * 100), color: 'bg-amber-500 dark:bg-amber-400' },
      ],
    };
  }, [verifiedRouters]);

  // --- UTILITY CALCULATORS ---
  const [utilityTab, setUtilityTab] = useState<UtilityTab>('wei');
  const [ethVal, setEthVal] = useState('1');
  const [gweiVal, setGweiVal] = useState('1000000000');
  const [weiVal, setWeiVal] = useState('1000000000000000000');

  const updateFromEth = (val: string) => {
    setEthVal(val);
    const num = Number(val);
    if (!Number.isFinite(num) || val.trim() === '') {
      setGweiVal('');
      setWeiVal('');
      return;
    }
    setGweiVal(String(num * 1e9));
    setWeiVal((num * 1e18).toLocaleString('fullwide', { useGrouping: false }));
  };

  const updateFromGwei = (val: string) => {
    setGweiVal(val);
    const num = Number(val);
    if (!Number.isFinite(num) || val.trim() === '') {
      setEthVal('');
      setWeiVal('');
      return;
    }
    setEthVal(String(num / 1e9));
    setWeiVal((num * 1e9).toLocaleString('fullwide', { useGrouping: false }));
  };

  const updateFromWei = (val: string) => {
    setWeiVal(val);
    const num = Number(val);
    if (!Number.isFinite(num) || val.trim() === '') {
      setEthVal('');
      setGweiVal('');
      return;
    }
    setGweiVal(String(num / 1e9));
    setEthVal(String(num / 1e18));
  };

  const [principal, setPrincipal] = useState('10000');
  const [apyRate, setApyRate] = useState('12.5');
  const [compoundsPerYear, setCompoundsPerYear] = useState('365');
  const [monthsDuration, setMonthsDuration] = useState('12');

  const apyResults = useMemo(() => {
    const p = Math.max(0, Number(principal) || 0);
    const r = Math.max(0, Number(apyRate) || 0) / 100;
    const n = Math.max(1, Number(compoundsPerYear) || 1);
    const t = Math.max(0, Number(monthsDuration) || 0) / 12;
    const finalAmount = p * Math.pow(1 + r / n, n * t);
    const profit = finalAmount - p;
    const effectiveAnnualYield = (Math.pow(1 + r / n, n) - 1) * 100;
    return { finalAmount, profit, effectiveAnnualYield };
  }, [principal, apyRate, compoundsPerYear, monthsDuration]);

  const [tokenAChangePct, setTokenAChangePct] = useState('50');
  const [tokenBChangePct, setTokenBChangePct] = useState('0');
  const [lpInitialUsd, setLpInitialUsd] = useState('10000');

  const ilResults = useMemo(() => {
    const rA = Math.max(0.01, 1 + (Number(tokenAChangePct) || 0) / 100);
    const rB = Math.max(0.01, 1 + (Number(tokenBChangePct) || 0) / 100);
    const k = rA / rB;
    const ilFactor = (2 * Math.sqrt(k)) / (1 + k) - 1;
    const ilPercent = Math.abs(ilFactor * 100);
    const init = Math.max(0, Number(lpInitialUsd) || 0);
    const holdValue = init * 0.5 * (rA + rB);
    const lpValue = holdValue * (1 + ilFactor);
    const lossUsd = holdValue - lpValue;
    return { ilPercent, holdValue, lpValue, lossUsd };
  }, [tokenAChangePct, tokenBChangePct, lpInitialUsd]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Verified Swap &amp; Bridge Routers Directory
            </h2>
            <DataProvenanceBadge
              provenance={getModuleProvenance(
                [
                  'src-defillama-aggregators',
                  'src-lifi-routing',
                  'src-uniswap-protocol',
                  'src-jupiter-solana',
                  'src-pancakeswap-bsc',
                ],
                aggregators.length > 0 || dexSuite?.isLive
                  ? 'Uniswap · Jupiter · PancakeSwap · DefiLlama · LI.FI'
                  : 'Curated Verified Registry'
              )}
              compact
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Strict non-custodial research directory: live DEX aggregator volume, LI.FI cross-chain routing mesh, and audited bridges with zero on-site execution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadRoutingTelemetry()}
            disabled={liveSyncing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[38px] whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${liveSyncing ? 'animate-spin' : ''}`} />
            <span>Sync Routing</span>
          </button>
          <button
            type="button"
            onClick={onOpenSubmitCorrection}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[38px] whitespace-nowrap"
          >
            <FileEdit className="w-3.5 h-3.5 text-[#0052FF]" />
            <span>Submit Router</span>
          </button>
          <button
            type="button"
            onClick={onOpenSponsorModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[38px] whitespace-nowrap"
          >
            <Megaphone className="w-3.5 h-3.5 text-[#0052FF]" />
            <span>Contact Us</span>
          </button>
        </div>
      </div>

      {/* Non-Custodial Intelligence Disclaimer */}
      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
        <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
        <p>
          <strong className="text-slate-900 dark:text-white">Zero On-Site Execution:</strong>{' '}
          Qryntex does not process swap transactions, collect bridge fees, or touch wallet funds. Clicking any official link opens the independent external protocol directly in a new tab—always verify URLs and token contracts before signing.
        </p>
      </div>

      {/* Router Coverage & Execution Intelligence */}
      <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Router Coverage &amp; Execution Intelligence
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Non-custodial liquidity venues across {routerAnalytics.uniqueChainCount} supported chains and live aggregator settlement telemetry.
            </p>
          </div>
          {onAskIntelligence && (
            <button
              type="button"
              onClick={() =>
                onAskIntelligence(
                  `Compare best-execution practices between DEX aggregators, native DEX pools, and cross-chain bridges (slippage bounds, MEV protection, approval scoping, and bridge finality risks).`
                )
              }
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF]/20 border border-[#0052FF]/25 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI Route Check</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {routerAnalytics.bars.map((bar) => {
            const isSelected = categoryTab === bar.label;
            return (
              <button
                key={bar.label}
                type="button"
                onClick={() => setCategoryTab(isSelected ? 'All' : bar.label)}
                className={`text-left p-3 rounded-lg border transition-colors ${
                  isSelected
                    ? 'bg-[#0052FF]/10 border-[#0052FF] dark:border-[#38BDF8]'
                    : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{bar.label}</span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {bar.count} ({bar.pct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${bar.color}`}
                    style={{ width: `${Math.max(bar.count > 0 ? 5 : 0, bar.pct)}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Interactive Swap Slippage & Price Impact Simulator */}
      <section className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#0052FF]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Swap Slippage &amp; Price Impact Simulator
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Estimate constant-product AMM price impact, LP fees, and minimum received before routing a trade externally.
            </p>
          </div>
          {onAskIntelligence && (
            <button
              type="button"
              onClick={() =>
                onAskIntelligence(
                  `For a ${formatUsd(swapImpact.tradeUsd)} swap on a ${poolLiquidityTier} liquidity pool (~${formatUsd(swapImpact.poolDepthUsd, true)} depth, ${poolFeePct}% fee, ${slippagePct}% slippage), how should I split orders or choose an aggregator to minimize MEV and price impact?`
                )
              }
              className="self-start lg:self-auto inline-flex items-center gap-1.5 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI Split Strategy</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
          <div className="space-y-1.5">
            <label className="block text-slate-600 dark:text-slate-300 font-medium">Trade Size (USD)</label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                inputMode="decimal"
                value={swapSizeUsd}
                onChange={(e) => setSwapSizeUsd(e.target.value)}
                aria-label="Swap trade size in USD"
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {[1000, 5000, 25000, 100000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setSwapSizeUsd(String(amt))}
                  className="px-2 py-0.5 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] font-mono tabular-nums text-slate-700 dark:text-slate-300"
                >
                  ${amt / 1000}k
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-slate-600 dark:text-slate-300 font-medium">Pool Depth Tier</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              {([
                { id: 'deep', label: 'Deep ($50M)' },
                { id: 'medium', label: 'Mid ($2M)' },
                { id: 'thin', label: 'Thin ($250k)' },
              ] as const).map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setPoolLiquidityTier(tier.id)}
                  className={`px-1.5 py-1.5 rounded-md font-medium transition-colors truncate ${
                    poolLiquidityTier === tier.id
                      ? 'bg-[#0052FF] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tier.label.split(' ')[0]}
                </button>
              ))}
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Assumed TVL: {formatUsd(swapImpact.poolDepthUsd, true)}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-slate-600 dark:text-slate-300 font-medium">Pool Fee Tier</span>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              {[0.01, 0.05, 0.3, 1].map((fee) => (
                <button
                  key={fee}
                  type="button"
                  onClick={() => setPoolFeePct(fee)}
                  className={`px-1.5 py-1.5 rounded-md font-mono tabular-nums font-medium transition-colors ${
                    poolFeePct === fee
                      ? 'bg-[#0052FF] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {fee}%
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-slate-600 dark:text-slate-300 font-medium">Slippage Guard</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              {[0.1, 0.5, 1.0].map((sl) => (
                <button
                  key={sl}
                  type="button"
                  onClick={() => setSlippagePct(sl)}
                  className={`px-1.5 py-1.5 rounded-md font-mono tabular-nums font-medium transition-colors ${
                    slippagePct === sl
                      ? 'bg-[#0052FF] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {sl}%
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="font-sans text-slate-500 dark:text-slate-400">Est. Price Impact</div>
            <div
              className={`text-sm font-bold mt-0.5 ${
                swapImpact.estImpactPct >= 2
                  ? 'text-rose-600 dark:text-[#EF4444]'
                  : swapImpact.estImpactPct >= 0.5
                    ? 'text-amber-600 dark:text-[#F59E0B]'
                    : 'text-emerald-600 dark:text-[#10B981]'
              }`}
            >
              {swapImpact.estImpactPct.toFixed(2)}% ({formatUsd(swapImpact.impactUsd)})
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="font-sans text-slate-500 dark:text-slate-400">LP Pool Fee</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
              {formatUsd(swapImpact.feeUsd)}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="font-sans text-slate-500 dark:text-slate-400">Min Received (Est.)</div>
            <div className="text-sm font-bold text-emerald-600 dark:text-[#10B981] mt-0.5">
              {formatUsd(swapImpact.minReceivedUsd)}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="font-sans text-slate-500 dark:text-slate-400">Max Drag (Excl. Gas)</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
              -{swapImpact.totalWorstPct.toFixed(2)}%
            </div>
          </div>
        </div>
      </section>

      {/* Live DEX Aggregators & Cross-Chain Routing Volume Telemetry */}
      {(aggregators.length > 0 || lifiSummary) && (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Live DEX Aggregator 24h Volume &amp; Cross-Chain Routing Mesh
                </h3>
                <span className="text-xs font-mono text-teal-600 dark:text-[#14B8A6]">
                  Live · DefiLlama + LI.FI
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time 24h DEX aggregator settlement volume plus active bridge/DEX router endpoints via keyless public APIs.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
              {aggTotal24h > 0 && (
                <div className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <span className="text-slate-500 dark:text-slate-400">24h Aggregator Vol: </span>
                  <strong className="text-slate-900 dark:text-white">{formatUsd(aggTotal24h, true)}</strong>
                </div>
              )}
              {lifiSummary && (
                <div className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <span className="text-[#0052FF] dark:text-[#38BDF8] font-semibold">
                    LI.FI: {lifiSummary.chainsCount} Chains · {lifiSummary.bridgesCount} Bridges · {lifiSummary.exchangesCount} DEXs
                  </span>
                </div>
              )}
            </div>
          </div>

          {aggregators.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                    <th className="py-2.5 px-4">Rank</th>
                    <th className="py-2.5 px-4">Aggregator Protocol</th>
                    <th className="py-2.5 px-4 text-right">24h Routed Volume</th>
                    <th className="py-2.5 px-4 text-right">1d Change</th>
                    <th className="py-2.5 px-4 hidden sm:table-cell">Active Chains</th>
                    <th className="py-2.5 px-4 text-right">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-[13px]">
                  {aggregators.slice(0, 8).map((agg, idx) => {
                    const chg = agg.change_1d ?? 0;
                    const aggUrl = sanitizeExternalUrl(
                      `https://defillama.com/protocol/${encodeURIComponent(agg.slug || agg.name.toLowerCase())}`
                    );
                    return (
                      <tr key={agg.name} className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 h-11">
                        <td className="py-3 px-4 font-mono text-slate-500">#{idx + 1}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                          {agg.displayName || agg.name}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                          {formatUsd(agg.total24h, true)}
                        </td>
                        <td
                          className={`py-2 px-4 text-right font-mono tabular-nums font-semibold ${
                            agg.change_1d === null
                              ? 'text-slate-400'
                              : chg >= 0
                              ? 'text-teal-600 dark:text-[#14B8A6]'
                              : 'text-rose-600 dark:text-[#EF4444]'
                          }`}
                        >
                          {agg.change_1d !== null ? formatPercent(chg) : '—'}
                        </td>
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400 hidden sm:table-cell max-w-[220px] truncate">
                          {agg.chains.slice(0, 4).join(' · ')}
                          {agg.chains.length > 4 ? ` +${agg.chains.length - 4}` : ''}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <a
                            href={aggUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, aggUrl)}
                            className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
                          >
                            <span>DefiLlama</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Live Uniswap, Jupiter & PancakeSwap Venue Telemetry */}
      {dexSuite && (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Compass className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Uniswap · Jupiter · PancakeSwap Protocol Intelligence
                </h3>
                <span className="text-xs font-mono text-teal-600 dark:text-[#14B8A6]">
                  Live · DefiLlama DEXs · GeckoTerminal · Jupiter v2 API
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                24h/7d venue volumes and live top liquidity pools or verified organic tokens across Ethereum, Solana, and BNB Chain.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setDexSuiteTab('uniswap')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  dexSuiteTab === 'uniswap'
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Uniswap ETH V3 ({dexSuite.uniswapPools.length})
              </button>
              <button
                type="button"
                onClick={() => setDexSuiteTab('jupiter')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  dexSuiteTab === 'jupiter'
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Jupiter Solana ({dexSuite.jupiterTopTokens.length})
              </button>
              <button
                type="button"
                onClick={() => setDexSuiteTab('pancakeswap')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  dexSuiteTab === 'pancakeswap'
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                PancakeSwap BSC ({dexSuite.pancakePools.length})
              </button>
            </div>
          </div>

          {/* Protocol Summary Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-[#1E293B] border-b border-slate-200 dark:border-[#1E293B]">
            {dexSuite.summaries.map((s) => {
              const safeAppUrl = sanitizeExternalUrl(s.officialAppUrl);
              const safeLlamaUrl = sanitizeExternalUrl(s.defillamaUrl);
              const isSelected = dexSuiteTab === s.id;
              return (
                <div
                  key={s.id}
                  className={`p-4 flex flex-col justify-between gap-2.5 transition-colors ${
                    isSelected ? 'bg-slate-50/80 dark:bg-[#070B12]/70' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">{s.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{s.primaryChains}</div>
                    </div>
                    {s.change1dPct !== null && (
                      <span
                        className={`text-xs font-mono font-semibold tabular-nums ${
                          s.change1dPct >= 0
                            ? 'text-teal-600 dark:text-[#14B8A6]'
                            : 'text-rose-600 dark:text-[#EF4444]'
                        }`}
                      >
                        {formatPercent(s.change1dPct)}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 font-mono tabular-nums text-xs">
                    <div>
                      <div className="text-xs font-sans text-slate-500 dark:text-slate-400">24h Volume</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {s.volume24hUsd > 0 ? formatUsd(s.volume24hUsd, true) : 'Unavailable'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-sans text-slate-500 dark:text-slate-400">7d Volume</div>
                      <div className="font-semibold text-slate-700 dark:text-slate-200">
                        {s.volume7dUsd > 0 ? formatUsd(s.volume7dUsd, true) : 'Unavailable'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs pt-1">
                    <a
                      href={safeAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => openExternalUrl(e, safeAppUrl)}
                      className="inline-flex items-center gap-1 font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                    >
                      <span>Open {s.name.split(' ')[0]}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <a
                      href={safeLlamaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => openExternalUrl(e, safeLlamaUrl)}
                      className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      <span>DefiLlama</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Venue Detail Table */}
          {dexSuiteTab === 'uniswap' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                    <th className="py-2.5 px-4">Uniswap V3 Pool (Ethereum)</th>
                    <th className="py-2.5 px-4 text-right">Base Price</th>
                    <th className="py-2.5 px-4 text-right">24h %</th>
                    <th className="py-2.5 px-4 text-right">24h Volume</th>
                    <th className="py-2.5 px-4 text-right hidden sm:table-cell">Reserve Liquidity</th>
                    <th className="py-2.5 px-4 text-right">Pool Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-[13px]">
                  {dexSuite.uniswapPools.map((pool) => {
                    const safeUrl = sanitizeExternalUrl(pool.externalUrl);
                    const isUp = pool.priceChange24hPct >= 0;
                    return (
                      <tr key={pool.id} className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 h-11">
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{pool.name}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatUsd(pool.basePriceUsd)}
                        </td>
                        <td
                          className={`py-2 px-4 text-right font-mono tabular-nums font-semibold ${
                            isUp ? 'text-teal-600 dark:text-[#14B8A6]' : 'text-rose-600 dark:text-[#EF4444]'
                          }`}
                        >
                          {formatPercent(pool.priceChange24hPct)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                          {formatUsd(pool.volume24hUsd, true)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                          {formatUsd(pool.liquidityUsd, true)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, safeUrl)}
                            className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
                          >
                            <span>Verify Pool</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                  {dexSuite.uniswapPools.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500 dark:text-slate-400">
                        Live Uniswap ETH V3 pool list unavailable right now. Click Sync Routing to retry.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {dexSuiteTab === 'jupiter' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                    <th className="py-2.5 px-4">Solana Token (Jupiter Verified 24h)</th>
                    <th className="py-2.5 px-4 text-right">Organic Score</th>
                    <th className="py-2.5 px-4 text-right">Holders</th>
                    <th className="py-2.5 px-4 text-right">Market Cap</th>
                    <th className="py-2.5 px-4 text-right hidden sm:table-cell">FDV</th>
                    <th className="py-2.5 px-4 text-right">Jupiter Page</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-[13px]">
                  {dexSuite.jupiterTopTokens.map((tok) => {
                    const safeUrl = sanitizeExternalUrl(tok.jupiterUrl);
                    return (
                      <tr key={tok.id} className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 h-11">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            {tok.icon && (
                              <img
                                src={tok.icon}
                                alt={tok.symbol}
                                referrerPolicy="no-referrer"
                                className="w-5 h-5 rounded-full bg-slate-100 dark:bg-[#1E293B] object-cover"
                              />
                            )}
                            <div>
                              <span className="font-semibold text-slate-900 dark:text-white">{tok.name}</span>
                              <span className="ml-1.5 font-mono text-slate-400">{tok.symbol}</span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-teal-600 dark:text-[#14B8A6]">
                          {tok.organicScore.toFixed(1)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatCompactNumber(tok.holderCount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                          {tok.mcapUsd > 0 ? formatUsd(tok.mcapUsd, true) : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                          {tok.fdvUsd > 0 ? formatUsd(tok.fdvUsd, true) : '—'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, safeUrl)}
                            className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
                          >
                            <span>Open jup.ag</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                  {dexSuite.jupiterTopTokens.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500 dark:text-slate-400">
                        Live Jupiter Solana token feed unavailable right now. Click Sync Routing to retry.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {dexSuiteTab === 'pancakeswap' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                    <th className="py-2.5 px-4">PancakeSwap Pool (BNB Chain)</th>
                    <th className="py-2.5 px-4 text-right">Base Price</th>
                    <th className="py-2.5 px-4 text-right">24h %</th>
                    <th className="py-2.5 px-4 text-right">24h Volume</th>
                    <th className="py-2.5 px-4 text-right hidden sm:table-cell">Reserve Liquidity</th>
                    <th className="py-2.5 px-4 text-right">Pool Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-[13px]">
                  {dexSuite.pancakePools.map((pool) => {
                    const safeUrl = sanitizeExternalUrl(pool.externalUrl);
                    const isUp = pool.priceChange24hPct >= 0;
                    return (
                      <tr key={pool.id} className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 h-11">
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{pool.name}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatUsd(pool.basePriceUsd)}
                        </td>
                        <td
                          className={`py-2 px-4 text-right font-mono tabular-nums font-semibold ${
                            isUp ? 'text-teal-600 dark:text-[#14B8A6]' : 'text-rose-600 dark:text-[#EF4444]'
                          }`}
                        >
                          {formatPercent(pool.priceChange24hPct)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                          {formatUsd(pool.volume24hUsd, true)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell">
                          {formatUsd(pool.liquidityUsd, true)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, safeUrl)}
                            className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
                          >
                            <span>Verify Pool</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                  {dexSuite.pancakePools.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500 dark:text-slate-400">
                        Live PancakeSwap BSC pool list unavailable right now. Click Sync Routing to retry.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', 'DEX Aggregator', 'Native DEX', 'Cross-Chain Bridge'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setCategoryTab(tab)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                categoryTab === tab
                  ? 'bg-[#0052FF] border-[#0052FF] text-white'
                  : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by protocol or chain..."
            className="w-full pl-8 pr-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
          />
        </div>
      </div>

      {/* Verified Routers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredRouters.map((router) => {
          const safeUrl = sanitizeExternalUrl(router.officialUrl);
          const safeAudit = router.auditSourceUrl ? sanitizeExternalUrl(router.auditSourceUrl) : '';
          return (
            <article
              key={router.id}
              className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-4 shadow-xs"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Compass className="w-4 h-4 text-[#0052FF] shrink-0" />
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        {router.name}
                      </h3>
                      {router.isFeatured && (
                        <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B] shrink-0" />
                      )}
                    </div>
                    <div className="text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] mt-0.5">
                      {router.category}
                    </div>
                  </div>
                  <EvidenceBadge status={router.evidenceStatus} compact />
                </div>

                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
                  {router.keyAdvantage}
                </p>

                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <strong className="text-slate-700 dark:text-slate-200">Security &amp; Audit Tier:</strong>{' '}
                  {router.securityTier}
                </div>

                <div className="flex flex-wrap gap-1 pt-0.5">
                  {router.supportedChains.map((c) => (
                    <span
                      key={c}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-700 dark:text-slate-300"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2 text-xs">
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, safeUrl)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 font-semibold text-white transition-colors"
                >
                  <span>Open Official App</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                {safeAudit && (
                  <a
                    href={safeAudit}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, safeAudit)}
                    className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[#0052FF] dark:hover:text-[#38BDF8] font-medium"
                  >
                    <span>Docs / Audits</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Zero-Cost DeFi Utility Calculators */}
      <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[#0052FF]" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Zero-Cost DeFi Modeling Calculators
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] self-start max-w-full">
            {(
              [
                { id: 'wei', label: 'Wei / Gwei / ETH' },
                { id: 'apy', label: 'APY Compound' },
                { id: 'il', label: 'Impermanent Loss' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setUtilityTab(t.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  utilityTab === t.id
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {utilityTab === 'wei' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ether (ETH)
              </label>
              <input
                type="number"
                step="any"
                value={ethVal}
                onChange={(e) => updateFromEth(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Gwei (10⁻⁹ ETH)
              </label>
              <input
                type="number"
                step="any"
                value={gweiVal}
                onChange={(e) => updateFromGwei(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Wei (10⁻¹⁸ ETH)
              </label>
              <input
                type="text"
                value={weiVal}
                onChange={(e) => updateFromWei(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
              />
            </div>
          </div>
        )}

        {utilityTab === 'apy' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Initial Deposit (USD)
                </label>
                <input
                  type="number"
                  min="0"
                  value={principal}
                  onChange={(e) => setPrincipal(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nominal APR (%)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={apyRate}
                  onChange={(e) => setApyRate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Compounding Frequency
                </label>
                <select
                  value={compoundsPerYear}
                  onChange={(e) => setCompoundsPerYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                >
                  <option value="365">Daily (365/yr)</option>
                  <option value="52">Weekly (52/yr)</option>
                  <option value="12">Monthly (12/yr)</option>
                  <option value="1">Yearly (1/yr)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Duration (Months)
                </label>
                <input
                  type="number"
                  min="1"
                  value={monthsDuration}
                  onChange={(e) => setMonthsDuration(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-xs text-slate-500 dark:text-slate-400">Projected Balance</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatUsd(apyResults.finalAmount)}
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-xs text-slate-500 dark:text-slate-400">Yield Earned</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#10B981]">
                  +{formatUsd(apyResults.profit)}
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-xs text-slate-500 dark:text-slate-400">Effective APY</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                  {apyResults.effectiveAnnualYield.toFixed(2)}%
                </div>
              </div>
            </div>
          </div>
        )}

        {utilityTab === 'il' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  LP Deposit (USD)
                </label>
                <input
                  type="number"
                  min="0"
                  value={lpInitialUsd}
                  onChange={(e) => setLpInitialUsd(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Token A Change (%)
                </label>
                <input
                  type="number"
                  value={tokenAChangePct}
                  onChange={(e) => setTokenAChangePct(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Token B Change (%)
                </label>
                <input
                  type="number"
                  value={tokenBChangePct}
                  onChange={(e) => setTokenBChangePct(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-xs text-slate-500 dark:text-slate-400">Impermanent Loss</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-[#F59E0B]">
                  -{ilResults.ilPercent.toFixed(2)}%
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-xs text-slate-500 dark:text-slate-400">50/50 Hold Value</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatUsd(ilResults.holdValue)}
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-xs text-slate-500 dark:text-slate-400">LP Position Value</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  {formatUsd(ilResults.lpValue)}
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Divergence loss vs holding spot:{' '}
              <strong className="font-mono text-red-600 dark:text-[#EF4444]">
                -{formatUsd(ilResults.lossUsd)}
              </strong>
            </p>
          </div>
        )}
      </section>

      {/* Self-Custody Security & On-Ramp Resources */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <HardDrive className="w-4 h-4 text-[#0052FF]" />
              <span>{PARTNER_LINKS.hardwareWallet.name}</span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
              {PARTNER_LINKS.hardwareWallet.description}
            </p>
          </div>
          <a
            href={sanitizeExternalUrl(hwUrl)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => openExternalUrl(e, hwUrl)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[38px]"
          >
            <span>{PARTNER_LINKS.hardwareWallet.cta}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <CreditCard className="w-4 h-4 text-[#10B981]" />
              <span>{PARTNER_LINKS.fiatOnRamp.name}</span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
              {PARTNER_LINKS.fiatOnRamp.description}
            </p>
          </div>
          <a
            href={sanitizeExternalUrl(onRampUrl)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => openExternalUrl(e, onRampUrl)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#10B981] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[38px]"
          >
            <span>{PARTNER_LINKS.fiatOnRamp.cta}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <ShieldOff className="w-4 h-4 text-[#F59E0B]" />
              <span>{PARTNER_LINKS.approvalRevoker.name}</span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
              {PARTNER_LINKS.approvalRevoker.description}
            </p>
          </div>
          <a
            href={sanitizeExternalUrl(revokeUrl)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => openExternalUrl(e, revokeUrl)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#F59E0B] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[38px]"
          >
            <span>{PARTNER_LINKS.approvalRevoker.cta}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>

      {featuredItems.filter((f) => f.kind === 'tool' || f.isFeatured).length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Featured Infrastructure &amp; Research Tools
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {featuredItems
              .filter((f) => f.kind === 'tool' || f.isFeatured)
              .slice(0, 4)
              .map((item) => {
                const safeItemUrl = sanitizeExternalUrl(item.sourceUrl);
                return (
                  <a
                    key={item.id}
                    href={safeItemUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, safeItemUrl)}
                    className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-2 group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-[#0052FF] dark:group-hover:text-[#38BDF8] truncate">
                        {item.title}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="truncate">{item.subtitle}</span>
                      <span className="font-mono text-[#10B981] shrink-0">{item.metricLabel}</span>
                    </div>
                  </a>
                );
              })}
          </div>
        </section>
      )}
    </div>
  );
};
