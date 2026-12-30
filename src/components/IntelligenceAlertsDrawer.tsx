import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  ExternalLink,
  Plus,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type { CoinMarketItem } from '../types';
import { formatUsd } from '../utils/format';
import {
  addAlertRule,
  ALERT_METRIC_LABELS,
  deleteAlertRule,
  getAlertRules,
  markAlertRead,
  markAllAlertsRead,
  toggleAlertRule,
  type AlertRuleMetric,
  type SmartAlertRule,
  type TriggeredAlert,
} from '../services/alertRules';
import {
  addPriceTarget,
  deletePriceTarget,
  getBrowserNotifEnabled,
  getPriceTargets,
  setBrowserNotifEnabled,
  type PriceTargetAlert,
} from '../services/retentionStore';

interface IntelligenceAlertsDrawerProps {
  open: boolean;
  onClose: () => void;
  triggeredAlerts: TriggeredAlert[];
  coins?: CoinMarketItem[];
  initialTab?: 'inbox' | 'targets' | 'rules';
  initialTargetCoinId?: string | null;
  onAlertsChanged: () => void;
  onOpenIntelligenceOs: () => void;
  onAskIntelligence?: (question: string) => void;
}

export const IntelligenceAlertsDrawer: React.FC<IntelligenceAlertsDrawerProps> = ({
  open,
  onClose,
  triggeredAlerts,
  coins = [],
  initialTab = 'inbox',
  initialTargetCoinId = null,
  onAlertsChanged,
  onOpenIntelligenceOs,
  onAskIntelligence,
}) => {
  const [tab, setTab] = useState<'inbox' | 'targets' | 'rules'>(initialTab);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'warning' | 'info'>('all');
  const [rules, setRules] = useState<SmartAlertRule[]>(() => getAlertRules());
  const [targets, setTargets] = useState<PriceTargetAlert[]>(() => getPriceTargets());
  const [targetCoinId, setTargetCoinId] = useState<string>('');
  const [targetDirection, setTargetDirection] = useState<'above' | 'below'>('above');
  const [targetPriceInput, setTargetPriceInput] = useState<string>('');
  const [browserNotif, setBrowserNotif] = useState<boolean>(() => getBrowserNotifEnabled());
  const [notifStatus, setNotifStatus] = useState<string>('');
  const [newName, setNewName] = useState('');
  const [newMetric, setNewMetric] = useState<AlertRuleMetric>('protocol_tvl_7d_abs_pct');
  const [newThreshold, setNewThreshold] = useState('15');
  const [newSeverity, setNewSeverity] = useState<'info' | 'warning' | 'critical'>('warning');

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setTargets(getPriceTargets());
    setRules(getAlertRules());
    if (initialTargetCoinId) {
      setTargetCoinId(initialTargetCoinId);
      const hit = coins.find((c) => c.id === initialTargetCoinId);
      if (hit && hit.current_price > 0) {
        const suggested = hit.current_price * 1.05;
        setTargetDirection('above');
        setTargetPriceInput(suggested >= 10 ? suggested.toFixed(2) : suggested.toFixed(4));
      }
    }
  }, [open, initialTab, initialTargetCoinId]);

  if (!open) return null;

  const effectiveTargetCoinId = targetCoinId || coins[0]?.id || '';
  const selectedTargetCoin = coins.find((c) => c.id === effectiveTargetCoinId) || null;

  const unreadCount = triggeredAlerts.filter((a) => !a.read).length;
  const criticalCount = triggeredAlerts.filter((a) => a.severity === 'critical').length;
  const warningCount = triggeredAlerts.filter((a) => a.severity === 'warning').length;
  const infoCount = triggeredAlerts.filter((a) => a.severity === 'info').length;
  const visibleAlerts =
    severityFilter === 'all'
      ? triggeredAlerts
      : triggeredAlerts.filter((a) => a.severity === severityFilter);

  const handleMarkAll = () => {
    markAllAlertsRead(triggeredAlerts.map((a) => a.id));
    onAlertsChanged();
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(newThreshold);
    if (!Number.isFinite(num) || num <= 0) return;
    const label = newName.trim() || `${ALERT_METRIC_LABELS[newMetric].label} ≥ ${num}${ALERT_METRIC_LABELS[newMetric].unit}`;
    const updated = addAlertRule({
      name: label,
      metric: newMetric,
      threshold: num,
      severity: newSeverity,
    });
    setRules(updated);
    setNewName('');
    onAlertsChanged();
  };

  const handleToggle = (id: string) => {
    setRules(toggleAlertRule(id));
    onAlertsChanged();
  };

  const handleDelete = (id: string) => {
    setRules(deleteAlertRule(id));
    onAlertsChanged();
  };

  const applyTargetPreset = (pctDelta: number) => {
    if (!selectedTargetCoin || selectedTargetCoin.current_price <= 0) return;
    const price = selectedTargetCoin.current_price * (1 + pctDelta / 100);
    setTargetDirection(pctDelta >= 0 ? 'above' : 'below');
    setTargetPriceInput(price >= 10 ? price.toFixed(2) : price.toFixed(4));
  };

  const handleAddTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(targetPriceInput);
    if (!selectedTargetCoin || !Number.isFinite(num) || num <= 0) return;
    const updated = addPriceTarget({
      coinId: selectedTargetCoin.id,
      symbol: selectedTargetCoin.symbol.toUpperCase(),
      name: selectedTargetCoin.name,
      direction: targetDirection,
      targetPrice: num,
    });
    setTargets(updated);
    setTargetPriceInput('');
    onAlertsChanged();
  };

  const handleDeleteTarget = (id: string) => {
    setTargets(deletePriceTarget(id));
    onAlertsChanged();
  };

  const handleToggleBrowserNotif = async () => {
    if (browserNotif) {
      setBrowserNotif(false);
      setBrowserNotifEnabled(false);
      setNotifStatus('Browser alerts disabled.');
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifStatus('Browser notifications are not supported on this device.');
      return;
    }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm === 'granted') {
      setBrowserNotif(true);
      setBrowserNotifEnabled(true);
      setNotifStatus('Browser alerts enabled for crossed price targets.');
    } else {
      setBrowserNotif(false);
      setBrowserNotifEnabled(false);
      setNotifStatus('Notification permission denied in browser settings.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-slate-950/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-md bg-white dark:bg-[#0B1220] border-l border-slate-200 dark:border-[#1E293B] shadow-2xl flex flex-col h-full">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E293B] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Smart Alerts ({unreadCount} unread)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#172133]"
            aria-label="Close alerts drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 flex items-center gap-2 border-b border-slate-200 dark:border-[#1E293B] overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('inbox')}
            className={`pb-2.5 px-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
              tab === 'inbox'
                ? 'border-[#0052FF] dark:border-[#38BDF8] text-[#0052FF] dark:text-[#38BDF8]'
                : 'border-transparent text-slate-500'
            }`}
          >
            Inbox ({triggeredAlerts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('targets')}
            className={`pb-2.5 px-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
              tab === 'targets'
                ? 'border-[#0052FF] dark:border-[#38BDF8] text-[#0052FF] dark:text-[#38BDF8]'
                : 'border-transparent text-slate-500'
            }`}
          >
            Price Targets ({targets.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('rules')}
            className={`pb-2.5 px-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
              tab === 'rules'
                ? 'border-[#0052FF] dark:border-[#38BDF8] text-[#0052FF] dark:text-[#38BDF8]'
                : 'border-transparent text-slate-500'
            }`}
          >
            Macro Rules ({rules.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tab === 'inbox' ? (
            <>
              {triggeredAlerts.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
                      {(
                        [
                          { id: 'all', label: `All (${triggeredAlerts.length})` },
                          { id: 'critical', label: `Critical (${criticalCount})` },
                          { id: 'warning', label: `Warning (${warningCount})` },
                          { id: 'info', label: `Info (${infoCount})` },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSeverityFilter(f.id)}
                          className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                            severityFilter === f.id
                              ? 'bg-[#0052FF] text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAll}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark read</span>
                      </button>
                    )}
                  </div>

                  <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-[#1E293B]">
                    <div
                      className="h-full bg-rose-500 dark:bg-[#EF4444]"
                      style={{ width: `${(criticalCount / triggeredAlerts.length) * 100}%` }}
                    />
                    <div
                      className="h-full bg-amber-500 dark:bg-amber-400"
                      style={{ width: `${(warningCount / triggeredAlerts.length) * 100}%` }}
                    />
                    <div
                      className="h-full bg-[#0052FF] dark:bg-[#38BDF8]"
                      style={{ width: `${(infoCount / triggeredAlerts.length) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              {visibleAlerts.length === 0 ? (
                <div className="text-xs text-slate-500 py-10 text-center">
                  {triggeredAlerts.length === 0
                    ? 'No active rules triggered in the current live telemetry snapshot.'
                    : `No ${severityFilter} alerts in the current snapshot.`}
                </div>
              ) : (
                visibleAlerts.map((al) => (
                  <div
                    key={al.id}
                    onClick={() => {
                      markAlertRead(al.id);
                      onAlertsChanged();
                    }}
                    className={`rounded-xl border p-3.5 space-y-1.5 cursor-pointer transition-colors ${
                      al.read
                        ? 'border-slate-200/70 dark:border-[#1E293B] bg-slate-50/50 dark:bg-[#0F1623]/50 opacity-80'
                        : al.severity === 'critical'
                        ? 'border-red-500/40 bg-red-50/60 dark:bg-red-950/20'
                        : al.severity === 'warning'
                        ? 'border-amber-500/40 bg-amber-50/60 dark:bg-amber-950/20'
                        : 'border-[#0052FF]/35 bg-[#0052FF]/5 dark:bg-[#38BDF8]/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900 dark:text-white">{al.entity}</span>
                      <span className="text-[11px] font-bold tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                        {al.metricLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {al.summary}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-1 text-[10px] text-slate-500">
                      <span className="truncate">{al.ruleName}</span>
                      <div className="flex items-center gap-2.5 shrink-0">
                        {onAskIntelligence && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              markAlertRead(al.id);
                              onAlertsChanged();
                              onClose();
                              onAskIntelligence(
                                `Investigate this triggered ${al.severity} alert for ${al.entity} (${al.metricLabel}): ${al.summary}. Explain likely drivers, risks, and what to watch next.`
                              );
                            }}
                            className="inline-flex items-center gap-0.5 font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>Ask AI</span>
                          </button>
                        )}
                        {al.sourceUrl && (
                          <a
                            href={al.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-0.5 text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                          >
                            <span>Source</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </>
          ) : tab === 'targets' ? (
            <>
              <form
                onSubmit={handleAddTarget}
                className="rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0F1623] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <Target className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                    <span>Set Personal Price Target</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleBrowserNotif}
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded border transition-colors ${
                      browserNotif
                        ? 'bg-emerald-50 dark:bg-[#10B981]/15 border-emerald-200 dark:border-[#10B981]/40 text-emerald-700 dark:text-[#10B981]'
                        : 'bg-white dark:bg-[#0B1220] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:border-[#0052FF]'
                    }`}
                  >
                    {browserNotif ? 'Desktop Alerts On' : 'Enable Desktop Alerts'}
                  </button>
                </div>

                {notifStatus && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{notifStatus}</p>
                )}

                <select
                  value={effectiveTargetCoinId}
                  onChange={(e) => setTargetCoinId(e.target.value)}
                  aria-label="Select asset for price target"
                  className="w-full px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-white"
                >
                  {coins.slice(0, 80).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.symbol.toUpperCase()} — {c.name} ({formatUsd(c.current_price)})
                    </option>
                  ))}
                </select>

                {selectedTargetCoin && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">Quick fill:</span>
                    {[-10, -5, 5, 10].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => applyTargetPreset(pct)}
                        className="px-2 py-0.5 rounded bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] font-mono tabular-nums text-slate-700 dark:text-slate-200"
                      >
                        {pct > 0 ? `+${pct}%` : `${pct}%`}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <select
                    value={targetDirection}
                    onChange={(e) => setTargetDirection(e.target.value as 'above' | 'below')}
                    aria-label="Price alert condition"
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-white"
                  >
                    <option value="above">Above ≥</option>
                    <option value="below">Below ≤</option>
                  </select>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={targetPriceInput}
                    onChange={(e) => setTargetPriceInput(e.target.value)}
                    placeholder="Target USD"
                    aria-label="Target USD price"
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-[#0043D1] text-white text-xs font-semibold shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                </div>
                <p className="text-[10px] text-slate-500">
                  Saved in your browser only — alerts trigger live against CoinGecko spot feeds whenever this tab is open.
                </p>
              </form>

              <div className="space-y-2">
                {targets.length === 0 ? (
                  <div className="text-xs text-slate-500 py-8 text-center">
                    No price targets saved yet. Pick a coin above or click the bell icon beside any asset in Markets.
                  </div>
                ) : (
                  targets.map((t) => {
                    const liveCoin = coins.find((c) => c.id === t.coinId);
                    const livePrice = liveCoin?.current_price || 0;
                    const hit =
                      livePrice > 0 &&
                      (t.direction === 'above'
                        ? livePrice >= t.targetPrice
                        : livePrice <= t.targetPrice);
                    const distPct =
                      livePrice > 0 ? ((t.targetPrice - livePrice) / livePrice) * 100 : null;
                    return (
                      <div
                        key={t.id}
                        className={`rounded-xl border p-3 flex items-center justify-between gap-2 text-xs ${
                          hit
                            ? 'border-red-500/40 bg-red-50/60 dark:bg-red-950/20'
                            : 'border-slate-200/80 dark:border-[#1E293B] bg-white dark:bg-[#0F1623]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                            <span>{t.symbol}</span>
                            <span className="font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                              {t.direction === 'above' ? '≥' : '≤'} {formatUsd(t.targetPrice)}
                            </span>
                            {hit && (
                              <span className="text-[10px] font-bold text-red-600 dark:text-[#EF4444]">
                                HIT
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                            {livePrice > 0
                              ? `Now ${formatUsd(livePrice)}${
                                  distPct !== null && !hit
                                    ? ` · ${distPct >= 0 ? '+' : ''}${distPct.toFixed(1)}% to target`
                                    : ''
                                }`
                              : 'Waiting for live price...'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteTarget(t.id)}
                          className="text-slate-400 hover:text-red-500 p-1 shrink-0"
                          aria-label={`Delete ${t.symbol} target`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <>
              <form
                onSubmit={handleCreateRule}
                className="rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0F1623] p-3.5 space-y-2.5"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Add Custom Alert Rule
                </div>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Optional custom label..."
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-white"
                />
                <select
                  value={newMetric}
                  onChange={(e) => setNewMetric(e.target.value as AlertRuleMetric)}
                  className="w-full px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-white"
                >
                  {(Object.keys(ALERT_METRIC_LABELS) as AlertRuleMetric[]).map((k) => (
                    <option key={k} value={k}>
                      {ALERT_METRIC_LABELS[k].label} ({ALERT_METRIC_LABELS[k].unit})
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={newThreshold}
                    onChange={(e) => setNewThreshold(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-white"
                    placeholder="Threshold"
                  />
                  <select
                    value={newSeverity}
                    onChange={(e) => setNewSeverity(e.target.value as 'info' | 'warning' | 'critical')}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-white"
                  >
                    <option value="info">Info</option>
                    <option value="warning">Warning</option>
                    <option value="critical">Critical</option>
                  </select>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0052FF] hover:bg-[#0043D1] text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
                <p className="text-[10px] text-slate-500">{ALERT_METRIC_LABELS[newMetric].hint}</p>
              </form>

              <div className="space-y-2">
                {rules.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">{r.name}</div>
                      <div className="text-[10px] text-slate-500">
                        ≥ {r.threshold} {ALERT_METRIC_LABELS[r.metric].unit} · {r.severity}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="checkbox"
                        checked={r.enabled}
                        onChange={() => handleToggle(r.id)}
                        className="accent-[#0052FF] w-4 h-4 cursor-pointer"
                        aria-label={`Toggle ${r.name}`}
                      />
                      <button
                        type="button"
                        onClick={() => handleDelete(r.id)}
                        className="text-slate-400 hover:text-red-500 p-1"
                        aria-label={`Delete ${r.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-[#1E293B]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenIntelligenceOs();
            }}
            className="w-full py-2.5 rounded-xl bg-[#0052FF] hover:bg-[#0043D1] text-white text-xs font-semibold transition-colors"
          >
            Open Intelligence OS &amp; Daily Briefing
          </button>
        </div>
      </aside>
    </div>
  );
};
