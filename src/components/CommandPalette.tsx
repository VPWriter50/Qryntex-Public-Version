import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  FolderKanban,
  Globe,
  Layers,
  Network,
  Newspaper,
  Rocket,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  SunMoon,
  UserCheck,
  X,
} from 'lucide-react';
import { CHAIN_CONFIGS, HEADER_CHAIN_LIST } from '../data/chains';
import { DEFAULT_ECOSYSTEM_PROFILES } from '../data/projectsData';
import type {
  ChainKey,
  CoinMarketItem,
  CryptoNewsItem,
  DefiProtocol,
  DefiYieldPool,
  MasterConfig,
  ModuleId,
  ProjectProfile,
  SpecificChainKey,
} from '../types';
import { formatUsd } from '../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../utils/links';
import { normalizeEvidenceStatus } from './EvidenceBadge';
import { MODULE_NAV_ITEMS } from './Sidebar';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  coins: CoinMarketItem[];
  protocols?: DefiProtocol[];
  yields?: DefiYieldPool[];
  cryptoNews?: CryptoNewsItem[];
  config: MasterConfig;
  onSelectModule: (module: ModuleId) => void;
  onSelectChain: (chain: ChainKey) => void;
  onSelectProject: (project: ProjectProfile) => void;
  onInspectAddress: (address: string, target: 'security' | 'profiler', chainKey: SpecificChainKey) => void;
  onAskIntelligence?: (question: string) => void;
  onToggleTheme?: () => void;
  onOpenShareKit?: () => void;
  onOpenAlerts?: () => void;
}

interface SearchHit {
  id: string;
  title: string;
  subtitle: string;
  group: string;
  action: (e?: React.MouseEvent<HTMLElement>) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  coins,
  protocols = [],
  yields = [],
  cryptoNews = [],
  config,
  onSelectModule,
  onSelectChain,
  onSelectProject,
  onInspectAddress,
  onAskIntelligence,
  onToggleTheme,
  onOpenShareKit,
  onOpenAlerts,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [isOpen]);

  const trimmed = query.trim();
  const qLower = trimmed.toLowerCase();
  const isEvmAddress = /^0x[a-fA-F0-9]{40}$/.test(trimmed);
  const isSolAddress = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed) && !trimmed.startsWith('0x');

  const hits = useMemo<SearchHit[]>(() => {
    const items: SearchHit[] = [];

    // Instant AI Q&A trigger when user types a phrase or question
    if (onAskIntelligence && trimmed.length >= 3 && !isEvmAddress && !isSolAddress) {
      items.push({
        id: 'ai-ask-query',
        title: `Ask Qryntex AI: "${trimmed}"`,
        subtitle: 'Run live-data analysis in Intelligence OS',
        group: 'AI Intelligence',
        action: () => {
          onAskIntelligence(trimmed);
          onClose();
        },
      });
    }

    // Quick Terminal Actions
    if (!qLower || 'theme dark light mode toggle'.includes(qLower) || qLower.includes('theme') || qLower.includes('dark') || qLower.includes('light')) {
      if (onToggleTheme) {
        items.push({
          id: 'act-theme',
          title: 'Toggle Dark / Light Theme',
          subtitle: 'Switch terminal color appearance',
          group: 'Quick Actions',
          action: () => {
            onToggleTheme();
            onClose();
          },
        });
      }
    }
    if (!qLower || 'share launch kit thread social'.includes(qLower) || qLower.includes('share')) {
      if (onOpenShareKit) {
        items.push({
          id: 'act-share',
          title: 'Open Share & Launch Kit',
          subtitle: 'Copy live market thread starter or deep link',
          group: 'Quick Actions',
          action: () => {
            onOpenShareKit();
            onClose();
          },
        });
      }
    }
    if (!qLower || 'alerts notifications watch'.includes(qLower) || qLower.includes('alert')) {
      if (onOpenAlerts) {
        items.push({
          id: 'act-alerts',
          title: 'Open Smart Alerts',
          subtitle: 'Manage price, gas, and risk alerts',
          group: 'Quick Actions',
          action: () => {
            onOpenAlerts();
            onClose();
          },
        });
      }
    }
    if (!qLower || 'security scanner honeypot contract audit'.includes(qLower) || qLower.includes('scan')) {
      items.push({
        id: 'act-security',
        title: 'Jump to Token Security Scanner',
        subtitle: 'Audit EVM & Solana contracts for risks',
        group: 'Quick Actions',
        action: () => {
          onSelectModule('security');
          onClose();
        },
      });
    }

    // Unified Projects
    for (const proj of config.unifiedProjects || []) {
      if (
        !qLower ||
        proj.name.toLowerCase().includes(qLower) ||
        proj.ticker.toLowerCase().includes(qLower) ||
        proj.category.toLowerCase().includes(qLower)
      ) {
        items.push({
          id: `proj-${proj.id}`,
          title: `${proj.name} ($${proj.ticker})`,
          subtitle: `${proj.category} · ${normalizeEvidenceStatus(proj.primaryEvidenceStatus)}`,
          group: 'Unified Projects',
          action: () => {
            onSelectProject(proj);
            onClose();
          },
        });
      }
    }

    // Ecosystems
    for (const eco of DEFAULT_ECOSYSTEM_PROFILES) {
      if (
        !qLower ||
        eco.name.toLowerCase().includes(qLower) ||
        eco.consensusOrStack.toLowerCase().includes(qLower)
      ) {
        items.push({
          id: `eco-${eco.key}`,
          title: `${eco.name} Ecosystem`,
          subtitle: `${eco.category} · ${eco.consensusOrStack}`,
          group: 'Ecosystems',
          action: () => {
            onSelectChain(eco.key);
            onSelectModule('ecosystems');
            onClose();
          },
        });
      }
    }

    // Modules
    for (const mod of MODULE_NAV_ITEMS) {
      if (!qLower || mod.label.toLowerCase().includes(qLower) || mod.group.toLowerCase().includes(qLower)) {
        items.push({
          id: `mod-${mod.id}`,
          title: mod.label,
          subtitle: `${mod.group} Module`,
          group: 'Modules',
          action: () => {
            onSelectModule(mod.id);
            onClose();
          },
        });
      }
    }

    // 30+ Chains
    for (const cKey of HEADER_CHAIN_LIST) {
      const cfg = CHAIN_CONFIGS[cKey];
      if (
        !qLower ||
        cfg.name.toLowerCase().includes(qLower) ||
        cfg.nativeSymbol.toLowerCase().includes(qLower)
      ) {
        items.push({
          id: `chain-${cKey}`,
          title: cfg.name,
          subtitle: `Filter terminal focus · ${cfg.nativeSymbol}`,
          group: 'Networks (30+)',
          action: () => {
            onSelectChain(cKey);
            onClose();
          },
        });
      }
    }

    // Coins
    for (const coin of coins.slice(0, 100)) {
      if (
        qLower &&
        (coin.name.toLowerCase().includes(qLower) || coin.symbol.toLowerCase().includes(qLower))
      ) {
        items.push({
          id: `coin-${coin.id}`,
          title: `${coin.name} (${coin.symbol.toUpperCase()})`,
          subtitle: `#${coin.market_cap_rank} · ${formatUsd(coin.current_price)}`,
          group: 'Assets',
          action: () => {
            onSelectModule('market');
            onClose();
          },
        });
      }
    }

    // Live DeFi Protocols
    if (qLower) {
      for (const p of protocols.slice(0, 200)) {
        if (
          p.name.toLowerCase().includes(qLower) ||
          (p.symbol && p.symbol.toLowerCase().includes(qLower)) ||
          p.category.toLowerCase().includes(qLower)
        ) {
          items.push({
            id: `defi-${p.id}`,
            title: `${p.name}${p.symbol && p.symbol !== '-' ? ` (${p.symbol})` : ''}`,
            subtitle: `${p.category} · TVL ${formatUsd(p.tvl, true)} · ${p.chains.length} chains`,
            group: 'DeFi Protocols',
            action: () => {
              onSelectModule('defi');
              onClose();
            },
          });
        }
      }

      // Live Yield Pools
      for (const y of yields.slice(0, 200)) {
        if (
          y.project.toLowerCase().includes(qLower) ||
          y.symbol.toLowerCase().includes(qLower) ||
          y.chain.toLowerCase().includes(qLower)
        ) {
          items.push({
            id: `yield-${y.project}-${y.symbol}-${y.chain}`,
            title: `${y.project} · ${y.symbol}`,
            subtitle: `${y.chain} · ${y.apy.toFixed(2)}% APY · ${formatUsd(y.tvlUsd, true)} TVL`,
            group: 'Yield Pools',
            action: () => {
              onSelectModule('defi');
              onClose();
            },
          });
        }
      }

      // Live News Headlines
      for (const news of cryptoNews.slice(0, 80)) {
        if (
          news.title.toLowerCase().includes(qLower) ||
          news.source.toLowerCase().includes(qLower)
        ) {
          const safeUrl = sanitizeExternalUrl(news.url);
          items.push({
            id: `news-${news.title.slice(0, 32)}-${news.source}`,
            title: news.title,
            subtitle: `${news.source} · Live News`,
            group: 'Live News',
            action: (e) => {
              if (safeUrl) {
                openExternalUrl(e, safeUrl);
              } else {
                onSelectModule('news');
              }
              onClose();
            },
          });
        }
      }
    }

    // Research Articles
    for (const art of config.articles || []) {
      if (
        !qLower ||
        art.title.toLowerCase().includes(qLower) ||
        art.category.toLowerCase().includes(qLower)
      ) {
        items.push({
          id: `art-${art.id}`,
          title: art.title,
          subtitle: `${art.category} · ${art.readingTimeMin} min read`,
          group: 'Research Academy',
          action: () => {
            onSelectModule('articles');
            onClose();
          },
        });
      }
    }

    // Featured Catalog Items
    for (const feat of config.featuredItems || []) {
      if (
        !qLower ||
        feat.title.toLowerCase().includes(qLower) ||
        feat.subtitle.toLowerCase().includes(qLower)
      ) {
        const safeUrl = sanitizeExternalUrl(feat.sourceUrl);
        items.push({
          id: `feat-${feat.id}`,
          title: feat.title,
          subtitle: `${feat.subtitle} · ${feat.metricLabel}`,
          group: 'Featured Catalog',
          action: (e) => {
            if (safeUrl) {
              openExternalUrl(e, safeUrl);
            } else {
              onSelectModule('market');
            }
            onClose();
          },
        });
      }
    }

    // Airdrops, IDOs, VCs, Grants, Events, Unlocks
    for (const air of config.airdrops) {
      if (
        !qLower ||
        air.name.toLowerCase().includes(qLower) ||
        air.ecosystemLabel.toLowerCase().includes(qLower)
      ) {
        items.push({
          id: `air-${air.id}`,
          title: air.name,
          subtitle: `${air.ecosystemLabel} · ${air.status} Campaign`,
          group: 'Airdrops',
          action: () => {
            onSelectModule('alpha');
            onClose();
          },
        });
      }
    }

    for (const sale of config.idoSales) {
      if (
        !qLower ||
        sale.projectName.toLowerCase().includes(qLower) ||
        sale.ticker.toLowerCase().includes(qLower) ||
        sale.launchpad.toLowerCase().includes(qLower)
      ) {
        items.push({
          id: `ido-${sale.id}`,
          title: `${sale.projectName} ($${sale.ticker})`,
          subtitle: `${sale.launchpad} · ${sale.saleType} · ${sale.status}`,
          group: 'IDO / Launchpads',
          action: () => {
            onSelectModule('launchpads');
            onClose();
          },
        });
      }
    }

    for (const vc of config.vcInvestors || []) {
      if (
        !qLower ||
        vc.name.toLowerCase().includes(qLower) ||
        vc.primarySectors.join(' ').toLowerCase().includes(qLower) ||
        vc.notablePortfolio.join(' ').toLowerCase().includes(qLower)
      ) {
        items.push({
          id: `vc-${vc.id}`,
          title: vc.name,
          subtitle: `${vc.tier} · ${vc.primarySectors.join(', ')}`,
          group: 'VCs & Investors',
          action: () => {
            onSelectModule('vcs');
            onClose();
          },
        });
      }
    }

    for (const grant of config.grants) {
      if (
        !qLower ||
        grant.program.toLowerCase().includes(qLower) ||
        grant.organization.toLowerCase().includes(qLower)
      ) {
        items.push({
          id: `grant-${grant.id}`,
          title: grant.program,
          subtitle: `${grant.organization} · ${grant.poolSize}`,
          group: 'Grants',
          action: () => {
            onSelectModule('alpha');
            onClose();
          },
        });
      }
    }

    for (const evt of config.events) {
      if (
        qLower &&
        (evt.name.toLowerCase().includes(qLower) || evt.location.toLowerCase().includes(qLower))
      ) {
        items.push({
          id: `evt-${evt.id}`,
          title: evt.name,
          subtitle: `${evt.dateRange} · ${evt.location}`,
          group: 'Events',
          action: () => {
            onSelectModule('events');
            onClose();
          },
        });
      }
    }

    for (const unl of config.tokenUnlocks) {
      if (
        qLower &&
        (unl.token.toLowerCase().includes(qLower) || unl.name.toLowerCase().includes(qLower))
      ) {
        items.push({
          id: `unl-${unl.id}`,
          title: `${unl.name} (${unl.token}) Unlock`,
          subtitle: `${unl.unlockDate} · ${formatUsd(unl.unlockValueUsd)}`,
          group: 'Token Unlocks',
          action: () => {
            onSelectModule('alpha');
            onClose();
          },
        });
      }
    }

    return items.slice(0, 32);
  }, [
    qLower,
    trimmed,
    isEvmAddress,
    isSolAddress,
    coins,
    protocols,
    yields,
    cryptoNews,
    config,
    onSelectModule,
    onSelectChain,
    onSelectProject,
    onAskIntelligence,
    onToggleTheme,
    onOpenShareKit,
    onOpenAlerts,
    onClose,
  ]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-start justify-center pt-[10vh] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global Terminal Command Search"
    >
      <div
        className="w-full max-w-2xl rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#1E293B] flex items-center gap-3 bg-slate-50 dark:bg-[#070B12]">
          <Search className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects, ecosystems, 30+ chains, tokens, or paste 0x / Solana address..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {(isEvmAddress || isSolAddress) && (
          <div className="p-3 border-b border-slate-200 dark:border-[#1E293B] bg-[#0052FF]/10 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono text-slate-800 dark:text-slate-200 truncate max-w-xs">
              Address detected: {trimmed}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onInspectAddress(trimmed, 'security', isSolAddress ? 'solana' : 'ethereum');
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Scan Contract</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onInspectAddress(trimmed, 'profiler', isSolAddress ? 'solana' : 'ethereum');
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-900 dark:text-white"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                <span>Profile Wallet</span>
              </button>
            </div>
          </div>
        )}

        <div className="max-h-[58vh] overflow-y-auto divide-y divide-slate-100 dark:divide-[#1E293B]/60">
          {hits.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching networks, projects, tokens, or intelligence items for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            hits.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={(e) => hit.action(e)}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#070B12] text-left transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex items-center justify-center shrink-0">
                    {hit.group === 'AI Intelligence' ? (
                      <Sparkles className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                    ) : hit.group === 'Quick Actions' && hit.id === 'act-theme' ? (
                      <SunMoon className="w-3.5 h-3.5 text-[#F59E0B]" />
                    ) : hit.group === 'Quick Actions' && hit.id === 'act-share' ? (
                      <Share2 className="w-3.5 h-3.5 text-[#10B981]" />
                    ) : hit.group === 'Quick Actions' && hit.id === 'act-alerts' ? (
                      <Bell className="w-3.5 h-3.5 text-[#F59E0B]" />
                    ) : hit.group === 'Quick Actions' && hit.id === 'act-security' ? (
                      <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                    ) : hit.group === 'DeFi Protocols' || hit.group === 'Yield Pools' ? (
                      <Layers className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                    ) : hit.group === 'Live News' ? (
                      <Newspaper className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                    ) : hit.group === 'Unified Projects' ? (
                      <FolderKanban className="w-3.5 h-3.5 text-[#0052FF]" />
                    ) : hit.group === 'Ecosystems' ? (
                      <Network className="w-3.5 h-3.5 text-[#10B981]" />
                    ) : hit.group.startsWith('Networks') ? (
                      <Globe className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                    ) : hit.group === 'Airdrops' ? (
                      <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
                    ) : hit.group.startsWith('IDO') ? (
                      <Rocket className="w-3.5 h-3.5 text-[#10B981]" />
                    ) : (
                      <ArrowRight className="w-3.5 h-3.5 text-[#0052FF]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {hit.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {hit.subtitle}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-mono text-slate-400 dark:text-slate-500 shrink-0">
                  {hit.group}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] flex items-center justify-between text-xs text-slate-500">
          <span>Shortcut: Ctrl+K / Cmd+K</span>
          <span>30+ Chains · 16 Modules · Unified Projects</span>
        </div>
      </div>
    </div>
  );
};
