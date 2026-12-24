import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from './firebase';
import { DEFAULT_POINTS_TASKS } from '../data/pointsDefaults';
import type {
  ContributorPrivate,
  ContributorProfile,
  ContributorRankTier,
  LeaderboardWindow,
  PointsConfig,
  PointsLedgerEntry,
  PointsSubmission,
  PointsTask,
} from '../types/points';

// =============================================================================
// UTC Period Helpers (Daily / Weekly / Monthly Rollover)
// =============================================================================
export function getUtcDayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD
}

export function getPreviousUtcDayKey(date = new Date()): string {
  const prev = new Date(date.getTime() - 24 * 60 * 60 * 1000);
  return prev.toISOString().slice(0, 10);
}

export function getUtcMonthKey(date = new Date()): string {
  return date.toISOString().slice(0, 7); // YYYY-MM
}

export function getUtcIsoWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function computeRankTier(totalPoints: number): ContributorRankTier {
  if (totalPoints >= 150) return 'Vanguard';
  if (totalPoints >= 75) return 'Strategist';
  if (totalPoints >= 30) return 'Researcher';
  if (totalPoints >= 10) return 'Analyst';
  return 'Explorer';
}

export function getEffectiveWindowPoints(
  profile: ContributorProfile,
  win: LeaderboardWindow,
  now = new Date()
): number {
  if (win === 'all-time') return profile.totalPoints;
  if (win === 'daily') {
    return profile.dailyPeriodKey === getUtcDayKey(now) ? profile.dailyPoints : 0;
  }
  if (win === 'weekly') {
    return profile.weeklyPeriodKey === getUtcIsoWeekKey(now) ? profile.weeklyPoints : 0;
  }
  return profile.monthlyPeriodKey === getUtcMonthKey(now) ? profile.monthlyPoints : 0;
}

// =============================================================================
// URL Normalization & Anti-Abuse Fingerprinting
// =============================================================================
export function normalizeEvidenceUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const path = parsed.pathname.replace(/\/+$/, '');
    const search = parsed.search;
    return `${parsed.protocol}//${host}${path}${search}`;
  } catch {
    return trimmed.toLowerCase();
  }
}

export function hashEvidenceUrl(normalizedUrl: string): string {
  if (!normalizedUrl) return '';
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < normalizedUrl.length; i += 1) {
    const code = normalizedUrl.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `url_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export function isValidHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function timestampToIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

function mapTaskDoc(data: DocumentData): PointsTask {
  return {
    taskId: String(data.taskId || ''),
    title: String(data.title || ''),
    description: String(data.description || ''),
    platform: data.platform,
    category: data.category,
    actionType: data.actionType,
    points: Number(data.points || 0),
    enabled: Boolean(data.enabled),
    requiresEvidence: Boolean(data.requiresEvidence),
    evidenceHint: String(data.evidenceHint || ''),
    targetUrl: String(data.targetUrl || ''),
    cooldownHours: Number(data.cooldownHours || 0),
    sortOrder: Number(data.sortOrder || 0),
    createdAtIso: data.createdAt ? timestampToIso(data.createdAt) : undefined,
    updatedAtIso: data.updatedAt ? timestampToIso(data.updatedAt) : undefined,
  };
}

function mapProfileDoc(data: DocumentData): ContributorProfile {
  return {
    uid: String(data.uid || ''),
    displayName: String(data.displayName || 'Contributor'),
    photoUrl: String(data.photoUrl || ''),
    rankTier: (data.rankTier as ContributorRankTier) || 'Explorer',
    totalPoints: Number(data.totalPoints || 0),
    dailyPoints: Number(data.dailyPoints || 0),
    weeklyPoints: Number(data.weeklyPoints || 0),
    monthlyPoints: Number(data.monthlyPoints || 0),
    dailyPeriodKey: String(data.dailyPeriodKey || ''),
    weeklyPeriodKey: String(data.weeklyPeriodKey || ''),
    monthlyPeriodKey: String(data.monthlyPeriodKey || ''),
    completedCount: Number(data.completedCount || 0),
    pendingCount: Number(data.pendingCount || 0),
    rejectedCount: Number(data.rejectedCount || 0),
    flaggedCount: Number(data.flaggedCount || 0),
    streakDays: Number(data.streakDays || 0),
    lastCheckInDate: String(data.lastCheckInDate || ''),
    suspended: Boolean(data.suspended),
    createdAtIso: data.createdAt ? timestampToIso(data.createdAt) : undefined,
    updatedAtIso: data.updatedAt ? timestampToIso(data.updatedAt) : undefined,
  };
}

function mapSubmissionDoc(data: DocumentData): PointsSubmission {
  return {
    submissionId: String(data.submissionId || ''),
    uid: String(data.uid || ''),
    authorName: String(data.authorName || ''),
    taskId: String(data.taskId || ''),
    taskTitle: String(data.taskTitle || ''),
    platform: data.platform,
    claimWindowKey: String(data.claimWindowKey || ''),
    evidenceUrl: String(data.evidenceUrl || ''),
    evidenceUrlHash: String(data.evidenceUrlHash || ''),
    evidenceNotes: String(data.evidenceNotes || ''),
    status: data.status,
    pointsRequested: Number(data.pointsRequested || 0),
    pointsAwarded: Number(data.pointsAwarded || 0),
    flagged: Boolean(data.flagged),
    flagReason: String(data.flagReason || ''),
    rejectionReason: String(data.rejectionReason || ''),
    reviewedBy: String(data.reviewedBy || ''),
    createdAtIso: timestampToIso(data.createdAt),
    updatedAtIso: timestampToIso(data.updatedAt),
  };
}

function mapLedgerDoc(data: DocumentData): PointsLedgerEntry {
  return {
    entryId: String(data.entryId || ''),
    uid: String(data.uid || ''),
    displayName: String(data.displayName || ''),
    entryType: data.entryType,
    taskId: String(data.taskId || ''),
    submissionId: String(data.submissionId || ''),
    claimWindowKey: String(data.claimWindowKey || ''),
    delta: Number(data.delta || 0),
    reason: String(data.reason || ''),
    adjustedBy: String(data.adjustedBy || ''),
    createdAtIso: timestampToIso(data.createdAt),
  };
}

// =============================================================================
// Authentication Helpers (Google Sign-In + Admin Verification)
// =============================================================================
export function subscribeFirebaseAuth(
  callback: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogleForPoints(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  await ensureContributorAccount(credential.user);
  return credential.user;
}

export async function signOutFirebasePoints(): Promise<void> {
  await signOut(auth);
}

export async function checkIsFirebaseAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// =============================================================================
// Contributor Registration & Profile Reads/Updates
// =============================================================================
export async function ensureContributorAccount(user: User): Promise<ContributorProfile> {
  const uid = user.uid;
  const profilePath = `contributor_profiles/${uid}`;
  const privatePath = `contributor_private/${uid}`;
  const cleanName = (user.displayName || user.email?.split('@')[0] || 'QRYNTEX Researcher')
    .trim()
    .slice(0, 80);
  const safePhoto = (user.photoURL || '').slice(0, 500);
  const safeEmail = (user.email || '').slice(0, 160);

  let existingSnap;
  try {
    existingSnap = await getDoc(doc(db, 'contributor_profiles', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  let privateSnap;
  try {
    privateSnap = await getDoc(doc(db, 'contributor_private', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, privatePath);
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  if (!existingSnap.exists()) {
    const initialProfile = {
      uid,
      displayName: cleanName,
      photoUrl: safePhoto,
      rankTier: 'Explorer' as ContributorRankTier,
      totalPoints: 0,
      dailyPoints: 0,
      weeklyPoints: 0,
      monthlyPoints: 0,
      dailyPeriodKey: getUtcDayKey(),
      weeklyPeriodKey: getUtcIsoWeekKey(),
      monthlyPeriodKey: getUtcMonthKey(),
      completedCount: 0,
      pendingCount: 0,
      rejectedCount: 0,
      flaggedCount: 0,
      streakDays: 0,
      lastCheckInDate: '',
      suspended: false,
      createdAt: now,
      updatedAt: now,
    };
    batch.set(doc(db, 'contributor_profiles', uid), initialProfile);
  }

  if (!privateSnap.exists()) {
    batch.set(doc(db, 'contributor_private', uid), {
      uid,
      email: safeEmail,
      xHandle: '',
      linkedinUrl: '',
      telegramHandle: '',
      updatedAt: now,
    });
  }

  if (!existingSnap.exists() || !privateSnap.exists()) {
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, profilePath);
    }
  }

  try {
    const fresh = await getDoc(doc(db, 'contributor_profiles', uid));
    if (fresh.exists()) {
      return mapProfileDoc(fresh.data());
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  return {
    uid,
    displayName: cleanName,
    photoUrl: safePhoto,
    rankTier: 'Explorer',
    totalPoints: 0,
    dailyPoints: 0,
    weeklyPoints: 0,
    monthlyPoints: 0,
    dailyPeriodKey: getUtcDayKey(),
    weeklyPeriodKey: getUtcIsoWeekKey(),
    monthlyPeriodKey: getUtcMonthKey(),
    completedCount: 0,
    pendingCount: 0,
    rejectedCount: 0,
    flaggedCount: 0,
    streakDays: 0,
    lastCheckInDate: '',
    suspended: false,
  };
}

export async function fetchContributorPrivate(uid: string): Promise<ContributorPrivate | null> {
  const path = `contributor_private/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'contributor_private', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid || uid),
      email: String(d.email || ''),
      xHandle: String(d.xHandle || ''),
      linkedinUrl: String(d.linkedinUrl || ''),
      telegramHandle: String(d.telegramHandle || ''),
      updatedAtIso: timestampToIso(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateContributorHandlesAndName(params: {
  uid: string;
  displayName: string;
  email: string;
  xHandle: string;
  linkedinUrl: string;
  telegramHandle: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'contributor_profiles', params.uid), {
    displayName: params.displayName.trim().slice(0, 80) || 'QRYNTEX Researcher',
    updatedAt: now,
  });

  batch.set(doc(db, 'contributor_private', params.uid), {
    uid: params.uid,
    email: params.email.trim().slice(0, 160),
    xHandle: params.xHandle.trim().slice(0, 64),
    linkedinUrl: params.linkedinUrl.trim().slice(0, 240),
    telegramHandle: params.telegramHandle.trim().slice(0, 64),
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `contributor_profiles/${params.uid}`);
  }
}

// =============================================================================
// Config, Tasks Catalog & User Feeds
// =============================================================================
export async function fetchPointsConfig(): Promise<PointsConfig | null> {
  const path = 'points_config/global';
  try {
    const snap = await getDoc(doc(db, 'points_config', 'global'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      configId: String(d.configId || 'global'),
      programEnabled: Boolean(d.programEnabled),
      dailyCheckInEnabled: Boolean(d.dailyCheckInEnabled),
      seeded: Boolean(d.seeded),
      programNotice: String(d.programNotice || ''),
      updatedBy: String(d.updatedBy || ''),
      updatedAtIso: timestampToIso(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchPublicPointsTasks(): Promise<PointsTask[]> {
  const path = 'points_tasks';
  try {
    const q = query(collection(db, path), where('enabled', '==', true), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapTaskDoc(d.data())).sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminAllTasks(): Promise<PointsTask[]> {
  const path = 'points_tasks';
  try {
    const snap = await getDocs(query(collection(db, path), limit(150)));
    return snap.docs.map((d) => mapTaskDoc(d.data())).sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserSubmissions(uid: string): Promise<PointsSubmission[]> {
  const path = 'points_submissions';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSubmissionDoc(d.data()))
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserLedger(uid: string): Promise<PointsLedgerEntry[]> {
  const path = 'points_ledger';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapLedgerDoc(d.data()))
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchLeaderboardProfiles(
  windowKey: LeaderboardWindow
): Promise<ContributorProfile[]> {
  const path = 'contributor_profiles';
  try {
    const q = query(collection(db, path), where('suspended', '==', false), limit(100));
    const snap = await getDocs(q);
    const profiles = snap.docs.map((d) => mapProfileDoc(d.data()));
    const now = new Date();
    return profiles.sort((a, b) => {
      const ptsDiff =
        getEffectiveWindowPoints(b, windowKey, now) -
        getEffectiveWindowPoints(a, windowKey, now);
      if (ptsDiff !== 0) return ptsDiff;
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      return b.completedCount - a.completedCount;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// =============================================================================
// Daily Check-In (Authoritative Server-Rule Verified Batch)
// =============================================================================
export async function submitDailyCheckIn(uid: string): Promise<{
  pointsAwarded: number;
  streakDays: number;
}> {
  const now = new Date();
  const todayKey = getUtcDayKey(now);
  const yesterdayKey = getPreviousUtcDayKey(now);
  const weekKey = getUtcIsoWeekKey(now);
  const monthKey = getUtcMonthKey(now);

  let taskSnap;
  try {
    taskSnap = await getDoc(doc(db, 'points_tasks', 'task-daily-checkin'));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'points_tasks/task-daily-checkin');
  }

  if (!taskSnap.exists() || !taskSnap.data().enabled) {
    throw new Error(
      'Daily Check-In task is not initialized or currently paused by an administrator.'
    );
  }
  const taskData = mapTaskDoc(taskSnap.data());
  const pts = taskData.points;

  let profileSnap;
  try {
    profileSnap = await getDoc(doc(db, 'contributor_profiles', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `contributor_profiles/${uid}`);
  }

  if (!profileSnap.exists()) {
    throw new Error('Contributor profile missing. Please sign in again.');
  }

  const prof = mapProfileDoc(profileSnap.data());
  if (prof.suspended) {
    throw new Error('This contributor account is currently suspended.');
  }
  if (prof.lastCheckInDate === todayKey) {
    throw new Error(`Daily check-in already claimed for ${todayKey} UTC.`);
  }

  const nextTotal = prof.totalPoints + pts;
  const nextDaily = (prof.dailyPeriodKey === todayKey ? prof.dailyPoints : 0) + pts;
  const nextWeekly = (prof.weeklyPeriodKey === weekKey ? prof.weeklyPoints : 0) + pts;
  const nextMonthly = (prof.monthlyPeriodKey === monthKey ? prof.monthlyPoints : 0) + pts;
  const nextStreak = prof.lastCheckInDate === yesterdayKey ? prof.streakDays + 1 : 1;

  const submissionId = `${uid}__task-daily-checkin__${todayKey}`;
  const entryId = `chk__${uid}__${todayKey}`;
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.update(doc(db, 'contributor_profiles', uid), {
    totalPoints: nextTotal,
    dailyPoints: nextDaily,
    weeklyPoints: nextWeekly,
    monthlyPoints: nextMonthly,
    dailyPeriodKey: todayKey,
    weeklyPeriodKey: weekKey,
    monthlyPeriodKey: monthKey,
    completedCount: prof.completedCount + 1,
    streakDays: nextStreak,
    lastCheckInDate: todayKey,
    rankTier: computeRankTier(nextTotal),
    updatedAt: ts,
  });

  batch.set(doc(db, 'points_submissions', submissionId), {
    submissionId,
    uid,
    authorName: prof.displayName,
    taskId: 'task-daily-checkin',
    taskTitle: taskData.title,
    platform: 'System',
    claimWindowKey: todayKey,
    evidenceUrl: '',
    evidenceUrlHash: '',
    evidenceNotes: `Verified UTC daily check-in for ${todayKey}`,
    status: 'approved',
    pointsRequested: pts,
    pointsAwarded: pts,
    flagged: false,
    flagReason: '',
    rejectionReason: '',
    reviewedBy: 'system:daily-checkin',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'points_ledger', entryId), {
    entryId,
    uid,
    displayName: prof.displayName,
    entryType: 'daily_checkin',
    taskId: 'task-daily-checkin',
    submissionId,
    claimWindowKey: todayKey,
    delta: pts,
    reason: `Daily Check-In (${todayKey} UTC · Streak ${nextStreak}d)`,
    adjustedBy: 'system:daily-checkin',
    createdAt: ts,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `points_submissions/${submissionId}`);
  }

  return { pointsAwarded: pts, streakDays: nextStreak };
}

// =============================================================================
// Evidence Task Claim Submission (Zero Unverified Point Minting + Anti-Abuse)
// =============================================================================
export async function submitTaskEvidenceClaim(params: {
  uid: string;
  profile: ContributorProfile;
  task: PointsTask;
  evidenceUrl: string;
  evidenceNotes: string;
  existingUserSubmissions: PointsSubmission[];
}): Promise<{ submissionId: string; flagged: boolean; flagReason: string }> {
  const { uid, profile, task, existingUserSubmissions } = params;
  if (profile.suspended) {
    throw new Error('This account is suspended from submitting new task claims.');
  }
  if (task.taskId === 'task-daily-checkin') {
    throw new Error('Use the Daily Check-In button for daily presence verification.');
  }

  const trimmedUrl = params.evidenceUrl.trim();
  const trimmedNotes = params.evidenceNotes.trim();

  if (task.requiresEvidence && !trimmedUrl && trimmedNotes.length < 8) {
    throw new Error('Please supply an evidence link or detailed verification proof.');
  }
  if (trimmedUrl && !isValidHttpUrl(trimmedUrl) && task.platform !== 'Telegram') {
    throw new Error('Evidence URL must start with https:// or http://.');
  }
  if (!trimmedUrl && trimmedNotes.length < 10) {
    throw new Error('Please provide at least 10 characters of verification details.');
  }

  // Prevent duplicate claims for one-time or active cooldown tasks
  if (task.cooldownHours === 0) {
    const activePrior = existingUserSubmissions.find(
      (s) => s.taskId === task.taskId && (s.status === 'pending' || s.status === 'approved')
    );
    if (activePrior) {
      throw new Error(
        `You already have a ${activePrior.status} claim for "${task.title}". Duplicate claims are blocked.`
      );
    }
  } else {
    const windowMs = task.cooldownHours * 3600 * 1000;
    const recentPrior = existingUserSubmissions.find((s) => {
      if (s.taskId !== task.taskId || s.status === 'rejected') return false;
      const elapsed = Date.now() - Date.parse(s.createdAtIso);
      return Number.isFinite(elapsed) && elapsed < windowMs;
    });
    if (recentPrior) {
      throw new Error(
        `Cooldown active: "${task.title}" can only be claimed once every ${task.cooldownHours} hours.`
      );
    }
  }

  const normalizedUrl = trimmedUrl ? normalizeEvidenceUrl(trimmedUrl) : '';
  const urlHash = normalizedUrl ? hashEvidenceUrl(normalizedUrl) : '';

  // Deterministic claim window key
  let claimWindowKey: string;
  if (task.cooldownHours === 0) {
    const rejectedCount = existingUserSubmissions.filter(
      (s) => s.taskId === task.taskId && s.status === 'rejected'
    ).length;
    claimWindowKey = rejectedCount === 0 ? 'once' : `retry_${rejectedCount + 1}`;
  } else if (task.cooldownHours === 24) {
    claimWindowKey = getUtcDayKey();
  } else {
    const slot = Math.floor(Date.now() / (task.cooldownHours * 3600 * 1000));
    claimWindowKey = `slot_${slot}`;
  }

  const submissionId = `${uid}__${task.taskId}__${claimWindowKey}`;
  try {
    const dupCheck = await getDoc(doc(db, 'points_submissions', submissionId));
    if (dupCheck.exists()) {
      throw new Error('Duplicate claim detected for this task window.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('Duplicate claim')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `points_submissions/${submissionId}`);
  }

  // Flagging heuristics: repeated URL across platform OR rapid burst claims OR ultra-short low-effort note
  const flagReasons: string[] = [];
  let urlLockExists = false;
  let currentUrlCount = 0;

  if (urlHash) {
    try {
      const lockSnap = await getDoc(doc(db, 'evidence_url_locks', urlHash));
      if (lockSnap.exists()) {
        urlLockExists = true;
        currentUrlCount = Number(lockSnap.data().submissionCount || 1);
        if (task.actionType !== 'follow' && task.actionType !== 'join') {
          flagReasons.push(`Repeated evidence link submitted ${currentUrlCount + 1}x across claims`);
        } else if (String(lockSnap.data().lastUid || '') !== uid) {
          flagReasons.push('Profile URL matches another contributor submission');
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `evidence_url_locks/${urlHash}`);
    }
  }

  const rapidRecent = existingUserSubmissions.filter((s) => {
    const ageMs = Date.now() - Date.parse(s.createdAtIso);
    return Number.isFinite(ageMs) && ageMs >= 0 && ageMs < 10 * 60 * 1000;
  }).length;
  if (rapidRecent >= 4) {
    flagReasons.push('Rapid burst rate (4+ claims within 10 minutes)');
  }

  const flagged = flagReasons.length > 0;
  const flagReason = flagReasons.join(' · ').slice(0, 300);

  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.set(doc(db, 'points_submissions', submissionId), {
    submissionId,
    uid,
    authorName: profile.displayName,
    taskId: task.taskId,
    taskTitle: task.title.slice(0, 140),
    platform: task.platform,
    claimWindowKey,
    evidenceUrl: trimmedUrl.slice(0, 500),
    evidenceUrlHash: urlHash,
    evidenceNotes: trimmedNotes.slice(0, 1000),
    status: 'pending',
    pointsRequested: task.points,
    pointsAwarded: 0,
    flagged,
    flagReason,
    rejectionReason: '',
    reviewedBy: '',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.update(doc(db, 'contributor_profiles', uid), {
    pendingCount: profile.pendingCount + 1,
    updatedAt: ts,
  });

  if (urlHash) {
    if (urlLockExists) {
      batch.update(doc(db, 'evidence_url_locks', urlHash), {
        submissionCount: currentUrlCount + 1,
        lastUid: uid,
        lastSubmissionId: submissionId,
        updatedAt: ts,
      });
    } else {
      batch.set(doc(db, 'evidence_url_locks', urlHash), {
        urlHash,
        submissionCount: 1,
        lastUid: uid,
        lastSubmissionId: submissionId,
        updatedAt: ts,
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `points_submissions/${submissionId}`);
  }

  return { submissionId, flagged, flagReason };
}

// =============================================================================
// Admin Workflows (Task CRUD, Approval/Rejection, Manual Adjustments, Exports)
// =============================================================================
export async function bootstrapDefaultPointsProgram(adminIdentifier: string): Promise<number> {
  const existingTasks = await fetchAdminAllTasks();
  const existingIds = new Set(existingTasks.map((t) => t.taskId));
  const missing = DEFAULT_POINTS_TASKS.filter((t) => !existingIds.has(t.taskId));

  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.set(doc(db, 'points_config', 'global'), {
    configId: 'global',
    programEnabled: true,
    dailyCheckInEnabled: true,
    seeded: true,
    programNotice:
      'All engagement and research points require verifiable activity and anti-spam compliance. No spam or fake engagement allowed.',
    updatedBy: adminIdentifier.slice(0, 128),
    updatedAt: ts,
  });

  for (const task of missing) {
    batch.set(doc(db, 'points_tasks', task.taskId), {
      ...task,
      createdAt: ts,
      updatedAt: ts,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'points_tasks');
  }

  return missing.length;
}

export async function saveAdminPointsTask(
  task: Omit<PointsTask, 'createdAtIso' | 'updatedAtIso'>,
  isNew: boolean
): Promise<void> {
  const taskDocRef = doc(db, 'points_tasks', task.taskId);
  const ts = serverTimestamp();

  try {
    if (isNew) {
      const batch = writeBatch(db);
      batch.set(taskDocRef, {
        ...task,
        createdAt: ts,
        updatedAt: ts,
      });
      await batch.commit();
    } else {
      const existingSnap = await getDoc(taskDocRef);
      const createdAtVal = existingSnap.exists() ? existingSnap.data().createdAt : ts;
      const batch = writeBatch(db);
      batch.set(taskDocRef, {
        ...task,
        createdAt: createdAtVal,
        updatedAt: ts,
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `points_tasks/${task.taskId}`);
  }
}

export async function toggleAdminTaskEnabled(task: PointsTask): Promise<void> {
  await saveAdminPointsTask({ ...task, enabled: !task.enabled }, false);
}

export async function fetchAdminSubmissionsQueue(): Promise<PointsSubmission[]> {
  const path = 'points_submissions';
  try {
    const snap = await getDocs(query(collection(db, path), limit(250)));
    return snap.docs
      .map((d) => mapSubmissionDoc(d.data()))
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminAllContributors(): Promise<ContributorProfile[]> {
  const path = 'contributor_profiles';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => mapProfileDoc(d.data()))
      .sort((a, b) => b.totalPoints - a.totalPoints);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminRecentLedger(): Promise<PointsLedgerEntry[]> {
  const path = 'points_ledger';
  try {
    const snap = await getDocs(query(collection(db, path), limit(250)));
    return snap.docs
      .map((d) => mapLedgerDoc(d.data()))
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminReviewSubmission(params: {
  submission: PointsSubmission;
  decision: 'approved' | 'rejected';
  awardPointsOverride?: number;
  rejectionReason?: string;
  markFlagged?: boolean;
  flagReason?: string;
  reviewerEmail: string;
}): Promise<void> {
  const { submission, decision, reviewerEmail } = params;
  const subRef = doc(db, 'points_submissions', submission.submissionId);
  const profRef = doc(db, 'contributor_profiles', submission.uid);

  let freshSub;
  let freshProf;
  try {
    [freshSub, freshProf] = await Promise.all([getDoc(subRef), getDoc(profRef)]);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `points_submissions/${submission.submissionId}`);
  }

  if (!freshSub.exists()) throw new Error('Submission record not found.');
  if (!freshProf.exists()) throw new Error('Contributor profile not found.');

  const subData = mapSubmissionDoc(freshSub.data());
  if (subData.status !== 'pending') {
    throw new Error(`Submission was already ${subData.status}.`);
  }

  const prof = mapProfileDoc(freshProf.data());
  const now = new Date();
  const todayKey = getUtcDayKey(now);
  const weekKey = getUtcIsoWeekKey(now);
  const monthKey = getUtcMonthKey(now);
  const ts = serverTimestamp();
  const batch = writeBatch(db);

  if (decision === 'approved') {
    const awarded =
      typeof params.awardPointsOverride === 'number' && params.awardPointsOverride >= 0
        ? Math.min(1000, Math.round(params.awardPointsOverride))
        : subData.pointsRequested;

    const nextTotal = prof.totalPoints + awarded;
    const nextDaily = (prof.dailyPeriodKey === todayKey ? prof.dailyPoints : 0) + awarded;
    const nextWeekly = (prof.weeklyPeriodKey === weekKey ? prof.weeklyPoints : 0) + awarded;
    const nextMonthly = (prof.monthlyPeriodKey === monthKey ? prof.monthlyPoints : 0) + awarded;

    batch.update(subRef, {
      status: 'approved',
      pointsAwarded: awarded,
      flagged: false,
      flagReason: '',
      rejectionReason: '',
      reviewedBy: reviewerEmail.slice(0, 128),
      updatedAt: ts,
    });

    batch.update(profRef, {
      totalPoints: nextTotal,
      dailyPoints: nextDaily,
      weeklyPoints: nextWeekly,
      monthlyPoints: nextMonthly,
      dailyPeriodKey: todayKey,
      weeklyPeriodKey: weekKey,
      monthlyPeriodKey: monthKey,
      completedCount: prof.completedCount + 1,
      pendingCount: Math.max(0, prof.pendingCount - 1),
      rankTier: computeRankTier(nextTotal),
      updatedAt: ts,
    });

    const ledgerId = `sub__${submission.submissionId}`.slice(0, 128);
    batch.set(doc(db, 'points_ledger', ledgerId), {
      entryId: ledgerId,
      uid: submission.uid,
      displayName: prof.displayName,
      entryType: 'task_approval',
      taskId: subData.taskId,
      submissionId: submission.submissionId,
      claimWindowKey: subData.claimWindowKey,
      delta: awarded,
      reason: `Approved: ${subData.taskTitle}`.slice(0, 400),
      adjustedBy: reviewerEmail.slice(0, 128),
      createdAt: ts,
    });
  } else {
    const reason = (params.rejectionReason || '').trim();
    if (reason.length < 4) {
      throw new Error('Please provide a clear rejection reason (minimum 4 characters).');
    }
    const isFlagged = Boolean(params.markFlagged || subData.flagged);
    const nextFlagReason = (params.flagReason || subData.flagReason || '').trim().slice(0, 300);

    batch.update(subRef, {
      status: 'rejected',
      pointsAwarded: 0,
      flagged: isFlagged,
      flagReason: nextFlagReason,
      rejectionReason: reason.slice(0, 400),
      reviewedBy: reviewerEmail.slice(0, 128),
      updatedAt: ts,
    });

    batch.update(profRef, {
      pendingCount: Math.max(0, prof.pendingCount - 1),
      rejectedCount: prof.rejectedCount + 1,
      flaggedCount: prof.flaggedCount + (isFlagged ? 1 : 0),
      updatedAt: ts,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `points_submissions/${submission.submissionId}`);
  }
}

export async function adminAdjustContributorPoints(params: {
  contributor: ContributorProfile;
  delta: number;
  reason: string;
  adminEmail: string;
}): Promise<void> {
  const { contributor, delta, adminEmail } = params;
  const cleanReason = params.reason.trim();
  if (!Number.isInteger(delta) || delta === 0) {
    throw new Error('Adjustment delta must be a non-zero integer.');
  }
  if (cleanReason.length < 4) {
    throw new Error('Please record a mandatory audit reason for any manual points adjustment.');
  }

  const profRef = doc(db, 'contributor_profiles', contributor.uid);
  let fresh;
  try {
    fresh = await getDoc(profRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `contributor_profiles/${contributor.uid}`);
  }
  if (!fresh.exists()) throw new Error('Contributor profile not found.');

  const prof = mapProfileDoc(fresh.data());
  const now = new Date();
  const todayKey = getUtcDayKey(now);
  const weekKey = getUtcIsoWeekKey(now);
  const monthKey = getUtcMonthKey(now);

  const nextTotal = Math.max(0, prof.totalPoints + delta);
  const nextDaily = Math.max(
    0,
    (prof.dailyPeriodKey === todayKey ? prof.dailyPoints : 0) + delta
  );
  const nextWeekly = Math.max(
    0,
    (prof.weeklyPeriodKey === weekKey ? prof.weeklyPoints : 0) + delta
  );
  const nextMonthly = Math.max(
    0,
    (prof.monthlyPeriodKey === monthKey ? prof.monthlyPoints : 0) + delta
  );

  const entryId = `adj__${contributor.uid}__${Date.now()}`;
  const ts = serverTimestamp();
  const batch = writeBatch(db);

  batch.update(profRef, {
    totalPoints: nextTotal,
    dailyPoints: nextDaily,
    weeklyPoints: nextWeekly,
    monthlyPoints: nextMonthly,
    dailyPeriodKey: todayKey,
    weeklyPeriodKey: weekKey,
    monthlyPeriodKey: monthKey,
    rankTier: computeRankTier(nextTotal),
    updatedAt: ts,
  });

  batch.set(doc(db, 'points_ledger', entryId), {
    entryId,
    uid: contributor.uid,
    displayName: prof.displayName,
    entryType: 'admin_adjustment',
    taskId: 'manual-adjustment',
    submissionId: '',
    claimWindowKey: todayKey,
    delta,
    reason: cleanReason.slice(0, 400),
    adjustedBy: adminEmail.slice(0, 128),
    createdAt: ts,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `points_ledger/${entryId}`);
  }
}

export async function adminToggleContributorSuspended(
  contributor: ContributorProfile
): Promise<void> {
  const profRef = doc(db, 'contributor_profiles', contributor.uid);
  const batch = writeBatch(db);
  batch.update(profRef, {
    suspended: !contributor.suspended,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `contributor_profiles/${contributor.uid}`);
  }
}

export function buildCsvReport<T extends Record<string, unknown>>(rows: T[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  return [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ].join('\n');
}
