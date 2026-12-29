import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Bot,
  BrainCircuit,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FlaskConical,
  GitCompareArrows,
  Layers,
  MessageSquare,
  Network,
  Search,
  Send,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  ChainKey,
  ChainTvlItem,
  CoinMarketItem,
  CryptoNewsItem,
  DefiProtocol,
  DefiYieldPool,
  DexOverviewItem,
  FearGreedData,
  GlobalMarketStats,
  MasterConfig,
  ModuleId,
  ProjectProfile,
  StablecoinAsset,
  VcRaiseItem,
} from '../../types';
import {
  buildIntelligenceGraph,
  formatEntityReportMarkdown,
  getEntityNeighbours,
  searchIntelligenceGraph,
  type GraphEntityType,
  type IntelligenceNode,
} from '../../services/intelligenceGraph';
import { computeSignalEngine } from '../../services/signalEngine';
import {
  askIntelligenceAssistant,
  buildLiveAssistantContextSnapshot,
  compareTwoEntities,
  formatAssistantBriefMarkdown,
  loadAssistantHistory,
  loadSavedResearch,
  saveAssistantHistory,
  saveSavedResearch,
  STARTER_PROMPTS,
  type AssistantMessage,
  type AssistantResponsePayload,
  type SavedResearchReport,
} from '../../services/intelligenceAssistant';
import { getAnomalyEvents, getFailureQueue } from '../../services/healthRegistry';
import { getEntityRevisions, getMemoryStats } from '../../services/intelligenceMemory';
import { evaluateAlertRules } from '../../services/alertRules';
import { generateExecutiveBriefing } from '../../services/briefingGenerator';
import { IntelligenceDiscoveryPanel } from './IntelligenceDiscoveryPanel';
import { IntelligenceGraphCanvas } from './IntelligenceGraphCanvas';
import { IntelligenceScenarioLab } from './IntelligenceScenarioLab';
import { formatUsd } from '../../utils/format';
import { buildShareUrl, copyTextToClipboard } from '../../utils/share';

interface IntelligenceOSProps {
  config: MasterConfig;
  coins: CoinMarketItem[];
  protocols: DefiProtocol[];
  chainTvls: ChainTvlItem[];
  dexOverview: DexOverviewItem[];
  stablecoins: StablecoinAsset[];
  vcRaises: VcRaiseItem[];
  cryptoNews: CryptoNewsItem[];
  yields?: DefiYieldPool[];
  globalStats: GlobalMarketStats | null;
  fearGreed: FearGreedData | null;
  initialQuestion?: string | null;
  onClearInitialQuestion?: () => void;
  onSelectModule: (mod: ModuleId) => void;
  onSelectProject?: (proj: ProjectProfile) => void;
  onSelectChain?: (chain: ChainKey) => void;
}

type WorkspaceTab = 'assistant' | 'discovery' | 'graph' | 'signals' | 'scenarios' | 'desk';

const ENTITY_TYPE_OPTIONS: Array<{ value: GraphEntityType | 'all'; label: string }> = [
  { value: 'all', label: 'All Entities' },
  { value: 'project', label: 'Projects' },
  { value: 'chain', label: 'Chains' },
  { value: 'protocol', label: 'Protocols' },
  { value: 'token', label: 'Tokens' },
  { value: 'investor', label: 'VCs / Investors' },
  { value: 'funding_round', label: 'Funding Rounds' },
  { value: 'founder', label: 'Teams' },
  { value: 'exchange', label: 'DEXs / Venues' },
  { value: 'campaign', label: 'Campaigns' },
  { value: 'event', label: 'Events' },
  { value: 'news', label: 'News Links' },
];

function triggerDownload(filename: string, content: string, mime = 'text/markdown;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function confidenceTone(score: number): string {
  if (score >= 82) return 'text-emerald-600 dark:text-emerald-400';
  if (score >= 60) return 'text-amber-600 dark:text-amber-400';
  return 'text-red-600 dark:text-red-400';
}

function stageBorderTone(stage: string): string {
  if (stage === 'Accelerating') return 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300';
  if (stage === 'Building') return 'border-[#0052FF]/40 text-[#0052FF] dark:text-[#38BDF8]';
  if (stage === 'Established') return 'border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300';
  return 'border-amber-500/40 text-amber-700 dark:text-amber-300';
}

export const IntelligenceOS: React.FC<IntelligenceOSProps> = ({
  config,
  coins,
  protocols,
  chainTvls,
  dexOverview,
  stablecoins,
  vcRaises,
  cryptoNews,
  yields = [],
  globalStats,
  fearGreed,
  initialQuestion,
  onClearInitialQuestion,
  onSelectModule,
  onSelectProject,
}) => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('assistant');
  const [queryInput, setQueryInput] = useState('');
  const [messages, setMessages] = useState<AssistantMessage[]>(() => loadAssistantHistory());
  const [savedReports, setSavedReports] = useState<SavedResearchReport[]>(() => loadSavedResearch());
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [aiMode, setAiMode] = useState<'auto' | 'always'>('auto');
  const [liveAiLoading, setLiveAiLoading] = useState(false);
  const handledInitialQuestionRef = useRef<string | null>(null);

  // Graph Explorer state
  const [graphSearch, setGraphSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState<GraphEntityType | 'all'>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [graphViewMode, setGraphViewMode] = useState<'map' | 'list'>('map');

  // Compare state
  const [compareAId, setCompareAId] = useState<string>('');
  const [compareBId, setCompareBId] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [memoryTick, setMemoryTick] = useState(0);
  const [geminiByMsg, setGeminiByMsg] = useState<
    Record<
      string,
      {
        loading: boolean;
        error?: string;
        model?: string;
        synthesis?: {
          directAnswer: string;
          keyEvidencePoints: string[];
          analyticalInterpretation: string;
          missingOrConflictingData: string[];
          confidenceLabel: string;
        };
      }
    >
  >({});

  const memStats = useMemo(() => getMemoryStats(), [memoryTick]);
  const anomalies = useMemo(() => getAnomalyEvents(), [stablecoins, coins]);
  const failureQueue = useMemo(() => getFailureQueue(), [coins, protocols]);

  const graph = useMemo(
    () =>
      buildIntelligenceGraph({
        config,
        coins,
        protocols,
        chainTvls,
        dexOverview,
        stablecoins,
        vcRaises,
        cryptoNews,
        anomalies,
      }),
    [config, coins, protocols, chainTvls, dexOverview, stablecoins, vcRaises, cryptoNews, anomalies]
  );

  const signals = useMemo(
    () =>
      computeSignalEngine({
        config,
        coins,
        protocols,
        chainTvls,
        stablecoins,
        vcRaises,
        cryptoNews,
        globalStats,
        fearGreed,
        anomalies,
      }),
    [config, coins, protocols, chainTvls, stablecoins, vcRaises, cryptoNews, globalStats, fearGreed, anomalies]
  );

  const filteredNodes = useMemo(
    () => searchIntelligenceGraph(graph, graphSearch, entityFilter, 60),
    [graph, graphSearch, entityFilter]
  );

  const selectedNode: IntelligenceNode | null = useMemo(() => {
    if (selectedNodeId && graph.nodesById.has(selectedNodeId)) {
      return graph.nodesById.get(selectedNodeId) || null;
    }
    return filteredNodes[0] || graph.nodes[0] || null;
  }, [selectedNodeId, graph, filteredNodes]);

  const selectedNeighbours = useMemo(
    () => (selectedNode ? getEntityNeighbours(graph, selectedNode.id) : []),
    [graph, selectedNode]
  );

  const comparableNodes = useMemo(
    () =>
      graph.nodes.filter(
        (n) => n.type === 'chain' || n.type === 'project' || n.type === 'protocol' || n.type === 'token'
      ),
    [graph]
  );

  const compareNodeA = useMemo(() => {
    if (compareAId && graph.nodesById.has(compareAId)) return graph.nodesById.get(compareAId)!;
    return (
      comparableNodes.find((n) => n.name.toLowerCase() === 'ethereum') ||
      comparableNodes[0] ||
      null
    );
  }, [compareAId, graph, comparableNodes]);

  const compareNodeB = useMemo(() => {
    if (compareBId && graph.nodesById.has(compareBId)) return graph.nodesById.get(compareBId)!;
    return (
      comparableNodes.find((n) => n.name.toLowerCase() === 'solana' && n.id !== compareNodeA?.id) ||
      comparableNodes.find((n) => n.id !== compareNodeA?.id) ||
      null
    );
  }, [compareBId, graph, comparableNodes, compareNodeA]);

  const comparisonResult = useMemo(() => {
    if (!compareNodeA || !compareNodeB || compareNodeA.id === compareNodeB.id) return null;
    return compareTwoEntities(compareNodeA, compareNodeB, graph);
  }, [compareNodeA, compareNodeB, graph]);

  const reviewQueueNodes = useMemo(
    () =>
      graph.nodes
        .filter((n) => n.contradictions.length > 0 || n.missingFields.length >= 2)
        .sort((a, b) => b.contradictions.length - a.contradictions.length || b.missingFields.length - a.missingFields.length)
        .slice(0, 20),
    [graph]
  );

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const handleSaveReport = (report: Omit<SavedResearchReport, 'id' | 'createdAt'>) => {
    const item: SavedResearchReport = {
      ...report,
      id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...savedReports].slice(0, 60);
    setSavedReports(next);
    saveSavedResearch(next);
    setSelectedReportId(item.id);
    handleCopy(item.id, '');
    setCopiedId(`saved-${item.id}`);
    setTimeout(() => setCopiedId((prev) => (prev === `saved-${item.id}` ? null : prev)), 2000);
  };

  const handleDeleteReport = (id: string) => {
    const next = savedReports.filter((r) => r.id !== id);
    setSavedReports(next);
    saveSavedResearch(next);
    if (selectedReportId === id) setSelectedReportId(null);
  };

  const askUniversalLiveAi = async (
    prompt: string,
    msgId: string,
    fallbackPayload: AssistantResponsePayload,
    ctxSnapshot: Record<string, unknown>
  ) => {
    setLiveAiLoading(true);
    try {
      const resp = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: prompt, liveContext: ctxSnapshot }),
      });
      const json = await resp.json();
      if (!resp.ok || json.status !== 'ok' || !json.answer) {
        return;
      }
      const ans = json.answer as {
        directAnswer?: string;
        verifiedFacts?: Array<{ text: string; sourceName?: string; url?: string }>;
        calculatedSignals?: string[];
        interpretation?: string;
        missingEvidence?: string[];
        confidenceScore?: number;
        suggestedFollowUps?: string[];
      };
      const upgraded: AssistantResponsePayload = {
        intentMatched: 'universal_live_ai',
        directAnswer: ans.directAnswer || fallbackPayload.directAnswer,
        verifiedFacts: Array.isArray(ans.verifiedFacts)
          ? ans.verifiedFacts.map((f) => ({
              text: f.text,
              citation:
                f.url && /^https?:\/\//i.test(f.url)
                  ? {
                      label: f.sourceName || 'Source',
                      url: f.url,
                      sourceName: f.sourceName || 'Source',
                      status: 'Source-Reported' as const,
                    }
                  : undefined,
            }))
          : fallbackPayload.verifiedFacts,
        calculatedSignals: Array.isArray(ans.calculatedSignals)
          ? ans.calculatedSignals
          : fallbackPayload.calculatedSignals,
        interpretation: ans.interpretation || fallbackPayload.interpretation,
        missingEvidence: Array.isArray(ans.missingEvidence)
          ? ans.missingEvidence
          : fallbackPayload.missingEvidence,
        confidenceScore:
          typeof ans.confidenceScore === 'number'
            ? Math.min(96, Math.max(40, Math.round(ans.confidenceScore)))
            : 82,
        dataCoverageLabel: `Live AI (${json.model || 'gemini-3.5-flash-lite'}) · Multi-source grounded`,
        suggestedFollowUps:
          Array.isArray(ans.suggestedFollowUps) && ans.suggestedFollowUps.length > 0
            ? ans.suggestedFollowUps.slice(0, 4)
            : STARTER_PROMPTS.slice(0, 3),
        referencedNodeIds: fallbackPayload.referencedNodeIds,
      };
      setMessages((prev) => {
        const updated = prev.map((m) =>
          m.id === msgId ? { ...m, text: upgraded.directAnswer, payload: upgraded } : m
        );
        saveAssistantHistory(updated);
        return updated;
      });
    } catch {
      // Keep honest deterministic payload on network failure
    } finally {
      setLiveAiLoading(false);
    }
  };

  const handleAsk = (textOverride?: string) => {
    const prompt = (textOverride ?? queryInput).trim();
    if (!prompt) return;
    const now = new Date().toISOString();
    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: prompt,
      createdAt: now,
    };
    const ctx = {
      graph,
      signals,
      anomalies,
      globalStats,
      fearGreed,
      vcRaises,
      coins,
      protocols,
      stablecoins,
      chainTvls,
      dexOverview,
      cryptoNews,
      yields,
      rwaAssets: config.rwaAssets,
    };
    const payload = askIntelligenceAssistant(prompt, ctx);
    const assistantMsgId = `a-${Date.now() + 1}`;
    const assistantMsg: AssistantMessage = {
      id: assistantMsgId,
      role: 'assistant',
      text: payload.directAnswer,
      createdAt: new Date().toISOString(),
      payload,
    };
    const next = [...messages, userMsg, assistantMsg].slice(-30);
    setMessages(next);
    saveAssistantHistory(next);
    setQueryInput('');

    if (aiMode === 'always' || payload.intentMatched === 'no_match_fallback') {
      void askUniversalLiveAi(
        prompt,
        assistantMsgId,
        payload,
        buildLiveAssistantContextSnapshot(ctx)
      );
    }
  };

  useEffect(() => {
    const q = initialQuestion?.trim();
    if (!q || handledInitialQuestionRef.current === q) return;
    if (coins.length === 0 && protocols.length === 0) return;
    handledInitialQuestionRef.current = q;
    setActiveTab('assistant');
    handleAsk(q);
    onClearInitialQuestion?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion, coins.length, protocols.length]);

  const handleClearHistory = () => {
    setMessages([]);
    saveAssistantHistory([]);
  };

  const jumpToGraphNode = (id: string) => {
    setSelectedNodeId(id);
    setActiveTab('graph');
  };

  const sendNodeToCompare = (id: string) => {
    if (!compareAId || compareAId === compareNodeA?.id) {
      setCompareBId(id);
    } else {
      setCompareAId(id);
    }
    setActiveTab('desk');
  };

  const handleSynthesizeWithGemini = async (
    msgId: string,
    question: string,
    evidenceBundle: unknown
  ) => {
    setGeminiByMsg((prev) => ({ ...prev, [msgId]: { loading: true } }));
    try {
      const resp = await fetch('/api/ai/investigate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, evidenceBundle }),
      });
      const json = await resp.json();
      if (!resp.ok || json.status !== 'ok') {
        setGeminiByMsg((prev) => ({
          ...prev,
          [msgId]: {
            loading: false,
            error: json?.message || `HTTP ${resp.status} error from synthesis endpoint.`,
          },
        }));
        return;
      }
      setGeminiByMsg((prev) => ({
        ...prev,
        [msgId]: {
          loading: false,
          model: json.model,
          synthesis: json.synthesis,
        },
      }));
    } catch (err) {
      setGeminiByMsg((prev) => ({
        ...prev,
        [msgId]: {
          loading: false,
          error: err instanceof Error ? err.message : 'Network error calling /api/ai/investigate.',
        },
      }));
    }
  };

  const activeSavedReport = savedReports.find((r) => r.id === selectedReportId) || savedReports[0] || null;
  const selectedRevisions = selectedNode ? getEntityRevisions(selectedNode.id, 10) : [];

  return (
    <div className="space-y-5">
      {/* Compact Command Header */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
              <BrainCircuit className="w-4 h-4" />
              <span>QRYNTEX 3.0 · Autonomous Intelligence Network</span>
            </div>
            <h1 className="mt-1 text-xl md:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Connected Discovery, Temporal Graph &amp; Research Workspace
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
              Uniting {config.sources.length} canonical sources across a 10-agent bounded blackboard, temporal entity graph, continuous local memory ({memStats.discoveriesCount} discoveries · {memStats.revisionsCount} revisions · {memStats.agentRunsCount} saved runs), multi-factor risk optimizer, scenario calibration, and server-side Gemini synthesis.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => {
                const triggered = evaluateAlertRules({
                  coins,
                  protocols,
                  stablecoins,
                  vcRaises,
                  globalStats,
                  fearGreed,
                });
                const brief = generateExecutiveBriefing({
                  config,
                  graph,
                  signals,
                  globalStats,
                  vcRaises,
                  anomalies,
                  triggeredAlerts: triggered,
                });
                triggerDownload(
                  `qryntex-executive-brief-${new Date().toISOString().slice(0, 10)}.md`,
                  brief.markdown
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172133] transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Daily Brief (.md)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const triggered = evaluateAlertRules({
                  coins,
                  protocols,
                  stablecoins,
                  vcRaises,
                  globalStats,
                  fearGreed,
                });
                const brief = generateExecutiveBriefing({
                  config,
                  graph,
                  signals,
                  globalStats,
                  vcRaises,
                  anomalies,
                  triggeredAlerts: triggered,
                });
                triggerDownload(
                  `qryntex-executive-brief-${new Date().toISOString().slice(0, 10)}.html`,
                  brief.html,
                  'text/html;charset=utf-8'
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#0052FF]/40 text-[#0052FF] dark:text-[#38BDF8] hover:bg-[#0052FF]/5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Brief (.html)</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectModule('company')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172133] transition-colors"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>54-Source Telemetry</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  `qryntex-graph-snapshot-${new Date().toISOString().slice(0, 10)}.json`,
                  JSON.stringify(
                    {
                      builtAt: graph.builtAt,
                      stats: graph.stats,
                      marketRegime: signals.marketRegime,
                      narratives: signals.narratives,
                      ecosystemMomentum: signals.ecosystemMomentum,
                    },
                    null,
                    2
                  ),
                  'application/json;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0052FF] hover:bg-[#0043D1] text-white transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Snapshot</span>
            </button>
          </div>
        </div>

        {/* High-Signal KPI Strip */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Indexed Entities</div>
            <div className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {graph.stats.totalNodes}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Graph Links</div>
            <div className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {graph.stats.totalEdges}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Avg Confidence</div>
            <div className={`mt-0.5 text-lg font-bold tabular-nums ${confidenceTone(graph.stats.avgConfidence)}`}>
              {graph.stats.avgConfidence}/100
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Market Regime</div>
            <div className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white truncate pt-1">
              {signals.marketRegime.regime}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Active Alerts</div>
            <div className="mt-0.5 text-lg font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {signals.alerts.length}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Review Flags</div>
            <div className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {graph.stats.nodesWithContradictions + failureQueue.length}
            </div>
          </div>
        </div>

        {/* Live Market Context Quick-Query Strip */}
        <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-[#1E293B] flex items-center gap-2 overflow-x-auto pb-0.5">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            Live Context:
          </span>
          {coins
            .filter((c) => ['btc', 'eth', 'sol'].includes(c.symbol.toLowerCase()))
            .slice(0, 3)
            .map((c) => {
              const chg = Number(c.price_change_percentage_24h) || 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setActiveTab('assistant');
                    setQueryInput(
                      `Analyze ${c.name} (${c.symbol.toUpperCase()}) at ${formatUsd(c.current_price)} (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}% 24h) with key catalysts, on-chain traction, and risks.`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors"
                >
                  <span className="font-bold text-slate-900 dark:text-white uppercase">
                    {c.symbol}
                  </span>
                  <span className="text-slate-700 dark:text-slate-300">
                    {formatUsd(c.current_price)}
                  </span>
                  <span
                    className={
                      chg >= 0
                        ? 'text-emerald-600 dark:text-[#10B981]'
                        : 'text-rose-600 dark:text-[#EF4444]'
                    }
                  >
                    {chg >= 0 ? '+' : ''}
                    {chg.toFixed(2)}%
                  </span>
                </button>
              );
            })}
          {globalStats && globalStats.totalMarketCapUsd > 0 && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('assistant');
                setQueryInput(
                  `Summarize the current crypto macro regime with global market cap at ${formatUsd(globalStats.totalMarketCapUsd, true)} and BTC dominance at ${globalStats.btcDominance.toFixed(1)}%.`
                );
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors"
            >
              <span className="text-slate-500 dark:text-slate-400">MCap</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {formatUsd(globalStats.totalMarketCapUsd, true)}
              </span>
            </button>
          )}
          {fearGreed && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('assistant');
                setQueryInput(
                  `Explain what the current Fear & Greed Index (${fearGreed.value} · ${fearGreed.classification}) suggests for positioning, risk management, and altcoin selectivity.`
                );
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors"
            >
              <span className="text-slate-500 dark:text-slate-400">F&amp;G</span>
              <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                {fearGreed.value} {fearGreed.classification}
              </span>
            </button>
          )}
          {stablecoins.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const total = stablecoins.reduce(
                  (s, x) => s + (Number.isFinite(x.circulatingUsd) ? x.circulatingUsd : 0),
                  0
                );
                setActiveTab('assistant');
                setQueryInput(
                  `Analyze stablecoin dry-powder liquidity (${formatUsd(total, true)} total across ${stablecoins.length} tracked stablecoins) and how it supports DeFi yields and spot markets.`
                );
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors"
            >
              <span className="text-slate-500 dark:text-slate-400">Stables</span>
              <span className="font-semibold text-emerald-600 dark:text-[#10B981]">
                {formatUsd(
                  stablecoins.reduce(
                    (s, x) => s + (Number.isFinite(x.circulatingUsd) ? x.circulatingUsd : 0),
                    0
                  ),
                  true
                )}
              </span>
            </button>
          )}
        </div>

        {/* Workspace Navigation Tabs */}
        <div className="mt-4 flex items-center gap-1 border-b border-slate-200 dark:border-[#1E293B] overflow-x-auto">
          {(
            [
              { id: 'assistant', label: 'Assistant', icon: MessageSquare },
              { id: 'discovery', label: `Discovery & Agents (${memStats.discoveriesCount})`, icon: Bot },
              { id: 'graph', label: `Temporal Graph (${graph.stats.totalNodes})`, icon: Network },
              { id: 'signals', label: 'Narratives & Signals', icon: TrendingUp },
              { id: 'scenarios', label: 'Scenario & Quality', icon: FlaskConical },
              { id: 'desk', label: `Research Desk (${savedReports.length})`, icon: FileText },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#0052FF] dark:border-[#38BDF8] text-[#0052FF] dark:text-[#38BDF8]'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: CONVERSATIONAL INTELLIGENCE ASSISTANT */}
      {activeTab === 'assistant' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] flex flex-col min-h-[540px]">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  QRYNTEX Evidence-First Universal Assistant
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Answers any crypto question over {coins.length} coins, {protocols.length} protocols, {yields.length} yields, {stablecoins.length} stablecoins, {cryptoNews.length} news &amp; {graph.stats.totalNodes} graph nodes.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAiMode((m) => (m === 'auto' ? 'always' : 'auto'))}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors ${
                    aiMode === 'always'
                      ? 'border-[#0052FF] bg-[#0052FF]/10 text-[#0052FF] dark:border-[#38BDF8] dark:text-[#38BDF8]'
                      : 'border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#172133]'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{aiMode === 'always' ? 'Mode: Always Live AI' : 'Mode: Auto (Instant + AI)'}</span>
                </button>
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="text-xs font-medium text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                  >
                    Clear History
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[620px]">
              {messages.length === 0 ? (
                <div className="py-8 space-y-4">
                  <div className="text-center max-w-lg mx-auto">
                    <Sparkles className="w-8 h-8 mx-auto text-[#0052FF] dark:text-[#38BDF8] mb-2" />
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Ask anything about live markets, DeFi yields, stablecoins, news, or crypto concepts
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      Instant live-data answers with source citations, plus automatic grounded AI analysis for any open-ended question.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2">
                    {STARTER_PROMPTS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => handleAsk(p)}
                        className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] hover:border-[#0052FF] dark:hover:border-[#38BDF8] transition-colors text-xs font-medium text-slate-800 dark:text-slate-200 flex items-start justify-between gap-2"
                      >
                        <span>{p}</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0 text-slate-400 mt-0.5" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#0052FF] text-white px-4 py-2.5 text-sm leading-relaxed">
                          {msg.text}
                        </div>
                      </div>
                    );
                  }
                  const p = msg.payload;
                  const prevUserQ = messages[idx - 1]?.role === 'user' ? messages[idx - 1].text : 'Research Query';
                  const md = p ? formatAssistantBriefMarkdown(prevUserQ, p) : msg.text;
                  return (
                    <div
                      key={msg.id}
                      className="rounded-2xl rounded-tl-sm border border-slate-200 dark:border-[#1E293B] bg-slate-50/80 dark:bg-[#0B1220] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900 dark:text-white">QRYNTEX Analysis</span>
                          {p && (
                            <>
                              <span className={`font-semibold ${confidenceTone(p.confidenceScore)}`}>
                                Confidence {p.confidenceScore}/100
                              </span>
                              <span className="text-slate-500 dark:text-slate-400">· {p.dataCoverageLabel}</span>
                            </>
                          )}
                        </div>
                        {p && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, md)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#172133]"
                            >
                              {copiedId === msg.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                              <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSaveReport({
                                  title: prevUserQ.slice(0, 72),
                                  kind: 'assistant_brief',
                                  markdown: md,
                                  summary: p.directAnswer.slice(0, 180),
                                  confidenceScore: p.confidenceScore,
                                  sourcesCount: p.verifiedFacts.length,
                                  entityIds: p.referencedNodeIds,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#172133]"
                            >
                              <Bookmark className="w-3 h-3" />
                              <span>Save</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const shareLink = buildShareUrl({
                                  module: 'intelligence',
                                  q: prevUserQ.slice(0, 180),
                                });
                                void copyTextToClipboard(shareLink).then((ok) => {
                                  if (ok) {
                                    setCopiedId(`share-${msg.id}`);
                                    setTimeout(
                                      () => setCopiedId((prev) => (prev === `share-${msg.id}` ? null : prev)),
                                      1800
                                    );
                                  }
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#172133]"
                            >
                              {copiedId === `share-${msg.id}` ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Share2 className="w-3 h-3" />
                              )}
                              <span>{copiedId === `share-${msg.id}` ? 'Link Copied' : 'Share'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                triggerDownload(`qryntex-brief-${msg.id}.md`, md)
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#172133]"
                            >
                              <Download className="w-3 h-3" />
                              <span>MD</span>
                            </button>
                            <button
                              type="button"
                              disabled={geminiByMsg[msg.id]?.loading || liveAiLoading}
                              onClick={() =>
                                void handleSynthesizeWithGemini(msg.id, prevUserQ, {
                                  directAnswer: p.directAnswer,
                                  verifiedFacts: p.verifiedFacts,
                                  calculatedSignals: p.calculatedSignals,
                                  missingEvidence: p.missingEvidence,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border border-[#0052FF]/40 text-[#0052FF] dark:text-[#38BDF8] hover:bg-[#0052FF]/5 disabled:opacity-50"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>
                                {geminiByMsg[msg.id]?.loading ? 'Synthesizing...' : 'Deep Synthesis'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>

                      <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                        {msg.text.replace(/\*\*/g, '')}
                      </p>

                      {p && p.verifiedFacts.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                            Verified / Source-Reported Facts
                          </div>
                          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                            {p.verifiedFacts.map((fact, fi) => (
                              <li key={fi} className="flex items-start justify-between gap-2 bg-white dark:bg-[#0F1623] border border-slate-200/70 dark:border-[#1E293B] rounded-lg px-3 py-2">
                                <span>{fact.text}</span>
                                {fact.citation && (
                                  <a
                                    href={fact.citation.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline shrink-0"
                                  >
                                    <span>{fact.citation.sourceName}</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {p && p.calculatedSignals.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
                            Calculated Signals & Context
                          </div>
                          <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                            {p.calculatedSignals.map((sig, si) => (
                              <li key={si}>{sig}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {p && (
                        <div className="rounded-lg border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] px-3 py-2.5 text-xs">
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            Analytical Interpretation (Synthesized):{' '}
                          </span>
                          <span className="text-slate-600 dark:text-slate-400">{p.interpretation}</span>
                        </div>
                      )}

                      {p && p.missingEvidence.length > 0 && (
                        <div className="rounded-lg border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">Missing Evidence / Limits: </span>
                            {p.missingEvidence.join(' · ')}
                          </div>
                        </div>
                      )}

                      {geminiByMsg[msg.id]?.error && (
                        <div className="rounded-lg border border-red-500/30 bg-red-50/70 dark:bg-red-950/20 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                          <strong>Gemini Synthesis Error:</strong> {geminiByMsg[msg.id].error}
                        </div>
                      )}

                      {geminiByMsg[msg.id]?.synthesis && (
                        <div className="rounded-xl border border-[#0052FF]/35 bg-[#0052FF]/5 dark:bg-[#38BDF8]/10 px-3.5 py-3 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#0052FF] dark:text-[#38BDF8] uppercase tracking-wider text-[11px]">
                              Server-Side Gemini Synthesis ({geminiByMsg[msg.id].model})
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-300">
                              {geminiByMsg[msg.id].synthesis!.confidenceLabel}
                            </span>
                          </div>
                          <p className="text-slate-900 dark:text-slate-100 leading-relaxed">
                            {geminiByMsg[msg.id].synthesis!.directAnswer}
                          </p>
                          {geminiByMsg[msg.id].synthesis!.keyEvidencePoints?.length > 0 && (
                            <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-200">
                              {geminiByMsg[msg.id].synthesis!.keyEvidencePoints.map((pt, i) => (
                                <li key={i}>{pt}</li>
                              ))}
                            </ul>
                          )}
                          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                            <strong>Interpretation:</strong>{' '}
                            {geminiByMsg[msg.id].synthesis!.analyticalInterpretation}
                          </p>
                          {geminiByMsg[msg.id].synthesis!.missingOrConflictingData?.length > 0 && (
                            <div className="text-[11px] text-amber-800 dark:text-amber-200">
                              <strong>Gaps / Conflicts:</strong>{' '}
                              {geminiByMsg[msg.id].synthesis!.missingOrConflictingData.join(' · ')}
                            </div>
                          )}
                        </div>
                      )}

                      {p && p.referencedNodeIds.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Inspect in Graph:
                          </span>
                          {p.referencedNodeIds.map((nid) => {
                            const node = graph.nodesById.get(nid);
                            if (!node) return null;
                            return (
                              <button
                                key={nid}
                                type="button"
                                onClick={() => jumpToGraphNode(nid)}
                                className="text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                              >
                                {node.name} →
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {p && p.suggestedFollowUps.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-200/70 dark:border-[#1E293B]">
                          {p.suggestedFollowUps.map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => handleAsk(f)}
                              className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#0052FF] dark:hover:text-[#38BDF8] transition-colors"
                            >
                              ↳ {f}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk();
              }}
              className="p-3.5 border-t border-slate-200 dark:border-[#1E293B] flex items-center gap-2"
            >
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Ask ANY crypto question — e.g. 'Best stablecoin yields today?', 'Why is BTC moving?', 'Compare ETH vs SOL'..."
                className="flex-1 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0052FF] dark:focus:border-[#38BDF8]"
              />
              <button
                type="submit"
                disabled={liveAiLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0052FF] hover:bg-[#0043D1] text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">{liveAiLoading ? 'Thinking...' : 'Ask'}</span>
              </button>
            </form>
          </div>

          {/* Right Context Rail */}
          <aside className="xl:col-span-4 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Active Market Regime</h3>
                <span className="text-xs font-bold text-[#0052FF] dark:text-[#38BDF8]">
                  {signals.marketRegime.compositeScore}/100
                </span>
              </div>
              <div className="text-base font-bold text-slate-900 dark:text-white">
                {signals.marketRegime.regime}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {signals.marketRegime.summary}
              </p>
              <div className="space-y-1.5 pt-1 border-t border-slate-200/70 dark:border-[#1E293B]">
                {signals.marketRegime.signals.slice(0, 4).map((s) => (
                  <div key={s.label} className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400">{s.label}</span>
                    <span
                      className={`font-semibold tabular-nums ${
                        s.contribution === 'positive'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : s.contribution === 'negative'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-900 dark:text-slate-200'
                      }`}
                    >
                      {s.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Top Emerging Narratives</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('signals')}
                  className="text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                >
                  View all
                </button>
              </div>
              <div className="space-y-2.5">
                {signals.narratives.slice(0, 4).map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{n.name}</span>
                      <span className="text-xs font-bold tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                        {n.score}/100
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {n.stage} · {n.independentSourceCount} source(s) · {n.newsMentions} news · {n.fundingRounds} raises
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-4 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Graph Integrity</h3>
              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                <div className="flex justify-between">
                  <span>Duplicates Merged</span>
                  <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                    {graph.stats.duplicatesMerged}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Nodes Missing Disclosures</span>
                  <span className="font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                    {graph.stats.nodesWithMissingEvidence}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Contradictory Records</span>
                  <span className="font-semibold text-red-600 dark:text-red-400 tabular-nums">
                    {graph.stats.nodesWithContradictions}
                  </span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* TAB: DISCOVERY & 10-AGENT COORDINATOR */}
      {activeTab === 'discovery' && (
        <IntelligenceDiscoveryPanel
          input={{
            config,
            coins,
            protocols,
            stablecoins,
            vcRaises,
            cryptoNews,
            anomalies,
            graph,
            signals,
          }}
          onMemoryUpdated={() => setMemoryTick((t) => t + 1)}
          onJumpToEntity={jumpToGraphNode}
          onOpenScenarios={() => setActiveTab('scenarios')}
        />
      )}

      {/* TAB: SCENARIO LAB, MULTI-FACTOR OPTIMIZER & QUALITY SELF-EVALUATION */}
      {activeTab === 'scenarios' && (
        <IntelligenceScenarioLab
          canonicalSourceTotal={config.sources.length}
          graph={graph}
          signals={signals}
          globalStats={globalStats}
          chainTvls={chainTvls}
          coins={coins}
          protocols={protocols}
          onMemoryUpdated={() => setMemoryTick((t) => t + 1)}
        />
      )}

      {/* TAB 2: UNIFIED ENTITY GRAPH EXPLORER */}
      {activeTab === 'graph' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Search & Node List */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={graphSearch}
                onChange={(e) => setGraphSearch(e.target.value)}
                placeholder="Search tokens, chains, VCs, protocols, news..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF] dark:focus:border-[#38BDF8]"
              />
            </div>

            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value as GraphEntityType | 'all')}
              className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
            >
              {ENTITY_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                  {opt.value !== 'all' ? ` (${graph.stats.byType[opt.value] || 0})` : ` (${graph.stats.totalNodes})`}
                </option>
              ))}
            </select>

            <div className="max-h-[580px] overflow-y-auto space-y-1.5 pr-1">
              {filteredNodes.length === 0 ? (
                <div className="text-sm text-slate-500 py-8 text-center">No matching entities found.</div>
              ) : (
                filteredNodes.map((n) => {
                  const isSel = selectedNode?.id === n.id;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => setSelectedNodeId(n.id)}
                      className={`w-full text-left rounded-xl border p-3 transition-colors ${
                        isSel
                          ? 'border-[#0052FF] dark:border-[#38BDF8] bg-[#0052FF]/5 dark:bg-[#38BDF8]/10'
                          : 'border-slate-200/80 dark:border-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#0B1220]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {n.name}
                            {n.symbol ? (
                              <span className="ml-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                                {n.symbol}
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                            {n.type.replace('_', ' ')} · {n.sector || n.freshnessLabel}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className={`text-xs font-bold tabular-nums ${confidenceTone(n.confidenceScore)}`}>
                            {n.confidenceScore}/100
                          </div>
                          {n.contradictions.length > 0 && (
                            <div className="text-[10px] font-semibold text-red-600 dark:text-red-400">Disputed</div>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Entity Inspector Pane */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-5">
            {!selectedNode ? (
              <div className="text-sm text-slate-500 py-16 text-center">
                Select an entity from the graph list to inspect relationships, evidence, and timelines.
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-slate-200 dark:border-[#1E293B] pb-4">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
                      {selectedNode.type.replace('_', ' ')} · {selectedNode.evidenceStatus}
                    </div>
                    <h2 className="mt-0.5 text-xl font-bold text-slate-900 dark:text-white">
                      {selectedNode.name}
                      {selectedNode.symbol ? (
                        <span className="ml-2 text-sm font-medium text-slate-500 dark:text-slate-400">
                          {selectedNode.symbol}
                        </span>
                      ) : null}
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {selectedNode.summary}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => sendNodeToCompare(selectedNode.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172133]"
                    >
                      <GitCompareArrows className="w-3.5 h-3.5" />
                      <span>Compare</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const md = formatEntityReportMarkdown(selectedNode, selectedNeighbours);
                        handleSaveReport({
                          title: `${selectedNode.name} Intelligence Profile`,
                          kind: 'entity_profile',
                          markdown: md,
                          summary: selectedNode.summary.slice(0, 180),
                          confidenceScore: selectedNode.confidenceScore,
                          sourcesCount: selectedNode.evidenceRefs.length,
                          entityIds: [selectedNode.id],
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172133]"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>Save</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          `qryntex-${selectedNode.id.replace(/:/g, '-')}.md`,
                          formatEntityReportMarkdown(selectedNode, selectedNeighbours)
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0052FF] hover:bg-[#0043D1] text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Report</span>
                    </button>
                    {selectedNode.projectRef && onSelectProject && (
                      <button
                        type="button"
                        onClick={() => onSelectProject(selectedNode.projectRef!)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#0052FF]/40 text-[#0052FF] dark:text-[#38BDF8]"
                      >
                        <span>Full Profile</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Key Metrics Grid */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Verified & Live Metrics
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3 py-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Confidence</div>
                      <div className={`text-sm font-bold tabular-nums ${confidenceTone(selectedNode.confidenceScore)}`}>
                        {selectedNode.confidenceScore}/100
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3 py-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Freshness</div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white pt-0.5">
                        {selectedNode.freshnessLabel}
                      </div>
                    </div>
                    {Object.entries(selectedNode.metrics)
                      .filter(([k]) => !/Usd$|change7d$|priceChange24h$/.test(k))
                      .slice(0, 7)
                      .map(([k, v]) => (
                        <div
                          key={k}
                          className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3 py-2"
                        >
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{k}</div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate pt-0.5">
                            {String(v)}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Contradictions & Missing Evidence */}
                {(selectedNode.contradictions.length > 0 || selectedNode.missingFields.length > 0) && (
                  <div className="space-y-2">
                    {selectedNode.contradictions.map((c, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-red-500/30 bg-red-50/70 dark:bg-red-950/20 p-3 text-xs text-red-800 dark:text-red-200 flex items-start gap-2"
                      >
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          <strong>Contradiction:</strong> {c}
                        </span>
                      </div>
                    ))}
                    {selectedNode.missingFields.length > 0 && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          <strong>Missing Disclosures:</strong> {selectedNode.missingFields.join(' · ')}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Graph Relationships (Interactive Visual Map + List Toggle) */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Connected Graph Entities ({selectedNeighbours.length})
                    </h3>
                    <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#1E293B] overflow-hidden text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setGraphViewMode('map')}
                        className={`px-2.5 py-1 transition-colors ${
                          graphViewMode === 'map'
                            ? 'bg-[#0052FF] text-white'
                            : 'bg-slate-50 dark:bg-[#0B1220] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Visual Map
                      </button>
                      <button
                        type="button"
                        onClick={() => setGraphViewMode('list')}
                        className={`px-2.5 py-1 transition-colors ${
                          graphViewMode === 'list'
                            ? 'bg-[#0052FF] text-white'
                            : 'bg-slate-50 dark:bg-[#0B1220] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        List
                      </button>
                    </div>
                  </div>
                  {selectedNeighbours.length === 0 ? (
                    <div className="text-xs text-slate-500">No linked entities resolved yet.</div>
                  ) : graphViewMode === 'map' ? (
                    <IntelligenceGraphCanvas
                      centerNode={selectedNode}
                      neighbours={selectedNeighbours}
                      onSelectNode={(nid) => setSelectedNodeId(nid)}
                    />
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedNeighbours.slice(0, 14).map((rel, idx) => (
                        <button
                          key={`${rel.edge.id}-${idx}`}
                          type="button"
                          onClick={() => setSelectedNodeId(rel.node.id)}
                          className="text-left rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] hover:border-[#0052FF] dark:hover:border-[#38BDF8] px-3 py-2 transition-colors flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {rel.direction === 'outgoing' ? '→' : '←'} {rel.edge.label}
                            </div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {rel.node.name}
                              <span className="ml-1.5 font-normal text-slate-500 capitalize">
                                ({rel.node.type.replace('_', ' ')})
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 truncate mt-0.5">
                              {rel.edge.validFrom ? `Since ${rel.edge.validFrom}` : ''}
                              {rel.edge.sourceName ? ` · ${rel.edge.sourceName}` : ''}
                              {rel.edge.verificationStatus ? ` · ${rel.edge.verificationStatus}` : ''}
                            </div>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Temporal Memory Revisions */}
                {selectedRevisions.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      Recorded Field Revisions ({selectedRevisions.length})
                    </h3>
                    <div className="space-y-1.5">
                      {selectedRevisions.map((rev) => (
                        <div
                          key={rev.id}
                          className="rounded-lg border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
                        >
                          <span>
                            <strong>{rev.field}:</strong>{' '}
                            <span className="line-through text-slate-400">{rev.previousValue}</span> →{' '}
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              {rev.newValue}
                            </span>
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(rev.observedAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Historical Timeline */}
                {selectedNode.timeline.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      Historical Change Timeline ({selectedNode.timeline.length})
                    </h3>
                    <div className="space-y-2 border-l-2 border-slate-200 dark:border-[#1E293B] pl-3.5">
                      {selectedNode.timeline.slice(0, 8).map((ev, i) => (
                        <div key={i} className="text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-500">{ev.date}</span>
                            <span className="font-bold text-slate-900 dark:text-white">{ev.label}</span>
                          </div>
                          <div className="text-slate-600 dark:text-slate-400">
                            {ev.detail}{' '}
                            {ev.sourceUrl && (
                              <a
                                href={ev.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                              >
                                [{ev.sourceLabel}]
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Primary Evidence Register */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Evidence Register ({selectedNode.evidenceRefs.length})
                  </h3>
                  <div className="space-y-1.5">
                    {selectedNode.evidenceRefs.length === 0 ? (
                      <div className="text-xs text-slate-500">No external source URLs attached.</div>
                    ) : (
                      selectedNode.evidenceRefs.map((ref, idx) => (
                        <a
                          key={idx}
                          href={ref.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 dark:border-[#1E293B] px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-[#0B1220] transition-colors"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-900 dark:text-white">{ref.label}</span>
                            <span className="ml-2 text-slate-500 dark:text-slate-400">
                              {ref.status} · {ref.observedAt}
                            </span>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8] shrink-0" />
                        </a>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: NARRATIVES, ECOSYSTEM MOMENTUM & SIGNAL ENGINE */}
      {activeTab === 'signals' && (
        <div className="space-y-5">
          {/* Explainable Market Regime Card */}
          <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
                  Transparent Market Regime Model
                </div>
                <h2 className="mt-0.5 text-xl font-bold text-slate-900 dark:text-white">
                  {signals.marketRegime.regime}{' '}
                  <span className="text-base font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    ({signals.marketRegime.compositeScore}/100)
                  </span>
                </h2>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                {signals.marketRegime.formulaNote}
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {signals.marketRegime.signals.map((sig) => (
                <div
                  key={sig.label}
                  className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3"
                >
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{sig.label}</div>
                  <div
                    className={`mt-1 text-sm font-bold tabular-nums ${
                      sig.contribution === 'positive'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : sig.contribution === 'negative'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {sig.value}
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">{sig.source}</div>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <strong>Limitations:</strong> {signals.marketRegime.limitations}
            </p>
          </section>

          {/* 8 Multi-Signal Narratives */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Multi-Signal Narrative Tracker
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Cross-references RSS wires, VC funding rounds, DefiLlama protocol TVL, campaigns, and token unlocks.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {signals.narratives.map((nar) => (
                <article
                  key={nar.id}
                  className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{nar.name}</h3>
                      <div className="mt-1 flex items-center gap-2 text-xs">
                        <span className={`px-2 py-0.5 rounded border font-semibold ${stageBorderTone(nar.stage)}`}>
                          {nar.stage}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {nar.independentSourceCount} independent source(s)
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xl font-bold tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                        {nar.score}
                      </div>
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">Score / 100</div>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#1E293B] overflow-hidden">
                    <div
                      className="h-full bg-[#0052FF] dark:bg-[#38BDF8] transition-all"
                      style={{ width: `${nar.score}%` }}
                    />
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {nar.whyTriggered}
                  </p>

                  <div className="grid grid-cols-4 gap-2 text-center pt-1 border-t border-slate-200/70 dark:border-[#1E293B]">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">{nar.newsMentions}</div>
                      <div className="text-[10px] text-slate-500">News</div>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">{nar.fundingRounds}</div>
                      <div className="text-[10px] text-slate-500">Raises</div>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">{nar.protocolCount}</div>
                      <div className="text-[10px] text-slate-500">Protocols</div>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                        {nar.confidenceScore}%
                      </div>
                      <div className="text-[10px] text-slate-500">Conf.</div>
                    </div>
                  </div>

                  {nar.supportingEvidence.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {nar.supportingEvidence.slice(0, 2).map((ev, i) => (
                        <a
                          key={i}
                          href={ev.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 text-[11px] text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                        >
                          <span className="truncate">{ev.label}</span>
                          <span className="shrink-0 text-slate-400">({ev.source})</span>
                        </a>
                      ))}
                    </div>
                  )}

                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {nar.limitations}
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Ecosystem Growth Scoreboard */}
          <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Ecosystem Growth Scoreboard
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Formula: TVL Depth (35) + 7d TVL Velocity (25) + Protocol &amp; Campaign Breadth (25) + Recent VC Rounds (15).
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-4 font-semibold">Chain</th>
                    <th className="py-2 px-3 font-semibold text-right">Score</th>
                    <th className="py-2 px-3 font-semibold text-right">TVL</th>
                    <th className="py-2 px-3 font-semibold text-right">7d Avg Δ</th>
                    <th className="py-2 px-3 font-semibold text-right">Protocols</th>
                    <th className="py-2 px-3 font-semibold text-right">Campaigns</th>
                    <th className="py-2 pl-3 font-semibold text-right">VC Rounds</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {signals.ecosystemMomentum.map((eco) => (
                    <tr key={eco.chain} className="hover:bg-slate-50 dark:hover:bg-[#0B1220]">
                      <td className="py-2.5 pr-4 font-bold text-slate-900 dark:text-white">{eco.chain}</td>
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                        {eco.score}/100
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {formatUsd(eco.tvlUsd, true)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-semibold tabular-nums ${
                          eco.avgChange7d >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {eco.avgChange7d >= 0 ? '+' : ''}
                        {eco.avgChange7d.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {eco.protocolCount}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {eco.activeCampaigns}
                      </td>
                      <td className="py-2.5 pl-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {eco.recentRounds}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Explainable Multi-Signal Alert Feed */}
          <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Explainable Signal Alert Feed
            </h2>
            <div className="space-y-2.5">
              {signals.alerts.map((al) => (
                <div
                  key={al.id}
                  className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3.5 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider ${
                          al.severity === 'high'
                            ? 'text-red-600 dark:text-red-400'
                            : al.severity === 'notable'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-[#0052FF] dark:text-[#38BDF8]'
                        }`}
                      >
                        {al.category}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{al.title}</span>
                    </div>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {al.confidenceScore}/100 conf · {al.independentSignalsCount} signal(s)
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{al.whyGenerated}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap gap-3">
                      {al.evidence.map((ev, i) =>
                        ev.url ? (
                          <a
                            key={i}
                            href={ev.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                          >
                            <span>{ev.label}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span key={i} className="text-[11px] text-slate-500">
                            {ev.label}
                          </span>
                        )
                      )}
                    </div>
                    <span className="text-[11px] italic text-slate-400">{al.disclaimer}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: RESEARCH DESK (COMPARE MATRIX + SAVED REPORTS + REVIEW QUEUE) */}
      {activeTab === 'desk' && (
        <div className="space-y-5">
          {/* Side-by-Side Comparison Matrix */}
          <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <GitCompareArrows className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
                  <span>Entity Comparison Matrix</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Compare any two projects, blockchains, protocols, or tokens across evidence, metrics, and shared graph links.
                </p>
              </div>
              {comparisonResult && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveReport({
                        title: `${comparisonResult.nodeA.name} vs ${comparisonResult.nodeB.name}`,
                        kind: 'comparison',
                        markdown: comparisonResult.markdown,
                        summary: comparisonResult.summary,
                        confidenceScore: Math.round(
                          (comparisonResult.nodeA.confidenceScore + comparisonResult.nodeB.confidenceScore) / 2
                        ),
                        sourcesCount:
                          comparisonResult.nodeA.evidenceRefs.length +
                          comparisonResult.nodeB.evidenceRefs.length,
                        entityIds: [comparisonResult.nodeA.id, comparisonResult.nodeB.id],
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#172133]"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Save Matrix</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        `qryntex-compare-${comparisonResult.nodeA.symbol || 'a'}-vs-${comparisonResult.nodeB.symbol || 'b'}.md`,
                        comparisonResult.markdown
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0052FF] hover:bg-[#0043D1] text-white"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export MD</span>
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={compareNodeA?.id || ''}
                onChange={(e) => setCompareAId(e.target.value)}
                className="px-3 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
              >
                {comparableNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name} ({n.type})
                  </option>
                ))}
              </select>
              <select
                value={compareNodeB?.id || ''}
                onChange={(e) => setCompareBId(e.target.value)}
                className="px-3 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-white"
              >
                {comparableNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name} ({n.type})
                  </option>
                ))}
              </select>
            </div>

            {comparisonResult && (
              <>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {comparisonResult.summary}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#1E293B] text-slate-500 dark:text-slate-400">
                        <th className="py-2 pr-4 font-semibold">Metric</th>
                        <th className="py-2 px-3 font-semibold text-slate-900 dark:text-white">
                          {comparisonResult.nodeA.name}
                        </th>
                        <th className="py-2 pl-3 font-semibold text-slate-900 dark:text-white">
                          {comparisonResult.nodeB.name}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                      {comparisonResult.rows.map((r) => (
                        <tr key={r.label}>
                          <td className="py-2 pr-4 font-medium text-slate-500 dark:text-slate-400">{r.label}</td>
                          <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">{r.valueA}</td>
                          <td className="py-2 pl-3 font-semibold text-slate-900 dark:text-slate-100">{r.valueB}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="rounded-xl border border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                  <strong>Evidence Gaps:</strong> {comparisonResult.gapsNote}
                </div>
              </>
            )}
          </section>

          {/* Saved Reports Library */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Saved Research Reports ({savedReports.length})
                </h2>
                {savedReports.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        `qryntex-saved-research-${new Date().toISOString().slice(0, 10)}.json`,
                        JSON.stringify(savedReports, null, 2),
                        'application/json;charset=utf-8'
                      )
                    }
                    className="text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                  >
                    Export JSON
                  </button>
                )}
              </div>
              {savedReports.length === 0 ? (
                <div className="text-xs text-slate-500 py-8 text-center">
                  No reports saved yet. Save briefs from the Intelligence Assistant, Entity Graph, or Compare Matrix.
                </div>
              ) : (
                <div className="space-y-2 max-h-[420px] overflow-y-auto">
                  {savedReports.map((rep) => (
                    <div
                      key={rep.id}
                      onClick={() => setSelectedReportId(rep.id)}
                      className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                        activeSavedReport?.id === rep.id
                          ? 'border-[#0052FF] dark:border-[#38BDF8] bg-[#0052FF]/5 dark:bg-[#38BDF8]/10'
                          : 'border-slate-200/80 dark:border-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#0B1220]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {rep.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {rep.kind.replace('_', ' ')} · {rep.confidenceScore}/100 conf ·{' '}
                            {new Date(rep.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteReport(rep.id);
                          }}
                          className="text-slate-400 hover:text-red-500 p-1"
                          aria-label="Delete report"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-3">
              {!activeSavedReport ? (
                <div className="text-xs text-slate-500 py-12 text-center">
                  Select a saved report to read or export.
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-[#1E293B] pb-3">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{activeSavedReport.title}</h3>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(activeSavedReport.id, activeSavedReport.markdown)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-200"
                      >
                        {copiedId === activeSavedReport.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>Copy</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerDownload(
                            `qryntex-${activeSavedReport.id}.md`,
                            activeSavedReport.markdown
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-[#0052FF] text-white"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>MD</span>
                      </button>
                    </div>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-300 leading-relaxed max-h-[380px] overflow-y-auto">
                    {activeSavedReport.markdown}
                  </pre>
                </>
              )}
            </div>
          </section>

          {/* Human Review Queue: Uncertain / Contradictory Claims + Retry Tasks */}
          <section className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-500" />
                  <span>Human Review Queue (Uncertain Claims &amp; Feed Retries)</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Records flagged for missing disclosures, cross-source contradictions, or temporary upstream fetch errors.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {reviewQueueNodes.length} entity flag(s) · {failureQueue.length} retry task(s)
              </span>
            </div>

            {reviewQueueNodes.length === 0 && failureQueue.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 py-4">
                <CheckCircle2 className="w-4 h-4" />
                <span>All indexed entities and ingestion tasks look clean right now.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {reviewQueueNodes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-slate-200/80 dark:border-[#1E293B] bg-slate-50/70 dark:bg-[#0B1220] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => jumpToGraphNode(n.id)}
                        className="text-xs font-bold text-[#0052FF] dark:text-[#38BDF8] hover:underline truncate"
                      >
                        {n.name} ({n.type})
                      </button>
                      <span className={`text-[11px] font-bold ${confidenceTone(n.confidenceScore)}`}>
                        {n.confidenceScore}/100
                      </span>
                    </div>
                    {n.contradictions.length > 0 && (
                      <div className="text-[11px] text-red-600 dark:text-red-400">
                        Contradiction: {n.contradictions[0]}
                      </div>
                    )}
                    {n.missingFields.length > 0 && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300">
                        Missing: {n.missingFields.join(' · ')}
                      </div>
                    )}
                  </div>
                ))}
                {failureQueue.map((task) => (
                  <div
                    key={task.sourceId}
                    className="rounded-xl border border-red-500/30 bg-red-50/50 dark:bg-red-950/20 p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900 dark:text-white">{task.sourceName}</span>
                      <span className="text-red-600 dark:text-red-400 font-semibold">
                        Attempt {task.attempts}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">{task.lastError}</div>
                    <div className="text-[10px] text-slate-500">
                      Next retry: {new Date(task.nextRetryAt).toLocaleTimeString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
