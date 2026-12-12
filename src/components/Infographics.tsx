import React from 'react';
import type { ChainTvlItem, VcRaiseItem } from '../types';
import { formatUsd } from '../utils/format';

const CHAIN_COLORS = [
  '#0052FF',
  '#38BDF8',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#64748B',
];

export const ChainTvlDominanceBar: React.FC<{ chainTvls: ChainTvlItem[] }> = ({ chainTvls }) => {
  const top = [...chainTvls].sort((a, b) => b.tvl - a.tvl).slice(0, 6);
  const totalTop = top.reduce((sum, c) => sum + c.tvl, 0);
  const allTotal = chainTvls.reduce((sum, c) => sum + c.tvl, 0);
  if (allTotal <= 0 || top.length === 0) return null;
  const othersTvl = Math.max(0, allTotal - totalTop);

  const segments = [
    ...top.map((c, idx) => ({
      name: c.name,
      tvl: c.tvl,
      pct: (c.tvl / allTotal) * 100,
      color: CHAIN_COLORS[idx % CHAIN_COLORS.length],
    })),
    ...(othersTvl > 0
      ? [
          {
            name: 'Other Chains',
            tvl: othersTvl,
            pct: (othersTvl / allTotal) * 100,
            color: '#94A3B8',
          },
        ]
      : []),
  ];

  return (
    <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
            Chain TVL Dominance Breakdown
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Share of indexed multi-chain total value locked ({formatUsd(allTotal, true)})
          </p>
        </div>
      </div>

      <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-[#070B12]">
        {segments.map((seg) => (
          <div
            key={seg.name}
            style={{ width: `${Math.max(seg.pct, 1.5)}%`, backgroundColor: seg.color }}
            title={`${seg.name}: ${formatUsd(seg.tvl, true)} (${seg.pct.toFixed(1)}%)`}
            className="h-full transition-all"
          />
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[11px]">
        {segments.map((seg) => (
          <div
            key={seg.name}
            className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 min-w-0"
          >
            <span
              className="w-2.5 h-2.5 rounded-sm shrink-0"
              style={{ backgroundColor: seg.color }}
            />
            <span className="truncate font-medium">{seg.name}</span>
            <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
              {seg.pct.toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const FearGreedGaugeSvg: React.FC<{ value: number; classification: string }> = ({
  value,
  classification,
}) => {
  const clamped = Math.max(0, Math.min(100, value));
  const angleRad = Math.PI - (clamped / 100) * Math.PI;
  const cx = 56;
  const cy = 54;
  const r = 40;
  const nx = cx + r * 0.78 * Math.cos(angleRad);
  const ny = cy - r * 0.78 * Math.sin(angleRad);

  const tone =
    clamped >= 60 ? '#10B981' : clamped >= 40 ? '#F59E0B' : '#EF4444';

  return (
    <div className="flex items-center gap-3">
      <svg width="112" height="64" viewBox="0 0 112 64" className="shrink-0" aria-hidden="true">
        <path
          d="M 16 54 A 40 40 0 0 1 96 54"
          fill="none"
          stroke="currentColor"
          className="text-slate-200 dark:text-slate-800"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path
          d="M 16 54 A 40 40 0 0 1 42 17"
          fill="none"
          stroke="#EF4444"
          strokeWidth="8"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
        <path
          d="M 44 16 A 40 40 0 0 1 68 16"
          fill="none"
          stroke="#F59E0B"
          strokeWidth="8"
          strokeOpacity="0.65"
        />
        <path
          d="M 70 17 A 40 40 0 0 1 96 54"
          fill="none"
          stroke="#10B981"
          strokeWidth="8"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
        <line
          x1={cx}
          y1={cy}
          x2={nx}
          y2={ny}
          stroke={tone}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx={cx} cy={cy} r="4" fill={tone} />
      </svg>
      <div>
        <div className="text-xl font-bold font-mono tabular-nums" style={{ color: tone }}>
          {clamped}
        </div>
        <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {classification}
        </div>
      </div>
    </div>
  );
};

export const SparklineSvg: React.FC<{
  prices?: number[];
  positive?: boolean;
  width?: number;
  height?: number;
}> = ({ prices, positive = true, width = 88, height = 26 }) => {
  const data = prices && prices.length > 2 ? prices : null;
  if (!data) {
    return (
      <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
        —
      </span>
    );
  }

  // Downsample long CoinGecko 168-pt arrays to 24 clean points
  const step = Math.max(1, Math.floor(data.length / 24));
  const sampled: number[] = [];
  for (let i = 0; i < data.length; i += step) {
    sampled.push(data[i]);
  }
  if (sampled[sampled.length - 1] !== data[data.length - 1]) {
    sampled.push(data[data.length - 1]);
  }

  const min = Math.min(...sampled);
  const max = Math.max(...sampled);
  const span = max - min || 1;

  const points = sampled
    .map((val, idx) => {
      const x = (idx / (sampled.length - 1)) * (width - 4) + 2;
      const y = height - 3 - ((val - min) / span) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const isUp = sampled[sampled.length - 1] >= sampled[0] || positive;
  const stroke = isUp ? '#10B981' : '#EF4444';

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
};

export const FundingSectorBars: React.FC<{ raises: VcRaiseItem[] }> = ({ raises }) => {
  const sectorMap = new Map<string, { count: number; totalUsdM: number }>();
  for (const r of raises) {
    const cat = r.category || 'Infrastructure';
    const curr = sectorMap.get(cat) || { count: 0, totalUsdM: 0 };
    curr.count += 1;
    if (typeof r.amount === 'number' && r.amount > 0) {
      curr.totalUsdM += r.amount;
    }
    sectorMap.set(cat, curr);
  }

  const rows = Array.from(sectorMap.entries())
    .map(([sector, stats]) => ({ sector, ...stats }))
    .sort((a, b) => b.totalUsdM - a.totalUsdM || b.count - a.count)
    .slice(0, 6);

  const maxTotal = Math.max(1, ...rows.map((r) => r.totalUsdM));
  if (rows.length === 0) return null;

  return (
    <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
          Disclosed Capital Allocation by Sector
        </h3>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Excludes undisclosed rounds from USD sum
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {rows.map((row) => {
          const pct = (row.totalUsdM / maxTotal) * 100;
          return (
            <div key={row.sector} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                  {row.sector} <span className="text-slate-400">({row.count})</span>
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {row.totalUsdM > 0 ? `$${row.totalUsdM.toFixed(1)}M` : 'Undisclosed'}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-[#070B12] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0052FF]"
                  style={{ width: `${Math.max(row.totalUsdM > 0 ? pct : 6, 4)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const UnlockDilutionBar: React.FC<{ percentOfSupply: number }> = ({ percentOfSupply }) => {
  const clamped = Math.max(0, Math.min(100, percentOfSupply));
  const barWidth = Math.min(100, clamped * 5);
  const tone =
    clamped >= 5 ? 'bg-[#EF4444]' : clamped >= 2 ? 'bg-[#F59E0B]' : 'bg-[#10B981]';

  return (
    <div className="flex items-center gap-2">
      <div className="w-16 h-2 rounded-full bg-slate-200 dark:bg-[#070B12] overflow-hidden shrink-0">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(barWidth, 6)}%` }} />
      </div>
      <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
        {percentOfSupply.toFixed(2)}%
      </span>
    </div>
  );
};

export const SecurityRiskBar: React.FC<{ score: number }> = ({ score }) => {
  const clamped = Math.max(0, Math.min(100, score));
  const tone =
    clamped >= 60 ? 'bg-[#EF4444]' : clamped >= 30 ? 'bg-[#F59E0B]' : 'bg-[#10B981]';

  return (
    <div className="space-y-1 w-full">
      <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-[#070B12] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${tone}`}
          style={{ width: `${Math.max(clamped, 4)}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
        <span>0 Low Risk</span>
        <span>50 Moderate</span>
        <span>100 Critical</span>
      </div>
    </div>
  );
};
