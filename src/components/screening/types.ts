// Shapes consumed from the screening + exclusion-reason APIs (only the fields the UI uses).

export type StageType = "TITLE_ABSTRACT" | "FULL_TEXT";
export type DecisionValue = "INCLUDE" | "EXCLUDE" | "MAYBE";
export type ScreeningKeywordCategory = "INCLUDE" | "EXCLUDE";
export const UNMATCHED_KEYWORD_GROUP = "__unmatched__";

export interface ScreeningKeyword {
  id: string;
  projectId: string;
  term: string;
  normalizedTerm: string;
  category: ScreeningKeywordCategory;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export const STAGE_LABELS: Record<StageType, string> = {
  TITLE_ABSTRACT: "Title & abstract",
  FULL_TEXT: "Full text",
};

export interface StageProgress {
  assignedCitations: number;
  decidedCitations: number;
  openConflicts: number;
  results: { total: number; included: number; excluded: number };
}

// GET /api/projects/:id/screening/stages — stage row + team-level progress.
export interface ScreeningStageSummary {
  id: string;
  type: StageType;
  reviewersPerCitation: number;
  blinded: boolean;
  maybeGeneratesConflict: boolean;
  aiShowScores: boolean;
  aiRankingEnabled: boolean;
  progress: StageProgress;
}

export interface AssignmentAdminReviewer {
  reviewer: { id: string; name: string; email: string };
  roles: string[];
  memberStatus: string;
  assignments: number;
  pending: number;
  completed: number;
  decisions: number;
}

// GET /api/projects/:id/screening/stages/:stageId/assignments (OWNER/ADMIN only).
export interface AssignmentAdminSummary {
  stage: { id: string; type: StageType; reviewersPerCitation: number };
  totals: {
    assignments: number;
    pending: number;
    completed: number;
    decisions: number;
  };
  reviewers: AssignmentAdminReviewer[];
}

// `ai` block on GET /api/projects/:id — server-side AI feature status for UI gating.
export interface ProjectAiStatus {
  enabled: boolean;
  provider: string;
  screeningModel: string;
  extractionModel: string;
}

export type PrescreenRunStatus =
  | "PENDING"
  | "SUBMITTED"
  | "COMPLETED"
  | "FAILED"
  | "CANCELED";

export interface PrescreenRun {
  id: string;
  status: PrescreenRunStatus;
  provider: string;
  model: string;
  promptVersion: string;
  totalCount: number;
  succeededCount: number;
  failedCount: number;
  error: string | null;
  usage: { inputTokens: number; outputTokens: number } | null;
  createdAt: string;
  submittedAt: string | null;
  completedAt: string | null;
  requestedBy?: { id: string; name: string };
}

// GET /api/projects/:id/screening/stages/:stageId/prescreen
export interface PrescreenListResponse {
  runs: PrescreenRun[];
  eligible: { unscored: number; unsettled: number };
}

export interface AiSuggestionSummary {
  score: number;
  suggestedDecision: DecisionValue;
  rationale: string;
}

// The citation "card" payload embedded in queue items.
export interface QueueCitation {
  id: string;
  title: string;
  authors: { family: string; given?: string; raw?: string }[] | null;
  year: number | null;
  journal: string | null;
  abstract: string | null;
  doi: string | null;
  pmid: string | null;
  url: string | null;
  sources: string[];
}

export interface QueueItem {
  assignmentId: string | null;
  citation: QueueCitation;
  // Present only in rare states (e.g. after a reopen) — the queue is my PENDING work.
  myDecision: { decision: DecisionValue } | null;
  // Present only when the stage's aiShowScores toggle is on and a suggestion exists.
  aiSuggestion: AiSuggestionSummary | null;
}

// GET /api/projects/:id/screening/stages/:stageId/queue
export interface QueueResponse {
  stage: { id: string; type: StageType };
  total: number;
  items: QueueItem[];
}

export type ScreeningNavigatorFilter =
  | "ALL"
  | "UNDECIDED"
  | "DECIDED"
  | "ONE_REVIEWER"
  | "INCLUDED"
  | "EXCLUDED";

export interface ScreeningNavigatorItem {
  assignmentId: string | null;
  assignmentStatus: "PENDING" | "COMPLETED";
  citation: QueueCitation;
  myDecision: { decision: DecisionValue; notes: string | null } | null;
  finalOutcome: "INCLUDE" | "EXCLUDE" | null;
  completedReviews: number;
  requiredReviews: number;
  canDecide: boolean;
  aiSuggestion: AiSuggestionSummary | null;
}

export interface ScreeningNavigatorResponse {
  quota: ReviewerQuota | null;
  stage: {
    id: string;
    type: StageType;
    reviewersPerCitation: number;
    blinded: boolean;
  };
  summary: {
    all: number;
    undecided: number;
    decided: number;
    oneReviewer: number;
    included: number;
    excluded: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  items: ScreeningNavigatorItem[];
}

export type AdminOverviewState =
  | "UNASSIGNED"
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "CONFLICT"
  | "INCLUDED"
  | "EXCLUDED";

export type AdminOverviewFilter = "ALL" | AdminOverviewState;

export interface AdminOverviewItem {
  citation: QueueCitation & { createdAt: string };
  state: AdminOverviewState;
  assignmentProgress: {
    assigned: number;
    completed: number;
    required: number;
  };
  reviewers: {
    id: string;
    name: string;
    email: string;
    status: "PENDING" | "COMPLETED";
  }[];
}

// GET /api/projects/:id/screening/stages/:stageId/admin-overview (OWNER/ADMIN only).
// Blind-safe: contains assignment progress and final outcomes, never reviewer decisions.
export interface AdminOverviewResponse {
  stage: {
    id: string;
    type: StageType;
    blinded: boolean;
    reviewersPerCitation: number;
  };
  summary: {
    totalEligible: number;
    unassigned: number;
    notStarted: number;
    inProgress: number;
    conflicts: number;
    included: number;
    excluded: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  items: AdminOverviewItem[];
}

// GET /api/projects/:id/exclusion-reasons?stage=TITLE_ABSTRACT|FULL_TEXT
export interface ExclusionReasonOption {
  id: string;
  label: string;
}

export interface PooledPico {
  id: string;
  title: string;
  researchQuestion: string | null;
  picoNumber: number;
}

export interface PooledQueueItem {
  id: string;
  completedReviews: number;
  requiredReviews: number;
  myDecision: { decision: DecisionValue; notes: string | null } | null;
  finalOutcome: "INCLUDE" | "EXCLUDE" | null;
  canDecide: boolean;
  needsSynchronization: boolean;
  aiLikelihood: { score: number; rationale: string } | null;
  citationIds: string[];
  citation: QueueCitation;
  picos: (PooledPico & { citationIds: string[] })[];
}

export interface GuidelineScreeningConfiguration {
  guideline: { id: string; title: string };
  pool: {
    id: string;
    name: string;
    picos: PooledPico[];
    createdAt: string;
    updatedAt: string;
  } | null;
  unpooledPicos: PooledPico[];
  allPicos: PooledPico[];
}

// GET /api/projects/:guidelineId/screening/pooled?poolId=...
export interface PooledQueueResponse {
  canManageAssignments?: boolean;
  quota: ReviewerQuota | null;
  guideline: { id: string; title: string };
  pool: { id: string; name: string };
  picos: PooledPico[];
  configuration: {
    reviewersPerCitation: number;
    blinded: boolean;
    hasLikelihoodScores: boolean;
  };
  summary: { available: number; myReviewed: number };
  adminSummary: {
    pooledAbstracts: number;
    linkedCitationRecords: number;
    overlaps: number;
    finalized: number;
    fullyReviewed: number;
    needsAdditionalReviews: number;
    unreviewed: number;
    needsSynchronization: number;
  } | null;
  pagination: ScreeningNavigatorResponse["pagination"];
  total: number;
  reasons: { label: string }[];
  items: PooledQueueItem[];
}

export interface ReviewerQuota {
  target: number | null;
  completed: number;
  remaining: number | null;
}

export type PooledNavigatorFilter = "AVAILABLE" | "MY_REVIEWED" | "ALL";

export type PooledNavigatorSort = "QUEUE" | "LIKELIHOOD";
