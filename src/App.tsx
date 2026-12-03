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
  RotateCcw,
  Menu,
  X,
  Sun,
  Moon,
  Settings,
  HelpCircle,
  Bot,
  CheckCircle2,
  Circle,
  ChevronRight,
} from 'lucide-react';
import type {
  CareerGraph,
  ChatMessage,
  FeedbackSubmission,
  InterviewRecord,
  JobRole,
  ModuleId,
  ProjectProof,
  SkillNode,
  ThemeMode,
} from './types/careeros';
import { DiscoverModule } from './components/DiscoverModule';
import { RoadmapModule } from './components/RoadmapModule';
import { LearnModule } from './components/LearnModule';
import { BuildModule } from './components/BuildModule';
import { OpportunitiesModule } from './components/OpportunitiesModule';
import { IdentityModule } from './components/IdentityModule';
import { JobsModule } from './components/JobsModule';
import { AgentDock } from './components/AgentDock';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { ToastBanner, type ToastItem } from './components/ui/ToastBanner';
import { SettingsModal } from './components/ui/SettingsModal';
import { HelpModal } from './components/ui/HelpModal';
import { fetchWithTimeout, parseApiJson } from './utils/api';
import {
  ACTIVE_MODULE_STORAGE_KEY,
  CHAT_STORAGE_KEY,
  FEEDBACK_STORAGE_KEY,
  GRAPH_STORAGE_KEY,
  INITIAL_MESSAGES,
  INTERVIEW_STORAGE_KEY,
  ONBOARDING_STORAGE_KEY,
  THEME_STORAGE_KEY,
  cloneInitialGraph,
  loadActiveModule,
  loadChatMessages,
  loadFeedbackHistory,
  loadInitialGraph,
  loadInterviewHistory,
  loadOnboardingDismissed,
  loadThemePreference,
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

export default function App() {
  const [graph, setGraph] = useState<CareerGraph>(loadInitialGraph);
  const [activeModule, setActiveModule] = useState<ModuleId>(loadActiveModule);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileAgentOpen, setMobileAgentOpen] = useState(false);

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

  // Persist active navigation module across browser refreshes
  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_MODULE_STORAGE_KEY, activeModule);
    } catch {
      // Ignore storage failure
    }
  }, [activeModule]);

  // Sync dark mode class on <html>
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

  // Persist Career Graph, chat messages, interviews, onboarding & feedback
  useEffect(() => {
    try {
      localStorage.setItem(GRAPH_STORAGE_KEY, JSON.stringify(graph));
    } catch {
      // Ignore quota errors
    }
  }, [graph]);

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

  // Keyboard shortcuts (safe when typing in inputs/textareas)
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
        setMobileAgentOpen(true);
        setTimeout(() => agentInputRef.current?.focus(), 60);
        return;
      }

      if (e.key === 'Escape') {
        setMobileAgentOpen(false);
        setMobileNavOpen(false);
        return;
      }

      if (isTyping) return;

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
  }, []);

  const syncGraphWithEvent = useCallback(
    (
      updater: (prev: CareerGraph) => CareerGraph,
      sourceModule: string,
      eventMessage: string
    ) => {
      setGraph((prev) => {
        const updated = updater(prev);
        const skillMap = Object.fromEntries(updated.skills.map((s) => [s.id, s.level]));

        // Two-pass dependency evaluation: prerequisites must complete before downstream steps unlock
        const ownMetMap = Object.fromEntries(
          updated.roadmap.map((step) => [
            step.id,
            step.requiredSkillIds.every((id) => (skillMap[id] ?? 0) >= 65),
          ])
        );

        const resolvedStatus: Record<string, 'completed' | 'active' | 'locked'> = {};
        const resolveStep = (stepId: string, visiting = new Set<string>()): 'completed' | 'active' | 'locked' => {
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

        const updatedRoadmap = updated.roadmap.map((step) => ({
          ...step,
          status: resolveStep(step.id),
        }));

        return {
          ...updated,
          roadmap: updatedRoadmap,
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
            ...updated.events.slice(0, 11),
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
    const avg = pool.reduce((sum, s) => sum + s.level, 0) / Math.max(1, pool.length);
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

  // Onboarding checklist status derived from live graph (prioritized 4-step journey)
  const onboardingSteps = useMemo(() => {
    const hasCustomizedProfile = !graph.isSampleData;
    const hasSelectedNorthStar =
      graph.northStarRole !== 'AI Backend Engineer' ||
      graph.events.some(
        (e) => e.sourceModule === '1. Discover' && e.message.includes('calibrated')
      );
    const hasLearnedOrBuilt =
      graph.learningModules.some((m) => m.completed) ||
      graph.projects.some((p) => p.verified);
    const hasAppliedOrInterviewed =
      graph.jobs.some((j) => j.applied) || Object.keys(interviewHistory).length > 0;

    return [
      {
        id: 'profile',
        stepNum: 1,
        label: 'Personalize your profile',
        done: hasCustomizedProfile,
        action: 'settings' as const,
      },
      {
        id: 'north-star',
        stepNum: 2,
        label: 'Select target role',
        done: hasSelectedNorthStar || hasCustomizedProfile,
        action: 'discover' as ModuleId,
      },
      {
        id: 'learn-build',
        stepNum: 3,
        label: 'Pass concept quiz or verify repo',
        done: hasLearnedOrBuilt,
        action: (graph.learningModules.some((m) => m.completed) ? 'build' : 'learn') as ModuleId,
      },
      {
        id: 'jobs',
        stepNum: 4,
        label: 'Practice mock interview or apply',
        done: hasAppliedOrInterviewed,
        action: 'jobs' as ModuleId,
      },
    ];
  }, [graph, interviewHistory]);

  const onboardingCompletedCount = onboardingSteps.filter((s) => s.done).length;

  const handleSelectNorthStar = (role: string) => {
    if (role === graph.northStarRole) return;
    syncGraphWithEvent(
      (prev) => ({ ...prev, northStarRole: role }),
      '1. Discover',
      `North Star calibrated to ${role}. Roadmap priorities and placement fit updated.`
    );
    pushToast({
      tone: 'success',
      title: `North Star set to ${role}`,
      description: 'Roadmap priorities and job fit scores recalibrated.',
    });
  };

  const handleAddSkill = (skill: SkillNode) => {
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        isSampleData: false,
        skills: [...prev.skills, skill],
      }),
      '1. Discover',
      `Added custom skill "${skill.name}" (${skill.level}%) to Live Skill Vector.`
    );
    pushToast({
      tone: 'success',
      title: `Added ${skill.name}`,
      description: `Skill vector updated at ${skill.level}% proficiency.`,
    });
  };

  const handleUpdateSkill = (skillId: string, updates: Partial<SkillNode>) => {
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        skills: prev.skills.map((s) => (s.id === skillId ? { ...s, ...updates } : s)),
      }),
      '1. Discover',
      `Updated skill calibration in Live Skill Vector.`
    );
    pushToast({ tone: 'success', title: 'Skill calibration updated' });
  };

  const handleDeleteSkill = (skillId: string) => {
    const target = graph.skills.find((s) => s.id === skillId);
    if (!target) return;
    if (graph.skills.length <= 2) {
      pushToast({
        tone: 'warning',
        title: 'Minimum 2 skills required',
        description: 'Keep at least two skills in your Career Graph.',
      });
      return;
    }

    const snapshot = graph;
    setConfirmState({
      open: true,
      title: `Remove "${target.name}"?`,
      description:
        'Removing this skill will recalculate your roadmap thresholds and job match percentages.',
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

    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        learningModules: prev.learningModules.map((m) =>
          m.id === moduleId ? { ...m, completed: true } : m
        ),
        skills: prev.skills.map((s) =>
          s.id === mod.targetSkillId
            ? { ...s, level: Math.min(100, s.level + mod.skillBoost), verified: true }
            : s
        ),
      }),
      '3. Learn',
      `Verified mastery in ${mod.title}. ${mod.targetSkillId.toUpperCase()} increased by +${mod.skillBoost}%.`
    );

    setMessages((prev) => [
      ...prev,
      {
        id: `proactive-${Date.now()}`,
        role: 'agent',
        content: `Verified **${mod.title}**.\n\n- **${mod.targetSkillId.toUpperCase()}** proficiency boosted by **+${mod.skillBoost}%**.\n- Roadmap milestones and internship match scores recalculated automatically.`,
        citations: ['Learn', mod.targetSkillId.toUpperCase(), 'Jobs'],
        actionLabel: 'Check Updated Job Match',
        actionModule: 'jobs',
      },
    ]);

    pushToast({
      tone: 'success',
      title: `Mastery verified: ${mod.title}`,
      description: `+${mod.skillBoost}% applied to ${mod.targetSkillId.toUpperCase()}.`,
    });
  };

  const handleVerifyProject = (
    projectId: string,
    repoUrl: string,
    resumeBullet: string,
    architectureReview: string
  ) => {
    const proj = graph.projects.find((p) => p.id === projectId);
    if (!proj) return;

    const alreadyVerified = proj.verified;
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === projectId
            ? {
                ...p,
                verified: true,
                repoUrl,
                resumeBullet,
                architectureReview,
              }
            : p
        ),
        skills: alreadyVerified
          ? prev.skills
          : prev.skills.map((s) =>
              proj.skillIds.includes(s.id)
                ? { ...s, level: Math.min(100, s.level + 20), verified: true }
                : s
            ),
      }),
      '4. Build',
      `${alreadyVerified ? 'Re-verified' : 'Verified'} ${proj.title}. Synced Proof-of-Work bullet to Pro Identity.`
    );

    if (!alreadyVerified) {
      setMessages((prev) => [
        ...prev,
        {
          id: `proactive-${Date.now()}`,
          role: 'agent',
          content: `Reviewed **${proj.title}**.\n\n- Verified linked skills (${proj.skillIds.join(', ')}).\n- Injected a metrics-backed bullet into your **Pro Identity** ATS resume.`,
          citations: ['Build', 'Pro Identity'],
          actionLabel: 'View Live ATS Resume',
          actionModule: 'identity',
        },
      ]);
    }

    pushToast({
      tone: 'success',
      title: `${proj.title} verified`,
      description: 'Resume bullet synced to Block 6 (Pro Identity).',
    });
  };

  const handleAddCustomProject = (project: ProjectProof) => {
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        isSampleData: false,
        projects: [project, ...prev.projects],
      }),
      '4. Build',
      `Added build spec "${project.title}" to Proof-of-Work queue.`
    );
    pushToast({ tone: 'success', title: `Added project "${project.title}"` });
  };

  const handleUpdateProject = (projectId: string, updates: Partial<ProjectProof>) => {
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === projectId ? { ...p, ...updates } : p)),
      }),
      '4. Build',
      `Updated project specification.`
    );
    pushToast({ tone: 'success', title: 'Project details saved' });
  };

  const handleDuplicateProject = (projectId: string) => {
    const src = graph.projects.find((p) => p.id === projectId);
    if (!src) return;
    const copy: ProjectProof = {
      ...src,
      id: `proj-copy-${Date.now()}`,
      title: `${src.title} (Copy)`,
      verified: false,
      custom: true,
      architectureReview: undefined,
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

  const handleToggleOpportunity = (oppId: string) => {
    const opp = graph.opportunities.find((o) => o.id === oppId);
    if (!opp) return;
    const joining = !opp.joined;

    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        opportunities: prev.opportunities.map((o) =>
          o.id === oppId ? { ...o, joined: joining } : o
        ),
      }),
      '5. Opportunities',
      joining
        ? `Registered for ${opp.title}. Peer team matching enabled.`
        : `Withdrew registration from ${opp.title}.`
    );
    pushToast({
      tone: joining ? 'success' : 'info',
      title: joining ? `Registered for ${opp.title}` : `Withdrew from ${opp.title}`,
    });
  };

  const handleUpdateOppNotes = (oppId: string, notes: string) => {
    setGraph((prev) => ({
      ...prev,
      opportunities: prev.opportunities.map((o) => (o.id === oppId ? { ...o, notes } : o)),
    }));
  };

  const handleUpdateIdentityOverrides = (updates: {
    headlineOverride?: string;
    portfolioUrl?: string;
    outreachOverride?: string;
  }) => {
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        isSampleData: false,
        ...updates,
      }),
      '6. Identity',
      'Updated Pro Identity headline, outreach draft, and portfolio links.'
    );
    pushToast({ tone: 'success', title: 'Pro Identity updated' });
  };

  const handleApplyJob = (jobId: string) => {
    const job = graph.jobs.find((j) => j.id === jobId);
    if (!job || job.applied) return;

    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        jobs: prev.jobs.map((j) => (j.id === jobId ? { ...j, applied: true } : j)),
      }),
      '7. Jobs',
      `Submitted tailored Career Ledger application to ${job.company} (${job.role}).`
    );
    pushToast({
      tone: 'success',
      title: `Applied to ${job.company}`,
      description: `${job.role} logged in your Career Ledger.`,
      undoLabel: 'Undo',
      onUndo: () => handleWithdrawJob(jobId),
    });
  };

  const handleWithdrawJob = (jobId: string) => {
    const job = graph.jobs.find((j) => j.id === jobId);
    setGraph((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) => (j.id === jobId ? { ...j, applied: false } : j)),
    }));
    if (job) {
      pushToast({
        tone: 'info',
        title: `Withdrew application for ${job.company}`,
        undoLabel: 'Undo',
        onUndo: () => {
          setGraph((prev) => ({
            ...prev,
            jobs: prev.jobs.map((j) => (j.id === jobId ? { ...j, applied: true } : j)),
          }));
        },
      });
    }
  };

  const handleToggleSaveJob = (jobId: string) => {
    const target = graph.jobs.find((j) => j.id === jobId);
    if (!target) return;
    const nextSaved = !target.saved;
    setGraph((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) => (j.id === jobId ? { ...j, saved: nextSaved } : j)),
    }));
    pushToast({
      tone: 'info',
      title: nextSaved ? `Bookmarked ${target.company}` : `Removed bookmark for ${target.company}`,
    });
  };

  const handleAddCustomJob = (job: JobRole) => {
    syncGraphWithEvent(
      (prev) => ({
        ...prev,
        isSampleData: false,
        jobs: [job, ...prev.jobs],
      }),
      '7. Jobs',
      `Reverse-engineered ${job.company} (${job.role}) JD into Placement Tracker.`
    );
    pushToast({
      tone: 'success',
      title: `Added ${job.company} — ${job.role}`,
      description: 'Match score and tailored mock interview question generated.',
    });
  };

  const handleDeleteJob = (jobId: string) => {
    const target = graph.jobs.find((j) => j.id === jobId);
    if (!target) return;
    const snapshot = graph;
    setConfirmState({
      open: true,
      title: `Remove "${target.company} — ${target.role}"?`,
      description: 'This removes the role from your Placements tracker.',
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
      title: 'Career Graph reset to sample profile',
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
      title: 'Reset Career Graph to sample data?',
      description:
        'This restores the default Aarav Sharma sample profile, skills, projects, and chat history. An Undo option will appear briefly afterwards.',
      confirmLabel: 'Reset Graph',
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

  const openAiAgentFromHeader = () => {
    if (window.innerWidth < 1024) {
      setMobileAgentOpen(true);
    } else {
      agentInputRef.current?.focus();
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#070B16] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row transition-colors duration-150">
      <a
        href="#main-workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-3 focus:py-2 focus:rounded-lg focus:bg-violet-600 focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Mobile Header Bar (320px-safe, compact <=58px height) */}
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
              <button
                type="button"
                onClick={() => handleSelectModule('discover')}
                title="View detailed career progress in Discover"
                className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-violet-700 dark:text-violet-300 font-semibold truncate hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded"
              >
                <span className="hidden min-[380px]:inline font-sans font-medium text-slate-500 dark:text-slate-400">
                  Progress:
                </span>
                <span>{overallReadiness}%</span>
                <span className="hidden sm:inline font-sans font-normal text-slate-500 dark:text-slate-400">
                  complete
                </span>
              </button>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <div className="w-12 h-1 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden shrink-0">
                <div
                  className="h-full bg-violet-600 dark:bg-violet-500 transition-all duration-300"
                  style={{ width: `${overallReadiness}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {currentNav.step}. {currentNav.label}
              </p>
            </div>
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
            onClick={() => setMobileAgentOpen(true)}
            className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            <Bot className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden min-[360px]:inline">AI Agent</span>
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

      {/* Left Sidebar Rail (240px–256px desktop, fixed slide-over drawer on mobile) */}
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
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Student Career Graph
              </p>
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

          {/* North Star Readiness Summary */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 space-y-2">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Target Role</p>
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                {graph.northStarRole}
              </p>
            </div>
            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-500 dark:text-slate-400">Track Readiness</span>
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

          {/* Mobile Drawer Actions (Reset Graph) */}
          <div className="lg:hidden pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                requestResetGraph();
              }}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Graph to Demo Data
            </button>
          </div>
        </div>

        {/* Career Graph Event Log + Sidebar Footer */}
        <div className="border-t border-slate-200 dark:border-slate-800/90">
          <div className="p-4 hidden lg:block">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
              Career Graph Activity
            </p>
            <div className="space-y-2 max-h-36 overflow-y-auto pr-1 divide-y divide-slate-100 dark:divide-slate-800">
              {graph.events.map((evt) => (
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

      {/* Center Column: Top Header Bar + Onboarding Strip + Active Workspace */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        <header className="hidden lg:flex bg-white dark:bg-[#0B1120] border-b border-slate-200 dark:border-slate-800/90 px-6 xl:px-10 py-3 items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-5 min-w-0">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
              <span className="font-semibold text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                CareerOS
              </span>
              <span aria-hidden="true">/</span>
              <span className="truncate text-slate-700 dark:text-slate-200 font-medium">
                {currentNav.step}. {currentNav.label}
              </span>
            </nav>

            <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 shrink-0" aria-hidden="true" />

            {/* Explicit Header Career Progress Readout */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => handleSelectModule('discover')}
                className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 hover:text-violet-700 dark:hover:text-violet-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded"
                title="View detailed progress in Discover"
              >
                <span>
                  Career progress:{' '}
                  <strong className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {overallReadiness}%
                  </strong>{' '}
                  complete
                </span>
                <span className="w-20 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden hidden xl:inline-block">
                  <span
                    className="block h-full bg-violet-600 dark:bg-violet-500 transition-all duration-300"
                    style={{ width: `${overallReadiness}%` }}
                  />
                </span>
              </button>
              <Tooltip
                content="Calculated from core skills required for your active North Star role. Boost skills in Learn and verify projects in Build."
                label="How career progress is computed"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap transition-colors px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800/70"
              title="Edit student profile"
            >
              {graph.studentName}
              {graph.isSampleData && (
                <span className="text-amber-700 dark:text-amber-400 font-medium">
                  {' '}
                  · Demo
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open Settings"
              title="Settings (Alt+S)"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Help and shortcuts"
              title="Help & shortcuts"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={requestResetGraph}
              title="Reset Career Graph to sample data"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Reset</span>
            </button>

            <button
              type="button"
              onClick={openAiAgentFromHeader}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              <Bot className="w-3.5 h-3.5" />
              AI Agent
            </button>
          </div>
        </header>

        <main
          id="main-workspace"
          tabIndex={-1}
          className="flex-1 p-4 sm:p-6 lg:p-8 xl:p-10 pb-24 lg:pb-10 overflow-y-auto space-y-6 focus:outline-none"
        >
          {/* Dismissible Prioritized 4-Step Quick-Start Onboarding Strip */}
          {!onboardingDismissed && onboardingCompletedCount < onboardingSteps.length && (
            <section
              aria-label="Quick Start onboarding checklist"
              className="max-w-5xl bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3 no-print"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <span>Quick Start</span>
                  <span className="font-mono tabular-nums text-violet-700 dark:text-violet-400">
                    {onboardingCompletedCount} of {onboardingSteps.length} completed
                  </span>
                  {graph.isSampleData && (
                    <span className="text-[11px] font-normal text-amber-700 dark:text-amber-400">
                      · Demo Data Active
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
                  >
                    Personalize Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnboardingDismissed(true)}
                    aria-label="Dismiss quick start guide"
                    className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {onboardingSteps.map((step) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => {
                      if (step.action === 'settings') {
                        setSettingsOpen(true);
                      } else {
                        handleSelectModule(step.action);
                      }
                    }}
                    className={`min-h-[42px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                      step.done
                        ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700/90 bg-slate-50/70 dark:bg-[#0D1426] hover:border-violet-500 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {step.done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
                      )}
                      <span className="truncate font-medium">
                        {step.stepNum}. {step.label}
                      </span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                  </button>
                ))}
              </div>
            </section>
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
            />
          )}

          {activeModule === 'build' && (
            <BuildModule
              graph={graph}
              onVerifyProject={handleVerifyProject}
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
              onToggleJoin={handleToggleOpportunity}
              onUpdateNotes={handleUpdateOppNotes}
            />
          )}

          {activeModule === 'identity' && (
            <IdentityModule
              graph={graph}
              onNavigate={handleSelectModule}
              onUpdateOverrides={handleUpdateIdentityOverrides}
              onNotify={(title, tone = 'success') => pushToast({ tone, title })}
            />
          )}

          {activeModule === 'jobs' && (
            <JobsModule
              graph={graph}
              computeMatchScore={computeMatchScore}
              interviewHistory={interviewHistory}
              onSaveInterviewRecord={handleSaveInterviewRecord}
              onApplyJob={handleApplyJob}
              onWithdrawJob={handleWithdrawJob}
              onToggleSaveJob={handleToggleSaveJob}
              onAddCustomJob={handleAddCustomJob}
              onDeleteJob={handleDeleteJob}
              onNavigate={handleSelectModule}
              onNotify={(title, tone = 'success') => pushToast({ tone, title })}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (5 clean items with large touch targets) */}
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

      {/* Right Dock: Persistent AI Career Agent */}
      <AgentDock
        messages={messages}
        chatInput={chatInput}
        isThinking={isAgentThinking}
        mobileOpen={mobileAgentOpen}
        inputRef={agentInputRef}
        onCloseMobile={() => setMobileAgentOpen(false)}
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
        onboardingDismissed={onboardingDismissed}
        onRestoreOnboarding={() => setOnboardingDismissed(false)}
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
