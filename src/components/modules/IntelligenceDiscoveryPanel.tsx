import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Flag,
  Pause,
  Play,
  SearchCheck,
  ShieldAlert,
  Sparkles,
  Target,
  ThumbsUp,
} from 'lucide-react';
import {
  MISSION_LABELS,
  runAutonomousIntelligenceCycle,
  type AgentMission,
  type AutonomousCycleResult,
} from '../../services/agentCoordinator';
import {
  investigateDiscovery,
  type DiscoveryInput,
} from '../../services/discoveryEngine';
import {
  getAgentRunHistory,
  loadIntelligenceMemory,
  recordQualityCorrection,
  updateDiscoveryStatus,
  updateInvestigationStatus,
  type DiscoveryItem,
  type InvestigationRecord,
} from '../../services/intelligenceMemory';

interface AgentPlanPayload {
  executiveDirective: string;
  priorityActions: Array<{
    rank: number;
    agentOwner: string;
    action: string;
    rationale: string;
    verificationStep: string;
  }>;
  conflictResolutionChecklist: string[];
  securityAndOptimizationTakeaway: string;
  uncertaintyNotice: string;
}

interface IntelligenceDiscoveryPanelProps {
  input: DiscoveryInput;
  onMemoryUpdated: () => void;
  onJumpToEntity: (entityId: string) => void;
  onOpenScenarios?: () => void;
}

function downloadMarkdown(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const IntelligenceDiscoveryPanel: React.FC<IntelligenceDiscoveryPanelProps> = ({
  input,
  onMemoryUpdated,
  onJumpToEntity,
  onOpenScenarios,
}) => {
  const [mission, setMission] = useState<AgentMission>('balanced');
  const [lastRun, setLastRun] = useState<AutonomousCycleResult | null>(null);
  const [runCount, setRunCount] = useState(0);
  const [autoIntervalSec, setAutoIntervalSec] = useState<0 | 300 | 900>(0);
  const [selectedInvId, setSelectedInvId] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<'all' | 'Early Observation' | 'Confirmed Trend'>('all');
  const [isRunning, setIsRunning] = useState(false);

  const [aiPlanState, setAiPlanState] = useState<{
    loading: boolean;
    error?: string;
    model?: string;
    thinkingLevel?: string;
    plan?: AgentPlanPayload;
  }>({ loading: false });

  const mem = loadIntelligenceMemory();
  const runHistory = getAgentRunHistory(8);
  const discoveries = mem.discoveries.filter((d) =>
    stageFilter === 'all' ? true : d.stage === stageFilter
  );
  const investigations = mem.investigations;
  const activeInv: InvestigationRecord | null =
    investigations.find((i) => i.id === selectedInvId) || investigations[0] || null;

  const inputRef = useRef(input);
  const missionRef = useRef(mission);
  const lastRunRef = useRef<AutonomousCycleResult | null>(lastRun);
  const onMemoryUpdatedRef = useRef(onMemoryUpdated);

  useEffect(() => {
    inputRef.current = input;
  }, [input]);
  useEffect(() => {
    missionRef.current = mission;
  }, [mission]);
  useEffect(() => {
    lastRunRef.current = lastRun;
  }, [lastRun]);
  useEffect(() => {
    onMemoryUpdatedRef.current = onMemoryUpdated;
  }, [onMemoryUpdated]);

  const handleRunCycle = useCallback((missionOverride?: AgentMission) => {
    const activeMission = missionOverride ?? missionRef.current;
    if (missionOverride) {
      setMission(missionOverride);
      missionRef.current = missionOverride;
    }
    setIsRunning(true);
    try {
      const result = runAutonomousIntelligenceCycle(inputRef.current, {
        mission: activeMission,
        previousRun: lastRunRef.current,
      });
      setLastRun(result);
      lastRunRef.current = result;
      setRunCount((c) => c + 1);
      if (result.investigationsCreated[0]) {
        setSelectedInvId(result.investigationsCreated[0].id);
      }
      onMemoryUpdatedRef.current();
    } finally {
      setIsRunning(false);
    }
  }, []);

  // Optional controlled in-session Auto-Watch loop (paused by default; candidate-only boundary)
  useEffect(() => {
    if (autoIntervalSec <= 0) return;
    const timer = window.setInterval(() => {
      handleRunCycle();
    }, autoIntervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [autoIntervalSec, handleRunCycle]);

  const handleGenerateAiPlan = async () => {
    if (!lastRun) return;
    setAiPlanState({ loading: true });
    try {
      const resp = await fetch('/api/ai/agent-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mission,
          blackboardSnapshot: {
            runId: lastRun.blackboard.runId,
            consensusScore: lastRun.blackboard.consensusScore,
            observations: lastRun.blackboard.observations.slice(0, 12),
            conflicts: lastRun.blackboard.conflicts,
            critiqueNotes: lastRun.blackboard.critiqueNotes,
            replanSuggestions: lastRun.blackboard.replanSuggestions,
            topDiscoveries: lastRun.topDiscoveries.slice(0, 6).map((d) => ({
              title: d.title,
              stage: d.stage,
              score: d.compositeScore,
            })),
            optimizationSummary: lastRun.optimizationSummary,
          },
        }),
      });
      const json = await resp.json();
      if (!resp.ok || json.status !== 'ok') {
        setAiPlanState({
          loading: false,
          error: json?.message || `HTTP ${resp.status} error from autonomous planner.`,
        });
        return;
      }
      setAiPlanState({
        loading: false,
        model: json.model,
        thinkingLevel: json.thinkingLevel,
        plan: json.plan,
      });
    } catch (err) {
      setAiPlanState({
        loading: false,
        error: err instanceof Error ? err.message : 'Network error calling /api/ai/agent-plan.',
      });
    }
  };

  const handleExportCycle = () => {
    if (!lastRun) return;
    const lines = [
      `# QRYNTEX 10-Agent Autonomous Cycle — ${lastRun.blackboard.runId}`,
      `Mission: ${MISSION_LABELS[lastRun.blackboard.mission].label} | Consensus: ${lastRun.blackboard.consensusScore}/100 | Steps: ${lastRun.blackboard.stepCount}/${lastRun.blackboard.maxSteps}`,
      `Completed: ${lastRun.blackboard.completedAt} | Duration: ${lastRun.totalDurationMs}ms | Write Boundary: ${lastRun.blackboard.writeBoundary}`,
      '',
      `## Agent Reports`,
      ...lastRun.agentReports.map((r) => `- **${r.agent}** (${r.status}, ${r.durationMs}ms): ${r.summary}`),
      '',
      `## Diversified Risk Summary`,
      `- Basket: ${lastRun.optimizationSummary.basketSymbols.join(', ')} (λ=${lastRun.optimizationSummary.riskAversionLambda})`,
      `- Outlier: ${lastRun.optimizationSummary.outlierSymbol || 'None'}`,
      `- Network Key-Resilience Avg: ${lastRun.optimizationSummary.resilienceAvgScore}/100`,
      '',
      `## Conflicts & Critique`,
      ...lastRun.blackboard.conflicts.map((c) => `- [Conflict] ${c}`),
      ...lastRun.blackboard.critiqueNotes.map((c) => `- [Critique] ${c}`),
      '',
      `## Next-Cycle Directives`,
      ...lastRun.blackboard.replanSuggestions.map((s) => `- ${s}`),
    ];
    downloadMarkdown(`qryntex-cycle-${lastRun.blackboard.runId}.md`, lines.join('\n'));
  };

  const handleExportInvestigation = (inv: InvestigationRecord) => {
    const lines = [
      `# Investigation: ${inv.title}`,
      `Confidence: ${inv.confidenceScore}/100 | Significance: ${inv.significanceScore}/100 | Sources: ${inv.corroborationCount} | Status: ${inv.status}`,
      '',
      `## Conclusion`,
      inv.conclusion,
      '',
      `## 10-Step Audit Trail`,
      ...inv.steps.map((s) => `${String(s.stepNumber).padStart(2, '0')}. **${s.name}** (${s.status}): ${s.finding}`),
      '',
      `## Evidence Sources`,
      ...inv.evidenceTrail.map((e) => `- [${e.label}](${e.url}) (${e.status})`),
    ];
    downloadMarkdown(`qryntex-investigation-${inv.id}.md`, lines.join('\n'));
  };

  const handleInvestigate = (disc: DiscoveryItem) => {
    const rec = investigateDiscovery(disc, input.graph, input.signals);
    setSelectedInvId(rec.id);
    onMemoryUpdated();
  };

  const handleMarkDiscovery = (disc: DiscoveryItem, action: 'approve' | 'false_positive') => {
    updateDiscoveryStatus(disc.id, action === 'false_positive' ? 'false_positive' : 'investigated');
    recordQualityCorrection({
      targetType: 'discovery',
      targetId: disc.id,
      action,
      note:
        action === 'false_positive'
          ? `Marked discovery "${disc.title}" as false positive.`
          : `Confirmed discovery "${disc.title}" relevant.`,
      actor: 'Analyst Review',
    });
    onMemoryUpdated();
  };

  const handleMarkInvestigation = (
    inv: InvestigationRecord,
    action: 'approve' | 'false_positive'
  ) => {
    updateInvestigationStatus(inv.id, action === 'approve' ? 'approved' : 'false_positive');
    recordQualityCorrection({
      targetType: 'investigation',
      targetId: inv.id,
      action,
      note:
        action === 'approve'
          ? `Approved investigation "${inv.title}".`
          : `Flagged investigation "${inv.title}" false positive.`,
      actor: 'Analyst Review',
    });
    onMemoryUpdated();
  };

  // Build consensus trend sparkline points across persisted runs (oldest → newest)
  const chronHistory = [...runHistory].reverse();
  const sparkPoints = chronHistory
    .map((r, i) => {
      const x = chronHistory.length > 1 ? (i / (chronHistory.length - 1)) * 180 + 8 : 98;
      const y = 34 - ((Math.max(20, Math.min(100, r.consensusScore)) - 20) / 80) * 26;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-5">
      {/* Multi-Agent Orchestrator Controls */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
              <Bot className="w-4 h-4" />
              <span>10-Agent Autonomous Coordinator · Bounded Blackboard</span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              Autonomous Discovery, Consensus Critique &amp; Risk-Guided Planning
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Executes 10 specialized agents (max 14 steps/cycle, strict <code className="font-mono">candidate_only</code> write boundary) with mission steering, reflexive critique, persistent run history, and optional server-side Gemini action planning.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Agent Mission Objective"
              value={mission}
              onChange={(e) => setMission(e.target.value as AgentMission)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
            >
              {(Object.keys(MISSION_LABELS) as AgentMission[]).map((k) => (
                <option key={k} value={k}>
                  Mission: {MISSION_LABELS[k].label}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-xs">
              {autoIntervalSec > 0 ? (
                <Clock className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Pause className="w-3.5 h-3.5 text-slate-400" />
              )}
              <select
                aria-label="Autonomous Watch Interval"
                value={autoIntervalSec}
                onChange={(e) => setAutoIntervalSec(Number(e.target.value) as 0 | 300 | 900)}
                className="bg-transparent font-semibold text-slate-800 dark:text-slate-100 focus:outline-none"
              >
                <option value={0}>Auto: Manual</option>
                <option value={300}>Auto: Every 5m</option>
                <option value={900}>Auto: Every 15m</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => handleRunCycle()}
              disabled={isRunning}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0052FF] hover:bg-[#0043D1] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              <Play className="w-4 h-4" />
              <span>{isRunning ? 'Running...' : 'Run 10-Agent Cycle'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div>
            <strong className="text-slate-700 dark:text-slate-200">Mission Focus:</strong>{' '}
            {MISSION_LABELS[mission].description}
            {(runCount > 0 || runHistory.length > 0) && (
              <span className="ml-2 font-mono">
                · Saved runs: {runHistory.length} {runCount > 0 ? `(${runCount} this session)` : ''}
              </span>
            )}
          </div>
          {lastRun && lastRun.recommendedMission !== mission && (
            <button
              type="button"
              onClick={() => handleRunCycle(lastRun.recommendedMission)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors"
            >
              <Target className="w-3 h-3" />
              <span>
                Apply Recommended: {MISSION_LABELS[lastRun.recommendedMission].label}
              </span>
            </button>
          )}
        </div>

        {lastRun && (
          <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-[#1E293B]">
            {/* Telemetry & Consensus Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  <strong className="text-slate-900 dark:text-white">Run:</strong> {lastRun.blackboard.runId}
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-white">Steps:</strong> {lastRun.blackboard.stepCount}/
                  {lastRun.blackboard.maxSteps}
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-white">Consensus:</strong>{' '}
                  <span
                    className={`font-bold ${
                      lastRun.blackboard.consensusScore >= 80
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : lastRun.blackboard.consensusScore >= 60
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {lastRun.blackboard.consensusScore}/100
                  </span>
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-white">New Discoveries:</strong>{' '}
                  {lastRun.discoveriesAdded}/{lastRun.discoveriesScanned}
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-white">Auto-Inv:</strong>{' '}
                  {lastRun.investigationsCreated.length}
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-white">Duration:</strong> {lastRun.totalDurationMs}ms
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onOpenScenarios && (
                  <button
                    type="button"
                    onClick={onOpenScenarios}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172133]"
                  >
                    <Target className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                    <span>Open Risk Optimizer</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportCycle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172133]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export (.md)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleGenerateAiPlan()}
                  disabled={aiPlanState.loading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#0052FF]/40 text-[#0052FF] dark:text-[#38BDF8] hover:bg-[#0052FF]/5 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{aiPlanState.loading ? 'Planning...' : 'Gemini Strategic Plan'}</span>
                </button>
              </div>
            </div>

            {/* 10 Agent Report Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-2.5">
              {lastRun.agentReports.map((rep) => (
                <div
                  key={rep.agent}
                  className={`rounded-xl border p-3 ${
                    rep.agent === 'OptimizationAgent'
                      ? 'border-[#0052FF]/35 bg-[#0052FF]/5 dark:bg-[#38BDF8]/10'
                      : 'border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900 dark:text-white truncate">{rep.agent}</span>
                    <span
                      className={`text-[10px] font-bold uppercase shrink-0 ${
                        rep.status === 'completed'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {rep.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                    {rep.summary}
                  </p>
                  <div className="mt-1.5 text-[10px] font-mono text-slate-400">
                    {rep.durationMs}ms · {rep.findingsCount} signal(s)
                  </div>
                </div>
              ))}
            </div>

            {/* Reflexive Critique & Next-Cycle Re-Plan Suggestions */}
            {(lastRun.blackboard.critiqueNotes.length > 0 ||
              lastRun.blackboard.replanSuggestions.length > 0 ||
              lastRun.deltaFromPrevious.previousRunId) && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/20 p-3 space-y-1">
                  <div className="font-bold text-amber-800 dark:text-amber-300 uppercase text-[10px] tracking-wider">
                    Reflexive Critique &amp; Conflicts ({lastRun.blackboard.conflicts.length})
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-amber-900 dark:text-amber-200 text-[11px]">
                    {lastRun.blackboard.conflicts.map((c, idx) => (
                      <li key={`c-${idx}`}>{c}</li>
                    ))}
                    {lastRun.blackboard.critiqueNotes.map((n, idx) => (
                      <li key={`n-${idx}`}>{n}</li>
                    ))}
                    {lastRun.blackboard.conflicts.length === 0 &&
                      lastRun.blackboard.critiqueNotes.length === 0 && (
                        <li>No contradictions or single-source bias flagged this cycle.</li>
                      )}
                  </ul>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3 space-y-1">
                  <div className="font-bold text-slate-700 dark:text-slate-200 uppercase text-[10px] tracking-wider">
                    Next-Cycle Re-Plan Directives
                    {lastRun.deltaFromPrevious.previousRunId && (
                      <span className="ml-2 font-mono font-normal text-slate-400">
                        Δ consensus {lastRun.deltaFromPrevious.consensusDelta >= 0 ? '+' : ''}
                        {lastRun.deltaFromPrevious.consensusDelta}
                      </span>
                    )}
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300 text-[11px]">
                    {lastRun.blackboard.replanSuggestions.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* Server-Side Gemini Autonomous Strategic Plan */}
            {aiPlanState.error && (
              <div className="rounded-xl border border-red-500/30 bg-red-50/70 dark:bg-red-950/20 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                <strong>Gemini Strategic Plan Error:</strong> {aiPlanState.error}
              </div>
            )}

            {aiPlanState.plan && (
              <div className="rounded-xl border border-[#0052FF]/35 bg-[#0052FF]/5 dark:bg-[#38BDF8]/10 p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#0052FF] dark:text-[#38BDF8] uppercase tracking-wider text-[11px]">
                    Server-Side Gemini Autonomous Research Plan ({aiPlanState.model} · thinking: {aiPlanState.thinkingLevel})
                  </span>
                </div>
                <p className="text-slate-900 dark:text-slate-100 leading-relaxed font-medium">
                  {aiPlanState.plan.executiveDirective}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {aiPlanState.plan.priorityActions.map((act) => (
                    <div
                      key={`${act.rank}-${act.agentOwner}`}
                      className="rounded-lg border border-slate-200/80 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-900 dark:text-white">
                          #{act.rank} · {act.agentOwner}
                        </span>
                      </div>
                      <div className="text-slate-800 dark:text-slate-100 font-semibold">{act.action}</div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">{act.rationale}</div>
                      <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                        Verify: {act.verificationStep}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="text-[11px] text-slate-700 dark:text-slate-300">
                  <strong>Security &amp; Optimization Takeaway:</strong>{' '}
                  {aiPlanState.plan.securityAndOptimizationTakeaway}
                </div>
                <div className="text-[11px] text-amber-800 dark:text-amber-200">
                  <strong>Uncertainty Notice:</strong> {aiPlanState.plan.uncertaintyNotice}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Persisted Autonomous Cycle History */}
        {runHistory.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-[#1E293B] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Persisted Autonomous Run History ({runHistory.length})
              </div>
              {chronHistory.length >= 2 && (
                <div className="flex items-center gap-2 text-[10px] text-slate-500">
                  <span>Consensus Trend</span>
                  <svg
                    viewBox="0 0 196 40"
                    className="w-32 h-6"
                    role="img"
                    aria-label="Autonomous consensus score trend"
                  >
                    <polyline
                      fill="none"
                      stroke="#0052FF"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={sparkPoints}
                    />
                  </svg>
                </div>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] text-left">
                <thead className="text-slate-500 border-b border-slate-200 dark:border-[#1E293B]">
                  <tr>
                    <th className="py-1.5 pr-3">Run ID</th>
                    <th className="py-1.5 px-2">Mission</th>
                    <th className="py-1.5 px-2 text-right">Consensus</th>
                    <th className="py-1.5 px-2 text-right">New / Scan</th>
                    <th className="py-1.5 px-2">Risk Basket</th>
                    <th className="py-1.5 pl-2">Outlier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]/60">
                  {runHistory.slice(0, 5).map((r) => (
                    <tr key={r.runId} className="text-slate-700 dark:text-slate-300">
                      <td className="py-1.5 pr-3 font-mono text-[10px] whitespace-nowrap">{r.runId}</td>
                      <td className="py-1.5 px-2 whitespace-nowrap">{r.mission}</td>
                      <td className="py-1.5 px-2 text-right font-semibold tabular-nums">
                        {r.consensusScore}/100
                      </td>
                      <td className="py-1.5 px-2 text-right tabular-nums">
                        {r.discoveriesAdded}/{r.discoveriesScanned}
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap">
                        {r.optimizedBasket.join(', ') || '—'}
                      </td>
                      <td className="py-1.5 pl-2 whitespace-nowrap">{r.outlierSymbol || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Live Discovery Stream + 10-Step Investigation Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
              <span>Discovery Feed ({discoveries.length})</span>
            </h3>
            <select
              value={stageFilter}
              onChange={(e) =>
                setStageFilter(e.target.value as 'all' | 'Early Observation' | 'Confirmed Trend')
              }
              className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
            >
              <option value="all">All Stages</option>
              <option value="Early Observation">Early Observations</option>
              <option value="Confirmed Trend">Confirmed Trends</option>
            </select>
          </div>

          {mem.discoveries.length > 0 && (() => {
            const total = mem.discoveries.length;
            const confirmedCount = mem.discoveries.filter((d) => d.stage === 'Confirmed Trend').length;
            const earlyCount = mem.discoveries.filter((d) => d.stage === 'Early Observation').length;
            const avgScore = Math.round(
              mem.discoveries.reduce((sum, d) => sum + d.compositeScore, 0) / total
            );
            const confirmedPct = Math.round((confirmedCount / total) * 100);
            const earlyPct = 100 - confirmedPct;
            return (
              <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                    <button
                      type="button"
                      onClick={() => setStageFilter('all')}
                      className={
                        stageFilter === 'all'
                          ? 'font-bold text-[#0052FF] dark:text-[#38BDF8]'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }
                    >
                      All {total}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStageFilter('Confirmed Trend')}
                      className={
                        stageFilter === 'Confirmed Trend'
                          ? 'font-bold text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-600 dark:text-slate-400 hover:text-emerald-600'
                      }
                    >
                      Confirmed {confirmedCount}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStageFilter('Early Observation')}
                      className={
                        stageFilter === 'Early Observation'
                          ? 'font-bold text-amber-600 dark:text-amber-400'
                          : 'text-slate-600 dark:text-slate-400 hover:text-amber-600'
                      }
                    >
                      Early {earlyCount}
                    </button>
                  </div>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    Avg Score: <strong className="text-slate-900 dark:text-white">{avgScore}/100</strong>
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-[#1E293B]">
                  <div
                    className="h-full bg-emerald-500"
                    style={{ width: `${confirmedPct}%` }}
                    title={`Confirmed Trends: ${confirmedPct}%`}
                  />
                  <div
                    className="h-full bg-amber-500"
                    style={{ width: `${earlyPct}%` }}
                    title={`Early Observations: ${earlyPct}%`}
                  />
                </div>
              </div>
            );
          })()}

          {discoveries.length === 0 ? (
            <div className="text-xs text-slate-500 py-10 text-center">
              Click &ldquo;Run 10-Agent Cycle&rdquo; above to scan live feeds, compute risk-balanced baskets, deduplicate entities, and classify new discoveries.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[580px] overflow-y-auto pr-1">
              {discoveries.slice(0, 30).map((d) => (
                <article
                  key={d.id}
                  className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className={`font-bold uppercase tracking-wider ${
                            d.stage === 'Confirmed Trend'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {d.stage}
                        </span>
                        <span className="text-slate-400 capitalize">{d.kind.replace('_', ' ')}</span>
                        {d.status === 'false_positive' && (
                          <span className="text-red-500 font-semibold">· False Positive</span>
                        )}
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                        {d.title}
                      </h4>
                    </div>
                    <span className="text-xs font-bold tabular-nums text-[#0052FF] dark:text-[#38BDF8] shrink-0">
                      {d.compositeScore}/100
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {d.summary}
                  </p>

                  <div className="grid grid-cols-4 gap-1.5 text-[10px] text-center">
                    <div className="rounded bg-white dark:bg-[#0F1623] py-1">
                      <span className="text-slate-400">Rel </span>
                      <strong className="text-slate-800 dark:text-slate-200">{d.relevance}</strong>
                    </div>
                    <div className="rounded bg-white dark:bg-[#0F1623] py-1">
                      <span className="text-slate-400">Cred </span>
                      <strong className="text-slate-800 dark:text-slate-200">{d.credibility}</strong>
                    </div>
                    <div className="rounded bg-white dark:bg-[#0F1623] py-1">
                      <span className="text-slate-400">Sig </span>
                      <strong className="text-slate-800 dark:text-slate-200">{d.significance}</strong>
                    </div>
                    <div className="rounded bg-white dark:bg-[#0F1623] py-1">
                      <span className="text-slate-400">Urg </span>
                      <strong className="text-slate-800 dark:text-slate-200">{d.urgency}</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleInvestigate(d)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-[#0052FF] hover:bg-[#0043D1] text-white"
                      >
                        <SearchCheck className="w-3 h-3" />
                        <span>Investigate</span>
                      </button>
                      {d.entityId && input.graph.nodesById.has(d.entityId) && (
                        <button
                          type="button"
                          onClick={() => onJumpToEntity(d.entityId!)}
                          className="text-[11px] font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                        >
                          Graph →
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleMarkDiscovery(d, 'approve')}
                        className="p-1 text-slate-400 hover:text-emerald-600"
                        title="Confirm relevant discovery"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMarkDiscovery(d, 'false_positive')}
                        className="p-1 text-slate-400 hover:text-red-500"
                        title="Mark false positive"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* 10-Step Cross-Source Investigation Viewer */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
              <span>10-Step Investigation Trail ({investigations.length})</span>
            </h3>
            <div className="flex items-center gap-2">
              {activeInv && (
                <button
                  type="button"
                  onClick={() => handleExportInvestigation(activeInv)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#172133]"
                >
                  <Download className="w-3 h-3" />
                  <span>.md</span>
                </button>
              )}
              {investigations.length > 0 && (
                <select
                  value={activeInv?.id || ''}
                  onChange={(e) => setSelectedInvId(e.target.value)}
                  className="max-w-[200px] px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white truncate"
                >
                  {investigations.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {!activeInv ? (
            <div className="text-xs text-slate-500 py-10 text-center">
              Select any discovery and click &ldquo;Investigate&rdquo; (or run the 10-Agent Cycle) to inspect the 10-step evidence trail.
            </div>
          ) : (
            <div className="space-y-3 max-h-[580px] overflow-y-auto pr-1">
              <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{activeInv.title}</span>
                  <span className="text-[11px] font-bold text-[#0052FF] dark:text-[#38BDF8]">
                    Conf {activeInv.confidenceScore}/100 · {activeInv.corroborationCount} source(s)
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeInv.conclusion}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] font-semibold uppercase text-slate-500">
                    Status: {activeInv.status.replace('_', ' ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleMarkInvestigation(activeInv, 'approve')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded border border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMarkInvestigation(activeInv, 'false_positive')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded border border-red-500/40 text-red-700 dark:text-red-300"
                  >
                    <ShieldAlert className="w-3 h-3" />
                    <span>False Positive</span>
                  </button>
                </div>
              </div>

              <ol className="space-y-2">
                {activeInv.steps.map((st) => (
                  <li
                    key={st.stepNumber}
                    className="rounded-lg border border-slate-200/70 dark:border-[#1E293B] px-3 py-2 text-xs flex items-start gap-2.5"
                  >
                    <span className="font-mono font-bold text-slate-400 shrink-0 w-5">
                      {String(st.stepNumber).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">{st.name}</span>
                        <span
                          className={`text-[10px] font-bold uppercase ${
                            st.status === 'completed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : st.status === 'warning'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {st.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{st.finding}</p>
                    </div>
                  </li>
                ))}
              </ol>

              {activeInv.evidenceTrail.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-[#1E293B]">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Evidence Trail
                  </div>
                  {activeInv.evidenceTrail.map((e, idx) => (
                    <a
                      key={idx}
                      href={e.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 text-xs text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                    >
                      <span className="truncate">
                        {e.label} ({e.status})
                      </span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
