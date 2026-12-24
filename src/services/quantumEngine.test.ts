/**
 * Automated Unit Tests — Quantum-Inspired Engine & 10-Agent Autonomous Coordinator
 * Verifies exact unitary norm conservation, Bell-state maximal entanglement,
 * Grover amplitude amplification, SQA QUBO cardinality & exact ground-state bound,
 * quantum kernel symmetry, NIST PQC references, and bounded 10-agent execution.
 */
import assert from 'node:assert/strict';
import {
  PQC_CHAIN_PROFILES,
  applyGate,
  applyGroverIteration,
  buildQuboAssets,
  cAbs2,
  computeQuantumKernelMatrix,
  createZeroState,
  runCircuit,
  runQuantumIntelligenceSuite,
  singleQubitEntanglementEntropy,
  simulateMarketRegimeCircuit,
  solveQuboPortfolioSqa,
  stateNormSquared,
  type QuboAsset,
} from './quantumEngine';
import { runAutonomousIntelligenceCycle } from './agentCoordinator';
import { clearIntelligenceMemory, getAgentRunHistory } from './intelligenceMemory';
import type { CoinMarketItem, DefiProtocol, MasterConfig, StablecoinAsset } from '../types';
import type { SignalEngineSnapshot } from './signalEngine';
import type { IntelligenceGraphSnapshot } from './intelligenceGraph';
import type { DiscoveryInput } from './discoveryEngine';

// Minimal in-memory localStorage mock for Node/tsx execution
const memStore = new Map<string, string>();
Object.defineProperty(globalThis, 'window', {
  configurable: true,
  value: {
    localStorage: {
      getItem: (k: string) => memStore.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memStore.set(k, v);
      },
      removeItem: (k: string) => {
        memStore.delete(k);
      },
    },
  },
});

const sampleCoins: CoinMarketItem[] = [
  {
    id: 'bitcoin',
    symbol: 'btc',
    name: 'Bitcoin',
    image: '',
    current_price: 96000,
    market_cap: 1_900_000_000_000,
    market_cap_rank: 1,
    total_volume: 42_000_000_000,
    price_change_percentage_24h: 2.1,
    circulating_supply: 19_800_000,
  },
  {
    id: 'ethereum',
    symbol: 'eth',
    name: 'Ethereum',
    image: '',
    current_price: 3450,
    market_cap: 415_000_000_000,
    market_cap_rank: 2,
    total_volume: 21_000_000_000,
    price_change_percentage_24h: 1.4,
    circulating_supply: 120_000_000,
  },
  {
    id: 'solana',
    symbol: 'sol',
    name: 'Solana',
    image: '',
    current_price: 192,
    market_cap: 92_000_000_000,
    market_cap_rank: 4,
    total_volume: 5_200_000_000,
    price_change_percentage_24h: 4.3,
    circulating_supply: 480_000_000,
  },
  {
    id: 'chainlink',
    symbol: 'link',
    name: 'Chainlink',
    image: '',
    current_price: 22.5,
    market_cap: 14_000_000_000,
    market_cap_rank: 12,
    total_volume: 950_000_000,
    price_change_percentage_24h: -0.9,
    circulating_supply: 620_000_000,
  },
  {
    id: 'arbitrum',
    symbol: 'arb',
    name: 'Arbitrum',
    image: '',
    current_price: 0.92,
    market_cap: 3_700_000_000,
    market_cap_rank: 35,
    total_volume: 480_000_000,
    price_change_percentage_24h: -3.2,
    circulating_supply: 4_000_000_000,
  },
  {
    id: 'tether',
    symbol: 'usdt',
    name: 'Tether',
    image: '',
    current_price: 1.0,
    market_cap: 138_000_000_000,
    market_cap_rank: 3,
    total_volume: 65_000_000_000,
    price_change_percentage_24h: 0.01,
    circulating_supply: 138_000_000_000,
  },
];

const sampleProtocols: DefiProtocol[] = [
  {
    id: 'aave',
    name: 'Aave',
    symbol: 'AAVE',
    category: 'Lending',
    chains: ['Ethereum', 'Arbitrum', 'Base'],
    tvl: 22_000_000_000,
    change_1d: 1.2,
    change_7d: 5.4,
    url: 'https://aave.com',
  },
  {
    id: 'lido',
    name: 'Lido',
    symbol: 'LDO',
    category: 'Liquid Staking',
    chains: ['Ethereum'],
    tvl: 31_000_000_000,
    change_1d: 0.4,
    change_7d: 2.1,
    url: 'https://lido.fi',
  },
];

const sampleStablecoins: StablecoinAsset[] = [
  {
    id: 'usdc',
    name: 'USD Coin',
    symbol: 'USDC',
    pegType: 'peggedUSD',
    pegMechanism: 'fiat-backed',
    circulatingUsd: 42_000_000_000,
    price: 1.0,
    change24hPct: 0.01,
    chainsCount: 16,
  },
  {
    id: 'dai',
    name: 'DAI',
    symbol: 'DAI',
    pegType: 'peggedUSD',
    pegMechanism: 'crypto-backed',
    circulatingUsd: 5_200_000_000,
    price: 0.9995,
    change24hPct: -0.02,
    chainsCount: 8,
  },
];

const sampleSignals = {
  generatedAt: '2026-12-24T00:00:00.000Z',
  marketRegime: {
    regime: 'Risk-On Expansion',
    compositeScore: 68,
    confidence: 82,
    summary: 'Breadth and TVL velocity remain constructive.',
    signals: [
      { label: 'BTC Momentum', value: 'Positive', direction: 'bullish', weight: 0.3 },
      { label: 'Stablecoin Peg', value: 'Stable', direction: 'bullish', weight: 0.2 },
    ],
  },
  ecosystemMomentum: [
    {
      chain: 'Ethereum',
      tvl: 65_000_000_000,
      avgChange7d: 3.8,
      protocolCount: 400,
      momentumScore: 71,
      status: 'Accelerating',
    },
    {
      chain: 'Base',
      tvl: 4_200_000_000,
      avgChange7d: 9.2,
      protocolCount: 150,
      momentumScore: 84,
      status: 'Accelerating',
    },
  ],
  narratives: [
    {
      id: 'ai-agents',
      name: 'AI Agents & Autonomous DeFi',
      score: 76,
      confidenceScore: 81,
      stage: 'Confirmed Trend',
      independentSourceCount: 4,
      evidenceKeywords: ['agent', 'autonomous'],
      whyTriggered: 'Strong multi-source coverage across RSS and protocols.',
      supportingEvidence: [
        { source: 'CoinDesk', url: 'https://www.coindesk.com', title: 'Autonomous agents update' },
      ],
    },
  ],
  anomalies: [],
} as unknown as SignalEngineSnapshot;

const emptyGraph = {
  nodes: [],
  edges: [],
  nodesById: new Map(),
  stats: {
    totalNodes: 0,
    totalEdges: 0,
    nodesWithContradictions: 0,
    nodesWithMissingEvidence: 0,
    byType: {},
  },
} as unknown as IntelligenceGraphSnapshot;

const emptyConfig = {
  featuredProjects: [],
  campaigns: [],
  airdrops: [],
  grants: [],
  launchpads: [],
  tokenUnlocks: [],
  vcs: [],
  exchanges: [],
  sources: [],
  news: [],
  events: [],
  tools: [],
  ecosystems: [],
  team: [],
} as unknown as MasterConfig;

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

function assertClose(actual: number, expected: number, tol = 1e-9, msg?: string) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    msg ?? `Expected ${actual} to be within ${tol} of ${expected}`
  );
}

test('1. Preserves exact unit norm across all unitary gates and Grover iterations', () => {
  let state = runCircuit(4, [
    { gate: 'H', target: 0 },
    { gate: 'RX', target: 1, angleRad: 0.73 },
    { gate: 'RY', target: 2, angleRad: 1.42 },
    { gate: 'RZ', target: 3, angleRad: 2.15 },
    { gate: 'X', target: 1 },
    { gate: 'Z', target: 2 },
    { gate: 'CNOT', control: 0, target: 1 },
    { gate: 'CZ', control: 2, target: 3 },
  ]);
  assertClose(stateNormSquared(state), 1, 1e-10);

  state = applyGroverIteration(state, 11);
  assertClose(stateNormSquared(state), 1, 1e-10);

  const zero = createZeroState(2);
  const flipped = applyGate(zero, 2, { gate: 'X', target: 0 });
  assertClose(cAbs2(flipped[1]), 1, 1e-12);
});

test('2. Produces exact Bell state probabilities and maximal entanglement entropy', () => {
  const bell = runCircuit(2, [
    { gate: 'H', target: 0 },
    { gate: 'CNOT', control: 0, target: 1 },
  ]);
  assertClose(cAbs2(bell[0]), 0.5, 1e-10);
  assertClose(cAbs2(bell[1]), 0, 1e-10);
  assertClose(cAbs2(bell[2]), 0, 1e-10);
  assertClose(cAbs2(bell[3]), 0.5, 1e-10);
  assertClose(singleQubitEntanglementEntropy(bell, 2, 0), 1, 1e-10);
  assertClose(singleQubitEntanglementEntropy(bell, 2, 1), 1, 1e-10);
});

test('3. Amplifies target basis probability using Grover iterations (N=16)', () => {
  const uniform = runCircuit(4, [
    { gate: 'H', target: 0 },
    { gate: 'H', target: 1 },
    { gate: 'H', target: 2 },
    { gate: 'H', target: 3 },
  ]);
  const targetIdx = 11;
  let state = uniform;
  for (let i = 0; i < 3; i++) state = applyGroverIteration(state, targetIdx);
  const targetProb = cAbs2(state[targetIdx]);
  assert.ok(targetProb > 0.9, `Expected Grover prob > 0.9, got ${targetProb}`);
  assert.ok(targetProb > 1 / 16);
  assertClose(stateNormSquared(state), 1, 1e-10);
});

test('4. Simulates live 4-qubit market regime circuit with zero vs positive entanglement', () => {
  const unentangled = simulateMarketRegimeCircuit({
    signals: sampleSignals,
    coins: sampleCoins,
    stablecoins: sampleStablecoins,
    entangle: false,
    groverSteps: 0,
    groverTargetIndex: 11,
  });
  const entangled = simulateMarketRegimeCircuit({
    signals: sampleSignals,
    coins: sampleCoins,
    stablecoins: sampleStablecoins,
    entangle: true,
    groverSteps: 0,
    groverTargetIndex: 11,
  });
  assertClose(unentangled.meanEntanglementBits, 0, 1e-6);
  assert.ok(entangled.meanEntanglementBits > 0.01);
  assertClose(entangled.normSquared, 1, 1e-10);
  const probSum = entangled.basisStates.reduce((s, b) => s + b.probability, 0);
  assertClose(probSum, 1, 1e-8);
});

test('5. Solves QUBO portfolio selection with SQA respecting cardinality and exact bound', () => {
  const assets: QuboAsset[] = buildQuboAssets(sampleCoins, sampleProtocols, 6);
  assert.equal(assets.some((a) => a.symbol === 'USDT'), false);

  const runA = solveQuboPortfolioSqa({
    assets,
    cardinalityK: 3,
    riskAversionLambda: 1.4,
    trotterReplicas: 8,
    sweeps: 80,
    seed: 42,
  });
  const runB = solveQuboPortfolioSqa({
    assets,
    cardinalityK: 3,
    riskAversionLambda: 1.4,
    trotterReplicas: 8,
    sweeps: 80,
    seed: 42,
  });

  assert.equal(runA.isExactVerified, true);
  assert.equal(runA.selectedIndicesSqa.length, 3);
  assert.equal(runA.selectedIndicesExact.length, 3);
  assert.ok(runA.sqaEnergy >= runA.exactGroundEnergy - 1e-9);
  assert.ok(runA.optimalityGap >= -1e-9);
  assert.ok(runA.annealingTrace.length > 5);
  assert.ok(runA.annealingTrace.every((pt) => Number.isFinite(pt.bestEnergy)));
  assert.equal(runA.sqaEnergy, runB.sqaEnergy);
});

test('6. Computes symmetric bounded quantum kernel fidelity matrix with unit diagonal', () => {
  const assets = buildQuboAssets(sampleCoins, sampleProtocols, 6);
  const kernel = computeQuantumKernelMatrix(assets);
  const n = kernel.symbols.length;
  assert.equal(n, 6);
  for (let i = 0; i < n; i++) {
    assert.equal(kernel.matrix[i][i], 1);
    for (let j = 0; j < n; j++) {
      assert.equal(kernel.matrix[i][j], kernel.matrix[j][i]);
      assert.ok(kernel.matrix[i][j] >= 0 && kernel.matrix[i][j] <= 1);
    }
  }
  assert.ok(kernel.mostAnomalousSymbol);
  assert.ok(kernel.mostCorrelatedPair);
});

test('7. Maintains valid HTTPS references and honest PQC profiles across 10 chains', () => {
  assert.equal(PQC_CHAIN_PROFILES.length, 10);
  for (const p of PQC_CHAIN_PROFILES) {
    assert.ok(p.referenceUrl.startsWith('https://'));
    assert.ok(p.readinessScore >= 0 && p.readinessScore <= 100);
    assert.ok(p.groverHashEffectiveBits > 0);
    assert.notEqual(p.shorExposure, 'Mitigated');
  }
});

test('8. Labels full suite strictly as classical quantum-inspired simulation', () => {
  const bundle = runQuantumIntelligenceSuite({
    signals: sampleSignals,
    coins: sampleCoins,
    protocols: sampleProtocols,
    stablecoins: sampleStablecoins,
  });
  assert.equal(bundle.engineMode, 'Classical Quantum-Inspired Simulator (Not Physical QPU)');
  assert.equal(bundle.pqcSummary.chainsTracked, 10);
  assert.ok(bundle.pqcSummary.exposedPubkeyCount >= 1);
});

test('9. Executes all 10 agents publicly as OptimizationAgent with zero quantum leakage & persisted history', () => {
  clearIntelligenceMemory();
  const input: DiscoveryInput = {
    config: emptyConfig,
    graph: emptyGraph,
    signals: sampleSignals,
    coins: sampleCoins,
    protocols: sampleProtocols,
    stablecoins: sampleStablecoins,
    vcRaises: [],
    cryptoNews: [],
    anomalies: [],
  };

  const first = runAutonomousIntelligenceCycle(input, { mission: 'security_risk_audit' });
  assert.equal(first.agentReports.length, 10);
  assert.ok(first.agentReports.some((r) => r.agent === 'OptimizationAgent' && r.status === 'completed'));
  assert.equal(first.blackboard.writeBoundary, 'candidate_only');
  assert.ok(first.blackboard.stepCount <= first.blackboard.maxSteps);
  assert.ok(first.blackboard.consensusScore >= 20 && first.blackboard.consensusScore <= 100);
  assert.ok(first.blackboard.replanSuggestions.length >= 1);
  assert.ok(first.optimizationSummary.basketSymbols.length === 3);
  assert.equal(first.optimizationSummary.chainsAudited, 10);
  assert.equal(first.deltaFromPrevious.previousRunId, null);

  // Confirm internal solver terminology never leaks into public-facing agent text
  const publicBlob = JSON.stringify({
    agentReports: first.agentReports,
    observations: first.blackboard.observations,
    critiqueNotes: first.blackboard.critiqueNotes,
    replanSuggestions: first.blackboard.replanSuggestions,
    optimizationSummary: first.optimizationSummary,
  });
  assert.ok(
    !/\b(quantum|qubit|qubo|grover|sqa|pqc|shor|trotter|fips 20[345]|qpu)\b/i.test(publicBlob),
    `Found leaked internal terminology in public agent output: ${publicBlob}`
  );

  const second = runAutonomousIntelligenceCycle(input, {
    mission: 'risk_defense',
    previousRun: first,
  });
  assert.equal(second.deltaFromPrevious.previousRunId, first.blackboard.runId);
  assert.equal(second.blackboard.mission, 'risk_defense');
  assert.equal(second.optimizationSummary.riskAversionLambda, 2.6);

  const history = getAgentRunHistory(10);
  assert.ok(history.length >= 2);
  assert.equal(history[0].runId, second.blackboard.runId);
  assert.equal(history[1].runId, first.blackboard.runId);
});

console.log(`Passed ${passed}/9 internal engine & 10-agent coordinator unit tests.`);
