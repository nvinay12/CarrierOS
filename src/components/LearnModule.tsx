import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Search,
  ChevronLeft,
  ChevronRight,
  Play,
  RotateCcw,
  ArrowUpRight,
  Target,
} from 'lucide-react';
import type { CareerGraph, LearningStatus, ModuleId } from '../types/careeros';
import { getEffectiveLearningStatus, previewLearnSkillImpact } from '../utils/scoring';
import { ScoreExplainerPopover } from './ui/ScoreExplainerPopover';

interface LearnModuleProps {
  graph: CareerGraph;
  onCompleteModule: (moduleId: string) => void;
  onUpdateModuleStatus: (
    moduleId: string,
    updates: {
      status: LearningStatus;
      lastAttemptCorrect?: boolean;
      lastAttemptAt?: string;
    }
  ) => void;
  onNavigate?: (module: ModuleId) => void;
}

const PAGE_SIZE = 6;

const STATUS_STYLES: Record<LearningStatus, string> = {
  'Not Started': 'text-slate-600 dark:text-slate-400',
  'In Progress': 'text-violet-700 dark:text-violet-400',
  'Retake Available': 'text-amber-700 dark:text-amber-400',
  Passed: 'text-emerald-700 dark:text-emerald-400',
  Verified: 'text-emerald-700 dark:text-emerald-300',
};

export const LearnModule: React.FC<LearnModuleProps> = ({
  graph,
  onCompleteModule,
  onUpdateModuleStatus,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'priority' | 'boost' | 'duration'>('priority');
  const [page, setPage] = useState(1);

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [quizFeedback, setQuizFeedback] = useState<
    Record<
      string,
      {
        passed: boolean;
        message: string;
        explanation?: string;
        impactText?: string;
      }
    >
  >({});

  const completedCount = graph.learningModules.filter((m) => m.completed).length;
  const totalCount = Math.max(1, graph.learningModules.length);
  const planProgressPct = Math.round((completedCount / totalCount) * 100);

  const activeSim = useMemo(
    () =>
      graph.roleSimulations.find((r) => r.role === graph.northStarRole) ??
      graph.roleSimulations[0],
    [graph.roleSimulations, graph.northStarRole]
  );

  // Determine the single best next recommended module
  const nextRecommendedModule = useMemo(() => {
    const prioritySet = new Set(activeSim?.prioritySkillIds ?? []);
    const pending = graph.learningModules.filter((m) => !m.completed);
    if (pending.length === 0) return null;
    return [...pending].sort((a, b) => {
      const aPri = prioritySet.has(a.targetSkillId) ? 1 : 0;
      const bPri = prioritySet.has(b.targetSkillId) ? 1 : 0;
      if (aPri !== bPri) return bPri - aPri;
      const aLevel = graph.skills.find((s) => s.id === a.targetSkillId)?.level ?? 100;
      const bLevel = graph.skills.find((s) => s.id === b.targetSkillId)?.level ?? 100;
      return aLevel - bLevel;
    })[0];
  }, [graph.learningModules, graph.skills, activeSim]);

  const filteredModules = useMemo(() => {
    const parseDuration = (d: string) => parseInt(d, 10) || 60;
    const prioritySet = new Set(activeSim?.prioritySkillIds ?? []);

    return [...graph.learningModules]
      .filter((mod) => {
        if (filter === 'pending' && mod.completed) return false;
        if (filter === 'completed' && !mod.completed) return false;
        if (query.trim()) {
          const q = query.trim().toLowerCase();
          return (
            mod.title.toLowerCase().includes(q) ||
            mod.provider.toLowerCase().includes(q) ||
            mod.summary.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'boost') return b.skillBoost - a.skillBoost;
        if (sortBy === 'duration') return parseDuration(a.duration) - parseDuration(b.duration);
        if (a.completed !== b.completed) return Number(a.completed) - Number(b.completed);
        const aPri = prioritySet.has(a.targetSkillId) ? 1 : 0;
        const bPri = prioritySet.has(b.targetSkillId) ? 1 : 0;
        if (aPri !== bPri) return bPri - aPri;
        const aLevel = graph.skills.find((s) => s.id === a.targetSkillId)?.level ?? 100;
        const bLevel = graph.skills.find((s) => s.id === b.targetSkillId)?.level ?? 100;
        return aLevel - bLevel;
      });
  }, [graph.learningModules, graph.skills, activeSim, filter, query, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredModules.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleModules = filteredModules.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleStartModule = (moduleId: string, currentStatus: LearningStatus) => {
    setExpandedIds((prev) => ({ ...prev, [moduleId]: true }));
    if (currentStatus === 'Not Started') {
      onUpdateModuleStatus(moduleId, { status: 'In Progress' });
    }
  };

  const handleSubmitCheck = (
    mod: CareerGraph['learningModules'][number],
    isPracticeOnly: boolean
  ) => {
    const chosen = selectedAnswers[mod.id];
    if (chosen === undefined) {
      setQuizFeedback((prev) => ({
        ...prev,
        [mod.id]: {
          passed: false,
          message: 'Select an answer option before submitting.',
        },
      }));
      return;
    }

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const targetSkill = graph.skills.find((s) => s.id === mod.targetSkillId);
    const impact = previewLearnSkillImpact(targetSkill, mod);

    if (chosen !== mod.correctIndex) {
      if (!isPracticeOnly) {
        onUpdateModuleStatus(mod.id, {
          status: 'Retake Available',
          lastAttemptCorrect: false,
          lastAttemptAt: now,
        });
      }
      setQuizFeedback((prev) => ({
        ...prev,
        [mod.id]: {
          passed: false,
          message: 'Incorrect answer — review the explanation below and try again.',
          explanation:
            mod.quizExplanation ||
            'Re-read the core architectural takeaways above before retaking this concept check.',
        },
      }));
      return;
    }

    if (isPracticeOnly) {
      setQuizFeedback((prev) => ({
        ...prev,
        [mod.id]: {
          passed: true,
          message: 'Concept recall confirmed! (Your Career Graph boost was already recorded.)',
          explanation: mod.quizExplanation,
        },
      }));
      return;
    }

    onCompleteModule(mod.id);
    setQuizFeedback((prev) => ({
      ...prev,
      [mod.id]: {
        passed: true,
        message: 'Concept Check Passed!',
        explanation: mod.quizExplanation,
        impactText: `${targetSkill?.name ?? mod.targetSkillId} moved from ${impact.before}% to ~${impact.after}% (Concept Knowledge). Complete a Build project to establish Verified Experience and unlock the milestone.`,
      },
    }));
  };

  const handleRetake = (moduleId: string) => {
    setSelectedAnswers((prev) => {
      const next = { ...prev };
      delete next[moduleId];
      return next;
    });
    setQuizFeedback((prev) => {
      const next = { ...prev };
      delete next[moduleId];
      return next;
    });
    setExpandedIds((prev) => ({ ...prev, [moduleId]: true }));
  };

  return (
    <section className="max-w-5xl space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            Block 3 · Active Learning Plan
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            What should I learn next?
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Focused concept modules ranked by your {graph.northStarRole} skill gaps. Passing a check
            builds Concept Knowledge; pair with Build projects for Verified Experience.
          </p>
        </div>

        <div className="sm:w-52 shrink-0 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200">
            <span>Learning Plan</span>
            <span className="font-semibold">
              {completedCount}/{graph.learningModules.length} ({planProgressPct}%)
            </span>
          </div>
          <div className="h-2 w-full bg-slate-200 dark:bg-[#0D1426] rounded-full overflow-hidden">
            <div
              className="h-full bg-violet-600 dark:bg-violet-500 transition-all duration-300"
              style={{ width: `${planProgressPct}%` }}
            />
          </div>
        </div>
      </header>

      {/* Active Next Recommended Module Spotlight */}
      {nextRecommendedModule && (
        <div className="bg-white dark:bg-[#11182B] border border-violet-400/60 dark:border-violet-500/50 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-violet-50 dark:bg-violet-600/20 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
              <Target className="w-4 h-4" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
                Next Recommended Module · {nextRecommendedModule.duration} ·{' '}
                {nextRecommendedModule.difficulty ?? 'Intermediate'}
              </p>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {nextRecommendedModule.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {nextRecommendedModule.recommendedReason ||
                  `Recommended to strengthen ${nextRecommendedModule.targetSkillId.toUpperCase()} for ${graph.northStarRole}.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const st = getEffectiveLearningStatus(nextRecommendedModule, graph);
              handleStartModule(nextRecommendedModule.id, st);
              const el = document.getElementById(`learn-card-${nextRecommendedModule.id}`);
              el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }}
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            {getEffectiveLearningStatus(nextRecommendedModule, graph) === 'In Progress'
              ? 'Continue Module'
              : 'Start Recommended'}
          </button>
        </div>
      )}

      {/* Search, Filter & Sort Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0D1426] rounded-lg shrink-0">
          {(['all', 'pending', 'completed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setFilter(tab);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === tab
                  ? 'bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab === 'all' ? 'All' : tab === 'pending' ? 'To Complete' : 'Passed / Verified'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-52 min-w-[140px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search topic or provider..."
              aria-label="Search learning modules"
              className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
            />
          </div>

          <select
            aria-label="Sort learning modules"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as 'priority' | 'boost' | 'duration');
              setPage(1);
            }}
            className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500"
          >
            <option value="priority">Sort: Priority Gaps First</option>
            <option value="boost">Sort: Highest Concept Boost</option>
            <option value="duration">Sort: Shortest Duration</option>
          </select>
        </div>
      </div>

      {visibleModules.length === 0 ? (
        <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No learning modules match your search or filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setQuery('');
              setPage(1);
            }}
            className="text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
          >
            Show all learning modules
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleModules.map((mod) => {
            const targetSkill = graph.skills.find((s) => s.id === mod.targetSkillId);
            const status = getEffectiveLearningStatus(mod, graph);
            const impact = previewLearnSkillImpact(targetSkill, mod);
            const isExpanded =
              Boolean(expandedIds[mod.id]) ||
              status === 'In Progress' ||
              status === 'Retake Available';
            const feedback = quizFeedback[mod.id];
            const isNextRec = nextRecommendedModule?.id === mod.id;

            return (
              <article
                id={`learn-card-${mod.id}`}
                key={mod.id}
                className={`bg-white dark:bg-[#11182B] border rounded-xl p-5 sm:p-6 space-y-4 ${
                  isNextRec
                    ? 'border-violet-400/70 dark:border-violet-500/50'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className={`font-semibold ${STATUS_STYLES[status]}`}>{status}</span>
                      <span aria-hidden="true">·</span>
                      <span>{mod.provider}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{mod.duration}</span>
                      <span aria-hidden="true">·</span>
                      <span>{mod.difficulty ?? 'Intermediate'}</span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {mod.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        Why recommended:
                      </span>{' '}
                      {mod.recommendedReason ||
                        `Strengthens ${targetSkill?.name ?? mod.targetSkillId} for ${graph.northStarRole}.`}
                    </p>
                  </div>

                  <div className="sm:text-right shrink-0 space-y-1">
                    <div className="inline-flex items-center gap-1">
                      <span className="text-xs font-mono tabular-nums font-semibold text-violet-700 dark:text-violet-400">
                        {mod.completed
                          ? status === 'Verified'
                            ? 'Verified Experience'
                            : 'Concept Knowledge Passed'
                          : `${impact.before}% → ~${impact.after}%`}
                      </span>
                      <ScoreExplainerPopover
                        compact
                        align="right"
                        label={`How ${mod.title} impacts your score`}
                        title="Expected Skill Impact"
                        summary={`Passing this module increases Concept Knowledge for ${targetSkill?.name ?? mod.targetSkillId}.`}
                        improvementNote={`Passing this module may raise ${targetSkill?.name ?? mod.targetSkillId} from ${impact.before}% to approximately ${impact.after}%. A verified project in Build is required to reach the 65% milestone.`}
                      />
                    </div>
                  </div>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {mod.summary}
                </p>

                {!isExpanded ? (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {mod.completed ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-4 h-4" />
                          {status === 'Verified'
                            ? 'Concept passed + Verified with project evidence'
                            : 'Concept passed — build a project to verify real-world mastery'}
                        </span>
                      ) : (
                        <span>3 key takeaways · 1 concept defense check</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {mod.completed && status === 'Passed' && onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate('build')}
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          Verify in Build
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleStartModule(mod.id, status)}
                        className={`min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                          mod.completed
                            ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                            : 'bg-violet-600 hover:bg-violet-500 text-white'
                        }`}
                      >
                        {mod.completed ? 'Review & Retake Check' : 'Start Module'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                        Key Architectural Takeaways
                      </p>
                      <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                        {mod.keyTakeaways.map((point) => (
                          <li key={point}>{point}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          Concept Check: {mod.quizQuestion}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedIds((prev) => ({ ...prev, [mod.id]: false }))
                          }
                          className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                        >
                          Collapse
                        </button>
                      </div>

                      <div className="space-y-2">
                        {mod.quizOptions.map((opt, idx) => (
                          <label
                            key={opt}
                            className={`flex items-center gap-3 p-3 rounded-lg border text-xs cursor-pointer transition-colors ${
                              selectedAnswers[mod.id] === idx
                                ? 'border-violet-600 dark:border-violet-500 bg-violet-50/50 dark:bg-violet-600/15 text-slate-900 dark:text-slate-100 font-medium'
                                : 'border-slate-200 dark:border-slate-700/90 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`quiz-${mod.id}`}
                              checked={selectedAnswers[mod.id] === idx}
                              onChange={() =>
                                setSelectedAnswers((prev) => ({ ...prev, [mod.id]: idx }))
                              }
                              className="accent-violet-600"
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>

                      {feedback && (
                        <div
                          role={feedback.passed ? 'status' : 'alert'}
                          className={`p-3.5 rounded-lg border text-xs space-y-1.5 ${
                            feedback.passed
                              ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                              : 'border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/35 text-red-800 dark:text-red-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold">
                            <span className="inline-flex items-center gap-1.5">
                              {feedback.passed ? (
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                              ) : (
                                <AlertCircle className="w-4 h-4 shrink-0" />
                              )}
                              {feedback.message}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRetake(mod.id)}
                              className="inline-flex items-center gap-1 underline text-[11px]"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Retake
                            </button>
                          </div>
                          {feedback.explanation && (
                            <p className="leading-relaxed opacity-90">{feedback.explanation}</p>
                          )}
                          {feedback.impactText && (
                            <p className="pt-1 font-medium">
                              Career Graph Impact: {feedback.impactText}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleSubmitCheck(mod, mod.completed)}
                          className="min-h-[40px] px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          {mod.completed ? 'Check Recall Answer' : 'Submit Concept Check'}
                        </button>
                        {mod.completed && onNavigate && (
                          <button
                            type="button"
                            onClick={() => onNavigate('build')}
                            className="min-h-[40px] inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            Next: Prove in Build
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            Page {safePage} of {totalPages} ({filteredModules.length} modules)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] disabled:opacity-40"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
