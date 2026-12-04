import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Loader2,
  AlertCircle,
  AlertTriangle,
  Plus,
  Search,
  Copy,
  Check,
  Pencil,
  Trash2,
  Files,
  RefreshCw,
  ShieldCheck,
  Info,
  Download,
  Terminal,
  GitBranch,
  History,
  Bug,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  GitCommitHorizontal,
} from 'lucide-react';
import type {
  CareerGraph,
  EvaluationAttemptRecord,
  EvaluationStatus,
  PreflightDiagnostics,
  ProjectProof,
  ProjectWorkflowStage,
} from '../types/careeros';
import type { ServerEvaluateResponse } from '../server/evaluatorService';
import { fetchWithTimeout, parseApiJson } from '../utils/api';
import {
  EVALUATOR_VERSION,
  MAX_RETRIES_PER_COMMIT,
  formatEvaluationOutcomeMessage,
  getAttemptCountForCommit,
  isValidNumericScore,
} from '../utils/evaluationEngine';
import { getEffectiveProjectStage } from '../utils/scoring';
import { safeJsonDownload } from '../utils/storage';
import { SkeletonBlock } from './ui/SkeletonBlock';
import {
  EVALUATION_STATUS_LABELS,
  EvaluationHistoryList,
} from './ui/EvaluationHistoryList';

interface BuildModuleProps {
  graph: CareerGraph;
  onRecordEvaluationAttempt: (
    result: ServerEvaluateResponse,
    expectedGraphVersion: number
  ) => void;
  onAddCustomProject: (project: ProjectProof) => void;
  onUpdateProject: (projectId: string, updates: Partial<ProjectProof>) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onNotify?: (title: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

const WORKFLOW_STAGES: ProjectWorkflowStage[] = [
  'Idea',
  'In Progress',
  'Submitted',
  'Under Review',
  'Verified',
];

export const BuildModule: React.FC<BuildModuleProps> = ({
  graph,
  onRecordEvaluationAttempt,
  onAddCustomProject,
  onUpdateProject,
  onDuplicateProject,
  onDeleteProject,
  onNotify,
}) => {
  const [repoInputs, setRepoInputs] = useState<Record<string, string>>({});
  const [branchInputs, setBranchInputs] = useState<Record<string, string>>({});
  const [notesInputs, setNotesInputs] = useState<Record<string, string>>({});
  const [testCmdInputs, setTestCmdInputs] = useState<Record<string, string>>({});
  const [timeoutInputs, setTimeoutInputs] = useState<Record<string, number>>({});
  const [configOpenIds, setConfigOpenIds] = useState<Record<string, boolean>>({});
  const [historyOpenIds, setHistoryOpenIds] = useState<Record<string, boolean>>({});
  const [recoveryPickerMode, setRecoveryPickerMode] = useState<
    Record<string, 'branch' | 'commit' | null>
  >({});
  const [recoveryPickerValue, setRecoveryPickerValue] = useState<Record<string, string>>({});

  const [preflightByProj, setPreflightByProj] = useState<Record<string, PreflightDiagnostics>>({});
  const [preflightBusyId, setPreflightBusyId] = useState<string | null>(null);

  const [evalPhaseByProj, setEvalPhaseByProj] = useState<
    Record<string, 'queued' | 'running' | null>
  >({});
  const [verifyErrors, setVerifyErrors] = useState<Record<string, string>>({});
  const [reportedTickets, setReportedTickets] = useState<Record<string, string>>({});
  const [reportingId, setReportingId] = useState<string | null>(null);

  const seqRef = useRef<Record<string, number>>({});

  const [statusFilter, setStatusFilter] = useState<'all' | 'recommended' | 'verified'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'verified' | 'title'>('default');

  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customStack, setCustomStack] = useState('Python, FastAPI, PostgreSQL');
  const [customSkillIds, setCustomSkillIds] = useState<string[]>(
    graph.skills.slice(0, 2).map((s) => s.id)
  );
  const [formErrors, setFormErrors] = useState<{ title?: string; desc?: string; skills?: string }>({});

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editStack, setEditStack] = useState('');
  const [editRepoUrl, setEditRepoUrl] = useState('');
  const [editBullet, setEditBullet] = useState('');
  const [editErrors, setEditErrors] = useState<{
    title?: string;
    desc?: string;
    repoUrl?: string;
    bullet?: string;
  }>({});

  const [bulletDrafts, setBulletDrafts] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredProjects = useMemo(() => {
    return [...graph.projects]
      .filter((p) => {
        if (statusFilter === 'recommended' && p.verified) return false;
        if (statusFilter === 'verified' && !p.verified) return false;
        if (query.trim()) {
          const q = query.trim().toLowerCase();
          return (
            p.title.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q) ||
            p.techStack.some((t) => t.toLowerCase().includes(q))
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'verified') return Number(b.verified) - Number(a.verified);
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        return 0;
      });
  }, [graph.projects, statusFilter, query, sortBy]);

  const historyByProject = useMemo(() => {
    const map: Record<string, EvaluationAttemptRecord[]> = {};
    for (const item of graph.evaluationHistory ?? []) {
      if (!map[item.projectId]) map[item.projectId] = [];
      map[item.projectId].push(item);
    }
    for (const key of Object.keys(map)) {
      map[key] = [...map[key]].sort((a, b) => b.attemptNumber - a.attemptNumber);
    }
    return map;
  }, [graph.evaluationHistory]);

  const handleToggleChecklist = (proj: ProjectProof, itemId: string) => {
    const existing = proj.checklist ?? [
      { id: 'c1', label: 'Public repository URL or architecture notes ready', done: false },
      { id: 'c2', label: 'Core deliverables implemented', done: false },
    ];
    const updated = existing.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c));
    const currentStage = getEffectiveProjectStage(proj);
    const nextStage =
      currentStage === 'Idea' && updated.some((c) => c.done) ? 'In Progress' : proj.workflowStage;

    onUpdateProject(proj.id, {
      checklist: updated,
      workflowStage: nextStage,
    });
  };

  const handleStageSelect = (proj: ProjectProof, stage: ProjectWorkflowStage) => {
    if (stage === 'Verified' || stage === 'Under Review') return;
    onUpdateProject(proj.id, { workflowStage: stage });
  };

  const getCurrentSkillScoresMap = (skillIds: string[]): Record<string, number> => {
    const map: Record<string, number> = {};
    for (const id of skillIds) {
      const sk = graph.skills.find((s) => s.id === id);
      map[id] = sk && isValidNumericScore(sk.level) ? sk.level : 0;
    }
    return map;
  };

  const handleRunPreflight = async (proj: ProjectProof): Promise<PreflightDiagnostics | null> => {
    const rawUrl = (repoInputs[proj.id] ?? proj.repoUrl ?? '').trim();
    const branchOrCommit = (branchInputs[proj.id] ?? proj.branchOrCommit ?? 'main').trim() || 'main';
    const testCommand = (testCmdInputs[proj.id] ?? proj.testCommand ?? '').trim();
    const timeoutSeconds = timeoutInputs[proj.id] ?? proj.timeoutSeconds ?? 60;

    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          setVerifyErrors((prev) => ({
            ...prev,
            [proj.id]: 'Repository URL must start with https:// or http://',
          }));
          return null;
        }
      } catch {
        setVerifyErrors((prev) => ({
          ...prev,
          [proj.id]: 'Enter a valid repository URL (or leave blank to evaluate spec + notes).',
        }));
        return null;
      }
    }

    setPreflightBusyId(proj.id);
    setVerifyErrors((prev) => {
      const next = { ...prev };
      delete next[proj.id];
      return next;
    });

    try {
      const res = await fetchWithTimeout('/api/build/preflight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoUrl: rawUrl || undefined,
          branchOrCommit,
          techStack: proj.techStack,
          testCommand: testCommand || undefined,
          timeoutSeconds,
        }),
      });
      const diag = await parseApiJson<PreflightDiagnostics>(res);
      setPreflightByProj((prev) => ({ ...prev, [proj.id]: diag }));
      if (!diag.canEvaluate && diag.blockingReason) {
        onNotify?.('Preflight check flagged a blocking issue', 'warning');
      } else {
        onNotify?.('Preflight environment diagnostics passed', 'info');
      }
      return diag;
    } catch (err) {
      setVerifyErrors((prev) => ({
        ...prev,
        [proj.id]: err instanceof Error ? err.message : 'Preflight check could not complete.',
      }));
      return null;
    } finally {
      setPreflightBusyId(null);
    }
  };

  const handleRunEvaluation = async (
    proj: ProjectProof,
    opts?: { branchOverride?: string }
  ) => {
    if (evalPhaseByProj[proj.id]) return;

    const rawUrl = (repoInputs[proj.id] ?? proj.repoUrl ?? '').trim();
    const branchOrCommit =
      opts?.branchOverride?.trim() ||
      (branchInputs[proj.id] ?? proj.branchOrCommit ?? 'main').trim() ||
      'main';
    const testCommand = (testCmdInputs[proj.id] ?? proj.testCommand ?? '').trim();
    const timeoutSeconds = timeoutInputs[proj.id] ?? proj.timeoutSeconds ?? 60;

    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          setVerifyErrors((prev) => ({
            ...prev,
            [proj.id]: 'Repository URL must start with https:// or http://',
          }));
          return;
        }
      } catch {
        setVerifyErrors((prev) => ({
          ...prev,
          [proj.id]: 'Enter a valid URL (or leave blank to evaluate spec + notes).',
        }));
        return;
      }
    }

    const submittedUrl =
      rawUrl || `${graph.portfolioUrl || 'https://github.com/student'}/${proj.id}`;
    const expectedGraphVersion = graph.version ?? 1;
    const prevSeq = Math.max(
      seqRef.current[proj.id] ?? 0,
      graph.latestEvaluationSequenceByProject?.[proj.id] ?? 0
    );
    const nextSeq = prevSeq + 1;
    seqRef.current[proj.id] = nextSeq;

    const idempotencyKey = `idem-${proj.id}-${branchOrCommit}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const evaluationId = `eval-${Date.now()}-${nextSeq}`;

    setVerifyErrors((prev) => {
      const next = { ...prev };
      delete next[proj.id];
      return next;
    });
    setEvalPhaseByProj((prev) => ({ ...prev, [proj.id]: 'queued' }));

    // Save config inputs cleanly onto project without modifying verified score
    onUpdateProject(proj.id, {
      repoUrl: rawUrl || proj.repoUrl,
      branchOrCommit,
      testCommand: testCommand || undefined,
      timeoutSeconds,
    });

    const currentSkillScores = getCurrentSkillScoresMap(proj.skillIds);
    const scoreBefore =
      proj.skillIds.length > 0
        ? Math.round(
            proj.skillIds.reduce((sum, id) => sum + (currentSkillScores[id] ?? 0), 0) /
              proj.skillIds.length
          )
        : 0;

    try {
      setEvalPhaseByProj((prev) => ({ ...prev, [proj.id]: 'running' }));
      const res = await fetchWithTimeout(
        '/api/build/evaluate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            evaluationId,
            idempotencyKey,
            userId: graph.studentEmail || graph.studentName || 'student-local',
            projectId: proj.id,
            projectTitle: proj.title,
            projectDescription: proj.description,
            techStack: proj.techStack,
            repoUrl: rawUrl ? submittedUrl : undefined,
            branchOrCommit,
            testCommand: testCommand || undefined,
            timeoutSeconds,
            implementationNotes: notesInputs[proj.id] || '',
            northStarRole: graph.northStarRole,
            targetSkillIds: proj.skillIds,
            currentSkillScores,
            graphVersion: expectedGraphVersion,
            attemptSequence: nextSeq,
          }),
        },
        Math.max(15000, timeoutSeconds * 1000)
      );

      const data = await parseApiJson<ServerEvaluateResponse>(res);
      if (data.attempt?.preflight) {
        setPreflightByProj((prev) => ({ ...prev, [proj.id]: data.attempt.preflight! }));
      }
      if (data.resumeBullet) {
        setBulletDrafts((prev) => ({ ...prev, [proj.id]: data.resumeBullet! }));
      }

      onRecordEvaluationAttempt(data, expectedGraphVersion);
    } catch (err) {
      // Failed HTTP / network / HTML response MUST preserve existing skill scores and log diagnostic record!
      const msg = err instanceof Error ? err.message : 'Unable to reach evaluation service.';
      const isTimeout = msg.toLowerCase().includes('timed out') || msg.toLowerCase().includes('timeout');
      const isParse = msg.toLowerCase().includes('json') || msg.toLowerCase().includes('html');
      const errStatus: EvaluationStatus = isTimeout
        ? 'timeout'
        : isParse
          ? 'parser_error'
          : 'dependency_error';

      const preservedAttempt: EvaluationAttemptRecord = {
        evaluationId,
        userId: graph.studentEmail || 'student-local',
        projectId: proj.id,
        repositoryUrl: rawUrl || '',
        commitShaOrBranch: branchOrCommit,
        branch: branchOrCommit,
        timestamp: new Date().toISOString(),
        startedAt: new Date().toISOString(),
        attemptSequence: nextSeq,
        attemptNumber: (historyByProject[proj.id]?.length ?? 0) + 1,
        idempotencyKey,
        targetSkill: proj.skillIds[0] || 'general',
        affectedSkillIds: proj.skillIds,
        evaluationStatus: errStatus,
        buildStatus: 'skipped',
        dependencyStatus: 'unavailable',
        rawTestOutput: `[CLIENT-SIDE TRANSPORT ERROR]\nStatus: ${errStatus}\nMessage: ${msg}`,
        testsDiscovered: null,
        passedTests: null,
        failedTests: null,
        skippedTests: null,
        scoreBeforeEvaluation: scoreBefore,
        scoreAfterEvaluation: null,
        scoreBeforeMap: currentSkillScores,
        scoreSource: 'preserved_on_error',
        errorMessage: msg,
        userFriendlySummary: formatEvaluationOutcomeMessage({
          status: errStatus,
          scoreBefore,
          scoreAfter: null,
          errorMessage: msg,
        }),
        evaluatorVersion: EVALUATOR_VERSION,
        graphVersionAtStart: expectedGraphVersion,
        validation: {
          valid: false,
          testCommandStarted: false,
          buildSucceeded: false,
          testsDiscovered: null,
          validExitStatus: false,
          exitCode: null,
          outputParsed: false,
          hasTestCounts: false,
          schemaValid: false,
          commitRecorded: Boolean(branchOrCommit),
          failedChecks: [msg],
        },
        serverValidated: false,
      };

      onRecordEvaluationAttempt(
        {
          attempt: preservedAttempt,
          deduplicated: false,
          retriesRemaining: Math.max(
            0,
            MAX_RETRIES_PER_COMMIT -
              getAttemptCountForCommit(graph.evaluationHistory, proj.id, branchOrCommit) -
              1
          ),
        },
        expectedGraphVersion
      );
      setVerifyErrors((prev) => ({
        ...prev,
        [proj.id]: preservedAttempt.userFriendlySummary,
      }));
    } finally {
      setEvalPhaseByProj((prev) => ({ ...prev, [proj.id]: null }));
    }
  };

  const handleDownloadLogs = (proj: ProjectProof, attempt: EvaluationAttemptRecord) => {
    const content = [
      `CareerOS Evaluation Raw Diagnostic Log`,
      `Evaluation ID: ${attempt.evaluationId}`,
      `Evaluator Version: ${attempt.evaluatorVersion}`,
      `Project: ${proj.title} (${proj.id})`,
      `Repository: ${attempt.repositoryUrl || 'Architecture / Notes mode'}`,
      `Commit / Branch: ${attempt.commitShaOrBranch}`,
      `Timestamp: ${attempt.timestamp}`,
      `Status: ${attempt.evaluationStatus}`,
      `Build Status: ${attempt.buildStatus}`,
      `Dependency Status: ${attempt.dependencyStatus}`,
      `Tests Discovered: ${attempt.testsDiscovered ?? 'N/A'}`,
      `Passed / Failed / Skipped: ${attempt.passedTests ?? '-'} / ${attempt.failedTests ?? '-'} / ${attempt.skippedTests ?? '-'}`,
      `Score Before: ${attempt.scoreBeforeEvaluation}%`,
      `Score After: ${attempt.scoreAfterEvaluation !== null ? `${attempt.scoreAfterEvaluation}%` : `Unchanged (${attempt.scoreBeforeEvaluation}% preserved)`}`,
      `Score Source: ${attempt.scoreSource}`,
      `Summary: ${attempt.userFriendlySummary}`,
      attempt.errorMessage ? `Error Detail: ${attempt.errorMessage}` : '',
      `\n--- PREFLIGHT CHECKS ---`,
      ...(attempt.preflight?.checks.map(
        (c) => `[${c.status.toUpperCase()}] ${c.label}: ${c.detail}`
      ) ?? ['No preflight snapshot attached.']),
      `\n--- VALIDATION CHECKS ---`,
      `Valid: ${attempt.validation.valid}`,
      ...(attempt.validation.failedChecks.length > 0
        ? attempt.validation.failedChecks.map((f) => `- ${f}`)
        : ['- All schema, build, exit-code, and test-count checks passed.']),
      `\n--- RAW TEST OUTPUT ---\n${attempt.rawTestOutput}`,
    ]
      .filter(Boolean)
      .join('\n');

    safeJsonDownload(
      `careeros-eval-${attempt.evaluationId}.log`,
      content,
      'text/plain;charset=utf-8'
    );
    onNotify?.('Downloaded evaluation diagnostic logs', 'info');
  };

  const handleCopyDiagnostics = async (attempt: EvaluationAttemptRecord) => {
    const details = JSON.stringify(
      {
        evaluationId: attempt.evaluationId,
        status: attempt.evaluationStatus,
        commitShaOrBranch: attempt.commitShaOrBranch,
        buildStatus: attempt.buildStatus,
        dependencyStatus: attempt.dependencyStatus,
        testsDiscovered: attempt.testsDiscovered,
        passedTests: attempt.passedTests,
        failedTests: attempt.failedTests,
        skippedTests: attempt.skippedTests,
        scoreBefore: attempt.scoreBeforeEvaluation,
        scoreAfter: attempt.scoreAfterEvaluation,
        scoreSource: attempt.scoreSource,
        errorMessage: attempt.errorMessage,
        evaluatorVersion: attempt.evaluatorVersion,
        failedValidationChecks: attempt.validation.failedChecks,
      },
      null,
      2
    );
    try {
      await navigator.clipboard.writeText(details);
      onNotify?.('Diagnostic details copied to clipboard', 'success');
    } catch {
      onNotify?.('Clipboard blocked — download raw logs instead.', 'warning');
    }
  };

  const handleReportEvaluatorIssue = async (
    proj: ProjectProof,
    attempt: EvaluationAttemptRecord
  ) => {
    setReportingId(proj.id);
    try {
      const res = await fetchWithTimeout('/api/build/report-issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evaluationId: attempt.evaluationId,
          projectId: proj.id,
          summary: `${attempt.evaluationStatus}: ${attempt.errorMessage || attempt.userFriendlySummary} (Commit: ${attempt.commitShaOrBranch}, Evaluator: ${attempt.evaluatorVersion})`,
        }),
      });
      const ticket = await parseApiJson<{ ticketId: string }>(res);
      setReportedTickets((prev) => ({ ...prev, [attempt.evaluationId]: ticket.ticketId }));
      onNotify?.(`Issue logged (${ticket.ticketId}). Your score remains safe.`, 'info');
    } catch {
      onNotify?.('Could not submit report right now — copy diagnostic details to share.', 'warning');
    } finally {
      setReportingId(null);
    }
  };

  const toggleCustomSkill = (skillId: string) => {
    setCustomSkillIds((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId]
    );
    if (formErrors.skills) setFormErrors((p) => ({ ...p, skills: undefined }));
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { title?: string; desc?: string; skills?: string } = {};
    if (!customTitle.trim()) errs.title = 'Project title is required.';
    if (!customDesc.trim()) errs.desc = 'Describe the architecture scope or problem solved.';
    if (graph.skills.length > 0 && customSkillIds.length === 0) {
      errs.skills = 'Select at least 1 skill linked to this project.';
    }
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    const stackList = customStack
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const newProject: ProjectProof = {
      id: `proj-custom-${Date.now()}`,
      title: customTitle.trim(),
      description: customDesc.trim(),
      architectureSpec: `${(stackList.length ? stackList : ['Python', 'PostgreSQL']).join(' · ')} custom implementation`,
      requirements: [
        'Define clear input/output contracts and edge-case handling',
        'Include reproducible unit/integration tests and README setup steps',
      ],
      expectedDeliverables: [
        'Public GitHub repository with runnable test suite',
        'Validated evaluation & approved ATS resume bullet',
      ],
      techStack: stackList.length > 0 ? stackList : ['Python', 'PostgreSQL'],
      skillIds: customSkillIds,
      branchOrCommit: 'main',
      workflowStage: 'Idea',
      checklist: [
        { id: 'c1', label: 'Public repository URL or architecture notes ready', done: false },
        { id: 'c2', label: 'Automated tests implemented and passing locally', done: false },
      ],
      verified: false,
      custom: true,
      resumeBullet: `Built ${customTitle.trim()} using ${(stackList.length ? stackList : ['Python', 'PostgreSQL']).join(', ')}.`,
      bulletApproved: false,
      isAiDraftBullet: false,
    };

    onAddCustomProject(newProject);
    setCustomTitle('');
    setCustomDesc('');
    setFormErrors({});
    setShowCustomForm(false);
  };

  const handleCopyBullet = async (id: string, bullet: string) => {
    try {
      await navigator.clipboard.writeText(bullet);
      setCopiedId(id);
      onNotify?.('Copied ATS resume bullet', 'success');
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onNotify?.('Clipboard blocked — copy bullet manually.', 'warning');
    }
  };

  const startEditing = (proj: ProjectProof) => {
    setEditingId(proj.id);
    setEditTitle(proj.title);
    setEditDesc(proj.description);
    setEditStack(proj.techStack.join(', '));
    setEditRepoUrl(proj.repoUrl ?? '');
    setEditBullet(proj.resumeBullet);
    setEditErrors({});
  };

  const saveEditing = (projectId: string) => {
    const errs: { title?: string; desc?: string; repoUrl?: string; bullet?: string } = {};
    if (!editTitle.trim()) errs.title = 'Project title is required.';
    if (!editDesc.trim()) errs.desc = 'Project description is required.';
    if (!editBullet.trim()) errs.bullet = 'Resume bullet cannot be empty.';
    if (editRepoUrl.trim()) {
      try {
        const parsed = new URL(editRepoUrl.trim());
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          errs.repoUrl = 'Repository URL must start with https:// or http://';
        }
      } catch {
        errs.repoUrl = 'Enter a valid repository URL.';
      }
    }

    if (Object.keys(errs).length > 0) {
      setEditErrors(errs);
      return;
    }

    const parsedStack = editStack
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    onUpdateProject(projectId, {
      title: editTitle.trim(),
      description: editDesc.trim(),
      techStack: parsedStack.length > 0 ? parsedStack : ['Python'],
      repoUrl: editRepoUrl.trim() || undefined,
      resumeBullet: editBullet.trim(),
    });
    setEditingId(null);
    setEditErrors({});
  };

  return (
    <section className="max-w-5xl space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            Block 4 · Score-Protected Evaluation Engine
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Build, Evaluate &amp; Verify Projects
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Run preflight environment diagnostics before testing. Existing verified skill scores are
            automatically preserved if tests fail, dependencies error, or the evaluator times out.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCustomForm((prev) => !prev)}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 self-start"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Custom Project
        </button>
      </header>

      {/* Search, Filter & Sort Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0D1426] rounded-lg">
          {(['all', 'recommended', 'verified'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === tab
                  ? 'bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab === 'all' ? 'All Builds' : tab === 'recommended' ? 'In Pipeline' : 'Verified'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-48 min-w-[140px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title or tech..."
              aria-label="Search build projects"
              className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
            />
          </div>
          <select
            aria-label="Sort build projects"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'default' | 'verified' | 'title')}
            className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500"
          >
            <option value="default">Sort: Queue Order</option>
            <option value="verified">Sort: Verified First</option>
            <option value="title">Sort: Title A–Z</option>
          </select>
        </div>
      </div>

      {showCustomForm && (
        <form
          onSubmit={handleCreateCustom}
          noValidate
          className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Register Custom Proof-of-Work Spec
          </h3>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
                htmlFor="custom-proj-title"
              >
                Project Title
              </label>
              <input
                id="custom-proj-title"
                type="text"
                value={customTitle}
                onChange={(e) => {
                  setCustomTitle(e.target.value);
                  if (formErrors.title) setFormErrors((p) => ({ ...p, title: undefined }));
                }}
                placeholder="e.g. Distributed Log Aggregator"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
              {formErrors.title && (
                <p className="text-[11px] text-red-600 dark:text-red-400">{formErrors.title}</p>
              )}
            </div>
            <div className="space-y-1">
              <label
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
                htmlFor="custom-proj-stack"
              >
                Recommended Tech Stack (comma-separated)
              </label>
              <input
                id="custom-proj-stack"
                type="text"
                value={customStack}
                onChange={(e) => setCustomStack(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label
              className="text-xs font-medium text-slate-700 dark:text-slate-300"
              htmlFor="custom-proj-desc"
            >
              System Scope &amp; Problem Solved
            </label>
            <textarea
              id="custom-proj-desc"
              rows={2}
              value={customDesc}
              onChange={(e) => {
                setCustomDesc(e.target.value);
                if (formErrors.desc) setFormErrors((p) => ({ ...p, desc: undefined }));
              }}
              placeholder="Describe the architecture, scale, or problem addressed..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
            />
            {formErrors.desc && (
              <p className="text-[11px] text-red-600 dark:text-red-400">{formErrors.desc}</p>
            )}
          </div>

          {graph.skills.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Linked Career Graph Skills (updated only on completed, valid evaluation)
              </p>
              <div className="flex flex-wrap gap-2">
                {graph.skills.map((sk) => {
                  const checked = customSkillIds.includes(sk.id);
                  return (
                    <label
                      key={sk.id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-violet-600 bg-violet-50 dark:bg-violet-600/20 text-violet-800 dark:text-violet-300 font-medium'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCustomSkill(sk.id)}
                        className="accent-violet-600"
                      />
                      <span>{sk.name}</span>
                    </label>
                  );
                })}
              </div>
              {formErrors.skills && (
                <p className="text-[11px] text-red-600 dark:text-red-400">{formErrors.skills}</p>
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="min-h-[38px] px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors"
            >
              Add to Build Queue
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCustomForm(false);
                setFormErrors({});
              }}
              className="min-h-[38px] px-3 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {graph.projects.length === 0 ? (
        <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No projects in your Build pipeline yet
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
            Add an existing GitHub repository or start a custom build spec for {graph.northStarRole}.
            Once verified, your project establishes Verified Experience and unlocks approved resume bullets.
          </p>
          <button
            type="button"
            onClick={() => setShowCustomForm(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Add First Project
          </button>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No project builds match your filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('all');
              setQuery('');
            }}
            className="text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
          >
            Reset project filters
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredProjects.map((proj) => {
            const evalPhase = evalPhaseByProj[proj.id];
            const isBusy = Boolean(evalPhase);
            const isPreflightBusy = preflightBusyId === proj.id;
            const errMsg = verifyErrors[proj.id];
            const isEditing = editingId === proj.id;
            const stage = isBusy ? 'Under Review' : getEffectiveProjectStage(proj);
            const stageIndex = WORKFLOW_STAGES.indexOf(stage);
            const checklist = proj.checklist ?? [
              { id: 'c1', label: 'Public repository URL or architecture notes ready', done: Boolean(proj.repoUrl) },
              { id: 'c2', label: 'Requirements & tests documented', done: proj.verified },
            ];
            const activeBullet = bulletDrafts[proj.id] ?? proj.resumeBullet;
            const bulletHasUnsaved =
              bulletDrafts[proj.id] !== undefined && bulletDrafts[proj.id] !== proj.resumeBullet;
            const needsUserApproval = proj.verified && proj.bulletApproved === false;

            const projAttempts = historyByProject[proj.id] ?? [];
            const latestAttempt = projAttempts[0];
            const preflight = preflightByProj[proj.id] ?? latestAttempt?.preflight;
            const currentBranch = (branchInputs[proj.id] ?? proj.branchOrCommit ?? 'main').trim() || 'main';
            const attemptsOnBranch = getAttemptCountForCommit(
              graph.evaluationHistory,
              proj.id,
              latestAttempt?.commitShaOrBranch || currentBranch
            );
            const retriesRemaining = Math.max(0, MAX_RETRIES_PER_COMMIT - attemptsOnBranch);

            return (
              <article
                key={proj.id}
                className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5"
              >
                {/* Header + Stage + Actions */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <Code2 className="w-4 h-4 text-violet-700 dark:text-violet-400 shrink-0" />
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Stack: {proj.techStack.join(' · ')}
                      </span>
                    </div>
                    <h3 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                      {proj.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`text-xs font-semibold mr-2 ${
                        stage === 'Verified'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : stage === 'Under Review'
                            ? 'text-violet-700 dark:text-violet-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      Stage: {stage}
                    </span>
                    <button
                      type="button"
                      onClick={() => startEditing(proj)}
                      title="Edit project"
                      aria-label={`Edit ${proj.title}`}
                      className="p-1.5 rounded text-slate-400 hover:text-violet-700 dark:hover:text-violet-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateProject(proj.id)}
                      title="Duplicate project spec"
                      aria-label={`Duplicate ${proj.title}`}
                      className="p-1.5 rounded text-slate-400 hover:text-violet-700 dark:hover:text-violet-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Files className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(proj.id)}
                      title="Delete project"
                      aria-label={`Delete ${proj.title}`}
                      className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 5-Stage Progress Bar */}
                <div className="grid grid-cols-5 gap-1.5" aria-label="Project workflow progress">
                  {WORKFLOW_STAGES.map((st, idx) => {
                    const reached = idx <= stageIndex;
                    const canJump =
                      !proj.verified && (st === 'Idea' || st === 'In Progress' || st === 'Submitted');
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={!canJump}
                        onClick={() => canJump && handleStageSelect(proj, st)}
                        className={`px-2 py-1.5 rounded-md text-[11px] font-medium text-center transition-colors border truncate ${
                          reached
                            ? st === 'Verified'
                              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                              : 'border-violet-400 dark:border-violet-500/60 bg-violet-50 dark:bg-violet-600/20 text-violet-800 dark:text-violet-200'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1426] text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>

                {isEditing ? (
                  <div className="space-y-2.5 pt-1">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          Project Title
                        </label>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => {
                            setEditTitle(e.target.value);
                            if (editErrors.title) setEditErrors((p) => ({ ...p, title: undefined }));
                          }}
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                        />
                        {editErrors.title && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">{editErrors.title}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          Tech Stack (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={editStack}
                          onChange={(e) => setEditStack(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Description
                      </label>
                      <textarea
                        rows={2}
                        value={editDesc}
                        onChange={(e) => {
                          setEditDesc(e.target.value);
                          if (editErrors.desc) setEditErrors((p) => ({ ...p, desc: undefined }));
                        }}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Repository URL (optional)
                      </label>
                      <input
                        type="url"
                        value={editRepoUrl}
                        onChange={(e) => setEditRepoUrl(e.target.value)}
                        placeholder="https://github.com/username/repo"
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                      />
                      {editErrors.repoUrl && (
                        <p className="text-[11px] text-red-600 dark:text-red-400">{editErrors.repoUrl}</p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        ATS Resume Bullet
                      </label>
                      <textarea
                        rows={2}
                        value={editBullet}
                        onChange={(e) => setEditBullet(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => saveEditing(proj.id)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium"
                      >
                        Save Edits
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditErrors({});
                        }}
                        className="min-h-[36px] px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {proj.description}
                    </p>

                    <div className="grid md:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div className="space-y-1.5">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          Requirements
                        </p>
                        <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                          {(proj.requirements?.length
                            ? proj.requirements
                            : [proj.architectureSpec]
                          ).map((req) => (
                            <li key={req}>{req}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="space-y-1.5">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          Expected Deliverables
                        </p>
                        <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                          {(proj.expectedDeliverables?.length
                            ? proj.expectedDeliverables
                            : ['Public repository URL', 'Automated test suite & README']
                          ).map((del) => (
                            <li key={del}>{del}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="space-y-1.5">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          Evidence Checklist
                        </p>
                        <div className="space-y-1.5">
                          {checklist.map((item) => (
                            <label
                              key={item.id}
                              className="flex items-start gap-2 text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={item.done}
                                onChange={() => handleToggleChecklist(proj, item.id)}
                                className="accent-violet-600 mt-0.5"
                              />
                              <span className={item.done ? 'line-through opacity-70' : ''}>
                                {item.label}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* Preflight Diagnostics Preview (Requirement 7) */}
                {preflight && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Terminal className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          Test-Environment Preflight Diagnostics
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Ref: {preflight.resolvedCommitSha} ·{' '}
                        {preflight.canEvaluate ? 'Ready to evaluate' : 'Action required'}
                      </span>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-2">
                      {preflight.checks.map((chk) => (
                        <div
                          key={chk.key}
                          className="flex items-start gap-2 p-2 rounded-lg bg-white dark:bg-[#11182B] border border-slate-200/80 dark:border-slate-800"
                        >
                          {chk.status === 'pass' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          ) : chk.status === 'warn' ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {chk.label}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 break-words">
                              {chk.detail}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Latest Evaluation Result Screen (Requirement 5, 6, 9) */}
                {latestAttempt && !isBusy && (
                  <div
                    role={latestAttempt.evaluationStatus !== 'completed' ? 'alert' : 'status'}
                    className={`p-4 sm:p-5 rounded-xl border space-y-4 text-xs ${
                      latestAttempt.evaluationStatus === 'completed'
                        ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-amber-300 dark:border-amber-800/80 bg-amber-50/60 dark:bg-amber-950/25'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-start gap-2">
                        {latestAttempt.evaluationStatus === 'completed' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-0.5">
                          <p className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                            {latestAttempt.userFriendlySummary}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            Eval ID: {latestAttempt.evaluationId} · Commit: {latestAttempt.commitShaOrBranch} · {latestAttempt.evaluatorVersion}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`text-[11px] font-semibold whitespace-nowrap ${
                          latestAttempt.evaluationStatus === 'completed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        Status: {EVALUATION_STATUS_LABELS[latestAttempt.evaluationStatus]}
                      </span>
                    </div>

                    {/* Prominent Side-by-Side Score Before vs Score After Comparison */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="p-3 rounded-lg bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Score Before
                        </p>
                        <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                          {latestAttempt.scoreBeforeEvaluation}%
                        </p>
                      </div>

                      <div className="p-3 rounded-lg bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 flex flex-col justify-center">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Score Change
                        </p>
                        <p
                          className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${
                            latestAttempt.evaluationStatus === 'completed' &&
                            latestAttempt.scoreAfterEvaluation !== null
                              ? latestAttempt.scoreAfterEvaluation -
                                  latestAttempt.scoreBeforeEvaluation >=
                                0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {latestAttempt.evaluationStatus === 'completed' &&
                          latestAttempt.scoreAfterEvaluation !== null
                            ? `${latestAttempt.scoreAfterEvaluation - latestAttempt.scoreBeforeEvaluation >= 0 ? '+' : ''}${latestAttempt.scoreAfterEvaluation - latestAttempt.scoreBeforeEvaluation}%`
                            : '0% (No change)'}
                        </p>
                      </div>

                      <div
                        className={`p-3 rounded-lg border ${
                          latestAttempt.evaluationStatus === 'completed'
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                            : 'bg-white dark:bg-[#0D1426] border-amber-300 dark:border-amber-800/70'
                        }`}
                      >
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Score After
                        </p>
                        <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                          {latestAttempt.evaluationStatus === 'completed' &&
                          latestAttempt.scoreAfterEvaluation !== null
                            ? `${latestAttempt.scoreAfterEvaluation}%`
                            : `Preserved (${latestAttempt.scoreBeforeEvaluation}%)`}
                        </p>
                      </div>
                    </div>

                    {/* Structured Evaluation Metrics Grid (NEVER shows "0%" when not completed!) */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Commit Evaluated
                        </p>
                        <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {latestAttempt.commitShaOrBranch}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Tests Discovered
                        </p>
                        <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {latestAttempt.testsDiscovered ?? 'Not discovered'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Passed / Failed / Skipped
                        </p>
                        <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {latestAttempt.passedTests !== null
                            ? `${latestAttempt.passedTests} / ${latestAttempt.failedTests ?? 0} / ${latestAttempt.skippedTests ?? 0}`
                            : 'Unavailable'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Build · Dependencies · Source
                        </p>
                        <p className="font-semibold text-slate-900 dark:text-slate-100 capitalize truncate">
                          {latestAttempt.buildStatus.replace('_', ' ')} · {latestAttempt.dependencyStatus} ·{' '}
                          <span className="font-mono font-normal normal-case">
                            {latestAttempt.scoreSource}
                          </span>
                        </p>
                      </div>
                    </div>

                    {latestAttempt.errorMessage && latestAttempt.evaluationStatus !== 'completed' && (
                      <div className="p-3 rounded-lg bg-white/80 dark:bg-[#0D1426] border border-amber-200 dark:border-amber-900/60 text-slate-700 dark:text-slate-300">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          Diagnostic explanation:{' '}
                        </span>
                        {latestAttempt.errorMessage}
                      </div>
                    )}

                    {/* All 6 Explicit Recovery Tools */}
                    <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy || retriesRemaining <= 0}
                          onClick={() =>
                            handleRunEvaluation(proj, {
                              branchOverride: latestAttempt.commitShaOrBranch,
                            })
                          }
                          className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-medium"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Retry same commit ({retriesRemaining}/{MAX_RETRIES_PER_COMMIT} left)
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRecoveryPickerMode((prev) => ({
                              ...prev,
                              [proj.id]: prev[proj.id] === 'branch' ? null : 'branch',
                            }));
                            setRecoveryPickerValue((prev) => ({
                              ...prev,
                              [proj.id]: latestAttempt.branch || 'main',
                            }));
                          }}
                          className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium"
                        >
                          <GitBranch className="w-3.5 h-3.5" />
                          Select another branch
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRecoveryPickerMode((prev) => ({
                              ...prev,
                              [proj.id]: prev[proj.id] === 'commit' ? null : 'commit',
                            }));
                            setRecoveryPickerValue((prev) => ({
                              ...prev,
                              [proj.id]: '',
                            }));
                          }}
                          className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium"
                        >
                          <GitCommitHorizontal className="w-3.5 h-3.5" />
                          Select another commit
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownloadLogs(proj, latestAttempt)}
                          className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download logs
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyDiagnostics(latestAttempt)}
                          className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Copy diagnostic details
                        </button>

                        {reportedTickets[latestAttempt.evaluationId] ? (
                          <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                            Reported: {reportedTickets[latestAttempt.evaluationId]}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={reportingId === proj.id}
                            onClick={() => handleReportEvaluatorIssue(proj, latestAttempt)}
                            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:underline text-xs font-medium"
                          >
                            <Bug className="w-3.5 h-3.5" />
                            Report evaluation issue
                          </button>
                        )}
                      </div>

                      {recoveryPickerMode[proj.id] && (
                        <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-700">
                          <input
                            type="text"
                            value={recoveryPickerValue[proj.id] ?? ''}
                            onChange={(e) =>
                              setRecoveryPickerValue((prev) => ({
                                ...prev,
                                [proj.id]: e.target.value,
                              }))
                            }
                            placeholder={
                              recoveryPickerMode[proj.id] === 'branch'
                                ? 'Enter branch name (e.g. feature/fix-redis-tests)'
                                : 'Enter commit SHA (e.g. 9f3c21a)'
                            }
                            aria-label={
                              recoveryPickerMode[proj.id] === 'branch'
                                ? 'Target branch name'
                                : 'Target commit SHA'
                            }
                            className="flex-1 min-w-[200px] min-h-[34px] px-2.5 py-1 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#11182B] text-slate-900 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            disabled={isBusy || !(recoveryPickerValue[proj.id] ?? '').trim()}
                            onClick={() => {
                              const nextRef = (recoveryPickerValue[proj.id] ?? '').trim();
                              if (!nextRef) return;
                              setBranchInputs((prev) => ({ ...prev, [proj.id]: nextRef }));
                              setRecoveryPickerMode((prev) => ({ ...prev, [proj.id]: null }));
                              handleRunEvaluation(proj, { branchOverride: nextRef });
                            }}
                            className="min-h-[34px] px-3 py-1 rounded-md bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-medium"
                          >
                            Run on {recoveryPickerMode[proj.id] === 'branch' ? 'Branch' : 'Commit'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRecoveryPickerMode((prev) => ({ ...prev, [proj.id]: null }))
                            }
                            className="min-h-[34px] px-2.5 py-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Evaluation Runner OR Verified Proof Details */}
                {isBusy ? (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-violet-700 dark:text-violet-400">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>
                        State: {evalPhase === 'queued' ? 'Queued for evaluator' : 'Running preflight & test verification'}... (Existing scores remain protected)
                      </span>
                    </div>
                    <SkeletonBlock lines={3} label="Evaluating project repository and tests" />
                  </div>
                ) : (
                  <>
                    {proj.verified && (
                      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4 text-xs">
                        {proj.repoUrl && (
                          <p className="font-mono text-violet-700 dark:text-violet-400 truncate">
                            Verified source: {proj.repoUrl} ({proj.branchOrCommit || 'main'})
                          </p>
                        )}

                        {proj.verificationReport ? (
                          <div className="grid sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800">
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-slate-100">
                                Detected Technologies
                              </p>
                              <p className="text-slate-600 dark:text-slate-300 mt-1">
                                {proj.verificationReport.detectedTechnologies.join(' · ')}
                              </p>
                            </div>
                            <div>
                              <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                                Architecture Strengths
                              </p>
                              <ul className="mt-1 space-y-0.5 text-slate-600 dark:text-slate-300 list-disc pl-4">
                                {proj.verificationReport.architectureStrengths.map((s) => (
                                  <li key={s}>{s}</li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <p className="font-semibold text-amber-700 dark:text-amber-400">
                                Missing Evidence
                              </p>
                              <ul className="mt-1 space-y-0.5 text-slate-600 dark:text-slate-300 list-disc pl-4">
                                {proj.verificationReport.missingEvidence.map((m) => (
                                  <li key={m}>{m}</li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <p className="font-semibold text-slate-800 dark:text-slate-200">
                                Quality Concerns to Address
                              </p>
                              <ul className="mt-1 space-y-0.5 text-slate-600 dark:text-slate-300 list-disc pl-4">
                                {proj.verificationReport.qualityConcerns.map((q) => (
                                  <li key={q}>{q}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        ) : (
                          proj.architectureReview && (
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-slate-100">
                                Architecture Review Summary
                              </p>
                              <p className="text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                                {proj.architectureReview}
                              </p>
                            </div>
                          )
                        )}

                        {/* Editable Resume Bullet with Approval Gate */}
                        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0D1426] space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                AI-Generated Resume Bullet (Editable)
                              </span>
                              <span
                                className={`text-[11px] font-medium ${
                                  needsUserApproval
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                {needsUserApproval
                                  ? '· Review & approve before exporting'
                                  : '· Approved for Pro Identity resume'}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleCopyBullet(proj.id, activeBullet)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                            >
                              {copiedId === proj.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copy
                                </>
                              )}
                            </button>
                          </div>

                          <textarea
                            rows={2}
                            aria-label={`Editable AI-generated resume bullet for ${proj.title}`}
                            value={activeBullet}
                            onChange={(e) =>
                              setBulletDrafts((prev) => ({ ...prev, [proj.id]: e.target.value }))
                            }
                            className="w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                          />

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Edit wording or verify metrics above so your resume stays 100% accurate.
                            </p>

                            {(needsUserApproval || bulletHasUnsaved) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const cleaned = activeBullet.trim() || proj.resumeBullet;
                                  onUpdateProject(proj.id, {
                                    resumeBullet: cleaned,
                                    bulletApproved: true,
                                  });
                                  setBulletDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[proj.id];
                                    return next;
                                  });
                                  onNotify?.('Bullet approved & synced to Pro Identity', 'success');
                                }}
                                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                {needsUserApproval ? 'Approve & Publish to Resume' : 'Save & Keep Approved'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Submission & Diagnostics Form (always accessible so users can re-run or switch branches!) */}
                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                      {!proj.verified && (
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1426] border border-slate-200/80 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                          <Info className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            <p className="font-medium text-slate-800 dark:text-slate-200">
                              Score-protected verification
                            </p>
                            <p className="text-[11px] leading-relaxed">
                              Run preflight diagnostics first to inspect repo accessibility, runtime, lockfile, dependencies, and test commands. Existing scores are never overwritten by failed runs or infrastructure errors.
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="grid sm:grid-cols-3 gap-2.5">
                        <input
                          type="url"
                          aria-label={`GitHub repository URL for ${proj.title}`}
                          placeholder="https://github.com/username/repo (optional)"
                          value={repoInputs[proj.id] ?? proj.repoUrl ?? ''}
                          onChange={(e) => {
                            setRepoInputs((prev) => ({ ...prev, [proj.id]: e.target.value }));
                            if (verifyErrors[proj.id]) {
                              setVerifyErrors((prev) => {
                                const next = { ...prev };
                                delete next[proj.id];
                                return next;
                              });
                            }
                          }}
                          className="w-full min-h-[38px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                        />

                        <div className="relative">
                          <GitBranch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            aria-label={`Branch or commit SHA for ${proj.title}`}
                            placeholder="Branch or commit SHA (main)"
                            value={branchInputs[proj.id] ?? proj.branchOrCommit ?? 'main'}
                            onChange={(e) =>
                              setBranchInputs((prev) => ({ ...prev, [proj.id]: e.target.value }))
                            }
                            className="w-full min-h-[38px] pl-8 pr-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                          />
                        </div>

                        <input
                          type="text"
                          aria-label={`Implementation and test notes for ${proj.title}`}
                          placeholder="Test notes (e.g. 14 pytest checks pass)"
                          value={notesInputs[proj.id] ?? ''}
                          onChange={(e) =>
                            setNotesInputs((prev) => ({ ...prev, [proj.id]: e.target.value }))
                          }
                          className="w-full min-h-[38px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                        />
                      </div>

                      {configOpenIds[proj.id] && (
                        <div className="grid sm:grid-cols-2 gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 text-xs">
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                              Custom Test Command (optional)
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. pytest -q or npm test"
                              value={testCmdInputs[proj.id] ?? proj.testCommand ?? ''}
                              onChange={(e) =>
                                setTestCmdInputs((prev) => ({
                                  ...prev,
                                  [proj.id]: e.target.value,
                                }))
                              }
                              className="w-full px-2.5 py-1.5 font-mono text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                              Timeout Configuration (seconds, 10–300)
                            </label>
                            <input
                              type="number"
                              min={10}
                              max={300}
                              value={timeoutInputs[proj.id] ?? proj.timeoutSeconds ?? 60}
                              onChange={(e) =>
                                setTimeoutInputs((prev) => ({
                                  ...prev,
                                  [proj.id]: Number(e.target.value) || 60,
                                }))
                              }
                              className="w-full px-2.5 py-1.5 font-mono text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B]"
                            />
                          </div>
                        </div>
                      )}

                      {errMsg && (
                        <div
                          role="alert"
                          className="flex items-start justify-between gap-2 text-xs text-red-700 dark:text-red-400 font-medium"
                        >
                          <div className="flex items-start gap-1.5">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{errMsg}</span>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled={isBusy || isPreflightBusy}
                          onClick={() => handleRunPreflight(proj)}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50 transition-colors"
                        >
                          {isPreflightBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Terminal className="w-3.5 h-3.5" />
                          )}
                          Run Preflight Diagnostics
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRunEvaluation(proj)}
                          className="min-h-[40px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                        >
                          {proj.verified ? 'Re-run Validated Evaluation' : 'Run Evaluation & Verify'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setConfigOpenIds((prev) => ({
                              ...prev,
                              [proj.id]: !prev[proj.id],
                            }))
                          }
                          className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 inline-flex items-center gap-1"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          {configOpenIds[proj.id] ? 'Hide Config' : 'Test Config'}
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {/* Preserved Evaluation History & 16-Field Audit Log (Every Project) */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() =>
                      setHistoryOpenIds((prev) => ({
                        ...prev,
                        [proj.id]: !prev[proj.id],
                      }))
                    }
                    aria-expanded={Boolean(historyOpenIds[proj.id])}
                    className="flex items-center justify-between w-full text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                      Evaluation History ({projAttempts.length} preserved{' '}
                      {projAttempts.length === 1 ? 'attempt' : 'attempts'})
                    </span>
                    {historyOpenIds[proj.id] ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {historyOpenIds[proj.id] && (
                    <div className="mt-3">
                      <EvaluationHistoryList attempts={projAttempts} />
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
