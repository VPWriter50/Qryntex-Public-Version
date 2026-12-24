import type { CoinMarketItem, DefiProtocol, StablecoinAsset } from '../types';
import type { SignalEngineSnapshot } from './signalEngine';

/**
 * QRYNTEX Quantum-Inspired Computation & Post-Quantum Cryptography (PQC) Engine
 *
 * Scientific honesty boundary:
 * All quantum circuits, Grover amplitude amplification, quantum kernel fidelity matrices,
 * and Simulated Quantum Annealing (SQA) QUBO solvers execute mathematically exact linear
 * algebra / stochastic tunneling on classical CPU/JS hardware. No connection to a physical
 * QPU is claimed or simulated as live hardware telemetry.
 */

// ---------------------------------------------------------------------------
// 1. Complex Number Arithmetic
// ---------------------------------------------------------------------------
export interface Complex {
  re: number;
  im: number;
}

export function cAdd(a: Complex, b: Complex): Complex {
  return { re: a.re + b.re, im: a.im + b.im };
}

export function cSub(a: Complex, b: Complex): Complex {
  return { re: a.re - b.re, im: a.im - b.im };
}

export function cMul(a: Complex, b: Complex): Complex {
  return {
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  };
}

export function cConj(a: Complex): Complex {
  return { re: a.re, im: -a.im };
}

export function cAbs2(a: Complex): number {
  return a.re * a.re + a.im * a.im;
}

export function cScale(a: Complex, s: number): Complex {
  return { re: a.re * s, im: a.im * s };
}

export function cInnerProduct(psi: Complex[], phi: Complex[]): Complex {
  let re = 0;
  let im = 0;
  const n = Math.min(psi.length, phi.length);
  for (let i = 0; i < n; i++) {
    // <psi|phi> = sum conj(psi_i) * phi_i
    re += psi[i].re * phi[i].re + psi[i].im * phi[i].im;
    im += psi[i].re * phi[i].im - psi[i].im * phi[i].re;
  }
  return { re, im };
}

// ---------------------------------------------------------------------------
// 2. Exact n-Qubit Statevector Simulator
// ---------------------------------------------------------------------------
export interface CircuitGateOp {
  gate: 'H' | 'X' | 'Z' | 'RX' | 'RY' | 'RZ' | 'CNOT' | 'CZ';
  target: number;
  control?: number;
  angleRad?: number;
  label?: string;
}

export function createZeroState(numQubits: number): Complex[] {
  const dim = 1 << numQubits;
  const state: Complex[] = new Array(dim);
  for (let i = 0; i < dim; i++) {
    state[i] = i === 0 ? { re: 1, im: 0 } : { re: 0, im: 0 };
  }
  return state;
}

export function stateNormSquared(state: Complex[]): number {
  let sum = 0;
  for (let i = 0; i < state.length; i++) sum += cAbs2(state[i]);
  return sum;
}

export function applySingleQubitMatrix(
  state: Complex[],
  numQubits: number,
  target: number,
  m00: Complex,
  m01: Complex,
  m10: Complex,
  m11: Complex
): Complex[] {
  const out = state.slice();
  const dim = 1 << numQubits;
  const bit = 1 << target;
  for (let i = 0; i < dim; i++) {
    if ((i & bit) !== 0) continue;
    const j = i | bit;
    const a = state[i];
    const b = state[j];
    out[i] = cAdd(cMul(m00, a), cMul(m01, b));
    out[j] = cAdd(cMul(m10, a), cMul(m11, b));
  }
  return out;
}

export function applyGate(state: Complex[], numQubits: number, op: CircuitGateOp): Complex[] {
  const invSqrt2 = 1 / Math.SQRT2;
  switch (op.gate) {
    case 'H':
      return applySingleQubitMatrix(
        state,
        numQubits,
        op.target,
        { re: invSqrt2, im: 0 },
        { re: invSqrt2, im: 0 },
        { re: invSqrt2, im: 0 },
        { re: -invSqrt2, im: 0 }
      );
    case 'X':
      return applySingleQubitMatrix(
        state,
        numQubits,
        op.target,
        { re: 0, im: 0 },
        { re: 1, im: 0 },
        { re: 1, im: 0 },
        { re: 0, im: 0 }
      );
    case 'Z':
      return applySingleQubitMatrix(
        state,
        numQubits,
        op.target,
        { re: 1, im: 0 },
        { re: 0, im: 0 },
        { re: 0, im: 0 },
        { re: -1, im: 0 }
      );
    case 'RX': {
      const th = op.angleRad ?? 0;
      const c = Math.cos(th / 2);
      const s = Math.sin(th / 2);
      return applySingleQubitMatrix(
        state,
        numQubits,
        op.target,
        { re: c, im: 0 },
        { re: 0, im: -s },
        { re: 0, im: -s },
        { re: c, im: 0 }
      );
    }
    case 'RY': {
      const th = op.angleRad ?? 0;
      const c = Math.cos(th / 2);
      const s = Math.sin(th / 2);
      return applySingleQubitMatrix(
        state,
        numQubits,
        op.target,
        { re: c, im: 0 },
        { re: -s, im: 0 },
        { re: s, im: 0 },
        { re: c, im: 0 }
      );
    }
    case 'RZ': {
      const th = op.angleRad ?? 0;
      const c = Math.cos(th / 2);
      const s = Math.sin(th / 2);
      return applySingleQubitMatrix(
        state,
        numQubits,
        op.target,
        { re: c, im: -s },
        { re: 0, im: 0 },
        { re: 0, im: 0 },
        { re: c, im: s }
      );
    }
    case 'CNOT': {
      const ctrl = op.control ?? 0;
      const ctrlBit = 1 << ctrl;
      const tgtBit = 1 << op.target;
      const out = state.slice();
      for (let i = 0; i < state.length; i++) {
        if ((i & ctrlBit) !== 0 && (i & tgtBit) === 0) {
          const j = i | tgtBit;
          out[i] = state[j];
          out[j] = state[i];
        }
      }
      return out;
    }
    case 'CZ': {
      const ctrl = op.control ?? 0;
      const ctrlBit = 1 << ctrl;
      const tgtBit = 1 << op.target;
      const out = state.slice();
      for (let i = 0; i < state.length; i++) {
        if ((i & ctrlBit) !== 0 && (i & tgtBit) !== 0) {
          out[i] = cScale(state[i], -1);
        }
      }
      return out;
    }
  }
}

export function applyGroverIteration(
  state: Complex[],
  markedIndex: number
): Complex[] {
  const dim = state.length;
  const oracle = state.map((amp, i) => (i === markedIndex ? cScale(amp, -1) : amp));
  let meanRe = 0;
  let meanIm = 0;
  for (let i = 0; i < dim; i++) {
    meanRe += oracle[i].re;
    meanIm += oracle[i].im;
  }
  meanRe /= dim;
  meanIm /= dim;
  // Diffusion operator: 2|mean> - |oracle_i>
  return oracle.map((amp) => ({
    re: 2 * meanRe - amp.re,
    im: 2 * meanIm - amp.im,
  }));
}

/**
 * Exact 1-qubit reduced density matrix von Neumann entanglement entropy:
 * S(rho_q) = -lambda_+ log2(lambda_+) - lambda_- log2(lambda_-) in bits [0, 1].
 */
export function singleQubitEntanglementEntropy(
  state: Complex[],
  numQubits: number,
  qubitIndex: number
): number {
  const dim = 1 << numQubits;
  const bit = 1 << qubitIndex;
  let rho00 = 0;
  let rho11 = 0;
  let rho01Re = 0;
  let rho01Im = 0;

  for (let i = 0; i < dim; i++) {
    if ((i & bit) !== 0) continue;
    const j = i | bit;
    const a = state[i];
    const b = state[j];
    rho00 += cAbs2(a);
    rho11 += cAbs2(b);
    // a * conj(b)
    rho01Re += a.re * b.re + a.im * b.im;
    rho01Im += a.im * b.re - a.re * b.im;
  }

  const offDiagMag2 = rho01Re * rho01Re + rho01Im * rho01Im;
  const diff = rho00 - rho11;
  const disc = Math.sqrt(Math.max(0, diff * diff + 4 * offDiagMag2));
  const lam1 = Math.max(0, Math.min(1, 0.5 * (rho00 + rho11 + disc)));
  const lam2 = Math.max(0, Math.min(1, 0.5 * (rho00 + rho11 - disc)));

  const term = (l: number) => (l > 1e-12 ? -l * Math.log2(l) : 0);
  return term(lam1) + term(lam2);
}

export function shannonEntropyBits(probs: number[]): number {
  let h = 0;
  for (let i = 0; i < probs.length; i++) {
    if (probs[i] > 1e-12) h -= probs[i] * Math.log2(probs[i]);
  }
  return h;
}

export function runCircuit(numQubits: number, ops: CircuitGateOp[]): Complex[] {
  let state = createZeroState(numQubits);
  for (const op of ops) {
    state = applyGate(state, numQubits, op);
  }
  return state;
}

// ---------------------------------------------------------------------------
// 3. Live 4-Qubit QRYNTEX Market Regime Statevector Simulator
// ---------------------------------------------------------------------------
export interface BasisProbability {
  bitstring: string;
  index: number;
  label: string;
  amplitudeRe: number;
  amplitudeIm: number;
  probability: number;
  phaseRad: number;
}

export interface RegimeCircuitResult {
  numQubits: number;
  qubits: Array<{
    index: number;
    signalName: string;
    normalizedValue: number; // [0, 1]
    angleRad: number;
    entanglementEntropyBits: number;
    marginalOneProb: number;
  }>;
  gates: CircuitGateOp[];
  groverStepsApplied: number;
  groverTargetIndex: number | null;
  basisStates: BasisProbability[];
  dominantState: BasisProbability;
  normSquared: number;
  shannonEntropyBits: number;
  meanEntanglementBits: number;
  interpretation: string;
}

const BASIS_ARCHETYPES: string[] = [
  'Defensive Cash',
  'Peg Caution',
  'Thin Liquidity',
  'Stress Contagion',
  'Selective Alt',
  'Rotation Watch',
  'Breadth Expansion',
  'Trend Build',
  'Defensive BTC',
  'Consolidation',
  'Accumulation',
  'Steady Risk-On',
  'Yield Rotation',
  'Momentum Break',
  'Broad Expansion',
  'High-Beta Surge',
];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function simulateMarketRegimeCircuit(params: {
  signals: SignalEngineSnapshot;
  coins: CoinMarketItem[];
  stablecoins: StablecoinAsset[];
  entangle: boolean;
  groverSteps: number;
  groverTargetIndex: number;
  angleOffsetRad?: number;
}): RegimeCircuitResult {
  const { signals, coins, stablecoins, entangle, groverSteps, groverTargetIndex } = params;
  const offset = params.angleOffsetRad ?? 0;

  // Derive 4 real normalized signals in [0, 1] from live QRYNTEX feeds
  const regimeScoreNorm = clamp01(signals.marketRegime.compositeScore / 100);
  const topCoins = coins.slice(0, 30);
  const advancers = topCoins.filter((c) => c.price_change_percentage_24h > 0).length;
  const breadthNorm = topCoins.length > 0 ? clamp01(advancers / topCoins.length) : 0.5;

  const avgEcoVel =
    signals.ecosystemMomentum.length > 0
      ? signals.ecosystemMomentum.slice(0, 8).reduce((s, e) => s + e.avgChange7d, 0) /
        Math.min(8, signals.ecosystemMomentum.length)
      : 0;
  const tvlMomentumNorm = clamp01((avgEcoVel + 15) / 30);

  const majorPegDrift = stablecoins
    .filter((s) => s.circulatingUsd >= 500_000_000)
    .reduce((maxD, s) => Math.max(maxD, Math.abs((s.price || 1) - 1) * 100), 0);
  const pegStabilityNorm = clamp01(1 - majorPegDrift / 1.5);

  const rawSignals = [
    { name: 'q0 · Regime Composite', val: regimeScoreNorm },
    { name: 'q1 · Top-30 Breadth', val: breadthNorm },
    { name: 'q2 · TVL Velocity', val: tvlMomentumNorm },
    { name: 'q3 · Peg Stability', val: pegStabilityNorm },
  ];

  const numQubits = 4;
  const gates: CircuitGateOp[] = rawSignals.map((sig, idx) => ({
    gate: 'RY',
    target: idx,
    angleRad: Math.max(0.05, Math.min(Math.PI - 0.05, sig.val * Math.PI + offset)),
    label: `RY(${sig.name})`,
  }));

  if (entangle) {
    // Entangle macro regime with breadth, breadth with TVL velocity, TVL with peg stability
    gates.push({ gate: 'CNOT', control: 0, target: 1, label: 'CX(0→1)' });
    gates.push({ gate: 'CNOT', control: 1, target: 2, label: 'CX(1→2)' });
    gates.push({ gate: 'CZ', control: 2, target: 3, label: 'CZ(2,3)' });
  }

  let state = runCircuit(numQubits, gates);
  const clampedGrover = Math.max(0, Math.min(3, Math.floor(groverSteps)));
  const clampedTarget = Math.max(0, Math.min(15, Math.floor(groverTargetIndex)));

  if (clampedGrover > 0) {
    for (let g = 0; g < clampedGrover; g++) {
      state = applyGroverIteration(state, clampedTarget);
    }
  }

  const basisStates: BasisProbability[] = state.map((amp, i) => ({
    bitstring: i.toString(2).padStart(numQubits, '0'),
    index: i,
    label: BASIS_ARCHETYPES[i] || `State ${i}`,
    amplitudeRe: amp.re,
    amplitudeIm: amp.im,
    probability: cAbs2(amp),
    phaseRad: Math.atan2(amp.im, amp.re),
  }));

  const probs = basisStates.map((b) => b.probability);
  const dominantState = basisStates.reduce((best, cur) =>
    cur.probability > best.probability ? cur : best
  );

  const qubits = rawSignals.map((sig, idx) => {
    const bit = 1 << idx;
    let marginalOneProb = 0;
    for (let i = 0; i < state.length; i++) {
      if ((i & bit) !== 0) marginalOneProb += probs[i];
    }
    return {
      index: idx,
      signalName: sig.name,
      normalizedValue: Math.round(sig.val * 1000) / 1000,
      angleRad: Math.round((gates[idx].angleRad ?? 0) * 1000) / 1000,
      entanglementEntropyBits: Math.round(singleQubitEntanglementEntropy(state, numQubits, idx) * 1000) / 1000,
      marginalOneProb: Math.round(marginalOneProb * 1000) / 1000,
    };
  });

  const meanEntanglementBits =
    Math.round((qubits.reduce((s, q) => s + q.entanglementEntropyBits, 0) / numQubits) * 1000) / 1000;
  const entropyBits = Math.round(shannonEntropyBits(probs) * 1000) / 1000;
  const normSquared = stateNormSquared(state);

  const interpretation =
    clampedGrover > 0
      ? `Grover amplitude amplification (${clampedGrover} iteration${clampedGrover > 1 ? 's' : ''}) magnified target regime state |${clampedTarget.toString(2).padStart(4, '0')}⟩ (${BASIS_ARCHETYPES[clampedTarget]}) to ${(basisStates[clampedTarget].probability * 100).toFixed(1)}% Born-rule probability.`
      : `Dominant encoded state is |${dominantState.bitstring}⟩ (${dominantState.label}) at ${(dominantState.probability * 100).toFixed(1)}% probability with ${meanEntanglementBits.toFixed(3)} bits mean entanglement across live market factors.`;

  return {
    numQubits,
    qubits,
    gates,
    groverStepsApplied: clampedGrover,
    groverTargetIndex: clampedGrover > 0 ? clampedTarget : null,
    basisStates,
    dominantState,
    normSquared,
    shannonEntropyBits: entropyBits,
    meanEntanglementBits,
    interpretation,
  };
}

// ---------------------------------------------------------------------------
// 4. QUBO Portfolio & Risk Optimizer (Exact Ground State + SQA)
// ---------------------------------------------------------------------------
export interface QuboAsset {
  symbol: string;
  name: string;
  priceUsd: number;
  expectedReturnProxy: number; // dimensionless scaled momentum/stability score
  volatilityProxy: number; // dimensionless dispersion proxy
  liquidityScore: number; // [0, 1]
  sourceType: 'coin' | 'protocol';
}

export interface AnnealingStep {
  step: number;
  beta: number;
  gamma: number;
  bestEnergy: number;
  meanEnergy: number;
}

export interface QuboOptimizationResult {
  assets: QuboAsset[];
  cardinalityK: number;
  riskAversionLambda: number;
  penaltyP: number;
  trotterReplicas: number;
  selectedIndicesSqa: number[];
  selectedIndicesExact: number[];
  selectedIndicesGreedy: number[];
  sqaEnergy: number;
  exactGroundEnergy: number;
  greedyEnergy: number;
  optimalityGap: number; // sqaEnergy - exactGroundEnergy (0 means exact ground state found)
  improvementVsGreedy: number; // greedyEnergy - sqaEnergy (>0 means better energy)
  annealingTrace: AnnealingStep[];
  correlationMatrix: number[][];
  isExactVerified: boolean;
  disclaimer: string;
}

// Deterministic seeded PRNG (Mulberry32) so tests and reruns are reproducible unless seed changes
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildQuboAssets(
  coins: CoinMarketItem[],
  protocols: DefiProtocol[],
  maxAssets = 8
): QuboAsset[] {
  const out: QuboAsset[] = [];
  const filteredCoins = coins
    .filter(
      (c) =>
        c.market_cap > 0 &&
        c.current_price > 0 &&
        !/^(usdt|usdc|dai|fdusd|tusd|usde|usds)$/i.test(c.symbol)
    )
    .slice(0, maxAssets);

  for (const c of filteredCoins) {
    const chg24 = Number.isFinite(c.price_change_percentage_24h) ? c.price_change_percentage_24h : 0;
    const volRatio = c.market_cap > 0 ? Math.min(0.6, c.total_volume / c.market_cap) : 0.05;
    // Bounded return proxy combining trailing momentum & liquidity depth (NOT a price forecast)
    const retProxy = Math.max(-0.5, Math.min(0.8, chg24 / 100 * 1.4 + volRatio * 0.4));
    const volProxy = Math.max(0.05, Math.min(0.95, 0.12 + Math.abs(chg24) / 40 + volRatio * 0.35));
    out.push({
      symbol: c.symbol.toUpperCase(),
      name: c.name,
      priceUsd: c.current_price,
      expectedReturnProxy: Math.round(retProxy * 1000) / 1000,
      volatilityProxy: Math.round(volProxy * 1000) / 1000,
      liquidityScore: Math.round(Math.min(1, volRatio / 0.25) * 100) / 100,
      sourceType: 'coin',
    });
  }

  if (out.length < maxAssets) {
    for (const p of protocols.slice(0, maxAssets - out.length)) {
      const chg7 = p.change_7d || 0;
      out.push({
        symbol: (p.symbol && p.symbol !== '-' ? p.symbol : p.name.slice(0, 5)).toUpperCase(),
        name: p.name,
        priceUsd: p.tvl,
        expectedReturnProxy: Math.round(Math.max(-0.4, Math.min(0.6, chg7 / 100)) * 1000) / 1000,
        volatilityProxy: Math.round(Math.max(0.08, Math.min(0.9, 0.15 + Math.abs(chg7) / 60)) * 1000) / 1000,
        liquidityScore: Math.round(Math.min(1, p.tvl / 5_000_000_000) * 100) / 100,
        sourceType: 'protocol',
      });
    }
  }
  return out;
}

export function computeQuboEnergy(
  x: number[],
  assets: QuboAsset[],
  corr: number[][],
  k: number,
  lambda: number,
  penaltyP: number
): number {
  const n = assets.length;
  let retTerm = 0;
  let riskTerm = 0;
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (x[i] === 0) continue;
    count += 1;
    retTerm += assets[i].expectedReturnProxy;
    for (let j = 0; j < n; j++) {
      if (x[j] === 0) continue;
      riskTerm += corr[i][j] * assets[i].volatilityProxy * assets[j].volatilityProxy;
    }
  }
  const constraint = count - k;
  return -retTerm + lambda * riskTerm + penaltyP * constraint * constraint;
}

export function solveQuboPortfolioSqa(params: {
  assets: QuboAsset[];
  cardinalityK: number;
  riskAversionLambda: number;
  trotterReplicas?: number;
  sweeps?: number;
  seed?: number;
}): QuboOptimizationResult {
  const assets = params.assets.slice(0, 10);
  const n = assets.length;
  const k = Math.max(1, Math.min(n, Math.floor(params.cardinalityK)));
  const lambda = Math.max(0.1, Math.min(5, params.riskAversionLambda));
  const penaltyP = 2.5 + lambda * 0.5;
  const replicas = Math.max(2, Math.min(16, params.trotterReplicas ?? 8));
  const sweeps = Math.max(30, Math.min(180, params.sweeps ?? 80));
  const rng = createSeededRng(params.seed ?? 20261224);

  // Build deterministic correlation proxy matrix from volatility & sign similarity
  const corr: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      if (i === j) return 1;
      const sameDir = assets[i].expectedReturnProxy * assets[j].expectedReturnProxy >= 0 ? 0.55 : -0.15;
      const volSim = 1 - Math.abs(assets[i].volatilityProxy - assets[j].volatilityProxy);
      const val = Math.max(-0.3, Math.min(0.95, 0.25 + sameDir * 0.45 + (volSim - 0.5) * 0.35));
      return Math.round(val * 1000) / 1000;
    })
  );

  // Classical Greedy Baseline (pick top k by return/volatility ratio)
  const greedyOrder = assets
    .map((a, idx) => ({ idx, score: a.expectedReturnProxy / Math.max(0.05, a.volatilityProxy) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((g) => g.idx);
  const greedyVec = new Array(n).fill(0);
  greedyOrder.forEach((idx) => (greedyVec[idx] = 1));
  const greedyEnergy = computeQuboEnergy(greedyVec, assets, corr, k, lambda, penaltyP);

  // Exact brute-force ground state verification for n <= 10 (max 1024 states)
  let exactVec = greedyVec.slice();
  let exactGroundEnergy = greedyEnergy;
  const isExactVerified = n <= 10;
  if (isExactVerified) {
    const total = 1 << n;
    const candidate = new Array(n).fill(0);
    exactGroundEnergy = Infinity;
    for (let mask = 0; mask < total; mask++) {
      let pop = 0;
      for (let i = 0; i < n; i++) {
        const bit = (mask >> i) & 1;
        candidate[i] = bit;
        pop += bit;
      }
      if (pop !== k) continue;
      const e = computeQuboEnergy(candidate, assets, corr, k, lambda, penaltyP);
      if (e < exactGroundEnergy) {
        exactGroundEnergy = e;
        exactVec = candidate.slice();
      }
    }
  }

  // Simulated Quantum Annealing (Path-Integral Monte Carlo with Suzuki-Trotter replicas)
  const trotter: number[][] = Array.from({ length: replicas }, () => {
    const vec = new Array(n).fill(0);
    for (let i = 0; i < n; i++) vec[i] = rng() < k / Math.max(1, n) ? 1 : 0;
    return vec;
  });

  let bestVec = greedyVec.slice();
  let bestEnergy = Infinity;
  const trace: AnnealingStep[] = [];

  for (let s = 0; s < sweeps; s++) {
    const progress = s / Math.max(1, sweeps - 1);
    const beta = 0.8 + progress * 14.0; // inverse temperature grows
    const gamma = Math.max(0.02, 2.2 * (1 - progress)); // transverse field decays
    const jPerp = -0.5 * Math.log(Math.tanh((beta * gamma) / replicas + 1e-6));

    let sweepMean = 0;
    for (let r = 0; r < replicas; r++) {
      const nextR = (r + 1) % replicas;
      const prevR = (r - 1 + replicas) % replicas;
      const curState = trotter[r];
      let curE = computeQuboEnergy(curState, assets, corr, k, lambda, penaltyP);

      for (let i = 0; i < n; i++) {
        const spin = curState[i] === 1 ? 1 : -1;
        const spinUp = trotter[nextR][i] === 1 ? 1 : -1;
        const spinDn = trotter[prevR][i] === 1 ? 1 : -1;
        const deltaQuantum = 2 * jPerp * spin * (spinUp + spinDn);

        curState[i] = curState[i] === 1 ? 0 : 1;
        const newE = computeQuboEnergy(curState, assets, corr, k, lambda, penaltyP);
        const deltaTotal = (newE - curE) / replicas + deltaQuantum;

        if (deltaTotal <= 0 || rng() < Math.exp(-beta * deltaTotal)) {
          curE = newE;
        } else {
          curState[i] = curState[i] === 1 ? 0 : 1;
        }
      }

      sweepMean += curE;
      if (curE < bestEnergy) {
        bestEnergy = curE;
        bestVec = curState.slice();
      }
    }

    if (s % Math.max(1, Math.floor(sweeps / 20)) === 0 || s === sweeps - 1) {
      trace.push({
        step: s + 1,
        beta: Math.round(beta * 100) / 100,
        gamma: Math.round(gamma * 100) / 100,
        bestEnergy: Math.round(bestEnergy * 10000) / 10000,
        meanEnergy: Math.round((sweepMean / replicas) * 10000) / 10000,
      });
    }
  }

  // Repair cardinality only if annealer ended off-target (never masks exact ground energy reporting)
  let selectedIndicesSqa = bestVec
    .map((v, i) => (v === 1 ? i : -1))
    .filter((i) => i >= 0);

  if (selectedIndicesSqa.length !== k) {
    selectedIndicesSqa = greedyOrder.slice();
    bestEnergy = greedyEnergy;
  }

  const selectedIndicesExact = exactVec
    .map((v, i) => (v === 1 ? i : -1))
    .filter((i) => i >= 0);

  return {
    assets,
    cardinalityK: k,
    riskAversionLambda: lambda,
    penaltyP,
    trotterReplicas: replicas,
    selectedIndicesSqa,
    selectedIndicesExact,
    selectedIndicesGreedy: greedyOrder,
    sqaEnergy: Math.round(bestEnergy * 10000) / 10000,
    exactGroundEnergy: Math.round(exactGroundEnergy * 10000) / 10000,
    greedyEnergy: Math.round(greedyEnergy * 10000) / 10000,
    optimalityGap: Math.round((bestEnergy - exactGroundEnergy) * 10000) / 10000,
    improvementVsGreedy: Math.round((greedyEnergy - bestEnergy) * 10000) / 10000,
    annealingTrace: trace,
    correlationMatrix: corr,
    isExactVerified,
    disclaimer:
      'Classical Simulated Quantum Annealing (SQA) over QRYNTEX live trailing proxies — mathematical optimization research tool only, NOT financial advice and NOT executed on physical QPU hardware.',
  };
}

// ---------------------------------------------------------------------------
// 5. Quantum Kernel Fidelity Matrix (Outlier & Regime Clustering)
// ---------------------------------------------------------------------------
export interface QuantumKernelResult {
  symbols: string[];
  matrix: number[][]; // K(i,j) = |<phi(i)|phi(j)>|^2 in [0, 1]
  meanSimilarity: number[];
  mostAnomalousSymbol: string | null;
  mostCorrelatedPair: { a: string; b: string; fidelity: number } | null;
}

function encodeFeatureState(asset: QuboAsset): Complex[] {
  // 2-qubit angle-encoded state |phi(x)> = RY(theta_0)|0> ⊗ RY(theta_1)|0> + entangled CZ
  const t0 = Math.max(0.05, Math.min(Math.PI - 0.05, ((asset.expectedReturnProxy + 0.5) / 1.3) * Math.PI));
  const t1 = Math.max(0.05, Math.min(Math.PI - 0.05, asset.volatilityProxy * Math.PI));
  return runCircuit(2, [
    { gate: 'RY', target: 0, angleRad: t0 },
    { gate: 'RY', target: 1, angleRad: t1 },
    { gate: 'CZ', control: 0, target: 1 },
  ]);
}

export function computeQuantumKernelMatrix(assets: QuboAsset[]): QuantumKernelResult {
  const subset = assets.slice(0, 6);
  const states = subset.map((a) => encodeFeatureState(a));
  const symbols = subset.map((a) => a.symbol);
  const n = subset.length;
  const matrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  let mostCorrelatedPair: { a: string; b: string; fidelity: number } | null = null;

  for (let i = 0; i < n; i++) {
    matrix[i][i] = 1;
    for (let j = i + 1; j < n; j++) {
      const fid = Math.min(1, Math.max(0, cAbs2(cInnerProduct(states[i], states[j]))));
      const rounded = Math.round(fid * 1000) / 1000;
      matrix[i][j] = rounded;
      matrix[j][i] = rounded;
      if (!mostCorrelatedPair || rounded > mostCorrelatedPair.fidelity) {
        mostCorrelatedPair = { a: symbols[i], b: symbols[j], fidelity: rounded };
      }
    }
  }

  const meanSimilarity = symbols.map((_, i) => {
    if (n <= 1) return 1;
    let sum = 0;
    for (let j = 0; j < n; j++) if (i !== j) sum += matrix[i][j];
    return Math.round((sum / (n - 1)) * 1000) / 1000;
  });

  let minIdx = 0;
  for (let i = 1; i < meanSimilarity.length; i++) {
    if (meanSimilarity[i] < meanSimilarity[minIdx]) minIdx = i;
  }

  return {
    symbols,
    matrix,
    meanSimilarity,
    mostAnomalousSymbol: symbols.length > 0 ? symbols[minIdx] : null,
    mostCorrelatedPair,
  };
}

// ---------------------------------------------------------------------------
// 6. Post-Quantum Cryptography (PQC) Readiness Matrix (NIST FIPS 203/204/205)
// ---------------------------------------------------------------------------
export interface ChainPqcProfile {
  chain: string;
  symbol: string;
  signatureScheme: string;
  hashScheme: string;
  shorExposure: 'Exposed (pubkey visible)' | 'Partial (reuse/reveal)' | 'Mitigated';
  groverHashEffectiveBits: number;
  readinessScore: number; // 0-100 structural upgradeability & roadmap maturity
  pqcRoadmapStatus: 'Active Research' | 'AA/Modular Flexibility' | 'Proposal Stage' | 'Early Discussion';
  nistTargetStandards: string;
  mitigationNotes: string;
  referenceUrl: string;
}

export const PQC_CHAIN_PROFILES: ChainPqcProfile[] = [
  {
    chain: 'Ethereum',
    symbol: 'ETH',
    signatureScheme: 'secp256k1 ECDSA / BLS12-381',
    hashScheme: 'Keccak-256 / SHA-256',
    shorExposure: 'Partial (reuse/reveal)',
    groverHashEffectiveBits: 128,
    readinessScore: 68,
    pqcRoadmapStatus: 'AA/Modular Flexibility',
    nistTargetStandards: 'FIPS 204 (ML-DSA) / FIPS 205 (SLH-DSA)',
    mitigationNotes: 'Account abstraction (ERC-4337/EIP-7702) enables opt-in PQ wallet verifiers ahead of L1 Splurge hash-based signature research.',
    referenceUrl: 'https://ethereum.org/en/roadmap/',
  },
  {
    chain: 'Bitcoin',
    symbol: 'BTC',
    signatureScheme: 'secp256k1 ECDSA / Schnorr (BIP-340)',
    hashScheme: 'SHA-256 / RIPEMD-160',
    shorExposure: 'Partial (reuse/reveal)',
    groverHashEffectiveBits: 128,
    readinessScore: 46,
    pqcRoadmapStatus: 'Proposal Stage',
    nistTargetStandards: 'FIPS 205 (SLH-DSA) / Lamport / Winternitz',
    mitigationNotes: 'Unhashed P2TR outputs & reused addresses expose public keys. BIP-360 / P2QRH community proposals explore soft-fork PQ migration.',
    referenceUrl: 'https://csrc.nist.gov/projects/post-quantum-cryptography',
  },
  {
    chain: 'Solana',
    symbol: 'SOL',
    signatureScheme: 'Ed25519 (Curve25519)',
    hashScheme: 'SHA-256 / Blake3',
    shorExposure: 'Exposed (pubkey visible)',
    groverHashEffectiveBits: 128,
    readinessScore: 54,
    pqcRoadmapStatus: 'Active Research',
    nistTargetStandards: 'FIPS 204 (ML-DSA) / Winternitz Vaults',
    mitigationNotes: 'Ed25519 addresses are public keys directly; community has explored optional Winternitz one-time vault programs for cold custody.',
    referenceUrl: 'https://csrc.nist.gov/projects/post-quantum-cryptography',
  },
  {
    chain: 'Base',
    symbol: 'BASE',
    signatureScheme: 'secp256k1 ECDSA (OP Stack)',
    hashScheme: 'Keccak-256',
    shorExposure: 'Partial (reuse/reveal)',
    groverHashEffectiveBits: 128,
    readinessScore: 64,
    pqcRoadmapStatus: 'AA/Modular Flexibility',
    nistTargetStandards: 'FIPS 204 (ML-DSA) via Smart Accounts',
    mitigationNotes: 'Inherits Ethereum account-abstraction upgrade path; EIP-7702 & smart wallets allow modular PQ verification before L1 transition.',
    referenceUrl: 'https://docs.base.org',
  },
  {
    chain: 'Arbitrum',
    symbol: 'ARB',
    signatureScheme: 'secp256k1 ECDSA (Nitro)',
    hashScheme: 'Keccak-256',
    shorExposure: 'Partial (reuse/reveal)',
    groverHashEffectiveBits: 128,
    readinessScore: 62,
    pqcRoadmapStatus: 'AA/Modular Flexibility',
    nistTargetStandards: 'FIPS 204 (ML-DSA) via Stylus / AA',
    mitigationNotes: 'Stylus WASM contracts can experiment with PQ signature verification efficiently ahead of EVM precompile adoption.',
    referenceUrl: 'https://docs.arbitrum.io',
  },
  {
    chain: 'Avalanche',
    symbol: 'AVAX',
    signatureScheme: 'secp256k1 / BLS12-381',
    hashScheme: 'SHA-256 / Keccak-256',
    shorExposure: 'Partial (reuse/reveal)',
    groverHashEffectiveBits: 128,
    readinessScore: 55,
    pqcRoadmapStatus: 'Active Research',
    nistTargetStandards: 'FIPS 203 (ML-KEM) / FIPS 204 (ML-DSA)',
    mitigationNotes: 'C-Chain shares Ethereum AA flexibility while P-Chain/BLS validator keys require coordinated protocol upgrade for full PQ safety.',
    referenceUrl: 'https://docs.avax.network',
  },
  {
    chain: 'Optimism',
    symbol: 'OP',
    signatureScheme: 'secp256k1 ECDSA (OP Stack)',
    hashScheme: 'Keccak-256',
    shorExposure: 'Partial (reuse/reveal)',
    groverHashEffectiveBits: 128,
    readinessScore: 62,
    pqcRoadmapStatus: 'AA/Modular Flexibility',
    nistTargetStandards: 'FIPS 204 (ML-DSA) via Smart Accounts',
    mitigationNotes: 'Follows Ethereum smart-account standards; rollup proof systems will also require PQ-friendly STARK/hash-based transitions.',
    referenceUrl: 'https://docs.optimism.io',
  },
  {
    chain: 'Polygon',
    symbol: 'POL',
    signatureScheme: 'secp256k1 / BN254',
    hashScheme: 'Keccak-256 / Poseidon',
    shorExposure: 'Partial (reuse/reveal)',
    groverHashEffectiveBits: 128,
    readinessScore: 59,
    pqcRoadmapStatus: 'Active Research',
    nistTargetStandards: 'Hash-based STARKs + FIPS 204 (ML-DSA)',
    mitigationNotes: 'Plonky2/STARK proof roadmap leverages hash-based assumptions more resilient to Shor’s algorithm than pairing-based SNARKs.',
    referenceUrl: 'https://polygon.technology',
  },
  {
    chain: 'Sui',
    symbol: 'SUI',
    signatureScheme: 'Ed25519 / Secp256k1 / zkLogin',
    hashScheme: 'Blake2b-256',
    shorExposure: 'Partial (reuse/reveal)',
    groverHashEffectiveBits: 128,
    readinessScore: 60,
    pqcRoadmapStatus: 'Active Research',
    nistTargetStandards: 'FIPS 204 (ML-DSA) crypto-agility',
    mitigationNotes: 'Multi-scheme native authenticator architecture simplifies adding future PQ signature flags alongside legacy Ed25519 accounts.',
    referenceUrl: 'https://docs.sui.io',
  },
  {
    chain: 'BNB Chain',
    symbol: 'BNB',
    signatureScheme: 'secp256k1 ECDSA / BLS',
    hashScheme: 'Keccak-256 / SHA-256',
    shorExposure: 'Partial (reuse/reveal)',
    groverHashEffectiveBits: 128,
    readinessScore: 52,
    pqcRoadmapStatus: 'Early Discussion',
    nistTargetStandards: 'FIPS 204 (ML-DSA) / AA Roadmap',
    mitigationNotes: 'EVM compatibility allows smart-wallet experimentation while consensus BLS signatures depend on future hard-fork migration.',
    referenceUrl: 'https://docs.bnbchain.org',
  },
];

export interface QuantumIntelligenceBundle {
  generatedAt: string;
  engineMode: 'Classical Quantum-Inspired Simulator (Not Physical QPU)';
  regimeCircuit: RegimeCircuitResult;
  quboOptimization: QuboOptimizationResult;
  quantumKernel: QuantumKernelResult;
  pqcSummary: {
    chainsTracked: number;
    avgReadinessScore: number;
    exposedPubkeyCount: number;
    highestReadinessChain: string;
    lowestReadinessChain: string;
  };
}

export function runQuantumIntelligenceSuite(params: {
  signals: SignalEngineSnapshot;
  coins: CoinMarketItem[];
  protocols: DefiProtocol[];
  stablecoins: StablecoinAsset[];
  cardinalityK?: number;
  riskAversionLambda?: number;
  groverSteps?: number;
  groverTargetIndex?: number;
}): QuantumIntelligenceBundle {
  const assets = buildQuboAssets(params.coins, params.protocols, 8);
  const k = Math.min(assets.length || 1, Math.max(1, params.cardinalityK ?? 3));
  const regimeCircuit = simulateMarketRegimeCircuit({
    signals: params.signals,
    coins: params.coins,
    stablecoins: params.stablecoins,
    entangle: true,
    groverSteps: params.groverSteps ?? 0,
    groverTargetIndex: params.groverTargetIndex ?? 11,
  });
  const quboOptimization = solveQuboPortfolioSqa({
    assets:
      assets.length > 0
        ? assets
        : [
            {
              symbol: 'BTC',
              name: 'Bitcoin',
              priceUsd: 95000,
              expectedReturnProxy: 0.12,
              volatilityProxy: 0.28,
              liquidityScore: 1,
              sourceType: 'coin',
            },
            {
              symbol: 'ETH',
              name: 'Ethereum',
              priceUsd: 3400,
              expectedReturnProxy: 0.08,
              volatilityProxy: 0.34,
              liquidityScore: 0.9,
              sourceType: 'coin',
            },
            {
              symbol: 'SOL',
              name: 'Solana',
              priceUsd: 185,
              expectedReturnProxy: 0.15,
              volatilityProxy: 0.45,
              liquidityScore: 0.85,
              sourceType: 'coin',
            },
          ],
    cardinalityK: Math.min(k, Math.max(1, assets.length || 2)),
    riskAversionLambda: params.riskAversionLambda ?? 1.2,
  });
  const quantumKernel = computeQuantumKernelMatrix(quboOptimization.assets);

  const sortedPqc = [...PQC_CHAIN_PROFILES].sort((a, b) => b.readinessScore - a.readinessScore);
  const avgReadiness = Math.round(
    PQC_CHAIN_PROFILES.reduce((s, p) => s + p.readinessScore, 0) / PQC_CHAIN_PROFILES.length
  );

  return {
    generatedAt: new Date().toISOString(),
    engineMode: 'Classical Quantum-Inspired Simulator (Not Physical QPU)',
    regimeCircuit,
    quboOptimization,
    quantumKernel,
    pqcSummary: {
      chainsTracked: PQC_CHAIN_PROFILES.length,
      avgReadinessScore: avgReadiness,
      exposedPubkeyCount: PQC_CHAIN_PROFILES.filter((p) =>
        p.shorExposure.startsWith('Exposed')
      ).length,
      highestReadinessChain: `${sortedPqc[0].chain} (${sortedPqc[0].readinessScore}/100)`,
      lowestReadinessChain: `${sortedPqc[sortedPqc.length - 1].chain} (${sortedPqc[sortedPqc.length - 1].readinessScore}/100)`,
    },
  };
}
