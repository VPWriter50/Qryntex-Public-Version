import React, { useMemo, useState } from 'react';
import { ExternalLink, Fuel, Layers, Network, Search } from 'lucide-react';
import { DEFAULT_ECOSYSTEM_PROFILES } from '../../data/projectsData';
import type {
  ChainKey,
  ChainTvlItem,
  GasMatrixEntry,
  ProjectProfile,
} from '../../types';
import { formatUsd } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { EvidenceBadge } from '../EvidenceBadge';
import { ChainTvlDominanceBar } from '../Infographics';

interface EcosystemsHubProps {
  chainTvls: ChainTvlItem[];
  gasMatrix: GasMatrixEntry[];
  projects: ProjectProfile[];
  onSelectChain: (chain: ChainKey) => void;
  onSelectProject: (project: ProjectProfile) => void;
}

export const EcosystemsHub: React.FC<EcosystemsHubProps> = ({
  chainTvls,
  gasMatrix,
  projects,
  onSelectChain,
  onSelectProject,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Layer-1' | 'Layer-2 Rollup'>('All');
  const [search, setSearch] = useState('');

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Blockchain Ecosystems &amp; Architecture Hub
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Chain-neutral intelligence comparing major Layer-1 and Layer-2 networks by live DefiLlama TVL, gas transfer fees, consensus stacks, and developer grants.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['All', 'Layer-1', 'Layer-2 Rollup'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setCategoryFilter(tab)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                categoryFilter === tab
                  ? 'bg-[#0052FF] border-[#0052FF] text-white'
                  : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
              }`}
            >
              {tab}
            </button>
          ))}
          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search network or stack..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
            />
          </div>
        </div>
      </div>

      <ChainTvlDominanceBar chainTvls={chainTvls} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {filtered.map((eco) => {
          const tvlMatch = chainTvls.find(
            (c) =>
              c.name.toLowerCase() === eco.name.toLowerCase() ||
              (eco.key === 'bnb' && c.name.toLowerCase() === 'bsc')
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

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {eco.summary}
                </p>

                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Live DeFi TVL</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                      {tvlMatch ? formatUsd(tvlMatch.tvl, true) : 'Indexed / Pre-Mainnet'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Gas Token</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                      {eco.nativeToken}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Fuel className="w-3 h-3 text-[#10B981]" />
                      <span>21k Fee</span>
                    </div>
                    <div className="font-mono font-semibold text-[#10B981] mt-0.5">
                      {gasMatch
                        ? gasMatch.transferUsd < 0.01
                          ? '<$0.01'
                          : formatUsd(gasMatch.transferUsd)
                        : 'Low Fee / N/A'}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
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
                            className="px-2 py-0.5 rounded bg-blue-50 dark:bg-[#0052FF]/15 border border-blue-200 dark:border-[#0052FF]/35 text-[11px] font-medium text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                          >
                            {protoName}
                          </button>
                        );
                      }
                      return (
                        <span
                          key={protoName}
                          className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-[11px] text-slate-700 dark:text-slate-300"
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
