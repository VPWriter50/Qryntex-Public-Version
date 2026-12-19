import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Info,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  createEmptySnapshot,
  fetchProtocolIntelligence,
  REFRESH_COOLDOWN_MS,
  searchJupiterSingleToken,
  shortAddr,
  type AaveReserveRow,
  type HyperliquidMarketRow,
  type JupiterTokenRow,
  type MorphoBlueMarket,
  type PendleMarketRow,
  type ProtocolIntelligenceSnapshot,
  type ProtocolKey,
  type ProtocolSourceMeta,
  type RaydiumPoolRow,
  type UniswapPoolRow,
} from '../../services/protocolIntelligence';
import { formatPercent, formatUsd } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';
import type { DefiProtocol, DefiYieldPool } from '../../types';
import { PaginationBar } from '../PaginationBar';

interface EcosystemIntegrationsProps {
  protocols: DefiProtocol[];
  yields: DefiYieldPool[];
  /** Optional snapshot lifted by parent DefiExplorer for overview telemetry. */
  snapshot?: ProtocolIntelligenceSnapshot;
  loading?: boolean;
  onSnapshotChange?: (snap: ProtocolIntelligenceSnapshot) => void;
  onLoadingChange?: (isLoading: boolean) => void;
}

type ProtocolView = 'overview' | ProtocolKey;
type SortDir = 'asc' | 'desc';

const PROTOCOL_ORDER: ProtocolKey[] = [
  'aave',
  'morpho',
  'uniswap',
  'lido',
  'circle',
  'pendle',
  'raydium',
  'jupiter',
  'hyperliquid',
];

const PROTOCOL_LABELS: Record<ProtocolKey, string> = {
  aave: 'Aave V3/V4',
  morpho: 'Morpho',
  uniswap: 'Uniswap',
  lido: 'Lido',
  circle: 'Circle / USDC',
  pendle: 'Pendle',
  raydium: 'Raydium',
  jupiter: 'Jupiter',
  hyperliquid: 'Hyperliquid',
};

const RATE_TYPE_LABELS: Record<ProtocolSourceMeta['rateType'], string> = {
  instantaneous: 'Instantaneous rate',
  '7d_sma': '7d SMA',
  '7d_realized': '7d realized avg',
  snapshot: 'Point-in-time snapshot',
  mixed: 'Implied & realized',
};

const PAGE_SIZE = 12;

function statusDotClass(status?: ProtocolSourceMeta['status']) {
  if (status === 'live') return 'bg-emerald-500';
  if (status === 'cached') return 'bg-sky-500';
  if (status === 'fallback') return 'bg-amber-500';
  return 'bg-rose-500';
}

function statusText(status?: ProtocolSourceMeta['status']) {
  if (status === 'live') return 'Live';
  if (status === 'cached') return 'Cached';
  if (status === 'fallback') return 'Fallback';
  return 'Unavailable';
}

function formatPrice(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  if (value >= 1000) return `$${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  if (value >= 1) return `$${value.toLocaleString(undefined, { maximumFractionDigits: 4 })}`;
  return `$${value.toLocaleString(undefined, { maximumFractionDigits: 6 })}`;
}

function formatPct(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) return 'Unavailable';
  return `${value.toFixed(digits)}%`;
}

function relativeTime(iso?: string | null): string {
  if (!iso) return 'Not checked';
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  return `${diffHr}h ago`;
}

const SourceMetaBanner: React.FC<{ meta: ProtocolSourceMeta }> = ({ meta }) => (
  <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-[#1E293B] dark:bg-[#070B12]">
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`inline-block h-2 w-2 rounded-full ${statusDotClass(meta.status)}`} />
        <span className="font-semibold text-slate-800 dark:text-slate-100">{meta.sourceName}</span>
        <span className="text-slate-400">·</span>
        <span className="font-medium text-slate-600 dark:text-slate-300">
          {statusText(meta.status)}
        </span>
        <span className="text-slate-400">·</span>
        <span className="text-slate-500 dark:text-slate-400">{RATE_TYPE_LABELS[meta.rateType]}</span>
        {meta.latencyMs !== null && (
          <span className="font-mono text-slate-400">({meta.latencyMs}ms)</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3 w-3" />
          Updated {relativeTime(meta.observedAt || meta.fetchedAt)}
        </span>
        <a
          href={sanitizeExternalUrl(meta.docsUrl)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => openExternalUrl(e, meta.docsUrl)}
          className="inline-flex items-center gap-1 font-medium text-[#0052FF] hover:underline dark:text-[#38BDF8]"
        >
          <span>Docs</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
      <Info className="mr-1 inline h-3 w-3 text-[#0052FF] dark:text-[#38BDF8]" />
      {meta.methodology}
    </p>
    {meta.errorDetail && (
      <p className="mt-1.5 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{meta.errorDetail}</span>
      </p>
    )}
  </div>
);

const CardSkeleton: React.FC = () => (
  <div className="animate-pulse rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
    <div className="flex items-center justify-between">
      <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="h-3 w-12 rounded bg-slate-200 dark:bg-slate-800" />
    </div>
    <div className="mt-4 h-7 w-28 rounded bg-slate-200 dark:bg-slate-800" />
    <div className="mt-3 space-y-2">
      <div className="h-3 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
      <div className="h-3 w-3/4 rounded bg-slate-100 dark:bg-slate-800/70" />
    </div>
  </div>
);

const MiniSparkline: React.FC<{ values: number[]; color?: string }> = ({
  values,
  color = '#10B981',
}) => {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const width = 120;
  const height = 28;
  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * (width - 4) + 2;
      const y = height - 4 - ((v - min) / span) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={width} height={height} className="overflow-visible" aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
};

const LidoAprChart: React.FC<{
  points: Array<{ timeUnix: number; dateLabel: string; aprPct: number }>;
  smaApr: number | null;
}> = ({ points, smaApr }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  if (points.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-[#1E293B]">
        No historical daily APR points returned by Lido API.
      </div>
    );
  }
  const allVals = [...points.map((p) => p.aprPct), ...(smaApr !== null ? [smaApr] : [])];
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const pad = Math.max(0.3, (rawMax - rawMin) * 0.18);
  const minV = Math.max(0, rawMin - pad);
  const maxV = rawMax + pad;
  const span = maxV - minV || 1;

  const w = 640;
  const h = 210;
  const ml = 46;
  const mr = 18;
  const mt = 18;
  const mb = 32;
  const pw = w - ml - mr;
  const ph = h - mt - mb;

  const xAt = (i: number) => (points.length === 1 ? ml + pw / 2 : ml + (i / (points.length - 1)) * pw);
  const yAt = (v: number) => mt + ph - ((v - minV) / span) * ph;

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.aprPct).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${xAt(points.length - 1).toFixed(1)} ${(mt + ph).toFixed(1)} L ${xAt(0).toFixed(1)} ${(mt + ph).toFixed(1)} Z`;

  const gridTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minV + t * span);
  const active = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="Lido stETH 7-day daily APR and SMA chart">
        {gridTicks.map((tick) => (
          <g key={tick}>
            <line
              x1={ml}
              x2={w - mr}
              y1={yAt(tick)}
              y2={yAt(tick)}
              className="stroke-slate-200 dark:stroke-[#1E293B]"
              strokeWidth="1"
            />
            <text
              x={ml - 8}
              y={yAt(tick) + 4}
              textAnchor="end"
              className="fill-slate-500 text-[11px] font-mono"
            >
              {tick.toFixed(1)}%
            </text>
          </g>
        ))}

        <path d={areaPath} className="fill-[#0052FF]/10 dark:fill-[#38BDF8]/10" />
        <path
          d={linePath}
          fill="none"
          className="stroke-[#0052FF] dark:stroke-[#38BDF8]"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {smaApr !== null && (
          <g>
            <line
              x1={ml}
              x2={w - mr}
              y1={yAt(smaApr)}
              y2={yAt(smaApr)}
              stroke="#10B981"
              strokeWidth="1.75"
              strokeDasharray="6 4"
            />
            <text
              x={w - mr - 4}
              y={yAt(smaApr) - 6}
              textAnchor="end"
              className="fill-emerald-600 dark:fill-[#10B981] text-[11px] font-mono font-semibold"
            >
              7d SMA {smaApr.toFixed(2)}%
            </text>
          </g>
        )}

        {points.map((p, i) => (
          <g
            key={p.timeUnix}
            onMouseEnter={() => setHoveredIdx(i)}
            onMouseLeave={() => setHoveredIdx(null)}
            className="cursor-pointer"
          >
            <rect x={xAt(i) - 24} y={mt} width={48} height={ph} fill="transparent" />
            <circle
              cx={xAt(i)}
              cy={yAt(p.aprPct)}
              r={hoveredIdx === i ? 6 : 4}
              className="fill-[#0052FF] stroke-white dark:fill-[#38BDF8] dark:stroke-[#0F1623]"
              strokeWidth="2"
            />
            <text
              x={xAt(i)}
              y={h - 10}
              textAnchor="middle"
              className="fill-slate-500 text-[11px] font-mono"
            >
              {p.dateLabel}
            </text>
          </g>
        ))}
      </svg>

      {active && (
        <div className="mt-2 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#070B12]">
          <span className="text-slate-600 dark:text-slate-300">
            Observation: <strong className="text-slate-900 dark:text-white">{active.dateLabel}</strong>
          </span>
          <span className="font-mono font-semibold text-[#0052FF] dark:text-[#38BDF8]">
            Daily APR: {active.aprPct.toFixed(3)}%
          </span>
        </div>
      )}
    </div>
  );
};

interface DetailDrawerState {
  title: string;
  subtitle: string;
  sourceUrl?: string;
  note?: string;
  rows: Array<{ label: string; value: string; mono?: boolean }>;
}

const DetailModal: React.FC<{ detail: DetailDrawerState; onClose: () => void }> = ({
  detail,
  onClose,
}) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-end bg-black/60 backdrop-blur-sm"
    role="dialog"
    aria-modal="true"
    onClick={onClose}
  >
    <div
      className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-[#1E293B] dark:bg-[#0F1623]"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-[#1E293B]">
        <div>
          <h4 className="text-base font-bold text-slate-900 dark:text-white">{detail.title}</h4>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{detail.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close detail panel"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-[#1E293B] dark:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-5">
        <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-[#1E293B] dark:border-[#1E293B]">
          {detail.rows.map((row) => (
            <div key={row.label} className="flex items-start justify-between gap-4 px-4 py-3 text-xs">
              <dt className="shrink-0 text-slate-500 dark:text-slate-400">{row.label}</dt>
              <dd
                className={`break-all text-right font-medium text-slate-900 dark:text-slate-100 ${
                  row.mono ? 'font-mono' : ''
                }`}
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
        {detail.note && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            {detail.note}
          </div>
        )}
      </div>
      {detail.sourceUrl && (
        <div className="border-t border-slate-200 p-4 dark:border-[#1E293B]">
          <a
            href={sanitizeExternalUrl(detail.sourceUrl)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => openExternalUrl(e, detail.sourceUrl!)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0052FF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0041CC]"
          >
            <span>Open External Source</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}
    </div>
  </div>
);

export const EcosystemIntegrations: React.FC<EcosystemIntegrationsProps> = ({
  protocols,
  yields,
  snapshot: externalSnap,
  loading: externalLoading,
  onSnapshotChange,
  onLoadingChange,
}) => {
  const [internalSnap, setInternalSnap] = useState<ProtocolIntelligenceSnapshot>(
    externalSnap || createEmptySnapshot()
  );
  const [internalLoading, setInternalLoading] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [activeView, setActiveView] = useState<ProtocolView>('overview');
  const [detail, setDetail] = useState<DetailDrawerState | null>(null);

  // Per-protocol UI controls
  const [search, setSearch] = useState('');
  const [chainFilter, setChainFilter] = useState('All');
  const [sortKey, setSortKey] = useState<string>('default');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);

  // Morpho sub-tab
  const [morphoTab, setMorphoTab] = useState<'markets' | 'vaults'>('markets');
  // Pendle active-only toggle
  const [pendleActiveOnly, setPendleActiveOnly] = useState(true);
  // Raydium type filter
  const [raydiumType, setRaydiumType] = useState('All');
  // Jupiter single-token search
  const [jupQuery, setJupQuery] = useState('');
  const [jupSearching, setJupSearching] = useState(false);
  const [jupSearchError, setJupSearchError] = useState<string | null>(null);
  const [customJupToken, setCustomJupToken] = useState<JupiterTokenRow | null>(null);

  const data = externalSnap && externalSnap.fetchedAt ? externalSnap : internalSnap;
  const loading = externalLoading ?? internalLoading;

  const setSnap = useCallback(
    (next: ProtocolIntelligenceSnapshot) => {
      setInternalSnap(next);
      onSnapshotChange?.(next);
    },
    [onSnapshotChange]
  );

  const setLoad = useCallback(
    (val: boolean) => {
      setInternalLoading(val);
      onLoadingChange?.(val);
    },
    [onLoadingChange]
  );

  const load = useCallback(
    async (force = false) => {
      if (force && Date.now() < cooldownUntil) return;
      setLoad(true);
      try {
        const snap = await fetchProtocolIntelligence({ force });
        setSnap(snap);
        if (force) setCooldownUntil(Date.now() + REFRESH_COOLDOWN_MS);
      } finally {
        setLoad(false);
      }
    },
    [cooldownUntil, setLoad, setSnap]
  );

  useEffect(() => {
    if (!data.fetchedAt) {
      void load(false);
    }
  }, [data.fetchedAt, load]);

  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownSec(rem);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  // Reset filters when switching protocol views
  useEffect(() => {
    setSearch('');
    setChainFilter('All');
    setSortKey('default');
    setSortDir('desc');
    setPage(1);
    setRaydiumType('All');
  }, [activeView]);

  useEffect(() => {
    setPage(1);
  }, [search, chainFilter, sortKey, sortDir, morphoTab, pendleActiveOnly, raydiumType]);

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const activeSourceCount = useMemo(
    () =>
      PROTOCOL_ORDER.filter(
        (k) => data.sources[k].status === 'live' || data.sources[k].status === 'cached'
      ).length,
    [data.sources]
  );

  const handleJupiterLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setJupSearching(true);
    setJupSearchError(null);
    const res = await searchJupiterSingleToken(jupQuery);
    setJupSearching(false);
    if (res.token) setCustomJupToken(res.token);
    else setJupSearchError(res.error || 'Token lookup unavailable.');
  };

  const activeJupiterToken = customJupToken || data.jupiterToken;

  // Derived filtered lists
  const aaveChains = useMemo(
    () => ['All', ...Array.from(new Set(data.aaveReserves.map((r) => r.chainName))).sort()],
    [data.aaveReserves]
  );
  const filteredAaveReserves = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = data.aaveReserves.filter((r) => {
      if (chainFilter !== 'All' && r.chainName !== chainFilter) return false;
      if (!q) return true;
      return (
        r.symbol.toLowerCase().includes(q) ||
        r.tokenName.toLowerCase().includes(q) ||
        r.marketName.toLowerCase().includes(q) ||
        r.chainName.toLowerCase().includes(q)
      );
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    return rows.sort((a, b) => {
      if (sortKey === 'supply') return ((a.supplyApyPct ?? -1) - (b.supplyApyPct ?? -1)) * mult;
      if (sortKey === 'borrow') return ((a.borrowApyPct ?? -1) - (b.borrowApyPct ?? -1)) * mult;
      if (sortKey === 'util') return ((a.utilizationPct ?? -1) - (b.utilizationPct ?? -1)) * mult;
      return ((a.availableLiquidityUsd ?? -1) - (b.availableLiquidityUsd ?? -1)) * mult;
    });
  }, [data.aaveReserves, search, chainFilter, sortKey, sortDir]);

  const morphoChains = useMemo(() => {
    const list =
      morphoTab === 'markets'
        ? data.morphoMarkets.map((m) => m.chainName)
        : data.morphoVaults.map((v) => v.chainName);
    return ['All', ...Array.from(new Set(list)).sort()];
  }, [data.morphoMarkets, data.morphoVaults, morphoTab]);

  const filteredMorphoMarkets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.morphoMarkets
      .filter((m) => {
        if (chainFilter !== 'All' && m.chainName !== chainFilter) return false;
        if (!q) return true;
        return (
          m.marketId.toLowerCase().includes(q) ||
          m.loanToken.toLowerCase().includes(q) ||
          m.collateralToken.toLowerCase().includes(q) ||
          m.chainName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const mult = sortDir === 'asc' ? 1 : -1;
        if (sortKey === 'supply') return ((a.supplyApy7dPct ?? -1) - (b.supplyApy7dPct ?? -1)) * mult;
        if (sortKey === 'borrow') return ((a.borrowApy7dPct ?? -1) - (b.borrowApy7dPct ?? -1)) * mult;
        if (sortKey === 'lltv') return ((a.lltvPct ?? -1) - (b.lltvPct ?? -1)) * mult;
        // Default: enriched markets first
        const aHas = a.supplyApy7dPct !== null ? 1 : 0;
        const bHas = b.supplyApy7dPct !== null ? 1 : 0;
        if (aHas !== bHas) return bHas - aHas;
        return (b.lltvPct ?? 0) - (a.lltvPct ?? 0);
      });
  }, [data.morphoMarkets, search, chainFilter, sortKey, sortDir]);

  const filteredMorphoVaults = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.morphoVaults.filter((v) => {
      if (chainFilter !== 'All' && v.chainName !== chainFilter) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.symbol.toLowerCase().includes(q) ||
        v.vaultAddress.toLowerCase().includes(q) ||
        v.curator.toLowerCase().includes(q)
      );
    });
  }, [data.morphoVaults, search, chainFilter]);

  const uniChains = useMemo(
    () => ['All', ...Array.from(new Set(data.uniswapPools.map((p) => p.chainName))).sort()],
    [data.uniswapPools]
  );
  const filteredUniswap = useMemo(() => {
    const q = search.trim().toLowerCase();
    const mult = sortDir === 'asc' ? 1 : -1;
    return data.uniswapPools
      .filter((p) => {
        if (chainFilter !== 'All' && p.chainName !== chainFilter) return false;
        if (!q) return true;
        return (
          p.baseSymbol.toLowerCase().includes(q) ||
          p.quoteSymbol.toLowerCase().includes(q) ||
          p.chainName.toLowerCase().includes(q) ||
          p.pairAddress.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortKey === 'volume') return ((a.volume24hUsd ?? -1) - (b.volume24hUsd ?? -1)) * mult;
        if (sortKey === 'price') return ((a.priceUsd ?? -1) - (b.priceUsd ?? -1)) * mult;
        return ((a.liquidityUsd ?? -1) - (b.liquidityUsd ?? -1)) * mult;
      });
  }, [data.uniswapPools, search, chainFilter, sortKey, sortDir]);

  const pendleChains = useMemo(
    () => ['All', ...Array.from(new Set(data.pendleMarkets.map((m) => m.chainName))).sort()],
    [data.pendleMarkets]
  );
  const filteredPendle = useMemo(() => {
    const q = search.trim().toLowerCase();
    const mult = sortDir === 'asc' ? 1 : -1;
    return data.pendleMarkets
      .filter((m) => {
        if (pendleActiveOnly && m.isExpired) return false;
        if (chainFilter !== 'All' && m.chainName !== chainFilter) return false;
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.protocol.toLowerCase().includes(q) ||
          m.chainName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortKey === 'implied') return ((a.impliedApyPct ?? -999) - (b.impliedApyPct ?? -999)) * mult;
        if (sortKey === 'volume') return ((a.volumeUsd ?? -1) - (b.volumeUsd ?? -1)) * mult;
        if (sortKey === 'maturity') return ((a.daysToMaturity ?? 99999) - (b.daysToMaturity ?? 99999)) * mult;
        return ((a.totalTvlUsd ?? -1) - (b.totalTvlUsd ?? -1)) * mult;
      });
  }, [data.pendleMarkets, pendleActiveOnly, chainFilter, search, sortKey, sortDir]);

  const raydiumTypes = useMemo(
    () => ['All', ...Array.from(new Set(data.raydiumPools.map((p) => p.type))).sort()],
    [data.raydiumPools]
  );
  const filteredRaydium = useMemo(() => {
    const q = search.trim().toLowerCase();
    const mult = sortDir === 'asc' ? 1 : -1;
    return data.raydiumPools
      .filter((p) => {
        if (raydiumType !== 'All' && p.type !== raydiumType) return false;
        if (!q) return true;
        return (
          p.mintASymbol.toLowerCase().includes(q) ||
          p.mintBSymbol.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortKey === 'volume') return ((a.volume24hUsd ?? -1) - (b.volume24hUsd ?? -1)) * mult;
        if (sortKey === 'apr') return ((a.reportedAprPct ?? -1) - (b.reportedAprPct ?? -1)) * mult;
        return ((a.tvlUsd ?? -1) - (b.tvlUsd ?? -1)) * mult;
      });
  }, [data.raydiumPools, raydiumType, search, sortKey, sortDir]);

  const filteredHyperliquid = useMemo(() => {
    const q = search.trim().toLowerCase();
    const mult = sortDir === 'asc' ? 1 : -1;
    return data.hyperliquidMarkets
      .filter((m) => (!q ? true : m.name.toLowerCase().includes(q)))
      .sort((a, b) => {
        if (sortKey === 'funding') return ((a.fundingHourlyPct ?? -999) - (b.fundingHourlyPct ?? -999)) * mult;
        if (sortKey === 'oi') return ((a.openInterestNotionalUsd ?? -1) - (b.openInterestNotionalUsd ?? -1)) * mult;
        if (sortKey === 'change') return ((a.change24hPct ?? -999) - (b.change24hPct ?? -999)) * mult;
        return ((a.volume24hNotionalUsd ?? -1) - (b.volume24hNotionalUsd ?? -1)) * mult;
      });
  }, [data.hyperliquidMarkets, search, sortKey, sortDir]);

  const filteredUsdcChains = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.circle.topChains.filter((c) => (!q ? true : c.chain.toLowerCase().includes(q)));
  }, [data.circle.topChains, search]);

  // Overview card helper metrics
  const overviewCards = useMemo(() => {
    const aaveTopSupply = data.aaveReserves.reduce<number | null>(
      (max, r) => (r.supplyApyPct !== null && (max === null || r.supplyApyPct > max) ? r.supplyApyPct : max),
      null
    );
    const morphoWithApy = data.morphoMarkets.find((m) => m.supplyApy7dPct !== null);
    const uniLiq = data.uniswapPools.reduce((s, p) => s + (p.liquidityUsd || 0), 0);
    const uniVol = data.uniswapPools.reduce((s, p) => s + (p.volume24hUsd || 0), 0);
    const pendleTopImplied = data.pendleMarkets
      .filter((m) => !m.isExpired)
      .reduce<number | null>(
        (max, m) => (m.impliedApyPct !== null && (max === null || m.impliedApyPct > max) ? m.impliedApyPct : max),
        null
      );
    const rayVol = data.raydiumPools.reduce((s, p) => s + (p.volume24hUsd || 0), 0);
    const rayMaxApr = data.raydiumPools.reduce<number | null>(
      (max, p) => (p.reportedAprPct !== null && (max === null || p.reportedAprPct > max) ? p.reportedAprPct : max),
      null
    );
    const hlBtc = data.hyperliquidMarkets.find((m) => m.name === 'BTC') || data.hyperliquidMarkets[0];
    const hlVol = data.hyperliquidMarkets.reduce((s, m) => s + (m.volume24hNotionalUsd || 0), 0);

    return [
      {
        key: 'aave' as ProtocolKey,
        headlineLabel: 'V3 Reserve Records',
        headline: `${data.aaveReserves.length}`,
        sub: `${data.aaveMarkets.length} markets · ${data.aaveV4Chains.length} V4 chains`,
        metrics: [
          { label: 'Max supply APY', value: aaveTopSupply !== null ? `${aaveTopSupply.toFixed(2)}%` : '—' },
          { label: 'Chains covered', value: `${Math.max(0, aaveChains.length - 1)}` },
        ],
      },
      {
        key: 'morpho' as ProtocolKey,
        headlineLabel: 'Listed Blue Markets',
        headline: `${data.morphoMarkets.length}`,
        sub: `${data.morphoVaults.length} recent V2 vaults`,
        metrics: [
          {
            label: 'Sample 7d realized',
            value: morphoWithApy?.supplyApy7dPct != null ? `${morphoWithApy.supplyApy7dPct.toFixed(2)}%` : 'Unavailable',
          },
          { label: 'Rewards included', value: 'No (excluded)' },
        ],
      },
      {
        key: 'uniswap' as ProtocolKey,
        headlineLabel: 'Indexed Major Pools',
        headline: `${data.uniswapPools.length}`,
        sub: `DexScreener · Fee tier unavailable`,
        metrics: [
          { label: 'Sample pool liq.', value: data.uniswapPools.length ? formatUsd(uniLiq, true) : '—' },
          { label: 'Sample 24h vol.', value: data.uniswapPools.length ? formatUsd(uniVol, true) : '—' },
        ],
      },
      {
        key: 'lido' as ProtocolKey,
        headlineLabel: 'stETH 7-Day SMA APR',
        headline: data.lido.smaApr7dPct !== null ? `${data.lido.smaApr7dPct.toFixed(2)}%` : '—',
        sub: `Latest daily: ${data.lido.latestDailyAprPct !== null ? `${data.lido.latestDailyAprPct.toFixed(2)}%` : '—'}`,
        sparkline: data.lido.aprs.map((p) => p.aprPct),
        metrics: [
          { label: 'Observations', value: `${data.lido.aprs.length} daily` },
          { label: 'Updated', value: relativeTime(data.lido.observedAt) },
        ],
      },
      {
        key: 'circle' as ProtocolKey,
        headlineLabel: 'USDC Circulating Supply',
        headline: data.circle.circulatingUsd ? formatUsd(data.circle.circulatingUsd, true) : '—',
        sub: `${data.circle.activeChainsCount ?? '—'} active chains (DefiLlama)`,
        metrics: [
          {
            label: 'Top chain share',
            value: data.circle.topChains[0]
              ? `${data.circle.topChains[0].chain} (${data.circle.topChains[0].sharePct.toFixed(1)}%)`
              : 'Unavailable',
          },
          { label: 'Attestation', value: 'Not PoR' },
        ],
      },
      {
        key: 'pendle' as ProtocolKey,
        headlineLabel: 'PT/YT Markets Sampled',
        headline: `${data.pendleMarkets.length}`,
        sub: data.pendleTotalCount ? `${data.pendleTotalCount} total upstream` : 'Pendle Core V2',
        metrics: [
          { label: 'Max implied APY', value: pendleTopImplied !== null ? `${pendleTopImplied.toFixed(2)}%` : '—' },
          { label: 'Active in sample', value: `${data.pendleMarkets.filter((m) => !m.isExpired).length}` },
        ],
      },
      {
        key: 'raydium' as ProtocolKey,
        headlineLabel: 'Top Solana Pools',
        headline: `${data.raydiumPools.length}`,
        sub: 'Ranked by reported liquidity',
        metrics: [
          { label: 'Sample 24h vol.', value: data.raydiumPools.length ? formatUsd(rayVol, true) : '—' },
          { label: 'Max reported APR', value: rayMaxApr !== null ? `${rayMaxApr.toFixed(2)}%` : '—' },
        ],
      },
      {
        key: 'jupiter' as ProtocolKey,
        headlineLabel: activeJupiterToken ? `${activeJupiterToken.symbol} Price` : 'Token Lookup',
        headline: activeJupiterToken ? formatPrice(activeJupiterToken.usdPrice) : '—',
        sub: activeJupiterToken
          ? `${activeJupiterToken.isVerified ? 'Verified' : 'Unverified'} · Organic ${
              activeJupiterToken.organicScore?.toFixed(0) ?? '—'
            }/100`
          : 'Single keyless lookup',
        metrics: [
          { label: 'Liquidity', value: activeJupiterToken?.liquidityUsd ? formatUsd(activeJupiterToken.liquidityUsd, true) : '—' },
          { label: 'Holders', value: activeJupiterToken?.holderCount ? activeJupiterToken.holderCount.toLocaleString() : '—' },
        ],
      },
      {
        key: 'hyperliquid' as ProtocolKey,
        headlineLabel: hlBtc ? `${hlBtc.name} Mark Price` : 'Perpetual Markets',
        headline: hlBtc ? formatPrice(hlBtc.markPx) : '—',
        sub: `${data.hyperliquidMarkets.length} top active perps by volume`,
        metrics: [
          { label: 'Top-40 24h vol.', value: data.hyperliquidMarkets.length ? formatUsd(hlVol, true) : '—' },
          {
            label: `${hlBtc?.name || 'BTC'} 1h funding`,
            value: hlBtc?.fundingHourlyPct != null ? `${hlBtc.fundingHourlyPct.toFixed(4)}%` : '—',
          },
        ],
      },
    ];
  }, [data, aaveChains.length, activeJupiterToken]);

  const openAaveDetail = (r: AaveReserveRow) =>
    setDetail({
      title: `${r.symbol} · ${r.marketName}`,
      subtitle: `${r.chainName} (Chain ID ${r.chainId}) · Aave V3`,
      sourceUrl: 'https://app.aave.com/',
      rows: [
        { label: 'Underlying Token', value: r.tokenName },
        { label: 'Token Contract', value: r.tokenAddress || 'Unavailable', mono: true },
        { label: 'Market Contract', value: r.marketAddress, mono: true },
        { label: 'Supply APY (Instant)', value: formatPct(r.supplyApyPct), mono: true },
        { label: 'Borrow APY (Variable)', value: formatPct(r.borrowApyPct), mono: true },
        { label: 'Utilization Rate', value: formatPct(r.utilizationPct), mono: true },
        {
          label: 'Available Liquidity',
          value: r.availableLiquidityUsd !== null ? formatUsd(r.availableLiquidityUsd, true) : 'Unavailable',
          mono: true,
        },
        { label: 'Collateral Eligible', value: r.canBeCollateral ? 'Yes' : 'No' },
        { label: 'Status Flags', value: r.isPaused ? 'Paused' : r.isFrozen ? 'Frozen' : 'Active' },
      ],
    });

  const openMorphoDetail = (m: MorphoBlueMarket) =>
    setDetail({
      title: `Morpho Blue Market · ${m.chainName}`,
      subtitle: `Chain ${m.chainId} · 7d realized APY averages`,
      sourceUrl: 'https://app.morpho.org/',
      note: 'total_supply_assets and total_borrow_assets from Morpho Public API are raw loan-token base units (not USD-normalized). Utilization is a unitless ratio and remains exact.',
      rows: [
        { label: 'Market ID', value: m.marketId, mono: true },
        { label: 'Loan Token', value: m.loanToken, mono: true },
        { label: 'Collateral Token', value: m.collateralToken, mono: true },
        { label: 'Oracle Address', value: m.oracleAddress || 'Unavailable', mono: true },
        { label: 'LLTV', value: formatPct(m.lltvPct, 1), mono: true },
        { label: 'Utilization (Ratio)', value: formatPct(m.utilizationPct, 2), mono: true },
        { label: 'Supply APY (6h / 24h)', value: `${formatPct(m.supplyApy6hPct)} / ${formatPct(m.supplyApy24hPct)}`, mono: true },
        { label: 'Supply APY (7d / 30d)', value: `${formatPct(m.supplyApy7dPct)} / ${formatPct(m.supplyApy30dPct)}`, mono: true },
        { label: 'Borrow APY (7d / 30d)', value: `${formatPct(m.borrowApy7dPct)} / ${formatPct(m.borrowApy30dPct)}`, mono: true },
        { label: 'Total Supply (Raw units)', value: m.totalSupplyRaw || 'Not fetched', mono: true },
        { label: 'Total Borrow (Raw units)', value: m.totalBorrowRaw || 'Not fetched', mono: true },
        { label: 'Last Indexed Block', value: m.lastIndexedBlock || 'Unavailable', mono: true },
        { label: 'Last Accrual', value: m.lastAccrualAt ? new Date(m.lastAccrualAt).toLocaleString() : 'Unavailable' },
      ],
    });

  const openUniswapDetail = (p: UniswapPoolRow) =>
    setDetail({
      title: `${p.baseSymbol} / ${p.quoteSymbol}`,
      subtitle: `${p.chainName} · ${p.dexId}${p.versionLabel ? ` ${p.versionLabel}` : ''}`,
      sourceUrl: p.url || 'https://app.uniswap.org/',
      note: 'Fee tier is not reliably exposed by the public DexScreener search endpoint, so it is explicitly shown as Unavailable rather than estimated.',
      rows: [
        { label: 'Pair Address', value: p.pairAddress, mono: true },
        { label: 'Base Contract', value: p.baseAddress || 'Unavailable', mono: true },
        { label: 'Quote Contract', value: p.quoteAddress || 'Unavailable', mono: true },
        { label: 'Version Label', value: p.versionLabel || 'Unspecified' },
        { label: 'Fee Tier', value: 'Unavailable' },
        { label: 'Price (USD)', value: formatPrice(p.priceUsd), mono: true },
        { label: 'Reported Liquidity', value: p.liquidityUsd !== null ? formatUsd(p.liquidityUsd, true) : 'Unavailable', mono: true },
        { label: '24h Volume', value: p.volume24hUsd !== null ? formatUsd(p.volume24hUsd, true) : 'Unavailable', mono: true },
        { label: '24h Price Change', value: p.priceChange24hPct !== null ? formatPercent(p.priceChange24hPct) : 'Unavailable', mono: true },
      ],
    });

  const openPendleDetail = (m: PendleMarketRow) =>
    setDetail({
      title: `${m.name} · ${m.protocol}`,
      subtitle: `${m.chainName} (Chain ID ${m.chainId}) · Pendle V2`,
      sourceUrl: 'https://app.pendle.finance/trade/markets',
      rows: [
        { label: 'Market Address', value: m.address, mono: true },
        { label: 'PT Token', value: m.ptAddress || 'Unavailable', mono: true },
        { label: 'YT Token', value: m.ytAddress || 'Unavailable', mono: true },
        { label: 'Maturity / Expiry', value: m.expiry ? new Date(m.expiry).toLocaleDateString() : 'Unavailable' },
        { label: 'Days Remaining', value: m.daysToMaturity !== null ? (m.isExpired ? 'Expired' : `${m.daysToMaturity}d`) : 'Unavailable', mono: true },
        { label: 'Implied APY', value: formatPct(m.impliedApyPct), mono: true },
        { label: 'Underlying APY', value: formatPct(m.underlyingApyPct), mono: true },
        { label: 'Aggregated LP APY', value: formatPct(m.aggregatedApyPct), mono: true },
        { label: 'Swap Fee APY', value: formatPct(m.swapFeeApyPct, 3), mono: true },
        { label: 'Total TVL (USD)', value: m.totalTvlUsd !== null ? formatUsd(m.totalTvlUsd, true) : 'Unavailable', mono: true },
        { label: 'Pool Liquidity', value: m.liquidityUsd !== null ? formatUsd(m.liquidityUsd, true) : 'Unavailable', mono: true },
        { label: 'Trading Volume', value: m.volumeUsd !== null ? formatUsd(m.volumeUsd, true) : 'Unavailable', mono: true },
      ],
    });

  const openRaydiumDetail = (p: RaydiumPoolRow) =>
    setDetail({
      title: `${p.mintASymbol} / ${p.mintBSymbol}`,
      subtitle: `Solana · Raydium ${p.type} Pool`,
      sourceUrl: 'https://raydium.io/liquidity-pools/',
      rows: [
        { label: 'Pool Address', value: p.id, mono: true },
        { label: 'Mint A', value: p.mintAAddress || 'Unavailable', mono: true },
        { label: 'Mint B', value: p.mintBAddress || 'Unavailable', mono: true },
        { label: 'Pool Type', value: p.type },
        { label: 'Pool Fee Rate', value: formatPct(p.feeRatePct, 3), mono: true },
        { label: 'Reported TVL', value: p.tvlUsd !== null ? formatUsd(p.tvlUsd, true) : 'Unavailable', mono: true },
        { label: '24h Volume', value: p.volume24hUsd !== null ? formatUsd(p.volume24hUsd, true) : 'Unavailable', mono: true },
        { label: '24h Fees Generated', value: p.volumeFee24hUsd !== null ? formatUsd(p.volumeFee24hUsd, true) : 'Unavailable', mono: true },
        { label: 'Venue-Reported 24h APR', value: formatPct(p.reportedAprPct), mono: true },
        { label: 'Fee APR (24h)', value: formatPct(p.feeAprPct), mono: true },
      ],
    });

  const openHyperliquidDetail = (m: HyperliquidMarketRow) =>
    setDetail({
      title: `${m.name}-PERP`,
      subtitle: `Hyperliquid Perpetuals · Max ${m.maxLeverage ?? '—'}x leverage`,
      sourceUrl: 'https://app.hyperliquid.xyz/trade',
      note: 'Hyperliquid returns openInterest in base-asset units. Notional OI USD shown here is calculated as openInterestBase × markPx.',
      rows: [
        { label: 'Mark Price', value: formatPrice(m.markPx), mono: true },
        { label: 'Oracle Price', value: formatPrice(m.oraclePx), mono: true },
        { label: 'Previous Day Price', value: formatPrice(m.prevDayPx), mono: true },
        { label: '24h Price Change', value: m.change24hPct !== null ? formatPercent(m.change24hPct) : 'Unavailable', mono: true },
        { label: 'Premium vs Oracle', value: formatPct(m.premiumPct, 4), mono: true },
        { label: '1h Funding Rate', value: formatPct(m.fundingHourlyPct, 5), mono: true },
        { label: 'Implied Annualized Funding', value: formatPct(m.fundingAnnualizedPct, 2), mono: true },
        { label: 'OI (Base Asset Units)', value: m.openInterestBase !== null ? `${m.openInterestBase.toLocaleString(undefined, { maximumFractionDigits: 4 })} ${m.name}` : 'Unavailable', mono: true },
        { label: 'OI (Notional USD, calc.)', value: m.openInterestNotionalUsd !== null ? formatUsd(m.openInterestNotionalUsd, true) : 'Unavailable', mono: true },
        { label: '24h Notional Volume', value: m.volume24hNotionalUsd !== null ? formatUsd(m.volume24hNotionalUsd, true) : 'Unavailable', mono: true },
      ],
    });

  const sortBtn = (label: string, key: string, align: 'left' | 'right' = 'right') => (
    <button
      type="button"
      onClick={() => toggleSort(key)}
      className={`inline-flex items-center gap-1 font-medium hover:text-[#0052FF] dark:hover:text-[#38BDF8] ${
        align === 'right' ? 'justify-end' : 'justify-start'
      }`}
    >
      <span>{label}</span>
      <ArrowUpDown className={`h-3 w-3 ${sortKey === key ? 'text-[#0052FF] dark:text-[#38BDF8]' : 'opacity-40'}`} />
    </button>
  );

  return (
    <div className="space-y-5">
      {/* Workspace Header & Refresh Controls */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#1E293B] dark:bg-[#0F1623]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Activity className="h-4 w-4 text-[#0052FF] dark:text-[#38BDF8]" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Protocol Intelligence Directory
              </h3>
              <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                Read-only
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {activeSourceCount}/9 sources healthy
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Direct public, keyless adapters across lending, DEX, staking, stablecoin, yield, and perp venues. No wallets, custody, or transactions.
              {data.fetchedAt && (
                <span className="ml-1.5 text-slate-400">
                  · {data.fromCache ? 'Served from 3m cache' : 'Synced'} {relativeTime(data.fetchedAt)}
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading || cooldownSec > 0}
            className="inline-flex min-h-[38px] items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0052FF] disabled:opacity-60 dark:border-[#1E293B] dark:bg-[#070B12] dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>
              {loading
                ? 'Refreshing sources…'
                : cooldownSec > 0
                  ? `Refresh (${cooldownSec}s)`
                  : 'Refresh All (9)'}
            </span>
          </button>
        </div>

        {/* Dedicated Protocol Selector Tabs */}
        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3 dark:border-[#1E293B]">
          <button
            type="button"
            onClick={() => setActiveView('overview')}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              activeView === 'overview'
                ? 'border-[#0052FF] bg-[#0052FF] text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400 dark:border-[#1E293B] dark:bg-[#070B12] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            All 9 Overview
          </button>
          {PROTOCOL_ORDER.map((key) => {
            const meta = data.sources[key];
            const isActive = activeView === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveView(key)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'border-[#0052FF] bg-[#0052FF] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400 dark:border-[#1E293B] dark:bg-[#070B12] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-white' : statusDotClass(meta.status)}`} />
                <span>{PROTOCOL_LABELS[key]}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* OVERVIEW: 9 Protocol-Specific Intelligence Cards */}
      {activeView === 'overview' && (
        <div className="space-y-5">
          {loading && !data.fetchedAt ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 9 }).map((_, idx) => (
                <CardSkeleton key={idx} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {overviewCards.map((card) => {
                const meta = data.sources[card.key];
                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => setActiveView(card.key)}
                    className="group flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-all hover:border-[#0052FF] hover:shadow-md dark:border-[#1E293B] dark:bg-[#0F1623] dark:shadow-none dark:hover:border-[#38BDF8]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className={`h-2 w-2 rounded-full ${statusDotClass(meta.status)}`} />
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              {PROTOCOL_LABELS[card.key]}
                            </h4>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {meta.sourceName}
                          </p>
                        </div>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {RATE_TYPE_LABELS[meta.rateType]}
                        </span>
                      </div>

                      <div className="mt-4 flex items-end justify-between gap-2">
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {card.headlineLabel}
                          </div>
                          <div className="mt-0.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
                            {card.headline}
                          </div>
                        </div>
                        {card.sparkline && <MiniSparkline values={card.sparkline} />}
                      </div>

                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{card.sub}</p>
                    </div>

                    <div className="mt-4 border-t border-slate-100 pt-3 dark:border-[#1E293B]">
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        {card.metrics.map((m) => (
                          <div key={m.label}>
                            <div className="text-slate-500 dark:text-slate-400">{m.label}</div>
                            <div className="mt-0.5 truncate font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                              {m.value}
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="mt-3 flex items-center justify-between text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                        <span>Open dedicated view</span>
                        <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Broader DefiLlama coverage (reuses existing app fetch, zero duplicate calls) */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#1E293B] dark:bg-[#0F1623]">
            <div className="border-b border-slate-200 p-4 dark:border-[#1E293B]">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Broader DeFi Coverage Indexed by DefiLlama
              </h4>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Reuses QRYNTEX&apos;s existing DefiLlama dataset ({protocols.length} protocols ·{' '}
                {yields.length.toLocaleString()} yield pools) with no additional API calls. TVL figures are individual protocol TVLs and are not summed across overlapping sources.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
              {protocols
                .filter((p) =>
                  /aave|morpho|uniswap|curve|compound|maker|sky|spark|pendle|lido|rocket pool|eigenlayer|ether\.fi|balancer|aerodrome|gmx|hyperliquid|jupiter|raydium|kamino|ondo/i.test(
                    p.name
                  )
                )
                .sort((a, b) => b.tvl - a.tvl)
                .slice(0, 18)
                .map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 p-3 dark:border-[#1E293B]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {p.name}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {p.category} · {p.chains.slice(0, 2).join(', ')}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatUsd(p.tvl, true)}
                      </div>
                      <a
                        href={sanitizeExternalUrl(p.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, p.url)}
                        className="inline-flex items-center gap-1 text-xs text-[#0052FF] hover:underline dark:text-[#38BDF8]"
                      >
                        <span>Source</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                ))}
              {!protocols.length && (
                <p className="col-span-full py-4 text-center text-xs text-slate-500">
                  DefiLlama protocol index is currently unavailable.
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      {/* AAVE V3 / V4 DEDICATED VIEW */}
      {activeView === 'aave' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
          <SourceMetaBanner meta={data.sources.aave} />

          {/* V4 Chain Coverage + V3 Market Summary */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-slate-200 p-3 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Aave V3 Markets Indexed</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {data.aaveMarkets.length}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">{data.aaveReserves.length} asset reserves</div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Largest V3 Market Liquidity</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {data.aaveMarkets[0]?.totalMarketSizeUsd
                  ? formatUsd(data.aaveMarkets[0].totalMarketSizeUsd, true)
                  : '—'}
              </div>
              <div className="mt-0.5 truncate text-xs text-slate-500">
                {data.aaveMarkets[0]?.name || '—'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Aave V4 Chain Registry</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {data.aaveV4Chains.length}
              </div>
              <div className="mt-0.5 truncate text-xs text-slate-500">
                {data.aaveV4Chains.map((c) => c.name).join(', ') || 'Unavailable'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search asset, market, chain…"
                className="w-60 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#0052FF] focus:outline-none dark:border-[#1E293B] dark:bg-[#070B12] dark:text-white"
              />
            </div>
            <select
              value={chainFilter}
              onChange={(e) => setChainFilter(e.target.value)}
              aria-label="Filter Aave reserves by chain"
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-[#1E293B] dark:bg-[#070B12] dark:text-slate-200"
            >
              {aaveChains.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Chains' : c}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#1E293B]">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 dark:bg-[#070B12] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Chain</th>
                  <th className="px-4 py-3">Market</th>
                  <th className="px-4 py-3">Asset</th>
                  <th className="px-4 py-3 text-right">{sortBtn('Supply APY', 'supply')}</th>
                  <th className="px-4 py-3 text-right">{sortBtn('Borrow APY', 'borrow')}</th>
                  <th className="px-4 py-3 text-right">{sortBtn('Utilization', 'util')}</th>
                  <th className="px-4 py-3 text-right">{sortBtn('Avail. Liquidity', 'default')}</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {filteredAaveReserves.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => openAaveDetail(r)}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-[#1E293B]/40"
                  >
                    <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">
                      {r.chainName}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{r.marketName}</td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900 dark:text-white">{r.symbol}</span>
                      <span className="ml-1.5 text-slate-400">{shortAddr(r.tokenAddress)}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-600 dark:text-[#10B981]">
                      {r.supplyApyPct !== null ? `${r.supplyApyPct.toFixed(2)}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      {r.borrowApyPct !== null ? `${r.borrowApyPct.toFixed(2)}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {r.utilizationPct !== null ? `${r.utilizationPct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {r.availableLiquidityUsd !== null
                        ? formatUsd(r.availableLiquidityUsd, true)
                        : 'Unavailable'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {r.isPaused ? (
                        <span className="font-semibold text-rose-600 dark:text-rose-400">Paused</span>
                      ) : r.isFrozen ? (
                        <span className="font-semibold text-amber-600 dark:text-amber-400">Frozen</span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">
                          {r.canBeCollateral ? 'Collateral' : 'Active'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {!filteredAaveReserves.length && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      {loading ? 'Loading Aave V3/V4 reserves…' : 'No Aave reserves matched your filters.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            currentPage={page}
            totalItems={filteredAaveReserves.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="reserves"
          />
        </section>
      )}

      {/* MORPHO DEDICATED VIEW */}
      {activeView === 'morpho' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
          <SourceMetaBanner meta={data.sources.morpho} />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-[#1E293B] dark:bg-[#070B12]">
              <button
                type="button"
                onClick={() => setMorphoTab('markets')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  morphoTab === 'markets' ? 'bg-[#0052FF] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Blue Markets ({data.morphoMarkets.length})
              </button>
              <button
                type="button"
                onClick={() => setMorphoTab('vaults')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  morphoTab === 'vaults' ? 'bg-[#0052FF] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                V2 Vault Directory ({data.morphoVaults.length})
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search market ID, address, curator…"
                  className="w-60 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#0052FF] focus:outline-none dark:border-[#1E293B] dark:bg-[#070B12] dark:text-white"
                />
              </div>
              <select
                value={chainFilter}
                onChange={(e) => setChainFilter(e.target.value)}
                aria-label="Filter Morpho by chain"
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-[#1E293B] dark:bg-[#070B12] dark:text-slate-200"
              >
                {morphoChains.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? 'All Chains' : c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {morphoTab === 'markets' ? (
            <>
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                Unit safety notice: APYs shown for enriched markets are <strong>7-day realized averages (rewards excluded)</strong>. Raw supply/borrow amounts are base token units (never converted to USD here) — click any row to inspect raw units and utilization ratio.
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#1E293B]">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-[#070B12] dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Chain</th>
                      <th className="px-4 py-3">Market ID</th>
                      <th className="px-4 py-3">Loan / Collateral</th>
                      <th className="px-4 py-3 text-right">{sortBtn('LLTV', 'lltv')}</th>
                      <th className="px-4 py-3 text-right">{sortBtn('Supply 7d APY', 'supply')}</th>
                      <th className="px-4 py-3 text-right">{sortBtn('Borrow 7d APY', 'borrow')}</th>
                      <th className="px-4 py-3 text-right">Util. Ratio</th>
                      <th className="px-4 py-3 text-right">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                    {filteredMorphoMarkets.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((m) => (
                      <tr
                        key={`${m.chainId}-${m.marketId}`}
                        onClick={() => openMorphoDetail(m)}
                        className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-[#1E293B]/40"
                      >
                        <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">
                          {m.chainName}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-900 dark:text-white">
                          {shortAddr(m.marketId)}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-500 dark:text-slate-400">
                          {shortAddr(m.loanToken)} / {shortAddr(m.collateralToken)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {m.lltvPct !== null ? `${m.lltvPct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-600 dark:text-[#10B981]">
                          {m.supplyApy7dPct !== null ? `${m.supplyApy7dPct.toFixed(2)}%` : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                          {m.borrowApy7dPct !== null ? `${m.borrowApy7dPct.toFixed(2)}%` : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {m.utilizationPct !== null ? `${m.utilizationPct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-500 dark:text-slate-400">
                          {m.supplyApy7dPct !== null ? 'Enriched' : 'Config only'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                currentPage={page}
                totalItems={filteredMorphoMarkets.length}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
                itemLabel="markets"
              />
            </>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#1E293B]">
                <table className="w-full min-w-[700px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-[#070B12] dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Vault / Symbol</th>
                      <th className="px-4 py-3">Chain</th>
                      <th className="px-4 py-3">Version</th>
                      <th className="px-4 py-3">Vault Address</th>
                      <th className="px-4 py-3">Curator</th>
                      <th className="px-4 py-3 text-right">Perf. Fee</th>
                      <th className="px-4 py-3 text-right">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                    {filteredMorphoVaults.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((v) => (
                      <tr
                        key={`${v.chainId}-${v.vaultAddress}`}
                        onClick={() =>
                          setDetail({
                            title: v.name,
                            subtitle: `${v.chainName} · Morpho Vault v${v.version}`,
                            sourceUrl: 'https://app.morpho.org/',
                            note: 'Vault directory metadata only. TVL and live vault APY are not returned by this discovery endpoint.',
                            rows: [
                              { label: 'Symbol', value: v.symbol },
                              { label: 'Vault Address', value: v.vaultAddress, mono: true },
                              { label: 'Underlying Asset', value: v.assetAddress || 'Unavailable', mono: true },
                              { label: 'Curator', value: v.curator || 'Unavailable', mono: true },
                              { label: 'Performance Fee', value: formatPct(v.performanceFeePct), mono: true },
                              { label: 'Management Fee', value: formatPct(v.managementFeePct), mono: true },
                              { label: 'Created', value: v.createdAt ? new Date(v.createdAt).toLocaleDateString() : 'Unavailable' },
                            ],
                          })
                        }
                        className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-[#1E293B]/40"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{v.name}</div>
                          <div className="font-mono text-slate-500">{v.symbol}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{v.chainName}</td>
                        <td className="px-4 py-3 font-mono text-slate-500">v{v.version}</td>
                        <td className="px-4 py-3 font-mono text-slate-500">{shortAddr(v.vaultAddress)}</td>
                        <td className="px-4 py-3 font-mono text-slate-500">{shortAddr(v.curator)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {v.performanceFeePct !== null ? `${v.performanceFeePct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-500">
                          {v.createdAt ? new Date(v.createdAt).toLocaleDateString() : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                currentPage={page}
                totalItems={filteredMorphoVaults.length}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
                itemLabel="vaults"
              />
            </>
          )}
        </section>
      )}

      {/* UNISWAP DEDICATED VIEW */}
      {activeView === 'uniswap' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
          <SourceMetaBanner meta={data.sources.uniswap} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search pair or contract…"
                className="w-60 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#0052FF] focus:outline-none dark:border-[#1E293B] dark:bg-[#070B12] dark:text-white"
              />
            </div>
            <select
              value={chainFilter}
              onChange={(e) => setChainFilter(e.target.value)}
              aria-label="Filter Uniswap pools by chain"
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-[#1E293B] dark:bg-[#070B12] dark:text-slate-200"
            >
              {uniChains.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Chains' : c}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#1E293B]">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 dark:bg-[#070B12] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Pair</th>
                  <th className="px-4 py-3">Chain</th>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Fee Tier</th>
                  <th className="px-4 py-3 text-right">{sortBtn('Price USD', 'price')}</th>
                  <th className="px-4 py-3 text-right">{sortBtn('Liquidity', 'default')}</th>
                  <th className="px-4 py-3 text-right">{sortBtn('24h Volume', 'volume')}</th>
                  <th className="px-4 py-3 text-right">24h Chg</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {filteredUniswap.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((p) => (
                  <tr
                    key={p.key}
                    onClick={() => openUniswapDetail(p)}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-[#1E293B]/40"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {p.baseSymbol} / {p.quoteSymbol}
                      </div>
                      <div className="font-mono text-slate-400">{shortAddr(p.pairAddress)}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{p.chainName}</td>
                    <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300">
                      {p.versionLabel || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-400">Unavailable</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatPrice(p.priceUsd)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {p.liquidityUsd !== null ? formatUsd(p.liquidityUsd, true) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {p.volume24hUsd !== null ? formatUsd(p.volume24hUsd, true) : '—'}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums font-medium ${
                        (p.priceChange24hPct ?? 0) >= 0
                          ? 'text-emerald-600 dark:text-[#10B981]'
                          : 'text-rose-600 dark:text-[#EF4444]'
                      }`}
                    >
                      {p.priceChange24hPct !== null ? formatPercent(p.priceChange24hPct) : '—'}
                    </td>
                  </tr>
                ))}
                {!filteredUniswap.length && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No matching Uniswap pools returned for the search queries.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            currentPage={page}
            totalItems={filteredUniswap.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="pools"
          />
        </section>
      )}

      {/* LIDO DEDICATED VIEW */}
      {activeView === 'lido' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
          <SourceMetaBanner meta={data.sources.lido} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 p-4 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">7-Day SMA APR (Official)</div>
              <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-emerald-600 dark:text-[#10B981]">
                {data.lido.smaApr7dPct !== null ? `${data.lido.smaApr7dPct.toFixed(3)}%` : '—'}
              </div>
              <div className="mt-1 text-xs text-slate-500">Historical 7-day rolling mean</div>
            </div>
            <div className="rounded-lg border border-slate-200 p-4 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Latest Daily Observation</div>
              <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                {data.lido.latestDailyAprPct !== null ? `${data.lido.latestDailyAprPct.toFixed(3)}%` : '—'}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Single oracle rebase (includes EL priority volatility)
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-4 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Last Oracle Timestamp</div>
              <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                {data.lido.observedAt ? new Date(data.lido.observedAt).toLocaleString() : 'Unavailable'}
              </div>
              <div className="mt-1 text-xs text-slate-500">Updated once per day on mainnet</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 dark:border-[#1E293B]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  stETH Daily Rebase APR vs 7-Day SMA
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Daily spikes reflect execution-layer MEV / fee rewards; the dashed line is the smoothed 7-day SMA APR.
                </p>
              </div>
              <span className="text-xs text-slate-400">Hover points for exact APR</span>
            </div>
            <LidoAprChart points={data.lido.aprs} smaApr={data.lido.smaApr7dPct} />
          </div>
        </section>
      )}

      {/* CIRCLE / USDC DEDICATED VIEW */}
      {activeView === 'circle' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
          <SourceMetaBanner meta={data.sources.circle} />

          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <ShieldCheck className="mr-1.5 inline h-4 w-4" />
            Supply and chain balances are aggregated from DefiLlama&apos;s public stablecoin dataset. They represent <strong>on-chain circulating supply</strong> and are <strong>not</strong> a direct Circle issuer attestation or proof of reserves.
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-200 p-4 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Circulating Supply (USD)</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {data.circle.circulatingUsd ? formatUsd(data.circle.circulatingUsd, true) : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-4 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Active Chains</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {data.circle.activeChainsCount ?? '—'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-4 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Reported Price</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-[#10B981]">
                {data.circle.reportedPriceUsd !== null ? `$${data.circle.reportedPriceUsd.toFixed(4)}` : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-4 dark:border-[#1E293B]">
              <div className="text-xs text-slate-500 dark:text-slate-400">Peg Mechanism</div>
              <div className="mt-1 text-lg font-bold capitalize text-slate-900 dark:text-white">
                {data.circle.pegMechanism || 'Unavailable'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Top Chain Distribution (Circulating Supply)
            </h4>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter chain…"
                className="w-44 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#0052FF] focus:outline-none dark:border-[#1E293B] dark:bg-[#070B12] dark:text-white"
              />
            </div>
          </div>

          {data.circle.distributionAvailable ? (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#1E293B]">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 dark:bg-[#070B12] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Blockchain</th>
                    <th className="px-4 py-3 text-right">Circulating USDC</th>
                    <th className="px-4 py-3 text-right">Share</th>
                    <th className="w-56 px-4 py-3">Distribution</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {filteredUsdcChains.map((c, idx) => (
                    <tr key={c.chain} className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/40">
                      <td className="px-4 py-3 font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{c.chain}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {formatUsd(c.usd, true)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {c.sharePct.toFixed(2)}%
                      </td>
                      <td className="px-4 py-3">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#070B12]">
                          <div
                            className="h-full rounded-full bg-[#0052FF] dark:bg-[#38BDF8]"
                            style={{ width: `${Math.min(100, Math.max(1.5, c.sharePct))}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-[#1E293B]">
              Per-chain USDC distribution is temporarily unavailable from DefiLlama; aggregate supply is shown above.
            </div>
          )}
        </section>
      )}

      {/* PENDLE DEDICATED VIEW */}
      {activeView === 'pendle' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
          <SourceMetaBanner meta={data.sources.pendle} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search asset or protocol…"
                  className="w-56 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#0052FF] focus:outline-none dark:border-[#1E293B] dark:bg-[#070B12] dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => setPendleActiveOnly((v) => !v)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  pendleActiveOnly
                    ? 'border-[#0052FF] bg-[#0052FF] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-[#1E293B] dark:bg-[#070B12] dark:text-slate-300'
                }`}
              >
                Unexpired Only
              </button>
            </div>
            <select
              value={chainFilter}
              onChange={(e) => setChainFilter(e.target.value)}
              aria-label="Filter Pendle markets by chain"
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-[#1E293B] dark:bg-[#070B12] dark:text-slate-200"
            >
              {pendleChains.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Chains' : c}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#1E293B]">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 dark:bg-[#070B12] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Underlying / PT·YT</th>
                  <th className="px-4 py-3">Protocol</th>
                  <th className="px-4 py-3">Chain</th>
                  <th className="px-4 py-3 text-right">{sortBtn('Maturity', 'maturity')}</th>
                  <th className="px-4 py-3 text-right">{sortBtn('Implied APY', 'implied')}</th>
                  <th className="px-4 py-3 text-right">Underlying APY</th>
                  <th className="px-4 py-3 text-right">{sortBtn('TVL', 'default')}</th>
                  <th className="px-4 py-3 text-right">{sortBtn('Volume', 'volume')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {filteredPendle.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((m) => (
                  <tr
                    key={m.address}
                    onClick={() => openPendleDetail(m)}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-[#1E293B]/40"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{m.name}</div>
                      <div className="font-mono text-slate-400">PT/YT · {shortAddr(m.address)}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{m.protocol}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{m.chainName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {m.expiry ? new Date(m.expiry).toLocaleDateString() : '—'}
                      {m.daysToMaturity !== null && (
                        <div className="text-[11px] text-slate-400">
                          {m.isExpired ? 'Expired' : `${m.daysToMaturity}d left`}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-600 dark:text-[#10B981]">
                      {m.impliedApyPct !== null ? `${m.impliedApyPct.toFixed(2)}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {m.underlyingApyPct !== null ? `${m.underlyingApyPct.toFixed(2)}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {m.totalTvlUsd !== null ? formatUsd(m.totalTvlUsd, true) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {m.volumeUsd !== null ? formatUsd(m.volumeUsd, true) : '—'}
                    </td>
                  </tr>
                ))}
                {!filteredPendle.length && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No Pendle markets matched your filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            currentPage={page}
            totalItems={filteredPendle.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="markets"
          />
        </section>
      )}

      {/* RAYDIUM DEDICATED VIEW */}
      {activeView === 'raydium' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
          <SourceMetaBanner meta={data.sources.raydium} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Solana token pair…"
                className="w-56 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#0052FF] focus:outline-none dark:border-[#1E293B] dark:bg-[#070B12] dark:text-white"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {raydiumTypes.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setRaydiumType(t)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    raydiumType === t
                      ? 'border-[#0052FF] bg-[#0052FF] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-[#1E293B] dark:bg-[#070B12] dark:text-slate-300'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#1E293B]">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 dark:bg-[#070B12] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Pool Pair</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Fee Rate</th>
                  <th className="px-4 py-3 text-right">{sortBtn('Liquidity / TVL', 'default')}</th>
                  <th className="px-4 py-3 text-right">{sortBtn('24h Volume', 'volume')}</th>
                  <th className="px-4 py-3 text-right">24h Fees</th>
                  <th className="px-4 py-3 text-right">{sortBtn('Reported 24h APR', 'apr')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {filteredRaydium.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => openRaydiumDetail(p)}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-[#1E293B]/40"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {p.mintASymbol} / {p.mintBSymbol}
                      </div>
                      <div className="font-mono text-slate-400">{shortAddr(p.id)}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.type}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {p.feeRatePct !== null ? `${p.feeRatePct.toFixed(2)}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {p.tvlUsd !== null ? formatUsd(p.tvlUsd, true) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {p.volume24hUsd !== null ? formatUsd(p.volume24hUsd, true) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {p.volumeFee24hUsd !== null ? formatUsd(p.volumeFee24hUsd, true) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-600 dark:text-[#10B981]">
                      {p.reportedAprPct !== null ? `${p.reportedAprPct.toFixed(2)}%` : '—'}
                    </td>
                  </tr>
                ))}
                {!filteredRaydium.length && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No Raydium pools matched your filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            currentPage={page}
            totalItems={filteredRaydium.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="pools"
          />
        </section>
      )}

      {/* JUPITER DEDICATED VIEW */}
      {activeView === 'jupiter' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
          <SourceMetaBanner meta={data.sources.jupiter} />

          <form onSubmit={handleJupiterLookup} className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={jupQuery}
                onChange={(e) => setJupQuery(e.target.value)}
                placeholder="Lookup Solana token symbol or mint (e.g. SOL, BONK, RAY)"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#0052FF] focus:outline-none dark:border-[#1E293B] dark:bg-[#070B12] dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={jupSearching}
              className="rounded-lg bg-[#0052FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0041CC] disabled:opacity-60"
            >
              {jupSearching ? 'Searching…' : 'Lookup Token'}
            </button>
            {customJupToken && (
              <button
                type="button"
                onClick={() => {
                  setCustomJupToken(null);
                  setJupQuery('');
                  setJupSearchError(null);
                }}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-[#1E293B] dark:text-slate-300"
              >
                Reset to JUP
              </button>
            )}
          </form>
          {jupSearchError && (
            <p className="text-xs text-amber-700 dark:text-amber-300">{jupSearchError}</p>
          )}

          {activeJupiterToken ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="rounded-xl border border-slate-200 p-5 dark:border-[#1E293B] lg:col-span-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-xl font-bold text-slate-900 dark:text-white">
                        {activeJupiterToken.name} ({activeJupiterToken.symbol})
                      </h4>
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                          activeJupiterToken.isVerified
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                            : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                        }`}
                      >
                        {activeJupiterToken.isVerified ? 'Verified' : 'Unverified'}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-slate-500 break-all">
                      Mint: {activeJupiterToken.id || 'Unavailable'}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatPrice(activeJupiterToken.usdPrice)}
                    </div>
                    {activeJupiterToken.priceChange24hPct !== null && (
                      <div
                        className={`font-mono text-xs font-semibold ${
                          activeJupiterToken.priceChange24hPct >= 0
                            ? 'text-emerald-600 dark:text-[#10B981]'
                            : 'text-rose-600 dark:text-[#EF4444]'
                        }`}
                      >
                        {formatPercent(activeJupiterToken.priceChange24hPct)} (24h)
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg bg-slate-50 p-3 dark:bg-[#070B12]">
                    <div className="text-xs text-slate-500">Market Cap</div>
                    <div className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {activeJupiterToken.mcapUsd ? formatUsd(activeJupiterToken.mcapUsd, true) : '—'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3 dark:bg-[#070B12]">
                    <div className="text-xs text-slate-500">Liquidity</div>
                    <div className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {activeJupiterToken.liquidityUsd
                        ? formatUsd(activeJupiterToken.liquidityUsd, true)
                        : '—'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3 dark:bg-[#070B12]">
                    <div className="text-xs text-slate-500">Holders</div>
                    <div className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {activeJupiterToken.holderCount
                        ? activeJupiterToken.holderCount.toLocaleString()
                        : '—'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3 dark:bg-[#070B12]">
                    <div className="text-xs text-slate-500">24h Traders</div>
                    <div className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {activeJupiterToken.traders24h
                        ? activeJupiterToken.traders24h.toLocaleString()
                        : '—'}
                    </div>
                  </div>
                </div>

                {/* 24h Buy vs Sell Volume Bar */}
                {activeJupiterToken.buyVolume24hUsd !== null &&
                  activeJupiterToken.sellVolume24hUsd !== null && (() => {
                    const total =
                      activeJupiterToken.buyVolume24hUsd + activeJupiterToken.sellVolume24hUsd || 1;
                    const buyPct = (activeJupiterToken.buyVolume24hUsd / total) * 100;
                    return (
                      <div className="mt-5">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            24h Buy Vol:{' '}
                            <strong className="font-mono text-emerald-600 dark:text-[#10B981]">
                              {formatUsd(activeJupiterToken.buyVolume24hUsd, true)}
                            </strong>
                          </span>
                          <span>
                            24h Sell Vol:{' '}
                            <strong className="font-mono text-rose-600 dark:text-[#EF4444]">
                              {formatUsd(activeJupiterToken.sellVolume24hUsd, true)}
                            </strong>
                          </span>
                        </div>
                        <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-rose-500/70">
                          <div
                            className="h-full bg-emerald-500"
                            style={{ width: `${buyPct.toFixed(1)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })()}
              </div>

              {/* Trust Indicators Card */}
              <div className="rounded-xl border border-slate-200 p-5 dark:border-[#1E293B]">
                <h5 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Trust &amp; Organic Score
                </h5>
                <div className="mt-4">
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {activeJupiterToken.organicScore !== null
                        ? activeJupiterToken.organicScore.toFixed(1)
                        : '—'}
                    </span>
                    <span className="text-xs font-medium uppercase text-slate-500">
                      {activeJupiterToken.organicScoreLabel || 'Score'} / 100
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#070B12]">
                    <div
                      className={`h-full rounded-full ${
                        (activeJupiterToken.organicScore ?? 0) >= 70
                          ? 'bg-emerald-500'
                          : (activeJupiterToken.organicScore ?? 0) >= 40
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.max(2, activeJupiterToken.organicScore ?? 0))}%`,
                      }}
                    />
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Jupiter&apos;s organic score summarizes real trader participation heuristics. It is an indicator, not a guarantee of token safety or liquidity.
                  </p>
                  {activeJupiterToken.updatedAt && (
                    <p className="mt-3 text-xs text-slate-400">
                      Observed {new Date(activeJupiterToken.updatedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-[#1E293B]">
              Jupiter token data is currently unavailable. Try a single lookup above.
            </div>
          )}
        </section>
      )}

      {/* HYPERLIQUID DEDICATED VIEW */}
      {activeView === 'hyperliquid' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E293B] dark:bg-[#0F1623]">
          <SourceMetaBanner meta={data.sources.hyperliquid} />
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600 dark:border-[#1E293B] dark:bg-[#070B12] dark:text-slate-300">
            Open Interest is displayed as <strong>Notional USD (calc. = OI base units × mark price)</strong>. Click any asset row to inspect raw base-asset OI units, oracle price, and premium.
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search perp asset (e.g. BTC, SOL)…"
                className="w-60 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#0052FF] focus:outline-none dark:border-[#1E293B] dark:bg-[#070B12] dark:text-white"
              />
            </div>
            <span className="text-xs text-slate-500">
              Showing {filteredHyperliquid.length} top perpetual markets by 24h volume
            </span>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#1E293B]">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 dark:bg-[#070B12] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Asset</th>
                  <th className="px-4 py-3 text-right">Mark Price</th>
                  <th className="px-4 py-3 text-right">{sortBtn('24h Chg', 'change')}</th>
                  <th className="px-4 py-3 text-right">{sortBtn('1h Funding', 'funding')}</th>
                  <th className="px-4 py-3 text-right">Implied Ann.</th>
                  <th className="px-4 py-3 text-right">{sortBtn('OI (Notional USD)', 'oi')}</th>
                  <th className="px-4 py-3 text-right">{sortBtn('24h Notional Vol', 'default')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {filteredHyperliquid.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((m) => (
                  <tr
                    key={m.name}
                    onClick={() => openHyperliquidDetail(m)}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-[#1E293B]/40"
                  >
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900 dark:text-white">{m.name}</span>
                      {m.maxLeverage && (
                        <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                          {m.maxLeverage}x
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {formatPrice(m.markPx)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums font-medium ${
                        (m.change24hPct ?? 0) >= 0
                          ? 'text-emerald-600 dark:text-[#10B981]'
                          : 'text-rose-600 dark:text-[#EF4444]'
                      }`}
                    >
                      {m.change24hPct !== null ? formatPercent(m.change24hPct) : '—'}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums ${
                        (m.fundingHourlyPct ?? 0) >= 0
                          ? 'text-emerald-600 dark:text-[#10B981]'
                          : 'text-rose-600 dark:text-[#EF4444]'
                      }`}
                    >
                      {m.fundingHourlyPct !== null ? `${m.fundingHourlyPct.toFixed(4)}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {m.fundingAnnualizedPct !== null ? `${m.fundingAnnualizedPct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {m.openInterestNotionalUsd !== null
                        ? formatUsd(m.openInterestNotionalUsd, true)
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {m.volume24hNotionalUsd !== null
                        ? formatUsd(m.volume24hNotionalUsd, true)
                        : '—'}
                    </td>
                  </tr>
                ))}
                {!filteredHyperliquid.length && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No Hyperliquid perpetual markets matched your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            currentPage={page}
            totalItems={filteredHyperliquid.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="perpetuals"
          />
        </section>
      )}

      {detail && <DetailModal detail={detail} onClose={() => setDetail(null)} />}
    </div>
  );
};
