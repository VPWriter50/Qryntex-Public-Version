import type {
  CoinMarketItem,
  DefiProtocol,
  FearGreedData,
  GlobalMarketStats,
  StablecoinAsset,
  VcRaiseItem,
} from '../types';
import { formatPercent, formatUsd } from '../utils/format';

export const ALERT_RULES_KEY = 'qryntex:alert-rules-v1';

export type AlertRuleMetric =
  | 'stablecoin_peg_drift_pct'
  | 'protocol_tvl_7d_abs_pct'
  | 'fear_greed_extreme'
  | 'token_24h_abs_pct'
  | 'vc_round_min_usd_m'
  | 'btc_dominance_min_pct';

export interface SmartAlertRule {
  id: string;
  name: string;
  metric: AlertRuleMetric;
  threshold: number;
  enabled: boolean;
  severity: 'info' | 'warning' | 'critical';
  createdAt: string;
}

export interface TriggeredAlert {
  id: string;
  ruleId: string;
  ruleName: string;
  severity: 'info' | 'warning' | 'critical';
  entity: string;
  summary: string;
  metricLabel: string;
  sourceUrl?: string;
  triggeredAt: string;
  read: boolean;
}

interface AlertStore {
  rules: SmartAlertRule[];
  readIds: string[];
}

const DEFAULT_RULES: SmartAlertRule[] = [
  {
    id: 'rule-peg-drift',
    name: 'Stablecoin Peg Deviation',
    metric: 'stablecoin_peg_drift_pct',
    threshold: 0.5,
    enabled: true,
    severity: 'critical',
    createdAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-tvl-swing',
    name: 'Protocol TVL 7d Swing (≥$25M TVL)',
    metric: 'protocol_tvl_7d_abs_pct',
    threshold: 20,
    enabled: true,
    severity: 'warning',
    createdAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-token-move',
    name: 'Top-40 Token 24h Move',
    metric: 'token_24h_abs_pct',
    threshold: 10,
    enabled: true,
    severity: 'info',
    createdAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-vc-mega',
    name: 'Major Disclosed VC Round ($M)',
    metric: 'vc_round_min_usd_m',
    threshold: 25,
    enabled: true,
    severity: 'info',
    createdAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-fng-extreme',
    name: 'Extreme Sentiment Distance from 50',
    metric: 'fear_greed_extreme',
    threshold: 25,
    enabled: true,
    severity: 'warning',
    createdAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-btc-dom',
    name: 'Elevated BTC Dominance (%)',
    metric: 'btc_dominance_min_pct',
    threshold: 58,
    enabled: true,
    severity: 'info',
    createdAt: '2026-12-19T00:00:00.000Z',
  },
];

export const ALERT_METRIC_LABELS: Record<AlertRuleMetric, { label: string; unit: string; hint: string }> = {
  stablecoin_peg_drift_pct: {
    label: 'Stablecoin Peg Drift',
    unit: '%',
    hint: 'Triggers when a ≥$50M stablecoin deviates from $1.00 by >= threshold %',
  },
  protocol_tvl_7d_abs_pct: {
    label: 'Protocol 7d TVL Move',
    unit: '%',
    hint: 'Triggers when a ≥$25M DeFi protocol moves >= threshold % in 7d',
  },
  token_24h_abs_pct: {
    label: 'Top-40 Token 24h Move',
    unit: '%',
    hint: 'Triggers on any Top-40 spot token moving >= threshold % in 24h',
  },
  vc_round_min_usd_m: {
    label: 'Disclosed VC Round Size',
    unit: '$M',
    hint: 'Triggers on disclosed fundraising rounds >= threshold $M',
  },
  fear_greed_extreme: {
    label: 'Fear & Greed Distance from 50',
    unit: 'pts',
    hint: 'Threshold 25 triggers at <=25 (Extreme Fear) or >=75 (Extreme Greed)',
  },
  btc_dominance_min_pct: {
    label: 'BTC Dominance Floor',
    unit: '%',
    hint: 'Triggers when global BTC market cap dominance >= threshold %',
  },
};

function loadStore(): AlertStore {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { rules: DEFAULT_RULES, readIds: [] };
  }
  try {
    const raw = window.localStorage.getItem(ALERT_RULES_KEY);
    if (!raw) return { rules: DEFAULT_RULES, readIds: [] };
    const parsed = JSON.parse(raw) as Partial<AlertStore>;
    return {
      rules: Array.isArray(parsed.rules) && parsed.rules.length > 0 ? parsed.rules : DEFAULT_RULES,
      readIds: Array.isArray(parsed.readIds) ? parsed.readIds.slice(-200) : [],
    };
  } catch {
    return { rules: DEFAULT_RULES, readIds: [] };
  }
}

function saveStore(store: AlertStore): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      ALERT_RULES_KEY,
      JSON.stringify({ rules: store.rules.slice(0, 30), readIds: store.readIds.slice(-200) })
    );
  } catch {
    // ignore quota errors
  }
}

export function getAlertRules(): SmartAlertRule[] {
  return loadStore().rules;
}

export function getReadAlertIds(): Set<string> {
  return new Set(loadStore().readIds);
}

export function addAlertRule(
  rule: Omit<SmartAlertRule, 'id' | 'createdAt' | 'enabled'>
): SmartAlertRule[] {
  const store = loadStore();
  const created: SmartAlertRule = {
    ...rule,
    id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    enabled: true,
    createdAt: new Date().toISOString(),
  };
  const next = { ...store, rules: [created, ...store.rules] };
  saveStore(next);
  return next.rules;
}

export function toggleAlertRule(id: string): SmartAlertRule[] {
  const store = loadStore();
  const rules = store.rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
  saveStore({ ...store, rules });
  return rules;
}

export function deleteAlertRule(id: string): SmartAlertRule[] {
  const store = loadStore();
  const rules = store.rules.filter((r) => r.id !== id);
  saveStore({ ...store, rules });
  return rules;
}

export function markAlertRead(alertId: string): void {
  const store = loadStore();
  if (!store.readIds.includes(alertId)) {
    saveStore({ ...store, readIds: [...store.readIds, alertId] });
  }
}

export function markAllAlertsRead(alertIds: string[]): void {
  const store = loadStore();
  const merged = Array.from(new Set([...store.readIds, ...alertIds]));
  saveStore({ ...store, readIds: merged });
}

export interface AlertEvalInput {
  coins: CoinMarketItem[];
  protocols: DefiProtocol[];
  stablecoins: StablecoinAsset[];
  vcRaises: VcRaiseItem[];
  globalStats: GlobalMarketStats | null;
  fearGreed: FearGreedData | null;
}

export function evaluateAlertRules(input: AlertEvalInput): TriggeredAlert[] {
  const store = loadStore();
  const readSet = new Set(store.readIds);
  const nowIso = new Date().toISOString();
  const day = nowIso.slice(0, 10);
  const out: TriggeredAlert[] = [];

  for (const rule of store.rules) {
    if (!rule.enabled) continue;

    if (rule.metric === 'stablecoin_peg_drift_pct') {
      for (const s of input.stablecoins) {
        if (s.circulatingUsd < 50_000_000 || !Number.isFinite(s.price)) continue;
        const drift = Math.abs(s.price - 1) * 100;
        if (drift >= rule.threshold) {
          const id = `${rule.id}:${s.symbol}:${day}`;
          out.push({
            id,
            ruleId: rule.id,
            ruleName: rule.name,
            severity: drift >= 1.5 ? 'critical' : rule.severity,
            entity: s.symbol,
            summary: `${s.name} at $${s.price.toFixed(4)} (${drift.toFixed(2)}% off $1.00 peg).`,
            metricLabel: `${drift.toFixed(2)}% drift`,
            sourceUrl: 'https://defillama.com/stablecoins',
            triggeredAt: nowIso,
            read: readSet.has(id),
          });
        }
      }
    } else if (rule.metric === 'protocol_tvl_7d_abs_pct') {
      const hits = input.protocols
        .filter((p) => p.tvl >= 25_000_000 && Math.abs(p.change_7d || 0) >= rule.threshold)
        .sort((a, b) => Math.abs(b.change_7d || 0) - Math.abs(a.change_7d || 0))
        .slice(0, 4);
      for (const p of hits) {
        const chg = p.change_7d || 0;
        const id = `${rule.id}:${p.slug || p.name}:${day}`;
        out.push({
          id,
          ruleId: rule.id,
          ruleName: rule.name,
          severity: rule.severity,
          entity: p.name,
          summary: `${p.category} protocol TVL moved ${formatPercent(chg)} (7d) to ${formatUsd(p.tvl, true)}.`,
          metricLabel: formatPercent(chg),
          sourceUrl: p.url || 'https://defillama.com',
          triggeredAt: nowIso,
          read: readSet.has(id),
        });
      }
    } else if (rule.metric === 'token_24h_abs_pct') {
      const hits = input.coins
        .slice(0, 40)
        .filter((c) => Math.abs(c.price_change_percentage_24h) >= rule.threshold)
        .sort((a, b) => Math.abs(b.price_change_percentage_24h) - Math.abs(a.price_change_percentage_24h))
        .slice(0, 4);
      for (const c of hits) {
        const id = `${rule.id}:${c.symbol}:${day}`;
        out.push({
          id,
          ruleId: rule.id,
          ruleName: rule.name,
          severity: rule.severity,
          entity: c.symbol.toUpperCase(),
          summary: `${c.name} trading at ${formatUsd(c.current_price)} (${formatPercent(c.price_change_percentage_24h)} 24h).`,
          metricLabel: formatPercent(c.price_change_percentage_24h),
          sourceUrl: `https://www.coingecko.com/en/coins/${c.id}`,
          triggeredAt: nowIso,
          read: readSet.has(id),
        });
      }
    } else if (rule.metric === 'vc_round_min_usd_m') {
      const hits = input.vcRaises
        .filter((r) => (r.amount || 0) >= rule.threshold)
        .sort((a, b) => (b.date || 0) - (a.date || 0))
        .slice(0, 3);
      for (const r of hits) {
        const id = `${rule.id}:${r.name}-${r.round}`;
        out.push({
          id,
          ruleId: rule.id,
          ruleName: rule.name,
          severity: rule.severity,
          entity: r.name,
          summary: `${r.round} raise of $${r.amount}M (${r.category})${
            r.leadInvestors.length ? ` led by ${r.leadInvestors.join(', ')}` : ''
          }.`,
          metricLabel: `$${r.amount}M`,
          sourceUrl: r.sourceUrl,
          triggeredAt: nowIso,
          read: readSet.has(id),
        });
      }
    } else if (rule.metric === 'fear_greed_extreme' && input.fearGreed) {
      const dist = Math.abs(input.fearGreed.value - 50);
      if (dist >= rule.threshold) {
        const id = `${rule.id}:${input.fearGreed.value}:${day}`;
        out.push({
          id,
          ruleId: rule.id,
          ruleName: rule.name,
          severity: rule.severity,
          entity: 'Market Sentiment',
          summary: `Fear & Greed Index at ${input.fearGreed.value}/100 (${input.fearGreed.classification}).`,
          metricLabel: `${input.fearGreed.value}/100`,
          sourceUrl: 'https://alternative.me/crypto/fear-and-greed-index/',
          triggeredAt: nowIso,
          read: readSet.has(id),
        });
      }
    } else if (rule.metric === 'btc_dominance_min_pct' && input.globalStats) {
      if (input.globalStats.btcDominance >= rule.threshold) {
        const id = `${rule.id}:${day}`;
        out.push({
          id,
          ruleId: rule.id,
          ruleName: rule.name,
          severity: rule.severity,
          entity: 'BTC Dominance',
          summary: `Bitcoin holds ${input.globalStats.btcDominance.toFixed(1)}% of total crypto market capitalization.`,
          metricLabel: `${input.globalStats.btcDominance.toFixed(1)}%`,
          sourceUrl: 'https://www.coingecko.com',
          triggeredAt: nowIso,
          read: readSet.has(id),
        });
      }
    }
  }

  const sevRank = { critical: 3, warning: 2, info: 1 };
  return out.sort((a, b) => sevRank[b.severity] - sevRank[a.severity]);
}
