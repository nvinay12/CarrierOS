import React, { useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle, Search, BookOpenCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import type { CareerGraph } from '../types/careeros';

interface LearnModuleProps {
  graph: CareerGraph;
  onCompleteModule: (moduleId: string) => void;
}

const PAGE_SIZE = 6;

export const LearnModule: React.FC<LearnModuleProps> = ({
  graph,
  onCompleteModule,
}) => {
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'priority' | 'boost' | 'duration'>('priority');
  const [page, setPage] = useState(1);

  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [quizErrors, setQuizErrors] = useState<Record<string, string>>({});
  const [reviewingIds, setReviewingIds] = useState<Record<string, boolean>>({});
  const [practiceStatus, setPracticeStatus] = useState<Record<string, string>>({});

  const completedCount = graph.learningModules.filter((m) => m.completed).length;

  const activeSim = useMemo(
    () =>
      graph.roleSimulations.find((r) => r.role === graph.northStarRole) ??
      graph.roleSimulations[0],
    [graph.roleSimulations, graph.northStarRole]
  );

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
        // Priority order: pending first, North Star skills with lowest current score first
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

  const handleSubmitCheck = (moduleId: string, correctIndex: number, isPracticeOnly: boolean) => {
    const chosen = selectedAnswers[moduleId];
    if (chosen === undefined) {
      setQuizErrors((prev) => ({
        ...prev,
        [moduleId]: 'Select an answer option before submitting.',
      }));
      return;
    }
    if (chosen !== correctIndex) {
      setQuizErrors((prev) => ({
        ...prev,
        [moduleId]: 'Not quite right. Review the architectural takeaways above and try again.',
      }));
      setPracticeStatus((prev) => {
        const next = { ...prev };
        delete next[moduleId];
        return next;
      });
      return;
    }

    setQuizErrors((prev) => {
      const next = { ...prev };
      delete next[moduleId];
      return next;
    });

    if (isPracticeOnly) {
      setPracticeStatus((prev) => ({
        ...prev,
        [moduleId]: 'Correct! Concept recall confirmed (skill boost already synced).',
      }));
      return;
    }

    onCompleteModule(moduleId);
  };

  return (
    <section className="max-w-5xl space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            Block 3 · Just-in-Time Learning
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            What should I learn?
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Focused micro-modules ranked by your weakest {graph.northStarRole} skill gaps. Verify
            mastery to boost your Career Graph immediately.
          </p>
        </div>

        <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
          {completedCount}/{graph.learningModules.length} verified
        </div>
      </header>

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
              {tab === 'all' ? 'All' : tab === 'pending' ? 'Pending' : 'Verified'}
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
            <option value="boost">Sort: Highest Skill Boost</option>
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
            const isPriorityGap =
              !mod.completed &&
              Boolean(activeSim?.prioritySkillIds.includes(mod.targetSkillId)) &&
              (targetSkill?.level ?? 0) < 65;
            const errorMsg = quizErrors[mod.id];
            const isReviewing = Boolean(reviewingIds[mod.id]);
            const practiceMsg = practiceStatus[mod.id];

            return (
              <article
                key={mod.id}
                className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{mod.provider}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{mod.duration}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Target: {targetSkill?.name ?? mod.targetSkillId} (currently{' '}
                        <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                          {targetSkill?.level ?? 0}%
                        </span>
                        )
                      </span>
                      {isPriorityGap && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-violet-700 dark:text-violet-400">
                            Priority for {graph.northStarRole}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {mod.title}
                    </h3>
                  </div>

                  <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                    {mod.completed ? 'Mastery Verified' : `+${mod.skillBoost}% Skill Boost`}
                  </span>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {mod.summary}
                </p>

                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                  {mod.keyTakeaways.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>

                {mod.completed && !isReviewing ? (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Mastery Verified &amp; Synced to Career Graph</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setReviewingIds((prev) => ({ ...prev, [mod.id]: true }))
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
                    >
                      <BookOpenCheck className="w-3.5 h-3.5" />
                      Practice Concept Check
                    </button>
                  </div>
                ) : (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Concept Defense: {mod.quizQuestion}
                      </p>
                      {mod.completed && (
                        <button
                          type="button"
                          onClick={() =>
                            setReviewingIds((prev) => ({ ...prev, [mod.id]: false }))
                          }
                          className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                        >
                          Hide Practice
                        </button>
                      )}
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
                            onChange={() => {
                              setSelectedAnswers((prev) => ({ ...prev, [mod.id]: idx }));
                              if (quizErrors[mod.id]) {
                                setQuizErrors((prev) => {
                                  const next = { ...prev };
                                  delete next[mod.id];
                                  return next;
                                });
                              }
                            }}
                            className="accent-violet-600"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>

                    {errorMsg && (
                      <div
                        role="alert"
                        className="flex items-center gap-2 text-xs text-red-700 dark:text-red-400 font-medium"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    {practiceMsg && (
                      <div
                        role="status"
                        className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-medium"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{practiceMsg}</span>
                      </div>
                    )}

                    <div>
                      <button
                        type="button"
                        onClick={() => handleSubmitCheck(mod.id, mod.correctIndex, mod.completed)}
                        className="min-h-[40px] px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                      >
                        {mod.completed ? 'Check Recall Answer' : 'Verify Mastery & Update Graph'}
                      </button>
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
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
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
