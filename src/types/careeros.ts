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

export interface SkillNode {
  id: string;
  name: string;
  category: SkillCategory;
  level: number; // 0 to 100
  verified: boolean;
  custom?: boolean;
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
  targetSkillId: string;
  skillBoost: number;
  summary: string;
  keyTakeaways: string[];
  completed: boolean;
  quizQuestion: string;
  quizOptions: string[];
  correctIndex: number;
}

export interface ProjectProof {
  id: string;
  title: string;
  description: string;
  architectureSpec: string;
  techStack: string[];
  skillIds: string[];
  repoUrl?: string;
  verified: boolean;
  architectureReview?: string;
  resumeBullet: string;
  custom?: boolean;
}

export interface Opportunity {
  id: string;
  title: string;
  organizer: string;
  type: 'Hackathon' | 'Open Source' | 'Fellowship';
  deadline: string;
  prizeOrOutcome: string;
  requiredSkills: string[];
  teamNeed: string;
  matchedPeers: string[];
  joined: boolean;
  notes?: string;
}

export interface JobRole {
  id: string;
  company: string;
  role: string;
  location: string;
  stipend: string;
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
  isError?: boolean;
  retryPrompt?: string;
  createdAt?: string;
}

export interface CareerGraph {
  studentName: string;
  studentEmail: string;
  collegeYear: string;
  university: string;
  portfolioUrl?: string;
  headlineOverride?: string;
  outreachOverride?: string;
  isSampleData?: boolean;
  northStarRole: string;
  roleSimulations: RoleSimulation[];
  skills: SkillNode[];
  roadmap: RoadmapStep[];
  learningModules: LearningModule[];
  projects: ProjectProof[];
  opportunities: Opportunity[];
  jobs: JobRole[];
  events: AgentEvent[];
}

export interface FeedbackSubmission {
  id: string;
  category: 'bug' | 'feature' | 'content' | 'general';
  message: string;
  createdAt: string;
}
