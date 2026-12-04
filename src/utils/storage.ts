import { INITIAL_CAREER_GRAPH } from '../data/initialGraph';
import type {
  CareerGraph,
  ChatMessage,
  FeedbackSubmission,
  InterviewRecord,
  ModuleId,
  ThemeMode,
} from '../types/careeros';
import { sanitizeSafeHttpUrl, stripDangerousObjectKeys } from './validation';

export { sanitizeSafeHttpUrl };

export const GRAPH_STORAGE_KEY = 'careeros-graph-v1';
export const PERSONAL_GRAPH_STORAGE_KEY = 'careeros-personal-graph-v1';
export const SAMPLE_GRAPH_STORAGE_KEY = 'careeros-sample-graph-v1';
export const WORKSPACE_MODE_STORAGE_KEY = 'careeros-workspace-mode-v1';
export const CHAT_STORAGE_KEY = 'careeros-chat-v1';
export const INTERVIEW_STORAGE_KEY = 'careeros-interviews-v1';
export const THEME_STORAGE_KEY = 'careeros-theme-v1';
export const ONBOARDING_STORAGE_KEY = 'careeros-onboarding-dismissed-v1';
export const ONBOARDING_COMPLETED_KEY = 'careeros-onboarding-completed-v1';
export const FEEDBACK_STORAGE_KEY = 'careeros-feedback-v1';
export const ACTIVE_MODULE_STORAGE_KEY = 'careeros-active-module-v1';

export type WorkspaceMode = 'sample' | 'personal';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore environments without localStorage
  }
  return null;
}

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
      'Your **CareerOS Coach** is connected to your live Career Graph.\n\n- Complete a module in **Learn** to build Concept Knowledge.\n- Verify a project in **Build** to turn concepts into Verified Experience and approved resume bullets.\n- Prepare for target roles in **Jobs** with transparent skill-match explanations and mock interviews.',
    actionLabel: 'Inspect My Roadmap',
    actionModule: 'roadmap',
    citations: ['Discover', 'Learn', 'Build'],
    dataSources: ['Target Role', 'Live Skill Vector', 'Roadmap Milestones', 'Project Proofs'],
  },
];

export function cloneInitialGraph(): CareerGraph {
  const cloned = JSON.parse(JSON.stringify(INITIAL_CAREER_GRAPH)) as CareerGraph;
  cloned.isSampleData = true;
  return cloned;
}

export function isValidCareerGraph(candidate: unknown): candidate is CareerGraph {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false;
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

export function sanitizeImportedGraph(parsedRaw: CareerGraph): CareerGraph {
  const parsed = stripDangerousObjectKeys(parsedRaw);
  const base = cloneInitialGraph();
  const baseLearnMap = Object.fromEntries(base.learningModules.map((m) => [m.id, m]));
  const baseJobMap = Object.fromEntries(base.jobs.map((j) => [j.id, j]));
  const baseOppMap = Object.fromEntries(base.opportunities.map((o) => [o.id, o]));

  return {
    ...base,
    ...parsed,
    studentName: String(parsed.studentName || base.studentName).trim().slice(0, 120),
    studentEmail: typeof parsed.studentEmail === 'string' ? parsed.studentEmail.trim().slice(0, 254) : base.studentEmail,
    collegeYear: typeof parsed.collegeYear === 'string' ? parsed.collegeYear.trim().slice(0, 80) : base.collegeYear,
    university: typeof parsed.university === 'string' ? parsed.university.trim().slice(0, 160) : base.university,
    achievements: Array.isArray(parsed.achievements)
      ? parsed.achievements.filter((a): a is string => typeof a === 'string').slice(0, 20).map((a) => a.slice(0, 300))
      : base.achievements,
    version: typeof parsed.version === 'number' && Number.isInteger(parsed.version) && parsed.version >= 1 ? parsed.version : 1,
    portfolioUrl: sanitizeSafeHttpUrl(parsed.portfolioUrl),
    linkedinUrl: sanitizeSafeHttpUrl(parsed.linkedinUrl),
    skills: parsed.skills.slice(0, 50).map((s) => ({
      ...s,
      name: String(s.name).slice(0, 100),
      level: Math.max(0, Math.min(100, Math.round(s.level))),
      bestVerifiedScore:
        typeof s.bestVerifiedScore === 'number' && Number.isFinite(s.bestVerifiedScore)
          ? Math.max(0, Math.min(100, Math.round(s.bestVerifiedScore)))
          : s.verified && typeof s.verifiedScore === 'number' && Number.isFinite(s.verifiedScore)
            ? s.verifiedScore
            : undefined,
    })),
    learningModules: parsed.learningModules.slice(0, 50).map((m) => ({
      ...(baseLearnMap[m.id] ?? {}),
      ...m,
    })),
    projects: parsed.projects.slice(0, 50).map((p) => ({
      ...p,
      title: String(p.title).slice(0, 200),
      repoUrl: sanitizeSafeHttpUrl(p.repoUrl),
    })),
    opportunities: parsed.opportunities.slice(0, 60).map((o) => ({
      ...(baseOppMap[o.id] ?? {}),
      ...o,
      applicationUrl: sanitizeSafeHttpUrl(o.applicationUrl ?? baseOppMap[o.id]?.applicationUrl),
    })),
    jobs: parsed.jobs.slice(0, 60).map((j) => ({
      ...(baseJobMap[j.id] ?? {}),
      ...j,
      applicationUrl: sanitizeSafeHttpUrl(j.applicationUrl ?? baseJobMap[j.id]?.applicationUrl),
    })),
    evaluationHistory: Array.isArray(parsed.evaluationHistory)
      ? parsed.evaluationHistory.slice(-50)
      : [],
    latestEvaluationSequenceByProject:
      parsed.latestEvaluationSequenceByProject && typeof parsed.latestEvaluationSequenceByProject === 'object'
        ? parsed.latestEvaluationSequenceByProject
        : {},
    events: Array.isArray(parsed.events) ? parsed.events.slice(0, 100) : base.events,
  };
}

export function loadPersonalGraph(storageArg?: StorageLike | null): CareerGraph | null {
  const storage = storageArg ?? getDefaultStorage();
  if (!storage) return null;
  try {
    const personalRaw = storage.getItem(PERSONAL_GRAPH_STORAGE_KEY);
    if (personalRaw) {
      const parsed = JSON.parse(personalRaw) as unknown;
      if (isValidCareerGraph(parsed) && parsed.isSampleData === false) {
        return { ...sanitizeImportedGraph(parsed), isSampleData: false };
      }
    }
    const legacyRaw = storage.getItem(GRAPH_STORAGE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as unknown;
      if (isValidCareerGraph(parsed) && parsed.isSampleData === false) {
        return { ...sanitizeImportedGraph(parsed), isSampleData: false };
      }
    }
  } catch {
    // Fall back safely
  }
  return null;
}

export function loadSampleGraph(storageArg?: StorageLike | null): CareerGraph {
  const storage = storageArg ?? getDefaultStorage();
  if (storage) {
    try {
      const sampleRaw = storage.getItem(SAMPLE_GRAPH_STORAGE_KEY);
      if (sampleRaw) {
        const parsed = JSON.parse(sampleRaw) as unknown;
        if (isValidCareerGraph(parsed)) {
          return { ...sanitizeImportedGraph(parsed), isSampleData: true };
        }
      }
      const legacyRaw = storage.getItem(GRAPH_STORAGE_KEY);
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw) as unknown;
        if (isValidCareerGraph(parsed) && parsed.isSampleData !== false) {
          return { ...sanitizeImportedGraph(parsed), isSampleData: true };
        }
      }
    } catch {
      // Fall back to fresh sample
    }
  }
  return cloneInitialGraph();
}

export function hasPersonalWorkspace(storageArg?: StorageLike | null): boolean {
  return loadPersonalGraph(storageArg) !== null;
}

export function hasSavedCareerGraph(storageArg?: StorageLike | null): boolean {
  const storage = storageArg ?? getDefaultStorage();
  if (!storage) return false;
  try {
    return Boolean(
      storage.getItem(PERSONAL_GRAPH_STORAGE_KEY) ||
        storage.getItem(SAMPLE_GRAPH_STORAGE_KEY) ||
        storage.getItem(GRAPH_STORAGE_KEY)
    );
  } catch {
    return false;
  }
}

export function saveWorkspaceGraph(graph: CareerGraph, storageArg?: StorageLike | null): void {
  const storage = storageArg ?? getDefaultStorage();
  if (!storage) return;
  try {
    if (graph.isSampleData === false) {
      const normalized = { ...graph, isSampleData: false };
      const serialized = JSON.stringify(normalized);
      storage.setItem(PERSONAL_GRAPH_STORAGE_KEY, serialized);
      storage.setItem(WORKSPACE_MODE_STORAGE_KEY, 'personal');
      storage.setItem(GRAPH_STORAGE_KEY, serialized);
    } else {
      const normalized = { ...graph, isSampleData: true };
      const serialized = JSON.stringify(normalized);
      storage.setItem(SAMPLE_GRAPH_STORAGE_KEY, serialized);
      storage.setItem(WORKSPACE_MODE_STORAGE_KEY, 'sample');
    }
  } catch {
    // Ignore storage quota failure
  }
}

export function loadWorkspaceState(storageArg?: StorageLike | null): {
  graph: CareerGraph;
  mode: WorkspaceMode;
  hasPersonalWorkspace: boolean;
} {
  const storage = storageArg ?? getDefaultStorage();
  const personal = loadPersonalGraph(storage);
  let mode: WorkspaceMode = personal ? 'personal' : 'sample';

  if (storage) {
    try {
      const storedMode = storage.getItem(WORKSPACE_MODE_STORAGE_KEY);
      if (storedMode === 'sample') {
        mode = 'sample';
      } else if (storedMode === 'personal' && personal) {
        mode = 'personal';
      }
    } catch {
      // Default cleanly
    }
  }

  if (mode === 'personal' && personal) {
    return {
      graph: personal,
      mode: 'personal',
      hasPersonalWorkspace: true,
    };
  }

  return {
    graph: loadSampleGraph(storage),
    mode: 'sample',
    hasPersonalWorkspace: Boolean(personal),
  };
}

export function switchWorkspaceMode(
  targetMode: WorkspaceMode,
  storageArg?: StorageLike | null
): {
  graph: CareerGraph | null;
  mode: WorkspaceMode;
  hasPersonalWorkspace: boolean;
} {
  const storage = storageArg ?? getDefaultStorage();
  const personal = loadPersonalGraph(storage);

  if (targetMode === 'personal') {
    if (personal) {
      try {
        storage?.setItem(WORKSPACE_MODE_STORAGE_KEY, 'personal');
      } catch {
        // Ignore
      }
      return {
        graph: personal,
        mode: 'personal',
        hasPersonalWorkspace: true,
      };
    }
    return {
      graph: null,
      mode: 'sample',
      hasPersonalWorkspace: false,
    };
  }

  try {
    storage?.setItem(WORKSPACE_MODE_STORAGE_KEY, 'sample');
  } catch {
    // Ignore
  }
  return {
    graph: loadSampleGraph(storage),
    mode: 'sample',
    hasPersonalWorkspace: Boolean(personal),
  };
}

export function loadInitialGraph(storageArg?: StorageLike | null): CareerGraph {
  return loadWorkspaceState(storageArg).graph;
}

export function loadOnboardingCompleted(): boolean {
  try {
    const completedFlag = localStorage.getItem(ONBOARDING_COMPLETED_KEY);
    if (completedFlag === 'true') return true;
    if (completedFlag === 'false') return false;
    // Existing returning users who already have a personal graph should not be trapped
    if (hasPersonalWorkspace()) return true;
  } catch {
    // Default false for new visitors
  }
  return false;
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
