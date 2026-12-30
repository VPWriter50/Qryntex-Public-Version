import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  Fuel,
  Globe,
  Layers,
  RefreshCw,
  Scale,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
  Wrench,
} from 'lucide-react';
import { BLOCKCHAIN_PROFILES, type ChainArchitectureCategory } from '../../data/blockchainProfiles';
import { CHAIN_CONFIGS, SPECIFIC_CHAIN_LIST } from '../../data/chains';
import { WALLETS_DIRECTORY, type WalletCategory } from '../../data/walletsDirectory';
import {
  fetchRpcInfraStatus,
  getModuleProvenance,
  type InfraStatusReport,
} from '../../services/api';
import type { ChainTvlItem, GasMatrixEntry } from '../../types';
import {
  formatCompactNumber,
  formatTimeAgo,
  formatUsd,
  isValidSolanaAddress,
} from '../../utils/format';
import { inspectEvmAddress } from '../../utils/keccak256';
import { DataProvenanceBadge } from '../DataProvenanceBadge';

interface DeveloperToolsProps {
  livePrices: Record<string, number>;
  gasMatrix?: GasMatrixEntry[];
  chainTvls?: ChainTvlItem[];
  onAskIntelligence?: (question: string) => void;
}

type WorkspaceSection = 'wallets' | 'blockchains' | 'calculators';

type ToolTab =
  | 'tokenomics'
  | 'rank'
  | 'gas'
  | 'il_apy'
  | 'roi_position'
  | 'checksum'
  | 'dca_sim';

export const DeveloperTools: React.FC<DeveloperToolsProps> = ({
  livePrices,
  gasMatrix = [],
  chainTvls = [],
  onAskIntelligence,
}) => {
  const [workspace, setWorkspace] = useState<WorkspaceSection>('wallets');
  const [activeTab, setActiveTab] = useState<ToolTab>('tokenomics');
  const [dcaAsset, setDcaAsset] = useState<'BTC' | 'ETH' | 'SOL' | 'BNB' | 'AVAX' | 'LINK' | 'XRP'>('BTC');
  const [dcaAmount, setDcaAmount] = useState('100');
  const [dcaFreq, setDcaFreq] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [dcaMonths, setDcaMonths] = useState(12);
  const [dcaTargetMult, setDcaTargetMult] = useState('2');
  const [dcaCopied, setDcaCopied] = useState(false);

  const dcaResult = useMemo(() => {
    const defaultPrices: Record<string, number> = {
      BTC: 48653,
      ETH: 1577.21,
      SOL: 60.31,
      BNB: 460.63,
      AVAX: 5.62,
      LINK: 7.54,
      XRP: 0.7551,
    };
    const spotPrice =
      livePrices[dcaAsset] || livePrices[dcaAsset.toLowerCase()] || defaultPrices[dcaAsset] || 100;
    const perBuy = Math.max(0, Number(dcaAmount) || 0);
    const buysCount =
      dcaFreq === 'daily'
        ? Math.round(dcaMonths * 30.4)
        : dcaFreq === 'weekly'
        ? Math.round(dcaMonths * 4.33)
        : dcaMonths;
    const totalInvested = perBuy * buysCount;
    const mult = Math.max(0.1, Number(dcaTargetMult) || 1);
    const targetPrice = spotPrice * mult;
    // Assume smooth linear price path between spotPrice and targetPrice across DCA window
    const stepCount = Math.max(1, buysCount);
    let totalUnits = 0;
    for (let i = 0; i < stepCount; i++) {
      const progress = stepCount === 1 ? 0 : i / (stepCount - 1);
      const buyPrice = spotPrice + (targetPrice - spotPrice) * progress;
      if (buyPrice > 0) totalUnits += perBuy / buyPrice;
    }
    const avgCost = totalUnits > 0 ? totalInvested / totalUnits : spotPrice;
    const projectedValue = totalUnits * targetPrice;
    const pnlUsd = projectedValue - totalInvested;
    const roiPct = totalInvested > 0 ? (pnlUsd / totalInvested) * 100 : 0;
    return {
      spotPrice,
      buysCount,
      totalInvested,
      totalUnits,
      avgCost,
      targetPrice,
      projectedValue,
      pnlUsd,
      roiPct,
    };
  }, [dcaAsset, dcaAmount, dcaFreq, dcaMonths, dcaTargetMult, livePrices]);

  // --- Wallets Directory state ---
  const [walletSearch, setWalletSearch] = useState('');
  const [walletCategory, setWalletCategory] = useState<'All' | WalletCategory>('All');
  const [openSourceOnly, setOpenSourceOnly] = useState(false);

  // --- Blockchains Directory state ---
  const [chainSearch, setChainSearch] = useState('');
  const [chainCategory, setChainCategory] = useState<'All' | ChainArchitectureCategory>('All');
  const [chainSort, setChainSort] = useState<'tvl' | 'alpha' | 'chainId'>('tvl');
  const [copiedRpcKey, setCopiedRpcKey] = useState<string | null>(null);
  const [infraStatus, setInfraStatus] = useState<InfraStatusReport[]>([]);
  const [infraLoading, setInfraLoading] = useState(false);

  const loadInfraTelemetry = useCallback(async () => {
    setInfraLoading(true);
    try {
      const res = await fetchRpcInfraStatus();
      if (res.length > 0) setInfraStatus(res);
    } finally {
      setInfraLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInfraTelemetry();
  }, [loadInfraTelemetry]);

  const filteredWallets = useMemo(() => {
    const q = walletSearch.trim().toLowerCase();
    return WALLETS_DIRECTORY.filter((w) => {
      if (walletCategory !== 'All' && w.category !== walletCategory) return false;
      if (openSourceOnly && w.openSource !== 'Open Source') return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.category.toLowerCase().includes(q) ||
        w.custodyModel.toLowerCase().includes(q) ||
        w.summary.toLowerCase().includes(q) ||
        w.supportedChains.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [walletSearch, walletCategory, openSourceOnly]);

  const enrichedChains = useMemo(() => {
    const tvlByName = new Map<string, ChainTvlItem>();
    for (const item of chainTvls) {
      tvlByName.set(item.name.toLowerCase(), item);
    }
    const gasByChain = new Map<string, GasMatrixEntry>();
    for (const g of gasMatrix) {
      gasByChain.set(g.chainKey, g);
    }

    return SPECIFIC_CHAIN_LIST.map((key) => {
      const cfg = CHAIN_CONFIGS[key];
      const meta = BLOCKCHAIN_PROFILES[key];
      const llamaKey = (cfg.llamaName || cfg.name).toLowerCase();
      const tvlEntry = tvlByName.get(llamaKey) || tvlByName.get(cfg.name.toLowerCase());
      const gasEntry = gasByChain.get(key);

      return {
        key,
        name: cfg.name,
        shortName: cfg.shortName,
        isEvm: cfg.isEvm,
        evmChainId: cfg.evmChainId,
        nativeSymbol: cfg.nativeSymbol,
        rpcUrl: cfg.rpcUrl,
        explorerUrl: cfg.explorerUrl,
        goPlusSupported: Boolean(cfg.goPlusSupported),
        tvlUsd: tvlEntry?.tvl ?? 0,
        gasEntry,
        ...meta,
      };
    });
  }, [chainTvls, gasMatrix]);

  const filteredChains = useMemo(() => {
    const q = chainSearch.trim().toLowerCase();
    return enrichedChains
      .filter((c) => {
        if (chainCategory !== 'All' && c.category !== chainCategory) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.nativeSymbol.toLowerCase().includes(q) ||
          c.vm.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          String(c.evmChainId || '').includes(q)
        );
      })
      .sort((a, b) => {
        if (chainSort === 'alpha') return a.name.localeCompare(b.name);
        if (chainSort === 'chainId') {
          return (a.evmChainId ?? Number.MAX_SAFE_INTEGER) - (b.evmChainId ?? Number.MAX_SAFE_INTEGER);
        }
        return b.tvlUsd - a.tvlUsd || a.name.localeCompare(b.name);
      });
  }, [enrichedChains, chainSearch, chainCategory, chainSort]);

  const infraOverview = useMemo(() => {
    const openSourceWallets = WALLETS_DIRECTORY.filter((w) => w.openSource === 'Open Source').length;
    const goPlusChains = enrichedChains.filter((c) => c.goPlusSupported).length;
    const liveGasEntries = [...gasMatrix]
      .filter((g) => Number.isFinite(g.transferUsd) && g.transferUsd >= 0)
      .sort((a, b) => a.transferUsd - b.transferUsd)
      .slice(0, 5);
    const maxTransferUsd = liveGasEntries.reduce((m, g) => Math.max(m, g.transferUsd), 0.0001);
    return {
      openSourceWallets,
      openSourcePct: Math.round((openSourceWallets / (WALLETS_DIRECTORY.length || 1)) * 100),
      goPlusChains,
      goPlusPct: Math.round((goPlusChains / (enrichedChains.length || 1)) * 100),
      liveGasEntries,
      maxTransferUsd,
    };
  }, [enrichedChains, gasMatrix]);

  const handleCopyRpc = (key: string, rpcUrl: string) => {
    navigator.clipboard.writeText(rpcUrl);
    setCopiedRpcKey(key);
    window.setTimeout(() => {
      setCopiedRpcKey((curr) => (curr === key ? null : curr));
    }, 1800);
  };

  // 1. Tokenomics & Vesting Dilution Calculator
  const [tokPrice, setTokPrice] = useState('1.45');
  const [circSupply, setCircSupply] = useState('420000000');
  const [totalSupply, setTotalSupply] = useState('1000000000');
  const [unlockNext12mPct, setUnlockNext12mPct] = useState('18');

  const tokenomicsResult = useMemo(() => {
    const price = Math.max(0, Number(tokPrice) || 0);
    const circ = Math.max(0, Number(circSupply) || 0);
    const total = Math.max(circ, Number(totalSupply) || 0);
    const unlockPct = Math.max(0, Math.min(100, Number(unlockNext12mPct) || 0));

    const mcap = price * circ;
    const fdv = price * total;
    const floatPct = total > 0 ? (circ / total) * 100 : 100;
    const lockedTokens = Math.max(0, total - circ);
    const newTokens12m = lockedTokens * (unlockPct / 100);
    const supplyInflationPct = circ > 0 ? (newTokens12m / circ) * 100 : 0;
    const dilutedPriceSameMcap = circ + newTokens12m > 0 ? mcap / (circ + newTokens12m) : price;

    return {
      mcap,
      fdv,
      floatPct,
      lockedTokens,
      newTokens12m,
      supplyInflationPct,
      dilutedPriceSameMcap,
    };
  }, [tokPrice, circSupply, totalSupply, unlockNext12mPct]);

  // 2. Market Cap vs FDV & Price-if-Rank Comparator
  const [myTokenName, setMyTokenName] = useState('Target Token');
  const [myTokenPrice, setMyTokenPrice] = useState('0.85');
  const [myTokenCirc, setMyTokenCirc] = useState('250000000');
  const [benchmarkPreset, setBenchmarkPreset] = useState('5000000000');

  const rankResult = useMemo(() => {
    const p = Math.max(0.000001, Number(myTokenPrice) || 0.000001);
    const s = Math.max(1, Number(myTokenCirc) || 1);
    const targetCap = Math.max(0, Number(benchmarkPreset) || 0);
    const currentCap = p * s;
    const impliedPrice = targetCap / s;
    const multiple = currentCap > 0 ? targetCap / currentCap : 0;
    return { currentCap, impliedPrice, multiple };
  }, [myTokenPrice, myTokenCirc, benchmarkPreset]);

  // 3. Multi-Chain Gas Cost Comparator
  const [gasUnits, setGasUnits] = useState('150000');
  const [txCountPerMonth, setTxCountPerMonth] = useState('40');

  const gasComparisons = useMemo(() => {
    const units = Math.max(21000, Number(gasUnits) || 21000);
    const txCount = Math.max(1, Number(txCountPerMonth) || 1);
    const multiplier = units / 21000;
    const fallbackEntries: GasMatrixEntry[] =
      gasMatrix.length > 0
        ? gasMatrix
        : [
            { chainKey: 'ethereum', name: 'Ethereum', nativeSymbol: 'ETH', gwei: 12, transferUsd: 0.85, isLive: false },
            { chainKey: 'base', name: 'Base', nativeSymbol: 'ETH', gwei: 0.02, transferUsd: 0.0014, isLive: false },
            { chainKey: 'arbitrum', name: 'Arbitrum', nativeSymbol: 'ETH', gwei: 0.05, transferUsd: 0.0035, isLive: false },
            { chainKey: 'optimism', name: 'Optimism', nativeSymbol: 'ETH', gwei: 0.03, transferUsd: 0.0021, isLive: false },
            { chainKey: 'polygon', name: 'Polygon', nativeSymbol: 'POL', gwei: 35, transferUsd: 0.0004, isLive: false },
            { chainKey: 'bnb', name: 'BNB Chain', nativeSymbol: 'BNB', gwei: 1.1, transferUsd: 0.015, isLive: false },
          ];
    return [...fallbackEntries]
      .map((entry) => {
        const singleTxUsd = entry.transferUsd * multiplier;
        return {
          ...entry,
          singleTxUsd,
          monthlyUsd: singleTxUsd * txCount,
        };
      })
      .sort((a, b) => a.singleTxUsd - b.singleTxUsd);
  }, [gasMatrix, gasUnits, txCountPerMonth]);

  // 4. Impermanent Loss & APY Compound Calculator
  const [principalUsd, setPrincipalUsd] = useState('10000');
  const [aprPct, setAprPct] = useState('18');
  const [compoundsPerYear, setCompoundsPerYear] = useState('365');
  const [monthsDuration, setMonthsDuration] = useState('12');
  const [tokenAChangePct, setTokenAChangePct] = useState('60');
  const [tokenBChangePct, setTokenBChangePct] = useState('0');

  const apyResult = useMemo(() => {
    const p = Math.max(0, Number(principalUsd) || 0);
    const r = Math.max(0, Number(aprPct) || 0) / 100;
    const n = Math.max(1, Number(compoundsPerYear) || 1);
    const t = Math.max(0, Number(monthsDuration) || 0) / 12;
    const finalVal = p * Math.pow(1 + r / n, n * t);
    const earned = finalVal - p;
    const effectiveApy = (Math.pow(1 + r / n, n) - 1) * 100;
    return { finalVal, earned, effectiveApy };
  }, [principalUsd, aprPct, compoundsPerYear, monthsDuration]);

  const ilResult = useMemo(() => {
    const rA = Math.max(0.01, 1 + (Number(tokenAChangePct) || 0) / 100);
    const rB = Math.max(0.01, 1 + (Number(tokenBChangePct) || 0) / 100);
    const k = rA / rB;
    const ilFactor = (2 * Math.sqrt(k)) / (1 + k) - 1;
    const ilPercent = Math.abs(ilFactor * 100);
    const init = Math.max(0, Number(principalUsd) || 0);
    const holdValue = init * 0.5 * (rA + rB);
    const lpValue = holdValue * (1 + ilFactor);
    return { ilPercent, holdValue, lpValue, lossUsd: holdValue - lpValue };
  }, [principalUsd, tokenAChangePct, tokenBChangePct]);

  // 5. Position ROI & Liquidation Estimator
  const [investUsd, setInvestUsd] = useState('2500');
  const [entryPrice, setEntryPrice] = useState('1.25');
  const [exitPrice, setExitPrice] = useState('3.40');
  const [tradeFeePct, setTradeFeePct] = useState('0.25');
  const [accountSize, setAccountSize] = useState('25000');
  const [riskPerTradePct, setRiskPerTradePct] = useState('2');
  const [side, setSide] = useState<'long' | 'short'>('long');
  const [posEntry, setPosEntry] = useState('1575');
  const [posStop, setPosStop] = useState('1495');
  const [posTarget, setPosTarget] = useState('1810');
  const [leverage, setLeverage] = useState('5');

  const roiResult = useMemo(() => {
    const inv = Math.max(0, Number(investUsd) || 0);
    const entry = Math.max(0.0000001, Number(entryPrice) || 0.0000001);
    const exit = Math.max(0, Number(exitPrice) || 0);
    const fee = Math.max(0, Number(tradeFeePct) || 0) / 100;

    const tokensBought = (inv * (1 - fee)) / entry;
    const netExitUsd = tokensBought * exit * (1 - fee);
    const netProfit = netExitUsd - inv;
    const roiPct = inv > 0 ? (netProfit / inv) * 100 : 0;
    const breakEvenPrice = entry / Math.pow(Math.max(0.0001, 1 - fee), 2);
    return { tokensBought, netExitUsd, netProfit, roiPct, breakEvenPrice };
  }, [investUsd, entryPrice, exitPrice, tradeFeePct]);

  const positionResult = useMemo(() => {
    const acct = Math.max(0, Number(accountSize) || 0);
    const riskPct = Math.max(0.01, Number(riskPerTradePct) || 0) / 100;
    const entry = Math.max(0.000001, Number(posEntry) || 0.000001);
    const stop = Math.max(0.000001, Number(posStop) || 0.000001);
    const target = Math.max(0.000001, Number(posTarget) || 0.000001);
    const lev = Math.max(1, Number(leverage) || 1);

    const maxRiskUsd = acct * riskPct;
    const stopDistPct = Math.abs(entry - stop) / entry;
    const positionNotional = stopDistPct > 0 ? maxRiskUsd / stopDistPct : 0;
    const marginRequired = positionNotional / lev;
    const rewardDistPct =
      side === 'long' ? (target - entry) / entry : (entry - target) / entry;
    const estRewardUsd = positionNotional * Math.max(0, rewardDistPct);
    const rrRatio = maxRiskUsd > 0 ? estRewardUsd / maxRiskUsd : 0;
    const maintBuffer = 0.005;
    const liqPrice =
      side === 'long'
        ? entry * (1 - 1 / lev + maintBuffer)
        : entry * (1 + 1 / lev - maintBuffer);

    return {
      maxRiskUsd,
      positionNotional,
      marginRequired,
      estRewardUsd,
      rrRatio,
      liqPrice: Math.max(0, liqPrice),
    };
  }, [accountSize, riskPerTradePct, side, posEntry, posStop, posTarget, leverage]);

  // 6. EVM EIP-55 Checksum & Solana Base58 Validator
  const [singleAddr, setSingleAddr] = useState('0x833589fcd6edb6e08f4c7c32d4f71b54bda02913');
  const [solanaAddr, setSolanaAddr] = useState('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN');
  const [batchInput, setBatchInput] = useState(
    '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913\n0x4200000000000000000000000000000000000006\n0xd8da6bf26964af9d7eed9e03e53415d37aa96045\n0xinvalidaddress'
  );
  const [batchFormat, setBatchFormat] = useState<'lines' | 'csv' | 'json'>('lines');
  const [copiedChecksum, setCopiedChecksum] = useState(false);

  const singleInspection = useMemo(() => inspectEvmAddress(singleAddr), [singleAddr]);
  const solanaValid = useMemo(() => isValidSolanaAddress(solanaAddr.trim()), [solanaAddr]);

  const batchResults = useMemo(() => {
    const tokens = batchInput
      .split(/[\n,;,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return tokens.map((raw) => ({
      raw,
      ...inspectEvmAddress(raw),
    }));
  }, [batchInput]);

  const validChecksumList = useMemo(
    () => batchResults.filter((r) => r.checksummed).map((r) => r.checksummed as string),
    [batchResults]
  );

  const formattedBatchOutput = useMemo(() => {
    if (batchFormat === 'csv') return validChecksumList.join(', ');
    if (batchFormat === 'json') return JSON.stringify(validChecksumList, null, 2);
    return validChecksumList.join('\n');
  }, [validChecksumList, batchFormat]);

  const copyBatchOutput = () => {
    navigator.clipboard.writeText(formattedBatchOutput);
    setCopiedChecksum(true);
    window.setTimeout(() => setCopiedChecksum(false), 1800);
  };

  const handleLoadLivePriceForPosition = (symbol: string) => {
    const px = livePrices[symbol];
    if (!px || px <= 0) return;
    setPosEntry(px.toFixed(px < 10 ? 3 : 2));
    setPosStop((px * (side === 'long' ? 0.95 : 1.05)).toFixed(px < 10 ? 3 : 2));
    setPosTarget((px * (side === 'long' ? 1.15 : 0.85)).toFixed(px < 10 ? 3 : 2));
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-6 shadow-sm dark:shadow-none">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
                Trader &amp; Developer Infrastructure
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <DataProvenanceBadge
                provenance={getModuleProvenance(['src-coingecko-prices', 'src-ethereum-rpcs', 'src-llama-chains', 'src-alchemy-status', 'src-helius-status'], 'Alchemy · Helius · RPCs · Chain TVLs')}
                compact
              />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Wallets, Blockchains &amp; Quantitative Modeling Terminal
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Verified profiles and official links for {WALLETS_DIRECTORY.length} Web3 wallets and {SPECIFIC_CHAIN_LIST.length} blockchain networks alongside 6 live-calibrated financial, gas, and checksum developer utilities.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setWorkspace('wallets')}
              className={`text-left p-3.5 rounded-xl border transition-all ${
                workspace === 'wallets'
                  ? 'bg-[#0052FF]/5 dark:bg-[#0052FF]/15 border-[#0052FF]'
                  : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Wallet className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                <span>Wallets</span>
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {WALLETS_DIRECTORY.length}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setWorkspace('blockchains')}
              className={`text-left p-3.5 rounded-xl border transition-all ${
                workspace === 'blockchains'
                  ? 'bg-[#0052FF]/5 dark:bg-[#0052FF]/15 border-[#0052FF]'
                  : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-[#10B981]" />
                <span>Chains</span>
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {SPECIFIC_CHAIN_LIST.length}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setWorkspace('calculators')}
              className={`text-left p-3.5 rounded-xl border transition-all ${
                workspace === 'calculators'
                  ? 'bg-[#0052FF]/5 dark:bg-[#0052FF]/15 border-[#0052FF]'
                  : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Calculator className="w-3.5 h-3.5 text-amber-600 dark:text-[#F59E0B]" />
                <span>Tools</span>
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                6
              </div>
            </button>
          </div>
        </div>

        {/* Primary Workspace Navigation */}
        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center gap-2">
          {(
            [
              {
                id: 'wallets',
                label: `All Wallets & Profiles (${WALLETS_DIRECTORY.length})`,
                icon: Wallet,
              },
              {
                id: 'blockchains',
                label: `All Blockchains & RPCs (${SPECIFIC_CHAIN_LIST.length})`,
                icon: Cpu,
              },
              {
                id: 'calculators',
                label: '7 Quant & EVM Calculators',
                icon: Calculator,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = workspace === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setWorkspace(item.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0052FF] text-white shadow-sm'
                    : 'bg-slate-50 dark:bg-[#070B12] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live Network Cost & Infrastructure Overview */}
      <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Infrastructure Coverage &amp; Live Gas Efficiency
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Open-source wallet transparency, GoPlus scanner network reach, and lowest live transfer fees.
            </p>
          </div>
          {onAskIntelligence && (
            <button
              type="button"
              onClick={() =>
                onAskIntelligence(
                  `Compare L1 and L2 execution architectures (Ethereum, Base, Arbitrum, Optimism, Solana, Polygon) for deploying a DeFi app today, focusing on transfer fees, RPC reliability, security tooling, and liquidity depth.`
                )
              }
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF]/20 border border-[#0052FF]/25 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI Architecture Help</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Open-Source Wallets</span>
              <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-[#10B981]">
                {infraOverview.openSourcePct}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 dark:bg-[#10B981]"
                style={{ width: `${infraOverview.openSourcePct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {infraOverview.openSourceWallets} of {WALLETS_DIRECTORY.length} verified wallets
            </p>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">GoPlus Security Coverage</span>
              <span className="font-mono tabular-nums font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                {infraOverview.goPlusPct}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0052FF] dark:bg-[#38BDF8]"
                style={{ width: `${infraOverview.goPlusPct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {infraOverview.goPlusChains} of {enrichedChains.length} indexed networks
            </p>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Cheapest Live Gas</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Transfer USD</span>
            </div>
            {infraOverview.liveGasEntries.length > 0 ? (
              <div className="space-y-1">
                {infraOverview.liveGasEntries.slice(0, 4).map((g) => (
                  <div key={g.chainKey} className="flex items-center gap-2 text-[11px]">
                    <span className="w-16 truncate text-slate-700 dark:text-slate-300">{g.name}</span>
                    <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-teal-500 dark:bg-[#14B8A6]"
                        style={{
                          width: `${Math.max(4, Math.round((g.transferUsd / infraOverview.maxTransferUsd) * 100))}%`,
                        }}
                      />
                    </div>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      ${g.transferUsd < 0.01 ? g.transferUsd.toFixed(4) : g.transferUsd.toFixed(3)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Syncing live gas feed...</p>
            )}
          </div>
        </div>
      </section>

      {/* ============================================================
          WORKSPACE 1: ALL WALLETS DIRECTORY
          ============================================================ */}
      {workspace === 'wallets' && (
        <div className="space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={walletSearch}
                onChange={(e) => setWalletSearch(e.target.value)}
                placeholder="Search wallet, chain (Solana, Base, TON), hardware, MPC..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  'All',
                  'Browser & Multi-Chain',
                  'Hardware Cold Storage',
                  'Smart & Multisig',
                  'Ecosystem Native',
                ] as const
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setWalletCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    walletCategory === cat
                      ? 'bg-[#0052FF] text-white'
                      : 'bg-slate-50 dark:bg-[#070B12] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF]'
                  }`}
                >
                  {cat}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setOpenSourceOnly((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  openSourceOnly
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-50 dark:bg-[#070B12] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#1E293B]'
                }`}
              >
                Open Source Only
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
            <span>
              Showing <strong className="text-slate-900 dark:text-white font-mono">{filteredWallets.length}</strong> verified Web3 wallet profiles
            </span>
            <span>Always verify URLs before installing extensions or signing transactions</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredWallets.map((w) => (
              <article
                key={w.id}
                className="flex flex-col justify-between p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF]/60 transition-colors shadow-sm dark:shadow-none"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {w.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {w.category} · {w.custodyModel}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        w.openSource === 'Open Source'
                          ? 'text-emerald-600 dark:text-[#10B981]'
                          : w.openSource === 'Partial / Audits'
                          ? 'text-[#0052FF] dark:text-[#38BDF8]'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {w.openSource}
                    </span>
                  </div>

                  <p className="text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                    {w.summary}
                  </p>

                  <div className="pt-2 border-t border-slate-100 dark:border-[#1E293B] space-y-1.5 text-xs">
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">Security &amp; Features: </span>
                      <span className="text-slate-600 dark:text-slate-400">{w.highlights}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">Ecosystems: </span>
                      <span className="text-slate-600 dark:text-slate-400">{w.supportedChains.join(' · ')}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">Platforms: </span>
                      <span className="text-slate-600 dark:text-slate-400">{w.platforms}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1E293B] flex flex-wrap items-center gap-2">
                  <a
                    href={w.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-[#0044D4] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <span>Official Site</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={w.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                  <a
                    href={w.securityUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-emerald-500 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-[#10B981]" />
                    <span>Security</span>
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* ============================================================
          WORKSPACE 2: ALL BLOCKCHAINS DIRECTORY (30 NETWORKS)
          ============================================================ */}
      {workspace === 'blockchains' && (
        <div className="space-y-5">
          {/* Live Alchemy Multi-Chain & Helius Solana RPC Infrastructure Status */}
          <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
            <div className="p-4 border-b border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Alchemy &amp; Helius Live RPC Node Infrastructure Telemetry
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Real-time service status across Alchemy (Ethereum, Base, Arbitrum, Optimism) and Helius (Solana RPC &amp; Enhanced Webhooks).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadInfraTelemetry()}
                disabled={infraLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${infraLoading ? 'animate-spin' : ''}`} />
                <span>Refresh RPC Health</span>
              </button>
            </div>

            {infraStatus.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-[#1E293B]">
                {infraStatus.map((rep) => {
                  const isHealthy = rep.overallIndicator === 'none' || /operational/i.test(rep.description);
                  const portalUrl =
                    rep.provider === 'Alchemy' ? 'https://www.alchemy.com' : 'https://www.helius.dev';
                  return (
                    <div key={rep.provider} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {rep.provider} RPC Infrastructure
                            </span>
                            <span
                              className={`text-xs font-semibold ${
                                isHealthy
                                  ? 'text-teal-600 dark:text-[#14B8A6]'
                                  : 'text-amber-600 dark:text-[#F59E0B]'
                              }`}
                            >
                              {rep.description}
                            </span>
                          </div>
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                            Updated {formatTimeAgo(rep.updatedAt)}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-xs">
                          <a
                            href={portalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] font-medium hover:underline"
                          >
                            <span>Portal</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </a>
                          <a
                            href={rep.statusPageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          >
                            <span>Status</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </a>
                        </div>
                      </div>

                      {rep.components.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {rep.components.slice(0, 4).map((comp) => (
                            <div
                              key={comp.name}
                              className="p-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]"
                            >
                              <div className="text-xs text-slate-700 dark:text-slate-300 font-medium truncate">
                                {comp.name}
                              </div>
                              <div
                                className={`text-xs font-mono mt-0.5 capitalize ${
                                  comp.status === 'operational'
                                    ? 'text-teal-600 dark:text-[#14B8A6]'
                                    : 'text-amber-600 dark:text-[#F59E0B]'
                                }`}
                              >
                                {comp.status.replace(/_/g, ' ')}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
                {infraLoading
                  ? 'Polling Alchemy and Helius keyless status APIs...'
                  : 'Live RPC status unavailable right now. Click Refresh RPC Health to retry.'}
              </div>
            )}
          </section>

          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={chainSearch}
                onChange={(e) => setChainSearch(e.target.value)}
                placeholder="Search chain (Base, Solana, Sui), VM, or EVM Chain ID..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  'All',
                  'Layer-1',
                  'Layer-2 Optimistic',
                  'Layer-2 ZK',
                  'Modular & AppChain',
                ] as const
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setChainCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    chainCategory === cat
                      ? 'bg-[#0052FF] text-white'
                      : 'bg-slate-50 dark:bg-[#070B12] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF]'
                  }`}
                >
                  {cat}
                </button>
              ))}

              <select
                value={chainSort}
                onChange={(e) => setChainSort(e.target.value as 'tvl' | 'alpha' | 'chainId')}
                className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="tvl">Sort: Live TVL (High-Low)</option>
                <option value="alpha">Sort: Name (A-Z)</option>
                <option value="chainId">Sort: EVM Chain ID</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
            <span>
              Showing <strong className="text-slate-900 dark:text-white font-mono">{filteredChains.length}</strong> of {SPECIFIC_CHAIN_LIST.length} active blockchain ecosystems
            </span>
            <span>TVL data synchronized live from DefiLlama · Copy RPCs in 1 click</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredChains.map((c) => {
              const isRpcCopied = copiedRpcKey === c.key;
              return (
                <article
                  key={c.key}
                  className="flex flex-col justify-between p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF]/60 transition-colors shadow-sm dark:shadow-none"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {c.name}{' '}
                          <span className="font-mono text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                            {c.nativeSymbol}
                          </span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {c.category} · {c.vm}
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                        {c.evmChainId ? `ID ${c.evmChainId}` : 'Non-EVM'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">Live TVL</div>
                        <div className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                          {c.tvlUsd > 0 ? formatUsd(c.tvlUsd, true) : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">Block Time</div>
                        <div className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                          {c.blockTime}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">Est. Gas</div>
                        <div className="text-xs font-bold font-mono tabular-nums text-emerald-600 dark:text-[#10B981] mt-0.5">
                          {c.gasEntry
                            ? c.gasEntry.transferUsd < 0.01
                              ? `$${c.gasEntry.transferUsd.toFixed(4)}`
                              : formatUsd(c.gasEntry.transferUsd)
                            : c.goPlusSupported
                            ? 'Scanner Ready'
                            : 'Explorer Live'}
                        </div>
                      </div>
                    </div>

                    <p className="text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                      {c.summary}
                    </p>

                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">Consensus: </span>
                      {c.consensus}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#1E293B] flex flex-wrap items-center gap-2">
                    <a
                      href={c.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-[#0044D4] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      <span>Official</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                    {c.explorerUrl && (
                      <a
                        href={c.explorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                      >
                        <span>Explorer</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </a>
                    )}
                    <a
                      href={c.docsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                    >
                      <span>Docs</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                    {c.rpcUrl && (
                      <button
                        type="button"
                        onClick={() => handleCopyRpc(c.key, c.rpcUrl!)}
                        title={c.rpcUrl}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-emerald-500 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                      >
                        {isRpcCopied ? (
                          <Check className="w-3 h-3 text-[#10B981]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{isRpcCopied ? 'RPC Copied' : 'Copy RPC'}</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================================
          WORKSPACE 3: 6 QUANT, GAS & VALIDATOR CALCULATORS
          ============================================================ */}
      {workspace === 'calculators' && (
        <div className="space-y-6">
          {/* 6 Tool Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] self-start shadow-sm dark:shadow-none">
            {(
              [
                { id: 'tokenomics', label: '1. Tokenomics & Dilution' },
                { id: 'rank', label: '2. MCap / Rank Comparator' },
                { id: 'gas', label: '3. Multi-Chain Gas' },
                { id: 'il_apy', label: '4. IL & APY Modeler' },
                { id: 'roi_position', label: '5. Position & ROI' },
                { id: 'checksum', label: '6. EVM & Solana Validator' },
                { id: 'dca_sim', label: '7. DCA & Target Simulator' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* TOOL 1: TOKENOMICS & VESTING DILUTION */}
          {activeTab === 'tokenomics' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Layers className="w-4 h-4 text-[#0052FF]" />
                  <span>Supply &amp; Unlock Dilution Inputs</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Current Price (USD)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={tokPrice}
                      onChange={(e) => setTokPrice(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Locked Supply Unlocking in 12m (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={unlockNext12mPct}
                      onChange={(e) => setUnlockNext12mPct(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Circulating Supply
                    </label>
                    <input
                      type="number"
                      value={circSupply}
                      onChange={(e) => setCircSupply(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Total / Max Supply
                    </label>
                    <input
                      type="number"
                      value={totalSupply}
                      onChange={(e) => setTotalSupply(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </section>

              <section className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] grid grid-cols-2 gap-3 content-start shadow-sm dark:shadow-none">
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Market Cap</div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatUsd(tokenomicsResult.mcap, true)}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Fully Diluted (FDV)</div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                    {formatUsd(tokenomicsResult.fdv, true)}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Circulating Float</div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-[#10B981]">
                    {tokenomicsResult.floatPct.toFixed(1)}%
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <div className="text-xs text-slate-500 dark:text-slate-400">12m Supply Inflation</div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-amber-600 dark:text-[#F59E0B]">
                    +{tokenomicsResult.supplyInflationPct.toFixed(1)}%
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-500">
                    +{formatCompactNumber(tokenomicsResult.newTokens12m)} tokens
                  </div>
                </div>
                <div className="col-span-2 p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Implied Price if Market Cap Stays Constant After 12m Unlocks
                  </div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    ${tokenomicsResult.dilutedPriceSameMcap.toFixed(4)}
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* TOOL 2: MARKET CAP VS FDV & PRICE-IF-RANK COMPARATOR */}
          {activeTab === 'rank' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Scale className="w-4 h-4 text-[#0052FF]" />
                  <span>Benchmark Valuation Comparator</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Asset Name
                    </label>
                    <input
                      type="text"
                      value={myTokenName}
                      onChange={(e) => setMyTokenName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Target Benchmark Market Cap
                    </label>
                    <select
                      value={benchmarkPreset}
                      onChange={(e) => setBenchmarkPreset(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white"
                    >
                      <option value="1000000000">$1B Mid-Cap Benchmark</option>
                      <option value="5000000000">$5B Top-25 DeFi Benchmark</option>
                      <option value="20000000000">$20B Top-10 L1/L2 Benchmark</option>
                      <option value="90000000000">$90B Solana Tier</option>
                      <option value="400000000000">$400B Ethereum Tier</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Current Token Price ($)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={myTokenPrice}
                      onChange={(e) => setMyTokenPrice(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Circulating Supply
                    </label>
                    <input
                      type="number"
                      value={myTokenCirc}
                      onChange={(e) => setMyTokenCirc(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </section>

              <section className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-4 shadow-sm dark:shadow-none">
                <div className="space-y-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    If {myTokenName} reaches {formatUsd(Number(benchmarkPreset) || 0, true)} Market Cap:
                  </div>
                  <div className="text-3xl font-bold font-mono tabular-nums text-emerald-600 dark:text-[#10B981]">
                    ${rankResult.impliedPrice.toFixed(4)}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                    Implied Upside / Multiple: {rankResult.multiple.toFixed(2)}x (Current Cap:{' '}
                    {formatUsd(rankResult.currentCap, true)})
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Note: Pure market-cap parity ignores future token emissions, FDV unlocks, and liquidity depth. Pair with Tool 1 (Vesting Dilution).
                </p>
              </section>
            </div>
          )}

          {/* TOOL 3: MULTI-CHAIN GAS COST COMPARATOR */}
          {activeTab === 'gas' && (
            <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Fuel className="w-4 h-4 text-[#0052FF]" />
                  <span>Live Multi-Chain Gas Cost Comparator</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={gasUnits}
                    onChange={(e) => setGasUnits(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-slate-900 dark:text-white"
                  >
                    <option value="21000">Native Transfer (21,000 gas)</option>
                    <option value="65000">ERC-20 Transfer (65,000 gas)</option>
                    <option value="150000">DEX Swap (150,000 gas)</option>
                    <option value="350000">LP / Contract Mint (350,000 gas)</option>
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={txCountPerMonth}
                    onChange={(e) => setTxCountPerMonth(e.target.value)}
                    className="w-24 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-slate-900 dark:text-white"
                    title="Monthly transaction count"
                  />
                  <span className="text-slate-500 dark:text-slate-400">txs / mo</span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3">Network</th>
                      <th className="py-2.5 px-3 text-right">Gas Price (Gwei)</th>
                      <th className="py-2.5 px-3 text-right">Est. Single Tx Cost</th>
                      <th className="py-2.5 px-3 text-right">Monthly Cost ({txCountPerMonth} txs)</th>
                      <th className="py-2.5 px-3 text-right">Feed Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B]">
                    {gasComparisons.map((row) => (
                      <tr key={row.chainKey}>
                        <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                          {row.name} ({row.nativeSymbol})
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {row.gwei < 1 ? row.gwei.toFixed(3) : row.gwei.toFixed(1)} Gwei
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-emerald-600 dark:text-[#10B981]">
                          {row.singleTxUsd < 0.01
                            ? `$${row.singleTxUsd.toFixed(5)}`
                            : formatUsd(row.singleTxUsd)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatUsd(row.monthlyUsd)}
                        </td>
                        <td className="py-3 px-3 text-right text-xs font-semibold">
                          <span
                            className={
                              row.isLive
                                ? 'text-emerald-600 dark:text-[#10B981]'
                                : 'text-slate-500'
                            }
                          >
                            {row.isLive ? 'Live RPC' : 'Reference'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TOOL 4: IMPERMANENT LOSS & APY COMPOUNDING */}
          {activeTab === 'il_apy' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Calculator className="w-4 h-4 text-[#0052FF]" />
                  <span>DeFi APY Compound Calculator</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Principal (USD)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={principalUsd}
                      onChange={(e) => setPrincipalUsd(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Nominal APR (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={aprPct}
                      onChange={(e) => setAprPct(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Compound Frequency
                    </label>
                    <select
                      value={compoundsPerYear}
                      onChange={(e) => setCompoundsPerYear(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white"
                    >
                      <option value="365">Daily (365/yr)</option>
                      <option value="52">Weekly (52/yr)</option>
                      <option value="12">Monthly (12/yr)</option>
                      <option value="1">Yearly (1/yr)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Horizon (Months)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={monthsDuration}
                      onChange={(e) => setMonthsDuration(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Final Value</div>
                    <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatUsd(apyResult.finalVal)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Net Yield</div>
                    <div className="mt-1 text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-[#10B981]">
                      +{formatUsd(apyResult.earned)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Effective APY</div>
                    <div className="mt-1 text-base font-bold font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                      {apyResult.effectiveApy.toFixed(2)}%
                    </div>
                  </div>
                </div>
              </section>

              <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Wrench className="w-4 h-4 text-[#F59E0B]" />
                  <span>50/50 Liquidity Pool Impermanent Loss</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Token A Price Change (%)
                    </label>
                    <input
                      type="number"
                      value={tokenAChangePct}
                      onChange={(e) => setTokenAChangePct(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Token B Price Change (%)
                    </label>
                    <input
                      type="number"
                      value={tokenBChangePct}
                      onChange={(e) => setTokenBChangePct(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">IL Divergence</div>
                    <div className="mt-1 text-base font-bold font-mono tabular-nums text-amber-600 dark:text-[#F59E0B]">
                      -{ilResult.ilPercent.toFixed(2)}%
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Hold Value</div>
                    <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatUsd(ilResult.holdValue)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">LP Position</div>
                    <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {formatUsd(ilResult.lpValue)}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Net divergence vs holding spot:{' '}
                  <strong className="font-mono text-rose-600 dark:text-[#EF4444]">
                    -{formatUsd(ilResult.lossUsd)}
                  </strong>{' '}
                  (before swap fee APR offset).
                </p>
              </section>
            </div>
          )}

          {/* TOOL 5: POSITION ROI & RISK LIQUIDATION ESTIMATOR */}
          {activeTab === 'roi_position' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <TrendingUp className="w-4 h-4 text-[#0052FF]" />
                  <span>Spot Trade ROI &amp; Break-Even</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Invested (USD)
                    </label>
                    <input
                      type="number"
                      value={investUsd}
                      onChange={(e) => setInvestUsd(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Fee Each Side (%)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      value={tradeFeePct}
                      onChange={(e) => setTradeFeePct(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Entry Price ($)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={entryPrice}
                      onChange={(e) => setEntryPrice(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Exit Price ($)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={exitPrice}
                      onChange={(e) => setExitPrice(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Net Profit</div>
                    <div className="font-mono tabular-nums font-bold text-emerald-600 dark:text-[#10B981]">
                      {formatUsd(roiResult.netProfit)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">ROI</div>
                    <div className="font-mono tabular-nums font-bold text-[#0052FF] dark:text-[#38BDF8]">
                      {roiResult.roiPct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Break-Even</div>
                    <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                      ${roiResult.breakEvenPrice.toFixed(4)}
                    </div>
                  </div>
                </div>
              </section>

              <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Risk Sizing &amp; Liquidation
                  </h3>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      {(['ETH', 'SOL', 'BNB'] as const).map((sym) =>
                        livePrices[sym] ? (
                          <button
                            key={sym}
                            type="button"
                            onClick={() => handleLoadLivePriceForPosition(sym)}
                            className="px-2 py-1 rounded bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-mono text-slate-600 dark:text-slate-300"
                          >
                            Load {sym}
                          </button>
                        ) : null
                      )}
                    </div>
                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                      {(['long', 'short'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSide(s)}
                          className={`px-3 py-1 rounded text-xs font-semibold uppercase ${
                            side === s
                              ? s === 'long'
                                ? 'bg-[#10B981] text-white'
                                : 'bg-[#EF4444] text-white'
                              : 'text-slate-500'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Capital ($)</label>
                    <input
                      type="number"
                      value={accountSize}
                      onChange={(e) => setAccountSize(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Max Risk (%)</label>
                    <input
                      type="number"
                      step="0.25"
                      value={riskPerTradePct}
                      onChange={(e) => setRiskPerTradePct(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Leverage (x)</label>
                    <input
                      type="number"
                      min="1"
                      value={leverage}
                      onChange={(e) => setLeverage(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Entry ($)</label>
                    <input
                      type="number"
                      value={posEntry}
                      onChange={(e) => setPosEntry(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Stop ($)</label>
                    <input
                      type="number"
                      value={posStop}
                      onChange={(e) => setPosStop(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Target ($)</label>
                    <input
                      type="number"
                      value={posTarget}
                      onChange={(e) => setPosTarget(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-slate-500">Position Size</div>
                    <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-white mt-0.5">
                      {formatUsd(positionResult.positionNotional)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-slate-500">R:R Ratio</div>
                    <div className="font-mono tabular-nums font-bold text-emerald-600 dark:text-[#10B981] mt-0.5">
                      1 : {positionResult.rrRatio.toFixed(2)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-rose-50 dark:bg-[#070B12] border border-rose-200 dark:border-[#EF4444]/40">
                    <div className="text-slate-500">Est. Liq Price</div>
                    <div className="font-mono tabular-nums font-bold text-rose-600 dark:text-[#EF4444] mt-0.5">
                      ${positionResult.liqPrice.toFixed(2)}
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* TOOL 6: EVM EIP-55 CHECKSUM & SOLANA BASE58 VALIDATOR */}
          {activeTab === 'checksum' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  EVM EIP-55 &amp; Solana Base58 Validator
                </h3>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1.5">
                    EVM Address (0x + 40 hex chars)
                  </label>
                  <input
                    type="text"
                    value={singleAddr}
                    onChange={(e) => setSingleAddr(e.target.value)}
                    placeholder="0x..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                  />
                </div>

                {singleInspection.isValidSyntax ? (
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2 text-xs">
                    <div className="flex items-center gap-2 font-semibold">
                      {singleInspection.isChecksumValid ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                          <span className="text-emerald-600 dark:text-[#10B981]">
                            Valid EIP-55 Mixed-Case Checksum
                          </span>
                        </>
                      ) : singleInspection.isAllLowerOrUpper ? (
                        <>
                          <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
                          <span className="text-amber-600 dark:text-[#F59E0B]">
                            Valid Hex · Unchecksummed
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-4 h-4 text-[#EF4444]" />
                          <span className="text-rose-600 dark:text-[#EF4444]">
                            Invalid Mixed-Case Checksum
                          </span>
                        </>
                      )}
                    </div>
                    <div className="p-2 rounded bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] font-mono text-[#0052FF] dark:text-[#38BDF8] break-all">
                      {singleInspection.checksummed}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-rose-50 dark:bg-[#EF4444]/10 border border-rose-200 dark:border-[#EF4444]/30 text-xs text-rose-700 dark:text-red-300">
                    Invalid EVM address syntax.
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 dark:border-[#1E293B] space-y-2">
                  <label className="block text-xs text-slate-600 dark:text-slate-300">
                    Solana Base58 Address Validator
                  </label>
                  <input
                    type="text"
                    value={solanaAddr}
                    onChange={(e) => setSolanaAddr(e.target.value)}
                    placeholder="Base58 Solana pubkey or mint..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                  />
                  <div className="text-xs font-medium">
                    {solanaValid ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-[#10B981]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Valid Base58 Solana Public Key / SPL Mint
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-[#EF4444]">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Invalid Base58 Solana Syntax
                      </span>
                    )}
                  </div>
                </div>
              </section>

              <section className="lg:col-span-7 p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Batch EVM Address Validator &amp; Formatter
                  </h3>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    {(['lines', 'csv', 'json'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setBatchFormat(fmt)}
                        className={`px-2.5 py-1 rounded text-xs font-mono uppercase ${
                          batchFormat === fmt
                            ? 'bg-[#0052FF] text-white'
                            : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={4}
                  value={batchInput}
                  onChange={(e) => setBatchInput(e.target.value)}
                  placeholder="Paste multiple 0x addresses separated by newlines, spaces, or commas..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />

                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Valid:{' '}
                    <strong className="text-emerald-600 dark:text-[#10B981] font-mono">
                      {validChecksumList.length}
                    </strong>{' '}
                    · Invalid:{' '}
                    <strong className="text-rose-600 dark:text-[#EF4444] font-mono">
                      {batchResults.length - validChecksumList.length}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={copyBatchOutput}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-white"
                  >
                    {copiedChecksum ? (
                      <Check className="w-3.5 h-3.5 text-[#10B981]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedChecksum ? 'Copied' : 'Copy Valid Checksums'}</span>
                  </button>
                </div>

                <pre className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-xs text-[#0052FF] dark:text-[#38BDF8] overflow-x-auto max-h-40">
                  {formattedBatchOutput || '// No valid EVM addresses found'}
                </pre>
              </section>
            </div>
          )}

          {/* TOOL 7: LIVE DCA & TARGET RETURN SIMULATOR */}
          {activeTab === 'dca_sim' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Live DCA &amp; Target Simulator
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                    Spot {formatUsd(dcaResult.spotPrice)}
                  </span>
                </div>

                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1.5">
                    Asset
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {(['BTC', 'ETH', 'SOL', 'BNB', 'AVAX', 'LINK', 'XRP'] as const).map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => setDcaAsset(sym)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold transition-colors ${
                          dcaAsset === sym
                            ? 'bg-[#0052FF] border-[#0052FF] text-white'
                            : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-[#0052FF]'
                        }`}
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Buy Amount (USD)
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={dcaAmount}
                      onChange={(e) => setDcaAmount(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Frequency
                    </label>
                    <select
                      value={dcaFreq}
                      onChange={(e) => setDcaFreq(e.target.value as 'daily' | 'weekly' | 'monthly')}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Duration (Months)
                    </label>
                    <div className="flex gap-1.5">
                      {[3, 6, 12, 24].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setDcaMonths(m)}
                          className={`flex-1 py-1.5 rounded-lg border text-xs font-mono font-semibold ${
                            dcaMonths === m
                              ? 'bg-[#0052FF] border-[#0052FF] text-white'
                              : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {m}m
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Target Exit Multiple (x)
                    </label>
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={dcaTargetMult}
                      onChange={(e) => setDcaTargetMult(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <span className="text-slate-500">Scenario presets:</span>
                  {[
                    { label: 'Bear (0.7x)', val: '0.7' },
                    { label: 'Flat (1.0x)', val: '1' },
                    { label: 'Bull (2.0x)', val: '2' },
                    { label: 'Cycle (3.5x)', val: '3.5' },
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => setDcaTargetMult(p.val)}
                      className="px-2 py-0.5 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-slate-700 dark:text-slate-200"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="lg:col-span-7 p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Projected Accumulation Plan ({dcaResult.buysCount} {dcaFreq} buys)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Linear path simulation from {formatUsd(dcaResult.spotPrice)} to {formatUsd(dcaResult.targetPrice)}. Educational model only — not financial advice.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const txt = `Qryntex DCA Plan — ${dcaAsset}\n$${dcaAmount} ${dcaFreq} for ${dcaMonths} months (${dcaResult.buysCount} buys)\nInvested: ${formatUsd(dcaResult.totalInvested)} · Avg Cost: ${formatUsd(dcaResult.avgCost)}\nTarget: ${formatUsd(dcaResult.targetPrice)} (${dcaTargetMult}x) → Projected Value: ${formatUsd(dcaResult.projectedValue)} (${dcaResult.roiPct >= 0 ? '+' : ''}${dcaResult.roiPct.toFixed(1)}%)`;
                        navigator.clipboard.writeText(txt);
                        setDcaCopied(true);
                        window.setTimeout(() => setDcaCopied(false), 1800);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200"
                    >
                      {dcaCopied ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{dcaCopied ? 'Copied' : 'Copy Plan'}</span>
                    </button>
                    {onAskIntelligence && (
                      <button
                        type="button"
                        onClick={() =>
                          onAskIntelligence(
                            `Stress-test this DCA plan for ${dcaAsset}: $${dcaAmount} ${dcaFreq} for ${dcaMonths} months (total ${formatUsd(dcaResult.totalInvested)}), targeting ${formatUsd(dcaResult.targetPrice)} (${dcaTargetMult}x from live spot ${formatUsd(dcaResult.spotPrice)}). Compare drawdown risk, volatility, and key catalysts.`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>AI Stress-Test</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-[11px] text-slate-500">Total Invested</div>
                    <div className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {formatUsd(dcaResult.totalInvested)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-[11px] text-slate-500">Projected Value</div>
                    <div className="font-mono text-base font-bold tabular-nums text-[#0052FF] dark:text-[#38BDF8] mt-0.5">
                      {formatUsd(dcaResult.projectedValue)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-[11px] text-slate-500">Projected P&amp;L</div>
                    <div
                      className={`font-mono text-base font-bold tabular-nums mt-0.5 ${
                        dcaResult.pnlUsd >= 0
                          ? 'text-emerald-600 dark:text-[#10B981]'
                          : 'text-rose-600 dark:text-[#EF4444]'
                      }`}
                    >
                      {dcaResult.pnlUsd >= 0 ? '+' : ''}
                      {formatUsd(dcaResult.pnlUsd)}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {dcaResult.roiPct >= 0 ? '+' : ''}
                      {dcaResult.roiPct.toFixed(1)}% ROI
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-[11px] text-slate-500">Avg Entry / Units</div>
                    <div className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {formatUsd(dcaResult.avgCost)}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {dcaResult.totalUnits.toFixed(dcaResult.totalUnits >= 10 ? 2 : 4)} {dcaAsset}
                    </div>
                  </div>
                </div>

                {/* Principal vs Projected Gain Bar */}
                {dcaResult.totalInvested > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                      <span>Capital Composition</span>
                      <span className="font-mono tabular-nums">
                        {dcaResult.pnlUsd >= 0
                          ? `Principal ${((dcaResult.totalInvested / Math.max(dcaResult.projectedValue, 1)) * 100).toFixed(0)}% · Gain ${((dcaResult.pnlUsd / Math.max(dcaResult.projectedValue, 1)) * 100).toFixed(0)}%`
                          : `Remaining Value ${((dcaResult.projectedValue / Math.max(dcaResult.totalInvested, 1)) * 100).toFixed(0)}%`}
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-[#1E293B]">
                      {dcaResult.pnlUsd >= 0 ? (
                        <>
                          <div
                            className="h-full bg-[#0052FF]"
                            style={{
                              width: `${(dcaResult.totalInvested / Math.max(dcaResult.projectedValue, 1)) * 100}%`,
                            }}
                          />
                          <div
                            className="h-full bg-[#10B981]"
                            style={{
                              width: `${(dcaResult.pnlUsd / Math.max(dcaResult.projectedValue, 1)) * 100}%`,
                            }}
                          />
                        </>
                      ) : (
                        <div
                          className="h-full bg-[#EF4444]"
                          style={{
                            width: `${Math.min(100, (dcaResult.projectedValue / Math.max(dcaResult.totalInvested, 1)) * 100)}%`,
                          }}
                        />
                      )}
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
