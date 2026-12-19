import React, { useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  ExternalLink,
  Flag,
  Play,
  SearchCheck,
  ShieldAlert,
  Sparkles,
  ThumbsUp,
} from 'lucide-react';
import {
  runAutonomousIntelligenceCycle,
  type AutonomousCycleResult,
} from '../../services/agentCoordinator';
import {
  investigateDiscovery,
  type DiscoveryInput,
} from '../../services/discoveryEngine';
import {
  loadIntelligenceMemory,
  recordQualityCorrection,
  updateDiscoveryStatus,
  updateInvestigationStatus,
  type DiscoveryItem,
  type InvestigationRecord,
} from '../../services/intelligenceMemory';

interface IntelligenceDiscoveryPanelProps {
  input: DiscoveryInput;
  onMemoryUpdated: () => void;
  onJumpToEntity: (entityId: string) => void;
}

export const IntelligenceDiscoveryPanel: React.FC<IntelligenceDiscoveryPanelProps> = ({
  input,
  onMemoryUpdated,
  onJumpToEntity,
}) => {
  const [lastRun, setLastRun] = useState<AutonomousCycleResult | null>(null);
  const [selectedInvId, setSelectedInvId] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<'all' | 'Early Observation' | 'Confirmed Trend'>('all');
  const [isRunning, setIsRunning] = useState(false);

  const mem = loadIntelligenceMemory();
  const discoveries = mem.discoveries.filter((d) =>
    stageFilter === 'all' ? true : d.stage === stageFilter
  );
  const investigations = mem.investigations;
  const activeInv: InvestigationRecord | null =
    investigations.find((i) => i.id === selectedInvId) || investigations[0] || null;

  const handleRunCycle = () => {
    setIsRunning(true);
    try {
      const result = runAutonomousIntelligenceCycle(input);
      setLastRun(result);
      if (result.investigationsCreated[0]) {
        setSelectedInvId(result.investigationsCreated[0].id);
      }
      onMemoryUpdated();
    } finally {
      setIsRunning(false);
    }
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

  return (
    <div className="space-y-5">
      {/* Multi-Agent Orchestrator Controls */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
              <Bot className="w-4 h-4" />
              <span>9-Agent Autonomous Coordinator · Bounded Blackboard</span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              Autonomous Discovery &amp; Cross-Source Investigation
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Runs all 9 specialized agents sequentially over a shared blackboard (max 12 steps/cycle, candidate-only write boundary — never overwrites verified records).
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunCycle}
            disabled={isRunning}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0052FF] hover:bg-[#0043D1] disabled:opacity-60 text-white text-sm font-semibold transition-colors shrink-0"
          >
            <Play className="w-4 h-4" />
            <span>{isRunning ? 'Running Cycle...' : 'Run 9-Agent Cycle'}</span>
          </button>
        </div>

        {lastRun && (
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#1E293B]">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span>
                <strong className="text-slate-900 dark:text-white">Run:</strong> {lastRun.blackboard.runId}
              </span>
              <span>
                <strong className="text-slate-900 dark:text-white">Steps:</strong> {lastRun.blackboard.stepCount}/
                {lastRun.blackboard.maxSteps}
              </span>
              <span>
                <strong className="text-slate-900 dark:text-white">New Discoveries:</strong>{' '}
                {lastRun.discoveriesAdded} / {lastRun.discoveriesScanned} scanned
              </span>
              <span>
                <strong className="text-slate-900 dark:text-white">Auto-Investigations:</strong>{' '}
                {lastRun.investigationsCreated.length}
              </span>
              <span>
                <strong className="text-slate-900 dark:text-white">Revisions:</strong> {lastRun.revisionsAdded}
              </span>
              <span>
                <strong className="text-slate-900 dark:text-white">Duration:</strong> {lastRun.totalDurationMs}ms
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {lastRun.agentReports.map((rep) => (
                <div
                  key={rep.agent}
                  className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900 dark:text-white">{rep.agent}</span>
                    <span
                      className={`text-[10px] font-bold uppercase ${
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
                </div>
              ))}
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

          {discoveries.length === 0 ? (
            <div className="text-xs text-slate-500 py-10 text-center">
              Click &ldquo;Run 9-Agent Cycle&rdquo; above to scan live feeds, deduplicate entities, and classify new discoveries.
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
            {investigations.length > 0 && (
              <select
                value={activeInv?.id || ''}
                onChange={(e) => setSelectedInvId(e.target.value)}
                className="max-w-[240px] px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white truncate"
              >
                {investigations.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {!activeInv ? (
            <div className="text-xs text-slate-500 py-10 text-center">
              Select any discovery and click &ldquo;Investigate&rdquo; (or run the 9-Agent Cycle) to inspect the 10-step evidence trail.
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
