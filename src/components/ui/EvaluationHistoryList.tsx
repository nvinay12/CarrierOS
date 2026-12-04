import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Terminal } from 'lucide-react';
import type { EvaluationAttemptRecord, EvaluationStatus } from '../../types/careeros';

export const EVALUATION_STATUS_LABELS: Record<EvaluationStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  completed: 'Completed',
  tests_failed: 'Tests Failed',
  build_failed: 'Build Failed',
  dependency_error: 'Dependency Error',
  repository_access_error: 'Repository Access Error',
  timeout: 'Timed Out',
  unsupported_project: 'Unsupported Project / No Tests',
  parser_error: 'Parser Error',
  cancelled: 'Cancelled',
};

interface EvaluationHistoryListProps {
  attempts: EvaluationAttemptRecord[];
  skillId?: string;
}

export const EvaluationHistoryList: React.FC<EvaluationHistoryListProps> = ({
  attempts,
  skillId,
}) => {
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});

  if (attempts.length === 0) {
    return (
      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        No evaluation runs recorded yet. Verified runs and preserved error audits appear here with commit SHA, test counts, and logs.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {attempts.map((att) => {
        const prevScore =
          skillId && att.scoreBeforeMap && typeof att.scoreBeforeMap[skillId] === 'number'
            ? att.scoreBeforeMap[skillId]
            : att.scoreBeforeEvaluation;
        const completedNewScore =
          att.evaluationStatus === 'completed'
            ? skillId && att.scoreAfterMap && typeof att.scoreAfterMap[skillId] === 'number'
              ? att.scoreAfterMap[skillId]
              : att.scoreAfterEvaluation
            : null;
        const hasValidCompletedScore =
          att.evaluationStatus === 'completed' && typeof completedNewScore === 'number';
        const delta = hasValidCompletedScore ? completedNewScore - prevScore : null;
        const logsOpen = Boolean(expandedLogs[att.evaluationId]);

        return (
          <div
            key={att.evaluationId}
            className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0D1426] border border-slate-200/90 dark:border-slate-800 text-[11px] space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                <span className="font-mono font-semibold">Attempt #{att.attemptNumber}</span>
                <span
                  className={`px-2 py-0.5 rounded font-semibold ${
                    att.evaluationStatus === 'completed'
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300'
                  }`}
                >
                  {EVALUATION_STATUS_LABELS[att.evaluationStatus]}
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  {att.evaluationId}
                </span>
              </div>

              <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {new Date(att.timestamp).toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
              <div className="col-span-2 sm:col-span-2 min-w-0">
                <p className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Repository URL
                </p>
                <p className="font-mono text-slate-800 dark:text-slate-200 truncate">
                  {att.repositoryUrl || 'Project Spec / Architecture Notes'}
                </p>
              </div>

              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Branch &amp; Commit SHA
                </p>
                <p className="font-mono text-slate-800 dark:text-slate-200 truncate">
                  {att.branch ? `${att.branch} · ` : ''}
                  {att.commitShaOrBranch}
                </p>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Evaluator Version
                </p>
                <p className="font-mono text-slate-800 dark:text-slate-200">
                  {att.evaluatorVersion}
                </p>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Tests Discovered
                </p>
                <p className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {att.testsDiscovered ?? 'Not discovered'}
                </p>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Passed / Failed / Skipped
                </p>
                <p className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {att.passedTests ?? '—'} passed · {att.failedTests ?? '—'} failed ·{' '}
                  {att.skippedTests ?? '—'} skipped
                </p>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Build Result
                </p>
                <p className="font-medium capitalize text-slate-800 dark:text-slate-200">
                  {att.buildStatus.replace('_', ' ')}
                </p>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Dependency Result
                </p>
                <p className="font-medium capitalize text-slate-800 dark:text-slate-200">
                  {att.dependencyStatus}
                </p>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Previous Score
                </p>
                <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {prevScore}%
                </p>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  New Score
                </p>
                <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {hasValidCompletedScore
                    ? `${completedNewScore}%`
                    : `Preserved (${prevScore}%)`}
                </p>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Score Change
                </p>
                <p
                  className={`font-mono tabular-nums font-semibold ${
                    delta !== null
                      ? delta >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {delta !== null ? `${delta >= 0 ? '+' : ''}${delta}%` : 'No change'}
                </p>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Score Source
                </p>
                <p className="font-mono text-slate-700 dark:text-slate-300 truncate">
                  {att.scoreSource}
                </p>
              </div>
            </div>

            {att.errorMessage && (
              <div className="p-2 rounded bg-white dark:bg-[#11182B] border border-amber-200/80 dark:border-amber-900/60 text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Error message:{' '}
                </span>
                {att.errorMessage}
              </div>
            )}

            <div className="pt-1">
              <button
                type="button"
                onClick={() =>
                  setExpandedLogs((prev) => ({
                    ...prev,
                    [att.evaluationId]: !prev[att.evaluationId],
                  }))
                }
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-violet-700 dark:text-violet-400 hover:underline"
              >
                <Terminal className="w-3 h-3" />
                {logsOpen ? 'Hide Raw Logs' : 'View Raw Logs'}
                {logsOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>

              {logsOpen && (
                <pre className="mt-2 p-2.5 rounded-md bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto max-h-48 whitespace-pre-wrap break-words">
                  {att.rawTestOutput || 'No raw test output captured.'}
                </pre>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
