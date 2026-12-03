import { INITIAL_CAREER_GRAPH } from '../data/initialGraph';
import type {
  CareerGraph,
  ChatMessage,
  FeedbackSubmission,
  InterviewRecord,
  ModuleId,
  ThemeMode,
} from '../types/careeros';

export const GRAPH_STORAGE_KEY = 'careeros-graph-v1';
export const CHAT_STORAGE_KEY = 'careeros-chat-v1';
export const INTERVIEW_STORAGE_KEY = 'careeros-interviews-v1';
export const THEME_STORAGE_KEY = 'careeros-theme-v1';
export const ONBOARDING_STORAGE_KEY = 'careeros-onboarding-dismissed-v1';
export const FEEDBACK_STORAGE_KEY = 'careeros-feedback-v1';
export const ACTIVE_MODULE_STORAGE_KEY = 'careeros-active-module-v1';

const VALID_MODULES: ModuleId[] = [
  'discover',
  'roadmap',
  'learn',
  'build',
  'opportunities',
  'identity',
  'jobs',
];

export const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-welcome',
    role: 'agent',
    content:
      'Your **Student Career Graph** is active.\n\n- Pass a concept check in **3. Learn** to boost Redis or RAG proficiency.\n- Verify a repository in **4. Build** to inject metrics-ready bullets into your ATS resume.\n- Practice role interviews in **7. Jobs** grounded in your live verified stack.',
    actionLabel: 'Inspect My Roadmap',
    actionModule: 'roadmap',
    citations: ['Discover', 'Learn', 'Build'],
  },
];

export function cloneInitialGraph(): CareerGraph {
  return JSON.parse(JSON.stringify(INITIAL_CAREER_GRAPH)) as CareerGraph;
}

export function sanitizeSafeHttpUrl(raw?: string): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject invalid URLs
  }
  return undefined;
}

export function isValidCareerGraph(candidate: unknown): candidate is CareerGraph {
  if (!candidate || typeof candidate !== 'object') return false;
  const g = candidate as Partial<CareerGraph>;
  if (
    typeof g.studentName !== 'string' ||
    !g.studentName.trim() ||
    typeof g.northStarRole !== 'string' ||
    !g.northStarRole.trim() ||
    !Array.isArray(g.skills) ||
    !Array.isArray(g.roadmap) ||
    !Array.isArray(g.learningModules) ||
    !Array.isArray(g.projects) ||
    !Array.isArray(g.opportunities) ||
    !Array.isArray(g.jobs)
  ) {
    return false;
  }

  const skillsValid = g.skills.every(
    (s) =>
      s &&
      typeof s === 'object' &&
      typeof s.id === 'string' &&
      typeof s.name === 'string' &&
      typeof s.level === 'number' &&
      Number.isFinite(s.level)
  );
  const projectsValid = g.projects.every(
    (p) =>
      p &&
      typeof p === 'object' &&
      typeof p.id === 'string' &&
      typeof p.title === 'string' &&
      Array.isArray(p.techStack) &&
      Array.isArray(p.skillIds)
  );
  const jobsValid = g.jobs.every(
    (j) =>
      j &&
      typeof j === 'object' &&
      typeof j.id === 'string' &&
      typeof j.company === 'string' &&
      typeof j.role === 'string' &&
      Array.isArray(j.requiredSkillIds)
  );

  return skillsValid && projectsValid && jobsValid;
}

export function sanitizeImportedGraph(parsed: CareerGraph): CareerGraph {
  const base = cloneInitialGraph();
  return {
    ...base,
    ...parsed,
    portfolioUrl: sanitizeSafeHttpUrl(parsed.portfolioUrl),
    projects: parsed.projects.map((p) => ({
      ...p,
      repoUrl: sanitizeSafeHttpUrl(p.repoUrl),
    })),
    events: Array.isArray(parsed.events) ? parsed.events : base.events,
  };
}

export function loadInitialGraph(): CareerGraph {
  try {
    const saved = localStorage.getItem(GRAPH_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as unknown;
      if (isValidCareerGraph(parsed)) {
        return sanitizeImportedGraph(parsed);
      }
    }
  } catch {
    // Fall back safely
  }
  return cloneInitialGraph();
}

export function loadChatMessages(): ChatMessage[] {
  try {
    const saved = localStorage.getItem(CHAT_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as ChatMessage[];
      }
    }
  } catch {
    // Fall back safely
  }
  return INITIAL_MESSAGES;
}

export function loadInterviewHistory(): Record<string, InterviewRecord[]> {
  try {
    const saved = localStorage.getItem(INTERVIEW_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as unknown;
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, InterviewRecord[]>;
      }
    }
  } catch {
    // Fall back safely
  }
  return {};
}

export function loadThemePreference(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
    // Default to dark navy visual identity
  }
  return 'dark';
}

export function loadActiveModule(): ModuleId {
  try {
    const saved = localStorage.getItem(ACTIVE_MODULE_STORAGE_KEY);
    if (saved && VALID_MODULES.includes(saved as ModuleId)) {
      return saved as ModuleId;
    }
  } catch {
    // Default discover
  }
  return 'discover';
}

export function loadOnboardingDismissed(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function loadFeedbackHistory(): FeedbackSubmission[] {
  try {
    const saved = localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as unknown;
      if (Array.isArray(parsed)) return parsed as FeedbackSubmission[];
    }
  } catch {
    // Ignore
  }
  return [];
}

export function safeJsonDownload(filename: string, content: string, mimeType = 'application/json') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
