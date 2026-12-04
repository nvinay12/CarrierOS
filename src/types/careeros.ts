export type ModuleId =
  | 'discover'
  | 'roadmap'
  | 'learn'
  | 'build'
  | 'opportunities'
  | 'identity'
  | 'jobs';

export type SkillCategory = 'Backend' | 'AI/ML' | 'Frontend' | 'Core CS';

export type ThemeMode = 'light' | 'dark';

export type LearningStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Passed'
  | 'Retake Available'
  | 'Verified';

export type ProjectWorkflowStage =
  | 'Idea'
  | 'In Progress'
  | 'Submitted'
  | 'Under Review'
  | 'Verified';

export type JobApplicationStatus =
  | 'Not Started'
  | 'Saved'
  | 'Preparing'
  | 'Ready to Apply'
  | 'Applied'
  | 'Interview'
  | 'Rejected'
  | 'Archived';

export type WorkMode = 'Remote' | 'Hybrid' | 'On-site';

export type EvaluationStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'tests_failed'
  | 'build_failed'
  | 'dependency_error'
  | 'repository_access_error'
  | 'timeout'
  | 'unsupported_project'
  | 'parser_error'
  | 'cancelled';

export interface PreflightCheckItem {
  key:
    | 'repository_accessibility'
    | 'language_framework'
    | 'package_manager'
    | 'lockfile'
    | 'runtime_version'
    | 'environment_variables'
    | 'docker_availability'
    | 'database_or_redis'
    | 'test_command'
    | 'timeout_configuration';
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface PreflightDiagnostics {
  checkedAt: string;
  repositoryUrl: string;
  branchOrCommit: string;
  resolvedCommitSha: string;
  canEvaluate: boolean;
  blockingErrorStatus?: EvaluationStatus;
  blockingReason?: string;
  checks: PreflightCheckItem[];
}

export interface EvaluationValidationResult {
  valid: boolean;
  testCommandStarted: boolean;
  buildSucceeded: boolean;
  testsDiscovered: number | null;
  validExitStatus: boolean;
  exitCode: number | null;
  outputParsed: boolean;
  hasTestCounts: boolean;
  schemaValid: boolean;
  commitRecorded: boolean;
  failedChecks: string[];
}

export interface EvaluationAttemptRecord {
  evaluationId: string;
  userId: string;
  projectId: string;
  repositoryUrl: string;
  commitShaOrBranch: string;
  branch?: string;
  timestamp: string;
  startedAt: string;
  attemptSequence: number;
  attemptNumber: number;
  idempotencyKey: string;
  targetSkill: string;
  affectedSkillIds: string[];
  evaluationStatus: EvaluationStatus;
  buildStatus: 'passed' | 'failed' | 'skipped' | 'not_required';
  dependencyStatus: 'installed' | 'failed' | 'cached' | 'unavailable';
  rawTestOutput: string;
  testsDiscovered: number | null;
  passedTests: number | null;
  failedTests: number | null;
  skippedTests: number | null;
  scoreBeforeEvaluation: number;
  scoreAfterEvaluation: number | null;
  scoreBeforeMap: Record<string, number>;
  scoreAfterMap?: Record<string, number>;
  scoreSource:
    | 'verified_test_suite'
    | 'explicit_zero_score_test_suite'
    | 'preserved_on_error'
    | 'preserved_non_completed'
    | 'superseded_by_newer_run';
  errorMessage?: string;
  userFriendlySummary: string;
  evaluatorVersion: string;
  graphVersionAtStart: number;
  validation: EvaluationValidationResult;
  preflight?: PreflightDiagnostics;
  serverValidated?: boolean;
}

export interface SkillNode {
  id: string;
  name: string;
  category: SkillCategory;
  level: number; // 0 to 100 composite proficiency
  verified: boolean; // true when backed by verified project/applied proof
  custom?: boolean;
  conceptScore?: number; // 0 to 100 from Concept Checks
  appliedScore?: number; // 0 to 100 from practice / self-calibration
  verifiedScore?: number; // 0 to 100 from verified Proof-of-Work projects
  bestVerifiedScore?: number; // Highest verified score preserved across infra errors
  lastEvaluatedCommit?: string;
  lastEvaluatedAt?: string;
  scoreSource?: string;
}

export interface RoleSimulation {
  role: string;
  summary: string;
  dayInLife: string;
  salaryRange: string;
  entryBarrier: 'Moderate' | 'High' | 'Selective';
  marketDemand: string;
  prioritySkillIds: string[];
}

export interface RoadmapStep {
  id: string;
  phase: string;
  title: string;
  description: string;
  requiredSkillIds: string[];
  dependsOnIds: string[];
  status: 'completed' | 'active' | 'locked';
  estimatedWeeks: number;
  deliverable: string;
}

export interface LearningModule {
  id: string;
  title: string;
  provider: string;
  duration: string;
  difficulty?: 'Beginner' | 'Intermediate' | 'Advanced';
  recommendedReason?: string;
  targetSkillId: string;
  skillBoost: number; // Concept boost points
  summary: string;
  keyTakeaways: string[];
  completed: boolean;
  status?: LearningStatus;
  quizQuestion: string;
  quizOptions: string[];
  correctIndex: number;
  quizExplanation?: string;
  lastAttemptCorrect?: boolean;
  lastAttemptAt?: string;
}

export interface ProjectChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface ProjectVerificationReport {
  detectedTechnologies: string[];
  architectureStrengths: string[];
  missingEvidence: string[];
  qualityConcerns: string[];
  analyzedAt: string;
}

export interface ProjectProof {
  id: string;
  title: string;
  description: string;
  architectureSpec: string;
  requirements?: string[];
  expectedDeliverables?: string[];
  techStack: string[];
  skillIds: string[];
  repoUrl?: string;
  branchOrCommit?: string;
  testCommand?: string;
  timeoutSeconds?: number;
  workflowStage?: ProjectWorkflowStage;
  checklist?: ProjectChecklistItem[];
  verified: boolean;
  architectureReview?: string;
  verificationReport?: ProjectVerificationReport;
  lastEvaluationId?: string;
  resumeBullet: string;
  bulletApproved?: boolean;
  isAiDraftBullet?: boolean;
  custom?: boolean;
}

export interface Opportunity {
  id: string;
  title: string;
  organizer: string;
  type: 'Hackathon' | 'Open Source' | 'Fellowship';
  source?: string;
  isSample?: boolean;
  lastUpdated?: string;
  location?: string;
  workMode?: WorkMode;
  deadline: string;
  applicationUrl?: string;
  prizeOrOutcome: string;
  requiredSkills: string[];
  teamNeed: string;
  matchedPeers: string[];
  joined: boolean;
  applicationStatus?: JobApplicationStatus;
  notes?: string;
}

export interface JobRole {
  id: string;
  company: string;
  role: string;
  location: string;
  workMode?: WorkMode;
  stipend: string;
  source?: string;
  isSample?: boolean;
  lastUpdated?: string;
  deadline?: string;
  applicationUrl?: string;
  applicationStatus?: JobApplicationStatus;
  coverNoteDraft?: string;
  appliedAt?: string;
  requiredSkillIds: string[];
  jdHighlights: string[];
  applied: boolean;
  saved?: boolean;
  custom?: boolean;
  interviewQuestion: string;
}

export interface InterviewEvaluation {
  score: number;
  summary: string;
  strengths: string[];
  improvements: string[];
}

export interface InterviewRecord {
  id: string;
  jobId: string;
  question: string;
  answer: string;
  evaluation: InterviewEvaluation;
  evaluatedAt: string;
}

export interface AgentEvent {
  id: string;
  timestamp: string;
  sourceModule: string;
  message: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'agent';
  content: string;
  actionLabel?: string;
  actionModule?: ModuleId;
  citations?: string[];
  dataSources?: string[];
  isError?: boolean;
  retryPrompt?: string;
  createdAt?: string;
}

export interface CareerGraph {
  version?: number;
  studentName: string;
  studentEmail: string;
  collegeYear: string;
  university: string;
  portfolioUrl?: string;
  linkedinUrl?: string;
  summaryOverride?: string;
  headlineOverride?: string;
  outreachOverride?: string;
  achievements?: string[];
  isSampleData?: boolean;
  northStarRole: string;
  roleSimulations: RoleSimulation[];
  skills: SkillNode[];
  roadmap: RoadmapStep[];
  learningModules: LearningModule[];
  projects: ProjectProof[];
  opportunities: Opportunity[];
  jobs: JobRole[];
  evaluationHistory?: EvaluationAttemptRecord[];
  latestEvaluationSequenceByProject?: Record<string, number>;
  events: AgentEvent[];
}

export interface FeedbackSubmission {
  id: string;
  category: 'bug' | 'feature' | 'content' | 'general';
  message: string;
  createdAt: string;
}
