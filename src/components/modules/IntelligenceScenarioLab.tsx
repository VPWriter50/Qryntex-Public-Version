import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  FlaskConical,
  Gauge,
  Trash2,
} from 'lucide-react';
import type { ChainTvlItem, DefiProtocol, GlobalMarketStats } from '../../types';
import type { IntelligenceGraphSnapshot } from '../../services/intelligenceGraph';
import {
  clearIntelligenceMemory,
  loadIntelligenceMemory,
  resolveForecastOutcome,
  type ScenarioForecast,
} from '../../services/intelligenceMemory';
import {
  buildScenarioModel,
  computeQualityEvaluation,
  recordScenarioForecast,
} from '../../services/scenarioLab';
import type { SignalEngineSnapshot } from '../../services/signalEngine';
import { formatUsd } from '../../utils/format';

interface IntelligenceScenarioLabProps {
  canonicalSourceTotal: number;
  graph: IntelligenceGraphSnapshot;
  signals: SignalEngineSnapshot;
  globalStats: GlobalMarketStats | null;
  chainTvls: ChainTvlItem[];
  protocols: DefiProtocol[];
  onMemoryUpdated: () => void;
}

export const IntelligenceScenarioLab: React.FC<IntelligenceScenarioLabProps> = ({
  canonicalSourceTotal,
  graph,
  signals,
  globalStats,
  chainTvls,
  protocols,
  onMemoryUpdated,
}) => {
  const [targetType, setTargetType] = useState<ScenarioForecast['targetType']>('market_regime');
  const [targetId, setTargetId] = useState<string>('');
  const [horizonDays, setHorizonDays] = useState<7 | 30 | 90>(30);
  const [outcomeInputs, setOutcomeInputs] = useState<Record<string, string>>({});

  const mem = loadIntelligenceMemory();

  const scenario = useMemo(
    () =>
      buildScenarioModel({
        targetType,
        targetId,
        horizonDays,
        globalStats,
        chainTvls,
        protocols,
        signals,
      }),
    [targetType, targetId, horizonDays, globalStats, chainTvls, protocols, signals]
  );

  const quality = useMemo(
    () => computeQualityEvaluation(canonicalSourceTotal, graph),
    [canonicalSourceTotal, graph, mem.updatedAt]
  );

  const handleSaveForecast = () => {
    recordScenarioForecast(scenario);
    onMemoryUpdated();
  };

  const handleResolveOutcome = (fc: ScenarioForecast) => {
    const raw = Number(outcomeInputs[fc.id]);
    if (!Number.isFinite(raw) || raw < 0) return;
    resolveForecastOutcome(fc.id, raw);
    setOutcomeInputs((prev) => ({ ...prev, [fc.id]: '' }));
    onMemoryUpdated();
  };

  const handleClearMemory = () => {
    clearIntelligenceMemory();
    onMemoryUpdated();
  };

  return (
    <div className="space-y-5">
      {/* Transparent Scenario Lab */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
              <FlaskConical className="w-4 h-4" />
              <span>Predictive Research &amp; Transparent Scenario Lab</span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              Range-Based Structural Scenarios ({scenario.analogStatus})
            </h2>
          </div>
          <button
            type="button"
            onClick={handleSaveForecast}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0052FF] hover:bg-[#0043D1] text-white text-xs font-semibold shrink-0"
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Record Hypothesis to Memory</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={targetType}
            onChange={(e) => {
              setTargetType(e.target.value as ScenarioForecast['targetType']);
              setTargetId('');
            }}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
          >
            <option value="market_regime">Total Crypto Market Cap</option>
            <option value="ecosystem_tvl">Blockchain Ecosystem TVL</option>
            <option value="protocol_tvl">Protocol TVL</option>
          </select>

          {targetType === 'ecosystem_tvl' ? (
            <select
              value={targetId || chainTvls[0]?.name || ''}
              onChange={(e) => setTargetId(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
            >
              {chainTvls.slice(0, 20).map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({formatUsd(c.tvl, true)})
                </option>
              ))}
            </select>
          ) : targetType === 'protocol_tvl' ? (
            <select
              value={targetId || protocols[0]?.slug || protocols[0]?.name || ''}
              onChange={(e) => setTargetId(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
            >
              {protocols.slice(0, 25).map((p) => (
                <option key={p.slug || p.name} value={p.slug || p.name}>
                  {p.name} ({formatUsd(p.tvl, true)})
                </option>
              ))}
            </select>
          ) : (
            <div className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50/50 dark:bg-[#0B1220]/50 text-slate-500">
              Global Baseline: {formatUsd(scenario.baselineValue, true)}
            </div>
          )}

          <select
            value={horizonDays}
            onChange={(e) => setHorizonDays(Number(e.target.value) as 7 | 30 | 90)}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
          >
            <option value={7}>7-Day Horizon</option>
            <option value={30}>30-Day Horizon</option>
            <option value={90}>90-Day Horizon</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-red-500/30 bg-red-50/50 dark:bg-red-950/20 p-4">
            <div className="text-[11px] font-bold uppercase text-red-700 dark:text-red-300">
              Downside Band ({scenario.downsidePct >= 0 ? '+' : ''}
              {scenario.downsidePct}%)
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {formatUsd(scenario.downsideValue, true)}
            </div>
          </div>
          <div className="rounded-xl border border-[#0052FF]/30 bg-[#0052FF]/5 dark:bg-[#38BDF8]/10 p-4">
            <div className="text-[11px] font-bold uppercase text-[#0052FF] dark:text-[#38BDF8]">
              Base Regime Band ({scenario.basePct >= 0 ? '+' : ''}
              {scenario.basePct}%)
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {formatUsd(scenario.baseValue, true)}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 p-4">
            <div className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
              Upside Band ({scenario.upsidePct >= 0 ? '+' : ''}
              {scenario.upsidePct}%)
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {formatUsd(scenario.upsideValue, true)}
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
          <p>
            <strong className="text-slate-900 dark:text-white">Formula:</strong> {scenario.methodology}
          </p>
          <p>
            <strong className="text-slate-900 dark:text-white">Limitations:</strong> {scenario.limitations}
          </p>
          <p>
            <strong className="text-slate-900 dark:text-white">Stored Signal History:</strong>{' '}
            {scenario.historicalSamplesAvailable} snapshot(s) ({scenario.analogStatus}).
          </p>
        </div>
      </section>

      {/* Forecast vs Outcome Calibration Ledger */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Forecast vs Outcome Calibration Ledger ({mem.forecasts.length})
        </h3>
        {mem.forecasts.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">
            No scenario hypotheses recorded yet. Click &ldquo;Record Hypothesis to Memory&rdquo; above to start tracking real accuracy over time.
          </p>
        ) : (
          <div className="space-y-2 max-h-[280px] overflow-y-auto">
            {mem.forecasts.map((fc) => (
              <div
                key={fc.id}
                className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {fc.targetName} · {fc.horizonDays}d (target {fc.targetDate})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Baseline {formatUsd(fc.baselineValue, true)} → Base {formatUsd(fc.baseValue, true)} [
                    {formatUsd(fc.downsideValue, true)} – {formatUsd(fc.upsideValue, true)}]
                  </div>
                </div>
                {fc.status === 'evaluated' ? (
                  <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      Actual {formatUsd(fc.outcomeValue || 0, true)} ({fc.errorPct}% err)
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      placeholder="Actual USD"
                      value={outcomeInputs[fc.id] || ''}
                      onChange={(e) =>
                        setOutcomeInputs((prev) => ({ ...prev, [fc.id]: e.target.value }))
                      }
                      className="w-28 px-2 py-1 text-xs rounded border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623]"
                    />
                    <button
                      type="button"
                      onClick={() => handleResolveOutcome(fc)}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded bg-[#0052FF] text-white"
                    >
                      Score
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Self-Evaluation Quality Scorecard */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
              <Gauge className="w-4 h-4" />
              <span>Intelligence Quality &amp; Self-Evaluation</span>
            </div>
            <h3 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
              Overall Quality Score: {quality.overallQualityScore}/100
            </h3>
          </div>
          <button
            type="button"
            onClick={handleClearMemory}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset Local Memory</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3">
            <div className="text-slate-500">Citation Coverage</div>
            <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {quality.evidenceCoverage.citationCoveragePct}%
            </div>
            <div className="text-[11px] text-slate-400">
              {quality.evidenceCoverage.nodesWithCitations}/{quality.evidenceCoverage.totalNodes} nodes
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3">
            <div className="text-slate-500">Canonical Sources Live</div>
            <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {quality.sourceReliability.liveCount}/{quality.sourceReliability.canonicalTotal}
            </div>
            <div className="text-[11px] text-slate-400">
              Avg conf {quality.sourceReliability.avgConfidence}/100
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3">
            <div className="text-slate-500">Human Feedback</div>
            <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {quality.feedbackLoop.totalCorrections}
            </div>
            <div className="text-[11px] text-slate-400">
              {quality.feedbackLoop.approvedCount} ok · {quality.feedbackLoop.falsePositiveCount} FP
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3">
            <div className="text-slate-500">Forecast Calibration</div>
            <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
              {quality.forecastCalibration.meanAbsErrorPct !== null
                ? `${quality.forecastCalibration.meanAbsErrorPct}% MAE`
                : quality.forecastCalibration.status}
            </div>
            <div className="text-[11px] text-slate-400">
              {quality.forecastCalibration.evaluatedCount}/{quality.forecastCalibration.totalForecasts} scored
            </div>
          </div>
        </div>

        <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
          {quality.recommendations.map((rec, i) => (
            <li key={i}>{rec}</li>
          ))}
        </ul>
      </section>
    </div>
  );
};
