import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Briefcase,
  Building2,
  ExternalLink,
  Globe,
  Landmark,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { DEFAULT_VC_INVESTORS } from '../../data/institutionalData';
import { getSavedVcIds, toggleSavedVc } from '../../services/retentionStore';
import type { VcInvestorProfile, VcRaiseItem } from '../../types';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { DataProvenanceBadge } from '../DataProvenanceBadge';

interface VcDirectoryProps {
  vcInvestors?: VcInvestorProfile[];
  liveRaises?: VcRaiseItem[];
  initialSearch?: string | null;
  onClearInitialSearch?: () => void;
  onViewPortfolioRounds: (vcName: string) => void;
  onAskIntelligence?: (question: string) => void;
}

const SECTOR_OPTIONS = ['All', 'AI', 'DeFi', 'L2s', 'Infra', 'Gaming'] as const;
const TIER_OPTIONS = ['All', 'Tier-1', 'Ecosystem Fund'] as const;

export const VcDirectory: React.FC<VcDirectoryProps> = ({
  vcInvestors = DEFAULT_VC_INVESTORS,
  liveRaises = [],
  initialSearch,
  onClearInitialSearch,
  onViewPortfolioRounds,
  onAskIntelligence,
}) => {
  const [tierFilter, setTierFilter] = useState<(typeof TIER_OPTIONS)[number]>('All');
  const [sectorFilter, setSectorFilter] = useState<(typeof SECTOR_OPTIONS)[number]>('All');
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedVcIds, setSavedVcIds] = useState<string[]>(() => getSavedVcIds());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVc, setSelectedVc] = useState<VcInvestorProfile | null>(null);

  const handleToggleSaveVc = (vcId: string) => {
    setSavedVcIds(toggleSavedVc(vcId));
  };

  useEffect(() => {
    if (initialSearch) {
      setSearchQuery(initialSearch);
      setTierFilter('All');
      setSectorFilter('All');
      const exact = vcInvestors.find(
        (v) =>
          v.name.toLowerCase() === initialSearch.toLowerCase() ||
          v.name.toLowerCase().includes(initialSearch.toLowerCase()) ||
          initialSearch.toLowerCase().includes(v.name.toLowerCase())
      );
      if (exact) {
        setSelectedVc(exact);
      }
    }
  }, [initialSearch, vcInvestors]);

  const liveMatchesByVcId = useMemo(() => {
    const map = new Map<string, number>();
    if (liveRaises.length === 0) return map;
    for (const vc of vcInvestors) {
      const token = vc.name.toLowerCase().split(' ')[0];
      const fullLower = vc.name.toLowerCase();
      const count = liveRaises.filter((r) =>
        r.leadInvestors.some((inv) => {
          const invLower = inv.toLowerCase();
          return invLower.includes(fullLower) || (token.length >= 3 && invLower.includes(token));
        })
      ).length;
      map.set(vc.id, count);
    }
    return map;
  }, [vcInvestors, liveRaises]);

  const filteredInvestors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const savedSet = new Set(savedVcIds);
    return [...vcInvestors]
      .filter((vc) => {
        if (savedOnly && !savedSet.has(vc.id)) return false;
        if (tierFilter !== 'All' && vc.tier !== tierFilter) return false;
        if (
          sectorFilter !== 'All' &&
          !vc.primarySectors.some((s) => s.toLowerCase() === sectorFilter.toLowerCase())
        ) {
          return false;
        }
        if (q) {
          const hay = `${vc.name} ${vc.tier} ${vc.hqRegion} ${vc.aumOrFocus} ${vc.primarySectors.join(
            ' '
          )} ${vc.notablePortfolio.join(' ')} ${vc.description || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (Boolean(b.isFeatured) !== Boolean(a.isFeatured)) {
          return Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));
        }
        return b.recentInvestmentCount - a.recentInvestmentCount;
      });
  }, [vcInvestors, tierFilter, sectorFilter, savedOnly, savedVcIds, searchQuery]);

  const totalRecentDeals = useMemo(
    () => filteredInvestors.reduce((sum, v) => sum + (v.recentInvestmentCount || 0), 0),
    [filteredInvestors]
  );

  const investorAnalytics = useMemo(() => {
    const total = vcInvestors.length || 1;
    const tier1Count = vcInvestors.filter((v) => v.tier === 'Tier-1').length;
    const ecoCount = vcInvestors.filter((v) => v.tier === 'Ecosystem Fund').length;
    const tier1Pct = Math.round((tier1Count / total) * 100);
    const totalLiveMatched = Array.from(liveMatchesByVcId.values()).reduce((sum, n) => sum + n, 0);
    const activeMatchedFunds = Array.from(liveMatchesByVcId.values()).filter((n) => n > 0).length;

    const sectorList = SECTOR_OPTIONS.filter((s) => s !== 'All').map((sector) => {
      const count = vcInvestors.filter((v) =>
        v.primarySectors.some((ps) => ps.toLowerCase() === sector.toLowerCase())
      ).length;
      return {
        sector,
        count,
        pct: Math.round((count / total) * 100),
      };
    });

    const mostActive = [...vcInvestors].sort(
      (a, b) => (b.recentInvestmentCount || 0) - (a.recentInvestmentCount || 0)
    )[0];

    return {
      tier1Count,
      ecoCount,
      tier1Pct,
      totalLiveMatched,
      activeMatchedFunds,
      sectorList,
      mostActive,
    };
  }, [vcInvestors, liveMatchesByVcId]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Web3 VCs &amp; Institutional Investors Directory
            </h2>
            <DataProvenanceBadge
              state={liveRaises.length > 0 ? 'live' : 'cached'}
              sourceName={
                liveRaises.length > 0
                  ? `CryptoRank / Cointelegraph + Curated Registry`
                  : 'Curated Verified Registry'
              }
              lastObserved={liveRaises.length > 0 ? new Date().toISOString() : '2026-12-18'}
              compact
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Track {vcInvestors.length} Tier-1 crypto funds &amp; ecosystem venture arms with portfolio highlights, sector focus, live indexed deals, and RootData/CryptoRank references.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono tabular-nums">
          <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            <span className="text-slate-500 dark:text-slate-400">Active Funds: </span>
            <span className="text-slate-900 dark:text-white font-semibold">
              {filteredInvestors.length}
            </span>
          </div>
          <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            <span className="text-slate-500 dark:text-slate-400">Recent Deals Indexed: </span>
            <span className="text-emerald-600 dark:text-[#10B981] font-semibold">
              {totalRecentDeals}
              {liveRaises.length > 0 ? ` · ${liveRaises.length} Live Rounds` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Investor Universe Analytics */}
      <section className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Investor Universe Analytics
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Capital structure split, sector thesis focus, and live fundraising cross-references.
            </p>
          </div>
          {onAskIntelligence && (
            <button
              type="button"
              onClick={() =>
                onAskIntelligence(
                  `Analyze current Web3 venture capital theses across AI, DeFi, L2s, and Infra based on the most active funds${
                    investorAnalytics.mostActive ? ` including ${investorAnalytics.mostActive.name}` : ''
                  }.`
                )
              }
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0052FF]/10 hover:bg-[#0052FF]/20 border border-[#0052FF]/25 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI About VC Thesis</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Tier-1 vs Ecosystem Funds
              </span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {investorAnalytics.tier1Count} / {investorAnalytics.ecoCount}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden flex">
              <div
                className="h-full bg-[#0052FF] dark:bg-[#38BDF8]"
                style={{ width: `${investorAnalytics.tier1Pct}%` }}
              />
              <div
                className="h-full bg-emerald-500 dark:bg-[#10B981]"
                style={{ width: `${Math.max(0, 100 - investorAnalytics.tier1Pct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="text-[#0052FF] dark:text-[#38BDF8] font-medium">
                Tier-1: {investorAnalytics.tier1Pct}%
              </span>
              <span className="text-emerald-600 dark:text-[#10B981] font-medium">
                Ecosystem: {Math.max(0, 100 - investorAnalytics.tier1Pct)}%
              </span>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Live Matched Rounds
              </span>
              <span className="font-mono tabular-nums text-emerald-600 dark:text-[#10B981] font-semibold">
                {investorAnalytics.totalLiveMatched} hits
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {investorAnalytics.activeMatchedFunds} indexed funds matched against {liveRaises.length} recent live rounds.
            </p>
            {investorAnalytics.mostActive && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Most Active:{' '}
                <span className="font-semibold text-slate-900 dark:text-white">
                  {investorAnalytics.mostActive.name}
                </span>{' '}
                ({investorAnalytics.mostActive.recentInvestmentCount} deals)
              </p>
            )}
          </div>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Sector Focus Coverage
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Click to filter</span>
            </div>
            <div className="space-y-1.5">
              {investorAnalytics.sectorList.map((item) => {
                const isSelected = sectorFilter === item.sector;
                return (
                  <button
                    key={item.sector}
                    type="button"
                    onClick={() => setSectorFilter(isSelected ? 'All' : item.sector)}
                    className="w-full text-left group"
                  >
                    <div className="flex items-center justify-between text-[11px] mb-0.5">
                      <span
                        className={
                          isSelected
                            ? 'font-semibold text-[#0052FF] dark:text-[#38BDF8]'
                            : 'text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white'
                        }
                      >
                        {item.sector}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {item.count} ({item.pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-colors ${
                          isSelected
                            ? 'bg-[#0052FF] dark:bg-[#38BDF8]'
                            : 'bg-slate-400 dark:bg-slate-500 group-hover:bg-[#0052FF]'
                        }`}
                        style={{ width: `${Math.max(4, item.pct)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            {TIER_OPTIONS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTierFilter(t)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  tierFilter === t
                    ? 'bg-[#0052FF] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            {SECTOR_OPTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSectorFilter(s)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  sectorFilter === s
                    ? 'bg-slate-900 dark:bg-[#1E293B] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSavedOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
              savedOnly
                ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300'
                : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-[#0052FF]'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${savedOnly ? 'fill-current' : ''}`} />
            <span>Saved ({savedVcIds.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2 w-full xl:w-auto">
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedVc(null);
                onClearInitialSearch?.();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#0052FF]/10 border border-[#0052FF]/30 text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] shrink-0"
            >
              <span>Clear: {searchQuery}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <div className="relative flex-1 xl:w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search VC name, Monad, EigenLayer, Solana..."
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
            />
          </div>
        </div>
      </div>

      {/* Selected VC Highlight Panel */}
      {selectedVc && (
        <section className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-[#0052FF]/50 space-y-4 shadow-sm dark:shadow-none">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#0052FF] dark:text-[#38BDF8] font-medium">
                <span>{selectedVc.tier}</span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-600 dark:text-slate-300">{selectedVc.hqRegion}</span>
                <span className="text-slate-400">·</span>
                <span className="font-mono text-emerald-600 dark:text-[#10B981]">
                  {selectedVc.recentInvestmentCount} Recent Deals
                  {(liveMatchesByVcId.get(selectedVc.id) || 0) > 0
                    ? ` · ${liveMatchesByVcId.get(selectedVc.id)} Live Indexed`
                    : ''}
                </span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-1">
                {selectedVc.name}
              </h3>
              <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed mt-1">
                {selectedVc.aumOrFocus}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedVc(null)}
              aria-label="Close VC spotlight"
              className="self-start p-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {selectedVc.description && (
            <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
              {selectedVc.description}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="text-slate-500 dark:text-slate-400 mb-1 font-medium">
                Primary Investment Sectors
              </div>
              <div className="text-slate-900 dark:text-white font-medium">
                {selectedVc.primarySectors.join(' · ')}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400 mb-1 font-medium">
                Notable Portfolio Companies
              </div>
              <div className="text-slate-700 dark:text-slate-200">
                {selectedVc.notablePortfolio.join(', ')}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <a
                href={sanitizeExternalUrl(selectedVc.websiteUrl)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => openExternalUrl(e, selectedVc.websiteUrl)}
                className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-[#0052FF] dark:hover:text-[#38BDF8]"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Official Website</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={sanitizeExternalUrl(selectedVc.xUrl)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => openExternalUrl(e, selectedVc.xUrl)}
                className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-[#0052FF] dark:hover:text-[#38BDF8]"
              >
                <span>X Profile</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={sanitizeExternalUrl(selectedVc.sourceUrl)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => openExternalUrl(e, selectedVc.sourceUrl)}
                className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
              >
                <span>RootData / CryptoRank Profile</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <button
              type="button"
              onClick={() => onViewPortfolioRounds(selectedVc.name)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>View Portfolio Rounds</span>
            </button>
          </div>
        </section>
      )}

      {/* VC Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredInvestors.map((vc) => {
          const safeWebsite = sanitizeExternalUrl(vc.websiteUrl);
          const safeX = sanitizeExternalUrl(vc.xUrl);
          const safeSource = sanitizeExternalUrl(vc.sourceUrl);
          const liveMatched = liveMatchesByVcId.get(vc.id) || 0;

          return (
            <article
              key={vc.id}
              className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] transition-colors flex flex-col justify-between gap-4 shadow-sm dark:shadow-none"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          vc.tier === 'Tier-1'
                            ? 'text-[#0052FF] dark:text-[#38BDF8]'
                            : 'text-emerald-600 dark:text-[#10B981]'
                        }`}
                      >
                        {vc.tier}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">{vc.hqRegion}</span>
                      {vc.isFeatured && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F59E0B]">
                          <Star className="w-3 h-3 fill-[#F59E0B]" />
                          Featured
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedVc(vc)}
                        className="text-left hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                      >
                        {vc.name}
                      </button>
                    </h3>
                  </div>

                  <div className="flex items-start gap-2 shrink-0">
                    <div className="text-right">
                      <div className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {vc.recentInvestmentCount}
                        {liveMatched > 0 && (
                          <span className="text-emerald-600 dark:text-[#10B981]">
                            {' '}
                            +{liveMatched}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {liveMatched > 0 ? 'Deals + Live' : 'Deals'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleSaveVc(vc.id)}
                      aria-label={
                        savedVcIds.includes(vc.id)
                          ? `Unfollow ${vc.name}`
                          : `Save ${vc.name} VC`
                      }
                      title={savedVcIds.includes(vc.id) ? 'Following' : 'Follow VC'}
                      className={`p-1 rounded hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors ${
                        savedVcIds.includes(vc.id)
                          ? 'text-amber-500'
                          : 'text-slate-400 hover:text-amber-500'
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${savedVcIds.includes(vc.id) ? 'fill-current' : ''}`}
                      />
                    </button>
                  </div>
                </div>

                <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  {vc.aumOrFocus}
                </div>

                {vc.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed line-clamp-2">
                    {vc.description}
                  </p>
                )}

                <div className="space-y-1.5 text-xs pt-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-slate-500 shrink-0">Sectors:</span>
                    <span className="text-[#0052FF] dark:text-[#38BDF8] font-medium">
                      {vc.primarySectors.join(' · ')}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-slate-500 shrink-0">Portfolio:</span>
                    <span className="text-slate-600 dark:text-slate-300 line-clamp-1">
                      {vc.notablePortfolio.join(', ')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3">
                    {safeWebsite && (
                      <a
                        href={safeWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, safeWebsite)}
                        className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      >
                        <Globe className="w-3 h-3" />
                        <span>Site</span>
                      </a>
                    )}
                    {safeX && (
                      <a
                        href={safeX}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, safeX)}
                        className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      >
                        <span>X</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </a>
                    )}
                    {safeSource && (
                      <a
                        href={safeSource}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, safeSource)}
                        className="inline-flex items-center gap-1 text-[#0052FF] dark:text-[#38BDF8] hover:underline font-medium"
                      >
                        <span>RootData / CR</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onViewPortfolioRounds(vc.name)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#0052FF]/10 border border-[#0052FF]/30 hover:bg-[#0052FF] text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:text-white transition-colors"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>View Portfolio Rounds</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}

        {filteredInvestors.length === 0 && (
          <div className="col-span-full p-10 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-center text-xs text-slate-500 dark:text-slate-400">
            <Landmark className="w-5 h-5 text-slate-400 mx-auto mb-2" />
            No VC firms or investors matched your current search or sector filters.
          </div>
        )}
      </div>
    </div>
  );
};
