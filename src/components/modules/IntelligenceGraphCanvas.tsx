import React, { useMemo, useState } from 'react';
import type {
  GraphEntityType,
  IntelligenceEdge,
  IntelligenceNode,
} from '../../services/intelligenceGraph';

interface IntelligenceGraphCanvasProps {
  centerNode: IntelligenceNode;
  neighbours: Array<{
    edge: IntelligenceEdge;
    node: IntelligenceNode;
    direction: 'outgoing' | 'incoming';
  }>;
  onSelectNode: (nodeId: string) => void;
}

const TYPE_COLORS: Record<GraphEntityType, { fill: string; stroke: string; label: string }> = {
  project: { fill: '#0052FF', stroke: '#38BDF8', label: 'Project' },
  chain: { fill: '#10B981', stroke: '#6EE7B7', label: 'Chain' },
  protocol: { fill: '#6366F1', stroke: '#A5B4FC', label: 'Protocol' },
  token: { fill: '#F59E0B', stroke: '#FCD34D', label: 'Token' },
  investor: { fill: '#8B5CF6', stroke: '#C4B5FD', label: 'VC / Investor' },
  funding_round: { fill: '#EC4899', stroke: '#F9A8D4', label: 'Round' },
  founder: { fill: '#06B6D4', stroke: '#67E8F9', label: 'Team' },
  exchange: { fill: '#0EA5E9', stroke: '#7DD3FC', label: 'DEX / Venue' },
  campaign: { fill: '#14B8A6', stroke: '#5EEAD4', label: 'Campaign' },
  event: { fill: '#F97316', stroke: '#FDBA74', label: 'Event' },
  news: { fill: '#64748B', stroke: '#CBD5E1', label: 'News' },
};

function shortLabel(text: string, max = 16): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export const IntelligenceGraphCanvas: React.FC<IntelligenceGraphCanvasProps> = ({
  centerNode,
  neighbours,
  onSelectNode,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [wideMode, setWideMode] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | GraphEntityType>('all');

  const neighbourTypeCounts = useMemo(() => {
    const counts = new Map<GraphEntityType, number>();
    for (const n of neighbours) {
      counts.set(n.node.type, (counts.get(n.node.type) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [neighbours]);

  const filteredNeighbours = useMemo(
    () => (typeFilter === 'all' ? neighbours : neighbours.filter((n) => n.node.type === typeFilter)),
    [neighbours, typeFilter]
  );

  const visible = useMemo(() => filteredNeighbours.slice(0, 14), [filteredNeighbours]);
  const width = 680;
  const height = wideMode ? 480 : 390;
  const cx = width / 2;
  const cy = height / 2;
  const rx = wideMode ? 255 : 225;
  const ry = wideMode ? 185 : 142;

  const placed = useMemo(() => {
    const count = Math.max(1, visible.length);
    return visible.map((rel, i) => {
      const angle = (2 * Math.PI * i) / count - Math.PI / 2;
      const x = cx + Math.cos(angle) * rx;
      const y = cy + Math.sin(angle) * ry;
      return { rel, x, y, angle };
    });
  }, [visible, cx, cy, rx, ry]);

  const centerColor = TYPE_COLORS[centerNode.type];
  const hovered = hoveredIdx !== null ? visible[hoveredIdx] : null;
  const legendTypes = useMemo(() => {
    const set = new Set<GraphEntityType>([centerNode.type]);
    for (const v of visible) set.add(v.node.type);
    return Array.from(set);
  }, [centerNode.type, visible]);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#080E1A] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700 dark:text-slate-300">
          Interactive Temporal Map · Click any node to recenter &amp; traverse
        </span>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-500 tabular-nums">
            Showing {visible.length}/{filteredNeighbours.length} direct links
          </span>
          <button
            type="button"
            onClick={() => setWideMode((w) => !w)}
            className="px-2 py-0.5 text-[11px] font-semibold rounded border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#141F32]"
          >
            {wideMode ? 'Compact' : 'Expand'}
          </button>
        </div>
      </div>

      {neighbourTypeCounts.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => {
              setTypeFilter('all');
              setHoveredIdx(null);
            }}
            className={`px-2 py-0.5 rounded border font-semibold transition-colors ${
              typeFilter === 'all'
                ? 'bg-[#0052FF]/10 dark:bg-[#38BDF8]/15 border-[#0052FF] dark:border-[#38BDF8] text-[#0052FF] dark:text-[#38BDF8]'
                : 'bg-white dark:bg-[#0B1220] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-400 hover:border-slate-400'
            }`}
          >
            All ({neighbours.length})
          </button>
          {neighbourTypeCounts.map(([type, count]) => {
            const meta = TYPE_COLORS[type];
            const active = typeFilter === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => {
                  setTypeFilter(active ? 'all' : type);
                  setHoveredIdx(null);
                }}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border font-medium transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#141F32] border-slate-500 text-slate-900 dark:text-white font-semibold'
                    : 'bg-white dark:bg-[#0B1220] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-400 hover:border-slate-400'
                }`}
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: meta.fill }} />
                <span>{meta.label}</span>
                <span className="font-mono tabular-nums opacity-75">{count}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="relative overflow-hidden rounded-lg bg-white dark:bg-[#0B1220] border border-slate-200/70 dark:border-[#1E293B]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`Relationship graph for ${centerNode.name}`}
        >
          {/* Subtle radial guide ring */}
          <ellipse
            cx={cx}
            cy={cy}
            rx={rx}
            ry={ry}
            fill="none"
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-800"
            strokeDasharray="4 6"
          />

          {/* Edges */}
          {placed.map((p, idx) => {
            const isHi = hoveredIdx === idx;
            const col = TYPE_COLORS[p.rel.node.type];
            return (
              <g key={`edge-${p.rel.edge.id}-${idx}`}>
                <line
                  x1={cx}
                  y1={cy}
                  x2={p.x}
                  y2={p.y}
                  stroke={isHi ? col.fill : 'currentColor'}
                  className={isHi ? '' : 'text-slate-300 dark:text-slate-700'}
                  strokeWidth={isHi ? 2.6 : 1.4}
                  strokeOpacity={isHi ? 0.95 : 0.75}
                />
                {isHi && (
                  <text
                    x={(cx + p.x) / 2}
                    y={(cy + p.y) / 2 - 6}
                    textAnchor="middle"
                    className="fill-slate-900 dark:fill-slate-100 text-[10px] font-bold"
                  >
                    {p.rel.edge.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Surrounding nodes */}
          {placed.map((p, idx) => {
            const isHi = hoveredIdx === idx;
            const col = TYPE_COLORS[p.rel.node.type];
            const labelY = p.y > cy ? p.y + 26 : p.y - 18;
            return (
              <g
                key={`node-${p.rel.node.id}-${idx}`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => onSelectNode(p.rel.node.id)}
              >
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHi ? 16 : 13}
                  fill={col.fill}
                  stroke={isHi ? col.stroke : '#0F172A'}
                  strokeWidth={isHi ? 2.5 : 1.5}
                />
                <text
                  x={p.x}
                  y={p.y + 3.5}
                  textAnchor="middle"
                  className="fill-white text-[9px] font-bold pointer-events-none"
                >
                  {(p.rel.node.symbol || p.rel.node.name).slice(0, 3).toUpperCase()}
                </text>
                <text
                  x={p.x}
                  y={labelY}
                  textAnchor="middle"
                  className="fill-slate-700 dark:fill-slate-200 text-[10px] font-semibold pointer-events-none"
                >
                  {shortLabel(p.rel.node.name, 16)}
                </text>
              </g>
            );
          })}

          {/* Center focal node */}
          <g>
            <circle
              cx={cx}
              cy={cy}
              r={30}
              fill={centerColor.fill}
              fillOpacity={0.14}
              stroke={centerColor.stroke}
              strokeWidth={1.5}
            />
            <circle
              cx={cx}
              cy={cy}
              r={22}
              fill={centerColor.fill}
              stroke="#FFFFFF"
              strokeWidth={2}
            />
            <text
              x={cx}
              y={cy + 3.5}
              textAnchor="middle"
              className="fill-white text-[10px] font-extrabold"
            >
              {(centerNode.symbol || centerNode.name).slice(0, 4).toUpperCase()}
            </text>
            <text
              x={cx}
              y={cy + 42}
              textAnchor="middle"
              className="fill-slate-900 dark:fill-white text-[12px] font-bold"
            >
              {shortLabel(centerNode.name, 22)}
            </text>
          </g>
        </svg>

        {/* Hover provenance tooltip bar */}
        <div className="px-3 py-1.5 border-t border-slate-200/70 dark:border-[#1E293B] bg-slate-50/90 dark:bg-[#070D18] text-[11px] text-slate-600 dark:text-slate-300 min-h-[28px] flex items-center justify-between gap-2">
          {hovered ? (
            <>
              <span className="truncate">
                <strong>{centerNode.name}</strong> {hovered.direction === 'outgoing' ? '→' : '←'}{' '}
                <span className="text-[#0052FF] dark:text-[#38BDF8] font-semibold">
                  {hovered.edge.label}
                </span>{' '}
                → <strong>{hovered.node.name}</strong> ({hovered.node.type.replace('_', ' ')})
              </span>
              <span className="shrink-0 text-[10px] text-slate-500">
                {hovered.edge.validFrom ? `Since ${hovered.edge.validFrom}` : ''} ·{' '}
                {hovered.edge.verificationStatus || 'source_reported'}
              </span>
            </>
          ) : (
            <span className="text-slate-400">
              Hover an edge or node to inspect temporal validity &amp; verification tier.
            </span>
          )}
        </div>
      </div>

      {/* Compact color legend */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500 dark:text-slate-400">
        {legendTypes.map((t) => (
          <span key={t} className="inline-flex items-center gap-1">
            <span
              className="w-2.5 h-2.5 rounded-full inline-block"
              style={{ backgroundColor: TYPE_COLORS[t].fill }}
            />
            <span>{TYPE_COLORS[t].label}</span>
          </span>
        ))}
      </div>
    </div>
  );
};
