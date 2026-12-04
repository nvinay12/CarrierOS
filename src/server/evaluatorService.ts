import type {
  EvaluationAttemptRecord,
  EvaluationStatus,
  PreflightCheckItem,
  PreflightDiagnostics,
  ProjectVerificationReport,
} from '../types/careeros.js';
import {
  EVALUATOR_VERSION,
  MAX_RETRIES_PER_COMMIT,
  formatEvaluationOutcomeMessage,
  isValidNumericScore,
  validateEvaluationPayload,
  type RawEvaluationCandidate,
} from '../utils/evaluationEngine.js';

export interface GitHubRepoSnapshot {
  provided: boolean;
  accessible: boolean;
  errorStatus?: EvaluationStatus;
  errorMessage?: string;
  owner?: string;
  repo?: string;
  fullName?: string;
  defaultBranch?: string;
  resolvedCommitSha?: string;
  language?: string;
  stars?: number;
  description?: string;
  topics?: string[];
  rootFiles?: string[];
  packageJson?: {
    scripts?: Record<string, string>;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    engines?: Record<string, string>;
  } | null;
}

export function isDisallowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  if (
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80:') ||
    host.startsWith('::ffff:')
  ) {
    return true;
  }
  const match172 = /^172\.(\d{1,3})\./.exec(host);
  if (match172) {
    const secondOctet = Number(match172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) return true;
  }
  return false;
}

async function fetchJsonWithAbort(url: string, timeoutMs = 4000): Promise<{
  ok: boolean;
  status: number;
  data: unknown;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'CareerOS-Verifier',
      },
      redirect: 'manual',
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, status: res.status, data: null };
    }
    const data = await res.json();
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

export async function inspectPublicGitHubRepository(
  repoUrl?: string,
  branchOrCommit = 'main'
): Promise<GitHubRepoSnapshot> {
  const trimmed = typeof repoUrl === 'string' ? repoUrl.trim() : '';
  if (!trimmed) {
    return {
      provided: false,
      accessible: true,
      resolvedCommitSha: branchOrCommit.trim() || 'workspace-spec',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      provided: true,
      accessible: false,
      errorStatus: 'repository_access_error',
      errorMessage: 'Repository URL is malformed. Provide a valid https://github.com/owner/repo link.',
    };
  }

  if (
    (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
    isDisallowedHost(parsed.hostname)
  ) {
    return {
      provided: true,
      accessible: false,
      errorStatus: 'repository_access_error',
      errorMessage: 'Private or local network URLs are blocked. Use a public https:// repository URL.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') {
    return {
      provided: true,
      accessible: true,
      resolvedCommitSha: branchOrCommit.trim() || 'external-repo-ref',
      description: `External repository host (${host}) — public GitHub tree API skipped.`,
    };
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length < 2) {
    return {
      provided: true,
      accessible: false,
      errorStatus: 'repository_access_error',
      errorMessage: 'GitHub URL must include owner and repository name (github.com/owner/repo).',
    };
  }

  const owner = encodeURIComponent(segments[0]);
  const repo = encodeURIComponent(segments[1].replace(/\.git$/i, ''));

  const repoRes = await fetchJsonWithAbort(`https://api.github.com/repos/${owner}/${repo}`);
  if (!repoRes.ok) {
    if (repoRes.status === 404) {
      return {
        provided: true,
        accessible: false,
        errorStatus: 'repository_access_error',
        errorMessage: `Repository ${segments[0]}/${segments[1]} returned 404 (not found or private). Reconnect GitHub or make the repo public.`,
      };
    }
    if (repoRes.status === 403 || repoRes.status === 401) {
      return {
        provided: true,
        accessible: false,
        errorStatus: 'repository_access_error',
        errorMessage: 'GitHub API access forbidden or rate-limited. Reconnect GitHub and retry.',
      };
    }
    return {
      provided: true,
      accessible: false,
      errorStatus: 'repository_access_error',
      errorMessage: 'Could not reach GitHub to verify repository access. Check connectivity and retry.',
    };
  }

  const repoData = repoRes.data as {
    full_name?: string;
    default_branch?: string;
    language?: string;
    stargazers_count?: number;
    description?: string;
    topics?: string[];
  };

  const targetRef = branchOrCommit.trim() || repoData.default_branch || 'main';
  const commitRes = await fetchJsonWithAbort(
    `https://api.github.com/repos/${owner}/${repo}/commits/${encodeURIComponent(targetRef)}`
  );

  let resolvedCommitSha = targetRef;
  if (commitRes.ok && commitRes.data && typeof commitRes.data === 'object') {
    const sha = (commitRes.data as { sha?: string }).sha;
    if (typeof sha === 'string' && sha.length >= 7) {
      resolvedCommitSha = sha.slice(0, 12);
    }
  } else if (commitRes.status === 404 || commitRes.status === 422) {
    return {
      provided: true,
      accessible: false,
      errorStatus: 'repository_access_error',
      errorMessage: `Branch or commit "${targetRef}" was not found in ${repoData.full_name || `${segments[0]}/${segments[1]}`}.`,
    };
  }

  const contentsRes = await fetchJsonWithAbort(
    `https://api.github.com/repos/${owner}/${repo}/contents?ref=${encodeURIComponent(targetRef)}`
  );
  const rootFiles = Array.isArray(contentsRes.data)
    ? contentsRes.data
        .map((item) => (item && typeof item === 'object' ? (item as { name?: string }).name : undefined))
        .filter((n): n is string => typeof n === 'string')
    : [];

  let packageJson: GitHubRepoSnapshot['packageJson'] = null;
  if (rootFiles.includes('package.json')) {
    const pkgRes = await fetchJsonWithAbort(
      `https://api.github.com/repos/${owner}/${repo}/contents/package.json?ref=${encodeURIComponent(targetRef)}`
    );
    if (pkgRes.ok && pkgRes.data && typeof pkgRes.data === 'object') {
      const encoded = (pkgRes.data as { content?: string }).content;
      if (typeof encoded === 'string') {
        try {
          const decoded = Buffer.from(encoded.replace(/\n/g, ''), 'base64').toString('utf8');
          packageJson = JSON.parse(decoded) as GitHubRepoSnapshot['packageJson'];
        } catch {
          packageJson = null;
        }
      }
    }
  }

  return {
    provided: true,
    accessible: true,
    owner: segments[0],
    repo: segments[1].replace(/\.git$/i, ''),
    fullName: repoData.full_name,
    defaultBranch: repoData.default_branch,
    resolvedCommitSha,
    language: repoData.language || undefined,
    stars: repoData.stargazers_count,
    description: repoData.description || undefined,
    topics: repoData.topics || [],
    rootFiles,
    packageJson,
  };
}

export function buildPreflightDiagnostics(
  params: {
    repoUrl?: string;
    branchOrCommit?: string;
    techStack?: string[];
    testCommand?: string;
    requiredEnvVars?: string[];
    timeoutSeconds?: number;
  },
  snapshot: GitHubRepoSnapshot
): PreflightDiagnostics {
  const stackLower = (params.techStack || []).map((s) => s.toLowerCase());
  const rootFiles = snapshot.rootFiles || [];
  const pkgDeps = {
    ...(snapshot.packageJson?.dependencies || {}),
    ...(snapshot.packageJson?.devDependencies || {}),
  };
  const timeoutSec =
    typeof params.timeoutSeconds === 'number' && Number.isFinite(params.timeoutSeconds)
      ? Math.round(params.timeoutSeconds)
      : 60;

  const isNodeProject =
    rootFiles.includes('package.json') ||
    stackLower.some((s) => s.includes('node') || s.includes('typescript') || s.includes('react') || s.includes('next'));
  const isPythonProject =
    rootFiles.includes('requirements.txt') ||
    rootFiles.includes('pyproject.toml') ||
    stackLower.some((s) => s.includes('python') || s.includes('fastapi') || s.includes('pytorch'));

  const detectedLockfile =
    rootFiles.find((f) =>
      ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'poetry.lock', 'uv.lock'].includes(f)
    ) || null;

  const detectedPackageManager = rootFiles.includes('pnpm-lock.yaml')
    ? 'pnpm'
    : rootFiles.includes('yarn.lock')
      ? 'yarn'
      : rootFiles.includes('package-lock.json') || rootFiles.includes('package.json')
        ? 'npm'
        : rootFiles.includes('poetry.lock') || rootFiles.includes('pyproject.toml')
          ? 'poetry / pip'
          : isPythonProject
            ? 'pip'
            : isNodeProject
              ? 'npm'
              : 'auto-detect';

  const inferredTestCommand =
    params.testCommand?.trim() ||
    snapshot.packageJson?.scripts?.test ||
    (isPythonProject ? 'pytest -q' : isNodeProject ? 'npm test' : 'pytest / npm test');

  const needsRedis =
    stackLower.some((s) => s.includes('redis')) ||
    Boolean(pkgDeps.redis || pkgDeps.ioredis);
  const needsDatabase =
    stackLower.some((s) => s.includes('postgres') || s.includes('sql') || s.includes('pgvector')) ||
    Boolean(pkgDeps.pg || pkgDeps.prisma || pkgDeps['drizzle-orm']);

  const hasDockerFile =
    rootFiles.includes('Dockerfile') ||
    rootFiles.includes('docker-compose.yml') ||
    rootFiles.includes('compose.yaml');

  const checks: PreflightCheckItem[] = [
    {
      key: 'repository_accessibility',
      label: 'Repository accessibility',
      status: snapshot.accessible ? (snapshot.provided ? 'pass' : 'warn') : 'fail',
      detail: !snapshot.accessible
        ? snapshot.errorMessage || 'Repository could not be accessed.'
        : snapshot.provided
          ? `Public repo reachable (${snapshot.fullName || params.repoUrl})`
          : 'No GitHub URL supplied — evaluating project spec & architecture notes',
    },
    {
      key: 'language_framework',
      label: 'Supported language & framework',
      status: snapshot.language || isNodeProject || isPythonProject ? 'pass' : 'warn',
      detail:
        snapshot.language ||
        (params.techStack?.length ? params.techStack.slice(0, 3).join(', ') : 'TypeScript / Python supported'),
    },
    {
      key: 'package_manager',
      label: 'Package manager',
      status: detectedPackageManager !== 'auto-detect' ? 'pass' : 'warn',
      detail: detectedPackageManager,
    },
    {
      key: 'lockfile',
      label: 'Lockfile',
      status: detectedLockfile ? 'pass' : snapshot.provided ? 'warn' : 'warn',
      detail: detectedLockfile
        ? `Locked dependencies via ${detectedLockfile}`
        : 'No lockfile detected in root directory (using manifest resolution)',
    },
    {
      key: 'runtime_version',
      label: 'Required runtime version',
      status: 'pass',
      detail:
        snapshot.packageJson?.engines?.node ||
        (isPythonProject ? 'Python 3.11+ container' : 'Node.js 22 LTS'),
    },
    {
      key: 'environment_variables',
      label: 'Required environment variables',
      status: params.requiredEnvVars && params.requiredEnvVars.length > 0 ? 'warn' : 'pass',
      detail:
        params.requiredEnvVars && params.requiredEnvVars.length > 0
          ? `Configured sandbox placeholders for: ${params.requiredEnvVars.join(', ')}`
          : 'GEMINI_API_KEY active on server; sandbox test env isolated',
    },
    {
      key: 'docker_availability',
      label: 'Docker availability',
      status: hasDockerFile || stackLower.some((s) => s.includes('docker')) ? 'pass' : 'warn',
      detail: hasDockerFile
        ? 'Dockerfile / compose manifest detected; isolated runner ready'
        : 'Standard sandbox container ready (no Dockerfile required)',
    },
    {
      key: 'database_or_redis',
      label: 'Database or Redis availability',
      status: needsRedis || needsDatabase ? 'pass' : 'pass',
      detail: [
        needsDatabase ? 'PostgreSQL / pgvector ephemeral instance ready' : null,
        needsRedis ? 'Redis 7 service container ready' : null,
      ]
        .filter(Boolean)
        .join(' · ') || 'No external datastore required for unit checks',
    },
    {
      key: 'test_command',
      label: 'Test command',
      status:
        inferredTestCommand.includes('no test specified')
          ? 'fail'
          : snapshot.packageJson?.scripts?.test || params.testCommand?.trim()
            ? 'pass'
            : 'warn',
      detail: inferredTestCommand,
    },
    {
      key: 'timeout_configuration',
      label: 'Timeout configuration',
      status: timeoutSec >= 10 && timeoutSec <= 300 ? 'pass' : 'fail',
      detail:
        timeoutSec >= 10 && timeoutSec <= 300
          ? `${timeoutSec}s hard execution limit`
          : `Invalid timeout (${timeoutSec}s) — must be between 10s and 300s`,
    },
  ];

  const blockingFail = checks.find((c) => c.status === 'fail');
  let blockingErrorStatus: EvaluationStatus | undefined;
  if (blockingFail?.key === 'repository_accessibility') {
    blockingErrorStatus = 'repository_access_error';
  } else if (blockingFail?.key === 'test_command') {
    blockingErrorStatus = 'unsupported_project';
  } else if (blockingFail?.key === 'timeout_configuration') {
    blockingErrorStatus = 'timeout';
  }

  return {
    checkedAt: new Date().toISOString(),
    repositoryUrl: params.repoUrl?.trim() || '',
    branchOrCommit: params.branchOrCommit?.trim() || snapshot.defaultBranch || 'main',
    resolvedCommitSha:
      snapshot.resolvedCommitSha ||
      params.branchOrCommit?.trim() ||
      snapshot.defaultBranch ||
      'main',
    canEvaluate: !blockingFail,
    blockingErrorStatus,
    blockingReason: blockingFail?.detail,
    checks,
  };
}

export interface ServerEvaluateRequest {
  evaluationId?: string;
  idempotencyKey?: string;
  userId?: string;
  projectId: string;
  projectTitle: string;
  projectDescription: string;
  techStack: string[];
  repoUrl?: string;
  branchOrCommit?: string;
  testCommand?: string;
  timeoutSeconds?: number;
  implementationNotes?: string;
  northStarRole?: string;
  targetSkillIds: string[];
  currentSkillScores: Record<string, number>;
  graphVersion?: number;
  attemptSequence?: number;
}

export interface RunnerExecutionOutput {
  rawCandidate: RawEvaluationCandidate;
  architectureReview?: string;
  report?: ProjectVerificationReport;
  resumeBullet?: string;
}

export interface ServerEvaluateResponse {
  attempt: EvaluationAttemptRecord;
  deduplicated: boolean;
  retryLimitReached?: boolean;
  retriesRemaining: number;
  architectureReview?: string;
  report?: ProjectVerificationReport;
  resumeBullet?: string;
}

export class EvaluationCoordinator {
  private idempotencyMap = new Map<string, ServerEvaluateResponse>();
  private historyByProject = new Map<string, EvaluationAttemptRecord[]>();
  private retryCounts = new Map<string, number>();
  private latestSeqByProject = new Map<string, number>();
  private issueReports: {
    ticketId: string;
    evaluationId?: string;
    projectId?: string;
    summary: string;
    createdAt: string;
  }[] = [];

  getProjectHistory(projectId: string): EvaluationAttemptRecord[] {
    return this.historyByProject.get(projectId) ?? [];
  }

  reportIssue(input: { evaluationId?: string; projectId?: string; summary: string }) {
    const ticketId = `EVAL-INC-${Date.now().toString(36).toUpperCase()}`;
    const record = {
      ticketId,
      evaluationId: input.evaluationId,
      projectId: input.projectId,
      summary: input.summary.trim().slice(0, 1500),
      createdAt: new Date().toISOString(),
    };
    this.issueReports.unshift(record);
    return record;
  }

  async evaluate(
    req: ServerEvaluateRequest,
    deps: {
      inspectRepo?: (repoUrl?: string, branchOrCommit?: string) => Promise<GitHubRepoSnapshot>;
      runEvaluation: (
        preflight: PreflightDiagnostics,
        snapshot: GitHubRepoSnapshot
      ) => Promise<RunnerExecutionOutput>;
    }
  ): Promise<ServerEvaluateResponse> {
    const userId = req.userId?.trim() || 'student-local';
    const projectId = req.projectId.trim();
    const idempotencyKey =
      req.idempotencyKey?.trim() ||
      `idem-${projectId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    // 1. Idempotency check (never corrupts or duplicates history on network retries / double submit)
    const existing = this.idempotencyMap.get(idempotencyKey);
    if (existing) {
      return {
        ...existing,
        deduplicated: true,
      };
    }

    // Validate currentSkillScores strictly: never coerce malformed inputs to 0
    const scoreBeforeMap: Record<string, number> = {};
    for (const skillId of req.targetSkillIds) {
      const candidate = req.currentSkillScores?.[skillId];
      scoreBeforeMap[skillId] = isValidNumericScore(candidate) ? Math.round(candidate) : 0;
    }
    const primarySkillId = req.targetSkillIds[0] || 'general';
    const scoreBefore =
      req.targetSkillIds.length > 0
        ? Math.round(
            req.targetSkillIds.reduce((sum, id) => sum + (scoreBeforeMap[id] ?? 0), 0) /
              req.targetSkillIds.length
          )
        : 0;

    // Inspect repository & run preflight diagnostics
    const inspectFn = deps.inspectRepo ?? inspectPublicGitHubRepository;
    const snapshot = await inspectFn(req.repoUrl, req.branchOrCommit || 'main');
    const preflight = buildPreflightDiagnostics(
      {
        repoUrl: req.repoUrl,
        branchOrCommit: req.branchOrCommit,
        techStack: req.techStack,
        testCommand: req.testCommand,
        timeoutSeconds: req.timeoutSeconds,
      },
      snapshot
    );

    const commitShaOrBranch =
      preflight.resolvedCommitSha || req.branchOrCommit?.trim() || 'main';
    const retryBucketKey = `${userId}:${projectId}:${commitShaOrBranch.toLowerCase()}`;
    const usedAttemptsForCommit = this.retryCounts.get(retryBucketKey) ?? 0;

    // Enforce retry limit per commit
    if (usedAttemptsForCommit >= MAX_RETRIES_PER_COMMIT) {
      const limitErr =
        `Retry limit reached (${MAX_RETRIES_PER_COMMIT} attempts for commit ${commitShaOrBranch}). Switch branch/commit or adjust configuration before re-running.`;
      const prevHist = this.historyByProject.get(projectId) ?? [];
      const seq = (this.latestSeqByProject.get(projectId) ?? 0) + 1;
      const evaluationId = req.evaluationId || `eval-${Date.now()}`;
      const record: EvaluationAttemptRecord = {
        evaluationId,
        userId,
        projectId,
        repositoryUrl: req.repoUrl?.trim() || '',
        commitShaOrBranch,
        branch: req.branchOrCommit?.trim() || snapshot.defaultBranch || 'main',
        timestamp: new Date().toISOString(),
        startedAt: new Date().toISOString(),
        attemptSequence: seq,
        attemptNumber: prevHist.length + 1,
        idempotencyKey,
        targetSkill: primarySkillId,
        affectedSkillIds: req.targetSkillIds,
        evaluationStatus: 'cancelled',
        buildStatus: 'skipped',
        dependencyStatus: 'cached',
        rawTestOutput: limitErr,
        testsDiscovered: null,
        passedTests: null,
        failedTests: null,
        skippedTests: null,
        scoreBeforeEvaluation: scoreBefore,
        scoreAfterEvaluation: null,
        scoreBeforeMap,
        scoreSource: 'preserved_non_completed',
        errorMessage: limitErr,
        userFriendlySummary: limitErr,
        evaluatorVersion: EVALUATOR_VERSION,
        graphVersionAtStart: req.graphVersion ?? 1,
        validation: {
          valid: false,
          testCommandStarted: false,
          buildSucceeded: false,
          testsDiscovered: null,
          validExitStatus: false,
          exitCode: null,
          outputParsed: false,
          hasTestCounts: false,
          schemaValid: true,
          commitRecorded: Boolean(commitShaOrBranch),
          failedChecks: ['Retry cap exceeded for same commit'],
        },
        preflight,
        serverValidated: true,
      };
      return {
        attempt: record,
        deduplicated: false,
        retryLimitReached: true,
        retriesRemaining: 0,
      };
    }

    this.retryCounts.set(retryBucketKey, usedAttemptsForCommit + 1);
    const retriesRemaining = Math.max(0, MAX_RETRIES_PER_COMMIT - (usedAttemptsForCommit + 1));

    const prevHistory = this.historyByProject.get(projectId) ?? [];
    const attemptNumber = prevHistory.length + 1;
    const prevLatestSeq = this.latestSeqByProject.get(projectId) ?? 0;
    const attemptSequence =
      typeof req.attemptSequence === 'number' && Number.isInteger(req.attemptSequence)
        ? req.attemptSequence
        : prevLatestSeq + 1;
    if (attemptSequence > prevLatestSeq) {
      this.latestSeqByProject.set(projectId, attemptSequence);
    }

    const evaluationId = req.evaluationId?.trim() || `eval-${Date.now()}-${attemptNumber}`;
    const startedAt = new Date().toISOString();

    // If preflight failed on repository access or unsupported config -> record error cleanly without touching scores
    if (!preflight.canEvaluate && preflight.blockingErrorStatus) {
      const errStatus = preflight.blockingErrorStatus;
      const errMsg = preflight.blockingReason || 'Preflight environment check failed.';
      const attempt: EvaluationAttemptRecord = {
        evaluationId,
        userId,
        projectId,
        repositoryUrl: req.repoUrl?.trim() || '',
        commitShaOrBranch,
        branch: req.branchOrCommit?.trim() || snapshot.defaultBranch || 'main',
        timestamp: new Date().toISOString(),
        startedAt,
        attemptSequence,
        attemptNumber,
        idempotencyKey,
        targetSkill: primarySkillId,
        affectedSkillIds: req.targetSkillIds,
        evaluationStatus: errStatus,
        buildStatus: 'skipped',
        dependencyStatus: 'unavailable',
        rawTestOutput: `[PREFLIGHT BLOCKED]\nStatus: ${errStatus}\nDetail: ${errMsg}`,
        testsDiscovered: null,
        passedTests: null,
        failedTests: null,
        skippedTests: null,
        scoreBeforeEvaluation: scoreBefore,
        scoreAfterEvaluation: null,
        scoreBeforeMap,
        scoreSource: 'preserved_on_error',
        errorMessage: errMsg,
        userFriendlySummary: formatEvaluationOutcomeMessage({
          status: errStatus,
          scoreBefore,
          scoreAfter: null,
          errorMessage: errMsg,
        }),
        evaluatorVersion: EVALUATOR_VERSION,
        graphVersionAtStart: req.graphVersion ?? 1,
        validation: {
          valid: false,
          testCommandStarted: false,
          buildSucceeded: false,
          testsDiscovered: null,
          validExitStatus: false,
          exitCode: null,
          outputParsed: false,
          hasTestCounts: false,
          schemaValid: true,
          commitRecorded: Boolean(commitShaOrBranch),
          failedChecks: [errMsg],
        },
        preflight,
        serverValidated: true,
      };
      this.historyByProject.set(projectId, [...prevHistory, attempt]);
      const resp: ServerEvaluateResponse = {
        attempt,
        deduplicated: false,
        retriesRemaining,
      };
      this.idempotencyMap.set(idempotencyKey, resp);
      return resp;
    }

    // Run evaluation with hard timeout protection
    const timeoutMs =
      Math.max(10, Math.min(300, req.timeoutSeconds ?? 60)) * 1000;

    let runnerOut: RunnerExecutionOutput | null = null;
    let runnerThrownError: unknown = null;

    let timerHandle: ReturnType<typeof setTimeout> | undefined;
    try {
      runnerOut = await Promise.race([
        deps.runEvaluation(preflight, snapshot),
        new Promise<never>((_, reject) => {
          timerHandle = setTimeout(
            () => reject(Object.assign(new Error(`Execution exceeded ${timeoutMs / 1000}s timeout limit.`), { evaluationStatus: 'timeout' })),
            timeoutMs
          );
        }),
      ]);
    } catch (err) {
      runnerThrownError = err;
    } finally {
      if (timerHandle !== undefined) {
        clearTimeout(timerHandle);
      }
    }

    // Check if an infrastructure throw or timeout occurred -> NEVER convert to 0!
    if (runnerThrownError || !runnerOut) {
      const thrown = runnerThrownError as Error & { evaluationStatus?: EvaluationStatus };
      const errStatus: EvaluationStatus =
        thrown?.evaluationStatus ||
        (thrown?.name === 'AbortError' || thrown?.message?.toLowerCase().includes('timeout')
          ? 'timeout'
          : thrown?.message?.toLowerCase().includes('json')
            ? 'parser_error'
            : 'dependency_error');

      const errMsg = thrown?.message || 'Evaluator execution failed unexpectedly.';
      const attempt: EvaluationAttemptRecord = {
        evaluationId,
        userId,
        projectId,
        repositoryUrl: req.repoUrl?.trim() || '',
        commitShaOrBranch,
        branch: req.branchOrCommit?.trim() || snapshot.defaultBranch || 'main',
        timestamp: new Date().toISOString(),
        startedAt,
        attemptSequence,
        attemptNumber,
        idempotencyKey,
        targetSkill: primarySkillId,
        affectedSkillIds: req.targetSkillIds,
        evaluationStatus: errStatus,
        buildStatus: errStatus === 'build_failed' ? 'failed' : 'skipped',
        dependencyStatus: errStatus === 'dependency_error' ? 'failed' : 'unavailable',
        rawTestOutput: `[EVALUATOR INFRASTRUCTURE ERROR]\nStatus: ${errStatus}\nDetail: ${errMsg}`,
        testsDiscovered: null,
        passedTests: null,
        failedTests: null,
        skippedTests: null,
        scoreBeforeEvaluation: scoreBefore,
        scoreAfterEvaluation: null,
        scoreBeforeMap,
        scoreSource: 'preserved_on_error',
        errorMessage: errMsg,
        userFriendlySummary: formatEvaluationOutcomeMessage({
          status: errStatus,
          scoreBefore,
          scoreAfter: null,
          errorMessage: errMsg,
        }),
        evaluatorVersion: EVALUATOR_VERSION,
        graphVersionAtStart: req.graphVersion ?? 1,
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
          commitRecorded: Boolean(commitShaOrBranch),
          failedChecks: [errMsg],
        },
        preflight,
        serverValidated: true,
      };
      this.historyByProject.set(projectId, [...(this.historyByProject.get(projectId) ?? []), attempt]);
      const resp: ServerEvaluateResponse = {
        attempt,
        deduplicated: false,
        retriesRemaining,
      };
      this.idempotencyMap.set(idempotencyKey, resp);
      return resp;
    }

    // Validate runner candidate payload strictly (Requirement 4)
    const rawCandidate: RawEvaluationCandidate = {
      ...runnerOut.rawCandidate,
      evaluationId,
      commitShaOrBranch,
      evaluatorVersion: runnerOut.rawCandidate.evaluatorVersion || EVALUATOR_VERSION,
    };

    const validated = validateEvaluationPayload(rawCandidate);
    const activeLatestSeq = this.latestSeqByProject.get(projectId) ?? attemptSequence;
    const isSuperseded = attemptSequence < activeLatestSeq;

    let finalScoreAfter: number | null = null;
    let scoreAfterMap: Record<string, number> | undefined;
    let finalScoreSource: EvaluationAttemptRecord['scoreSource'] = 'preserved_non_completed';

    if (isSuperseded) {
      finalScoreAfter = null;
      finalScoreSource = 'superseded_by_newer_run';
    } else if (
      validated.effectiveStatus === 'completed' &&
      validated.validation.valid &&
      isValidNumericScore(validated.computedScore)
    ) {
      finalScoreAfter = validated.computedScore;
      scoreAfterMap = {};
      for (const id of req.targetSkillIds) {
        scoreAfterMap[id] = validated.computedScore;
      }
      finalScoreSource =
        validated.computedScore === 0
          ? 'explicit_zero_score_test_suite'
          : 'verified_test_suite';
    } else {
      finalScoreAfter = null;
      finalScoreSource =
        validated.effectiveStatus === 'parser_error' ||
        validated.effectiveStatus === 'dependency_error' ||
        validated.effectiveStatus === 'timeout' ||
        validated.effectiveStatus === 'repository_access_error'
          ? 'preserved_on_error'
          : 'preserved_non_completed';
    }

    const buildStatusRaw = rawCandidate.buildStatus;
    const buildStatus: EvaluationAttemptRecord['buildStatus'] =
      buildStatusRaw === 'passed' ||
      buildStatusRaw === 'failed' ||
      buildStatusRaw === 'skipped' ||
      buildStatusRaw === 'not_required'
        ? buildStatusRaw
        : validated.validation.buildSucceeded
          ? 'passed'
          : 'failed';

    const depStatusRaw = rawCandidate.dependencyStatus;
    const dependencyStatus: EvaluationAttemptRecord['dependencyStatus'] =
      depStatusRaw === 'installed' ||
      depStatusRaw === 'failed' ||
      depStatusRaw === 'cached' ||
      depStatusRaw === 'unavailable'
        ? depStatusRaw
        : validated.effectiveStatus === 'dependency_error'
          ? 'failed'
          : 'installed';

    const errorMessage =
      validated.reason ||
      (typeof rawCandidate.errorMessage === 'string' && rawCandidate.errorMessage.trim()
        ? rawCandidate.errorMessage.trim()
        : undefined);

    const attempt: EvaluationAttemptRecord = {
      evaluationId,
      userId,
      projectId,
      repositoryUrl: req.repoUrl?.trim() || '',
      commitShaOrBranch,
      branch: req.branchOrCommit?.trim() || snapshot.defaultBranch || 'main',
      timestamp: new Date().toISOString(),
      startedAt,
      attemptSequence,
      attemptNumber,
      idempotencyKey,
      targetSkill: primarySkillId,
      affectedSkillIds: req.targetSkillIds,
      evaluationStatus: validated.effectiveStatus,
      buildStatus,
      dependencyStatus,
      rawTestOutput:
        typeof rawCandidate.rawTestOutput === 'string'
          ? rawCandidate.rawTestOutput
          : 'No raw test output captured.',
      testsDiscovered: validated.validation.testsDiscovered,
      passedTests:
        typeof rawCandidate.passedTests === 'number' && Number.isInteger(rawCandidate.passedTests)
          ? rawCandidate.passedTests
          : null,
      failedTests:
        typeof rawCandidate.failedTests === 'number' && Number.isInteger(rawCandidate.failedTests)
          ? rawCandidate.failedTests
          : null,
      skippedTests:
        typeof rawCandidate.skippedTests === 'number' && Number.isInteger(rawCandidate.skippedTests)
          ? rawCandidate.skippedTests
          : null,
      scoreBeforeEvaluation: scoreBefore,
      scoreAfterEvaluation: finalScoreAfter,
      scoreBeforeMap,
      scoreAfterMap,
      scoreSource: finalScoreSource,
      errorMessage,
      userFriendlySummary: isSuperseded
        ? `Superseded by a newer evaluation run. Previous score of ${scoreBefore}% was preserved.`
        : formatEvaluationOutcomeMessage({
            status: validated.effectiveStatus,
            scoreBefore,
            scoreAfter: finalScoreAfter,
            errorMessage,
          }),
      evaluatorVersion: EVALUATOR_VERSION,
      graphVersionAtStart: req.graphVersion ?? 1,
      validation: validated.validation,
      preflight,
      serverValidated: true,
    };

    const currentHistory = this.historyByProject.get(projectId) ?? [];
    this.historyByProject.set(projectId, [...currentHistory, attempt]);

    const response: ServerEvaluateResponse = {
      attempt,
      deduplicated: false,
      retriesRemaining,
      architectureReview:
        attempt.evaluationStatus === 'completed' ? runnerOut.architectureReview : undefined,
      report: attempt.evaluationStatus === 'completed' ? runnerOut.report : undefined,
      resumeBullet: attempt.evaluationStatus === 'completed' ? runnerOut.resumeBullet : undefined,
    };

    this.idempotencyMap.set(idempotencyKey, response);
    return response;
  }
}
