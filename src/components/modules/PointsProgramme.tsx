import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Award,
  CalendarCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  History,
  Info,
  Link2,
  LogIn,
  LogOut,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { DEFAULT_POINTS_TASKS } from '../../data/pointsDefaults';
import {
  bootstrapDefaultPointsProgram,
  checkIsFirebaseAdmin,
  ensureContributorAccount,
  fetchContributorPrivate,
  fetchLeaderboardProfiles,
  fetchPointsConfig,
  fetchPublicPointsTasks,
  fetchUserLedger,
  fetchUserSubmissions,
  getEffectiveWindowPoints,
  getUtcDayKey,
  signInWithGoogleForPoints,
  signOutFirebasePoints,
  submitDailyCheckIn,
  submitTaskEvidenceClaim,
  subscribeFirebaseAuth,
  updateContributorHandlesAndName,
} from '../../services/pointsService';
import type {
  ContributorPrivate,
  ContributorProfile,
  LeaderboardWindow,
  PointsConfig,
  PointsLedgerEntry,
  PointsPlatform,
  PointsSubmission,
  PointsTask,
} from '../../types/points';
import { formatTimeAgo } from '../../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../../utils/links';

interface PointsProgrammeProps {
  onOpenAdminPoints?: () => void;
}

type PointsTab = 'tasks' | 'submissions' | 'history' | 'leaderboard';
type PlatformFilter = 'All' | PointsPlatform;
type SubmissionFilter = 'all' | 'pending' | 'approved' | 'rejected' | 'flagged';

function getTierStyles(tier: ContributorProfile['rankTier']) {
  switch (tier) {
    case 'Vanguard':
      return 'text-amber-600 dark:text-[#F59E0B]';
    case 'Strategist':
      return 'text-[#8B5CF6] dark:text-[#A78BFA]';
    case 'Researcher':
      return 'text-[#0052FF] dark:text-[#38BDF8]';
    case 'Analyst':
      return 'text-emerald-600 dark:text-[#10B981]';
    default:
      return 'text-slate-600 dark:text-slate-300';
  }
}

function getNextTierInfo(points: number): { nextLabel: string; remaining: number; pct: number } {
  if (points >= 150) return { nextLabel: 'Max Tier (Vanguard)', remaining: 0, pct: 100 };
  if (points >= 75) {
    return {
      nextLabel: 'Vanguard (150 pts)',
      remaining: 150 - points,
      pct: Math.round(((points - 75) / 75) * 100),
    };
  }
  if (points >= 30) {
    return {
      nextLabel: 'Strategist (75 pts)',
      remaining: 75 - points,
      pct: Math.round(((points - 30) / 45) * 100),
    };
  }
  if (points >= 10) {
    return {
      nextLabel: 'Researcher (30 pts)',
      remaining: 30 - points,
      pct: Math.round(((points - 10) / 20) * 100),
    };
  }
  return {
    nextLabel: 'Analyst (10 pts)',
    remaining: Math.max(0, 10 - points),
    pct: Math.round((points / 10) * 100),
  };
}

function formatPlatformLabel(p: PointsPlatform): string {
  if (p === 'X') return 'X (@QryntexHQ)';
  if (p === 'Research') return 'Research & Contributions';
  if (p === 'System') return 'Daily Check-In';
  return p;
}

export const PointsProgramme: React.FC<PointsProgrammeProps> = ({
  onOpenAdminPoints,
}) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [config, setConfig] = useState<PointsConfig | null>(null);
  const [tasks, setTasks] = useState<PointsTask[]>([]);
  const [profile, setProfile] = useState<ContributorProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<ContributorPrivate | null>(null);
  const [submissions, setSubmissions] = useState<PointsSubmission[]>([]);
  const [ledger, setLedger] = useState<PointsLedgerEntry[]>([]);
  const [leaderboard, setLeaderboard] = useState<ContributorProfile[]>([]);
  const [leaderboardWindow, setLeaderboardWindow] = useState<LeaderboardWindow>('all-time');

  const [activeTab, setActiveTab] = useState<PointsTab>('tasks');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('All');
  const [submissionFilter, setSubmissionFilter] = useState<SubmissionFilter>('all');

  const [loading, setLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);

  // Task claim modal
  const [claimingTask, setClaimingTask] = useState<PointsTask | null>(null);
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [evidenceNotes, setEvidenceNotes] = useState('');

  // Profile editor modal
  const [editingProfile, setEditingProfile] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editXHandle, setEditXHandle] = useState('');
  const [editLinkedinUrl, setEditLinkedinUrl] = useState('');
  const [editTelegramHandle, setEditTelegramHandle] = useState('');

  // Inspect public contributor profile
  const [inspectedContributor, setInspectedContributor] =
    useState<ContributorProfile | null>(null);

  useEffect(() => {
    const unsub = subscribeFirebaseAuth((u) => {
      setFirebaseUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadAllData = useCallback(
    async (currentUser: User | null, win: LeaderboardWindow) => {
      setLoading(true);
      try {
        const [cfg, liveTasks, board] = await Promise.all([
          fetchPointsConfig().catch(() => null),
          fetchPublicPointsTasks().catch(() => []),
          fetchLeaderboardProfiles(win).catch(() => []),
        ]);
        setConfig(cfg);
        setTasks(liveTasks);
        setLeaderboard(board);

        if (currentUser) {
          const [prof, priv, subs, ledg, adminFlag] = await Promise.all([
            ensureContributorAccount(currentUser),
            fetchContributorPrivate(currentUser.uid).catch(() => null),
            fetchUserSubmissions(currentUser.uid).catch(() => []),
            fetchUserLedger(currentUser.uid).catch(() => []),
            checkIsFirebaseAdmin(currentUser).catch(() => false),
          ]);
          setProfile(prof);
          setPrivateInfo(priv);
          setSubmissions(subs);
          setLedger(ledg);
          setIsAdmin(adminFlag);
          setEditDisplayName(prof.displayName);
          setEditXHandle(priv?.xHandle || '');
          setEditLinkedinUrl(priv?.linkedinUrl || '');
          setEditTelegramHandle(priv?.telegramHandle || '');
        } else {
          setProfile(null);
          setPrivateInfo(null);
          setSubmissions([]);
          setLedger([]);
          setIsAdmin(false);
        }
      } catch (err) {
        setStatusBanner({
          type: 'err',
          text: err instanceof Error ? err.message : 'Unable to load Points Programme data.',
        });
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!authReady) return;
    void loadAllData(firebaseUser, leaderboardWindow);
  }, [authReady, firebaseUser, leaderboardWindow, loadAllData]);

  const effectiveTasks = useMemo(
    () => (tasks.length > 0 ? tasks : DEFAULT_POINTS_TASKS),
    [tasks]
  );
  const isTasksSeeded = tasks.length > 0;

  const dailyCheckInTask = useMemo(
    () => effectiveTasks.find((t) => t.taskId === 'task-daily-checkin') || DEFAULT_POINTS_TASKS[0],
    [effectiveTasks]
  );

  const todayUtcKey = getUtcDayKey();
  const checkedInToday = Boolean(profile && profile.lastCheckInDate === todayUtcKey);

  const userTaskStateMap = useMemo(() => {
    const map = new Map<
      string,
      { status: 'pending' | 'approved' | 'rejected' | 'available'; note?: string }
    >();
    const nowMs = Date.now();
    for (const task of effectiveTasks) {
      const matching = submissions.filter((s) => s.taskId === task.taskId);
      if (task.cooldownHours === 0) {
        const approved = matching.find((s) => s.status === 'approved');
        if (approved) {
          map.set(task.taskId, { status: 'approved', note: 'Completed' });
          continue;
        }
        const pending = matching.find((s) => s.status === 'pending');
        if (pending) {
          map.set(task.taskId, { status: 'pending', note: 'Awaiting verification' });
          continue;
        }
        const rejected = matching.find((s) => s.status === 'rejected');
        if (rejected) {
          map.set(task.taskId, { status: 'rejected', note: 'Retry permitted' });
          continue;
        }
        map.set(task.taskId, { status: 'available' });
      } else {
        const windowMs = task.cooldownHours * 3600 * 1000;
        const activeClaim = matching.find((s) => {
          if (s.status === 'rejected') return false;
          const elapsed = nowMs - Date.parse(s.createdAtIso);
          return Number.isFinite(elapsed) && elapsed < windowMs;
        });
        if (activeClaim) {
          map.set(task.taskId, {
            status: activeClaim.status === 'approved' ? 'approved' : 'pending',
            note: activeClaim.status === 'approved' ? 'Claimed this window' : 'Pending review',
          });
        } else {
          map.set(task.taskId, { status: 'available' });
        }
      }
    }
    return map;
  }, [effectiveTasks, submissions]);

  const availableTaskCount = useMemo(() => {
    return effectiveTasks.filter((t) => {
      if (!t.enabled) return false;
      if (t.taskId === 'task-daily-checkin') return !checkedInToday;
      const st = userTaskStateMap.get(t.taskId);
      return !st || st.status === 'available' || st.status === 'rejected';
    }).length;
  }, [effectiveTasks, checkedInToday, userTaskStateMap]);

  const approvedCount = useMemo(
    () => submissions.filter((s) => s.status === 'approved').length,
    [submissions]
  );
  const rejectedCount = useMemo(
    () => submissions.filter((s) => s.status === 'rejected').length,
    [submissions]
  );
  const pendingCount = useMemo(
    () => submissions.filter((s) => s.status === 'pending').length,
    [submissions]
  );

  const myLeaderboardRank = useMemo(() => {
    if (!profile) return null;
    const idx = leaderboard.findIndex((c) => c.uid === profile.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [leaderboard, profile]);

  const filteredTasks = useMemo(() => {
    return effectiveTasks.filter((t) => {
      if (t.taskId === 'task-daily-checkin') return false;
      if (platformFilter !== 'All' && t.platform !== platformFilter) return false;
      return true;
    });
  }, [effectiveTasks, platformFilter]);

  const filteredSubmissions = useMemo(() => {
    return submissions.filter((s) => {
      if (submissionFilter === 'flagged') return s.flagged;
      if (submissionFilter !== 'all' && s.status !== submissionFilter) return false;
      return true;
    });
  }, [submissions, submissionFilter]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setStatusBanner(null);
    try {
      await signInWithGoogleForPoints();
      setStatusBanner({
        type: 'ok',
        text: 'Signed in with Google. Your verified Points profile is ready.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutFirebasePoints();
    setStatusBanner({ type: 'ok', text: 'Signed out of Points Programme.' });
  };

  const handleBootstrapAdmin = async () => {
    if (!firebaseUser || !isAdmin) return;
    setActionBusy(true);
    try {
      const added = await bootstrapDefaultPointsProgram(
        firebaseUser.email || firebaseUser.uid
      );
      await loadAllData(firebaseUser, leaderboardWindow);
      setStatusBanner({
        type: 'ok',
        text:
          added > 0
            ? `Initialized ${added} Points tasks in Firestore.`
            : 'All default Points tasks are already active in Firestore.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to initialize tasks.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleDailyCheckIn = async () => {
    if (!firebaseUser) {
      setStatusBanner({ type: 'warn', text: 'Sign in with Google to claim Daily Check-In points.' });
      return;
    }
    setActionBusy(true);
    setStatusBanner(null);
    try {
      const res = await submitDailyCheckIn(firebaseUser.uid);
      await loadAllData(firebaseUser, leaderboardWindow);
      setStatusBanner({
        type: 'ok',
        text: `Daily check-in verified (+${res.pointsAwarded} pt). Current streak: ${res.streakDays} day(s).`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Daily check-in failed.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenClaimModal = (task: PointsTask) => {
    if (!firebaseUser) {
      setStatusBanner({ type: 'warn', text: 'Sign in with Google first to submit task proof.' });
      return;
    }
    if (!isTasksSeeded) {
      setStatusBanner({
        type: 'warn',
        text: 'Task registry is awaiting initialization by an administrator.',
      });
      return;
    }
    setClaimingTask(task);
    setEvidenceUrl('');
    setEvidenceNotes('');
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !claimingTask) return;
    setActionBusy(true);
    setStatusBanner(null);
    try {
      const res = await submitTaskEvidenceClaim({
        uid: firebaseUser.uid,
        profile,
        task: claimingTask,
        evidenceUrl,
        evidenceNotes,
        existingUserSubmissions: submissions,
      });
      setClaimingTask(null);
      await loadAllData(firebaseUser, leaderboardWindow);
      setStatusBanner({
        type: res.flagged ? 'warn' : 'ok',
        text: res.flagged
          ? `Submission recorded and queued for review (Flag notice: ${res.flagReason}).`
          : 'Evidence submitted for Admin Verification. Points are awarded once verified.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to submit evidence.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveProfileHandles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setActionBusy(true);
    try {
      await updateContributorHandlesAndName({
        uid: firebaseUser.uid,
        displayName: editDisplayName,
        email: privateInfo?.email || firebaseUser.email || '',
        xHandle: editXHandle,
        linkedinUrl: editLinkedinUrl,
        telegramHandle: editTelegramHandle,
      });
      setEditingProfile(false);
      await loadAllData(firebaseUser, leaderboardWindow);
      setStatusBanner({
        type: 'ok',
        text: 'Contributor display profile and private social handles saved.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save profile details.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const tierProgress = getNextTierInfo(profile?.totalPoints || 0);

  return (
    <div className="space-y-6">
      {/* Points Dashboard Hero */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Award className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8]" />
              <span className="text-xs font-semibold uppercase tracking-wider text-[#0052FF] dark:text-[#38BDF8]">
                Community &amp; Research Contributor Programme
              </span>
              {profile && (
                <>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className={`text-xs font-semibold ${getTierStyles(profile.rankTier)}`}>
                    {profile.rankTier} Tier
                  </span>
                  {myLeaderboardRank && (
                    <>
                      <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                      <span className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        Rank #{myLeaderboardRank}
                      </span>
                    </>
                  )}
                </>
              )}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              QRYNTEX Points &amp; Verification Dashboard
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              Earn verified contributor points by participating on QRYNTEX official channels
              (X <span className="font-mono">@QryntexHQ</span>, LinkedIn, Telegram) and submitting
              accurate crypto research, project profiles, and data corrections.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isAdmin && !isTasksSeeded && (
              <button
                type="button"
                onClick={handleBootstrapAdmin}
                disabled={actionBusy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#10B981] hover:bg-emerald-600 text-xs font-semibold text-white"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Initialize Tasks DB</span>
              </button>
            )}
            {isAdmin && onOpenAdminPoints && (
              <button
                type="button"
                onClick={onOpenAdminPoints}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-amber-300 dark:border-[#F59E0B]/40 bg-amber-50 dark:bg-[#F59E0B]/10 text-xs font-semibold text-amber-800 dark:text-[#F59E0B]"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Review Queue</span>
              </button>
            )}
            {firebaseUser ? (
              <>
                <button
                  type="button"
                  onClick={() => setEditingProfile(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] hover:border-[#0052FF] text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  <Settings className="w-3.5 h-3.5 text-[#0052FF] dark:text-[#38BDF8]" />
                  <span>{profile?.displayName || 'Contributor'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void loadAllData(firebaseUser, leaderboardWindow)}
                  disabled={loading}
                  aria-label="Refresh points data"
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] text-slate-600 dark:text-slate-300 hover:border-[#0052FF]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-500"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 disabled:opacity-60 text-xs font-semibold text-white"
              >
                <LogIn className="w-4 h-4" />
                <span>{authBusy ? 'Signing In...' : 'Sign In with Google'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Program Integrity / Anti-Spam Notice */}
        <div className="mt-4 p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
          <Info className="w-4 h-4 text-[#0052FF] dark:text-[#38BDF8] shrink-0 mt-0.5" />
          <p>
            {config?.programNotice ||
              'All engagement and research claims undergo verification before points enter your ledger. Spam, bot activity, repeated URLs, or misleading promotional posts are automatically flagged and rejected.'}
          </p>
        </div>

        {statusBanner && (
          <div
            className={`mt-3 p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
              statusBanner.type === 'ok'
                ? 'bg-emerald-50 dark:bg-[#10B981]/10 border-emerald-200 dark:border-[#10B981]/30 text-emerald-800 dark:text-emerald-300'
                : statusBanner.type === 'warn'
                ? 'bg-amber-50 dark:bg-[#F59E0B]/10 border-amber-200 dark:border-[#F59E0B]/30 text-amber-800 dark:text-amber-300'
                : 'bg-red-50 dark:bg-[#EF4444]/10 border-red-200 dark:border-[#EF4444]/30 text-red-700 dark:text-red-300'
            }`}
          >
            <span>{statusBanner.text}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              aria-label="Dismiss notice"
              className="p-0.5 opacity-75 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* KPI Metrics Strip */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Points
            </div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
              {profile ? profile.totalPoints : 0}
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1E293B] overflow-hidden">
              <div
                className="h-full bg-[#0052FF] dark:bg-[#38BDF8]"
                style={{ width: `${tierProgress.pct}%` }}
              />
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
              Next: {tierProgress.nextLabel}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Available Tasks
            </div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {availableTaskCount}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Of {effectiveTasks.filter((t) => t.enabled).length} active
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Completed Tasks
            </div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#10B981]">
              {profile ? profile.completedCount : 0}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Streak: {profile?.streakDays || 0}d
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pending Review
            </div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-[#F59E0B]">
              {firebaseUser ? pendingCount : 0}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Awaiting verification
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
            <div className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Approved / Rejected
            </div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              <span className="text-[#10B981]">{approvedCount}</span>
              <span className="text-slate-400 mx-1">/</span>
              <span className="text-red-500">{rejectedCount}</span>
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Audit decisions
            </div>
          </div>

          {/* Daily Check-In Quick Action Card */}
          <div className="p-3.5 rounded-lg bg-blue-50/70 dark:bg-[#0052FF]/10 border border-blue-200 dark:border-[#0052FF]/30 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-semibold text-[#0052FF] dark:text-[#38BDF8]">
              <span>Daily Check-In</span>
              <span className="font-mono">+{dailyCheckInTask.points} pt</span>
            </div>
            <button
              type="button"
              onClick={handleDailyCheckIn}
              disabled={actionBusy || checkedInToday || !isTasksSeeded}
              className={`mt-2 w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                checkedInToday
                  ? 'bg-emerald-600/20 text-emerald-700 dark:text-[#10B981] cursor-default'
                  : 'bg-[#0052FF] hover:bg-blue-600 disabled:opacity-50 text-white'
              }`}
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>
                {checkedInToday
                  ? 'Claimed Today'
                  : !isTasksSeeded
                  ? 'Awaiting Init'
                  : 'Check In (+1)'}
              </span>
            </button>
          </div>
        </div>

        {/* Contributor Rank Tier Roadmap & Community Snapshot */}
        {(() => {
          const currentPts = profile?.totalPoints || 0;
          const tiers: Array<{ name: ContributorProfile['rankTier']; min: number; maxLabel: string; accent: string }> = [
            { name: 'Explorer', min: 0, maxLabel: '0–9 pts', accent: 'text-slate-600 dark:text-slate-300' },
            { name: 'Analyst', min: 10, maxLabel: '10–29 pts', accent: 'text-emerald-600 dark:text-[#10B981]' },
            { name: 'Researcher', min: 30, maxLabel: '30–74 pts', accent: 'text-[#0052FF] dark:text-[#38BDF8]' },
            { name: 'Strategist', min: 75, maxLabel: '75–149 pts', accent: 'text-[#8B5CF6] dark:text-[#A78BFA]' },
            { name: 'Vanguard', min: 150, maxLabel: '150+ pts', accent: 'text-amber-600 dark:text-[#F59E0B]' },
          ];
          const activeTier = profile?.rankTier || 'Explorer';
          const totalPoolPts = leaderboard.reduce((sum, r) => sum + (r.totalPoints || 0), 0);
          const topScore = leaderboard.reduce((max, r) => Math.max(max, r.totalPoints || 0), 0);
          const enabledTasks = effectiveTasks.filter((t) => t.enabled).length;
          return (
            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-[#1E293B] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Rank Tier Roadmap
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {tierProgress.remaining > 0
                      ? `${tierProgress.remaining} pts to ${tierProgress.nextLabel}`
                      : 'Top contributor rank unlocked'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  <span>
                    Active Tasks: <strong className="text-slate-900 dark:text-white">{enabledTasks}</strong>
                  </span>
                  {leaderboard.length > 0 && (
                    <>
                      <span>
                        Ranked: <strong className="text-slate-900 dark:text-white">{leaderboard.length}</strong>
                      </span>
                      <span>
                        Top Score: <strong className="text-slate-900 dark:text-white">{topScore}</strong>
                      </span>
                      <span>
                        Pool Pts: <strong className="text-slate-900 dark:text-white">{totalPoolPts}</strong>
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {tiers.map((tier) => {
                  const isCurrent = activeTier === tier.name && Boolean(profile);
                  const isUnlocked = currentPts >= tier.min && Boolean(profile);
                  return (
                    <div
                      key={tier.name}
                      className={`px-3 py-2 rounded-lg border text-xs transition-colors ${
                        isCurrent
                          ? 'bg-[#0052FF]/10 dark:bg-[#38BDF8]/10 border-[#0052FF]/60 dark:border-[#38BDF8]/50'
                          : isUnlocked
                          ? 'bg-emerald-50/60 dark:bg-[#10B981]/10 border-emerald-200 dark:border-[#10B981]/30'
                          : 'bg-slate-50 dark:bg-[#070B12] border-slate-200 dark:border-[#1E293B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`font-semibold ${tier.accent}`}>{tier.name}</span>
                        {isCurrent && (
                          <span className="text-[10px] font-semibold text-[#0052FF] dark:text-[#38BDF8] uppercase">
                            You
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                        {tier.maxLabel}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </section>

      {/* Primary Section Tabs */}
      <nav
        aria-label="Points Programme sections"
        className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 dark:border-[#1E293B] pb-0.5"
      >
        {(
          [
            { id: 'tasks', label: 'Available Tasks', icon: Sparkles },
            {
              id: 'submissions',
              label: `My Submissions${submissions.length > 0 ? ` (${submissions.length})` : ''}`,
              icon: Clock,
            },
            { id: 'history', label: 'Points Ledger', icon: History },
            { id: 'leaderboard', label: 'Leaderboard & Ranks', icon: Trophy },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#0052FF] text-[#0052FF] dark:text-[#38BDF8]'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: TASKS */}
      {activeTab === 'tasks' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', 'X', 'LinkedIn', 'Telegram', 'Research'] as PlatformFilter[]).map((plat) => (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setPlatformFilter(plat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    platformFilter === plat
                      ? 'bg-[#0052FF] border-[#0052FF] text-white font-semibold'
                      : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-[#0052FF]'
                  }`}
                >
                  {plat === 'All' ? 'All Platforms' : formatPlatformLabel(plat)}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {filteredTasks.length} tasks listed
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredTasks.map((task) => {
              const state = userTaskStateMap.get(task.taskId);
              const isDisabled = !task.enabled;
              const blockedStatus =
                state?.status === 'approved' || state?.status === 'pending';
              return (
                <article
                  key={task.taskId}
                  className="p-5 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#0052FF] dark:text-[#38BDF8]">
                        {formatPlatformLabel(task.platform)}
                      </span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-[#10B981] tabular-nums">
                        +{task.points} {task.points === 1 ? 'pt' : 'pts'}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                      {task.title}
                    </h3>

                    <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed leading-relaxed">
                      {task.description}
                    </p>

                    <div className="pt-1 flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                      <span>{task.cooldownHours === 0 ? 'One-Time' : `Every ${task.cooldownHours}h`}</span>
                      <span aria-hidden="true">·</span>
                      <span>{task.requiresEvidence ? 'Proof Link Required' : 'Notes Verified'}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-[#1E293B] flex items-center justify-between gap-2">
                    {task.targetUrl ? (
                      <a
                        href={sanitizeExternalUrl(task.targetUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => openExternalUrl(e, task.targetUrl)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#0052FF] dark:hover:text-[#38BDF8]"
                      >
                        <span>Open Channel</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400 dark:text-slate-500">
                        In-Platform Action
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleOpenClaimModal(task)}
                      disabled={isDisabled || blockedStatus}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        isDisabled
                          ? 'bg-slate-200 dark:bg-[#1E293B] text-slate-500 cursor-not-allowed'
                          : state?.status === 'approved'
                          ? 'bg-emerald-50 dark:bg-[#10B981]/10 text-emerald-700 dark:text-[#10B981] cursor-default'
                          : state?.status === 'pending'
                          ? 'bg-amber-50 dark:bg-[#F59E0B]/10 text-amber-700 dark:text-[#F59E0B] cursor-default'
                          : 'bg-[#0052FF] hover:bg-blue-600 text-white'
                      }`}
                    >
                      {state?.status === 'approved' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Verified</span>
                        </>
                      ) : state?.status === 'pending' ? (
                        <>
                          <Clock className="w-3.5 h-3.5" />
                          <span>Pending Review</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>{isDisabled ? 'Paused' : 'Submit Proof'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 2: SUBMISSIONS & VERIFICATION STATUS */}
      {activeTab === 'submissions' && (
        <section className="space-y-4">
          {!firebaseUser ? (
            <div className="p-8 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Sign in with Google to track pending verification, approved points, and any rejection notes.
              </p>
              <button
                type="button"
                onClick={handleSignIn}
                className="px-4 py-2 rounded-lg bg-[#0052FF] text-white text-xs font-semibold"
              >
                Sign In with Google
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${submissions.length})` },
                    { id: 'pending', label: `Pending (${pendingCount})` },
                    { id: 'approved', label: `Approved (${approvedCount})` },
                    { id: 'rejected', label: `Rejected (${rejectedCount})` },
                    {
                      id: 'flagged',
                      label: `Flagged (${submissions.filter((s) => s.flagged).length})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSubmissionFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      submissionFilter === f.id
                        ? 'bg-[#0052FF] border-[#0052FF] text-white font-semibold'
                        : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredSubmissions.length === 0 ? (
                <div className="p-8 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-center text-xs text-slate-500 dark:text-slate-400">
                  No submissions found in this filter view.
                </div>
              ) : (
                <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] divide-y divide-slate-200 dark:divide-[#1E293B]">
                  {filteredSubmissions.map((sub) => (
                    <div key={sub.submissionId} className="p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {sub.taskTitle}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="text-[#0052FF] dark:text-[#38BDF8] font-medium">
                            {formatPlatformLabel(sub.platform)}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            {formatTimeAgo(sub.createdAtIso)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-xs font-semibold">
                          {sub.flagged && (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-[#F59E0B]">
                              <Flag className="w-3.5 h-3.5" />
                              <span>Flagged</span>
                            </span>
                          )}
                          {sub.status === 'approved' ? (
                            <span className="inline-flex items-center gap-1 text-[#10B981] font-mono">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approved (+{sub.pointsAwarded} pts)</span>
                            </span>
                          ) : sub.status === 'rejected' ? (
                            <span className="inline-flex items-center gap-1 text-red-600 dark:text-[#EF4444]">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rejected</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-[#F59E0B]">
                              <Clock className="w-3.5 h-3.5" />
                              <span>Pending Verification (+{sub.pointsRequested} est.)</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {sub.evidenceUrl && (
                        <div className="text-xs flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                          <Link2 className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                          <a
                            href={sanitizeExternalUrl(sub.evidenceUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => openExternalUrl(e, sub.evidenceUrl)}
                            className="text-[#0052FF] dark:text-[#38BDF8] hover:underline truncate"
                          >
                            {sub.evidenceUrl}
                          </a>
                        </div>
                      )}

                      {sub.evidenceNotes && (
                        <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {sub.evidenceNotes}
                        </p>
                      )}

                      {sub.flagReason && (
                        <div className="p-2 rounded bg-amber-50 dark:bg-[#F59E0B]/10 border border-amber-200 dark:border-[#F59E0B]/30 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Anti-abuse check: {sub.flagReason}</span>
                        </div>
                      )}

                      {sub.status === 'rejected' && sub.rejectionReason && (
                        <div className="p-2.5 rounded bg-red-50 dark:bg-[#EF4444]/10 border border-red-200 dark:border-[#EF4444]/30 text-xs text-red-700 dark:text-red-300">
                          <strong>Rejection Reason:</strong> {sub.rejectionReason}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* TAB 3: IMMUTABLE LEDGER HISTORY */}
      {activeTab === 'history' && (
        <section className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden">
          {!firebaseUser ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Sign in with Google to inspect your verified Points transaction ledger.
            </div>
          ) : ledger.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No verified point ledger entries recorded yet. Complete Daily Check-In or submit a task for approval.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] text-slate-500 dark:text-slate-400 uppercase tracking-wider text-xs">
                    <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                    <th className="py-2.5 px-4 font-semibold">Type</th>
                    <th className="py-2.5 px-4 font-semibold">Reason / Activity</th>
                    <th className="py-2.5 px-4 font-semibold">Verified By</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B]">
                  {ledger.map((row) => (
                    <tr key={row.entryId} className="hover:bg-slate-50 dark:hover:bg-[#0B101B]">
                      <td className="py-3.5 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatTimeAgo(row.createdAtIso)}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {row.entryType === 'daily_checkin'
                          ? 'Daily Check-In'
                          : row.entryType === 'task_approval'
                          ? 'Task Approval'
                          : 'Admin Adjustment'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200">
                        {row.reason}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-500 dark:text-slate-400">
                        {row.adjustedBy}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                          row.delta >= 0 ? 'text-[#10B981]' : 'text-red-500'
                        }`}
                      >
                        {row.delta >= 0 ? `+${row.delta}` : row.delta}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: COMMUNITY LEADERBOARD */}
      {activeTab === 'leaderboard' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekly', label: 'Weekly' },
                  { id: 'monthly', label: 'Monthly' },
                  { id: 'all-time', label: 'All-Time' },
                ] as const
              ).map((win) => (
                <button
                  key={win.id}
                  type="button"
                  onClick={() => setLeaderboardWindow(win.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    leaderboardWindow === win.id
                      ? 'bg-[#0052FF] border-[#0052FF] text-white'
                      : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {win.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Click any contributor row to view their verified profile
            </span>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden">
            {leaderboard.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No verified contributors ranked yet. Sign in and claim the first check-in!
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] text-slate-500 dark:text-slate-400 uppercase tracking-wider text-xs">
                      <th className="py-2.5 px-4 font-semibold">Rank</th>
                      <th className="py-2.5 px-4 font-semibold">Contributor</th>
                      <th className="py-2.5 px-4 font-semibold">Tier</th>
                      <th className="py-2.5 px-4 font-semibold text-right">
                        {leaderboardWindow === 'all-time'
                          ? 'Total Points'
                          : `${leaderboardWindow.charAt(0).toUpperCase() + leaderboardWindow.slice(1)} Pts`}
                      </th>
                      <th className="py-2.5 px-4 font-semibold text-right">All-Time Pts</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Tasks</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Streak</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B]">
                    {leaderboard.map((row, idx) => {
                      const periodPts = getEffectiveWindowPoints(row, leaderboardWindow);
                      const isMe = profile?.uid === row.uid;
                      return (
                        <tr
                          key={row.uid}
                          onClick={() => setInspectedContributor(row)}
                          className={`cursor-pointer transition-colors ${
                            isMe
                              ? 'bg-blue-50/60 dark:bg-[#0052FF]/10'
                              : 'hover:bg-slate-50 dark:hover:bg-[#0B101B]'
                          }`}
                        >
                          <td className="py-3 px-4 font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200">
                            #{idx + 1}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                            {row.displayName}
                            {isMe && (
                              <span className="ml-2 text-xs font-mono text-[#0052FF] dark:text-[#38BDF8]">
                                (You)
                              </span>
                            )}
                          </td>
                          <td className={`py-3 px-4 font-semibold ${getTierStyles(row.rankTier)}`}>
                            {row.rankTier}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#0052FF] dark:text-[#38BDF8]">
                            {periodPts}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {row.totalPoints}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {row.completedCount}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-600 dark:text-[#10B981]">
                            {row.streakDays}d
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TASK EVIDENCE MODAL */}
      {claimingTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setClaimingTask(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Submit Verification Proof
                </h2>
                <p className="text-xs text-[#0052FF] dark:text-[#38BDF8] font-medium">
                  {claimingTask.title} · +{claimingTask.points} pts upon approval
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClaimingTask(null)}
                aria-label="Close proof modal"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitClaim} className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 leading-relaxed">
                {claimingTask.evidenceHint || claimingTask.description}
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Evidence URL {claimingTask.requiresEvidence ? '(Required)' : '(Optional)'}
                </label>
                <input
                  type="text"
                  required={claimingTask.requiresEvidence}
                  value={evidenceUrl}
                  onChange={(e) => setEvidenceUrl(e.target.value)}
                  placeholder="https://x.com/..., https://linkedin.com/..., or https://t.me/..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Verification Context / Handle / Summary
                </label>
                <textarea
                  rows={3}
                  required
                  value={evidenceNotes}
                  onChange={(e) => setEvidenceNotes(e.target.value)}
                  placeholder="Include your @handle, summary of feedback/research, or relevant sources..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => setClaimingTask(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 disabled:opacity-60 text-white font-semibold"
                >
                  {actionBusy ? 'Submitting...' : 'Submit for Verification'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PROFILE & HANDLES MODAL */}
      {editingProfile && profile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingProfile(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <UserCheck className="w-4 h-4 text-[#0052FF]" />
                <span>Contributor Profile Settings</span>
              </div>
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfileHandles} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Public Leaderboard Name
                </label>
                <input
                  type="text"
                  required
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  X Handle (Private — Admins only for verification)
                </label>
                <input
                  type="text"
                  value={editXHandle}
                  onChange={(e) => setEditXHandle(e.target.value)}
                  placeholder="@yourhandle"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  LinkedIn Profile URL (Private)
                </label>
                <input
                  type="text"
                  value={editLinkedinUrl}
                  onChange={(e) => setEditLinkedinUrl(e.target.value)}
                  placeholder="https://www.linkedin.com/in/..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Telegram Handle (Private)
                </label>
                <input
                  type="text"
                  value={editTelegramHandle}
                  onChange={(e) => setEditTelegramHandle(e.target.value)}
                  placeholder="@telegram_user"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-white font-semibold"
                >
                  Save Settings
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PUBLIC CONTRIBUTOR PROFILE DRAWER/MODAL */}
      {inspectedContributor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setInspectedContributor(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {inspectedContributor.displayName}
                </h2>
                <div className={`text-xs font-semibold ${getTierStyles(inspectedContributor.rankTier)}`}>
                  {inspectedContributor.rankTier} Tier Contributor
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedContributor(null)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-slate-500 dark:text-slate-400">All-Time Points</div>
                <div className="mt-1 text-lg font-bold font-mono text-[#0052FF] dark:text-[#38BDF8]">
                  {inspectedContributor.totalPoints}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-slate-500 dark:text-slate-400">Verified Tasks</div>
                <div className="mt-1 text-lg font-bold font-mono text-[#10B981]">
                  {inspectedContributor.completedCount}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-slate-500 dark:text-slate-400">Daily / Weekly</div>
                <div className="mt-1 text-sm font-bold font-mono text-slate-900 dark:text-white">
                  {getEffectiveWindowPoints(inspectedContributor, 'daily')} /{' '}
                  {getEffectiveWindowPoints(inspectedContributor, 'weekly')}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B]">
                <div className="text-slate-500 dark:text-slate-400">Monthly / Streak</div>
                <div className="mt-1 text-sm font-bold font-mono text-slate-900 dark:text-white">
                  {getEffectiveWindowPoints(inspectedContributor, 'monthly')} pts ·{' '}
                  {inspectedContributor.streakDays}d
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
