import type {
  CareerGraph,
  EvaluationAttemptRecord,
  EvaluationStatus,
  EvaluationValidationResult,
  ProjectProof,
  ProjectVerificationReport,
  SkillNode,
} from '../types/careeros';

export const EVALUATOR_VERSION = 'careeros-eval-v2.1.0';
export const MAX_RETRIES_PER_COMMIT = 5;

export const NON_SCORING_STATUSES: ReadonlySet<EvaluationStatus> = new Set([
  'queued',
  'running',
  'tests_failed',
  'build_failed',
  'dependency_error',
  'repository_access_error',
  'timeout',
  'unsupported_project',
  'parser_error',
  'cancelled',
]);

/**
 * Strict finite score check. Never converts null, undefined, NaN, strings,
 * or malformed inputs into 0.
 */
export function isValidNumericScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}

export function normalizeSafeSkillLevel(candidate: unknown, fallback: number): number {
  if (isValidNumericScore(candidate)) {
    return Math.round(candidate);
  }
  return isValidNumericScore(fallback) ? Math.round(fallback) : 0;
}

export interface RawEvaluationCandidate {
  evaluationId?: unknown;
  status?: unknown;
  commitShaOrBranch?: unknown;
  testCommandStarted?: unknown;
  buildRequired?: unknown;
  buildStatus?: unknown;
  dependencyStatus?: unknown;
  testsDiscovered?: unknown;
  passedTests?: unknown;
  failedTests?: unknown;
  skippedTests?: unknown;
  validExitStatus?: unknown;
  exitCode?: unknown;
  outputParsed?: unknown;
  rawTestOutput?: unknown;
  evaluatorVersion?: unknown;
  scoreSource?: unknown;
  explicitScore?: unknown;
  errorMessage?: unknown;
}

export function validateEvaluationPayload(raw: RawEvaluationCandidate): {
  validation: EvaluationValidationResult;
  effectiveStatus: EvaluationStatus;
  computedScore: number | null;
  reason?: string;
} {
  const status = raw?.status;
  const knownStatuses: EvaluationStatus[] = [
    'queued',
    'running',
    'completed',
    'tests_failed',
    'build_failed',
    'dependency_error',
    'repository_access_error',
    'timeout',
    'unsupported_project',
    'parser_error',
    'cancelled',
  ];

  if (typeof status !== 'string' || !knownStatuses.includes(status as EvaluationStatus)) {
    return {
      effectiveStatus: 'parser_error',
      computedScore: null,
      reason: 'Could not evaluate: evaluator returned an unknown or malformed status.',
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
        commitRecorded: false,
        failedChecks: ['Expected valid evaluation status in evaluator schema'],
      },
    };
  }

  const typedStatus = status as EvaluationStatus;
  const testCommandStarted = raw.testCommandStarted === true;
  const buildRequired = raw.buildRequired !== false;
  const buildSucceeded = buildRequired
    ? raw.buildStatus === 'passed'
    : raw.buildStatus === 'passed' || raw.buildStatus === 'not_required';
  const testsDiscovered =
    typeof raw.testsDiscovered === 'number' &&
    Number.isInteger(raw.testsDiscovered) &&
    raw.testsDiscovered >= 0
      ? raw.testsDiscovered
      : null;

  const passedTests =
    typeof raw.passedTests === 'number' &&
    Number.isInteger(raw.passedTests) &&
    raw.passedTests >= 0
      ? raw.passedTests
      : null;
  const failedTests =
    typeof raw.failedTests === 'number' &&
    Number.isInteger(raw.failedTests) &&
    raw.failedTests >= 0
      ? raw.failedTests
      : null;
  const skippedTests =
    typeof raw.skippedTests === 'number' &&
    Number.isInteger(raw.skippedTests) &&
    raw.skippedTests >= 0
      ? raw.skippedTests
      : null;

  const exitCode =
    typeof raw.exitCode === 'number' && Number.isInteger(raw.exitCode) ? raw.exitCode : null;
  const validExitStatus = raw.validExitStatus === true && exitCode !== null;
  const outputParsed = raw.outputParsed === true;
  const hasTestCounts =
    passedTests !== null &&
    failedTests !== null &&
    skippedTests !== null &&
    passedTests + failedTests + skippedTests > 0;
  const commitRecorded =
    typeof raw.commitShaOrBranch === 'string' && raw.commitShaOrBranch.trim().length > 0;
  const schemaValid =
    typeof raw.evaluationId === 'string' &&
    raw.evaluationId.trim().length > 0 &&
    typeof raw.evaluatorVersion === 'string' &&
    raw.evaluatorVersion.trim().length > 0 &&
    typeof raw.rawTestOutput === 'string';

  // Non-completed status explicitly never updates scores
  if (typedStatus !== 'completed') {
    const failedChecks: string[] = [`Evaluation state is "${typedStatus}" (not completed)`];
    if (!commitRecorded) failedChecks.push('Missing recorded commit or branch');

    return {
      effectiveStatus: typedStatus,
      computedScore: null,
      reason:
        typeof raw.errorMessage === 'string' && raw.errorMessage.trim()
          ? raw.errorMessage.trim()
          : undefined,
      validation: {
        valid: false,
        testCommandStarted,
        buildSucceeded,
        testsDiscovered,
        validExitStatus,
        exitCode,
        outputParsed,
        hasTestCounts,
        schemaValid,
        commitRecorded,
        failedChecks,
      },
    };
  }

  // Requirement 4 checks for 'completed' evaluations
  const failedChecks: string[] = [];
  if (!testCommandStarted) failedChecks.push('Test command did not start');
  if (!buildSucceeded) failedChecks.push('Project build did not succeed');
  if (testsDiscovered === null || testsDiscovered < 1) {
    failedChecks.push('Zero expected tests were discovered');
  }
  if (!validExitStatus) failedChecks.push('Test framework did not return a valid exit status');
  if (!outputParsed) failedChecks.push('Test output could not be parsed cleanly');
  if (!hasTestCounts) failedChecks.push('Result missing passed, failed, and skipped test counts');
  if (!schemaValid) failedChecks.push('Evaluator response failed schema validation');
  if (!commitRecorded) failedChecks.push('Repository commit or branch was not recorded');

  if (failedChecks.length > 0) {
    let downgradedStatus: EvaluationStatus = 'parser_error';
    if (!buildSucceeded && raw.buildStatus === 'failed') {
      downgradedStatus = 'build_failed';
    } else if (testsDiscovered === null || testsDiscovered < 1 || !hasTestCounts) {
      downgradedStatus = 'unsupported_project';
    }

    return {
      effectiveStatus: downgradedStatus,
      computedScore: null,
      reason: `Could not evaluate: ${failedChecks.join('; ')}.`,
      validation: {
        valid: false,
        testCommandStarted,
        buildSucceeded,
        testsDiscovered,
        validExitStatus,
        exitCode,
        outputParsed,
        hasTestCounts,
        schemaValid,
        commitRecorded,
        failedChecks,
      },
    };
  }

  // Completed & fully validated: calculate score strictly from explicit valid score or test pass ratio.
  let computedScore: number | null = null;
  if (raw.explicitScore !== undefined) {
    if (!isValidNumericScore(raw.explicitScore)) {
      return {
        effectiveStatus: 'parser_error',
        computedScore: null,
        reason: 'Could not evaluate: evaluator returned a malformed or non-numeric score.',
        validation: {
          valid: false,
          testCommandStarted,
          buildSucceeded,
          testsDiscovered,
          validExitStatus,
          exitCode,
          outputParsed,
          hasTestCounts,
          schemaValid: false,
          commitRecorded,
          failedChecks: ['Malformed explicitScore value received (NaN/null/out-of-range)'],
        },
      };
    }
    computedScore = Math.round(raw.explicitScore);
  } else {
    const executed = (passedTests ?? 0) + (failedTests ?? 0);
    if (executed <= 0) {
      return {
        effectiveStatus: 'unsupported_project',
        computedScore: null,
        reason: 'No executable tests were run (only skipped tests detected).',
        validation: {
          valid: false,
          testCommandStarted,
          buildSucceeded,
          testsDiscovered,
          validExitStatus,
          exitCode,
          outputParsed,
          hasTestCounts: false,
          schemaValid,
          commitRecorded,
          failedChecks: ['At least 1 non-skipped test must execute'],
        },
      };
    }
    computedScore = Math.round(((passedTests ?? 0) / executed) * 100);
  }

  return {
    effectiveStatus: 'completed',
    computedScore,
    validation: {
      valid: true,
      testCommandStarted,
      buildSucceeded,
      testsDiscovered,
      validExitStatus,
      exitCode,
      outputParsed,
      hasTestCounts,
      schemaValid,
      commitRecorded,
      failedChecks: [],
    },
  };
}

export function formatEvaluationOutcomeMessage(params: {
  status: EvaluationStatus;
  scoreBefore: number;
  scoreAfter: number | null;
  errorMessage?: string;
}): string {
  const { status, scoreBefore, scoreAfter, errorMessage } = params;
  const prev = normalizeSafeSkillLevel(scoreBefore, 0);

  if (status === 'completed' && isValidNumericScore(scoreAfter)) {
    if (scoreAfter === prev) {
      return `Evaluation completed: score verified at ${scoreAfter}%.`;
    }
    return `Evaluation completed: score changed from ${prev}% to ${scoreAfter}%.`;
  }

  if (status === 'tests_failed') {
    return `Tests failed: your score was not changed. Previous score of ${prev}% was preserved.`;
  }
  if (status === 'repository_access_error') {
    return `Repository access failed: reconnect GitHub and retry. Your previous score of ${prev}% was preserved.`;
  }
  if (status === 'unsupported_project') {
    return `No supported tests were found: add tests before requesting verification. Your previous score of ${prev}% was preserved.`;
  }
  if (status === 'dependency_error') {
    return errorMessage
      ? `Evaluation could not be completed because ${errorMessage.replace(/\.$/, '')}. Your previous score of ${prev}% was preserved.`
      : `Evaluation could not run: dependency setup failed. Your previous score of ${prev}% was preserved.`;
  }
  if (status === 'build_failed') {
    return `Evaluation could not be completed because the project build failed. Your previous score of ${prev}% was preserved.`;
  }
  if (status === 'timeout') {
    return `Evaluation could not be completed because execution timed out. Your previous score of ${prev}% was preserved.`;
  }
  if (status === 'parser_error') {
    return `Evaluation could not run: test output could not be validated cleanly. Your previous score of ${prev}% was preserved.`;
  }
  if (status === 'cancelled') {
    return `Evaluation was cancelled: your previous score of ${prev}% was preserved.`;
  }

  return `Evaluation could not run: your previous score of ${prev}% was preserved.`;
}

export function getAttemptCountForCommit(
  history: EvaluationAttemptRecord[] | undefined,
  projectId: string,
  commitShaOrBranch: string
): number {
  if (!Array.isArray(history)) return 0;
  const normalizedCommit = commitShaOrBranch.trim().toLowerCase();
  return history.filter(
    (h) =>
      h.projectId === projectId &&
      h.commitShaOrBranch.trim().toLowerCase() === normalizedCommit
  ).length;
}

export interface ApplyEvaluationOptions {
  expectedGraphVersion?: number;
  projectUpdate?: {
    architectureReview?: string;
    verificationReport?: ProjectVerificationReport;
    resumeBullet?: string;
    repoUrl?: string;
    branchOrCommit?: string;
  };
}

export interface ApplyEvaluationOutcome {
  appliedScoreUpdate: boolean;
  superseded: boolean;
  deduplicated: boolean;
  versionConflict: boolean;
  graph: CareerGraph;
  recordedAttempt: EvaluationAttemptRecord;
}

/**
 * Atomically records an evaluation attempt in history and updates Career Graph skill scores
 * ONLY when:
 * 1) evaluationStatus === 'completed' and validation.valid === true and scoreAfterEvaluation is a finite number 0..100
 * 2) attempt.serverValidated === true (never trust unvalidated client-side score injections)
 * 3) no newer attemptSequence has superseded this evaluation
 * 4) optimistic graph version matches when supplied
 */
export function applyEvaluationResultToGraph(
  graph: CareerGraph,
  attempt: EvaluationAttemptRecord,
  options: ApplyEvaluationOptions = {}
): ApplyEvaluationOutcome {
  const currentVersion = graph.version ?? 1;
  const existingHistory = Array.isArray(graph.evaluationHistory) ? graph.evaluationHistory : [];

  // Idempotency guard: prevent duplicate submissions from duplicating history or double-applying
  const existingByIdem = existingHistory.find(
    (h) => h.idempotencyKey === attempt.idempotencyKey || h.evaluationId === attempt.evaluationId
  );
  if (existingByIdem) {
    return {
      appliedScoreUpdate: false,
      superseded: false,
      deduplicated: true,
      versionConflict: false,
      graph,
      recordedAttempt: existingByIdem,
    };
  }

  // Optimistic locking check
  if (
    typeof options.expectedGraphVersion === 'number' &&
    options.expectedGraphVersion !== currentVersion
  ) {
    const conflictAttempt: EvaluationAttemptRecord = {
      ...attempt,
      evaluationStatus: attempt.evaluationStatus === 'completed' ? attempt.evaluationStatus : attempt.evaluationStatus,
      scoreAfterEvaluation: null,
      scoreSource: 'preserved_on_error',
      errorMessage:
        attempt.errorMessage ||
        `Optimistic lock conflict: expected graph v${options.expectedGraphVersion}, saw v${currentVersion}.`,
      userFriendlySummary: formatEvaluationOutcomeMessage({
        status: attempt.evaluationStatus === 'completed' ? 'parser_error' : attempt.evaluationStatus,
        scoreBefore: attempt.scoreBeforeEvaluation,
        scoreAfter: null,
        errorMessage: 'a newer Career Graph update occurred while evaluation ran',
      }),
    };
    return {
      appliedScoreUpdate: false,
      superseded: false,
      deduplicated: false,
      versionConflict: true,
      graph: {
        ...graph,
        version: currentVersion + 1,
        evaluationHistory: [...existingHistory, conflictAttempt],
      },
      recordedAttempt: conflictAttempt,
    };
  }

  const seqMap = graph.latestEvaluationSequenceByProject ?? {};
  const latestSeq = seqMap[attempt.projectId] ?? 0;

  // Concurrency guard: never let an older request overwrite results from a newer evaluation
  if (attempt.attemptSequence < latestSeq) {
    const supersededAttempt: EvaluationAttemptRecord = {
      ...attempt,
      scoreAfterEvaluation: null,
      scoreSource: 'superseded_by_newer_run',
      userFriendlySummary: `Superseded by a newer evaluation run. Previous score of ${attempt.scoreBeforeEvaluation}% was preserved.`,
    };
    return {
      appliedScoreUpdate: false,
      superseded: true,
      deduplicated: false,
      versionConflict: false,
      graph: {
        ...graph,
        version: currentVersion + 1,
        evaluationHistory: [...existingHistory, supersededAttempt],
      },
      recordedAttempt: supersededAttempt,
    };
  }

  const nextSeqMap = {
    ...seqMap,
    [attempt.projectId]: Math.max(latestSeq, attempt.attemptSequence),
  };

  // Enforce server validation & completed-only rule
  const canUpdateScore =
    attempt.evaluationStatus === 'completed' &&
    attempt.validation?.valid === true &&
    attempt.serverValidated === true &&
    isValidNumericScore(attempt.scoreAfterEvaluation);

  if (!canUpdateScore) {
    const safePreservedAttempt: EvaluationAttemptRecord = {
      ...attempt,
      scoreAfterEvaluation: null,
      scoreSource:
        attempt.evaluationStatus === 'completed' && !attempt.serverValidated
          ? 'preserved_on_error'
          : attempt.scoreSource === 'superseded_by_newer_run'
            ? 'superseded_by_newer_run'
            : 'preserved_non_completed',
      userFriendlySummary:
        attempt.evaluationStatus === 'completed' && !attempt.serverValidated
          ? formatEvaluationOutcomeMessage({
              status: 'parser_error',
              scoreBefore: attempt.scoreBeforeEvaluation,
              scoreAfter: null,
              errorMessage: 'server validation was missing',
            })
          : attempt.userFriendlySummary ||
            formatEvaluationOutcomeMessage({
              status: attempt.evaluationStatus,
              scoreBefore: attempt.scoreBeforeEvaluation,
              scoreAfter: null,
              errorMessage: attempt.errorMessage,
            }),
    };

    const nextProjects: ProjectProof[] = graph.projects.map((p) =>
      p.id === attempt.projectId
        ? {
            ...p,
            lastEvaluationId: safePreservedAttempt.evaluationId,
            branchOrCommit: attempt.commitShaOrBranch || p.branchOrCommit,
            workflowStage: p.verified ? 'Verified' : 'Submitted',
          }
        : p
    );

    return {
      appliedScoreUpdate: false,
      superseded: false,
      deduplicated: false,
      versionConflict: false,
      graph: {
        ...graph,
        version: currentVersion + 1,
        projects: nextProjects,
        evaluationHistory: [...existingHistory, safePreservedAttempt],
        latestEvaluationSequenceByProject: nextSeqMap,
      },
      recordedAttempt: safePreservedAttempt,
    };
  }

  // Valid completed evaluation -> safely update skill scores & preserve previous + bestVerifiedScore!
  const evaluatedScore = Math.round(attempt.scoreAfterEvaluation as number);

  const nextSkills: SkillNode[] = graph.skills.map((skill) => {
    if (!attempt.affectedSkillIds.includes(skill.id)) return skill;

    const perSkillTarget =
      attempt.scoreAfterMap && isValidNumericScore(attempt.scoreAfterMap[skill.id])
        ? Math.round(attempt.scoreAfterMap[skill.id])
        : evaluatedScore;

    const existingBest = isValidNumericScore(skill.bestVerifiedScore)
      ? skill.bestVerifiedScore
      : skill.verified && isValidNumericScore(skill.verifiedScore)
        ? skill.verifiedScore
        : 0;

    return {
      ...skill,
      level: perSkillTarget,
      verifiedScore: perSkillTarget,
      appliedScore: Math.max(skill.appliedScore ?? 0, perSkillTarget),
      bestVerifiedScore: Math.max(existingBest, perSkillTarget),
      verified: perSkillTarget > 0 ? true : false,
      lastEvaluatedCommit: attempt.commitShaOrBranch,
      lastEvaluatedAt: attempt.timestamp,
      scoreSource: attempt.scoreSource,
    };
  });

  const projUpdate = options.projectUpdate;
  const nextProjects: ProjectProof[] = graph.projects.map((p) =>
    p.id === attempt.projectId
      ? {
          ...p,
          verified: evaluatedScore > 0 ? true : p.verified,
          workflowStage: evaluatedScore > 0 ? 'Verified' : 'Submitted',
          lastEvaluationId: attempt.evaluationId,
          repoUrl: projUpdate?.repoUrl ?? (attempt.repositoryUrl || p.repoUrl),
          branchOrCommit: projUpdate?.branchOrCommit ?? (attempt.commitShaOrBranch || p.branchOrCommit),
          architectureReview: projUpdate?.architectureReview ?? p.architectureReview,
          verificationReport: projUpdate?.verificationReport ?? p.verificationReport,
          resumeBullet: projUpdate?.resumeBullet ?? p.resumeBullet,
          isAiDraftBullet: projUpdate?.resumeBullet ? true : p.isAiDraftBullet,
          bulletApproved: projUpdate?.resumeBullet ? false : p.bulletApproved,
        }
      : p
  );

  const nextLearningModules =
    evaluatedScore > 0
      ? graph.learningModules.map((m) =>
          m.completed && attempt.affectedSkillIds.includes(m.targetSkillId)
            ? { ...m, status: 'Verified' as const }
            : m
        )
      : graph.learningModules;

  return {
    appliedScoreUpdate: true,
    superseded: false,
    deduplicated: false,
    versionConflict: false,
    graph: {
      ...graph,
      version: currentVersion + 1,
      skills: nextSkills,
      projects: nextProjects,
      learningModules: nextLearningModules,
      evaluationHistory: [...existingHistory, attempt],
      latestEvaluationSequenceByProject: nextSeqMap,
    },
    recordedAttempt: attempt,
  };
}

/**
 * Requirement 8: Require explicit confirmation before manually resetting scores.
 */
export function resetSkillScoresWithConfirmation(
  graph: CareerGraph,
  confirmation: { confirmed: boolean; reason?: string }
): { resetApplied: boolean; graph: CareerGraph; error?: string } {
  if (!confirmation || confirmation.confirmed !== true) {
    return {
      resetApplied: false,
      graph,
      error: 'Explicit confirmation is required before manually resetting skill scores.',
    };
  }

  return {
    resetApplied: true,
    graph: {
      ...graph,
      version: (graph.version ?? 1) + 1,
      skills: graph.skills.map((s) => ({
        ...s,
        level: 0,
        conceptScore: 0,
        appliedScore: 0,
        verifiedScore: 0,
        verified: false,
        scoreSource: 'manual_reset_confirmed',
      })),
    },
  };
}
