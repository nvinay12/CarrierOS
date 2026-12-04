import React, { useMemo, useState } from 'react';
import { CheckCircle2, Lock, ArrowRight, CircleDot } from 'lucide-react';
import type { CareerGraph, ModuleId } from '../types/careeros';
import { ScoreExplainerPopover } from './ui/ScoreExplainerPopover';

interface RoadmapModuleProps {
  graph: CareerGraph;
  onNavigate: (module: ModuleId) => void;
}

export const RoadmapModule: React.FC<RoadmapModuleProps> = ({ graph, onNavigate }) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed' | 'locked'>('all');
  const [selectedStepId, setSelectedStepId] = useState<string>(
    graph.roadmap.find((s) => s.status === 'active')?.id ?? graph.roadmap[0]?.id ?? ''
  );

  const selectedStep =
    graph.roadmap.find((s) => s.id === selectedStepId) ?? graph.roadmap[0];

  const completedCount = graph.roadmap.filter((s) => s.status === 'completed').length;
  const totalWeeksRemaining = graph.roadmap
    .filter((s) => s.status !== 'completed')
    .reduce((sum, s) => sum + s.estimatedWeeks, 0);
  const progressPct = Math.round((completedCount / Math.max(1, graph.roadmap.length)) * 100);

  const matchesFilter = (status: CareerGraph['roadmap'][number]['status']) =>
    statusFilter === 'all' || statusFilter === status;

  const col1 = useMemo(
    () => graph.roadmap.filter((s) => s.dependsOnIds.length === 0),
    [graph.roadmap]
  );
  const col2 = useMemo(
    () => graph.roadmap.filter((s) => s.dependsOnIds.includes('rm-1')),
    [graph.roadmap]
  );
  const col3 = useMemo(
    () => graph.roadmap.filter((s) => s.dependsOnIds.includes('rm-2')),
    [graph.roadmap]
  );

  return (
    <section className="max-w-5xl space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            Block 2 · Dynamic Roadmap
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            What&apos;s next?
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Interactive dependency graph calibrated for {graph.northStarRole}. Milestones unlock
            when prerequisite skills reach 65%+ through learning and verified project work.
          </p>
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap shrink-0 space-y-1 sm:text-right">
          <div>
            <span>
              {completedCount}/{graph.roadmap.length} milestones ({progressPct}%)
            </span>
            <span aria-hidden="true"> · </span>
            <span>~{totalWeeksRemaining} wks left</span>
          </div>
          <div className="w-40 h-1.5 bg-slate-200 dark:bg-[#0D1426] rounded-full overflow-hidden sm:ml-auto">
            <div
              className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </header>

      {/* Interactive Dependency Graph Canvas */}
      <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Dependency Skill Graph
            </h3>
            <ScoreExplainerPopover
              compact
              title="How Milestones Unlock"
              summary="Each milestone requires every prerequisite skill to reach 65%+ and upstream phases to be completed."
              improvementNote="Concept quizzes alone lift skills partway (~45–60%). Verifying a related Build project confirms applied mastery and unlocks the milestone."
            />
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#0D1426] rounded-lg">
            {(
              [
                ['all', 'All'],
                ['active', 'Active Sprint'],
                ['completed', 'Completed'],
                ['locked', 'Locked'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === val
                    ? 'bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Visual Node Flow (3-tier dependency layout with directional connectors) */}
        <p className="md:hidden text-[11px] text-slate-500 dark:text-slate-400">
          Swipe horizontally to view all 3 phases →
        </p>
        <div
          tabIndex={0}
          aria-label="Dependency Skill Graph phases"
          className="relative overflow-x-auto pb-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-lg"
        >
          <div className="min-w-[660px] grid grid-cols-11 gap-2 items-center">
            {/* Column 1: Phase 1 Foundation */}
            <div className="col-span-3 space-y-4">
              {col1.map((step) => (
                <NodeCard
                  key={step.id}
                  step={step}
                  dimmed={!matchesFilter(step.status)}
                  selected={selectedStep?.id === step.id}
                  onSelect={() => setSelectedStepId(step.id)}
                />
              ))}
            </div>

            {/* Connector 1 -> 2 */}
            <div className="col-span-1 flex items-center justify-center text-slate-300 dark:text-slate-700" aria-hidden="true">
              <div className="w-full flex items-center">
                <div className="h-px flex-1 bg-slate-300 dark:bg-slate-700" />
                <ArrowRight className="w-4 h-4 -ml-1 text-slate-400 dark:text-slate-600" />
              </div>
            </div>

            {/* Column 2: Phase 2 & Parallel Track */}
            <div className="col-span-3 space-y-4">
              {col2.map((step) => (
                <NodeCard
                  key={step.id}
                  step={step}
                  dimmed={!matchesFilter(step.status)}
                  selected={selectedStep?.id === step.id}
                  onSelect={() => setSelectedStepId(step.id)}
                />
              ))}
            </div>

            {/* Connector 2 -> 3 */}
            <div className="col-span-1 flex items-center justify-center text-slate-300 dark:text-slate-700" aria-hidden="true">
              <div className="w-full flex items-center">
                <div className="h-px flex-1 bg-slate-300 dark:bg-slate-700" />
                <ArrowRight className="w-4 h-4 -ml-1 text-slate-400 dark:text-slate-600" />
              </div>
            </div>

            {/* Column 3: Phase 3 Advanced AI Systems */}
            <div className="col-span-3 space-y-4">
              {col3.map((step) => (
                <NodeCard
                  key={step.id}
                  step={step}
                  dimmed={!matchesFilter(step.status)}
                  selected={selectedStep?.id === step.id}
                  onSelect={() => setSelectedStepId(step.id)}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Selected Node Inspector */}
        {selectedStep && (
          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 grid md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-7 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{selectedStep.phase}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {selectedStep.estimatedWeeks} weeks
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    selectedStep.status === 'completed'
                      ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                      : selectedStep.status === 'active'
                        ? 'text-violet-700 dark:text-violet-400 font-medium'
                        : 'text-slate-500 dark:text-slate-400 font-medium'
                  }
                >
                  {selectedStep.status === 'completed'
                    ? 'Completed'
                    : selectedStep.status === 'active'
                      ? 'Active Sprint'
                      : 'Locked'}
                </span>
              </div>
              <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {selectedStep.title}
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {selectedStep.description}
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-300 pt-1">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  Target Deliverable:
                </span>{' '}
                {selectedStep.deliverable}
              </p>
            </div>

            <div className="md:col-span-5 space-y-3 md:border-l md:border-slate-200 dark:md:border-slate-800 md:pl-6">
              <div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Roadmap Threshold Progress (65%+ to clear)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Each milestone turns completed once all required skills reach 65%+ and upstream phases are cleared.
                </p>
              </div>
              <div className="space-y-2.5">
                {selectedStep.requiredSkillIds.map((id) => {
                  const sk = graph.skills.find((s) => s.id === id);
                  if (!sk) return null;
                  const met = sk.level >= 65;
                  return (
                    <div key={id} className="space-y-1">
                      <div className="flex justify-between items-center gap-2 text-xs">
                        <span className="text-slate-800 dark:text-slate-200 font-medium truncate">
                          {sk.name}{' '}
                          <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                            ({sk.verified ? 'Verified' : 'Concept/Applied'})
                          </span>
                        </span>
                        <span
                          className={`font-mono tabular-nums font-semibold shrink-0 ${
                            met
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {sk.level}% / 65%
                        </span>
                      </div>
                      <div className="h-1.5 bg-slate-100 dark:bg-[#0D1426] rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            met
                              ? 'bg-emerald-600 dark:bg-emerald-500'
                              : 'bg-violet-600 dark:bg-violet-500'
                          }`}
                          style={{ width: `${Math.min(100, sk.level)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedStep.status !== 'completed' && (
                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('learn')}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    Open Learn Modules
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('build')}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    Build Proof Project
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

interface NodeCardProps {
  step: CareerGraph['roadmap'][number];
  selected: boolean;
  dimmed?: boolean;
  onSelect: () => void;
}

const NodeCard: React.FC<NodeCardProps> = ({ step, selected, dimmed, onSelect }) => {
  const statusStyles =
    step.status === 'completed'
      ? 'border-emerald-300 dark:border-emerald-800/80 bg-emerald-50/50 dark:bg-emerald-950/30'
      : step.status === 'active'
        ? 'border-violet-400 dark:border-violet-500/70 bg-violet-50/50 dark:bg-violet-600/15'
        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1426]';

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`w-full text-left p-4 rounded-xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${statusStyles} ${
        selected
          ? 'ring-2 ring-violet-600 dark:ring-violet-400 ring-offset-1 dark:ring-offset-[#11182B]'
          : 'hover:border-slate-300 dark:hover:border-slate-700'
      } ${dimmed ? 'opacity-40' : 'opacity-100'}`}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          {step.phase}
        </span>
        {step.status === 'completed' ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
        ) : step.status === 'active' ? (
          <CircleDot className="w-4 h-4 text-violet-700 dark:text-violet-400 shrink-0" />
        ) : (
          <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
        )}
      </div>
      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
        {step.title}
      </p>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
        ~{step.estimatedWeeks} wks ·{' '}
        {step.status === 'completed'
          ? 'Completed'
          : step.status === 'active'
            ? 'Active Sprint'
            : 'Locked'}
      </p>
    </button>
  );
};
