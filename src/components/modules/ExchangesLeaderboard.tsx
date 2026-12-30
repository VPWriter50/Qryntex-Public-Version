import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calculator,
  CandlestickChart,
  CreditCard,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  fetchDerivativesExchanges,
  getModuleProvenance,
} from '../../services/api';
import { EXCHANGE_VENUE_REGISTRY } from '../../services/multiExchange';
import type {
  CexExchangeItem,
  DerivativesExchangeItem,
  DexOverviewItem,
} from '../../types';
import type { SpotVenueId } from '../../types/venueTerminals';
import { formatNumber, formatUsd } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import { DataProvenanceBadge } from '../DataProvenanceBadge';
import { PaginationBar } from '../PaginationBar';

interface ExchangesLeaderboardProps {
  cexExchanges: CexExchangeItem[];
  dexOverview: DexOverviewItem[];
  btcPriceUsd: number;
  cexAffiliateUrl: string;
  fiatOnRampUrl: string;
  isLoading: boolean;
  onRefresh: () => void;
  onOpenBinanceModule?: () => void;
  onOpenVenueTerminal?: (venueId: SpotVenueId, asset?: string) => void;
  onOpenSourcesPage?: () => void;
  onAskIntelligence?: (question: string) => void;
}

const PAGE_SIZE = 20;

interface BaselineFeeTier {
  venue: string;
  type: 'CEX' | 'DEX';
  makerBps: number;
  takerBps: number;
  note: string;
}

const BASELINE_FEE_TIERS: BaselineFeeTier[] = [
  { venue: 'Binance', type: 'CEX', makerBps: 10, takerBps: 10, note: '0.10% / 0.10% std' },
  { venue: 'OKX', type: 'CEX', makerBps: 8, takerBps: 10, note: '0.08% / 0.10% std' },
  { venue: 'Bybit', type: 'CEX', makerBps: 10, takerBps: 10, note: '0.10% / 0.10% std' },
  { venue: 'Kraken Pro', type: 'CEX', makerBps: 25, takerBps: 40, note: '0.25% / 0.40% tier 1' },
  { venue: 'Coinbase Adv.', type: 'CEX', makerBps: 40, takerBps: 60, note: '0.40% / 0.60% entry' },
  { venue: 'Uniswap v3 (0.05%)', type: 'DEX', makerBps: 5, takerBps: 5, note: '0.05% pool + gas' },
];

export const ExchangesLeaderboard: React.FC<ExchangesLeaderboardProps> = ({
  cexExchanges,
  dexOverview,
  btcPriceUsd,
  cexAffiliateUrl,
  fiatOnRampUrl,
  isLoading,
  onRefresh,
  onOpenBinanceModule,
  onOpenVenueTerminal,
  onOpenSourcesPage,
  onAskIntelligence,
}) => {
  const [venueMode, setVenueMode] = useState<'cex' | 'dex' | 'derivatives'>('cex');
  const [derivatives, setDerivatives] = useState<DerivativesExchangeItem[]>([]);
  const [derivativesLoading, setDerivativesLoading] = useState(false);
  const [derivativesError, setDerivativesError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [tradeSizeUsd, setTradeSizeUsd] = useState<string>('10000');
  const [feeSide, setFeeSide] = useState<'taker' | 'maker'>('taker');

  const feeEstimates = useMemo(() => {
    const raw = Number(tradeSizeUsd.replace(/[^0-9.]/g, ''));
    const notional = Number.isFinite(raw) && raw > 0 ? Math.min(raw, 100_000_000) : 10000;
    const rows = BASELINE_FEE_TIERS.map((tier) => {
      const bps = feeSide === 'maker' ? tier.makerBps : tier.takerBps;
      const oneWayUsd = notional * (bps / 10000);
      const roundTripUsd = oneWayUsd * 2;
      return { ...tier, bps, oneWayUsd, roundTripUsd };
    }).sort((a, b) => a.roundTripUsd - b.roundTripUsd);
    const maxRoundTrip = Math.max(0.01, ...rows.map((r) => r.roundTripUsd));
    return { notional, rows, maxRoundTrip };
  }, [tradeSizeUsd, feeSide]);

  useEffect(() => {
    setPage(1);
  }, [venueMode, searchQuery]);

  useEffect(() => {
    if (venueMode === 'derivatives' && derivatives.length === 0 && !derivativesLoading) {
      setDerivativesLoading(true);
      setDerivativesError(null);
      void fetchDerivativesExchanges().then((res) => {
        setDerivatives(res.data);
        if (!res.isLive && res.error) setDerivativesError(res.error);
        setDerivativesLoading(false);
      });
    }
  }, [venueMode, derivatives.length, derivativesLoading]);

  const filteredCex = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return cexExchanges;
    return cexExchanges.filter(
      (ex) =>
        ex.name.toLowerCase().includes(q) ||
        (ex.country || '').toLowerCase().includes(q)
    );
  }, [cexExchanges, searchQuery]);

  const filteredDex = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return dexOverview;
    return dexOverview.filter(
      (dex) =>
        (dex.displayName || dex.name).toLowerCase().includes(q) ||
        dex.chains.some((c) => c.toLowerCase().includes(q))
    );
  }, [dexOverview, searchQuery]);

  const pagedCex = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredCex.slice(start, start + PAGE_SIZE);
  }, [filteredCex, page]);

  const pagedDex = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredDex.slice(start, start + PAGE_SIZE);
  }, [filteredDex, page]);

  const filteredDerivatives = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return derivatives;
    return derivatives.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        (d.country || '').toLowerCase().includes(q)
    );
  }, [derivatives, searchQuery]);

  const pagedDerivatives = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredDerivatives.slice(start, start + PAGE_SIZE);
  }, [filteredDerivatives, page]);

  const effectiveBtcPrice = btcPriceUsd > 0 ? btcPriceUsd : 48653;
  const safeOnRampUrl = sanitizeExternalUrl(fiatOnRampUrl);

  const volumeAnalytics = useMemo(() => {
    const totalCexUsd = cexExchanges.reduce(
      (sum, ex) => sum + Math.max(0, Number(ex.trade_volume_24h_btc) || 0) * effectiveBtcPrice,
      0
    );
    const totalDexUsd = dexOverview.reduce(
      (sum, d) => sum + Math.max(0, Number(d.total24h) || 0),
      0
    );
    const combinedUsd = totalCexUsd + totalDexUsd;
    const cexSharePct = combinedUsd > 0 ? (totalCexUsd / combinedUsd) * 100 : 0;
    const dexSharePct = combinedUsd > 0 ? (totalDexUsd / combinedUsd) * 100 : 0;

    let leaders: { label: string; volUsd: number; sharePct: number }[] = [];
    if (venueMode === 'cex') {
      const sorted = [...cexExchanges]
        .map((ex) => ({
          label: ex.name,
          volUsd: Math.max(0, Number(ex.trade_volume_24h_btc) || 0) * effectiveBtcPrice,
        }))
        .sort((a, b) => b.volUsd - a.volUsd)
        .slice(0, 5);
      leaders = sorted.map((x) => ({
        ...x,
        sharePct: totalCexUsd > 0 ? (x.volUsd / totalCexUsd) * 100 : 0,
      }));
    } else if (venueMode === 'dex') {
      const sorted = [...dexOverview]
        .map((d) => ({
          label: d.displayName || d.name,
          volUsd: Math.max(0, Number(d.total24h) || 0),
        }))
        .sort((a, b) => b.volUsd - a.volUsd)
        .slice(0, 5);
      leaders = sorted.map((x) => ({
        ...x,
        sharePct: totalDexUsd > 0 ? (x.volUsd / totalDexUsd) * 100 : 0,
      }));
    } else {
      const totalDeriv = derivatives.reduce(
        (sum, d) => sum + Math.max(0, Number(d.trade_volume_24h_btc) || 0) * effectiveBtcPrice,
        0
      );
      const sorted = [...derivatives]
        .map((d) => ({
          label: d.name,
          volUsd: Math.max(0, Number(d.trade_volume_24h_btc) || 0) * effectiveBtcPrice,
        }))
        .sort((a, b) => b.volUsd - a.volUsd)
        .slice(0, 5);
      leaders = sorted.map((x) => ({
        ...x,
        sharePct: totalDeriv > 0 ? (x.volUsd / totalDeriv) * 100 : 0,
      }));
    }

    const maxLeaderUsd = Math.max(1, ...leaders.map((l) => l.volUsd));
    return {
      totalCexUsd,
      totalDexUsd,
      combinedUsd,
      cexSharePct,
      dexSharePct,
      leaders,
      maxLeaderUsd,
    };
  }, [cexExchanges, dexOverview, derivatives, effectiveBtcPrice, venueMode]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Crypto Exchanges Leaderboard (Spot, DEX &amp; Derivatives)
            </h2>
            <DataProvenanceBadge
              provenance={getModuleProvenance(
                venueMode === 'cex'
                  ? ['src-coingecko-exchanges']
                  : venueMode === 'derivatives'
                  ? ['src-coingecko-derivatives']
                  : ['src-defillama-dex'],
                venueMode === 'cex'
                  ? 'CoinGecko Exchanges'
                  : venueMode === 'derivatives'
                  ? 'CoinGecko Derivatives'
                  : 'DefiLlama DEXs'
              )}
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Compare top {cexExchanges.length} Spot CEXs, {dexOverview.length} DEX protocols, and global Perpetual/Derivatives venues with direct official links.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
            <button
              type="button"
              onClick={() => setVenueMode('cex')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                venueMode === 'cex'
                  ? 'bg-[#0052FF] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Spot CEX ({cexExchanges.length})
            </button>
            <button
              type="button"
              onClick={() => setVenueMode('derivatives')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                venueMode === 'derivatives'
                  ? 'bg-[#0052FF] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Derivatives ({derivatives.length || '25'})
            </button>
            <button
              type="button"
              onClick={() => setVenueMode('dex')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                venueMode === 'dex'
                  ? 'bg-[#0052FF] text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              DEX Protocols ({dexOverview.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] hover:border-slate-400 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors min-h-[38px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Search + Note */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          {venueMode === 'cex'
            ? 'Live rankings via CoinGecko Public Exchanges API · Trust Score rated 1–10'
            : venueMode === 'derivatives'
            ? 'Live open interest & 24h futures/perps volume via CoinGecko Public Derivatives API'
            : 'Live 24h on-chain volume rankings via DefiLlama DEX Overview API'}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              venueMode === 'dex' ? 'Search DEX or chain...' : 'Search exchange or country...'
            }
            className="w-full pl-8 pr-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]"
          />
        </div>
      </div>

      {/* CEX vs DEX 24h Volume Share & Top-5 Dominance */}
      {volumeAnalytics.combinedUsd > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none flex flex-col justify-between gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  CEX vs DEX 24h Spot Volume Split
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Indexed 24h aggregate {formatUsd(volumeAnalytics.combinedUsd, true)}
                </p>
              </div>
              {onAskIntelligence && (
                <button
                  type="button"
                  onClick={() =>
                    onAskIntelligence(
                      `Compare current CEX vs DEX liquidity: CEX ${formatUsd(volumeAnalytics.totalCexUsd, true)} (${volumeAnalytics.cexSharePct.toFixed(1)}%) vs DEX ${formatUsd(volumeAnalytics.totalDexUsd, true)} (${volumeAnalytics.dexSharePct.toFixed(1)}%). What drives on-chain market share shifts?`
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Ask AI</span>
                </button>
              )}
            </div>

            <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-[#070B12]">
              <div
                style={{ width: `${volumeAnalytics.cexSharePct}%` }}
                className="h-full bg-[#0052FF]"
                title={`Spot CEX: ${volumeAnalytics.cexSharePct.toFixed(1)}%`}
              />
              <div
                style={{ width: `${volumeAnalytics.dexSharePct}%` }}
                className="h-full bg-[#10B981]"
                title={`DEX Protocols: ${volumeAnalytics.dexSharePct.toFixed(1)}%`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-slate-500 dark:text-slate-400 font-sans">Spot CEXs ({cexExchanges.length})</div>
                <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {formatUsd(volumeAnalytics.totalCexUsd, true)}{' '}
                  <span className="text-[#0052FF] dark:text-[#38BDF8]">
                    {volumeAnalytics.cexSharePct.toFixed(1)}%
                  </span>
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-slate-500 dark:text-slate-400 font-sans">DEX Protocols ({dexOverview.length})</div>
                <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  {formatUsd(volumeAnalytics.totalDexUsd, true)}{' '}
                  <span className="text-emerald-600 dark:text-[#10B981]">
                    {volumeAnalytics.dexSharePct.toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-4 shadow-sm dark:shadow-none space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Top 5{' '}
              {venueMode === 'cex'
                ? 'Spot CEX'
                : venueMode === 'dex'
                  ? 'DEX Protocol'
                  : 'Derivatives Venue'}{' '}
              Share (24h)
            </h3>
            <div className="space-y-2">
              {volumeAnalytics.leaders.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 py-4">
                  Loading venue volume rankings...
                </div>
              ) : (
                volumeAnalytics.leaders.map((item) => (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {item.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-white shrink-0">
                        {formatUsd(item.volUsd, true)}{' '}
                        <span className="text-slate-500 dark:text-slate-400">
                          {item.sharePct.toFixed(1)}%
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#070B12] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${venueMode === 'dex' ? 'bg-[#10B981]' : 'bg-[#0052FF] dark:bg-[#38BDF8]'}`}
                        style={{ width: `${Math.max(4, (item.volUsd / volumeAnalytics.maxLeaderUsd) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      {/* Live Public API Exchange Portals Strip */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-sm dark:shadow-none">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            Direct Public Spot Venue Terminals &amp; Official Portals
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {Object.values(EXCHANGE_VENUE_REGISTRY).map((v) => {
              const safeHome = sanitizeExternalUrl(v.officialHomeUrl);
              return (
                <a
                  key={v.id}
                  href={safeHome}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openExternalUrl(e, safeHome)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  <span>{v.name}</span>
                  <ExternalLink className="w-3 h-3 text-[#0052FF] dark:text-[#38BDF8]" />
                </a>
              );
            })}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenBinanceModule && (
            <button
              type="button"
              onClick={onOpenBinanceModule}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white whitespace-nowrap"
            >
              <CandlestickChart className="w-3.5 h-3.5" />
              <span>Binance Terminal</span>
            </button>
          )}
          {onOpenVenueTerminal && (
            <>
              <button
                type="button"
                onClick={() => onOpenVenueTerminal('coinbase', 'BTC')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap"
              >
                <CandlestickChart className="w-3.5 h-3.5 text-[#0052FF]" />
                <span>Coinbase</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenVenueTerminal('kraken', 'BTC')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap"
              >
                <CandlestickChart className="w-3.5 h-3.5 text-[#8B5CF6]" />
                <span>Kraken</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenVenueTerminal('bybit', 'BTC')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap"
              >
                <CandlestickChart className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Bybit</span>
              </button>
            </>
          )}
          {onOpenSourcesPage && (
            <button
              type="button"
              onClick={onOpenSourcesPage}
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              View API Credits
            </button>
          )}
        </div>
      </div>

      {/* Fiat On-Ramp Partner Strip */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm dark:shadow-none">
        <div className="flex items-start gap-3">
          <CreditCard className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
          <div className="text-xs">
            <div className="font-semibold text-slate-900 dark:text-white">
              Direct Multi-Chain Fiat On-Ramp
            </div>
            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
              Compare self-custody fiat onboarding rails across supported EVM and Solana wallets via Card, Apple Pay, or SEPA.
            </p>
          </div>
        </div>
        <a
          href={safeOnRampUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => openExternalUrl(e, safeOnRampUrl)}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#10B981] text-xs font-semibold text-slate-800 dark:text-white whitespace-nowrap shrink-0"
        >
          <span>Open Fiat On-Ramp</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#10B981]" />
        </a>
      </div>

      {/* Spot Trade Fee & Round-Trip Cost Estimator */}
      <section className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 shadow-sm dark:shadow-none">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#0052FF]" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Trade Fee &amp; Round-Trip Cost Estimator
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compare estimated buy + sell fees using standard entry fee tiers. Verify VIP, token-discount, and gas costs on each venue.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <span>Size ($)</span>
              <input
                type="text"
                inputMode="decimal"
                value={tradeSizeUsd}
                onChange={(e) => setTradeSizeUsd(e.target.value)}
                aria-label="Trade size in USD"
                className="w-28 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] font-mono tabular-nums text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
              />
            </label>
            {[1000, 10000, 50000, 100000].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setTradeSizeUsd(String(amt))}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300"
              >
                ${amt / 1000}k
              </button>
            ))}
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
              {(['taker', 'maker'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setFeeSide(side)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize ${
                    feeSide === side
                      ? 'bg-[#0052FF] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {side}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {feeEstimates.rows.map((row, idx) => {
            const widthPct = Math.max(4, Math.min(100, (row.roundTripUsd / feeEstimates.maxRoundTrip) * 100));
            const isCheapest = idx === 0;
            return (
              <div
                key={row.venue}
                className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white truncate">
                    {row.venue} <span className="font-normal text-slate-500 dark:text-slate-400">· {row.type}</span>
                  </span>
                  <span
                    className={`font-mono tabular-nums font-bold shrink-0 ${
                      isCheapest
                        ? 'text-emerald-600 dark:text-[#10B981]'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatUsd(row.roundTripUsd)} RT
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
                  <div
                    style={{ width: `${widthPct}%` }}
                    className={`h-full rounded-full ${isCheapest ? 'bg-[#10B981]' : 'bg-[#0052FF] dark:bg-[#38BDF8]'}`}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span>{row.bps} bps/side ({formatUsd(row.oneWayUsd)})</span>
                  <span className="font-sans truncate">{row.note}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {venueMode === 'cex' ? (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Exchange</th>
                  <th className="py-3 px-4">Trust Score</th>
                  <th className="py-3 px-4 text-right">24h Vol (BTC)</th>
                  <th className="py-3 px-4 text-right">24h Vol (Est. USD)</th>
                  <th className="py-3 px-4">Jurisdiction · Est.</th>
                  <th className="py-3 px-4 text-right">Official Portal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                {pagedCex.map((ex, idx) => {
                  const estUsd = (ex.trade_volume_24h_btc || 0) * effectiveBtcPrice;
                  const trustColor =
                    ex.trust_score >= 8
                      ? 'text-emerald-600 dark:text-[#10B981]'
                      : ex.trust_score >= 6
                      ? 'text-amber-600 dark:text-[#F59E0B]'
                      : 'text-slate-400';

                  const rawTradeUrl =
                    ex.id === 'gdax' && cexAffiliateUrl ? cexAffiliateUrl : ex.url;
                  const tradeUrl = sanitizeExternalUrl(rawTradeUrl);

                  return (
                    <tr
                      key={`${ex.id}-${idx}`}
                      className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-12"
                    >
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                        #{ex.trust_score_rank || (page - 1) * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          {ex.image ? (
                            <img
                              src={ex.image}
                              alt={ex.name}
                              referrerPolicy="no-referrer"
                              className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 shrink-0"
                            />
                          ) : (
                            <div className="w-5 h-5 rounded-full bg-[#0052FF]/15 border border-[#0052FF]/40 flex items-center justify-center text-xs font-bold text-[#0052FF] dark:text-[#38BDF8] shrink-0">
                              {ex.name.slice(0, 1)}
                            </div>
                          )}
                          <a
                            href={tradeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, tradeUrl)}
                            className="font-semibold text-slate-900 dark:text-white hover:text-[#0052FF] dark:hover:text-[#38BDF8] hover:underline"
                          >
                            {ex.name}
                          </a>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 font-mono font-semibold text-xs ${trustColor}`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {ex.trust_score ?? 0}/10
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {formatNumber(ex.trade_volume_24h_btc || 0, 0)} BTC
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                        {formatUsd(estUsd, true)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400">
                        {ex.country || 'Global'} · {ex.year_established || 'N/A'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {ex.id === 'binance' && onOpenBinanceModule && (
                            <button
                              type="button"
                              onClick={onOpenBinanceModule}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] transition-colors"
                            >
                              <CandlestickChart className="w-3.5 h-3.5" />
                              <span>Terminal</span>
                            </button>
                          )}
                          {(ex.id === 'gdax' || ex.id === 'kraken' || ex.id === 'bybit_spot') &&
                            onOpenVenueTerminal && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenVenueTerminal(
                                    ex.id === 'gdax'
                                      ? 'coinbase'
                                      : ex.id === 'kraken'
                                      ? 'kraken'
                                      : 'bybit',
                                    'BTC'
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8] transition-colors"
                              >
                                <CandlestickChart className="w-3.5 h-3.5" />
                                <span>Terminal</span>
                              </button>
                            )}
                          <a
                            href={tradeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, tradeUrl)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors"
                          >
                            <span>Visit</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {pagedCex.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      No exchanges matched your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            currentPage={page}
            totalItems={filteredCex.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="exchanges"
          />
        </section>
      ) : venueMode === 'derivatives' ? (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Derivatives Exchange</th>
                  <th className="py-3 px-4 text-right">Open Interest (BTC)</th>
                  <th className="py-3 px-4 text-right">24h Vol (BTC)</th>
                  <th className="py-3 px-4 text-right">Perps / Futures</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Jurisdiction</th>
                  <th className="py-3 px-4 text-right">Official Portal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                {pagedDerivatives.map((d, idx) => {
                  const safeDerivUrl = sanitizeExternalUrl(d.url);
                  const volBtc = Number(d.trade_volume_24h_btc || 0);
                  return (
                    <tr
                      key={`${d.id}-${idx}`}
                      className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-12"
                    >
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                        #{(page - 1) * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          {d.image ? (
                            <img
                              src={d.image}
                              alt={d.name}
                              referrerPolicy="no-referrer"
                              className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 shrink-0"
                            />
                          ) : null}
                          <a
                            href={safeDerivUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, safeDerivUrl)}
                            className="font-semibold text-slate-900 dark:text-white hover:text-[#0052FF] dark:hover:text-[#38BDF8] hover:underline"
                          >
                            {d.name}
                          </a>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-900 dark:text-white font-semibold">
                        {typeof d.open_interest_btc === 'number'
                          ? `${formatNumber(d.open_interest_btc, 0)} BTC`
                          : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-200">
                        {Number.isFinite(volBtc) ? `${formatNumber(volBtc, 0)} BTC` : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                        {d.number_of_perpetual_pairs} / {d.number_of_futures_pairs}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 hidden sm:table-cell">
                        {d.country || 'Global'} · {d.year_established || 'N/A'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <a
                          href={safeDerivUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, safeDerivUrl)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white transition-colors"
                        >
                          <span>Visit</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                    </tr>
                  );
                })}
                {pagedDerivatives.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      {derivativesLoading
                        ? 'Loading CoinGecko Derivatives exchanges...'
                        : derivativesError
                        ? `Derivatives feed unavailable: ${derivativesError}`
                        : 'No derivatives exchanges matched your search.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            currentPage={page}
            totalItems={filteredDerivatives.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="derivatives venues"
          />
        </section>
      ) : (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden shadow-sm dark:shadow-none">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-transparent">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">DEX Protocol</th>
                  <th className="py-3 px-4 text-right">24h Volume</th>
                  <th className="py-3 px-4 text-right">1d Change</th>
                  <th className="py-3 px-4">Supported Chains</th>
                  <th className="py-3 px-4 text-right">Analytics</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B] text-sm">
                {pagedDex.map((dex, idx) => {
                  const chg = dex.change_1d ?? 0;
                  const chgColor =
                    chg >= 0
                      ? 'text-emerald-600 dark:text-[#10B981]'
                      : 'text-rose-600 dark:text-[#EF4444]';
                  const dexUrl = sanitizeExternalUrl(
                    dex.url ||
                      `https://defillama.com/protocol/${encodeURIComponent(dex.name.toLowerCase())}`
                  );
                  return (
                    <tr
                      key={`${dex.name}-${idx}`}
                      className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors h-12"
                    >
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                        #{(page - 1) * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">
                        {dex.displayName || dex.name}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white font-medium">
                        {formatUsd(dex.total24h, true)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums text-xs font-semibold ${chgColor}`}
                      >
                        {dex.change_1d !== null
                          ? `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`
                          : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 max-w-xs truncate">
                        {dex.chains.slice(0, 4).join(' · ') || 'Multi-Chain'}
                        {dex.chains.length > 4 ? ` +${dex.chains.length - 4}` : ''}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <a
                          href={dexUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, dexUrl)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-xs font-medium text-[#0052FF] dark:text-[#38BDF8]"
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                          <span>Open DEX</span>
                        </a>
                      </td>
                    </tr>
                  );
                })}
                {pagedDex.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      No DEX protocols matched your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            currentPage={page}
            totalItems={filteredDex.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="DEX protocols"
          />
        </section>
      )}
    </div>
  );
};
