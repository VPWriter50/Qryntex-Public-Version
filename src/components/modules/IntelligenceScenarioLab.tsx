import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  FlaskConical,
  Gauge,
  RefreshCw,
  Scale,
  Trash2,
} from 'lucide-react';
import type { ChainTvlItem, CoinMarketItem, DefiProtocol, GlobalMarketStats } from '../../types';
import type { IntelligenceGraphSnapshot } from '../../services/intelligenceGraph';
import {
  clearIntelligenceMemory,
  loadIntelligenceMemory,
  resolveForecastOutcome,
  type ScenarioForecast,
} from '../../services/intelligenceMemory';
import {
  buildScenarioModel,
  computeQualityEvaluation,
  recordScenarioForecast,
} from '../../services/scenarioLab';
import {
  buildQuboAssets,
  computeQuantumKernelMatrix,
  solveQuboPortfolioSqa,
} from '../../services/quantumEngine';
import type { SignalEngineSnapshot } from '../../services/signalEngine';
import { formatUsd } from '../../utils/format';

interface IntelligenceScenarioLabProps {
  canonicalSourceTotal: number;
  graph: IntelligenceGraphSnapshot;
  signals: SignalEngineSnapshot;
  globalStats: GlobalMarketStats | null;
  chainTvls: ChainTvlItem[];
  coins: CoinMarketItem[];
  protocols: DefiProtocol[];
  onMemoryUpdated: () => void;
}

export const IntelligenceScenarioLab: React.FC<IntelligenceScenarioLabProps> = ({
  canonicalSourceTotal,
  graph,
  signals,
  globalStats,
  chainTvls,
  coins,
  protocols,
  onMemoryUpdated,
}) => {
  const [targetType, setTargetType] = useState<ScenarioForecast['targetType']>('market_regime');
  const [targetId, setTargetId] = useState<string>('');
  const [horizonDays, setHorizonDays] = useState<7 | 30 | 90>(30);
  const [outcomeInputs, setOutcomeInputs] = useState<Record<string, string>>({});

  // Multi-Factor Risk Basket controls (powered internally by our private optimization engine)
  const [basketSizeK, setBasketSizeK] = useState<number>(3);
  const [riskLambda, setRiskLambda] = useState<number>(1.2);
  const [optSeed, setOptSeed] = useState<number>(20261224);

  const mem = loadIntelligenceMemory();

  const scenario = useMemo(
    () =>
      buildScenarioModel({
        targetType,
        targetId,
        horizonDays,
        globalStats,
        chainTvls,
        protocols,
        signals,
      }),
    [targetType, targetId, horizonDays, globalStats, chainTvls, protocols, signals]
  );

  const quality = useMemo(
    () => computeQualityEvaluation(canonicalSourceTotal, graph),
    [canonicalSourceTotal, graph, mem.updatedAt]
  );

  const candidates = useMemo(() => buildQuboAssets(coins, protocols, 8), [coins, protocols]);

  const basketResult = useMemo(() => {
    if (candidates.length < 2) return null;
    return solveQuboPortfolioSqa({
      assets: candidates,
      cardinalityK: Math.min(basketSizeK, candidates.length),
      riskAversionLambda: riskLambda,
      trotterReplicas: 10,
      sweeps: 90,
      seed: optSeed,
    });
  }, [candidates, basketSizeK, riskLambda, optSeed]);

  const similarityMatrix = useMemo(
    () => (basketResult ? computeQuantumKernelMatrix(basketResult.assets) : null),
    [basketResult]
  );

  const handleSaveForecast = () => {
    recordScenarioForecast(scenario);
    onMemoryUpdated();
  };

  const handleResolveOutcome = (fc: ScenarioForecast) => {
    const raw = Number(outcomeInputs[fc.id]);
    if (!Number.isFinite(raw) || raw < 0) return;
    resolveForecastOutcome(fc.id, raw);
    setOutcomeInputs((prev) => ({ ...prev, [fc.id]: '' }));
    onMemoryUpdated();
  };

  const handleClearMemory = () => {
    clearIntelligenceMemory();
    onMemoryUpdated();
  };

  // Convergence SVG path for multi-factor optimizer
  const trace = basketResult?.annealingTrace ?? [];
  const allEnergies = trace.flatMap((t) => [t.bestEnergy, t.meanEnergy]);
  if (basketResult) allEnergies.push(basketResult.exactGroundEnergy);
  const eMin = allEnergies.length > 0 ? Math.min(...allEnergies) : 0;
  const eMax = allEnergies.length > 0 ? Math.max(...allEnergies) : 1;
  const eRange = Math.max(1e-4, eMax - eMin);
  const toX = (idx: number) => (trace.length > 1 ? 20 + (idx / (trace.length - 1)) * 280 : 160);
  const toY = (val: number) => 92 - ((val - eMin) / eRange) * 76;

  return (
    <div className="space-y-5">
      {/* Transparent Scenario Lab */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
              <FlaskConical className="w-4 h-4" />
              <span>Predictive Research &amp; Transparent Scenario Lab</span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              Range-Based Structural Scenarios ({scenario.analogStatus})
            </h2>
          </div>
          <button
            type="button"
            onClick={handleSaveForecast}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0052FF] hover:bg-[#0043D1] text-white text-xs font-semibold shrink-0"
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Record Hypothesis to Memory</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={targetType}
            onChange={(e) => {
              setTargetType(e.target.value as ScenarioForecast['targetType']);
              setTargetId('');
            }}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
          >
            <option value="market_regime">Total Crypto Market Cap</option>
            <option value="ecosystem_tvl">Blockchain Ecosystem TVL</option>
            <option value="protocol_tvl">Protocol TVL</option>
          </select>

          {targetType === 'ecosystem_tvl' ? (
            <select
              value={targetId || chainTvls[0]?.name || ''}
              onChange={(e) => setTargetId(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
            >
              {chainTvls.slice(0, 20).map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({formatUsd(c.tvl, true)})
                </option>
              ))}
            </select>
          ) : targetType === 'protocol_tvl' ? (
            <select
              value={targetId || protocols[0]?.slug || protocols[0]?.name || ''}
              onChange={(e) => setTargetId(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
            >
              {protocols.slice(0, 25).map((p) => (
                <option key={p.slug || p.name} value={p.slug || p.name}>
                  {p.name} ({formatUsd(p.tvl, true)})
                </option>
              ))}
            </select>
          ) : (
            <div className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50/50 dark:bg-[#0B1220]/50 text-slate-500">
              Global Baseline: {formatUsd(scenario.baselineValue, true)}
            </div>
          )}

          <select
            value={horizonDays}
            onChange={(e) => setHorizonDays(Number(e.target.value) as 7 | 30 | 90)}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
          >
            <option value={7}>7-Day Horizon</option>
            <option value={30}>30-Day Horizon</option>
            <option value={90}>90-Day Horizon</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-red-500/30 bg-red-50/50 dark:bg-red-950/20 p-4">
            <div className="text-[11px] font-bold uppercase text-red-700 dark:text-red-300">
              Downside Band ({scenario.downsidePct >= 0 ? '+' : ''}
              {scenario.downsidePct}%)
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {formatUsd(scenario.downsideValue, true)}
            </div>
          </div>
          <div className="rounded-xl border border-[#0052FF]/30 bg-[#0052FF]/5 dark:bg-[#38BDF8]/10 p-4">
            <div className="text-[11px] font-bold uppercase text-[#0052FF] dark:text-[#38BDF8]">
              Base Regime Band ({scenario.basePct >= 0 ? '+' : ''}
              {scenario.basePct}%)
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {formatUsd(scenario.baseValue, true)}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 p-4">
            <div className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
              Upside Band ({scenario.upsidePct >= 0 ? '+' : ''}
              {scenario.upsidePct}%)
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {formatUsd(scenario.upsideValue, true)}
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
          <p>
            <strong className="text-slate-900 dark:text-white">Formula:</strong> {scenario.methodology}
          </p>
          <p>
            <strong className="text-slate-900 dark:text-white">Limitations:</strong> {scenario.limitations}
          </p>
          <p>
            <strong className="text-slate-900 dark:text-white">Stored Signal History:</strong>{' '}
            {scenario.historicalSamplesAvailable} snapshot(s) ({scenario.analogStatus}).
          </p>
        </div>
      </section>

      {/* Multi-Factor Diversified Risk Basket & Similarity Matrix (clean institutional layer) */}
      {basketResult && similarityMatrix && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <section className="xl:col-span-7 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
                  <Scale className="w-4 h-4" />
                  <span>Multi-Factor Risk Basket Optimizer</span>
                </div>
                <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                  Correlation-Adjusted Asset Selection ({basketResult.assets.length} Live Proxies)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOptSeed((s) => s + 137)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172133]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Re-Optimize</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
                Risk Profiles:
              </span>
              {[
                { label: 'Defensive', k: 3, lambda: 2.2 },
                { label: 'Balanced', k: 4, lambda: 1.2 },
                { label: 'Growth', k: 5, lambda: 0.6 },
              ].map((preset) => {
                const maxK = Math.max(2, Math.min(6, basketResult.assets.length));
                const targetK = Math.min(preset.k, maxK);
                const active =
                  Math.min(basketSizeK, basketResult.assets.length) === targetK &&
                  Math.abs(riskLambda - preset.lambda) < 0.05;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setBasketSizeK(targetK);
                      setRiskLambda(preset.lambda);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#0052FF]/10 dark:bg-[#38BDF8]/15 border-[#0052FF] dark:border-[#38BDF8] text-[#0052FF] dark:text-[#38BDF8]'
                        : 'bg-slate-50 dark:bg-[#0B1220] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-[#0052FF]/50'
                    }`}
                  >
                    {preset.label}{' '}
                    <span className="font-mono text-[11px] opacity-80">
                      (k={targetK}, λ={preset.lambda.toFixed(1)})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <label className="space-y-1">
                <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                  <span>Target Basket Size</span>
                  <span className="font-mono font-bold">k = {Math.min(basketSizeK, basketResult.assets.length)}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={Math.max(2, Math.min(6, basketResult.assets.length))}
                  step={1}
                  value={Math.min(basketSizeK, basketResult.assets.length)}
                  onChange={(e) => setBasketSizeK(Number(e.target.value))}
                  className="w-full accent-[#0052FF]"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                  <span>Risk Aversion Penalty</span>
                  <span className="font-mono font-bold">λ = {riskLambda.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={3.5}
                  step={0.2}
                  value={riskLambda}
                  onChange={(e) => setRiskLambda(Number(e.target.value))}
                  className="w-full accent-[#0052FF]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border border-[#0052FF]/35 bg-[#0052FF]/5 dark:bg-[#38BDF8]/10 p-3">
                <div className="text-[10px] font-bold uppercase text-[#0052FF] dark:text-[#38BDF8]">
                  Optimized Basket
                </div>
                <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {basketResult.sqaEnergy.toFixed(4)}
                </div>
                <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  {basketResult.selectedIndicesSqa.map((i) => basketResult.assets[i]?.symbol).join(', ')}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 p-3">
                <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                  Exact Optimal Benchmark
                </div>
                <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {basketResult.exactGroundEnergy.toFixed(4)}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  {basketResult.selectedIndicesExact.map((i) => basketResult.assets[i]?.symbol).join(', ')}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3">
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  Naive Baseline
                </div>
                <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {basketResult.greedyEnergy.toFixed(4)}
                </div>
                <div className="text-[11px] text-slate-500">
                  {basketResult.improvementVsGreedy >= 0
                    ? `Improved by ${basketResult.improvementVsGreedy.toFixed(4)}`
                    : `Diff ${basketResult.improvementVsGreedy.toFixed(4)}`}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/60 dark:bg-[#0B1220] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 mb-1">
                <span>Objective Score Convergence (Lower = Better Risk/Return Trade-off)</span>
                <span className="font-mono">Gap: {Math.max(0, basketResult.optimalityGap).toFixed(4)}</span>
              </div>
              <svg
                viewBox="0 0 320 108"
                className="w-full h-24"
                role="img"
                aria-label="Risk basket optimization convergence curve"
              >
                <line
                  x1="20"
                  x2="300"
                  y1={toY(basketResult.exactGroundEnergy)}
                  y2={toY(basketResult.exactGroundEnergy)}
                  stroke="#10B981"
                  strokeDasharray="4 3"
                  strokeWidth="1.2"
                />
                <polyline
                  fill="none"
                  stroke="#94A3B8"
                  strokeWidth="1.2"
                  points={trace.map((t, i) => `${toX(i).toFixed(1)},${toY(t.meanEnergy).toFixed(1)}`).join(' ')}
                />
                <polyline
                  fill="none"
                  stroke="#0052FF"
                  strokeWidth="2.2"
                  points={trace.map((t, i) => `${toX(i).toFixed(1)},${toY(t.bestEnergy).toFixed(1)}`).join(' ')}
                />
              </svg>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Uses trailing 24h/7d live market proxies to illustrate diversification trade-offs. Research tool only — not financial advice.
            </p>
          </section>

          <section className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
                Pairwise Dispersion Structure
              </div>
              <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                Asset Similarity &amp; Outlier Matrix
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Scores similarity across trailing momentum and volatility (1.00 = identical regime profile). Lowest row average flags the structural outlier.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] text-center border-collapse">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-200 dark:border-[#1E293B]">
                    <th className="py-2 pr-2 text-left">Asset</th>
                    {similarityMatrix.symbols.map((sym) => (
                      <th key={sym} className="py-2 px-1 font-mono">
                        {sym}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {similarityMatrix.symbols.map((rowSym, i) => (
                    <tr key={rowSym} className="border-b border-slate-100 dark:border-[#1E293B]/60">
                      <td className="py-1.5 pr-2 text-left font-bold text-slate-900 dark:text-white font-mono">
                        {rowSym}
                      </td>
                      {similarityMatrix.matrix[i].map((val, j) => (
                        <td
                          key={`${i}-${j}`}
                          className={`py-1.5 px-1 font-mono tabular-nums ${
                            i === j
                              ? 'text-slate-400'
                              : val >= 0.9
                              ? 'bg-[#0052FF]/15 text-[#0052FF] dark:text-[#38BDF8] font-semibold'
                              : val <= 0.75
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {val.toFixed(2)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300 pt-1">
              {similarityMatrix.mostAnomalousSymbol && (
                <p>
                  <strong className="text-slate-900 dark:text-white">Structural Outlier:</strong>{' '}
                  {similarityMatrix.mostAnomalousSymbol} exhibits the lowest mean similarity against top peers.
                </p>
              )}
              {similarityMatrix.mostCorrelatedPair && (
                <p>
                  <strong className="text-slate-900 dark:text-white">Closest Pair:</strong>{' '}
                  {similarityMatrix.mostCorrelatedPair.a} ↔ {similarityMatrix.mostCorrelatedPair.b} (
                  {(similarityMatrix.mostCorrelatedPair.fidelity * 100).toFixed(1)}% similarity).
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Forecast vs Outcome Calibration Ledger */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Forecast vs Outcome Calibration Ledger ({mem.forecasts.length})
          </h3>
          {mem.forecasts.length > 0 && (() => {
            const evaluated = mem.forecasts.filter((fc) => fc.status === 'evaluated');
            const pendingCount = mem.forecasts.length - evaluated.length;
            const avgErr =
              evaluated.length > 0
                ? evaluated.reduce((sum, fc) => sum + Math.abs(fc.errorPct || 0), 0) / evaluated.length
                : null;
            return (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                <span>
                  Evaluated: <strong className="text-emerald-600 dark:text-emerald-400">{evaluated.length}</strong>
                </span>
                <span>
                  Pending: <strong className="text-amber-600 dark:text-amber-400">{pendingCount}</strong>
                </span>
                {avgErr !== null && (
                  <span>
                    Avg Err: <strong className="text-slate-900 dark:text-white">{avgErr.toFixed(1)}%</strong>
                  </span>
                )}
              </div>
            );
          })()}
        </div>
        {mem.forecasts.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">
            No scenario hypotheses recorded yet. Click &ldquo;Record Hypothesis to Memory&rdquo; above to start tracking real accuracy over time.
          </p>
        ) : (
          <div className="space-y-2 max-h-[280px] overflow-y-auto">
            {mem.forecasts.map((fc) => (
              <div
                key={fc.id}
                className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {fc.targetName} · {fc.horizonDays}d (target {fc.targetDate})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Baseline {formatUsd(fc.baselineValue, true)} → Base {formatUsd(fc.baseValue, true)} [
                    {formatUsd(fc.downsideValue, true)} – {formatUsd(fc.upsideValue, true)}]
                  </div>
                </div>
                {fc.status === 'evaluated' ? (
                  <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      Actual {formatUsd(fc.outcomeValue || 0, true)} ({fc.errorPct}% err)
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      placeholder="Actual USD"
                      value={outcomeInputs[fc.id] || ''}
                      onChange={(e) =>
                        setOutcomeInputs((prev) => ({ ...prev, [fc.id]: e.target.value }))
                      }
                      className="w-28 px-2 py-1 text-xs rounded border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623]"
                    />
                    <button
                      type="button"
                      onClick={() => handleResolveOutcome(fc)}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded bg-[#0052FF] text-white"
                    >
                      Score
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Self-Evaluation Quality Scorecard */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
              <Gauge className="w-4 h-4" />
              <span>Intelligence Quality &amp; Self-Evaluation</span>
            </div>
            <h3 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
              Overall Quality Score: {quality.overallQualityScore}/100
            </h3>
          </div>
          <button
            type="button"
            onClick={handleClearMemory}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset Local Memory</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3">
            <div className="text-slate-500">Citation Coverage</div>
            <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {quality.evidenceCoverage.citationCoveragePct}%
            </div>
            <div className="text-[11px] text-slate-400">
              {quality.evidenceCoverage.nodesWithCitations}/{quality.evidenceCoverage.totalNodes} nodes
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3">
            <div className="text-slate-500">Canonical Sources Live</div>
            <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {quality.sourceReliability.liveCount}/{quality.sourceReliability.canonicalTotal}
            </div>
            <div className="text-[11px] text-slate-400">
              Avg conf {quality.sourceReliability.avgConfidence}/100
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3">
            <div className="text-slate-500">Human Feedback</div>
            <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {quality.feedbackLoop.totalCorrections}
            </div>
            <div className="text-[11px] text-slate-400">
              {quality.feedbackLoop.approvedCount} ok · {quality.feedbackLoop.falsePositiveCount} FP
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3">
            <div className="text-slate-500">Forecast Calibration</div>
            <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
              {quality.forecastCalibration.meanAbsErrorPct !== null
                ? `${quality.forecastCalibration.meanAbsErrorPct}% MAE`
                : quality.forecastCalibration.status}
            </div>
            <div className="text-[11px] text-slate-400">
              {quality.forecastCalibration.evaluatedCount}/{quality.forecastCalibration.totalForecasts} scored
            </div>
          </div>
        </div>

        <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
          {quality.recommendations.map((rec, i) => (
            <li key={i}>{rec}</li>
          ))}
        </ul>
      </section>
    </div>
  );
};
