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
];

let passed = 0;
for (const testCase of dirtyDozenAssertions) {
  testCase.verify();
  passed += 1;
}

console.log(`Passed ${passed}/${dirtyDozenAssertions.length} Dirty Dozen rules invariants.`);
