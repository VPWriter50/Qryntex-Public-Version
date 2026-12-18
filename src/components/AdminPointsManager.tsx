import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  Edit3,
  Flag,
  LogIn,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserX,
  X,
  XCircle,
} from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../services/firebase';
import {
  adminAdjustContributorPoints,
  adminReviewSubmission,
  adminToggleContributorSuspended,
  bootstrapDefaultPointsProgram,
  buildCsvReport,
  checkIsFirebaseAdmin,
  fetchAdminAllContributors,
  fetchAdminAllTasks,
  fetchAdminRecentLedger,
  fetchAdminSubmissionsQueue,
  saveAdminPointsTask,
  signInWithGoogleForPoints,
  subscribeFirebaseAuth,
  toggleAdminTaskEnabled,
} from '../services/pointsService';
import type {
  ContributorProfile,
  PointsActionType,
  PointsCategory,
  PointsLedgerEntry,
  PointsPlatform,
  PointsSubmission,
  PointsTask,
} from '../types/points';
import { formatTimeAgo } from '../utils/format';
import { openExternalUrl, sanitizeExternalUrl } from '../utils/links';

type AdminPointsSubTab = 'queue' | 'tasks' | 'contributors' | 'stats';
type QueueFilter = 'pending' | 'flagged' | 'approved' | 'rejected' | 'all';

const INPUT_CLS =
  'w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-300 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0052FF]';

function triggerDownload(filename: string, content: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const AdminPointsManager: React.FC = () => {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);

  const [subTab, setSubTab] = useState<AdminPointsSubTab>('queue');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('pending');
  const [searchTerm, setSearchTerm] = useState('');

  const [tasks, setTasks] = useState<PointsTask[]>([]);
  const [submissions, setSubmissions] = useState<PointsSubmission[]>([]);
  const [contributors, setContributors] = useState<ContributorProfile[]>([]);
  const [ledger, setLedger] = useState<PointsLedgerEntry[]>([]);

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Per-submission approval override & rejection prompt
  const [overridePointsMap, setOverridePointsMap] = useState<Record<string, string>>({});
  const [rejectingSub, setRejectingSub] = useState<PointsSubmission | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [flagOnReject, setFlagOnReject] = useState(false);

  // Task Editor state
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskIdInput, setTaskIdInput] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPlatform, setTaskPlatform] = useState<PointsPlatform>('X');
  const [taskCategory, setTaskCategory] = useState<PointsCategory>('Social Engagement');
  const [taskActionType, setTaskActionType] = useState<PointsActionType>('share');
  const [taskPoints, setTaskPoints] = useState('3');
  const [taskCooldown, setTaskCooldown] = useState('24');
  const [taskTargetUrl, setTaskTargetUrl] = useState('https://x.com/QryntexHQ');
  const [taskEvidenceHint, setTaskEvidenceHint] = useState('');
  const [taskRequiresEvidence, setTaskRequiresEvidence] = useState(true);
  const [taskEnabled, setTaskEnabled] = useState(true);
  const [taskSortOrder, setTaskSortOrder] = useState('50');

  // Manual Point Adjustment modal
  const [adjustingContributor, setAdjustingContributor] =
    useState<ContributorProfile | null>(null);
  const [adjustDelta, setAdjustDelta] = useState('5');
  const [adjustReason, setAdjustReason] = useState('');

  useEffect(() => {
    const unsub = subscribeFirebaseAuth((u) => {
      setFbUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadAdminData = useCallback(async (user: User | null) => {
    if (!user) {
      setIsFirebaseAdmin(false);
      return;
    }
    setLoading(true);
    try {
      const adminFlag = await checkIsFirebaseAdmin(user);
      setIsFirebaseAdmin(adminFlag);
      if (!adminFlag) {
        setLoading(false);
        return;
      }
      const [allTasks, queue, profs, ledg] = await Promise.all([
        fetchAdminAllTasks(),
        fetchAdminSubmissionsQueue(),
        fetchAdminAllContributors(),
        fetchAdminRecentLedger(),
      ]);
      setTasks(allTasks);
      setSubmissions(queue);
      setContributors(profs);
      setLedger(ledg);
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to load Firestore admin records.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    void loadAdminData(fbUser);
  }, [authReady, fbUser, loadAdminData]);

  const handleGoogleAdminSignIn = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await signInWithGoogleForPoints();
      setNotice({ ok: true, text: 'Google session verified for Firestore admin actions.' });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Google Sign-In failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSeedDefaults = async () => {
    if (!fbUser) return;
    setBusy(true);
    setNotice(null);
    try {
      const added = await bootstrapDefaultPointsProgram(fbUser.email || fbUser.uid);
      await loadAdminData(fbUser);
      setNotice({
        ok: true,
        text:
          added > 0
            ? `Seeded ${added} default social & research tasks into Firestore.`
            : 'All default tasks already exist in Firestore.',
      });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to initialize tasks.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApproveSubmission = async (sub: PointsSubmission) => {
    if (!fbUser) return;
    setBusy(true);
    setNotice(null);
    try {
      const rawOverride = overridePointsMap[sub.submissionId];
      const parsedOverride =
        rawOverride !== undefined && rawOverride.trim() !== ''
          ? Number(rawOverride)
          : undefined;
      await adminReviewSubmission({
        submission: sub,
        decision: 'approved',
        awardPointsOverride: parsedOverride,
        reviewerEmail: fbUser.email || fbUser.uid,
      });
      await loadAdminData(fbUser);
      setNotice({
        ok: true,
        text: `Approved "${sub.taskTitle}" for ${sub.authorName}. Points minted to ledger.`,
      });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Approval failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRejectSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbUser || !rejectingSub) return;
    setBusy(true);
    setNotice(null);
    try {
      await adminReviewSubmission({
        submission: rejectingSub,
        decision: 'rejected',
        rejectionReason,
        markFlagged: flagOnReject,
        flagReason: flagOnReject ? 'Flagged by Admin reviewer' : undefined,
        reviewerEmail: fbUser.email || fbUser.uid,
      });
      setRejectingSub(null);
      setRejectionReason('');
      setFlagOnReject(false);
      await loadAdminData(fbUser);
      setNotice({ ok: true, text: 'Submission rejected with recorded audit reason.' });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Rejection failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const startEditTask = (t: PointsTask) => {
    setEditingTaskId(t.taskId);
    setTaskIdInput(t.taskId);
    setTaskTitle(t.title);
    setTaskDesc(t.description);
    setTaskPlatform(t.platform);
    setTaskCategory(t.category);
    setTaskActionType(t.actionType);
    setTaskPoints(String(t.points));
    setTaskCooldown(String(t.cooldownHours));
    setTaskTargetUrl(t.targetUrl);
    setTaskEvidenceHint(t.evidenceHint);
    setTaskRequiresEvidence(t.requiresEvidence);
    setTaskEnabled(t.enabled);
    setTaskSortOrder(String(t.sortOrder));
  };

  const resetTaskForm = () => {
    setEditingTaskId(null);
    setTaskIdInput('');
    setTaskTitle('');
    setTaskDesc('');
    setTaskPlatform('X');
    setTaskCategory('Social Engagement');
    setTaskActionType('share');
    setTaskPoints('3');
    setTaskCooldown('24');
    setTaskTargetUrl('https://x.com/QryntexHQ');
    setTaskEvidenceHint('');
    setTaskRequiresEvidence(true);
    setTaskEnabled(true);
    setTaskSortOrder('50');
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbUser || !taskTitle.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const slug = (editingTaskId || taskIdInput || `task-${taskTitle}`)
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 96);

      await saveAdminPointsTask(
        {
          taskId: slug || `task-${Date.now()}`,
          title: taskTitle.trim().slice(0, 140),
          description: taskDesc.trim().slice(0, 600) || taskTitle.trim(),
          platform: taskPlatform,
          category: taskCategory,
          actionType: taskActionType,
          points: Math.max(0, Math.min(1000, Math.round(Number(taskPoints) || 0))),
          cooldownHours: Math.max(0, Math.min(8760, Math.round(Number(taskCooldown) || 0))),
          targetUrl: taskTargetUrl.trim().slice(0, 400),
          evidenceHint: taskEvidenceHint.trim().slice(0, 280),
          requiresEvidence: taskRequiresEvidence,
          enabled: taskEnabled,
          sortOrder: Math.max(0, Math.min(1000, Math.round(Number(taskSortOrder) || 50))),
        },
        !editingTaskId
      );
      resetTaskForm();
      await loadAdminData(fbUser);
      setNotice({ ok: true, text: `Task "${slug}" saved to Firestore.` });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to save task.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTask = async (task: PointsTask) => {
    if (!fbUser) return;
    setBusy(true);
    try {
      await toggleAdminTaskEnabled(task);
      await loadAdminData(fbUser);
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to toggle task status.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbUser || !adjustingContributor) return;
    setBusy(true);
    setNotice(null);
    try {
      await adminAdjustContributorPoints({
        contributor: adjustingContributor,
        delta: Math.round(Number(adjustDelta)),
        reason: adjustReason,
        adminEmail: fbUser.email || fbUser.uid,
      });
      setAdjustingContributor(null);
      setAdjustDelta('5');
      setAdjustReason('');
      await loadAdminData(fbUser);
      setNotice({
        ok: true,
        text: 'Manual point adjustment recorded atomically in contributor balance and ledger.',
      });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Adjustment failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSuspend = async (prof: ContributorProfile) => {
    if (!fbUser) return;
    setBusy(true);
    try {
      await adminToggleContributorSuspended(prof);
      await loadAdminData(fbUser);
      setNotice({
        ok: true,
        text: prof.suspended
          ? `Restored contributor ${prof.displayName}.`
          : `Suspended contributor ${prof.displayName} from leaderboard & claims.`,
      });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Suspend update failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const filteredSubmissions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return submissions.filter((s) => {
      if (queueFilter === 'flagged' && !s.flagged) return false;
      if (
        (queueFilter === 'pending' ||
          queueFilter === 'approved' ||
          queueFilter === 'rejected') &&
        s.status !== queueFilter
      ) {
        return false;
      }
      if (!q) return true;
      return `${s.authorName} ${s.taskTitle} ${s.platform} ${s.evidenceUrl} ${s.evidenceNotes} ${s.uid}`
        .toLowerCase()
        .includes(q);
    });
  }, [submissions, queueFilter, searchTerm]);

  const filteredContributors = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return contributors;
    return contributors.filter((c) =>
      `${c.displayName} ${c.uid} ${c.rankTier}`.toLowerCase().includes(q)
    );
  }, [contributors, searchTerm]);

  const stats = useMemo(() => {
    const pending = submissions.filter((s) => s.status === 'pending').length;
    const approved = submissions.filter((s) => s.status === 'approved').length;
    const rejected = submissions.filter((s) => s.status === 'rejected').length;
    const flagged = submissions.filter((s) => s.flagged).length;
    const totalDistributed = contributors.reduce((sum, c) => sum + c.totalPoints, 0);
    return {
      contributors: contributors.length,
      totalDistributed,
      pending,
      approved,
      rejected,
      flagged,
      activeTasks: tasks.filter((t) => t.enabled).length,
    };
  }, [submissions, contributors, tasks]);

  if (!fbUser || !isFirebaseAdmin) {
    return (
      <div className="p-6 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-4 max-w-xl">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <ShieldAlert className="w-4 h-4 text-[#F59E0B]" />
          <span>Firebase Verified Admin Required for Points Database</span>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Points rules, submission approvals, and ledger writes are protected in Cloud Firestore by{' '}
          <code className="text-slate-900 dark:text-white">firestore.rules</code>. Sign in with the
          authorized Google admin account (<span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span>)
          to manage tasks, verify claims, adjust points, and export audit reports.
        </p>
        {fbUser && !isFirebaseAdmin && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-[#EF4444]/10 border border-red-200 dark:border-[#EF4444]/30 text-xs text-red-700 dark:text-red-300">
            Signed in as <span className="font-mono">{fbUser.email}</span> — this Google account
            does not have Firestore admin authorization.
          </div>
        )}
        <button
          type="button"
          onClick={handleGoogleAdminSignIn}
          disabled={busy}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white"
        >
          <LogIn className="w-4 h-4" />
          <span>
            {busy
              ? 'Authenticating...'
              : fbUser
              ? 'Switch Google Admin Account'
              : 'Sign In with Admin Google Account'}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5 text-xs">
      {/* Firebase Session + Controls Bar */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#10B981]" />
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              Points &amp; Community Verification Console
            </span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Authenticated Admin: <span className="font-mono text-slate-800 dark:text-slate-200">{fbUser.email}</span>
            {' · '}
            Pending Queue: <strong className="text-amber-600 dark:text-[#F59E0B]">{stats.pending}</strong>
            {' · '}
            Active Tasks: <strong className="text-[#10B981]">{stats.activeTasks}/{tasks.length}</strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSeedDefaults}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Initialize / Sync Default Tasks</span>
          </button>
          <button
            type="button"
            onClick={() => void loadAdminData(fbUser)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] text-slate-700 dark:text-slate-200 font-medium"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh DB</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-lg border flex items-center justify-between gap-2 ${
            notice.ok
              ? 'bg-emerald-50 dark:bg-[#10B981]/10 border-emerald-200 dark:border-[#10B981]/30 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-[#EF4444]/10 border-red-200 dark:border-[#EF4444]/30 text-red-700 dark:text-red-300'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'queue', label: `Review Submissions (${stats.pending})`, icon: CheckCircle2 },
              { id: 'tasks', label: `Tasks & Values (${tasks.length})`, icon: Award },
              { id: 'contributors', label: `Contributors (${contributors.length})`, icon: UserCheck },
              { id: 'stats', label: 'Stats & CSV Reports', icon: BarChart3 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold border transition-colors ${
                  active
                    ? 'bg-[#0052FF] border-[#0052FF] text-white'
                    : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-700 dark:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {(subTab === 'queue' || subTab === 'contributors') && (
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search user, task, evidence URL..."
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
            />
          </div>
        )}
      </div>

      {/* SUB-TAB 1: REVIEW SUBMISSIONS */}
      {subTab === 'queue' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'pending', label: `Pending (${stats.pending})` },
                { id: 'flagged', label: `Flagged (${stats.flagged})` },
                { id: 'approved', label: `Approved (${stats.approved})` },
                { id: 'rejected', label: `Rejected (${stats.rejected})` },
                { id: 'all', label: `All (${submissions.length})` },
              ] as const
            ).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setQueueFilter(q.id)}
                className={`px-3 py-1.5 rounded-lg border font-medium ${
                  queueFilter === q.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="p-8 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] text-center text-slate-500">
              No submissions in this queue filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSubmissions.map((sub) => (
                <div
                  key={sub.submissionId}
                  className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {sub.authorName}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">({sub.uid.slice(0, 8)}…)</span>
                        <span className="text-[#0052FF] dark:text-[#38BDF8] font-semibold">
                          {sub.taskTitle}
                        </span>
                        <span className="font-mono text-slate-500">
                          {formatTimeAgo(sub.createdAtIso)}
                        </span>
                      </div>
                      {sub.evidenceUrl && (
                        <a
                          href={sanitizeExternalUrl(sub.evidenceUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => openExternalUrl(e, sub.evidenceUrl)}
                          className="inline-block text-[#0052FF] dark:text-[#38BDF8] hover:underline break-all"
                        >
                          {sub.evidenceUrl}
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-2 font-mono font-bold">
                      {sub.flagged && (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-[#F59E0B]">
                          <Flag className="w-3.5 h-3.5" />
                          <span>FLAGGED</span>
                        </span>
                      )}
                      <span
                        className={
                          sub.status === 'approved'
                            ? 'text-[#10B981]'
                            : sub.status === 'rejected'
                            ? 'text-red-500'
                            : 'text-amber-600 dark:text-[#F59E0B]'
                        }
                      >
                        {sub.status.toUpperCase()}
                      </span>
                    </div>
                  </div>

                  {sub.evidenceNotes && (
                    <p className="text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#070B12] p-2.5 rounded border border-slate-200 dark:border-[#1E293B]">
                      {sub.evidenceNotes}
                    </p>
                  )}

                  {sub.flagReason && (
                    <div className="p-2 rounded bg-amber-50 dark:bg-[#F59E0B]/10 border border-amber-200 dark:border-[#F59E0B]/30 text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{sub.flagReason}</span>
                    </div>
                  )}

                  {sub.rejectionReason && (
                    <div className="text-red-600 dark:text-red-300">
                      Rejection Reason: {sub.rejectionReason}
                    </div>
                  )}

                  {sub.status === 'pending' && (
                    <div className="pt-2 border-t border-slate-100 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <label className="text-slate-500 dark:text-slate-400">
                          Points to Award:
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          value={
                            overridePointsMap[sub.submissionId] ?? String(sub.pointsRequested)
                          }
                          onChange={(e) =>
                            setOverridePointsMap((prev) => ({
                              ...prev,
                              [sub.submissionId]: e.target.value,
                            }))
                          }
                          className="w-20 px-2 py-1 rounded bg-slate-50 dark:bg-[#070B12] border border-slate-300 dark:border-[#1E293B] font-mono text-slate-900 dark:text-white"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingSub(sub);
                            setRejectionReason('');
                            setFlagOnReject(sub.flagged);
                          }}
                          disabled={busy}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300 dark:border-[#EF4444]/40 text-red-600 dark:text-[#EF4444] font-semibold hover:bg-red-50 dark:hover:bg-[#EF4444]/10"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproveSubmission(sub)}
                          disabled={busy}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#10B981] hover:bg-emerald-600 text-black font-semibold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve &amp; Mint Points</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: TASKS & POINT VALUES */}
      {subTab === 'tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSaveTask}
            className="lg:col-span-5 p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] space-y-3 h-fit"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingTaskId ? `Edit Task: ${editingTaskId}` : 'Create New Points Task'}
              </h3>
              {editingTaskId && (
                <button
                  type="button"
                  onClick={resetTaskForm}
                  className="text-[#0052FF] dark:text-[#38BDF8] hover:underline"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            {!editingTaskId && (
              <div>
                <label className="block mb-1 text-slate-600 dark:text-slate-300">
                  Task ID Slug (optional)
                </label>
                <input
                  type="text"
                  value={taskIdInput}
                  onChange={(e) => setTaskIdInput(e.target.value)}
                  placeholder="e.g. task-x-thread-oct"
                  className={INPUT_CLS}
                />
              </div>
            )}

            <div>
              <label className="block mb-1 text-slate-600 dark:text-slate-300">Task Title</label>
              <input
                type="text"
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Share QRYNTEX Market Pulse Thread"
                className={INPUT_CLS}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block mb-1 text-slate-600 dark:text-slate-300">Platform</label>
                <select
                  value={taskPlatform}
                  onChange={(e) => setTaskPlatform(e.target.value as PointsPlatform)}
                  className={INPUT_CLS}
                >
                  <option value="X">X (@QryntexHQ)</option>
                  <option value="LinkedIn">LinkedIn</option>
                  <option value="Telegram">Telegram</option>
                  <option value="Research">Research</option>
                  <option value="System">System</option>
                </select>
              </div>
              <div>
                <label className="block mb-1 text-slate-600 dark:text-slate-300">Category</label>
                <select
                  value={taskCategory}
                  onChange={(e) => setTaskCategory(e.target.value as PointsCategory)}
                  className={INPUT_CLS}
                >
                  <option value="Social Engagement">Social Engagement</option>
                  <option value="Research & Contribution">Research &amp; Contribution</option>
                  <option value="Daily Check-In">Daily Check-In</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block mb-1 text-slate-600 dark:text-slate-300">Action Type</label>
                <select
                  value={taskActionType}
                  onChange={(e) => setTaskActionType(e.target.value as PointsActionType)}
                  className={INPUT_CLS}
                >
                  <option value="follow">follow</option>
                  <option value="like">like</option>
                  <option value="repost">repost</option>
                  <option value="comment">comment</option>
                  <option value="share">share</option>
                  <option value="join">join</option>
                  <option value="participate">participate</option>
                  <option value="checkin">checkin</option>
                  <option value="project_submission">project_submission</option>
                  <option value="verified_info">verified_info</option>
                  <option value="original_research">original_research</option>
                  <option value="bug_report">bug_report</option>
                  <option value="feedback">feedback</option>
                  <option value="improvement">improvement</option>
                </select>
              </div>
              <div>
                <label className="block mb-1 text-slate-600 dark:text-slate-300">Points</label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  required
                  value={taskPoints}
                  onChange={(e) => setTaskPoints(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block mb-1 text-slate-600 dark:text-slate-300">
                  Cooldown (hrs)
                </label>
                <input
                  type="number"
                  min={0}
                  max={8760}
                  required
                  value={taskCooldown}
                  onChange={(e) => setTaskCooldown(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div>
              <label className="block mb-1 text-slate-600 dark:text-slate-300">
                Channel / Target URL
              </label>
              <input
                type="text"
                value={taskTargetUrl}
                onChange={(e) => setTaskTargetUrl(e.target.value)}
                placeholder="https://x.com/QryntexHQ"
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className="block mb-1 text-slate-600 dark:text-slate-300">Description</label>
              <textarea
                rows={2}
                required
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className="block mb-1 text-slate-600 dark:text-slate-300">
                Evidence Instructions
              </label>
              <input
                type="text"
                value={taskEvidenceHint}
                onChange={(e) => setTaskEvidenceHint(e.target.value)}
                placeholder="Paste post URL or handle for verification"
                className={INPUT_CLS}
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={taskRequiresEvidence}
                  onChange={(e) => setTaskRequiresEvidence(e.target.checked)}
                />
                <span>Requires Evidence URL</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={taskEnabled}
                  onChange={(e) => setTaskEnabled(e.target.checked)}
                />
                <span>Task Enabled</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-white font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{editingTaskId ? 'Update Task' : 'Save Task to Firestore'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] divide-y divide-slate-200 dark:divide-[#1E293B] max-h-[620px] overflow-y-auto">
            {tasks.map((t) => (
              <div key={t.taskId} className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {t.title}
                    </span>
                    <span className="font-mono text-[#0052FF] dark:text-[#38BDF8] font-bold">
                      +{t.points} pts
                    </span>
                    <span
                      className={`font-mono ${
                        t.enabled ? 'text-[#10B981]' : 'text-slate-400'
                      }`}
                    >
                      {t.enabled ? 'ACTIVE' : 'DISABLED'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                    {t.taskId} · {t.platform} · {t.cooldownHours === 0 ? 'One-Time' : `${t.cooldownHours}h cooldown`}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditTask(t)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-[#1E293B] hover:border-[#0052FF] text-slate-600 dark:text-slate-300"
                    title="Edit task & points"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleTask(t)}
                    disabled={busy}
                    className={`px-2.5 py-1.5 rounded-lg border font-semibold ${
                      t.enabled
                        ? 'border-amber-300 dark:border-[#F59E0B]/40 text-amber-700 dark:text-[#F59E0B]'
                        : 'border-emerald-300 dark:border-[#10B981]/40 text-emerald-700 dark:text-[#10B981]'
                    }`}
                  >
                    {t.enabled ? 'Disable' : 'Enable'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: CONTRIBUTORS & MANUAL ADJUSTMENTS */}
      {subTab === 'contributors' && (
        <div className="rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] text-slate-500 uppercase text-[11px]">
                  <th className="py-2.5 px-4">Contributor</th>
                  <th className="py-2.5 px-4">Tier</th>
                  <th className="py-2.5 px-4 text-right">Points</th>
                  <th className="py-2.5 px-4 text-right">Approved / Flagged</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B]">
                {filteredContributors.map((c) => (
                  <tr key={c.uid}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {c.displayName}
                        {c.suspended && (
                          <span className="ml-2 text-red-500 font-mono text-[11px]">
                            (SUSPENDED)
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">{c.uid}</div>
                    </td>
                    <td className="py-3 px-4 font-medium">{c.rankTier}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#0052FF] dark:text-[#38BDF8]">
                      {c.totalPoints}
                    </td>
                    <td className="py-3 px-4 text-right font-mono">
                      <span className="text-[#10B981]">{c.completedCount}</span>
                      {' / '}
                      <span className={c.flaggedCount > 0 ? 'text-amber-500' : 'text-slate-400'}>
                        {c.flaggedCount}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustingContributor(c);
                          setAdjustDelta('5');
                          setAdjustReason('');
                        }}
                        className="px-2.5 py-1 rounded border border-[#0052FF]/40 text-[#0052FF] dark:text-[#38BDF8] font-semibold"
                      >
                        Adjust +/-
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleSuspend(c)}
                        disabled={busy}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-semibold ${
                          c.suspended
                            ? 'border-emerald-300 text-emerald-600'
                            : 'border-red-300 text-red-500'
                        }`}
                      >
                        <UserX className="w-3 h-3" />
                        <span>{c.suspended ? 'Restore' : 'Suspend'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: ENGAGEMENT STATS & EXPORTS */}
      {subTab === 'stats' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
              <div className="text-slate-500">Registered Contributors</div>
              <div className="mt-1 text-2xl font-bold font-mono text-slate-900 dark:text-white">
                {stats.contributors}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
              <div className="text-slate-500">Total Verified Points Minted</div>
              <div className="mt-1 text-2xl font-bold font-mono text-[#0052FF] dark:text-[#38BDF8]">
                {stats.totalDistributed}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
              <div className="text-slate-500">Approved / Pending / Rejected</div>
              <div className="mt-1 text-lg font-bold font-mono">
                <span className="text-[#10B981]">{stats.approved}</span> /{' '}
                <span className="text-amber-500">{stats.pending}</span> /{' '}
                <span className="text-red-500">{stats.rejected}</span>
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B]">
              <div className="text-slate-500">Flagged Claims</div>
              <div className="mt-1 text-2xl font-bold font-mono text-amber-500">
                {stats.flagged}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Export Points &amp; Audit Reports
              </h3>
              <p className="text-slate-500 dark:text-slate-400">
                Download live Firestore records for compliance, review audits, or community snapshots.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    `qryntex-submissions-${new Date().toISOString().slice(0, 10)}.csv`,
                    buildCsvReport(
                      submissions.map((s) => ({ ...s }))
                    )
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0052FF] text-white font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Submissions CSV</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    `qryntex-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
                    buildCsvReport(ledger.map((l) => ({ ...l })))
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1E293B] font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Ledger CSV</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    `qryntex-contributors-${new Date().toISOString().slice(0, 10)}.csv`,
                    buildCsvReport(contributors.map((c) => ({ ...c })))
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1E293B] font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Contributors CSV</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    `qryntex-points-full-${new Date().toISOString().slice(0, 10)}.json`,
                    JSON.stringify({ stats, tasks, contributors, submissions, ledger }, null, 2),
                    'application/json'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1E293B] font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Full JSON</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECTION MODAL */}
      {rejectingSub && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setRejectingSub(null)}
        >
          <form
            onSubmit={handleRejectSubmission}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Reject Submission · {rejectingSub.authorName}
              </h3>
              <button type="button" onClick={() => setRejectingSub(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-500">{rejectingSub.taskTitle}</p>
            <div>
              <label className="block mb-1 font-medium text-slate-700 dark:text-slate-300">
                Mandatory Rejection Reason (visible to contributor)
              </label>
              <textarea
                rows={3}
                required
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="e.g. Broken evidence link, duplicate content, or generic spam comment."
                className={INPUT_CLS}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-amber-600 dark:text-[#F59E0B]">
              <input
                type="checkbox"
                checked={flagOnReject}
                onChange={(e) => setFlagOnReject(e.target.checked)}
              />
              <span>Also mark contributor flag counter (+1 flagged)</span>
            </label>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectingSub(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-[#EF4444] text-white font-semibold"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MANUAL POINT ADJUSTMENT MODAL */}
      {adjustingContributor && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setAdjustingContributor(null)}
        >
          <form
            onSubmit={handleSubmitAdjustment}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Adjust Points · {adjustingContributor.displayName}
              </h3>
              <button type="button" onClick={() => setAdjustingContributor(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-slate-500">
              Current Balance:{' '}
              <strong className="font-mono text-slate-900 dark:text-white">
                {adjustingContributor.totalPoints} pts
              </strong>
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-700 dark:text-slate-300">
                Points Delta (positive to award bonus, negative to deduct)
              </label>
              <input
                type="number"
                required
                value={adjustDelta}
                onChange={(e) => setAdjustDelta(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-700 dark:text-slate-300">
                Mandatory Audit Reason (Recorded permanently in ledger)
              </label>
              <textarea
                rows={3}
                required
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="e.g. Verified original QRYNTEX DeFi report bonus or duplicate claim reversal."
                className={INPUT_CLS}
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustingContributor(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E293B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-[#0052FF] text-white font-semibold"
              >
                Commit Ledger Adjustment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
