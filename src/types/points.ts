export type PointsPlatform = 'X' | 'LinkedIn' | 'Telegram' | 'Research' | 'System';

export type PointsCategory =
  | 'Social Engagement'
  | 'Research & Contribution'
  | 'Daily Check-In';

export type PointsActionType =
  | 'follow'
  | 'like'
  | 'repost'
  | 'comment'
  | 'share'
  | 'join'
  | 'participate'
  | 'checkin'
  | 'project_submission'
  | 'verified_info'
  | 'original_research'
  | 'bug_report'
  | 'feedback'
  | 'improvement';

export type ContributorRankTier =
  | 'Explorer'
  | 'Analyst'
  | 'Researcher'
  | 'Strategist'
  | 'Vanguard';

export type LeaderboardWindow = 'daily' | 'weekly' | 'monthly' | 'all-time';

export interface PointsConfig {
  configId: string;
  programEnabled: boolean;
  dailyCheckInEnabled: boolean;
  seeded: boolean;
  programNotice: string;
  updatedBy: string;
  updatedAtIso: string;
}

export interface PointsTask {
  taskId: string;
  title: string;
  description: string;
  platform: PointsPlatform;
  category: PointsCategory;
  actionType: PointsActionType;
  points: number;
  enabled: boolean;
  requiresEvidence: boolean;
  evidenceHint: string;
  targetUrl: string;
  cooldownHours: number;
  sortOrder: number;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export interface ContributorProfile {
  uid: string;
  displayName: string;
  photoUrl: string;
  rankTier: ContributorRankTier;
  totalPoints: number;
  dailyPoints: number;
  weeklyPoints: number;
  monthlyPoints: number;
  dailyPeriodKey: string;
  weeklyPeriodKey: string;
  monthlyPeriodKey: string;
  completedCount: number;
  pendingCount: number;
  rejectedCount: number;
  flaggedCount: number;
  streakDays: number;
  lastCheckInDate: string;
  suspended: boolean;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export interface ContributorPrivate {
  uid: string;
  email: string;
  xHandle: string;
  linkedinUrl: string;
  telegramHandle: string;
  updatedAtIso?: string;
}

export interface PointsSubmission {
  submissionId: string;
  uid: string;
  authorName: string;
  taskId: string;
  taskTitle: string;
  platform: PointsPlatform;
  claimWindowKey: string;
  evidenceUrl: string;
  evidenceUrlHash: string;
  evidenceNotes: string;
  status: 'pending' | 'approved' | 'rejected';
  pointsRequested: number;
  pointsAwarded: number;
  flagged: boolean;
  flagReason: string;
  rejectionReason: string;
  reviewedBy: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface PointsLedgerEntry {
  entryId: string;
  uid: string;
  displayName: string;
  entryType: 'task_approval' | 'daily_checkin' | 'admin_adjustment';
  taskId: string;
  submissionId: string;
  claimWindowKey: string;
  delta: number;
  reason: string;
  adjustedBy: string;
  createdAtIso: string;
}
