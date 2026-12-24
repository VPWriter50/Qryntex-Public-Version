/**
 * Pre-Approval Tests — Proposed Rank-Tier Consistency Formula
 * Mirrors the proposed Firestore rules helper `expectedRankTier(pts)` and asserts
 * exact parity with `computeRankTier(totalPoints)` across all threshold boundaries.
 * Does NOT modify firestore.rules or live user profiles.
 */
import assert from 'node:assert/strict';
import { computeRankTier } from './pointsService';
import type { ContributorRankTier } from '../types/points';

/**
 * Exact mirror of proposed firestore.rules helper:
 *   function expectedRankTier(pts) {
 *     return pts >= 150 ? 'Vanguard'
 *       : pts >= 75 ? 'Strategist'
 *       : pts >= 30 ? 'Researcher'
 *       : pts >= 10 ? 'Analyst'
 *       : 'Explorer';
 *   }
 */
function expectedRankTierProposal(pts: number): ContributorRankTier {
  if (!Number.isFinite(pts) || pts < 10) return 'Explorer';
  if (pts >= 150) return 'Vanguard';
  if (pts >= 75) return 'Strategist';
  if (pts >= 30) return 'Researcher';
  return 'Analyst';
}

const boundaryCases: Array<[number, ContributorRankTier]> = [
  [-5, 'Explorer'],
  [0, 'Explorer'],
  [9, 'Explorer'],
  [10, 'Analyst'],
  [29, 'Analyst'],
  [30, 'Researcher'],
  [74, 'Researcher'],
  [75, 'Strategist'],
  [149, 'Strategist'],
  [150, 'Vanguard'],
  [10000, 'Vanguard'],
];

let passed = 0;
for (const [pts, expected] of boundaryCases) {
  const actual = computeRankTier(pts);
  const proposed = expectedRankTierProposal(pts);
  assert.equal(actual, expected, `computeRankTier(${pts}) mismatch`);
  assert.equal(proposed, actual, `proposed rule(${pts}) diverges from computeRankTier`);
  passed += 1;
}

// Verify mismatched rank self-elevation would be rejected by equality check
assert.notEqual('Vanguard', expectedRankTierProposal(10));
assert.notEqual('Strategist', expectedRankTierProposal(0));
passed += 1;

console.log(`Passed ${passed}/${boundaryCases.length + 1} rank-tier boundary and anti-elevation tests.`);
