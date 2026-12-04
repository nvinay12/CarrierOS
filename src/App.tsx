/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Map,
  BookOpen,
  Code2,
  Trophy,
  UserCheck,
  Briefcase,
  Menu,
  X,
  Sun,
  Moon,
  Settings,
  HelpCircle,
  Bot,
  ArrowRight,
} from 'lucide-react';
import type {
  CareerGraph,
  ChatMessage,
  FeedbackSubmission,
  InterviewRecord,
  JobRole,
  LearningStatus,
  ModuleId,
  Opportunity,
  ProjectProof,
  SkillNode,
  ThemeMode,
} from './types/careeros';
import type { ServerEvaluateResponse } from './server/evaluatorService';
import { DiscoverModule } from './components/DiscoverModule';
import { RoadmapModule } from './components/RoadmapModule';
import { LearnModule } from './components/LearnModule';
import { BuildModule } from './components/BuildModule';
import { OpportunitiesModule } from './components/OpportunitiesModule';
import { IdentityModule } from './components/IdentityModule';
import { JobsModule } from './components/JobsModule';
import { AgentDock } from './components/AgentDock';
import { OnboardingFlow } from './components/OnboardingFlow';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { ToastBanner, type ToastItem } from './components/ui/ToastBanner';
import { SettingsModal } from './components/ui/SettingsModal';
import { HelpModal } from './components/ui/HelpModal';
import { fetchWithTimeout, parseApiJson } from './utils/api';
import { previewLearnSkillImpact } from './utils/scoring';
import {
  applyEvaluationResultToGraph,
  isValidNumericScore,
} from './utils/evaluationEngine';
import {
  ACTIVE_MODULE_STORAGE_KEY,
  CHAT_STORAGE_KEY,
  FEEDBACK_STORAGE_KEY,
  INITIAL_MESSAGES,
  INTERVIEW_STORAGE_KEY,
  ONBOARDING_COMPLETED_KEY,
  ONBOARDING_STORAGE_KEY,
  THEME_STORAGE_KEY,
  cloneInitialGraph,
  hasPersonalWorkspace,
  loadActiveModule,
  loadChatMessages,
  loadFeedbackHistory,
  loadInitialGraph,
  loadInterviewHistory,
  loadOnboardingCompleted,
  loadOnboardingDismissed,
  loadThemePreference,
  saveWorkspaceGraph,
  switchWorkspaceMode,
} from './utils/storage';
import { Tooltip } from './components/ui/Tooltip';

const NAV_ITEMS: {
  id: ModuleId;
  label: string;
  shortLabel: string;
  step: string;
  icon: React.ReactNode;
}[] = [
  { id: 'discover', label: 'Discover', shortLabel: 'Discover', step: '1', icon: <Compass className="w-4 h-4" /> },
  { id: 'roadmap', label: 'Roadmap', shortLabel: 'Roadmap', step: '2', icon: <Map className="w-4 h-4" /> },
  { id: 'learn', label: 'Learn & Upskill', shortLabel: 'Learn', step: '3', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'build', label: 'Build & Showcase', shortLabel: 'Build', step: '4', icon: <Code2 className="w-4 h-4" /> },
  { id: 'opportunities', label: 'Opportunities', shortLabel: 'Opps', step: '5', icon: <Trophy className="w-4 h-4" /> },
  { id: 'identity', label: 'Pro Identity', shortLabel: 'Profile', step: '6', icon: <UserCheck className="w-4 h-4" /> },
  { id: 'jobs', label: 'Internships & Jobs', shortLabel: 'Jobs', step: '7', icon: <Briefcase className="w-4 h-4" /> },
];

const MOBILE_BOTTOM_NAV_ITEMS: {
  id: ModuleId;
  shortLabel: string;
  icon: React.ReactNode;
}[] = [
  { id: 'discover', shortLabel: 'Discover', icon: <Compass className="w-4 h-4" /> },
  { id: 'roadmap', shortLabel: 'Roadmap', icon: <Map className="w-4 h-4" /> },
  { id: 'learn', shortLabel: 'Learn', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'opportunities', shortLabel: 'Opps', icon: <Trophy className="w-4 h-4" /> },
  { id: 'identity', shortLabel: 'Profile', icon: <UserCheck className="w-4 h-4" /> },
];

function evaluateRoadmapStatuses(updated: CareerGraph): CareerGraph {
  const skillMap = Object.fromEntries(updated.skills.map((s) => [s.id, s.level]));

  const ownMetMap = Object.fromEntries(
    updated.roadmap.map((step) => [
      step.id,
      step.requiredSkillIds.every((id) => (skillMap[id] ?? 0) >= 65),
    ])
  );

  const resolvedStatus: Record<string, 'completed' | 'active' | 'locked'> = {};
  const resolveStep = (
    stepId: string,
    visiting = new Set<string>()
  ): 'completed' | 'active' | 'locked' => {
    if (resolvedStatus[stepId]) return resolvedStatus[stepId];
    const step = updated.roadmap.find((r) => r.id === stepId);
    if (!step) return 'locked';
    if (visiting.has(stepId)) return 'locked';
    visiting.add(stepId);

    const depsMet = step.dependsOnIds.every(
      (depId) => resolveStep(depId, visiting) === 'completed'
    );

    let status: 'completed' | 'active' | 'locked';
    if (!depsMet) {
      status = 'locked';
    } else if (ownMetMap[step.id]) {
      status = 'completed';
    } else {
      status = 'active';
    }

    resolvedStatus[stepId] = status;
    return status;
  };

  return {
    ...updated,
    roadmap: updated.roadmap.map((step) => ({
      ...step,
      status: resolveStep(step.id),
    })),
  };
}

export default function App() {
  const [graph, setGraph] = useState<CareerGraph>(loadInitialGraph);
  const [hasPersonalSaved, setHasPersonalSaved] = useState<boolean>(hasPersonalWorkspace);
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean>(loadOnboardingCompleted);
  const [activeModule, setActiveModule] = useState<ModuleId>(loadActiveModule);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [agentDrawerOpen, setAgentDrawerOpen] = useState(false);

  const [theme, setTheme] = useState<ThemeMode>(loadThemePreference);
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(loadOnboardingDismissed);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const [chatInput, setChatInput] = useState('');
  const [isAgentThinking, setIsAgentThinking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(loadChatMessages);
  const [interviewHistory, setInterviewHistory] =
    useState<Record<string, InterviewRecord[]>>(loadInterviewHistory);
  const [feedbackLog, setFeedbackLog] = useState<FeedbackSubmission[]>(loadFeedbackHistory);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => void;
  } | null>(null);

  const agentInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_MODULE_STORAGE_KEY, activeModule);
    } catch {
      // Ignore storage failure
    }
  }, [activeModule]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage failure
    }
  }, [theme]);

  useEffect(() => {
    saveWorkspaceGraph(graph);
    if (graph.isSampleData === false) {
      setHasPersonalSaved(true);
    }
  }, [graph]);

  useEffect(() => {
    try {
      localStorage.setItem(ONBOARDING_COMPLETED_KEY, String(onboardingCompleted));
    } catch {
      // Ignore quota errors
    }
  }, [onboardingCompleted]);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // Ignore quota errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem(INTERVIEW_STORAGE_KEY, JSON.stringify(interviewHistory));
    } catch {
      // Ignore quota errors
    }
  }, [interviewHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, String(onboardingDismissed));
    } catch {
      // Ignore quota errors
    }
  }, [onboardingDismissed]);

  useEffect(() => {
    try {
      localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(feedbackLog));
    } catch {
      // Ignore quota errors
    }
  }, [feedbackLog]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, toast.onUndo ? 7000 : 4500);
    },
    []
  );

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAgentDrawerOpen(true);
        setTimeout(() => agentInputRef.current?.focus(), 80);
        return;
      }

      if (e.key === 'Escape') {
        setAgentDrawerOpen(false);
        setMobileNavOpen(false);
        return;
      }

      if (isTyping || !onboardingCompleted) return;

      if (e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setSettingsOpen(true);
        return;
      }

      if (e.altKey && ['1', '2', '3', '4', '5', '6', '7'].includes(e.key)) {
        e.preventDefault();
        const idx = Number(e.key) - 1;
        const nav = NAV_ITEMS[idx];
        if (nav) setActiveModule(nav.id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onboardingCompleted]);

  const syncGraphWithEvent = useCallback(
    (
      updater: (prev: CareerGraph) => CareerGraph,
      sourceModule: string,
      eventMessage: string
    ) => {
      setGraph((prev) => {
        const evaluated = evaluateRoadmapStatuses(updater(prev));
        return {
          ...evaluated,
          events: [
            {
              id: `evt-${Date.now()}`,
              timestamp: new Date().toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              }),
              sourceModule,
              message: eventMessage,
            },
            ...evaluated.events.slice(0, 11),
          ],
        };
      });
    },
    []
  );

  const activeSimulation = useMemo(
    () =>
      graph.roleSimulations.find((r) => r.role === graph.northStarRole) ??
      graph.roleSimulations[0],
    [graph.roleSimulations, graph.northStarRole]
  );

  const overallReadiness = useMemo(() => {
    const priorityIds = activeSimulation?.prioritySkillIds ?? [];
    const targetSkills =
      priorityIds.length > 0
        ? priorityIds
            .map((id) => graph.skills.find((s) => s.id === id))
            .filter((s): s is SkillNode => Boolean(s))
        : graph.skills;

    const pool = targetSkills.length > 0 ? targetSkills : graph.skills;
    if (pool.length === 0) return 0;
    const avg = pool.reduce((sum, s) => sum + s.level, 0) / pool.length;
    return Math.round(avg);
  }, [graph.skills, activeSimulation]);

  const computeMatchScore = useCallback(
    (requiredIds: string[]) => {
      if (requiredIds.length === 0) return 50;
      const total = requiredIds.reduce((sum, id) => {
        const skill = graph.skills.find((s) => s.id === id);
        return sum + (skill ? skill.level : 0);
      }, 0);
      return Math.round(total / requiredIds.length);
    },
    [graph.skills]
  );

  // Onboarding & isolated workspace switching flows
  const handleCompleteOnboardingPersonal = (personalGraph: CareerGraph) => {
    const evaluated = evaluateRoadmapStatuses({
      ...personalGraph,
      isSampleData: false,
    });
    saveWorkspaceGraph(evaluated);
    setGraph(evaluated);
    setHasPersonalSaved(true);
    setMessages(INITIAL_MESSAGES);
    setInterviewHistory({});
    setActiveModule('discover');
    setOnboardingCompleted(true);
    pushToast({
      tone: 'success',
      title: `Workspace created for ${personalGraph.studentName}`,
      description: `Calibrated to ${personalGraph.northStarRole}. Isolated from Sample Workspace.`,
    });
  };

  const handleUseSampleWorkspace = () => {
    // Save current personal edits before switching so personal scores & history remain untouched
    if (graph.isSampleData === false) {
      saveWorkspaceGraph(graph);
    }
    const switched = switchWorkspaceMode('sample');
    setGraph(switched.graph ?? cloneInitialGraph());
    setHasPersonalSaved(switched.hasPersonalWorkspace);
    setActiveModule('discover');
    setOnboardingCompleted(true);
    pushToast({
      tone: 'info',
      title: 'Sample Workspace active',
      description: switched.hasPersonalWorkspace
        ? 'Your personal workspace is safely preserved and isolated.'
        : 'Create your personal workspace anytime to track real progress.',
    });
  };

  const handleSwitchToPersonalWorkspace = () => {
    setSettingsOpen(false);
    setMobileNavOpen(false);
    const switched = switchWorkspaceMode('personal');
    if (switched.graph) {
      setGraph(switched.graph);
      setHasPersonalSaved(true);
      setActiveModule('discover');
      setOnboardingCompleted(true);
      pushToast({
        tone: 'success',
        title: `Switched to ${switched.graph.studentName}'s Workspace`,
        description: 'Your personal scores and evaluation history are loaded.',
      });
    } else {
      setOnboardingCompleted(false);
    }
  };

  const handleStartPersonalSetup = () => {
    setSettingsOpen(false);
    setMobileNavOpen(false);
    setOnboardingCompleted(false);
  };

  const handleSelectNorthStar = (role: string) => {
    if (role === graph.northStarRole) return;
    syncGraphWithEvent(
      (prev) => ({ ...prev, northStarRole: role }),
      '1. Discover',
      `Target role calibrated to ${role}. Roadmap priorities and job fit updated.`
    );
    pushToast({
      tone: 'success',
      title: `Target role set to ${role}`,
      description: 'Roadmap priorities and job match scores recalibrated.',
    });
  };

  const handleAddSkill = (skill: SkillNode) => {
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        skills: [...prev.skills, skill],
      }),
      '1. Discover',
      `Added skill "${skill.name}" (${skill.level}%) to Live Skill Vector.`
    );
    pushToast({
      tone: 'success',
      title: `Added ${skill.name}`,
      description: `Skill vector updated at ${skill.level}%.`,
    });
  };

  const handleUpdateSkill = (skillId: string, updates: Partial<SkillNode>) => {
    if (updates.level !== undefined && !isValidNumericScore(updates.level)) {
      pushToast({
        tone: 'warning',
        title: 'Invalid skill score ignored',
        description: 'Score updates must be valid numbers between 0 and 100.',
      });
      return;
    }

    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        version: (prev.version ?? 1) + 1,
        skills: prev.skills.map((s) => {
          if (s.id !== skillId) return s;
          const nextLevel =
            updates.level !== undefined ? Math.round(updates.level) : s.level;
          const nextSource =
            updates.scoreSource ??
            (updates.verified === true
              ? 'manual_review'
              : updates.verified === false && updates.level !== undefined
                ? 'self_reported'
                : s.scoreSource ?? 'self_reported');
          return {
            ...s,
            ...updates,
            level: nextLevel,
            scoreSource: nextSource,
            bestVerifiedScore: s.bestVerifiedScore,
          };
        }),
      }),
      '1. Discover',
      `Updated skill calibration in Live Skill Vector.`
    );
    pushToast({ tone: 'success', title: 'Skill calibration updated' });
  };

  const handleDeleteSkill = (skillId: string) => {
    const target = graph.skills.find((s) => s.id === skillId);
    if (!target) return;

    const snapshot = graph;
    setConfirmState({
      open: true,
      title: `Remove "${target.name}"?`,
      description:
        'Removing this skill recalculates your role readiness, roadmap steps, and job match percentages.',
      confirmLabel: 'Remove Skill',
      destructive: true,
      onConfirm: () => {
        setConfirmState(null);
        syncGraphWithEvent(
          (prev) => ({
            ...prev,
            skills: prev.skills.filter((s) => s.id !== skillId),
          }),
          '1. Discover',
          `Removed skill "${target.name}" from Career Graph.`
        );
        pushToast({
          tone: 'info',
          title: `Removed ${target.name}`,
          undoLabel: 'Undo',
          onUndo: () => setGraph(snapshot),
        });
      },
    });
  };

  const handleCompleteLearnModule = (moduleId: string) => {
    const mod = graph.learningModules.find((m) => m.id === moduleId);
    if (!mod || mod.completed) return;

    const targetSkill = graph.skills.find((s) => s.id === mod.targetSkillId);
    const impact = previewLearnSkillImpact(targetSkill, mod);
    const hasVerifiedProject = graph.projects.some(
      (p) => p.verified && p.skillIds.includes(mod.targetSkillId)
    );
    const nextStatus: LearningStatus = hasVerifiedProject ? 'Verified' : 'Passed';

    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        learningModules: prev.learningModules.map((m) =>
          m.id === moduleId
            ? {
                ...m,
                completed: true,
                status: nextStatus,
                lastAttemptCorrect: true,
                lastAttemptAt: new Date().toISOString(),
              }
            : m
        ),
        skills: prev.skills.map((s) => {
          if (s.id !== mod.targetSkillId) return s;
          const prevConcept = s.conceptScore ?? Math.round(s.level * 0.65);
          return {
            ...s,
            conceptScore: Math.min(100, Math.max(impact.after, prevConcept + mod.skillBoost)),
            level: impact.after,
            scoreSource: s.verified ? s.scoreSource : 'quiz_based',
          };
        }),
      }),
      '3. Learn',
      `Passed concept check in ${mod.title}. ${mod.targetSkillId.toUpperCase()} concept score lifted (${impact.before}% -> ${impact.after}%).`
    );

    setMessages((prev) => [
      ...prev,
      {
        id: `proactive-${Date.now()}`,
        role: 'agent',
        content: impact.needsProjectForMilestone
          ? `Passed Concept Check: **${mod.title}**.\n\n- **${mod.targetSkillId.toUpperCase()}** lifted from **${impact.before}% → ${impact.after}%** (Concept Knowledge).\n- Verify a project in **Build** to cross **65%** and unlock full Verified Experience.`
          : `Passed Concept Check: **${mod.title}**.\n\n- **${mod.targetSkillId.toUpperCase()}** updated to **${impact.after}%**.`,
        citations: ['Learn', mod.targetSkillId.toUpperCase(), impact.needsProjectForMilestone ? 'Build' : 'Jobs'],
        dataSources: ['Learning Modules', 'Live Skill Vector', 'Project Proofs'],
        actionLabel: impact.needsProjectForMilestone ? 'Build & Verify Proof' : 'Check Updated Job Match',
        actionModule: impact.needsProjectForMilestone ? 'build' : 'jobs',
      },
    ]);

    pushToast({
      tone: 'success',
      title: `Concept check passed: ${mod.title}`,
      description: `${mod.targetSkillId.toUpperCase()} moved ${impact.before}% → ${impact.after}%.`,
    });
  };

  const handleUpdateLearnStatus = (
    moduleId: string,
    updates: {
      status: LearningStatus;
      lastAttemptCorrect?: boolean;
      lastAttemptAt?: string;
    }
  ) => {
    setGraph((prev) => ({
      ...prev,
      learningModules: prev.learningModules.map((m) =>
        m.id === moduleId ? { ...m, ...updates } : m
      ),
    }));
  };

  const handleRecordEvaluationAttempt = (
    result: ServerEvaluateResponse,
    expectedGraphVersion: number
  ) => {
    const attempt = result.attempt;
    const proj = graph.projects.find((p) => p.id === attempt.projectId);
    const projTitle = proj?.title || attempt.projectId;

    let appliedOutcome = false;

    setGraph((prev) => {
      const outcome = applyEvaluationResultToGraph(prev, attempt, {
        expectedGraphVersion,
        projectUpdate:
          attempt.evaluationStatus === 'completed'
            ? {
                architectureReview: result.architectureReview,
                verificationReport: result.report,
                resumeBullet: result.resumeBullet,
                repoUrl: attempt.repositoryUrl || undefined,
                branchOrCommit: attempt.commitShaOrBranch,
              }
            : undefined,
      });

      appliedOutcome = outcome.appliedScoreUpdate;
      const evaluated = evaluateRoadmapStatuses(outcome.graph);
      const eventMsg =
        outcome.appliedScoreUpdate
          ? `${projTitle} (${attempt.commitShaOrBranch}): ${attempt.userFriendlySummary}`
          : `${projTitle} [${attempt.evaluationStatus}]: Score preserved at ${attempt.scoreBeforeEvaluation}%.`;

      return {
        ...evaluated,
        events: [
          {
            id: `evt-${Date.now()}`,
            timestamp: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
            sourceModule: '4. Build',
            message: eventMsg,
          },
          ...evaluated.events.slice(0, 11),
        ],
      };
    });

    if (attempt.evaluationStatus === 'completed' && appliedOutcome) {
      setMessages((prev) => [
        ...prev,
        {
          id: `proactive-${Date.now()}`,
          role: 'agent',
          content: `Completed validated evaluation for **${projTitle}** (\`${attempt.commitShaOrBranch}\`).\n\n- ${attempt.userFriendlySummary}\n- Drafted an updated resume bullet awaiting your review in **Build** or **Pro Identity**.`,
          citations: ['Build', 'Pro Identity'],
          dataSources: ['Evaluation History', 'Project Proofs', 'Live Skill Vector'],
          actionLabel: 'Review Bullet in Identity',
          actionModule: 'identity',
        },
      ]);

      pushToast({
        tone: 'success',
        title: attempt.userFriendlySummary,
        description: `Commit ${attempt.commitShaOrBranch} verified.`,
      });
    } else {
      pushToast({
        tone: 'warning',
        title: attempt.userFriendlySummary,
        description: attempt.errorMessage || `Previous score of ${attempt.scoreBeforeEvaluation}% preserved.`,
      });
    }
  };

  const handleAddCustomProject = (project: ProjectProof) => {
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        projects: [project, ...prev.projects],
      }),
      '4. Build',
      `Added project "${project.title}" to Build pipeline.`
    );
    pushToast({ tone: 'success', title: `Added project "${project.title}"` });
  };

  const handleUpdateProject = (projectId: string, updates: Partial<ProjectProof>) => {
    setGraph((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? { ...p, ...updates } : p)),
    }));
  };

  const handleDuplicateProject = (projectId: string) => {
    const src = graph.projects.find((p) => p.id === projectId);
    if (!src) return;
    const copy: ProjectProof = {
      ...src,
      id: `proj-copy-${Date.now()}`,
      title: `${src.title} (Copy)`,
      verified: false,
      workflowStage: 'Idea',
      custom: true,
      architectureReview: undefined,
      verificationReport: undefined,
      bulletApproved: true,
      isAiDraftBullet: false,
    };
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        projects: [copy, ...prev.projects],
      }),
      '4. Build',
      `Duplicated "${src.title}" into a new draft spec.`
    );
    pushToast({ tone: 'success', title: `Duplicated "${src.title}"` });
  };

  const handleDeleteProject = (projectId: string) => {
    const target = graph.projects.find((p) => p.id === projectId);
    if (!target) return;
    const snapshot = graph;
    setConfirmState({
      open: true,
      title: `Delete "${target.title}"?`,
      description:
        'This removes the project card and its synced ATS resume bullet from your Career Graph.',
      confirmLabel: 'Delete Project',
      destructive: true,
      onConfirm: () => {
        setConfirmState(null);
        syncGraphWithEvent(
          (prev) => ({
            ...prev,
            projects: prev.projects.filter((p) => p.id !== projectId),
          }),
          '4. Build',
          `Removed project "${target.title}".`
        );
        pushToast({
          tone: 'info',
          title: `Deleted "${target.title}"`,
          undoLabel: 'Undo',
          onUndo: () => setGraph(snapshot),
        });
      },
    });
  };

  const handleUpdateOpportunity = (
    oppId: string,
    updates: Partial<Opportunity>,
    eventNote?: string
  ) => {
    if (eventNote) {
      syncGraphWithEvent(
        (prev) => ({
          ...prev,
          opportunities: prev.opportunities.map((o) =>
            o.id === oppId ? { ...o, ...updates } : o
          ),
        }),
        '5. Opportunities',
        eventNote
      );
      pushToast({ tone: 'success', title: eventNote });
    } else {
      setGraph((prev) => ({
        ...prev,
        opportunities: prev.opportunities.map((o) =>
          o.id === oppId ? { ...o, ...updates } : o
        ),
      }));
    }
  };

  const handleAddOpportunity = (opp: Opportunity) => {
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        opportunities: [opp, ...prev.opportunities],
      }),
      '5. Opportunities',
      `Added custom listing "${opp.title}" (${opp.organizer}).`
    );
    pushToast({ tone: 'success', title: `Added ${opp.title}` });
  };

  const handleUpdateIdentityOverrides = (updates: {
    summaryOverride?: string;
    headlineOverride?: string;
    portfolioUrl?: string;
    linkedinUrl?: string;
    outreachOverride?: string;
    achievements?: string[];
  }) => {
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        ...updates,
      }),
      '6. Identity',
      'Updated Pro Identity summary, links, and portfolio details.'
    );
    pushToast({ tone: 'success', title: 'Pro Identity updated' });
  };

  const handleUpdateJob = (
    jobId: string,
    updates: Partial<JobRole>,
    eventNote?: string
  ) => {
    if (eventNote) {
      syncGraphWithEvent(
        (prev) => ({
          ...prev,
          jobs: prev.jobs.map((j) => (j.id === jobId ? { ...j, ...updates } : j)),
        }),
        '7. Jobs',
        eventNote
      );
      pushToast({ tone: 'success', title: eventNote });
    } else {
      setGraph((prev) => ({
        ...prev,
        jobs: prev.jobs.map((j) => (j.id === jobId ? { ...j, ...updates } : j)),
      }));
    }
  };

  const handleToggleSaveJob = (jobId: string) => {
    const target = graph.jobs.find((j) => j.id === jobId);
    if (!target) return;
    const nextSaved = !target.saved;
    setGraph((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) =>
        j.id === jobId
          ? {
              ...j,
              saved: nextSaved,
              applicationStatus:
                nextSaved && (!j.applicationStatus || j.applicationStatus === 'Not Started')
                  ? 'Saved'
                  : !nextSaved && j.applicationStatus === 'Saved'
                    ? 'Not Started'
                    : j.applicationStatus,
            }
          : j
      ),
    }));
    pushToast({
      tone: 'info',
      title: nextSaved ? `Saved ${target.company}` : `Removed bookmark for ${target.company}`,
    });
  };

  const handleAddCustomJob = (job: JobRole) => {
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        jobs: [job, ...prev.jobs],
      }),
      '7. Jobs',
      `Added role listing "${job.company} — ${job.role}" to Tracker.`
    );
    pushToast({
      tone: 'success',
      title: `Added ${job.company} — ${job.role}`,
      description: 'Match breakdown and mock interview question ready.',
    });
  };

  const handleDeleteJob = (jobId: string) => {
    const target = graph.jobs.find((j) => j.id === jobId);
    if (!target) return;
    const snapshot = graph;
    setConfirmState({
      open: true,
      title: `Remove "${target.company} — ${target.role}"?`,
      description: 'This removes the role from your tracker.',
      confirmLabel: 'Remove Role',
      destructive: true,
      onConfirm: () => {
        setConfirmState(null);
        syncGraphWithEvent(
          (prev) => ({
            ...prev,
            jobs: prev.jobs.filter((j) => j.id !== jobId),
          }),
          '7. Jobs',
          `Removed ${target.company} (${target.role}) from Jobs tracker.`
        );
        pushToast({
          tone: 'info',
          title: `Removed ${target.company}`,
          undoLabel: 'Undo',
          onUndo: () => setGraph(snapshot),
        });
      },
    });
  };

  const handleSaveInterviewRecord = (record: InterviewRecord) => {
    setInterviewHistory((prev) => ({
      ...prev,
      [record.jobId]: [record, ...(prev[record.jobId] || [])].slice(0, 8),
    }));
  };

  const executeResetGraph = () => {
    const snapshotGraph = graph;
    const snapshotMessages = messages;
    const snapshotInterviews = interviewHistory;

    setGraph(cloneInitialGraph());
    setMessages(INITIAL_MESSAGES);
    setInterviewHistory({});
    setActiveModule('discover');
    setConfirmState(null);

    pushToast({
      tone: 'info',
      title: 'Workspace reset to Sample Workspace',
      description: 'All edits cleared. You can undo right now to restore.',
      undoLabel: 'Undo Reset',
      onUndo: () => {
        setGraph(snapshotGraph);
        setMessages(snapshotMessages);
        setInterviewHistory(snapshotInterviews);
      },
    });
  };

  const requestResetGraph = () => {
    setConfirmState({
      open: true,
      title: 'Reset to Sample Workspace?',
      description:
        'This loads Aarav Sharma’s sample profile, skills, projects, and chat history. An Undo option will appear briefly afterwards.',
      confirmLabel: 'Reset Workspace',
      destructive: true,
      onConfirm: executeResetGraph,
    });
  };

  const handleUpdateProfile = (profile: {
    studentName: string;
    studentEmail: string;
    collegeYear: string;
    university: string;
    portfolioUrl: string;
  }) => {
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        ...profile,
        isSampleData: false,
      }),
      'Settings',
      `Updated student profile to ${profile.studentName} (${profile.collegeYear}).`
    );
    pushToast({ tone: 'success', title: 'Student profile updated' });
  };

  const handleImportGraph = (imported: CareerGraph) => {
    const prevSnapshot = graph;
    setGraph(imported);
    setOnboardingCompleted(true);
    pushToast({
      tone: 'success',
      title: 'Career Graph imported',
      description: `Loaded profile for ${imported.studentName}.`,
      undoLabel: 'Undo',
      onUndo: () => setGraph(prevSnapshot),
    });
  };

  const handleSubmitFeedback = (item: FeedbackSubmission) => {
    setFeedbackLog((prev) => [item, ...prev].slice(0, 20));
    pushToast({
      tone: 'success',
      title: 'Feedback saved locally',
      description: 'Thank you for helping improve CareerOS.',
    });
  };

  const sendToAgent = async (
    overrideText?: string,
    opts?: { replaceErrorId?: string; isRegenerate?: boolean }
  ) => {
    const query = (overrideText ?? chatInput).trim();
    if (!query || isAgentThinking) return;

    let baseMessages = messages;
    let shouldAppendUser = true;

    if (opts?.replaceErrorId) {
      baseMessages = messages.filter((m) => m.id !== opts.replaceErrorId);
      const lastMsg = baseMessages[baseMessages.length - 1];
      if (lastMsg?.role === 'user' && lastMsg.content === query) {
        shouldAppendUser = false;
      }
    } else if (opts?.isRegenerate) {
      const lastUserIdx = [...messages]
        .map((m, idx) => (m.role === 'user' ? idx : -1))
        .filter((idx) => idx >= 0)
        .pop();
      if (lastUserIdx !== undefined && lastUserIdx >= 0) {
        baseMessages = messages.slice(0, lastUserIdx + 1);
        shouldAppendUser = false;
      }
    }

    const nextMessages: ChatMessage[] = shouldAppendUser
      ? [
          ...baseMessages,
          {
            id: `u-${Date.now()}`,
            role: 'user',
            content: query,
          },
        ]
      : baseMessages;

    const historySnapshot = baseMessages
      .filter((m) => !m.isError)
      .slice(-4)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages(nextMessages);
    if (!overrideText && !opts?.isRegenerate) setChatInput('');
    setIsAgentThinking(true);

    try {
      const res = await fetchWithTimeout('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: query, graph, history: historySnapshot }),
      });

      const data = await parseApiJson<{
        reply: string;
        citations?: string[];
        dataSources?: string[];
        actionLabel?: string;
        actionModule?: ModuleId;
      }>(res);

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'agent',
          content: data.reply,
          citations: data.citations,
          dataSources: data.dataSources,
          actionLabel: data.actionLabel,
          actionModule: data.actionModule,
        },
      ]);
    } catch (err) {
      if (!overrideText && !opts?.isRegenerate) {
        setChatInput(query);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'agent',
          content:
            err instanceof Error
              ? err.message
              : 'Unable to reach AI Career Agent.',
          isError: true,
          retryPrompt: query,
        },
      ]);
    } finally {
      setIsAgentThinking(false);
    }
  };

  const handleRegenerateLast = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUser && !isAgentThinking) {
      sendToAgent(lastUser.content, { isRegenerate: true });
    }
  };

  const handleClearChat = () => {
    const snapshot = messages;
    setConfirmState({
      open: true,
      title: 'Clear AI Career Agent conversation?',
      description: 'This resets your chat thread back to the welcome briefing.',
      confirmLabel: 'Clear Chat',
      destructive: true,
      onConfirm: () => {
        setConfirmState(null);
        setMessages(INITIAL_MESSAGES);
        pushToast({
          tone: 'info',
          title: 'Chat history cleared',
          undoLabel: 'Undo',
          onUndo: () => setMessages(snapshot),
        });
      },
    });
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === activeModule) ?? NAV_ITEMS[0];

  const handleSelectModule = (mod: ModuleId) => {
    setActiveModule(mod);
    setMobileNavOpen(false);
  };

  const openAgentDrawer = () => {
    setAgentDrawerOpen(true);
    setTimeout(() => agentInputRef.current?.focus(), 80);
  };

  if (!onboardingCompleted) {
    return (
      <>
        <OnboardingFlow
          onCompletePersonal={handleCompleteOnboardingPersonal}
          onUseSampleWorkspace={handleUseSampleWorkspace}
        />
        <ToastBanner toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#070B16] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row transition-colors duration-150">
      <a
        href="#main-workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-3 focus:py-2 focus:rounded-lg focus:bg-violet-600 focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Mobile Header Bar */}
      <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-2 px-3 py-2 min-h-[56px] bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800/90 no-print">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileNavOpen}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-white shrink-0">
                CareerOS
              </span>
              {graph.isSampleData && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700/70 text-[10px] font-semibold text-amber-900 dark:text-amber-300 shrink-0">
                  Sample Workspace
                </span>
              )}
              <button
                type="button"
                onClick={() => handleSelectModule('discover')}
                title="View readiness breakdown"
                className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-violet-700 dark:text-violet-300 font-semibold truncate hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded"
              >
                <span>{overallReadiness}% ready</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {currentNav.step}. {currentNav.label}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open Settings"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={openAgentDrawer}
            aria-expanded={agentDrawerOpen}
            className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            <Bot className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden min-[360px]:inline">AI Coach</span>
            <span className="min-[360px]:hidden">AI</span>
          </button>
        </div>
      </div>

      {/* Mobile Left Navigation Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#040711]/75 backdrop-blur-[1px] lg:hidden no-print"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Rail */}
      <aside
        aria-label="Workspace navigation and activity"
        className={`${
          mobileNavOpen
            ? 'translate-x-0 visible'
            : '-translate-x-full invisible lg:visible lg:translate-x-0'
        } fixed inset-y-0 left-0 z-50 w-72 lg:w-60 xl:w-64 shrink-0 border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0B1120] flex flex-col justify-between h-full lg:h-screen lg:static lg:sticky lg:top-0 transition-all duration-200 ease-out no-print`}
      >
        <div className="p-5 space-y-5 overflow-y-auto">
          <div className="flex items-center justify-between px-1">
            <div>
              <h1 className="font-display font-bold text-lg tracking-tight text-slate-900 dark:text-white">
                CareerOS
              </h1>
              {graph.isSampleData ? (
                <div className="mt-1 space-y-1">
                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700/70 text-[11px] font-semibold text-amber-900 dark:text-amber-300">
                    Sample Workspace
                  </span>
                  <button
                    type="button"
                    onClick={handleSwitchToPersonalWorkspace}
                    className="block text-[11px] font-semibold text-violet-700 dark:text-violet-400 hover:underline"
                  >
                    {hasPersonalSaved ? 'Switch to My Workspace →' : 'Create My Workspace →'}
                  </button>
                </div>
              ) : (
                <div className="mt-0.5 space-y-0.5">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                    {graph.studentName}
                  </p>
                  <button
                    type="button"
                    onClick={handleUseSampleWorkspace}
                    className="block text-[11px] text-slate-500 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-300 hover:underline"
                  >
                    Explore Sample Workspace
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation drawer"
              className="lg:hidden min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Target Role Readiness Summary */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 space-y-2">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Target Role</p>
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                {graph.northStarRole}
              </p>
            </div>
            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-500 dark:text-slate-400">Role Readiness</span>
              <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                {overallReadiness}%
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-200 dark:bg-[#0D1426] rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                style={{ width: `${overallReadiness}%` }}
              />
            </div>
          </div>

          {/* 7 Building Blocks Navigation */}
          <nav className="space-y-1" aria-label="CareerOS Modules">
            {NAV_ITEMS.map((item) => {
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectModule(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-[42px] lg:min-h-0 flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                    active
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      active ? 'text-violet-200' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    0{item.step}
                  </span>
                  <span className={active ? 'text-white' : 'text-slate-500 dark:text-slate-400'}>
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Career Graph Event Log + Quiet Settings/Help Footer */}
        <div className="border-t border-slate-200 dark:border-slate-800/90">
          <div className="p-4 hidden lg:block">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
              Recent Activity
            </p>
            <div className="space-y-2 max-h-36 overflow-y-auto pr-1 divide-y divide-slate-100 dark:divide-slate-800">
              {graph.events.slice(0, 5).map((evt) => (
                <div key={evt.id} className="pt-2 first:pt-0 text-xs">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-0.5">
                    <span className="font-medium text-violet-700 dark:text-violet-400">
                      {evt.sourceModule}
                    </span>
                    <span className="font-mono tabular-nums text-[11px]">{evt.timestamp}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-snug">{evt.message}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-[#080D1A]">
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                setSettingsOpen(true);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                setHelpOpen(true);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Help &amp; Shortcuts
            </button>
          </div>
        </div>
      </aside>

      {/* Center Column: Top Header Bar + Active Workspace */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        <header className="hidden lg:flex bg-white dark:bg-[#0B1120] border-b border-slate-200 dark:border-slate-800/90 px-6 xl:px-10 py-3 items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-4 min-w-0">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0"
            >
              <span className="font-semibold text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                CareerOS
              </span>
              <span aria-hidden="true">/</span>
              <span className="truncate text-slate-700 dark:text-slate-200 font-medium">
                {currentNav.step}. {currentNav.label}
              </span>
            </nav>

            <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 shrink-0" aria-hidden="true" />

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleSelectModule('discover')}
                className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 hover:text-violet-700 dark:hover:text-violet-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded"
              >
                <span>
                  Readiness:{' '}
                  <strong className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {overallReadiness}%
                  </strong>
                </span>
                <span className="w-20 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden hidden xl:inline-block">
                  <span
                    className="block h-full bg-violet-600 dark:bg-violet-500 transition-all duration-300"
                    style={{ width: `${overallReadiness}%` }}
                  />
                </span>
              </button>
              <Tooltip
                content="Mean proficiency across core skills required for your active target role. Click 'How this score works' inside Discover for full formula details."
                label="About readiness score"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {graph.isSampleData ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700/70 text-[11px] font-semibold text-amber-900 dark:text-amber-300 whitespace-nowrap">
                Sample Workspace
              </span>
            ) : (
              <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
                My Workspace
              </span>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap transition-colors px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800/70"
              title="Profile & workspace settings"
            >
              {graph.studentName}
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={openAgentDrawer}
              aria-expanded={agentDrawerOpen}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              <Bot className="w-3.5 h-3.5" />
              AI Career Coach
              <span className="hidden xl:inline text-[10px] text-violet-200 font-mono">
                Ctrl+K
              </span>
            </button>
          </div>
        </header>

        <main
          id="main-workspace"
          tabIndex={-1}
          className="flex-1 p-4 sm:p-6 lg:p-8 xl:p-10 pb-24 lg:pb-10 overflow-y-auto space-y-6 focus:outline-none"
        >
          {/* Persistent Unmistakable Sample Workspace Notice & Isolation Banner */}
          {graph.isSampleData && (
            <div
              role="status"
              className="max-w-5xl rounded-xl border-2 border-dashed border-amber-400/90 dark:border-amber-600/70 bg-amber-50/90 dark:bg-amber-950/30 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 no-print"
            >
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-amber-950 dark:text-amber-200 min-w-0">
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-200/80 dark:bg-amber-900/80 border border-amber-400/80 dark:border-amber-700 font-bold text-amber-950 dark:text-amber-200 shrink-0">
                  Sample Workspace
                </span>
                <span className="text-amber-900 dark:text-amber-200">
                  Viewing {graph.studentName}&apos;s isolated demo profile and sample listings. Sample scores never mix with your personal workspace.
                </span>
              </div>
              <button
                type="button"
                onClick={handleSwitchToPersonalWorkspace}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-600 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                {hasPersonalSaved ? 'Switch to My Workspace' : 'Create My Workspace'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeModule === 'discover' && (
            <DiscoverModule
              graph={graph}
              northStarReadiness={overallReadiness}
              interviewHistory={interviewHistory}
              computeMatchScore={computeMatchScore}
              onSelectNorthStar={handleSelectNorthStar}
              onAddSkill={handleAddSkill}
              onUpdateSkill={handleUpdateSkill}
              onDeleteSkill={handleDeleteSkill}
              onOpenSettings={() => setSettingsOpen(true)}
              onNavigate={handleSelectModule}
            />
          )}

          {activeModule === 'roadmap' && (
            <RoadmapModule graph={graph} onNavigate={handleSelectModule} />
          )}

          {activeModule === 'learn' && (
            <LearnModule
              graph={graph}
              onCompleteModule={handleCompleteLearnModule}
              onUpdateModuleStatus={handleUpdateLearnStatus}
              onNavigate={handleSelectModule}
            />
          )}

          {activeModule === 'build' && (
            <BuildModule
              graph={graph}
              onRecordEvaluationAttempt={handleRecordEvaluationAttempt}
              onAddCustomProject={handleAddCustomProject}
              onUpdateProject={handleUpdateProject}
              onDuplicateProject={handleDuplicateProject}
              onDeleteProject={handleDeleteProject}
              onNotify={(title, tone = 'success') => pushToast({ tone, title })}
            />
          )}

          {activeModule === 'opportunities' && (
            <OpportunitiesModule
              graph={graph}
              computeMatchScore={computeMatchScore}
              onUpdateOpportunity={handleUpdateOpportunity}
              onAddOpportunity={handleAddOpportunity}
            />
          )}

          {activeModule === 'identity' && (
            <IdentityModule
              graph={graph}
              onNavigate={handleSelectModule}
              onUpdateOverrides={handleUpdateIdentityOverrides}
              onUpdateProject={handleUpdateProject}
              onOpenSettings={() => setSettingsOpen(true)}
              onNotify={(title, tone = 'success') => pushToast({ tone, title })}
            />
          )}

          {activeModule === 'jobs' && (
            <JobsModule
              graph={graph}
              computeMatchScore={computeMatchScore}
              interviewHistory={interviewHistory}
              onSaveInterviewRecord={handleSaveInterviewRecord}
              onUpdateJob={handleUpdateJob}
              onToggleSaveJob={handleToggleSaveJob}
              onAddCustomJob={handleAddCustomJob}
              onDeleteJob={handleDeleteJob}
              onNavigate={handleSelectModule}
              onNotify={(title, tone = 'success') => pushToast({ tone, title })}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-sm border-t border-slate-200 dark:border-slate-800/90 px-1.5 py-1.5 grid grid-cols-5 gap-1 no-print"
      >
        {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectModule(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium transition-colors min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                active
                  ? 'text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-600/20'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-full px-1">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Collapsible Right Drawer: AI Career Agent */}
      <AgentDock
        isOpen={agentDrawerOpen}
        activeModule={activeModule}
        messages={messages}
        chatInput={chatInput}
        isThinking={isAgentThinking}
        inputRef={agentInputRef}
        onClose={() => setAgentDrawerOpen(false)}
        onChatInputChange={setChatInput}
        onSendMessage={sendToAgent}
        onRegenerateLast={handleRegenerateLast}
        onClearChat={handleClearChat}
        onNavigate={handleSelectModule}
        onNotify={(title, tone = 'success') => pushToast({ tone, title })}
      />

      {/* Global Dialogs, Settings, Help & Toast Stack */}
      <SettingsModal
        open={settingsOpen}
        graph={graph}
        theme={theme}
        hasPersonalWorkspace={hasPersonalSaved}
        onboardingDismissed={onboardingDismissed}
        onRestoreOnboarding={() => setOnboardingDismissed(false)}
        onStartOnboarding={handleStartPersonalSetup}
        onSwitchToPersonal={handleSwitchToPersonalWorkspace}
        onSwitchToSample={() => {
          setSettingsOpen(false);
          handleUseSampleWorkspace();
        }}
        onClose={() => setSettingsOpen(false)}
        onToggleTheme={setTheme}
        onUpdateProfile={handleUpdateProfile}
        onImportGraph={handleImportGraph}
        onRequestReset={requestResetGraph}
      />

      <HelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onSubmitFeedback={handleSubmitFeedback}
      />

      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          destructive={confirmState.destructive}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}

      <ToastBanner toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
