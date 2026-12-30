import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Coins, Cpu, ExternalLink, Fuel, Layers, Network, RefreshCw, Search, Sparkles } from 'lucide-react';
import { DEFAULT_ECOSYSTEM_PROFILES } from '../../data/projectsData';
import type {
  BitcoinMempoolStats,
  ChainKey,
  ChainTvlItem,
  GasMatrixEntry,
  ProjectProfile,
  SolanaPerfStats,
  StablecoinChainSupplyItem,
} from '../../types';
import { formatUsd } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import {
  fetchBitcoinMempoolStats,
  fetchSolanaNetworkPerf,
  fetchStablecoinChainLiquidity,
  getModuleProvenance,
} from '../../services/api';
import { DataProvenanceBadge } from '../DataProvenanceBadge';
import { EvidenceBadge } from '../EvidenceBadge';
import { ChainTvlDominanceBar } from '../Infographics';

interface EcosystemsHubProps {
  chainTvls: ChainTvlItem[];
  gasMatrix: GasMatrixEntry[];
  projects: ProjectProfile[];
  onSelectChain: (chain: ChainKey) => void;
  onSelectProject: (project: ProjectProfile) => void;
  onAskIntelligence?: (question: string) => void;
}

export const EcosystemsHub: React.FC<EcosystemsHubProps> = ({
  chainTvls,
  gasMatrix,
  projects,
  onSelectChain,
  onSelectProject,
  onAskIntelligence,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Layer-1' | 'Layer-2 Rollup'>('All');
  const [search, setSearch] = useState('');
  const [btcMempool, setBtcMempool] = useState<BitcoinMempoolStats | null>(null);
  const [solanaPerf, setSolanaPerf] = useState<SolanaPerfStats | null>(null);
  const [stablecoinChains, setStablecoinChains] = useState<StablecoinChainSupplyItem[]>([]);
  const [syncingLive, setSyncingLive] = useState(false);

  const loadEcosystemTelemetry = useCallback(async () => {
    setSyncingLive(true);
    try {
      const [btcRes, solRes, stableRes] = await Promise.all([
        fetchBitcoinMempoolStats().catch(() => null),
        fetchSolanaNetworkPerf().catch(() => null),
        fetchStablecoinChainLiquidity().catch(() => ({ data: [], isLive: false })),
      ]);
      if (btcRes) setBtcMempool(btcRes);
      if (solRes) setSolanaPerf(solRes);
      if (stableRes.data.length > 0) setStablecoinChains(stableRes.data);
    } finally {
      setSyncingLive(false);
    }
  }, []);

  useEffect(() => {
    void loadEcosystemTelemetry();
  }, [loadEcosystemTelemetry]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return DEFAULT_ECOSYSTEM_PROFILES.filter((eco) => {
      if (categoryFilter !== 'All' && eco.category !== categoryFilter) return false;
      if (q) {
        const hay = `${eco.name} ${eco.consensusOrStack} ${eco.topProtocols.join(' ')} ${eco.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [categoryFilter, search]);

  const findProjectByName = (label: string): ProjectProfile | undefined => {
    const lower = label.toLowerCase();
    return projects.find(
      (p) => p.name.toLowerCase().includes(lower) || p.slug.toLowerCase() === lower
    );
  };

  const topStableChain = stablecoinChains[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Blockchain Ecosystems &amp; Architecture Hub
            </h2>
            <DataProvenanceBadge
              provenance={getModuleProvenance(
                ['src-defillama', 'src-defillama-stablecoin-chains', 'src-mempool-space', 'src-solana-publicnode'],
                'DefiLlama & Public RPCs'
              )}
              compact
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Chain-neutral intelligence comparing Layer-1 &amp; Layer-2 networks by live DefiLlama TVL, on-chain stablecoin liquidity, Bitcoin/Solana telemetry, and gas fees.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['All', 'Layer-1', 'Layer-2 Rollup'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setCategoryFilter(tab)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                categoryFilter === tab
                  ? 'bg-[#0052FF] border-[#0052FF] text-white'
                  : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
              }`}
            >
              {tab}
            </button>
          ))}
          <div className="relative w-full sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search network or stack..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadEcosystemTelemetry()}
            disabled={syncingLive}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingLive ? 'animate-spin' : ''}`} />
            <span>Sync Telemetry</span>
          </button>
        </div>
      </div>

      {/* Live L1 Network & Stablecoin Liquidity Telemetry Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <a
          href={sanitizeExternalUrl('https://mempool.space')}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => openExternalUrl(e, 'https://mempool.space')}
          className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Cpu className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>Bitcoin L1 Mempool</span>
            </span>
            <span className="text-xs font-mono text-teal-600 dark:text-[#14B8A6]">
              {btcMempool?.isLive ? 'Live · Mempool.space' : 'Loading...'}
            </span>
          </div>
          <div className="flex items-baseline justify-between font-mono tabular-nums text-sm">
            <span className="font-bold text-slate-900 dark:text-white">
              {btcMempool ? `Block #${btcMempool.blockHeight.toLocaleString()}` : '—'}
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {btcMempool ? `${btcMempool.fastestFeeSatVb} sat/vB fast · ${btcMempool.economyFeeSatVb} econ` : '—'}
            </span>
          </div>
        </a>

        <a
          href={sanitizeExternalUrl('https://explorer.solana.com')}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => openExternalUrl(e, 'https://explorer.solana.com')}
          className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Activity className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>Solana Mainnet Perf</span>
            </span>
            <span className="text-xs font-mono text-teal-600 dark:text-[#14B8A6]">
              {solanaPerf?.isLive ? 'Live · PublicNode RPC' : 'Loading...'}
            </span>
          </div>
          <div className="flex items-baseline justify-between font-mono tabular-nums text-sm">
            <span className="font-bold text-slate-900 dark:text-white">
              {solanaPerf ? `${solanaPerf.tps.toLocaleString()} non-vote TPS` : '—'}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {solanaPerf ? `Slot ${solanaPerf.slot.toLocaleString()}` : '—'}
            </span>
          </div>
        </a>

        <a
          href={sanitizeExternalUrl('https://defillama.com/stablecoins/chains')}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => openExternalUrl(e, 'https://defillama.com/stablecoins/chains')}
          className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Coins className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
              <span>Top Stablecoin Chain</span>
            </span>
            <span className="text-xs font-mono text-teal-600 dark:text-[#14B8A6]">
              {stablecoinChains.length > 0 ? `Live · ${stablecoinChains.length} Chains` : 'Loading...'}
            </span>
          </div>
          <div className="flex items-baseline justify-between font-mono tabular-nums text-sm">
            <span className="font-bold text-slate-900 dark:text-white">
              {topStableChain ? topStableChain.name : '—'}
            </span>
            <span className="text-xs text-emerald-600 dark:text-[#10B981] font-semibold">
              {topStableChain ? formatUsd(topStableChain.totalCirculatingUsd, true) : '—'}
            </span>
          </div>
        </a>
      </div>

      <ChainTvlDominanceBar chainTvls={chainTvls} />

      {/* Live Gas Efficiency vs Stablecoin Liquidity per Chain */}
      {(gasMatrix.length > 0 || stablecoinChains.length > 0) && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {gasMatrix.length > 0 && (
            <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Fuel className="w-4 h-4 text-[#F59E0B]" />
                    <span>Live Transfer Fee Efficiency (Cheapest First)</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Estimated native transfer USD cost from live RPC gas feeds
                  </p>
                </div>
                {onAskIntelligence && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskIntelligence(
                        `Compare L1 and L2 ecosystems using live TVL (${chainTvls.slice(0, 5).map((c) => `${c.name} ${formatUsd(c.tvl, true)}`).join(', ')}) and transfer costs (${gasMatrix.slice(0, 5).map((g) => `${g.name} $${g.transferUsd.toFixed(4)}`).join(', ')}). Which networks lead in capital efficiency?`
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Compare with AI</span>
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {(() => {
                  const sortedGas = [...gasMatrix]
                    .sort((a, b) => a.transferUsd - b.transferUsd)
                    .slice(0, 6);
                  const maxFee = Math.max(0.0001, ...sortedGas.map((g) => g.transferUsd));
                  return sortedGas.map((g) => {
                    const pct = Math.max(4, (g.transferUsd / maxFee) * 100);
                    return (
                      <div key={g.chainKey} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {g.name}{' '}
                            <span className="font-mono text-slate-400 text-[11px]">
                              {g.gwei.toFixed(2)} Gwei
                            </span>
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-[#10B981]">
                            {g.transferUsd < 0.001
                              ? `<$0.001`
                              : `$${g.transferUsd.toFixed(4)}`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#070B12] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#10B981]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          )}

          {stablecoinChains.length > 0 && (
            <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
                  <span>Stablecoin Liquidity by Network</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Live on-chain dollar settlement supply (DefiLlama)
                </p>
              </div>
              <div className="space-y-2">
                {(() => {
                  const top6 = stablecoinChains.slice(0, 6);
                  const maxUsd = Math.max(1, ...top6.map((c) => c.totalCirculatingUsd));
                  const sumTop = stablecoinChains.reduce(
                    (s, c) => s + c.totalCirculatingUsd,
                    0
                  );
                  return top6.map((c) => {
                    const share = sumTop > 0 ? (c.totalCirculatingUsd / sumTop) * 100 : 0;
                    return (
                      <div key={c.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {c.name}
                          </span>
                          <span className="font-mono tabular-nums text-slate-900 dark:text-white shrink-0">
                            {formatUsd(c.totalCirculatingUsd, true)}{' '}
                            <span className="text-slate-500 dark:text-slate-400">
                              {share.toFixed(1)}%
                            </span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#070B12] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#0052FF] dark:bg-[#38BDF8]"
                            style={{
                              width: `${Math.max(4, (c.totalCirculatingUsd / maxUsd) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Multi-Chain Transfer Gas Cost Comparator */}
      {gasMatrix.length > 0 && (() => {
        const sortedGas = [...gasMatrix]
          .filter((g) => Number.isFinite(g.transferUsd) && g.transferUsd >= 0)
          .sort((a, b) => a.transferUsd - b.transferUsd);
        const maxGasUsd = Math.max(0.0001, ...sortedGas.map((g) => g.transferUsd));
        const cheapest = sortedGas[0];
        const costliest = sortedGas[sortedGas.length - 1];
        const savingsPct =
          cheapest && costliest && costliest.transferUsd > cheapest.transferUsd
            ? Math.round((1 - cheapest.transferUsd / costliest.transferUsd) * 100)
            : 0;
        return (
          <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Fuel className="w-4 h-4 text-[#0052FF]" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Live Multi-Chain Transfer Gas Cost Comparator
                  </h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Standard native transfer fees ranked cheapest to costliest. Click any chain to switch your active workspace filter.
                  {savingsPct > 0 && cheapest && costliest
                    ? ` ${cheapest.name} is ~${savingsPct}% cheaper than ${costliest.name} right now.`
                    : ''}
                </p>
              </div>
              {onAskIntelligence && cheapest && costliest && (
                <button
                  type="button"
                  onClick={() =>
                    onAskIntelligence(
                      `Compare current multi-chain gas fees: cheapest ${cheapest.name} ($${cheapest.transferUsd.toFixed(4)}) vs highest ${costliest.name} ($${costliest.transferUsd.toFixed(4)}). Which networks make the most sense for frequent DeFi rebalancing right now?`
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline whitespace-nowrap self-start sm:self-auto"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Ask AI</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {sortedGas.map((entry, idx) => {
                const barWidth = Math.max(4, Math.min(100, (entry.transferUsd / maxGasUsd) * 100));
                const isLowest = idx === 0;
                const formattedUsd =
                  entry.transferUsd < 0.01
                    ? `$${entry.transferUsd.toFixed(4)}`
                    : `$${entry.transferUsd.toFixed(3)}`;
                return (
                  <button
                    key={entry.chainKey}
                    type="button"
                    onClick={() => onSelectChain(entry.chainKey)}
                    className="text-left p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {idx + 1}. {entry.name}
                      </span>
                      <span
                        className={`font-mono tabular-nums font-bold shrink-0 ${
                          isLowest
                            ? 'text-emerald-600 dark:text-[#10B981]'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {formattedUsd}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                      <div
                        style={{ width: `${barWidth}%` }}
                        className={`h-full rounded-full ${
                          isLowest ? 'bg-[#10B981]' : 'bg-[#0052FF] dark:bg-[#38BDF8]'
                        }`}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>
                        {entry.gwei >= 1 ? entry.gwei.toFixed(1) : entry.gwei.toFixed(3)} Gwei · {entry.nativeSymbol}
                      </span>
                      <span className="font-sans">
                        {entry.isLive ? 'Live RPC' : 'Ref est.'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })()}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {filtered.map((eco) => {
          const tvlMatch = chainTvls.find(
            (c) =>
              c.name.toLowerCase() === eco.name.toLowerCase() ||
              (eco.key === 'bnb' && c.name.toLowerCase() === 'bsc')
          );
          const stableMatch = stablecoinChains.find(
            (s) =>
              s.name.toLowerCase() === eco.name.toLowerCase() ||
              (eco.key === 'bnb' && s.name.toLowerCase() === 'bsc')
          );
          const gasMatch = gasMatrix.find((g) => g.chainKey === eco.key);

          return (
            <article
              key={eco.key}
              className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-4 shadow-xs"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Network className="w-4 h-4 text-[#0052FF]" />
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {eco.name}
                      </h3>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        · {eco.category}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {eco.consensusOrStack}
                    </p>
                  </div>
                  <EvidenceBadge status={eco.evidenceStatus} compact />
                </div>

                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
                  {eco.summary}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Live DeFi TVL</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {tvlMatch ? formatUsd(tvlMatch.tvl, true) : 'Indexed / Pre-Mainnet'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Stablecoins</div>
                    <div className="font-mono font-semibold text-[#0052FF] dark:text-[#38BDF8] mt-0.5 tabular-nums">
                      {stableMatch ? formatUsd(stableMatch.totalCirculatingUsd, true) : '—'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Gas Token</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                      {eco.nativeToken}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Fuel className="w-3 h-3 text-[#10B981]" />
                      <span>21k Fee</span>
                    </div>
                    <div className="font-mono font-semibold text-[#10B981] mt-0.5 tabular-nums">
                      {gasMatch
                        ? gasMatch.transferUsd < 0.01
                          ? '<$0.01'
                          : formatUsd(gasMatch.transferUsd)
                        : 'Low Fee / N/A'}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Anchor Protocols &amp; Grants ({eco.grantsProgram})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {eco.topProtocols.map((protoName) => {
                      const matched = findProjectByName(protoName);
                      if (matched) {
                        return (
                          <button
                            key={protoName}
                            type="button"
                            onClick={() => onSelectProject(matched)}
                            className="px-2 py-0.5 rounded bg-blue-50 dark:bg-[#0052FF]/15 border border-blue-200 dark:border-[#0052FF]/35 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                          >
                            {protoName}
                          </button>
                        );
                      }
                      return (
                        <span
                          key={protoName}
                          className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-700 dark:text-slate-300"
                        >
                          {protoName}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onSelectChain(eco.key)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 font-semibold text-white transition-colors"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Focus Terminal on {eco.name}</span>
                </button>

                <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
                  <a
                    href={sanitizeExternalUrl(eco.bridgeUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, eco.bridgeUrl)}
                    className="inline-flex items-center gap-1 hover:text-[#0052FF] dark:hover:text-[#38BDF8]"
                  >
                    <span>Bridge</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={sanitizeExternalUrl(eco.explorerUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, eco.explorerUrl)}
                    className="inline-flex items-center gap-1 hover:text-[#0052FF] dark:hover:text-[#38BDF8]"
                  >
                    <span>Explorer</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={sanitizeExternalUrl(eco.docsUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openExternalUrl(e, eco.docsUrl)}
                    className="inline-flex items-center gap-1 hover:text-[#0052FF] dark:hover:text-[#38BDF8]"
                  >
                    <span>Docs</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
