# QRYNTEX Points & Community Engagement Programme — Security Specification

## 1. Core Data Invariants
1. **Zero Unverified Point Minting:** Regular contributors can NEVER create an already-`approved` submission for standard social/research tasks (`status` MUST be `'pending'`, `pointsAwarded` MUST be `0`), nor can they directly edit `totalPoints`, `dailyPoints`, `weeklyPoints`, `monthlyPoints`, `completedCount`, or `suspended` on `contributor_profiles` outside of the strictly server-verified Daily Check-In atomic batch.
2. **Authoritative Point Lookup:** On Daily Check-In, the client cannot specify an arbitrary point reward; `firestore.rules` reads `/points_tasks/task-daily-checkin` via `get()` and requires `pointsAwarded == task.points` and `incoming().totalPoints == existing().totalPoints + task.points`, while simultaneously verifying `existsAfter(...)` on both `/points_submissions/{subId}` and `/points_ledger/{entryId}`.
3. **Duplicate Claim Prevention:** Every claim uses a deterministic document ID `{uid}__{taskId}__{claimWindowKey}` matched strictly against path `submissionId`. Simultaneous or repeated claims within the same task window hit an atomic `create` collision and are rejected.
4. **Immutable Audit Ledger:** `/points_ledger` records are strictly append-only (`allow update, delete: if false`). Every manual adjustment or task reward permanently records `adjustedBy` and `reason`.
5. **Strict PII Isolation:** Contributor email addresses and private social handles reside exclusively in `/contributor_private/{uid}` (`allow read, write: if isOwner(uid) || isAdmin()`). Public `/contributor_profiles/{uid}` never stores `email` or private fields, and suspended accounts are hidden from public `list` queries (`existing().suspended == false`).
6. **Email Verification Enforcement:** All administrative checks (`vigneshwaranpalanisamy50@gmail.com` or delegated `/admins/{uid}`) and all user write operations strictly require `request.auth.token.email_verified == true`.
7. **Terminal State Locking:** Users cannot modify `/points_submissions/{submissionId}` after creation (cannot overwrite `rejectionReason`, clear `flagged`, or alter `status`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Approved Submission Spoof (`points_submissions` create):**
   `{ "submissionId": "u1__task-research__once", "uid": "u1", "taskId": "task-research", "claimWindowKey": "once", "status": "approved", "pointsAwarded": 500 }` -> Must fail (`status != 'pending'`, `pointsAwarded != 0`).
2. **Profile Balance Inflation (`contributor_profiles` update):**
   Authenticated as `u1` updating `/contributor_profiles/u1` with `{ "totalPoints": 99999 }` -> Must fail (unauthorized affected keys / missing atomic check-in proof).
3. **Ghost Field Shadow Injection (`contributor_profiles` create):**
   `{ "uid": "u1", "displayName": "Alice", "photoUrl": "", "rankTier": "Explorer", "isAdmin": true, "totalPoints": 0, ... }` -> Must fail (`keys().hasOnly(...)` rejects `isAdmin`).
4. **Cross-User Identity Spoofing (`points_submissions` create):**
   Authenticated as `u1` submitting `{ "uid": "u2", "taskId": "task-x-follow", ... }` at `u1__task-x-follow__once` or `u2__task-x-follow__once` -> Must fail (`uid == request.auth.uid`).
5. **Email Spoof Attack (Unverified Admin Email):**
   Token `{ "email": "vigneshwaranpalanisamy50@gmail.com", "email_verified": false }` attempting to write `/points_tasks/task-x-follow` -> Must fail (`email_verified == true` missing).
6. **PII Blanket Read Attack (`contributor_private` get/list):**
   Authenticated as `u1` requesting `getDoc(doc(db, 'contributor_private', 'u2'))` or listing `/contributor_private` -> Must fail (`isOwner` / `isAdmin` check fails).
7. **Suspended User Bypass (`points_submissions` create):**
   Authenticated as suspended user `u_suspended` trying to submit a claim or daily check-in -> Must fail (`get(/contributor_profiles/uid).data.suspended == false` check fails).
8. **Ledger Tampering / Deletion (`points_ledger` update/delete):**
   Authenticated user or admin attempting `updateDoc` or `deleteDoc` on `/points_ledger/entry_1` -> Must fail (`allow update, delete: if false`).
9. **Client Timestamp Forgery (`points_submissions` create):**
   `{ ..., "createdAt": "2020-01-01T00:00:00Z" }` -> Must fail (`incoming().createdAt == request.time`).
10. **Daily Check-In Replay / Overclaim (`contributor_profiles` + `points_submissions` batch):**
    User attempts daily check-in twice on the same UTC date or sets `pointsAwarded: 100` instead of `task-daily-checkin.points` -> Must fail (deterministic ID collision + `get()` task point mismatch).
11. **Oversized ID / String Poisoning (DoS / Denial of Wallet):**
    Document ID of 200+ characters or `evidenceNotes` of 10,000 characters -> Must fail (`isValidId()` <= 128 chars, `evidenceNotes.size() <= 1000`).
12. **Submission Unflag / Self-Approve Update:**
    User `u1` attempts `updateDoc` on their own flagged/rejected submission `{ "flagged": false, "status": "approved" }` -> Must fail (`points_submissions` updates restricted strictly to `isAdmin()`).
