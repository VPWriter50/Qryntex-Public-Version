/**
 * Phase 2.3 Security Rule Logic Simulation Tests (Offline / Non-Emulator)
 *
 * Mirrors the exact Firestore rules conditions for:
 *   - Rank-tier consistency (daily check-in & admin updates)
 *   - Evidence-lock Option A (paired atomic batch creation/increment, anti-replay,
 *     cross-user isolation, legacy migration, counter integrity, concurrency contention)
 *
 * NOTE: This validates rule semantics in memory. Live Firestore Rules Emulator
 * execution requires Java (unavailable in this environment) and is reported as BLOCKED.
 */
import assert from 'node:assert/strict';
import { computeRankTier } from './pointsService';
import type { ContributorRankTier } from '../types/points';

type AuthContext = { uid: string; email: string; emailVerified: boolean; isAdmin?: boolean } | null;

const VALID_ID = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_RANKS = new Set<string>(['Explorer', 'Analyst', 'Researcher', 'Strategist', 'Vanguard']);
const REQ_TIME = '2026-12-24T06:40:00Z';

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && VALID_ID.test(id);
}

function expectedRankTier(pts: number): ContributorRankTier {
  if (pts >= 150) return 'Vanguard';
  if (pts >= 75) return 'Strategist';
  if (pts >= 30) return 'Researcher';
  if (pts >= 10) return 'Analyst';
  return 'Explorer';
}

function affectedKeys(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((k) => before[k] !== after[k]);
}

function hasOnly(arr: string[], allowed: string[]): boolean {
  const set = new Set(allowed);
  return arr.every((k) => set.has(k));
}

function hasAll(obj: Record<string, unknown>, required: string[]): boolean {
  return required.every((k) => k in obj);
}

interface SimDb {
  profiles: Record<string, Record<string, unknown>>;
  tasks: Record<string, Record<string, unknown>>;
  submissions: Record<string, Record<string, unknown>>;
  locks: Record<string, Record<string, unknown>>;
  ledger: Record<string, Record<string, unknown>>;
}

function cloneDb(db: SimDb): SimDb {
  return structuredClone(db);
}

function isValidEvidenceUrlLock(data: Record<string, unknown>, urlHash: string): boolean {
  const req = ['urlHash', 'submissionCount', 'lastUid', 'lastSubmissionId', 'updatedAt'];
  const keys = Object.keys(data);
  return (
    hasAll(data, req) &&
    hasOnly(keys, req) &&
    typeof data.urlHash === 'string' &&
    data.urlHash === urlHash &&
    typeof data.submissionCount === 'number' &&
    Number.isInteger(data.submissionCount) &&
    data.submissionCount >= 1 &&
    data.submissionCount <= 1_000_000 &&
    isValidId(data.lastUid) &&
    isValidId(data.lastSubmissionId) &&
    typeof data.updatedAt === 'string'
  );
}

function evalBatchCommit(
  beforeDb: SimDb,
  auth: AuthContext,
  writes: {
    submissions?: Record<string, Record<string, unknown>>;
    locks?: Record<string, Record<string, unknown>>;
    profiles?: Record<string, Record<string, unknown>>;
    ledger?: Record<string, Record<string, unknown>>;
  }
): { ok: boolean; reason?: string; afterDb?: SimDb } {
  if (!auth || !auth.emailVerified) {
    return { ok: false, reason: 'unauthenticated-or-unverified' };
  }

  const afterDb = cloneDb(beforeDb);
  for (const [id, data] of Object.entries(writes.submissions ?? {})) afterDb.submissions[id] = data;
  for (const [id, data] of Object.entries(writes.locks ?? {})) afterDb.locks[id] = data;
  for (const [id, data] of Object.entries(writes.profiles ?? {})) afterDb.profiles[id] = data;
  for (const [id, data] of Object.entries(writes.ledger ?? {})) afterDb.ledger[id] = data;

  // Validate submissions writes
  for (const [subId, incoming] of Object.entries(writes.submissions ?? {})) {
    if (!isValidId(subId)) return { ok: false, reason: 'invalid-sub-id' };
    const existing = beforeDb.submissions[subId];
    if (existing) {
      if (!auth.isAdmin) return { ok: false, reason: 'duplicate-or-non-admin-update' };
      continue;
    }
    if (incoming.uid !== auth.uid) return { ok: false, reason: 'cross-user-uid-spoof' };
    if (incoming.submissionId !== `${incoming.uid}__${incoming.taskId}__${incoming.claimWindowKey}`) {
      return { ok: false, reason: 'non-deterministic-submission-id' };
    }
    if (incoming.createdAt !== REQ_TIME || incoming.updatedAt !== REQ_TIME) {
      return { ok: false, reason: 'invalid-timestamp' };
    }
    const prof = beforeDb.profiles[auth.uid];
    if (!prof || prof.suspended === true) return { ok: false, reason: 'profile-missing-or-suspended' };
    const task = beforeDb.tasks[String(incoming.taskId)];
    if (!task || task.enabled !== true) return { ok: false, reason: 'task-disabled' };
    if (incoming.taskId !== 'task-daily-checkin') {
      if (incoming.status !== 'pending' || incoming.pointsAwarded !== 0) {
        return { ok: false, reason: 'self-approval-blocked' };
      }
      const urlHash = String(incoming.evidenceUrlHash || '');
      if (urlHash !== '') {
        if (!isValidId(urlHash)) return { ok: false, reason: 'invalid-url-hash' };
        const lockAfter = afterDb.locks[urlHash];
        if (!lockAfter) return { ok: false, reason: 'missing-paired-evidence-lock' };
        if (
          lockAfter.urlHash !== urlHash ||
          lockAfter.lastUid !== auth.uid ||
          lockAfter.lastSubmissionId !== subId ||
          lockAfter.updatedAt !== REQ_TIME
        ) {
          return { ok: false, reason: 'mismatched-paired-evidence-lock' };
        }
      }
    }
  }

  // Validate evidence_url_locks writes
  for (const [urlHash, incoming] of Object.entries(writes.locks ?? {})) {
    if (!isValidId(urlHash)) return { ok: false, reason: 'invalid-lock-id' };
    if (!isValidEvidenceUrlLock(incoming, urlHash)) return { ok: false, reason: 'invalid-lock-schema' };
    if (incoming.lastUid !== auth.uid) return { ok: false, reason: 'lock-wrong-uid' };
    if (incoming.updatedAt !== REQ_TIME) return { ok: false, reason: 'lock-invalid-time' };

    const existing = beforeDb.locks[urlHash];
    if (!existing) {
      if (incoming.submissionCount !== 1) return { ok: false, reason: 'lock-create-count-must-be-1' };
    } else {
      const diff = affectedKeys(existing, incoming);
      if (!hasOnly(diff, ['submissionCount', 'lastUid', 'lastSubmissionId', 'updatedAt'])) {
        return { ok: false, reason: 'lock-disallowed-field-mutation' };
      }
      if (incoming.urlHash !== existing.urlHash) return { ok: false, reason: 'lock-hash-immutable' };
      if ('lastSubmissionId' in existing && incoming.lastSubmissionId === existing.lastSubmissionId) {
        return { ok: false, reason: 'lock-replayed-last-submission-id' };
      }
      if (incoming.submissionCount !== Number(existing.submissionCount) + 1) {
        return { ok: false, reason: 'lock-invalid-counter-increment' };
      }
    }

    const subId = String(incoming.lastSubmissionId);
    if (beforeDb.submissions[subId]) {
      return { ok: false, reason: 'lock-replay-existing-submission' };
    }
    const subAfter = afterDb.submissions[subId];
    if (!subAfter) return { ok: false, reason: 'lock-missing-paired-submission' };
    if (
      subAfter.uid !== auth.uid ||
      subAfter.evidenceUrlHash !== urlHash ||
      subAfter.taskId === 'task-daily-checkin' ||
      subAfter.status !== 'pending' ||
      subAfter.createdAt !== REQ_TIME
    ) {
      return { ok: false, reason: 'lock-paired-submission-mismatch' };
    }
  }

  // Validate contributor_profiles updates
  for (const [uid, incoming] of Object.entries(writes.profiles ?? {})) {
    const existing = beforeDb.profiles[uid];
    if (!existing) return { ok: false, reason: 'profile-missing' };
    if (
      typeof incoming.totalPoints !== 'number' ||
      !Number.isInteger(incoming.totalPoints) ||
      incoming.totalPoints < 0 ||
      incoming.totalPoints > 10_000_000 ||
      typeof incoming.rankTier !== 'string' ||
      !VALID_RANKS.has(incoming.rankTier)
    ) {
      return { ok: false, reason: 'invalid-profile-points-or-rank' };
    }
    const diff = affectedKeys(existing, incoming);
    if (auth.isAdmin) {
      if (
        diff.some((k) => k === 'totalPoints' || k === 'rankTier') &&
        incoming.rankTier !== expectedRankTier(incoming.totalPoints)
      ) {
        return { ok: false, reason: 'admin-mismatched-rank-tier' };
      }
      continue;
    }
    if (uid !== auth.uid || existing.suspended === true) return { ok: false, reason: 'non-owner-or-suspended' };
    if (hasOnly(diff, ['displayName', 'photoUrl', 'updatedAt'])) continue;
    if (hasOnly(diff, ['pendingCount', 'updatedAt']) && incoming.pendingCount === Number(existing.pendingCount) + 1) {
      continue;
    }
    // Daily check-in path
    const checkInAllowed = [
      'totalPoints', 'dailyPoints', 'weeklyPoints', 'monthlyPoints',
      'dailyPeriodKey', 'weeklyPeriodKey', 'monthlyPeriodKey',
      'completedCount', 'streakDays', 'lastCheckInDate', 'rankTier', 'updatedAt',
    ];
    if (hasOnly(diff, checkInAllowed)) {
      if (incoming.rankTier !== expectedRankTier(incoming.totalPoints)) {
        return { ok: false, reason: 'checkin-mismatched-rank-tier' };
      }
      continue;
    }
    return { ok: false, reason: 'disallowed-profile-update' };
  }

  return { ok: true, afterDb };
}

function canGetSubmission(auth: AuthContext, doc: Record<string, unknown>): boolean {
  if (!auth) return false;
  return doc.uid === auth.uid || Boolean(auth.isAdmin);
}

function makeBaseDb(): SimDb {
  return {
    profiles: {
      alice: {
        uid: 'alice',
        displayName: 'Alice',
        photoUrl: '',
        rankTier: 'Explorer',
        totalPoints: 8,
        dailyPoints: 0,
        weeklyPoints: 0,
        monthlyPoints: 0,
        dailyPeriodKey: '2026-12-23',
        weeklyPeriodKey: '2026-W52',
        monthlyPeriodKey: '2026-12',
        completedCount: 1,
        pendingCount: 0,
        rejectedCount: 0,
        flaggedCount: 0,
        streakDays: 1,
        lastCheckInDate: '2026-12-23',
        suspended: false,
      },
      bob: {
        uid: 'bob',
        displayName: 'Bob',
        photoUrl: '',
        rankTier: 'Explorer',
        totalPoints: 0,
        dailyPoints: 0,
        weeklyPoints: 0,
        monthlyPoints: 0,
        dailyPeriodKey: '2026-12-23',
        weeklyPeriodKey: '2026-W52',
        monthlyPeriodKey: '2026-12',
        completedCount: 0,
        pendingCount: 0,
        rejectedCount: 0,
        flaggedCount: 0,
        streakDays: 0,
        lastCheckInDate: '',
        suspended: false,
      },
      legacy: {
        uid: 'legacy',
        displayName: 'Legacy User',
        photoUrl: '',
        rankTier: 'Vanguard', // Intentionally inconsistent pre-fix record
        totalPoints: 5,
        dailyPoints: 0,
        weeklyPoints: 0,
        monthlyPoints: 0,
        dailyPeriodKey: '2026-12-23',
        weeklyPeriodKey: '2026-W52',
        monthlyPeriodKey: '2026-12',
        completedCount: 0,
        pendingCount: 0,
        rejectedCount: 0,
        flaggedCount: 0,
        streakDays: 0,
        lastCheckInDate: '',
        suspended: false,
      },
    },
    tasks: {
      'task-x-share': { taskId: 'task-x-share', enabled: true, points: 5 },
      'task-daily-checkin': { taskId: 'task-daily-checkin', enabled: true, points: 2 },
    },
    submissions: {},
    locks: {},
    ledger: {},
  };
}

function makePendingSub(uid: string, taskId: string, windowKey: string, urlHash: string) {
  const submissionId = `${uid}__${taskId}__${windowKey}`;
  return {
    submissionId,
    uid,
    taskId,
    claimWindowKey: windowKey,
    evidenceUrlHash: urlHash,
    status: 'pending',
    pointsAwarded: 0,
    createdAt: REQ_TIME,
    updatedAt: REQ_TIME,
  };
}

const aliceAuth: AuthContext = { uid: 'alice', email: 'alice@example.com', emailVerified: true };
const bobAuth: AuthContext = { uid: 'bob', email: 'bob@example.com', emailVerified: true };
const adminAuth: AuthContext = { uid: 'admin1', email: 'vigneshwaranpalanisamy50@gmail.com', emailVerified: true, isAdmin: true };

const H1 = 'url_0123456789abcdef';
const H2 = 'url_fedcba9876543210';

const tests: Array<[string, () => void]> = [
  [
    '1. Valid paired submission and lock creation',
    () => {
      const db = makeBaseDb();
      const sub = makePendingSub('alice', 'task-x-share', 'once', H1);
      const res = evalBatchCommit(db, aliceAuth, {
        submissions: { [sub.submissionId]: sub },
        locks: {
          [H1]: { urlHash: H1, submissionCount: 1, lastUid: 'alice', lastSubmissionId: sub.submissionId, updatedAt: REQ_TIME },
        },
        profiles: { alice: { ...db.profiles.alice, pendingCount: 1, updatedAt: REQ_TIME } },
      });
      assert.equal(res.ok, true, res.reason);
    },
  ],
  [
    '2. Valid paired submission and counter increment (including legacy lock without lastSubmissionId)',
    () => {
      const db = makeBaseDb();
      db.locks[H1] = { urlHash: H1, submissionCount: 1, lastUid: 'alice', updatedAt: '2026-12-20T00:00:00Z' };
      const sub = makePendingSub('bob', 'task-x-share', 'once', H1);
      const res = evalBatchCommit(db, bobAuth, {
        submissions: { [sub.submissionId]: sub },
        locks: {
          [H1]: { urlHash: H1, submissionCount: 2, lastUid: 'bob', lastSubmissionId: sub.submissionId, updatedAt: REQ_TIME },
        },
        profiles: { bob: { ...db.profiles.bob, pendingCount: 1, updatedAt: REQ_TIME } },
      });
      assert.equal(res.ok, true, res.reason);
    },
  ],
  [
    '3. Standalone counter increment without matching submission rejected (and replay of existing submission rejected)',
    () => {
      const db = makeBaseDb();
      const first = makePendingSub('alice', 'task-x-share', 'once', H1);
      const seeded = evalBatchCommit(db, aliceAuth, {
        submissions: { [first.submissionId]: first },
        locks: {
          [H1]: { urlHash: H1, submissionCount: 1, lastUid: 'alice', lastSubmissionId: first.submissionId, updatedAt: REQ_TIME },
        },
      });
      assert.equal(seeded.ok, true);

      // Fake non-existent submission ID
      const standalone = evalBatchCommit(seeded.afterDb!, aliceAuth, {
        locks: {
          [H1]: { urlHash: H1, submissionCount: 2, lastUid: 'alice', lastSubmissionId: 'alice__task-x-share__fake', updatedAt: REQ_TIME },
        },
      });
      assert.equal(standalone.ok, false);
      assert.equal(standalone.reason, 'lock-missing-paired-submission');

      // Replay already-existing submission ID
      const replay = evalBatchCommit(seeded.afterDb!, aliceAuth, {
        locks: {
          [H1]: { urlHash: H1, submissionCount: 2, lastUid: 'alice', lastSubmissionId: first.submissionId, updatedAt: REQ_TIME },
        },
      });
      assert.equal(replay.ok, false);
      assert.equal(replay.reason, 'lock-replayed-last-submission-id');
    },
  ],
  [
    '4. Incorrect user ID on lock or submission rejected',
    () => {
      const db = makeBaseDb();
      const sub = makePendingSub('alice', 'task-x-share', 'once', H1);
      const spoofLock = evalBatchCommit(db, aliceAuth, {
        submissions: { [sub.submissionId]: sub },
        locks: {
          [H1]: { urlHash: H1, submissionCount: 1, lastUid: 'bob', lastSubmissionId: sub.submissionId, updatedAt: REQ_TIME },
        },
      });
      assert.equal(spoofLock.ok, false);
      assert.equal(spoofLock.reason, 'mismatched-paired-evidence-lock');

      const bobStealingAliceSub = evalBatchCommit(db, bobAuth, {
        submissions: { [sub.submissionId]: sub },
        locks: {
          [H1]: { urlHash: H1, submissionCount: 1, lastUid: 'bob', lastSubmissionId: sub.submissionId, updatedAt: REQ_TIME },
        },
      });
      assert.equal(bobStealingAliceSub.ok, false);
      assert.equal(bobStealingAliceSub.reason, 'cross-user-uid-spoof');
    },
  ],
  [
    '5. Incorrect evidence hash or omitted lock write rejected',
    () => {
      const db = makeBaseDb();
      const sub = makePendingSub('alice', 'task-x-share', 'once', H1);
      const wrongHash = evalBatchCommit(db, aliceAuth, {
        submissions: { [sub.submissionId]: sub },
        locks: {
          [H2]: { urlHash: H2, submissionCount: 1, lastUid: 'alice', lastSubmissionId: sub.submissionId, updatedAt: REQ_TIME },
        },
      });
      assert.equal(wrongHash.ok, false);

      const omittedLock = evalBatchCommit(db, aliceAuth, {
        submissions: { [sub.submissionId]: sub },
      });
      assert.equal(omittedLock.ok, false);
      assert.equal(omittedLock.reason, 'missing-paired-evidence-lock');
    },
  ],
  [
    '6. Duplicate submission rejected',
    () => {
      const db = makeBaseDb();
      const sub = makePendingSub('alice', 'task-x-share', 'once', H1);
      const first = evalBatchCommit(db, aliceAuth, {
        submissions: { [sub.submissionId]: sub },
        locks: {
          [H1]: { urlHash: H1, submissionCount: 1, lastUid: 'alice', lastSubmissionId: sub.submissionId, updatedAt: REQ_TIME },
        },
      });
      assert.equal(first.ok, true);

      const dup = evalBatchCommit(first.afterDb!, aliceAuth, {
        submissions: { [sub.submissionId]: sub },
      });
      assert.equal(dup.ok, false);
      assert.equal(dup.reason, 'duplicate-or-non-admin-update');
    },
  ],
  [
    '7. Cross-user submission read/update blocked',
    () => {
      const sub = makePendingSub('alice', 'task-x-share', 'once', H1);
      assert.equal(canGetSubmission(aliceAuth, sub), true);
      assert.equal(canGetSubmission(adminAuth, sub), true);
      assert.equal(canGetSubmission(bobAuth, sub), false);
      assert.equal(canGetSubmission(null, sub), false);
    },
  ],
  [
    '8. Counter decrement, no-op, or arbitrary jump rejected',
    () => {
      const db = makeBaseDb();
      db.locks[H1] = { urlHash: H1, submissionCount: 3, lastUid: 'bob', lastSubmissionId: 'bob__task-x-share__once', updatedAt: '2026-12-20T00:00:00Z' };
      const sub = makePendingSub('alice', 'task-x-share', 'once', H1);

      for (const badCount of [2, 3, 5, 999]) {
        const res = evalBatchCommit(db, aliceAuth, {
          submissions: { [sub.submissionId]: sub },
          locks: {
            [H1]: { urlHash: H1, submissionCount: badCount, lastUid: 'alice', lastSubmissionId: sub.submissionId, updatedAt: REQ_TIME },
          },
        });
        assert.equal(res.ok, false, `badCount=${badCount} should fail`);
        assert.equal(res.reason, 'lock-invalid-counter-increment');
      }
    },
  ],
  [
    '9. Concurrent submission contention: first commit wins, stale second commit fails cleanly',
    () => {
      const db = makeBaseDb();
      db.locks[H1] = { urlHash: H1, submissionCount: 1, lastUid: 'init', lastSubmissionId: 'init__task-x-share__once', updatedAt: '2026-12-20T00:00:00Z' };
      const subA = makePendingSub('alice', 'task-x-share', 'once', H1);
      const subB = makePendingSub('bob', 'task-x-share', 'once', H1);

      // Both clients read submissionCount=1 and build batches proposing submissionCount=2
      const first = evalBatchCommit(db, aliceAuth, {
        submissions: { [subA.submissionId]: subA },
        locks: {
          [H1]: { urlHash: H1, submissionCount: 2, lastUid: 'alice', lastSubmissionId: subA.submissionId, updatedAt: REQ_TIME },
        },
      });
      assert.equal(first.ok, true);

      const second = evalBatchCommit(first.afterDb!, bobAuth, {
        submissions: { [subB.submissionId]: subB },
        locks: {
          [H1]: { urlHash: H1, submissionCount: 2, lastUid: 'bob', lastSubmissionId: subB.submissionId, updatedAt: REQ_TIME },
        },
      });
      assert.equal(second.ok, false);
      assert.equal(second.reason, 'lock-invalid-counter-increment');
      assert.equal(first.afterDb!.locks[H1].submissionCount, 2);
      assert.equal(first.afterDb!.submissions[subB.submissionId], undefined);
    },
  ],
  [
    '10. Rank-tier boundaries, negative, non-int, and overflow rejected',
    () => {
      const db = makeBaseDb();
      for (const pts of [0, 9, 10, 29, 30, 74, 75, 149, 150, 500]) {
        assert.equal(expectedRankTier(pts), computeRankTier(pts));
      }
      for (const badPts of [-1, 10.5, 10_000_001, '100' as unknown as number]) {
        const res = evalBatchCommit(db, adminAuth, {
          profiles: {
            alice: { ...db.profiles.alice, totalPoints: badPts, rankTier: 'Explorer', updatedAt: REQ_TIME },
          },
        });
        assert.equal(res.ok, false, `badPts=${String(badPts)} should fail`);
      }
    },
  ],
  [
    '11. User attempting arbitrary rank self-elevation during daily check-in rejected',
    () => {
      const db = makeBaseDb();
      const elevated = evalBatchCommit(db, aliceAuth, {
        profiles: {
          alice: {
            ...db.profiles.alice,
            totalPoints: 10,
            dailyPoints: 2,
            weeklyPoints: 2,
            monthlyPoints: 2,
            dailyPeriodKey: '2026-12-24',
            completedCount: 2,
            streakDays: 2,
            lastCheckInDate: '2026-12-24',
            rankTier: 'Vanguard', // Should be Analyst for 10 pts
            updatedAt: REQ_TIME,
          },
        },
      });
      assert.equal(elevated.ok, false);
      assert.equal(elevated.reason, 'checkin-mismatched-rank-tier');

      const validCheckIn = evalBatchCommit(db, aliceAuth, {
        profiles: {
          alice: {
            ...db.profiles.alice,
            totalPoints: 10,
            dailyPoints: 2,
            weeklyPoints: 2,
            monthlyPoints: 2,
            dailyPeriodKey: '2026-12-24',
            completedCount: 2,
            streakDays: 2,
            lastCheckInDate: '2026-12-24',
            rankTier: 'Analyst',
            updatedAt: REQ_TIME,
          },
        },
      });
      assert.equal(validCheckIn.ok, true, validCheckIn.reason);
    },
  ],
  [
    '12. Admin permissions preserved; suspend toggle works on legacy profile; mismatched admin rank blocked',
    () => {
      const db = makeBaseDb();
      // Admin suspend toggle on legacy inconsistent profile still succeeds
      const suspendLegacy = evalBatchCommit(db, adminAuth, {
        profiles: {
          legacy: { ...db.profiles.legacy, suspended: true, updatedAt: REQ_TIME },
        },
      });
      assert.equal(suspendLegacy.ok, true, suspendLegacy.reason);

      // Admin points adjustment with matching rank succeeds
      const validAdj = evalBatchCommit(db, adminAuth, {
        profiles: {
          alice: { ...db.profiles.alice, totalPoints: 75, rankTier: 'Strategist', updatedAt: REQ_TIME },
        },
      });
      assert.equal(validAdj.ok, true, validAdj.reason);

      // Admin points update with mismatched rank fails
      const badAdj = evalBatchCommit(db, adminAuth, {
        profiles: {
          alice: { ...db.profiles.alice, totalPoints: 75, rankTier: 'Explorer', updatedAt: REQ_TIME },
        },
      });
      assert.equal(badAdj.ok, false);
      assert.equal(badAdj.reason, 'admin-mismatched-rank-tier');
    },
  ],
];

let passed = 0;
for (const [name, fn] of tests) {
  fn();
  passed += 1;
}

console.log(`Passed ${passed}/${tests.length} offline rule-logic simulation tests (rank-tier + evidence-lock Option A).`);
console.log('NOTE: Live Firestore Rules Emulator execution is BLOCKED (Java/JVM unavailable in this environment).');
