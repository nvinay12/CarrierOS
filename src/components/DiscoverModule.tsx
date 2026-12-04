import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  ArrowUpRight,
  Plus,
  Pencil,
  Trash2,
  Search,
  X,
  Check,
  Target,
  Map,
  ChevronDown,
  ChevronUp,
  Award,
  CalendarClock,
  AlertTriangle,
  History,
} from 'lucide-react';
import type {
  CareerGraph,
  EvaluationAttemptRecord,
  InterviewRecord,
  ModuleId,
  SkillCategory,
  SkillNode,
} from '../types/careeros';
import { ScoreExplainerPopover } from './ui/ScoreExplainerPopover';
import { EvaluationHistoryList } from './ui/EvaluationHistoryList';
import {
  PROVENANCE_DESCRIPTIONS,
  computeRoleReadinessExplanation,
  getSkillEvidenceBreakdown,
  getSkillProvenanceLabel,
  previewLearnSkillImpact,
  type ScoreProvenanceLabel,
} from '../utils/scoring';

interface DiscoverModuleProps {
  graph: CareerGraph;
  northStarReadiness: number;
  interviewHistory: Record<string, InterviewRecord[]>;
  computeMatchScore: (requiredIds: string[]) => number;
  onSelectNorthStar: (role: string) => void;
  onAddSkill: (skill: SkillNode) => void;
  onUpdateSkill: (skillId: string, updates: Partial<SkillNode>) => void;
  onDeleteSkill: (skillId: string) => void;
  onOpenSettings: () => void;
  onNavigate: (module: ModuleId) => void;
}

const CATEGORIES: SkillCategory[] = ['Backend', 'AI/ML', 'Frontend', 'Core CS'];

export const DiscoverModule: React.FC<DiscoverModuleProps> = ({
  graph,
  northStarReadiness,
  interviewHistory,
  computeMatchScore,
  onSelectNorthStar,
  onAddSkill,
  onUpdateSkill,
  onDeleteSkill,
  onNavigate,
}) => {
  const [showRoleBenchmark, setShowRoleBenchmark] = useState(false);
  const [showSkillEditor, setShowSkillEditor] = useState(graph.skills.length === 0);

  const [skillQuery, setSkillQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | SkillCategory>('All');
  const [sortBy, setSortBy] = useState<'priority' | 'lowest' | 'highest'>('priority');

  const [showAddSkill, setShowAddSkill] = useState(false);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState<SkillCategory>('Backend');
  const [newSkillLevel, setNewSkillLevel] = useState(40);
  const [addError, setAddError] = useState<string | null>(null);

  const [editingSkillId, setEditingSkillId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editLevel, setEditLevel] = useState(50);
  const [editCategory, setEditCategory] = useState<SkillCategory>('Backend');
  const [editVerified, setEditVerified] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [skillHistoryOpen, setSkillHistoryOpen] = useState<Record<string, boolean>>({});

  const provenanceBadgeClass = (label: ScoreProvenanceLabel) => {
    switch (label) {
      case 'Repository-verified':
        return 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/80 text-emerald-800 dark:text-emerald-300';
      case 'Manually reviewed':
        return 'bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800/80 text-teal-800 dark:text-teal-300';
      case 'Quiz-based':
        return 'bg-violet-50 dark:bg-violet-950/60 border-violet-200 dark:border-violet-800/80 text-violet-800 dark:text-violet-300';
      case 'AI-estimated':
        return 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800/80 text-sky-800 dark:text-sky-300';
      default:
        return 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300';
    }
  };

  const getAttemptsForSkill = (skillId: string): EvaluationAttemptRecord[] =>
    [...(graph.evaluationHistory ?? [])]
      .filter(
        (att) => att.affectedSkillIds.includes(skillId) || att.targetSkill === skillId
      )
      .sort((a, b) => b.attemptNumber - a.attemptNumber);

  const activeSimulation =
    graph.roleSimulations.find((r) => r.role === graph.northStarRole) ??
    graph.roleSimulations[0];

  const readinessExplanation = useMemo(
    () => computeRoleReadinessExplanation(graph, northStarReadiness),
    [graph, northStarReadiness]
  );

  const computeRoleFit = (prioritySkillIds: string[]) => {
    const total = prioritySkillIds.reduce((sum, id) => {
      const sk = graph.skills.find((s) => s.id === id);
      return sum + (sk ? sk.level : 0);
    }, 0);
    return Math.round(total / Math.max(1, prioritySkillIds.length));
  };

  // Top three skill gaps for active Target Role
  const topThreeGaps = useMemo(() => {
    const priorityIds = activeSimulation?.prioritySkillIds ?? [];
    const mapped = priorityIds.map((id) => {
      const found = graph.skills.find((s) => s.id === id);
      if (found) return found;
      return {
        id,
        name: id.toUpperCase(),
        category: 'Backend' as SkillCategory,
        level: 0,
        verified: false,
      };
    });
    return mapped
      .filter((s) => s.level < 65 || !s.verified)
      .sort((a, b) => a.level - b.level)
      .slice(0, 3);
  }, [activeSimulation, graph.skills]);

  // One visually dominant "Recommended next action" with clear measurable outcome
  const recommendedAction = useMemo(() => {
    if (graph.skills.length === 0) {
      return {
        kicker: 'Start Your Career Graph',
        headline: 'Add your first core skills',
        impact: `Track 2–3 skills for ${graph.northStarRole} so CareerOS can calculate your real readiness and surface targeted modules.`,
        ctaLabel: 'Add First Skill',
        onClick: () => setShowSkillEditor(true),
      };
    }

    const weakestGap = topThreeGaps[0];
    if (weakestGap) {
      const matchingModule = graph.learningModules.find(
        (m) => !m.completed && m.targetSkillId === weakestGap.id
      );
      if (matchingModule) {
        const preview = previewLearnSkillImpact(
          graph.skills.find((s) => s.id === weakestGap.id),
          matchingModule
        );
        return {
          kicker: 'Recommended Next Action',
          headline: `Start ${weakestGap.name} module`,
          impact: `Passing "${matchingModule.title}" (${matchingModule.duration}) may raise ${weakestGap.name} from ${preview.before}% to approximately ${preview.after}% (Concept Knowledge). A verified project in Build is required to reach the ${preview.milestoneThreshold}% milestone.`,
          ctaLabel: `Start ${weakestGap.name.split('&')[0].trim()} module`,
          onClick: () => onNavigate('learn'),
        };
      }

      const unverifiedProject = graph.projects.find(
        (p) => !p.verified && p.skillIds.includes(weakestGap.id)
      );
      if (unverifiedProject) {
        return {
          kicker: 'Recommended Next Action',
          headline: `Verify "${unverifiedProject.title}" to prove ${weakestGap.name}`,
          impact: `You already covered concepts for ${weakestGap.name}. Submitting repository proof converts Concept Knowledge into Verified Experience (+20% boost) toward your next milestone.`,
          ctaLabel: 'Open Build & Showcase',
          onClick: () => onNavigate('build'),
        };
      }
    }

    const nextProj = graph.projects.find((p) => !p.verified);
    if (nextProj) {
      return {
        kicker: 'Recommended Next Action',
        headline: `Verify "${nextProj.title}" in Build`,
        impact:
          'Completing an architecture review adds verified proof-of-work bullets to your ATS resume and confirms real-world applied readiness.',
        ctaLabel: 'Review Project in Build',
        onClick: () => onNavigate('build'),
      };
    }

    return {
      kicker: 'Recommended Next Action',
      headline: `Prepare application & mock interview for ${graph.northStarRole}`,
      impact:
        'Review matched roles, refine your cover note, and practice an architectural mock interview before opening external applications.',
      ctaLabel: 'Review Target Jobs',
      onClick: () => onNavigate('jobs'),
    };
  }, [graph.skills, graph.learningModules, graph.projects, graph.northStarRole, topThreeGaps, onNavigate]);

  // Next active roadmap milestone
  const milestoneSummary = useMemo(() => {
    const completed = graph.roadmap.filter((r) => r.status === 'completed').length;
    const total = Math.max(1, graph.roadmap.length);
    const active =
      graph.roadmap.find((r) => r.status === 'active') ??
      graph.roadmap.find((r) => r.status === 'locked') ??
      graph.roadmap[graph.roadmap.length - 1];

    const reqSkills = (active?.requiredSkillIds ?? [])
      .map((id) => graph.skills.find((s) => s.id === id))
      .filter((s): s is SkillNode => Boolean(s));

    const activeProgress =
      reqSkills.length > 0
        ? Math.round(
            reqSkills.reduce((acc, s) => acc + Math.min(100, (s.level / 65) * 100), 0) /
              reqSkills.length
          )
        : Math.round((completed / total) * 100);

    return {
      completed,
      total: graph.roadmap.length,
      active,
      activeProgress,
      reqSkills,
    };
  }, [graph.roadmap, graph.skills]);

  // Recent evidence (passed modules, verified projects, mock interviews)
  const recentEvidence = useMemo(() => {
    const items: { id: string; title: string; detail: string; module: ModuleId }[] = [];

    graph.projects
      .filter((p) => p.verified)
      .slice(0, 2)
      .forEach((p) =>
        items.push({
          id: `ev-proj-${p.id}`,
          title: `Verified Project: ${p.title}`,
          detail:
            p.bulletApproved === false
              ? 'Architecture reviewed · Resume bullet awaiting your review'
              : 'Verified Experience · Synced to Pro Identity resume',
          module: 'build',
        })
      );

    graph.learningModules
      .filter((m) => m.completed)
      .slice(0, 2)
      .forEach((m) =>
        items.push({
          id: `ev-learn-${m.id}`,
          title: `Passed Module: ${m.title}`,
          detail: `Concept Knowledge recorded (${m.targetSkillId.toUpperCase()})`,
          module: 'learn',
        })
      );

    Object.values(interviewHistory)
      .flat()
      .slice(0, 2)
      .forEach((rec) =>
        items.push({
          id: `ev-int-${rec.id}`,
          title: `Mock Interview Attempt (${rec.evaluation.score}/100)`,
          detail: rec.evaluatedAt,
          module: 'jobs',
        })
      );

    return items.slice(0, 4);
  }, [graph.projects, graph.learningModules, interviewHistory]);

  // Upcoming opportunities and top roles
  const upcomingItems = useMemo(() => {
    const oppItems = graph.opportunities.slice(0, 2).map((o) => ({
      id: o.id,
      title: o.title,
      meta: `${o.type} · ${o.deadline}`,
      isSample: Boolean(o.isSample),
      score: computeMatchScore(o.requiredSkills),
      scoreLabel: 'Graph Fit',
      module: 'opportunities' as ModuleId,
      explainer:
        'Graph Fit averages your current skill levels across the required skills for this opportunity.',
    }));
    const jobItems = [...graph.jobs]
      .sort((a, b) => computeMatchScore(b.requiredSkillIds) - computeMatchScore(a.requiredSkillIds))
      .slice(0, 2)
      .map((j) => ({
        id: j.id,
        title: `${j.company} — ${j.role}`,
        meta: `${j.workMode ?? 'Hybrid'} · ${j.deadline ?? 'Rolling'}`,
        isSample: Boolean(j.isSample),
        score: computeMatchScore(j.requiredSkillIds),
        scoreLabel: 'Job Match',
        module: 'jobs' as ModuleId,
        explainer:
          'Job Match averages your tracked proficiency on the skills extracted from this job description.',
      }));

    return [...jobItems, ...oppItems].slice(0, 3);
  }, [graph.opportunities, graph.jobs, computeMatchScore]);

  const filteredSkills = useMemo(() => {
    const prioritySet = new Set(activeSimulation?.prioritySkillIds ?? []);
    return [...graph.skills]
      .filter((s) => {
        if (categoryFilter !== 'All' && s.category !== categoryFilter) return false;
        if (skillQuery.trim()) {
          return s.name.toLowerCase().includes(skillQuery.trim().toLowerCase());
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'lowest') return a.level - b.level;
        if (sortBy === 'highest') return b.level - a.level;
        const aPri = prioritySet.has(a.id) ? 1 : 0;
        const bPri = prioritySet.has(b.id) ? 1 : 0;
        if (aPri !== bPri) return bPri - aPri;
        return a.level - b.level;
      });
  }, [graph.skills, categoryFilter, skillQuery, sortBy, activeSimulation]);

  const handleCreateSkill = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSkillName.trim();
    if (!trimmed) {
      setAddError('Enter a skill name (e.g., Kubernetes & Helm).');
      return;
    }
    const exists = graph.skills.some(
      (s) => s.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      setAddError('That skill is already in your Live Skill Vector.');
      return;
    }

    const id =
      trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `skill-${Date.now()}`;

    const level = Math.max(0, Math.min(100, Number(newSkillLevel) || 0));
    onAddSkill({
      id: graph.skills.some((s) => s.id === id) ? `${id}-${Date.now()}` : id,
      name: trimmed,
      category: newSkillCategory,
      level,
      verified: false, // Added skills start as Applied Evidence until backed by verified proof
      conceptScore: Math.round(level * 0.7),
      appliedScore: level,
      verifiedScore: 0,
      scoreSource: 'self_reported',
      custom: true,
    });

    setNewSkillName('');
    setNewSkillLevel(40);
    setAddError(null);
    setShowAddSkill(false);
  };

  const startEditSkill = (sk: SkillNode) => {
    setEditingSkillId(sk.id);
    setEditName(sk.name);
    setEditLevel(sk.level);
    setEditCategory(sk.category);
    setEditVerified(sk.verified);
    setEditError(null);
  };

  const saveEditSkill = (skillId: string) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      setEditError('Skill name cannot be empty.');
      return;
    }
    const duplicate = graph.skills.some(
      (s) => s.id !== skillId && s.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      setEditError('Another skill already uses this name.');
      return;
    }
    const level = Math.max(0, Math.min(100, Number(editLevel) || 0));
    onUpdateSkill(skillId, {
      name: trimmed,
      category: editCategory,
      level,
      appliedScore: level,
      verified: editVerified,
    });
    setEditingSkillId(null);
    setEditError(null);
  };

  const readinessBarColor =
    northStarReadiness >= 70
      ? 'bg-emerald-600 dark:bg-emerald-500'
      : northStarReadiness >= 50
        ? 'bg-violet-600 dark:bg-violet-500'
        : 'bg-amber-600 dark:bg-amber-500';

  return (
    <section className="max-w-5xl space-y-6">
      {/* 1. Target Role & Overall Readiness */}
      <header className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            Target Role · {graph.studentName}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              {graph.northStarRole}
            </h2>
            <select
              aria-label="Switch target role"
              value={graph.northStarRole}
              onChange={(e) => onSelectNorthStar(e.target.value)}
              className="min-h-[34px] px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1426] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500"
            >
              {graph.roleSimulations.map((sim) => (
                <option key={sim.role} value={sim.role}>
                  {sim.role} ({computeRoleFit(sim.prioritySkillIds)}% fit)
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            {activeSimulation?.summary}
          </p>
        </div>

        <div className="md:w-72 shrink-0 pt-3 md:pt-0 border-t md:border-t-0 md:border-l border-slate-100 dark:border-slate-800 md:pl-6 space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Overall Role Readiness
            </span>
            <span className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
              {northStarReadiness}%
            </span>
          </div>
          <div className="h-2 w-full bg-slate-100 dark:bg-[#0D1426] rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${readinessBarColor}`}
              style={{ width: `${northStarReadiness}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            Average score of your core target-role skills ({graph.skills.filter((s) => s.verified).length}/{graph.skills.length} verified).
          </p>
          <div className="flex items-center justify-end">
            <ScoreExplainerPopover
              align="right"
              title="How Overall Role Readiness Works"
              summary={readinessExplanation.formula}
              improvementNote={readinessExplanation.nextImprovementTip}
              bullets={[
                'Concept Knowledge (Learn): builds conceptual understanding up to ~45–60%.',
                'Applied Experience: hands-on practice & self-calibrated proficiency.',
                'Verified Experience (Build): repository-verified proof unlocking 65%+ milestones.',
              ]}
            />
          </div>
        </div>
      </header>

      {/* 2. Dominant Focal Card: One Primary "Recommended next action" */}
      <article className="bg-white dark:bg-[#11182B] border border-violet-400/70 dark:border-violet-500/50 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-start gap-4 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-violet-600/15 dark:bg-violet-600/25 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
              {recommendedAction.kicker}
            </p>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug text-balance">
              {recommendedAction.headline}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {recommendedAction.impact}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={recommendedAction.onClick}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        >
          {recommendedAction.ctaLabel}
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </article>

      {/* 3. Top Three Skill Gaps + 4. Progress Toward Next Milestone */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
        {/* Top Three Skill Gaps */}
        <article className="md:col-span-7 bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Top Skill Gaps for {graph.northStarRole}
                </h3>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Target: 65%+ &amp; verified
              </span>
            </div>

            {graph.skills.length === 0 ? (
              <div className="py-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <p>No skills logged yet. Add your existing skills below so CareerOS can highlight priority gaps.</p>
                <button
                  type="button"
                  onClick={() => {
                    setShowSkillEditor(true);
                    setShowAddSkill(true);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-400 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add your first skill
                </button>
              </div>
            ) : topThreeGaps.length === 0 ? (
              <p className="py-3 text-xs text-emerald-700 dark:text-emerald-400">
                All core skills for {graph.northStarRole} are at 65%+ with verified evidence.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {topThreeGaps.map((sk) => {
                  const breakdown = getSkillEvidenceBreakdown(sk, graph);
                  const provenance = getSkillProvenanceLabel(sk, graph);
                  const matchingMod = graph.learningModules.find(
                    (m) => m.targetSkillId === sk.id && !m.completed
                  );
                  const impact = matchingMod
                    ? previewLearnSkillImpact(sk, matchingMod)
                    : null;

                  return (
                    <li key={sk.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {sk.name}
                          </span>
                          <span
                            title={PROVENANCE_DESCRIPTIONS[provenance]}
                            className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium ${provenanceBadgeClass(provenance)}`}
                          >
                            {provenance}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                            Skill {sk.level}%
                          </span>
                          <ScoreExplainerPopover
                            compact
                            align="right"
                            label={`How ${sk.name} score works`}
                            title={`${sk.name} Score (${provenance})`}
                            summary="Skill Score blends Concept Knowledge (quizzes), Applied Experience (practice), and Verified Experience (repo test runs)."
                            evidenceBreakdown={breakdown}
                            improvementNote={
                              impact && matchingMod
                                ? `Passing "${matchingMod.title}" may raise ${sk.name} from ${impact.before}% to ~${impact.after}%. A verified project in Build is required to reach the 65% milestone.`
                                : 'Verify a project in Build & Showcase linked to this skill to reach Verified Experience (65%+).'
                            }
                          />
                        </div>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 dark:bg-[#0D1426] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-600 dark:bg-amber-500 transition-all duration-300"
                          style={{ width: `${Math.min(100, sk.level)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        Concept {breakdown.conceptKnowledge}% · Applied Experience {breakdown.appliedEvidence}% · Verified {breakdown.verifiedExperience}%
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('learn')}
              className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-400 hover:underline"
            >
              Study gaps in Learn
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowSkillEditor((prev) => !prev)}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            >
              {showSkillEditor ? 'Hide Skill Vector' : `Manage all skills (${graph.skills.length})`}
            </button>
          </div>
        </article>

        {/* Progress Toward Next Milestone */}
        <article className="md:col-span-5 bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Map className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Next Milestone Progress
                </h3>
              </div>
              <span className="font-mono tabular-nums text-xs font-semibold text-slate-700 dark:text-slate-200">
                {milestoneSummary.completed}/{milestoneSummary.total} cleared
              </span>
            </div>

            {milestoneSummary.active && (
              <>
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {milestoneSummary.active.phase} · ~{milestoneSummary.active.estimatedWeeks} wks
                  </p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {milestoneSummary.active.title}
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Roadmap Threshold Progress (65%+ target)</span>
                    <span className="font-mono tabular-nums font-semibold text-violet-700 dark:text-violet-400">
                      {milestoneSummary.activeProgress}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 dark:bg-[#0D1426] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-violet-600 dark:bg-violet-500 transition-all duration-300"
                      style={{ width: `${milestoneSummary.activeProgress}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    Measures how close this milestone&apos;s prerequisite skills are to the 65% unlock benchmark.
                  </p>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Deliverable: {milestoneSummary.active.deliverable}
                </p>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('roadmap')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline self-start pt-2 border-t border-slate-100 dark:border-slate-800 w-full"
          >
            Inspect Dependency Roadmap
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </article>
      </div>

      {/* 5. Recent Evidence & Upcoming Opportunities */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        <article className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Recent Evidence
                </h3>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Proof &amp; Checks
              </span>
            </div>

            {recentEvidence.length === 0 ? (
              <div className="py-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <p>
                  No verified evidence logged yet. Pass a Concept Check in Learn or submit a project repository in Build to build trustworthy resume proof.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('learn')}
                    className="font-semibold text-violet-700 dark:text-violet-400 hover:underline"
                  >
                    Open Learn
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('build')}
                    className="font-semibold text-violet-700 dark:text-violet-400 hover:underline"
                  >
                    Open Build
                  </button>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {recentEvidence.map((item) => (
                  <li key={item.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.detail}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.module)}
                      className="text-[11px] font-medium text-violet-700 dark:text-violet-400 hover:underline shrink-0"
                    >
                      Open
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('identity')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline self-start"
          >
            Preview ATS Resume in Pro Identity
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </article>

        <article className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Upcoming Opportunities &amp; Roles
                </h3>
              </div>
            </div>

            {upcomingItems.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                No tracked jobs or opportunities yet. Add a role in Jobs to analyze fit.
              </p>
            ) : (
              <>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Job Match &amp; Graph Fit average your proficiency across each role&apos;s required skills.
                </p>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {upcomingItems.map((item) => (
                    <li
                      key={item.id}
                      className={`py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 ${
                        item.isSample ? 'px-2 -mx-2 rounded-lg bg-amber-50/40 dark:bg-amber-950/15' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {item.isSample && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700/70 text-[10px] font-semibold text-amber-900 dark:text-amber-300 shrink-0">
                              Sample
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => onNavigate(item.module)}
                            className="font-medium text-slate-900 dark:text-slate-100 hover:text-violet-700 dark:hover:text-violet-300 truncate block text-left"
                          >
                            {item.title}
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.meta}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="font-mono tabular-nums font-semibold text-violet-700 dark:text-violet-400">
                          {item.score}%
                        </span>
                        <ScoreExplainerPopover
                          compact
                          align="right"
                          label={`How ${item.scoreLabel} works`}
                          title={`${item.scoreLabel}: ${item.score}%`}
                          summary={item.explainer}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-400 hover:underline"
            >
              Review Jobs
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('opportunities')}
              className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-400 hover:underline"
            >
              Explore Opportunities
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </article>
      </div>

      {/* Quieter Secondary Disclosures Below the Fold */}
      <div className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowSkillEditor((prev) => !prev)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800/80 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
          >
            {showSkillEditor ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            Live Skill Vector ({graph.skills.length})
          </button>

          <button
            type="button"
            onClick={() => setShowRoleBenchmark((prev) => !prev)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800/80 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
          >
            <Compass className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
            {showRoleBenchmark ? 'Hide Role Benchmarks' : 'Explore Target Roles & Market Benchmarks'}
          </button>
        </div>

        {/* Target Career Role Selector & Benchmark Inspector */}
        {showRoleBenchmark && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {graph.roleSimulations.map((sim) => {
                const selected = graph.northStarRole === sim.role;
                const fit = computeRoleFit(sim.prioritySkillIds);

                return (
                  <button
                    key={sim.role}
                    type="button"
                    onClick={() => onSelectNorthStar(sim.role)}
                    aria-pressed={selected}
                    className={`text-left p-5 rounded-xl border transition-colors ${
                      selected
                        ? 'border-violet-600 dark:border-violet-500 bg-violet-50/70 dark:bg-violet-600/15'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {sim.marketDemand}
                      </span>
                      <span className="text-xs font-mono tabular-nums font-semibold text-violet-700 dark:text-violet-300">
                        {fit}% fit
                      </span>
                    </div>
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {sim.role}
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                      {sim.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            {activeSimulation && (
              <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Compensation Benchmark</p>
                  <p className="font-medium text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                    {activeSimulation.salaryRange}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Entry Barrier</p>
                  <p className="font-medium text-slate-900 dark:text-slate-100 mt-1">
                    {activeSimulation.entryBarrier}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Day-in-the-Life Focus</p>
                  <p className="text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                    {activeSimulation.dayInLife}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Live Skill Vector Full Editor */}
        {showSkillEditor && (
          <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                  Live Skill Vector &amp; Evaluation History
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Every Skill Score shows its provenance badge and splits Concept Knowledge, Applied Experience, and Verified Experience. Click Evaluation History on any skill to inspect repository runs and preserved audit logs.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAddSkill((prev) => !prev)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Skill
              </button>
            </div>

            {showAddSkill && (
              <form
                onSubmit={handleCreateSkill}
                noValidate
                className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-700 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Add Skill to Career Graph
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddSkill(false);
                      setAddError(null);
                    }}
                    aria-label="Cancel add skill"
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="new-skill-name" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Skill Name
                    </label>
                    <input
                      id="new-skill-name"
                      type="text"
                      value={newSkillName}
                      onChange={(e) => {
                        setNewSkillName(e.target.value);
                        if (addError) setAddError(null);
                      }}
                      placeholder="e.g. Kubernetes & Helm"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="new-skill-cat" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Category
                    </label>
                    <select
                      id="new-skill-cat"
                      value={newSkillCategory}
                      onChange={(e) => setNewSkillCategory(e.target.value as SkillCategory)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <label htmlFor="new-skill-level" className="font-medium text-slate-700 dark:text-slate-300">
                        Applied Comfort Level
                      </label>
                      <span className="font-mono tabular-nums font-semibold text-violet-700 dark:text-violet-400">
                        {newSkillLevel}%
                      </span>
                    </div>
                    <input
                      id="new-skill-level"
                      type="range"
                      min={0}
                      max={100}
                      value={newSkillLevel}
                      onChange={(e) => setNewSkillLevel(Number(e.target.value))}
                      className="w-full accent-violet-600 mt-1.5"
                    />
                  </div>
                </div>

                {addError && (
                  <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-medium">
                    {addError}
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="min-h-[38px] px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors"
                  >
                    Add Skill
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddSkill(false);
                      setAddError(null);
                    }}
                    className="min-h-[38px] px-3 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#0D1426] rounded-lg">
                {(['All', ...CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      categoryFilter === cat
                        ? 'bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-44 min-w-[140px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={skillQuery}
                    onChange={(e) => setSkillQuery(e.target.value)}
                    placeholder="Search skills..."
                    aria-label="Search skills"
                    className="w-full min-h-[36px] pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                </div>

                <select
                  aria-label="Sort skills"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'priority' | 'lowest' | 'highest')}
                  className="min-h-[36px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500"
                >
                  <option value="priority">Sort: Target Role Priority</option>
                  <option value="lowest">Sort: Weakest First</option>
                  <option value="highest">Sort: Strongest First</option>
                </select>
              </div>
            </div>

            {graph.skills.length === 0 ? (
              <div className="py-8 text-center space-y-3 border-t border-slate-100 dark:border-slate-800">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Your Skill Vector is empty
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Add skills you already practice (e.g. Python, SQL, React) to unlock personalized learning gaps and job match scores.
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddSkill(true)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Your First Skill
                </button>
              </div>
            ) : filteredSkills.length === 0 ? (
              <div className="py-8 text-center space-y-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  No skills match your search or category filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter('All');
                    setSkillQuery('');
                  }}
                  className="text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
                >
                  Reset skill filters
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSkills.map((skill) => {
                  const isPriority = activeSimulation?.prioritySkillIds.includes(skill.id);
                  const isEditing = editingSkillId === skill.id;
                  const breakdown = getSkillEvidenceBreakdown(skill, graph);
                  const provenance = getSkillProvenanceLabel(skill, graph);
                  const skillAttempts = getAttemptsForSkill(skill.id);
                  const historyOpen = Boolean(skillHistoryOpen[skill.id]);

                  if (isEditing) {
                    return (
                      <div key={skill.id} className="py-4 space-y-3">
                        <div className="grid sm:grid-cols-3 gap-3 items-end">
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                              Skill Name
                            </label>
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => {
                                setEditName(e.target.value);
                                if (editError) setEditError(null);
                              }}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                              Category
                            </label>
                            <select
                              value={editCategory}
                              onChange={(e) => setEditCategory(e.target.value as SkillCategory)}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                            >
                              {CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-slate-600 dark:text-slate-400">Proficiency</span>
                              <span className="font-mono tabular-nums font-semibold">{editLevel}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={editLevel}
                              onChange={(e) => setEditLevel(Number(e.target.value))}
                              className="w-full accent-violet-600"
                            />
                          </div>
                        </div>

                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editVerified}
                            onChange={(e) => setEditVerified(e.target.checked)}
                            className="accent-violet-600"
                          />
                          <span>Verified Experience backed by project proof</span>
                        </label>

                        {editError && (
                          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                            {editError}
                          </p>
                        )}

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => saveEditSkill(skill.id)}
                            className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSkillId(null)}
                            className="min-h-[36px] px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={skill.id} className="py-3.5 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3">
                        <div className="sm:col-span-4 space-y-1 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium text-sm text-slate-900 dark:text-slate-100 truncate">
                              {skill.name}
                            </span>
                            {skill.verified && (
                              <CheckCircle2
                                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                                aria-label="Verified experience"
                              />
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              title={PROVENANCE_DESCRIPTIONS[provenance]}
                              className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium ${provenanceBadgeClass(provenance)}`}
                            >
                              {provenance}
                            </span>
                          </div>
                        </div>

                        <div className="sm:col-span-4 text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
                          <div>
                            <span>{skill.category}</span>
                            {isPriority && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="text-violet-700 dark:text-violet-400 font-medium">
                                  Core target
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-[11px] font-mono tabular-nums">
                            Concept Knowledge {breakdown.conceptKnowledge}% · Applied Experience {breakdown.appliedEvidence}% · Verified {breakdown.verifiedExperience}%
                          </p>
                          {(skill.bestVerifiedScore !== undefined || skill.lastEvaluatedCommit) && (
                            <p className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                              {skill.bestVerifiedScore !== undefined ? `Best verified ${skill.bestVerifiedScore}%` : ''}
                              {skill.bestVerifiedScore !== undefined && skill.lastEvaluatedCommit ? ' · ' : ''}
                              {skill.lastEvaluatedCommit ? `Commit ${skill.lastEvaluatedCommit}` : ''}
                            </p>
                          )}
                        </div>

                        <div className="sm:col-span-2">
                          <div className="h-2 w-full bg-slate-100 dark:bg-[#0D1426] rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                skill.level >= 70
                                  ? 'bg-emerald-600 dark:bg-emerald-500'
                                  : skill.level >= 45
                                    ? 'bg-violet-600 dark:bg-violet-500'
                                    : 'bg-amber-600 dark:bg-amber-500'
                              }`}
                              style={{ width: `${skill.level}%` }}
                            />
                          </div>
                        </div>

                        <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                          <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                            {skill.level}%
                          </span>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setSkillHistoryOpen((prev) => ({
                                  ...prev,
                                  [skill.id]: !prev[skill.id],
                                }))
                              }
                              aria-expanded={historyOpen}
                              aria-label={`Evaluation History for ${skill.name} (${skillAttempts.length})`}
                              title="View Evaluation History"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <History className="w-3 h-3 text-violet-600 dark:text-violet-400" />
                              <span className="font-mono tabular-nums">{skillAttempts.length}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditSkill(skill)}
                              aria-label={`Edit ${skill.name}`}
                              className="p-2 rounded-md text-slate-400 hover:text-violet-700 dark:hover:text-violet-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSkill(skill.id)}
                              aria-label={`Delete ${skill.name}`}
                              className="p-2 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {historyOpen && (
                        <div className="pt-2 pl-2 sm:pl-4 border-l-2 border-violet-300 dark:border-violet-700/70 space-y-2">
                          <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                            Evaluation History — {skill.name} ({skillAttempts.length} preserved{' '}
                            {skillAttempts.length === 1 ? 'attempt' : 'attempts'})
                          </p>
                          <EvaluationHistoryList attempts={skillAttempts} skillId={skill.id} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
