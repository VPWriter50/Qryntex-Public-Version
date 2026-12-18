import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Fuel,
  Layers,
  Scale,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import type { GasMatrixEntry } from '../../types';
import { formatCompactNumber, formatUsd, isValidSolanaAddress } from '../../utils/format';
import { getModuleProvenance } from '../../services/api';
import { inspectEvmAddress } from '../../utils/keccak256';
import { DataProvenanceBadge } from '../DataProvenanceBadge';

interface DeveloperToolsProps {
  livePrices: Record<string, number>;
  gasMatrix?: GasMatrixEntry[];
}

type ToolTab =
  | 'tokenomics'
  | 'rank'
  | 'gas'
  | 'il_apy'
  | 'roi_position'
  | 'checksum';

export const DeveloperTools: React.FC<DeveloperToolsProps> = ({
  livePrices,
  gasMatrix = [],
}) => {
  const [activeTab, setActiveTab] = useState<ToolTab>('tokenomics');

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
  const [posEntry, setPosEntry] = useState('3400');
  const [posStop, setPosStop] = useState('3230');
  const [posTarget, setPosTarget] = useState('3910');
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

  // 6. EVM EIP-55 Checksum & Solana Base58 Validator + Unit Converter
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

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Crypto, Tokenomics &amp; Multi-Chain Developer Tools (6 Calculators)
          </h2>
          <DataProvenanceBadge
            provenance={getModuleProvenance(['src-coingecko-prices', 'src-ethereum-rpcs'], 'Live Prices & Gas RPCs')}
            compact
          />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          100% client-side financial modeling: Tokenomics &amp; Vesting Dilution, Market Cap/FDV Comparator, Multi-Chain Gas Benchmark, IL/APY, Position Risk, and EIP-55/Solana Validators.
        </p>
      </div>

      {/* 6 Tool Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] self-start shadow-sm dark:shadow-none">
        {(
          [
            { id: 'tokenomics', label: '1. Tokenomics & Dilution' },
            { id: 'rank', label: '2. MCap / Rank Comparator' },
            { id: 'gas', label: '3. Multi-Chain Gas' },
            { id: 'il_apy', label: '4. IL & APY Modeler' },
            { id: 'roi_position', label: '5. Position & ROI' },
            { id: 'checksum', label: '6. EVM & Solana Validator' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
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
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-sm text-slate-900 dark:text-white"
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
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-sm text-slate-900 dark:text-white"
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
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-sm text-slate-900 dark:text-white"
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
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </section>

          <section className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] grid grid-cols-2 gap-3 content-start shadow-sm dark:shadow-none">
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Market Cap</div>
              <div className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white">
                {formatUsd(tokenomicsResult.mcap, true)}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Fully Diluted (FDV)</div>
              <div className="mt-1 text-lg font-bold font-mono text-[#0052FF] dark:text-[#38BDF8]">
                {formatUsd(tokenomicsResult.fdv, true)}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Circulating Float</div>
              <div className="mt-1 text-lg font-bold font-mono text-emerald-600 dark:text-[#10B981]">
                {tokenomicsResult.floatPct.toFixed(1)}%
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">12m Supply Inflation</div>
              <div className="mt-1 text-lg font-bold font-mono text-amber-600 dark:text-[#F59E0B]">
                +{tokenomicsResult.supplyInflationPct.toFixed(1)}%
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                +{formatCompactNumber(tokenomicsResult.newTokens12m)} tokens
              </div>
            </div>
            <div className="col-span-2 p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Implied Price if Market Cap Stays Constant After 12m Unlocks
              </div>
              <div className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white">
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
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-sm text-slate-900 dark:text-white"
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
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </section>

          <section className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-4 shadow-sm dark:shadow-none">
            <div className="space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                If {myTokenName} reaches {formatUsd(Number(benchmarkPreset) || 0, true)} Market Cap:
              </div>
              <div className="text-3xl font-bold font-mono text-emerald-600 dark:text-[#10B981]">
                ${rankResult.impliedPrice.toFixed(4)}
              </div>
              <div className="text-xs font-mono text-[#0052FF] dark:text-[#38BDF8]">
                Implied Upside / Multiple: {rankResult.multiple.toFixed(2)}x (Current Cap:{' '}
                {formatUsd(rankResult.currentCap, true)})
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Note: Pure market-cap parity ignores future token emissions, FDV unlocks, and liquidity depth. Always pair with Tool 1 (Vesting Dilution).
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
                className="w-24 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-slate-900 dark:text-white"
                title="Monthly transaction count"
              />
              <span className="text-slate-500 dark:text-slate-400">txs / mo</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-slate-400">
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
                    <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                      {row.name} ({row.nativeSymbol})
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {row.gwei < 1 ? row.gwei.toFixed(3) : row.gwei.toFixed(1)} Gwei
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-600 dark:text-[#10B981]">
                      {row.singleTxUsd < 0.01
                        ? `$${row.singleTxUsd.toFixed(5)}`
                        : formatUsd(row.singleTxUsd)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-900 dark:text-white">
                      {formatUsd(row.monthlyUsd)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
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
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Final Value</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatUsd(apyResult.finalVal)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Net Yield</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-[#10B981]">
                  +{formatUsd(apyResult.earned)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Effective APY</div>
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
                <div className="text-[11px] text-slate-500 dark:text-slate-400">IL Divergence</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-amber-600 dark:text-[#F59E0B]">
                  -{ilResult.ilPercent.toFixed(2)}%
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Hold Value</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatUsd(ilResult.holdValue)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">LP Position</div>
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
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-sm text-slate-900 dark:text-white"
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
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-sm text-slate-900 dark:text-white"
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
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-sm text-slate-900 dark:text-white"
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
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Net Profit</div>
                <div className="font-mono font-bold text-emerald-600 dark:text-[#10B981]">
                  {formatUsd(roiResult.netProfit)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">ROI</div>
                <div className="font-mono font-bold text-[#0052FF] dark:text-[#38BDF8]">
                  {roiResult.roiPct.toFixed(1)}%
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Break-Even</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white">
                  ${roiResult.breakEvenPrice.toFixed(4)}
                </div>
              </div>
            </div>
          </section>

          <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Risk Sizing &amp; Liquidation
              </h3>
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
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Capital ($)</label>
                <input
                  type="number"
                  value={accountSize}
                  onChange={(e) => setAccountSize(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Max Risk (%)</label>
                <input
                  type="number"
                  step="0.25"
                  value={riskPerTradePct}
                  onChange={(e) => setRiskPerTradePct(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Leverage (x)</label>
                <input
                  type="number"
                  min="1"
                  value={leverage}
                  onChange={(e) => setLeverage(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Entry ($)</label>
                <input
                  type="number"
                  value={posEntry}
                  onChange={(e) => setPosEntry(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Stop ($)</label>
                <input
                  type="number"
                  value={posStop}
                  onChange={(e) => setPosStop(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Target ($)</label>
                <input
                  type="number"
                  value={posTarget}
                  onChange={(e) => setPosTarget(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-slate-500">Position Size</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                  {formatUsd(positionResult.positionNotional)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-slate-500">R:R Ratio</div>
                <div className="font-mono font-bold text-emerald-600 dark:text-[#10B981] mt-0.5">
                  1 : {positionResult.rrRatio.toFixed(2)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-[#070B12] border border-rose-200 dark:border-[#EF4444]/40">
                <div className="text-slate-500">Est. Liq Price</div>
                <div className="font-mono font-bold text-rose-600 dark:text-[#EF4444] mt-0.5">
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
    </div>
  );
};
