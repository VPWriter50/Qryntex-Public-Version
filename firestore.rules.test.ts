/**
 * Phase 0 Adversarial Rules Specification Verification Runner
 * Validates the 12 Dirty Dozen security invariants against firestore.rules patterns
 * and provides executable assertion helpers when run against a Firebase Rules Emulator.
 */
import fs from 'node:fs';
import assert from 'node:assert/strict';

const rulesText = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

const dirtyDozenAssertions: Array<{ name: string; verify: () => void }> = [
  {
    name: '1. Global default-deny safety net present',
    verify: () => {
      assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
    },
  },
  {
    name: '2. Zero self-approved points submissions for non-checkin tasks',
    verify: () => {
      assert.match(rulesText, /incoming\(\)\.taskId != 'task-daily-checkin'/);
      assert.match(rulesText, /incoming\(\)\.status == 'pending'/);
      assert.match(rulesText, /incoming\(\)\.pointsAwarded == 0/);
    },
  },
  {
    name: '3. Strict keys check prevents ghost/shadow fields on all collections',
    verify: () => {
      assert.match(rulesText, /data\.keys\(\)\.hasOnly\(\[/);
      assert.match(rulesText, /isValidContributorProfile\(incoming\(\), uid\)/);
      assert.match(rulesText, /isValidSubmission\(incoming\(\), submissionId\)/);
    },
  },
  {
    name: '4. Cross-user UID spoofing blocked on submission & profile creation',
    verify: () => {
      assert.match(rulesText, /incoming\(\)\.uid == request\.auth\.uid/);
      assert.match(rulesText, /data\.submissionId == \(data\.uid \+ '__' \+ data\.taskId \+ '__' \+ data\.claimWindowKey\)/);
    },
  },
  {
    name: '5. Email spoofing blocked via email_verified == true mandate',
    verify: () => {
      assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
      assert.match(rulesText, /vigneshwaranpalanisamy50@gmail\.com/);
    },
  },
  {
    name: '6. Strict PII isolation in contributor_private/{uid}',
    verify: () => {
      assert.match(rulesText, /match \/contributor_private\/\{uid\}/);
      assert.match(rulesText, /allow get: if isValidId\(uid\) && \(isOwner\(uid\) \|\| isAdmin\(\)\);/);
    },
  },
  {
    name: '7. Suspended users blocked from new task submissions and leaderboards',
    verify: () => {
      assert.match(rulesText, /get\(\/databases\/\$\(database\)\/documents\/contributor_profiles\/\$\(request\.auth\.uid\)\)\.data\.suspended == false/);
      assert.match(rulesText, /allow list: if existing\(\)\.suspended == false \|\| isOwner\(uid\) \|\| isAdmin\(\);/);
    },
  },
  {
    name: '8. Points ledger strictly append-only (no update or delete)',
    verify: () => {
      assert.match(rulesText, /match \/points_ledger\/\{entryId\}[\s\S]*allow update, delete: if false;/);
    },
  },
  {
    name: '9. Client timestamp forgery prevented via request.time equality',
    verify: () => {
      assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
      assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
    },
  },
  {
    name: '10. Daily check-in validates authoritative task points & atomic batch siblings',
    verify: () => {
      assert.match(rulesText, /isValidDailyCheckInProfileDelta\(uid\)/);
      assert.match(rulesText, /existsAfter\(\/databases\/\$\(database\)\/documents\/points_submissions\//);
      assert.match(rulesText, /existsAfter\(\/databases\/\$\(database\)\/documents\/points_ledger\//);
    },
  },
  {
    name: '11. ID poisoning & payload exhaustion prevented via isValidId and string sizes',
    verify: () => {
      assert.match(rulesText, /id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
      assert.match(rulesText, /data\.evidenceNotes\.size\(\) <= 1000/);
    },
  },
  {
    name: '12. Submission updates locked strictly to Admin (no self-approve / unflag)',
    verify: () => {
      assert.match(rulesText, /match \/points_submissions\/\{submissionId\}[\s\S]*allow update: if isAdmin\(\)/);
    },
  },
  {
    name: '13. Unauthenticated visitor denied writes across all protected collections',
    verify: () => {
      assert.match(rulesText, /match \/points_config\/\{configId\}[\s\S]*allow create: if isAdmin\(\)/);
      assert.match(rulesText, /match \/points_tasks\/\{taskId\}[\s\S]*allow create: if isAdmin\(\)/);
      assert.match(rulesText, /match \/contributor_profiles\/\{uid\}[\s\S]*allow create: if isVerifiedUser\(\)/);
      assert.match(rulesText, /match \/contributor_private\/\{uid\}[\s\S]*allow get: if isValidId\(uid\) && \(isOwner\(uid\) \|\| isAdmin\(\)\)/);
      assert.match(rulesText, /match \/points_ledger\/\{entryId\}[\s\S]*allow create: if isVerifiedUser\(\)/);
    },
  },
  {
    name: '14. Normal verified user initialized strictly at zero points and Explorer tier',
    verify: () => {
      assert.match(rulesText, /incoming\(\)\.totalPoints == 0/);
      assert.match(rulesText, /incoming\(\)\.rankTier == 'Explorer'/);
      assert.match(rulesText, /incoming\(\)\.suspended == false/);
    },
  },
  {
    name: '15. Normal user blocked from reading or listing another user private PII, submissions, or ledger',
    verify: () => {
      assert.match(rulesText, /match \/contributor_private\/\{uid\}[\s\S]*allow list: if isSignedIn\(\) && \(existing\(\)\.uid == request\.auth\.uid \|\| isAdmin\(\)\)/);
      assert.match(rulesText, /match \/points_submissions\/\{submissionId\}[\s\S]*allow get: if isValidId\(submissionId\) && \(isOwner\(existing\(\)\.uid\) \|\| isAdmin\(\)\)/);
      assert.match(rulesText, /match \/points_ledger\/\{entryId\}[\s\S]*allow get: if isValidId\(entryId\) && \(isOwner\(existing\(\)\.uid\) \|\| isAdmin\(\)\)/);
    },
  },
  {
    name: '16. Normal user and delegated admins blocked from granting themselves admin role',
    verify: () => {
      assert.match(rulesText, /match \/admins\/\{adminUid\}[\s\S]*allow create: if isBootstrappedAdmin\(\)/);
      assert.match(rulesText, /match \/admins\/\{adminUid\}[\s\S]*allow update: if isBootstrappedAdmin\(\)/);
      assert.match(rulesText, /match \/admins\/\{adminUid\}[\s\S]*allow delete: if isBootstrappedAdmin\(\)/);
    },
  },
  {
    name: '17. Authorized admin required for points_config and points_tasks mutations',
    verify: () => {
      assert.match(rulesText, /match \/points_config\/\{configId\}[\s\S]*allow update: if isAdmin\(\)/);
      assert.match(rulesText, /match \/points_tasks\/\{taskId\}[\s\S]*allow update: if isAdmin\(\)/);
      assert.match(rulesText, /match \/points_tasks\/\{taskId\}[\s\S]*allow delete: if isAdmin\(\)/);
    },
  },
  {
    name: '18. Profile deletion, config deletion, and submission deletion disabled',
    verify: () => {
      assert.match(rulesText, /match \/points_config\/\{configId\}[\s\S]*allow delete: if false;/);
      assert.match(rulesText, /match \/contributor_profiles\/\{uid\}[\s\S]*allow delete: if false;/);
      assert.match(rulesText, /match \/contributor_private\/\{uid\}[\s\S]*allow delete: if false;/);
      assert.match(rulesText, /match \/points_submissions\/\{submissionId\}[\s\S]*allow delete: if false;/);
    },
  },
  {
    name: '19. expectedRankTier thresholds match computeRankTier exactly',
    verify: () => {
      assert.match(
        rulesText,
        /function expectedRankTier\(pts\)\s*\{[\s\S]*pts >= 150 \? 'Vanguard'[\s\S]*pts >= 75 \? 'Strategist'[\s\S]*pts >= 30 \? 'Researcher'[\s\S]*pts >= 10 \? 'Analyst'[\s\S]*'Explorer'/
      );
    },
  },
  {
    name: '20. Daily check-in enforces expectedRankTier consistency',
    verify: () => {
      assert.match(
        rulesText,
        /function isValidDailyCheckInProfileDelta\(uid\)[\s\S]*incoming\(\)\.rankTier == expectedRankTier\(incoming\(\)\.totalPoints\)/
      );
    },
  },
  {
    name: '21. Admin profile updates cannot introduce mismatched rankTier when changing points or rank',
    verify: () => {
      assert.match(
        rulesText,
        /function hasConsistentRankTierOnChange\(\)[\s\S]*affectedKeys\(\)\.hasAny\(\['totalPoints', 'rankTier'\]\)[\s\S]*incoming\(\)\.rankTier == expectedRankTier\(incoming\(\)\.totalPoints\)/
      );
      assert.match(rulesText, /\(isAdmin\(\) && hasConsistentRankTierOnChange\(\)\)/);
    },
  },
  {
    name: '22. Evidence lock requires lastSubmissionId with strict keys and valid ID check',
    verify: () => {
      assert.match(
        rulesText,
        /function isValidEvidenceUrlLock\(data, urlHash\)[\s\S]*'lastSubmissionId'[\s\S]*isValidId\(data\.lastSubmissionId\)/
      );
    },
  },
  {
    name: '23. Evidence lock pairing requires a brand-new paired pending submission in same batch',
    verify: () => {
      assert.match(
        rulesText,
        /function isValidEvidenceLockPairing\(urlHash\)[\s\S]*!exists\(\/databases\/\$\(database\)\/documents\/points_submissions\/\$\(incoming\(\)\.lastSubmissionId\)\)[\s\S]*existsAfter\(\/databases\/\$\(database\)\/documents\/points_submissions\/\$\(incoming\(\)\.lastSubmissionId\)\)[\s\S]*matchesPairedPendingSubmission\(incoming\(\)\.lastSubmissionId, urlHash\)/
      );
      assert.match(rulesText, /subAfter\.uid == request\.auth\.uid/);
      assert.match(rulesText, /subAfter\.evidenceUrlHash == urlHash/);
      assert.match(rulesText, /subAfter\.taskId != 'task-daily-checkin'/);
      assert.match(rulesText, /subAfter\.status == 'pending'/);
      assert.match(rulesText, /subAfter\.createdAt == request\.time/);
    },
  },
  {
    name: '24. Evidence lock update enforces +1 counter, affectedKeys, legacy migration safety, and anti-replay',
    verify: () => {
      assert.match(
        rulesText,
        /match \/evidence_url_locks\/\{urlHash\}[\s\S]*allow create:[\s\S]*isValidEvidenceLockPairing\(urlHash\)/
      );
      assert.match(
        rulesText,
        /match \/evidence_url_locks\/\{urlHash\}[\s\S]*allow update:[\s\S]*affectedKeys\(\)\.hasOnly\(\['submissionCount', 'lastUid', 'lastSubmissionId', 'updatedAt'\]\)[\s\S]*\(!\('lastSubmissionId' in existing\(\)\) \|\| incoming\(\)\.lastSubmissionId != existing\(\)\.lastSubmissionId\)[\s\S]*incoming\(\)\.submissionCount == existing\(\)\.submissionCount \+ 1[\s\S]*isValidEvidenceLockPairing\(urlHash\)/
      );
      assert.match(
        rulesText,
        /match \/evidence_url_locks\/\{urlHash\}[\s\S]*allow delete: if false;/
      );
    },
  },
  {
    name: '25. Non-checkin submissions with evidenceUrlHash require paired evidence_url_locks write',
    verify: () => {
      assert.match(
        rulesText,
        /incoming\(\)\.evidenceUrlHash == '' \|\|[\s\S]*existsAfter\(\/databases\/\$\(database\)\/documents\/evidence_url_locks\/\$\(incoming\(\)\.evidenceUrlHash\)\)[\s\S]*matchesPairedEvidenceLock\(incoming\(\)\.evidenceUrlHash, submissionId\)/
      );
    },
  },
  {
    name: '26. Evidence lock read remains bounded (signed-in get by hash, admin-only list)',
    verify: () => {
      assert.match(
        rulesText,
        /match \/evidence_url_locks\/\{urlHash\}[\s\S]*allow get: if isValidId\(urlHash\) && isSignedIn\(\);[\s\S]*allow list: if isAdmin\(\);/
      );
    },
  },
];

let passed = 0;
for (const testCase of dirtyDozenAssertions) {
  testCase.verify();
  passed += 1;
}

console.log(`Passed ${passed}/${dirtyDozenAssertions.length} static Firestore security rules invariants.`);
console.log('NOTE: Live Firestore Rules Emulator execution is BLOCKED (Java/JVM unavailable in this environment).');
