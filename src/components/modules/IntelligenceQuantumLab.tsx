import React, { useMemo, useState } from 'react';
import {
  Atom,
  Cpu,
  ExternalLink,
  GitBranch,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { CoinMarketItem, DefiProtocol, StablecoinAsset } from '../../types';
import type { SignalEngineSnapshot } from '../../services/signalEngine';
import {
  buildQuboAssets,
  computeQuantumKernelMatrix,
  PQC_CHAIN_PROFILES,
  simulateMarketRegimeCircuit,
  solveQuboPortfolioSqa,
} from '../../services/quantumEngine';
import { formatUsd } from '../../utils/format';

interface IntelligenceQuantumLabProps {
  signals: SignalEngineSnapshot;
  coins: CoinMarketItem[];
  protocols: DefiProtocol[];
  stablecoins: StablecoinAsset[];
}

export const IntelligenceQuantumLab: React.FC<IntelligenceQuantumLabProps> = ({
  signals,
  coins,
  protocols,
  stablecoins,
}) => {
  // Interactive 4-qubit circuit controls
  const [entangle, setEntangle] = useState(true);
  const [groverSteps, setGroverSteps] = useState(0);
  const [groverTargetIndex, setGroverTargetIndex] = useState(11);
  const [angleOffsetDeg, setAngleOffsetDeg] = useState(0);

  // Interactive QUBO annealing controls
  const [cardinalityK, setCardinalityK] = useState(3);
  const [riskLambda, setRiskLambda] = useState(1.2);
  const [trotterReplicas, setTrotterReplicas] = useState(8);
  const [seed, setSeed] = useState(20261224);

  // PQC filter
  const [pqcFilter, setPqcFilter] = useState<'all' | 'exposed' | 'aa'>('all');

  const circuit = useMemo(
    () =>
      simulateMarketRegimeCircuit({
        signals,
        coins,
        stablecoins,
        entangle,
        groverSteps,
        groverTargetIndex,
        angleOffsetRad: (angleOffsetDeg * Math.PI) / 180,
      }),
    [signals, coins, stablecoins, entangle, groverSteps, groverTargetIndex, angleOffsetDeg]
  );

  const quboAssets = useMemo(() => buildQuboAssets(coins, protocols, 8), [coins, protocols]);

  const qubo = useMemo(() => {
    const fallbackAssets =
      quboAssets.length >= 2
        ? quboAssets
        : [
            { symbol: 'BTC', name: 'Bitcoin', priceUsd: 95000, expectedReturnProxy: 0.12, volatilityProxy: 0.28, liquidityScore: 1, sourceType: 'coin' as const },
            { symbol: 'ETH', name: 'Ethereum', priceUsd: 3400, expectedReturnProxy: 0.08, volatilityProxy: 0.34, liquidityScore: 0.9, sourceType: 'coin' as const },
            { symbol: 'SOL', name: 'Solana', priceUsd: 185, expectedReturnProxy: 0.15, volatilityProxy: 0.45, liquidityScore: 0.85, sourceType: 'coin' as const },
            { symbol: 'BNB', name: 'BNB', priceUsd: 620, expectedReturnProxy: 0.05, volatilityProxy: 0.26, liquidityScore: 0.8, sourceType: 'coin' as const },
          ];
    return solveQuboPortfolioSqa({
      assets: fallbackAssets,
      cardinalityK: Math.min(cardinalityK, fallbackAssets.length),
      riskAversionLambda: riskLambda,
      trotterReplicas,
      sweeps: 90,
      seed,
    });
  }, [quboAssets, cardinalityK, riskLambda, trotterReplicas, seed]);

  const kernel = useMemo(() => computeQuantumKernelMatrix(qubo.assets), [qubo.assets]);

  const filteredPqc = useMemo(() => {
    return PQC_CHAIN_PROFILES.filter((p) => {
      if (pqcFilter === 'exposed') return p.shorExposure.startsWith('Exposed');
      if (pqcFilter === 'aa') return p.pqcRoadmapStatus === 'AA/Modular Flexibility';
      return true;
    }).sort((a, b) => b.readinessScore - a.readinessScore);
  }, [pqcFilter]);

  const avgPqcReadiness = Math.round(
    PQC_CHAIN_PROFILES.reduce((s, p) => s + p.readinessScore, 0) / PQC_CHAIN_PROFILES.length
  );

  // Build SVG polyline coords for SQA energy convergence trace
  const svgChart = useMemo(() => {
    const pts = qubo.annealingTrace;
    if (pts.length === 0) return { bestPath: '', meanPath: '', exactY: 60, greedyY: 60, minE: 0, maxE: 1 };
    const allVals = [
      ...pts.map((p) => p.bestEnergy),
      ...pts.map((p) => p.meanEnergy),
      qubo.exactGroundEnergy,
      qubo.greedyEnergy,
    ];
    const minE = Math.min(...allVals);
    const maxE = Math.max(...allVals);
    const span = Math.max(0.001, maxE - minE);
    const w = 560;
    const h = 132;
    const padX = 10;
    const padY = 12;
    const toX = (idx: number) => padX + (idx / Math.max(1, pts.length - 1)) * (w - padX * 2);
    const toY = (val: number) => padY + ((maxE - val) / span) * (h - padY * 2);

    return {
      bestPath: pts.map((p, i) => `${toX(i).toFixed(1)},${toY(p.bestEnergy).toFixed(1)}`).join(' '),
      meanPath: pts.map((p, i) => `${toX(i).toFixed(1)},${toY(p.meanEnergy).toFixed(1)}`).join(' '),
      exactY: toY(qubo.exactGroundEnergy),
      greedyY: toY(qubo.greedyEnergy),
      minE,
      maxE,
    };
  }, [qubo]);

  return (
    <div className="space-y-5">
      {/* Scientific Honesty Banner & KPI Header */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
              <Atom className="w-4 h-4" />
              <span>Quantum-Inspired Intelligence Lab · Classical Statevector &amp; SQA Engine</span>
            </div>
            <h2 className="mt-1 text-lg md:text-xl font-bold text-slate-900 dark:text-white">
              4-Qubit Regime Circuit, QUBO Annealing &amp; NIST Post-Quantum Readiness
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 max-w-3xl">
              Mathematically exact complex statevector simulation, Grover amplitude amplification, Suzuki-Trotter Simulated Quantum Annealing (SQA), quantum kernel fidelity, and NIST FIPS 203/204/205 migration auditing. Executed locally on classical CPU — <strong>no physical QPU connection is claimed</strong>.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
            <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3 py-2 text-center">
              <div className="text-[10px] font-medium text-slate-500 uppercase">Norm Check</div>
              <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                {circuit.normSquared.toFixed(6)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3 py-2 text-center">
              <div className="text-[10px] font-medium text-slate-500 uppercase">Entanglement</div>
              <div className="text-xs font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                {circuit.meanEntanglementBits.toFixed(3)} b
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3 py-2 text-center">
              <div className="text-[10px] font-medium text-slate-500 uppercase">QUBO Gap</div>
              <div className="text-xs font-bold text-[#0052FF] dark:text-[#38BDF8] font-mono tabular-nums mt-0.5">
                {qubo.optimalityGap.toFixed(4)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3 py-2 text-center">
              <div className="text-[10px] font-medium text-slate-500 uppercase">Avg PQC</div>
              <div className="text-xs font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                {avgPqcReadiness}/100
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 1. 4-Qubit Market Regime Circuit & Grover Amplitude Amplification */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
              <Cpu className="w-4 h-4" />
              <span>Exact 4-Qubit Statevector Simulator (16 Basis States)</span>
            </div>
            <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
              Live Market Regime Angle Encoding &amp; Grover Amplification
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] cursor-pointer">
              <input
                type="checkbox"
                checked={entangle}
                onChange={(e) => setEntangle(e.target.checked)}
                className="accent-[#0052FF]"
              />
              <span className="font-semibold text-slate-700 dark:text-slate-200">CNOT/CZ Entangle</span>
            </label>
            <select
              value={groverSteps}
              onChange={(e) => setGroverSteps(Number(e.target.value))}
              aria-label="Grover Iterations"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] font-semibold text-slate-800 dark:text-slate-100"
            >
              <option value={0}>Grover: Off</option>
              <option value={1}>Grover: 1 step</option>
              <option value={2}>Grover: 2 steps</option>
              <option value={3}>Grover: 3 steps</option>
            </select>
            {groverSteps > 0 && (
              <select
                value={groverTargetIndex}
                onChange={(e) => setGroverTargetIndex(Number(e.target.value))}
                aria-label="Grover Target Basis State"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] font-semibold text-slate-800 dark:text-slate-100"
              >
                {circuit.basisStates.map((b) => (
                  <option key={b.index} value={b.index}>
                    Target |{b.bitstring}⟩ {b.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Phase Offset Slider + 4 Qubit Factor Readouts */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {circuit.qubits.map((q) => (
            <div
              key={q.index}
              className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3 space-y-1.5"
            >
              <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                {q.signalName}
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                <span>RY({q.angleRad.toFixed(2)} rad)</span>
                <span>P(|1⟩)={(q.marginalOneProb * 100).toFixed(1)}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                <div
                  className="h-full bg-[#0052FF] dark:bg-[#38BDF8] rounded-full transition-all"
                  style={{ width: `${Math.round(q.marginalOneProb * 100)}%` }}
                />
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Von Neumann S(ρ) = {q.entanglementEntropyBits.toFixed(3)} bits
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-xs">
          <label className="text-slate-600 dark:text-slate-400 font-semibold shrink-0">
            Rotation Perturbation: <span className="font-mono text-slate-900 dark:text-white">{angleOffsetDeg}°</span>
          </label>
          <input
            type="range"
            min={-45}
            max={45}
            step={5}
            value={angleOffsetDeg}
            onChange={(e) => setAngleOffsetDeg(Number(e.target.value))}
            className="flex-1 accent-[#0052FF]"
          />
          <span className="text-[11px] text-slate-500 font-mono tabular-nums shrink-0">
            Shannon H = {circuit.shannonEntropyBits.toFixed(3)} / 4.000 bits
          </span>
        </div>

        {/* Born-Rule Probability Distribution Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {circuit.basisStates.map((b) => {
            const isDom = b.index === circuit.dominantState.index;
            const isGroverTarget = b.index === circuit.groverTargetIndex;
            const pct = Math.round(b.probability * 1000) / 10;
            return (
              <div
                key={b.bitstring}
                className={`rounded-lg border p-2 text-[11px] ${
                  isGroverTarget
                    ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : isDom
                    ? 'border-[#0052FF] bg-[#0052FF]/5 dark:bg-[#38BDF8]/10'
                    : 'border-slate-200/80 dark:border-[#1E293B] bg-slate-50/50 dark:bg-[#0B1220]'
                }`}
              >
                <div className="flex items-center justify-between font-mono font-bold text-slate-900 dark:text-white">
                  <span>|{b.bitstring}⟩</span>
                  <span className="tabular-nums">{pct.toFixed(1)}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      isGroverTarget ? 'bg-emerald-500' : 'bg-[#0052FF] dark:bg-[#38BDF8]'
                    }`}
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
                <div className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {b.label}
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3.5 py-2.5">
          <Sparkles className="w-3.5 h-3.5 inline mr-1.5 text-[#0052FF] dark:text-[#38BDF8]" />
          {circuit.interpretation}
        </p>
      </section>

      {/* 2. QUBO Simulated Quantum Annealing & Quantum Kernel Fidelity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
                <GitBranch className="w-4 h-4" />
                <span>Suzuki-Trotter Simulated Quantum Annealing (QUBO)</span>
              </div>
              <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                Risk-Correlation Asset Subset Optimizer
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setSeed((s) => s + 137)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172133]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Re-anneal</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Target Basket k = {cardinalityK}
              </span>
              <input
                type="range"
                min={2}
                max={Math.max(2, Math.min(6, qubo.assets.length))}
                value={Math.min(cardinalityK, qubo.assets.length)}
                onChange={(e) => setCardinalityK(Number(e.target.value))}
                className="w-full accent-[#0052FF]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Risk Aversion λ = {riskLambda.toFixed(1)}
              </span>
              <input
                type="range"
                min={0.2}
                max={4.0}
                step={0.2}
                value={riskLambda}
                onChange={(e) => setRiskLambda(Number(e.target.value))}
                className="w-full accent-[#0052FF]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Trotter Replicas T = {trotterReplicas}
              </span>
              <input
                type="range"
                min={4}
                max={16}
                step={2}
                value={trotterReplicas}
                onChange={(e) => setTrotterReplicas(Number(e.target.value))}
                className="w-full accent-[#0052FF]"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-[#0052FF]/30 bg-[#0052FF]/5 dark:bg-[#38BDF8]/10 p-3">
              <div className="text-[10px] font-bold uppercase text-[#0052FF] dark:text-[#38BDF8]">SQA Energy</div>
              <div className="mt-0.5 text-base font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                {qubo.sqaEnergy.toFixed(4)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                {qubo.selectedIndicesSqa.map((i) => qubo.assets[i]?.symbol).join(', ')}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 p-3">
              <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Exact Ground E₀</div>
              <div className="mt-0.5 text-base font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                {qubo.exactGroundEnergy.toFixed(4)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                {qubo.selectedIndicesExact.map((i) => qubo.assets[i]?.symbol).join(', ')}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3">
              <div className="text-[10px] font-bold uppercase text-slate-500">Classical Greedy</div>
              <div className="mt-0.5 text-base font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                {qubo.greedyEnergy.toFixed(4)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                {qubo.improvementVsGreedy >= 0
                  ? `SQA better by ${qubo.improvementVsGreedy.toFixed(4)}`
                  : `Greedy diff ${qubo.improvementVsGreedy.toFixed(4)}`}
              </div>
            </div>
          </div>

          {/* Energy Convergence SVG Chart */}
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/60 dark:bg-[#0B1220] p-3">
            <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Hamiltonian Energy Convergence (Lower = Better)
              </span>
              <span className="font-mono">
                <span className="text-[#0052FF] dark:text-[#38BDF8]">— Best SQA</span> ·{' '}
                <span className="text-slate-400">— Mean</span> ·{' '}
                <span className="text-emerald-500">- - Exact E₀</span>
              </span>
            </div>
            <svg viewBox="0 0 560 132" className="w-full h-32" role="img" aria-label="SQA energy convergence chart">
              <line
                x1="10"
                x2="550"
                y1={svgChart.exactY}
                y2={svgChart.exactY}
                stroke="#10B981"
                strokeWidth="1.2"
                strokeDasharray="5 4"
              />
              <polyline
                fill="none"
                stroke="#94A3B8"
                strokeWidth="1.4"
                strokeOpacity="0.65"
                points={svgChart.meanPath}
              />
              <polyline
                fill="none"
                stroke="#0052FF"
                strokeWidth="2.4"
                points={svgChart.bestPath}
              />
            </svg>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {qubo.disclaimer}
          </p>
        </section>

        {/* Quantum Kernel Fidelity Matrix */}
        <section className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
              2-Qubit Entangled Feature Kernel
            </div>
            <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
              Pairwise Fidelity K(a,b) = |⟨φ(a)|φ(b)⟩|²
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Measures structural similarity across trailing momentum &amp; dispersion. Lowest average fidelity flags an outlier regime profile.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono tabular-nums border-collapse">
              <thead>
                <tr>
                  <th className="p-1.5 text-left text-slate-500">Asset</th>
                  {kernel.symbols.map((sym) => (
                    <th key={sym} className="p-1.5 text-center text-slate-600 dark:text-slate-300">
                      {sym}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {kernel.symbols.map((rowSym, i) => (
                  <tr key={rowSym}>
                    <td className="p-1.5 font-bold text-slate-900 dark:text-white">{rowSym}</td>
                    {kernel.matrix[i].map((val, j) => {
                      const intensity = Math.round(val * 100);
                      const bg =
                        i === j
                          ? 'bg-slate-200/70 dark:bg-[#1E293B] text-slate-500'
                          : val >= 0.85
                          ? 'bg-[#0052FF]/25 text-[#0036AA] dark:text-[#7DD3FC]'
                          : val >= 0.6
                          ? 'bg-[#0052FF]/12 text-slate-800 dark:text-slate-200'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-300';
                      return (
                        <td
                          key={j}
                          title={`${rowSym} vs ${kernel.symbols[j]}: ${intensity}% fidelity`}
                          className={`p-1.5 text-center rounded border border-white/60 dark:border-[#0F1623] ${bg}`}
                        >
                          {val.toFixed(2)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-2 text-xs">
            {kernel.mostAnomalousSymbol && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/20 px-3 py-2 text-amber-800 dark:text-amber-200">
                <strong>Structural Outlier:</strong> {kernel.mostAnomalousSymbol} shows the lowest mean kernel fidelity against top peers.
              </div>
            )}
            {kernel.mostCorrelatedPair && (
              <div className="rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3 py-2 text-slate-700 dark:text-slate-300">
                <strong>Closest Pair:</strong> {kernel.mostCorrelatedPair.a} ↔ {kernel.mostCorrelatedPair.b} ({(kernel.mostCorrelatedPair.fidelity * 100).toFixed(1)}% fidelity).
              </div>
            )}
            <div className="pt-1 text-[11px] text-slate-500">
              Assets indexed: {qubo.assets.map((a) => `${a.symbol} (${a.sourceType === 'coin' ? formatUsd(a.priceUsd) : formatUsd(a.priceUsd, true) + ' TVL'})`).slice(0, 4).join(' · ')}
            </div>
          </div>
        </section>
      </div>

      {/* 3. Post-Quantum Cryptography (PQC) Readiness Matrix */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
              <ShieldCheck className="w-4 h-4" />
              <span>NIST FIPS 203 / 204 / 205 Migration Tracking</span>
            </div>
            <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
              Blockchain Post-Quantum Cryptography (PQC) Readiness Matrix
            </h3>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {(
              [
                { id: 'all', label: `All (${PQC_CHAIN_PROFILES.length})` },
                { id: 'aa', label: 'AA Modular Path' },
                { id: 'exposed', label: 'Direct Pubkey' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setPqcFilter(btn.id)}
                className={`px-2.5 py-1.5 rounded-lg font-semibold border transition-colors ${
                  pqcFilter === btn.id
                    ? 'bg-[#0052FF] border-[#0052FF] text-white'
                    : 'border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#172133]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1E293B] text-[11px] uppercase text-slate-500">
                <th className="py-2.5 pr-3">Chain</th>
                <th className="py-2.5 px-3">Signature / Hash</th>
                <th className="py-2.5 px-3">Shor Exposure</th>
                <th className="py-2.5 px-3">Grover Bits</th>
                <th className="py-2.5 px-3">Roadmap Status</th>
                <th className="py-2.5 px-3">Readiness</th>
                <th className="py-2.5 pl-3">Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-[#1E293B]">
              {filteredPqc.map((row) => (
                <tr key={row.chain} className="align-top">
                  <td className="py-3 pr-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    {row.chain} <span className="text-slate-400 font-mono font-normal">({row.symbol})</span>
                  </td>
                  <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                    <div>{row.signatureScheme}</div>
                    <div className="text-[11px] text-slate-500">{row.hashScheme}</div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`font-semibold ${
                        row.shorExposure.startsWith('Exposed')
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {row.shorExposure}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    {row.groverHashEffectiveBits}-bit
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-slate-900 dark:text-white">{row.pqcRoadmapStatus}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 max-w-xs">{row.mitigationNotes}</div>
                  </td>
                  <td className="py-3 px-3 font-mono font-bold tabular-nums text-[#0052FF] dark:text-[#38BDF8] whitespace-nowrap">
                    {row.readinessScore}/100
                  </td>
                  <td className="py-3 pl-3 whitespace-nowrap">
                    <a
                      href={row.referenceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] font-semibold hover:underline"
                    >
                      <span>Docs</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
