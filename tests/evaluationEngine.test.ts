import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cloneInitialGraph,
  loadInitialGraph,
  loadWorkspaceState,
  saveWorkspaceGraph,
  switchWorkspaceMode,
  type StorageLike,
} from '../src/utils/storage.js';
import { createPersonalCareerGraph } from '../src/data/initialGraph.js';
import {
  EVALUATOR_VERSION,
  MAX_RETRIES_PER_COMMIT,
  applyEvaluationResultToGraph,
  formatEvaluationOutcomeMessage,
  isValidNumericScore,
  resetSkillScoresWithConfirmation,
  validateEvaluationPayload,
} from '../src/utils/evaluationEngine.js';
import {
  EvaluationCoordinator,
  type GitHubRepoSnapshot,
} from '../src/server/evaluatorService.js';
import type { CareerGraph, EvaluationAttemptRecord } from '../src/types/careeros.js';

const MOCK_ACCESSIBLE_REPO: GitHubRepoSnapshot = {
  provided: true,
  accessible: true,
  fullName: 'student/redis-rate-limiter',
  defaultBranch: 'main',
  resolvedCommitSha: 'a1b2c3d4e5f6',
  language: 'Python',
  rootFiles: ['pyproject.toml', 'poetry.lock', 'Dockerfile', 'tests'],
};

function makeGraphWithSkill(skillId: string, level: number, verified = true): CareerGraph {
  const graph = cloneInitialGraph();
  graph.version = 1;
  graph.evaluationHistory = [];
  graph.skills = graph.skills.map((s) =>
    s.id === skillId
      ? {
          ...s,
          level,
          verified,
          verifiedScore: verified ? level : 0,
          bestVerifiedScore: verified ? level : undefined,
        }
      : s
  );
  return graph;
}

test('1. Passing evaluation updates the skill score and preserves history with commit SHA', async () => {
  const coordinator = new EvaluationCoordinator();
  let graph = makeGraphWithSkill('redis', 42, true);

  const response = await coordinator.evaluate(
    {
      idempotencyKey: 'idem-pass-1',
      projectId: 'proj-2',
      projectTitle: 'Redis Sliding-Window Rate Limiter',
      projectDescription: 'Atomic Lua script rate limiter',
      techStack: ['Redis', 'FastAPI'],
      repoUrl: 'https://github.com/student/redis-rate-limiter',
      branchOrCommit: 'main',
      targetSkillIds: ['redis'],
      currentSkillScores: { redis: 42 },
      graphVersion: graph.version,
    },
    {
      inspectRepo: async () => MOCK_ACCESSIBLE_REPO,
      runEvaluation: async () => ({
        rawCandidate: {
          status: 'completed',
          commitShaOrBranch: 'a1b2c3d4e5f6',
          testCommandStarted: true,
          buildRequired: true,
          buildStatus: 'passed',
          dependencyStatus: 'installed',
          testsDiscovered: 12,
          passedTests: 12,
          failedTests: 0,
          skippedTests: 0,
          validExitStatus: true,
          exitCode: 0,
          outputParsed: true,
          rawTestOutput: '12 passed in 0.84s',
          evaluatorVersion: EVALUATOR_VERSION,
          explicitScore: 78,
        },
        architectureReview: 'Clean atomic ZSET Lua script.',
        resumeBullet: 'Built atomic Redis sliding-window limiter with 12 verified integration tests.',
      }),
    }
  );

  assert.equal(response.attempt.evaluationStatus, 'completed');
  assert.equal(response.attempt.scoreBeforeEvaluation, 42);
  assert.equal(response.attempt.scoreAfterEvaluation, 78);
  assert.equal(response.attempt.commitShaOrBranch, 'a1b2c3d4e5f6');

  const applied = applyEvaluationResultToGraph(graph, response.attempt, {
    expectedGraphVersion: graph.version,
  });
  graph = applied.graph;

  assert.equal(applied.appliedScoreUpdate, true);
  const redisSkill = graph.skills.find((s) => s.id === 'redis');
  assert.equal(redisSkill?.level, 78);
  assert.equal(redisSkill?.bestVerifiedScore, 78);
  assert.equal(redisSkill?.lastEvaluatedCommit, 'a1b2c3d4e5f6');
  assert.equal(graph.evaluationHistory?.length, 1);
});

test('2. Valid zero-score completed evaluation updates score to 0 while keeping bestVerifiedScore and history', async () => {
  const coordinator = new EvaluationCoordinator();
  let graph = makeGraphWithSkill('redis', 58, true);

  const response = await coordinator.evaluate(
    {
      idempotencyKey: 'idem-valid-zero',
      projectId: 'proj-2',
      projectTitle: 'Redis Limiter',
      projectDescription: 'Atomic Lua script',
      techStack: ['Redis'],
      branchOrCommit: 'commit-zero-1',
      targetSkillIds: ['redis'],
      currentSkillScores: { redis: 58 },
      graphVersion: graph.version,
    },
    {
      inspectRepo: async () => ({
        ...MOCK_ACCESSIBLE_REPO,
        resolvedCommitSha: 'commit-zero-1',
      }),
      runEvaluation: async () => ({
        rawCandidate: {
          status: 'completed',
          commitShaOrBranch: 'commit-zero-1',
          testCommandStarted: true,
          buildRequired: true,
          buildStatus: 'passed',
          dependencyStatus: 'installed',
          testsDiscovered: 5,
          passedTests: 0,
          failedTests: 5,
          skippedTests: 0,
          validExitStatus: true,
          exitCode: 0,
          outputParsed: true,
          rawTestOutput: 'Ran 5 tests: 0 passed, 5 failed',
          evaluatorVersion: EVALUATOR_VERSION,
          explicitScore: 0,
        },
      }),
    }
  );

  assert.equal(response.attempt.evaluationStatus, 'completed');
  assert.equal(response.attempt.scoreAfterEvaluation, 0);
  assert.equal(response.attempt.scoreSource, 'explicit_zero_score_test_suite');

  const applied = applyEvaluationResultToGraph(graph, response.attempt, {
    expectedGraphVersion: graph.version,
  });
  graph = applied.graph;

  assert.equal(applied.appliedScoreUpdate, true);
  const redisSkill = graph.skills.find((s) => s.id === 'redis');
  assert.equal(redisSkill?.level, 0);
  // Best verified historical score and previous score in history are preserved
  assert.equal(redisSkill?.bestVerifiedScore, 58);
  assert.equal(graph.evaluationHistory?.[0].scoreBeforeEvaluation, 58);
  assert.equal(graph.evaluationHistory?.[0].scoreAfterEvaluation, 0);
});

test('3. Build failure preserves existing skill score', async () => {
  const coordinator = new EvaluationCoordinator();
  const graph = makeGraphWithSkill('redis', 42, true);

  const response = await coordinator.evaluate(
    {
      idempotencyKey: 'idem-build-fail',
      projectId: 'proj-2',
      projectTitle: 'Redis Limiter',
      projectDescription: 'Spec',
      techStack: ['Redis'],
      branchOrCommit: 'main',
      targetSkillIds: ['redis'],
      currentSkillScores: { redis: 42 },
      graphVersion: graph.version,
    },
    {
      inspectRepo: async () => MOCK_ACCESSIBLE_REPO,
      runEvaluation: async () => ({
        rawCandidate: {
          status: 'build_failed',
          commitShaOrBranch: 'a1b2c3d4e5f6',
          testCommandStarted: false,
          buildRequired: true,
          buildStatus: 'failed',
          dependencyStatus: 'installed',
          testsDiscovered: null,
          passedTests: null,
          failedTests: null,
          skippedTests: null,
          validExitStatus: false,
          exitCode: 2,
          outputParsed: true,
          rawTestOutput: 'tsc compilation failed with exit code 2',
          evaluatorVersion: EVALUATOR_VERSION,
          errorMessage: 'TypeScript build failed before tests could start',
        },
      }),
    }
  );

  assert.equal(response.attempt.evaluationStatus, 'build_failed');
  assert.equal(response.attempt.scoreAfterEvaluation, null);

  const applied = applyEvaluationResultToGraph(graph, response.attempt, {
    expectedGraphVersion: graph.version,
  });
  assert.equal(applied.appliedScoreUpdate, false);
  assert.equal(applied.graph.skills.find((s) => s.id === 'redis')?.level, 42);
  assert.equal(applied.graph.evaluationHistory?.length, 1);
});

test('4. Dependency failure (e.g. Redis unavailable) preserves existing skill score', async () => {
  const coordinator = new EvaluationCoordinator();
  const graph = makeGraphWithSkill('redis', 42, true);

  const response = await coordinator.evaluate(
    {
      idempotencyKey: 'idem-dep-fail',
      projectId: 'proj-2',
      projectTitle: 'Redis Limiter',
      projectDescription: 'Spec',
      techStack: ['Redis'],
      branchOrCommit: 'main',
      targetSkillIds: ['redis'],
      currentSkillScores: { redis: 42 },
      graphVersion: graph.version,
    },
    {
      inspectRepo: async () => MOCK_ACCESSIBLE_REPO,
      runEvaluation: async () => ({
        rawCandidate: {
          status: 'dependency_error',
          commitShaOrBranch: 'a1b2c3d4e5f6',
          testCommandStarted: false,
          buildRequired: true,
          buildStatus: 'skipped',
          dependencyStatus: 'unavailable',
          testsDiscovered: null,
          passedTests: null,
          failedTests: null,
          skippedTests: null,
          validExitStatus: false,
          exitCode: null,
          outputParsed: true,
          rawTestOutput: 'ConnectionRefusedError: Redis was unavailable at localhost:6379',
          evaluatorVersion: EVALUATOR_VERSION,
          errorMessage: 'Redis was unavailable',
        },
      }),
    }
  );

  assert.equal(response.attempt.evaluationStatus, 'dependency_error');
  assert.match(response.attempt.userFriendlySummary, /Redis was unavailable/);
  assert.match(response.attempt.userFriendlySummary, /42% was preserved/);
  assert.equal(response.attempt.scoreAfterEvaluation, null);

  const applied = applyEvaluationResultToGraph(graph, response.attempt, {
    expectedGraphVersion: graph.version,
  });
  assert.equal(applied.appliedScoreUpdate, false);
  assert.equal(applied.graph.skills.find((s) => s.id === 'redis')?.level, 42);
});

test('5. Evaluator timeout preserves existing skill score', async () => {
  const coordinator = new EvaluationCoordinator();
  const graph = makeGraphWithSkill('sql', 55, true);

  const response = await coordinator.evaluate(
    {
      idempotencyKey: 'idem-timeout',
      projectId: 'proj-1',
      projectTitle: 'Postgres RAG',
      projectDescription: 'Spec',
      techStack: ['PostgreSQL'],
      branchOrCommit: 'main',
      targetSkillIds: ['sql'],
      currentSkillScores: { sql: 55 },
      graphVersion: graph.version,
    },
    {
      inspectRepo: async () => MOCK_ACCESSIBLE_REPO,
      runEvaluation: async () => {
        const err = new Error('Test runner exceeded 60s timeout');
        (err as Error & { evaluationStatus?: string }).evaluationStatus = 'timeout';
        throw err;
      },
    }
  );

  assert.equal(response.attempt.evaluationStatus, 'timeout');
  assert.equal(response.attempt.scoreAfterEvaluation, null);

  const applied = applyEvaluationResultToGraph(graph, response.attempt, {
    expectedGraphVersion: graph.version,
  });
  assert.equal(applied.appliedScoreUpdate, false);
  assert.equal(applied.graph.skills.find((s) => s.id === 'sql')?.level, 55);
});

test('6. Malformed evaluator response (null/NaN/corrupted JSON) preserves old score and never becomes 0', () => {
  assert.equal(isValidNumericScore(null), false);
  assert.equal(isValidNumericScore(undefined), false);
  assert.equal(isValidNumericScore(Number.NaN), false);
  assert.equal(isValidNumericScore('0'), false);

  const malformed = validateEvaluationPayload({
    evaluationId: 'eval-bad-1',
    status: 'completed',
    commitShaOrBranch: 'abc1234',
    testCommandStarted: true,
    buildRequired: true,
    buildStatus: 'passed',
    testsDiscovered: 4,
    passedTests: 4,
    failedTests: 0,
    skippedTests: 0,
    validExitStatus: true,
    exitCode: 0,
    outputParsed: true,
    rawTestOutput: 'raw log',
    evaluatorVersion: EVALUATOR_VERSION,
    explicitScore: Number.NaN,
  });

  assert.equal(malformed.validation.valid, false);
  assert.equal(malformed.effectiveStatus, 'parser_error');
  assert.equal(malformed.computedScore, null);
});

test('7. Missing test results (0 tests discovered or missing counts) preserves old score', async () => {
  const coordinator = new EvaluationCoordinator();
  const graph = makeGraphWithSkill('rag', 64, true);

  const response = await coordinator.evaluate(
    {
      idempotencyKey: 'idem-missing-tests',
      projectId: 'proj-1',
      projectTitle: 'RAG Service',
      projectDescription: 'Spec',
      techStack: ['Python'],
      branchOrCommit: 'main',
      targetSkillIds: ['rag'],
      currentSkillScores: { rag: 64 },
      graphVersion: graph.version,
    },
    {
      inspectRepo: async () => MOCK_ACCESSIBLE_REPO,
      runEvaluation: async () => ({
        rawCandidate: {
          status: 'completed', // even if runner falsely claims completed with 0 discovered tests!
          commitShaOrBranch: 'a1b2c3d4e5f6',
          testCommandStarted: true,
          buildRequired: false,
          buildStatus: 'not_required',
          testsDiscovered: 0,
          passedTests: 0,
          failedTests: 0,
          skippedTests: 0,
          validExitStatus: true,
          exitCode: 0,
          outputParsed: true,
          rawTestOutput: 'collected 0 items',
          evaluatorVersion: EVALUATOR_VERSION,
        },
      }),
    }
  );

  assert.equal(response.attempt.evaluationStatus, 'unsupported_project');
  assert.equal(response.attempt.scoreAfterEvaluation, null);

  const applied = applyEvaluationResultToGraph(graph, response.attempt, {
    expectedGraphVersion: graph.version,
  });
  assert.equal(applied.appliedScoreUpdate, false);
  assert.equal(applied.graph.skills.find((s) => s.id === 'rag')?.level, 64);
});

test('8. Concurrent evaluations: older failed or slower request cannot overwrite newer results', () => {
  let graph = makeGraphWithSkill('redis', 42, true);

  const newerAttempt: EvaluationAttemptRecord = {
    evaluationId: 'eval-seq-2',
    userId: 'u1',
    projectId: 'proj-2',
    repositoryUrl: 'https://github.com/student/repo',
    commitShaOrBranch: 'commit-new',
    timestamp: new Date().toISOString(),
    startedAt: new Date().toISOString(),
    attemptSequence: 2,
    attemptNumber: 2,
    idempotencyKey: 'idem-seq-2',
    targetSkill: 'redis',
    affectedSkillIds: ['redis'],
    evaluationStatus: 'completed',
    buildStatus: 'passed',
    dependencyStatus: 'installed',
    rawTestOutput: '10/10 passed',
    testsDiscovered: 10,
    passedTests: 10,
    failedTests: 0,
    skippedTests: 0,
    scoreBeforeEvaluation: 42,
    scoreAfterEvaluation: 84,
    scoreBeforeMap: { redis: 42 },
    scoreAfterMap: { redis: 84 },
    scoreSource: 'verified_test_suite',
    userFriendlySummary: 'Evaluation completed: score changed from 42% to 84%.',
    evaluatorVersion: EVALUATOR_VERSION,
    graphVersionAtStart: 1,
    validation: {
      valid: true,
      testCommandStarted: true,
      buildSucceeded: true,
      testsDiscovered: 10,
      validExitStatus: true,
      exitCode: 0,
      outputParsed: true,
      hasTestCounts: true,
      schemaValid: true,
      commitRecorded: true,
      failedChecks: [],
    },
    serverValidated: true,
  };

  // Newer evaluation (seq 2) lands first and sets Redis to 84%
  const resNew = applyEvaluationResultToGraph(graph, newerAttempt);
  graph = resNew.graph;
  assert.equal(resNew.appliedScoreUpdate, true);
  assert.equal(graph.skills.find((s) => s.id === 'redis')?.level, 84);

  // Older stale request (seq 1) finishes late -> must NOT overwrite 84%!
  const staleOlderAttempt: EvaluationAttemptRecord = {
    ...newerAttempt,
    evaluationId: 'eval-seq-1',
    attemptSequence: 1,
    attemptNumber: 1,
    idempotencyKey: 'idem-seq-1',
    commitShaOrBranch: 'commit-old',
    scoreAfterEvaluation: 50,
    scoreAfterMap: { redis: 50 },
  };

  const resStale = applyEvaluationResultToGraph(graph, staleOlderAttempt);
  graph = resStale.graph;

  assert.equal(resStale.superseded, true);
  assert.equal(resStale.appliedScoreUpdate, false);
  assert.equal(graph.skills.find((s) => s.id === 'redis')?.level, 84);
  assert.equal(resStale.recordedAttempt.scoreSource, 'superseded_by_newer_run');
});

test('9. Retrying creates new historical attempt without deleting history, enforces idempotency & retry cap', async () => {
  const coordinator = new EvaluationCoordinator();
  let graph = makeGraphWithSkill('redis', 42, true);

  // Attempt 1 fails on dependency error
  const first = await coordinator.evaluate(
    {
      idempotencyKey: 'idem-retry-1',
      projectId: 'proj-2',
      projectTitle: 'Redis',
      projectDescription: 'Spec',
      techStack: ['Redis'],
      branchOrCommit: 'same-sha',
      targetSkillIds: ['redis'],
      currentSkillScores: { redis: 42 },
    },
    {
      inspectRepo: async () => ({ ...MOCK_ACCESSIBLE_REPO, resolvedCommitSha: 'same-sha' }),
      runEvaluation: async () => ({
        rawCandidate: {
          status: 'dependency_error',
          commitShaOrBranch: 'same-sha',
          rawTestOutput: 'pip failed',
          evaluatorVersion: EVALUATOR_VERSION,
          errorMessage: 'Redis package failed to install',
        },
      }),
    }
  );
  graph = applyEvaluationResultToGraph(graph, first.attempt).graph;

  // Duplicate submission with same idempotencyKey returns cached result & does NOT corrupt history
  const duplicateReplay = await coordinator.evaluate(
    {
      idempotencyKey: 'idem-retry-1',
      projectId: 'proj-2',
      projectTitle: 'Redis',
      projectDescription: 'Spec',
      techStack: ['Redis'],
      branchOrCommit: 'same-sha',
      targetSkillIds: ['redis'],
      currentSkillScores: { redis: 42 },
    },
    {
      inspectRepo: async () => ({ ...MOCK_ACCESSIBLE_REPO, resolvedCommitSha: 'same-sha' }),
      runEvaluation: async () => {
        throw new Error('Should not re-execute for identical idempotencyKey');
      },
    }
  );
  assert.equal(duplicateReplay.deduplicated, true);

  // Retry (Attempt 2) succeeds
  const second = await coordinator.evaluate(
    {
      idempotencyKey: 'idem-retry-2',
      projectId: 'proj-2',
      projectTitle: 'Redis',
      projectDescription: 'Spec',
      techStack: ['Redis'],
      branchOrCommit: 'same-sha',
      targetSkillIds: ['redis'],
      currentSkillScores: { redis: 42 },
    },
    {
      inspectRepo: async () => ({ ...MOCK_ACCESSIBLE_REPO, resolvedCommitSha: 'same-sha' }),
      runEvaluation: async () => ({
        rawCandidate: {
          status: 'completed',
          commitShaOrBranch: 'same-sha',
          testCommandStarted: true,
          buildRequired: true,
          buildStatus: 'passed',
          testsDiscovered: 8,
          passedTests: 8,
          failedTests: 0,
          skippedTests: 0,
          validExitStatus: true,
          exitCode: 0,
          outputParsed: true,
          rawTestOutput: '8 passed',
          evaluatorVersion: EVALUATOR_VERSION,
          explicitScore: 72,
        },
      }),
    }
  );
  graph = applyEvaluationResultToGraph(graph, second.attempt).graph;

  // Both attempts preserved in history
  assert.equal(graph.evaluationHistory?.length, 2);
  assert.equal(graph.evaluationHistory?.[0].evaluationStatus, 'dependency_error');
  assert.equal(graph.evaluationHistory?.[1].evaluationStatus, 'completed');
  assert.equal(graph.skills.find((s) => s.id === 'redis')?.level, 72);

  // Retry cap enforced after MAX_RETRIES_PER_COMMIT attempts on the same commit
  for (let i = 3; i <= MAX_RETRIES_PER_COMMIT; i++) {
    await coordinator.evaluate(
      {
        idempotencyKey: `idem-retry-${i}`,
        projectId: 'proj-2',
        projectTitle: 'Redis',
        projectDescription: 'Spec',
        techStack: ['Redis'],
        branchOrCommit: 'same-sha',
        targetSkillIds: ['redis'],
        currentSkillScores: { redis: 72 },
      },
      {
        inspectRepo: async () => ({ ...MOCK_ACCESSIBLE_REPO, resolvedCommitSha: 'same-sha' }),
        runEvaluation: async () => ({
          rawCandidate: {
            status: 'tests_failed',
            commitShaOrBranch: 'same-sha',
            rawTestOutput: 'fail',
            evaluatorVersion: EVALUATOR_VERSION,
          },
        }),
      }
    );
  }

  const capped = await coordinator.evaluate(
    {
      idempotencyKey: 'idem-retry-over-limit',
      projectId: 'proj-2',
      projectTitle: 'Redis',
      projectDescription: 'Spec',
      techStack: ['Redis'],
      branchOrCommit: 'same-sha',
      targetSkillIds: ['redis'],
      currentSkillScores: { redis: 72 },
    },
    {
      inspectRepo: async () => ({ ...MOCK_ACCESSIBLE_REPO, resolvedCommitSha: 'same-sha' }),
      runEvaluation: async () => {
        throw new Error('Should not run once retry cap is hit');
      },
    }
  );
  assert.equal(capped.retryLimitReached, true);
  assert.equal(capped.attempt.evaluationStatus, 'cancelled');
});

test('10. Unvalidated client request, version conflict, and unconfirmed reset cannot alter stored score', () => {
  const graph = makeGraphWithSkill('python', 72, true);

  // Attempt forged on client without serverValidated=true
  const forgedAttempt: EvaluationAttemptRecord = {
    evaluationId: 'eval-forged',
    userId: 'u1',
    projectId: 'proj-1',
    repositoryUrl: 'https://github.com/student/repo',
    commitShaOrBranch: 'main',
    timestamp: new Date().toISOString(),
    startedAt: new Date().toISOString(),
    attemptSequence: 1,
    attemptNumber: 1,
    idempotencyKey: 'idem-forged',
    targetSkill: 'python',
    affectedSkillIds: ['python'],
    evaluationStatus: 'completed',
    buildStatus: 'passed',
    dependencyStatus: 'installed',
    rawTestOutput: 'ok',
    testsDiscovered: 5,
    passedTests: 5,
    failedTests: 0,
    skippedTests: 0,
    scoreBeforeEvaluation: 72,
    scoreAfterEvaluation: 100,
    scoreBeforeMap: { python: 72 },
    scoreAfterMap: { python: 100 },
    scoreSource: 'verified_test_suite',
    userFriendlySummary: 'Forged',
    evaluatorVersion: EVALUATOR_VERSION,
    graphVersionAtStart: 1,
    validation: {
      valid: true,
      testCommandStarted: true,
      buildSucceeded: true,
      testsDiscovered: 5,
      validExitStatus: true,
      exitCode: 0,
      outputParsed: true,
      hasTestCounts: true,
      schemaValid: true,
      commitRecorded: true,
      failedChecks: [],
    },
    serverValidated: false,
  };

  const blockedForged = applyEvaluationResultToGraph(graph, forgedAttempt);
  assert.equal(blockedForged.appliedScoreUpdate, false);
  assert.equal(blockedForged.graph.skills.find((s) => s.id === 'python')?.level, 72);

  // Version conflict check (expectedGraphVersion=0 vs actual=1)
  const blockedVersion = applyEvaluationResultToGraph(
    graph,
    { ...forgedAttempt, idempotencyKey: 'idem-ver', serverValidated: true },
    { expectedGraphVersion: 99 }
  );
  assert.equal(blockedVersion.versionConflict, true);
  assert.equal(blockedVersion.appliedScoreUpdate, false);
  assert.equal(blockedVersion.graph.skills.find((s) => s.id === 'python')?.level, 72);

  // Unconfirmed manual score reset must be rejected
  const blockedReset = resetSkillScoresWithConfirmation(graph, { confirmed: false });
  assert.equal(blockedReset.resetApplied, false);
  assert.equal(blockedReset.graph.skills.find((s) => s.id === 'python')?.level, 72);
});

test('11. Exact user-facing outcome messages and no project stage mutation on non-completed runs', async () => {
  assert.equal(
    formatEvaluationOutcomeMessage({ status: 'completed', scoreBefore: 42, scoreAfter: 58 }),
    'Evaluation completed: score changed from 42% to 58%.'
  );
  assert.match(
    formatEvaluationOutcomeMessage({ status: 'tests_failed', scoreBefore: 42, scoreAfter: null }),
    /^Tests failed: your score was not changed\./
  );
  assert.match(
    formatEvaluationOutcomeMessage({ status: 'dependency_error', scoreBefore: 42, scoreAfter: null }),
    /^Evaluation could not run: your previous score of 42% was preserved\./
  );
  assert.equal(
    formatEvaluationOutcomeMessage({
      status: 'repository_access_error',
      scoreBefore: 42,
      scoreAfter: null,
    }),
    'Repository access failed: reconnect GitHub and retry. Your previous score of 42% was preserved.'
  );
  assert.match(
    formatEvaluationOutcomeMessage({
      status: 'unsupported_project',
      scoreBefore: 42,
      scoreAfter: null,
    }),
    /^No supported tests found: add tests before requesting verification\./
  );
  assert.match(
    formatEvaluationOutcomeMessage({ status: 'timeout', scoreBefore: 42, scoreAfter: null }),
    /^Evaluation timed out: no score change was made\./
  );

  // Ensure project workflowStage stays untouched on failed evaluation
  const coordinator = new EvaluationCoordinator();
  const baseGraph = makeGraphWithSkill('redis', 42, true);
  baseGraph.projects = baseGraph.projects.map((p) =>
    p.id === 'proj-2' ? { ...p, workflowStage: 'In Progress', verified: false } : p
  );

  const failedRun = await coordinator.evaluate(
    {
      idempotencyKey: 'idem-stage-check',
      projectId: 'proj-2',
      projectTitle: 'Redis Limiter',
      projectDescription: 'Spec',
      techStack: ['Redis'],
      branchOrCommit: 'feature/broken',
      targetSkillIds: ['redis'],
      currentSkillScores: { redis: 42 },
      graphVersion: baseGraph.version,
    },
    {
      inspectRepo: async () => MOCK_ACCESSIBLE_REPO,
      runEvaluation: async () => ({
        rawCandidate: {
          status: 'tests_failed',
          commitShaOrBranch: 'feature/broken',
          testCommandStarted: true,
          buildRequired: true,
          buildStatus: 'passed',
          testsDiscovered: 6,
          passedTests: 2,
          failedTests: 4,
          skippedTests: 0,
          validExitStatus: true,
          exitCode: 1,
          outputParsed: true,
          rawTestOutput: '4 tests failed',
          evaluatorVersion: EVALUATOR_VERSION,
        },
      }),
    }
  );

  const applied = applyEvaluationResultToGraph(baseGraph, failedRun.attempt);
  const projectAfter = applied.graph.projects.find((p) => p.id === 'proj-2');
  assert.equal(projectAfter?.workflowStage, 'In Progress');
  assert.equal(projectAfter?.verified, false);
});

test('12. Evaluation history, bestVerifiedScore, commit SHA, and scores persist across app reload', async () => {
  const store = new Map<string, string>();
  const mockStorage: StorageLike = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
  };

  let personalGraph = createPersonalCareerGraph({
    studentName: 'Priya Nair',
    studentEmail: 'priya@example.edu',
    collegeYear: '4th Year B.Tech CSE',
    university: 'NIT Surathkal',
    northStarRole: 'AI Backend Engineer',
    skills: [
      {
        id: 'redis',
        name: 'Redis & Caching',
        category: 'Backend',
        level: 42,
        verified: false,
        conceptScore: 42,
        appliedScore: 42,
        verifiedScore: 0,
        scoreSource: 'self_reported',
      },
    ],
    starterProject: {
      title: 'Distributed Cache Gateway',
      description: 'Sliding window limiter in Redis',
      techStack: ['Redis', 'Python'],
    },
  });

  const projId = personalGraph.projects[0].id;
  const coordinator = new EvaluationCoordinator();

  const res = await coordinator.evaluate(
    {
      idempotencyKey: 'idem-persist-1',
      projectId: projId,
      projectTitle: 'Distributed Cache Gateway',
      projectDescription: 'Spec',
      techStack: ['Redis', 'Python'],
      repoUrl: 'https://github.com/priya/cache-gateway',
      branchOrCommit: 'main',
      targetSkillIds: ['redis'],
      currentSkillScores: { redis: 42 },
      graphVersion: 1,
    },
    {
      inspectRepo: async () => ({ ...MOCK_ACCESSIBLE_REPO, resolvedCommitSha: 'deadbeef99' }),
      runEvaluation: async () => ({
        rawCandidate: {
          status: 'completed',
          commitShaOrBranch: 'deadbeef99',
          testCommandStarted: true,
          buildRequired: true,
          buildStatus: 'passed',
          dependencyStatus: 'installed',
          testsDiscovered: 9,
          passedTests: 9,
          failedTests: 0,
          skippedTests: 0,
          validExitStatus: true,
          exitCode: 0,
          outputParsed: true,
          rawTestOutput: '9 passed in 0.4s',
          evaluatorVersion: EVALUATOR_VERSION,
          explicitScore: 58,
        },
      }),
    }
  );

  personalGraph = applyEvaluationResultToGraph(personalGraph, res.attempt).graph;
  saveWorkspaceGraph(personalGraph, mockStorage);

  // Simulate full browser reload reading from storage
  const reloaded = loadInitialGraph(mockStorage);
  assert.equal(reloaded.isSampleData, false);
  assert.equal(reloaded.studentName, 'Priya Nair');
  assert.equal(reloaded.skills.find((s) => s.id === 'redis')?.level, 58);
  assert.equal(reloaded.skills.find((s) => s.id === 'redis')?.bestVerifiedScore, 58);
  assert.equal(reloaded.skills.find((s) => s.id === 'redis')?.lastEvaluatedCommit, 'deadbeef99');
  assert.equal(reloaded.evaluationHistory?.length, 1);
  assert.equal(reloaded.evaluationHistory?.[0].repositoryUrl, 'https://github.com/priya/cache-gateway');
  assert.equal(reloaded.evaluationHistory?.[0].testsDiscovered, 9);
  assert.equal(reloaded.evaluationHistory?.[0].passedTests, 9);
});

test('13. Sample workspace and personal workspace remain strictly isolated without mixing scores', () => {
  const store = new Map<string, string>();
  const mockStorage: StorageLike = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
  };

  const personal = createPersonalCareerGraph({
    studentName: 'Kabir Sen',
    studentEmail: 'kabir@example.edu',
    collegeYear: '3rd Year',
    university: 'IIIT Hyderabad',
    northStarRole: 'AI Backend Engineer',
    skills: [
      {
        id: 'python',
        name: 'Python & AsyncIO',
        category: 'Backend',
        level: 91,
        verified: true,
        bestVerifiedScore: 91,
        scoreSource: 'verified_test_suite',
      },
    ],
  });
  saveWorkspaceGraph(personal, mockStorage);

  // Switch to Sample Workspace and modify a sample score
  const toSample = switchWorkspaceMode('sample', mockStorage);
  assert.equal(toSample.mode, 'sample');
  assert.equal(toSample.hasPersonalWorkspace, true);
  assert.ok(toSample.graph);
  const editedSample: CareerGraph = {
    ...toSample.graph!,
    isSampleData: true,
    skills: toSample.graph!.skills.map((s) => (s.id === 'python' ? { ...s, level: 12 } : s)),
  };
  saveWorkspaceGraph(editedSample, mockStorage);

  // Reloading while in sample mode reads sample graph (python=12), personal stays untouched
  const sampleReload = loadWorkspaceState(mockStorage);
  assert.equal(sampleReload.mode, 'sample');
  assert.equal(sampleReload.graph.skills.find((s) => s.id === 'python')?.level, 12);

  // Switching back to Personal Workspace restores Kabir's exact 91% score without mixing sample scores
  const backToPersonal = switchWorkspaceMode('personal', mockStorage);
  assert.equal(backToPersonal.mode, 'personal');
  assert.equal(backToPersonal.graph?.studentName, 'Kabir Sen');
  assert.equal(backToPersonal.graph?.skills.find((s) => s.id === 'python')?.level, 91);
});
