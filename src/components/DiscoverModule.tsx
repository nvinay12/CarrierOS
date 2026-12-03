import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  ArrowUpRight,
  Plus,
  Pencil,
  Trash2,
  Search,
  UserCog,
  X,
  Check,
  Target,
  Map,
  BookOpen,
  Briefcase,
  AlertTriangle,
} from 'lucide-react';
import type {
  CareerGraph,
  InterviewRecord,
  ModuleId,
  SkillCategory,
  SkillNode,
} from '../types/careeros';
import { Tooltip } from './ui/Tooltip';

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
  onOpenSettings,
  onNavigate,
}) => {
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

  const activeSimulation =
    graph.roleSimulations.find((r) => r.role === graph.northStarRole) ??
    graph.roleSimulations[0];

  const computeRoleFit = (prioritySkillIds: string[]) => {
    const total = prioritySkillIds.reduce((sum, id) => {
      const sk = graph.skills.find((s) => s.id === id);
      return sum + (sk ? sk.level : 0);
    }, 0);
    return Math.round(total / Math.max(1, prioritySkillIds.length));
  };

  // Priority skill gaps for active North Star
  const prioritySkills = useMemo(() => {
    return (activeSimulation?.prioritySkillIds ?? [])
      .map((id) => graph.skills.find((s) => s.id === id))
      .filter((s): s is SkillNode => Boolean(s))
      .sort((a, b) => a.level - b.level);
  }, [activeSimulation, graph.skills]);

  const topGaps = useMemo(
    () => prioritySkills.filter((s) => s.level < 65),
    [prioritySkills]
  );

  // Recommended Next Action for 5-second clarity
  const priorityRecommendation = useMemo(() => {
    const weakestGap = topGaps[0];
    if (weakestGap) {
      const hasLearnMod = graph.learningModules.some(
        (m) => !m.completed && m.targetSkillId === weakestGap.id
      );
      return {
        headline: `Close your ${weakestGap.name} gap (${weakestGap.level}%)`,
        reason: `Pushing ${weakestGap.name} past 65% unlocks downstream ${graph.northStarRole} milestones and raises job match scores.`,
        ctaLabel: hasLearnMod
          ? `Boost ${weakestGap.name.split('&')[0].trim()} in Learn`
          : 'Inspect Roadmap & Gaps',
        targetModule: (hasLearnMod ? 'learn' : 'roadmap') as ModuleId,
      };
    }

    const unverifiedProj = graph.projects.find((p) => !p.verified);
    if (unverifiedProj) {
      return {
        headline: `Verify "${unverifiedProj.title}" in Build`,
        reason:
          'Your priority skills meet the 65% benchmark. Verifying a project injects metrics-ready bullets into your ATS resume.',
        ctaLabel: 'Verify Project in Build',
        targetModule: 'build' as ModuleId,
      };
    }

    return {
      headline: `Practice role interviews for ${graph.northStarRole}`,
      reason:
        'Your skills and projects are verified. Run AI mock interviews and submit tailored applications.',
      ctaLabel: 'Open Jobs & Interviews',
      targetModule: 'jobs' as ModuleId,
    };
  }, [topGaps, graph.learningModules, graph.projects, graph.northStarRole]);

  // Derived summaries for Roadmap, Learning/Build, Interviews, and Top Jobs
  const roadmapSummary = useMemo(() => {
    const completed = graph.roadmap.filter((r) => r.status === 'completed').length;
    const total = Math.max(1, graph.roadmap.length);
    const active = graph.roadmap.find((r) => r.status === 'active');
    const weeksLeft = graph.roadmap
      .filter((r) => r.status !== 'completed')
      .reduce((sum, r) => sum + r.estimatedWeeks, 0);
    return {
      completed,
      total: graph.roadmap.length,
      pct: Math.round((completed / total) * 100),
      activeTitle: active?.title ?? 'All milestones cleared',
      weeksLeft,
    };
  }, [graph.roadmap]);

  const buildLearnSummary = useMemo(() => {
    const learnDone = graph.learningModules.filter((m) => m.completed).length;
    const projDone = graph.projects.filter((p) => p.verified).length;
    return {
      learnDone,
      learnTotal: graph.learningModules.length,
      projDone,
      projTotal: graph.projects.length,
    };
  }, [graph.learningModules, graph.projects]);

  const interviewSummary = useMemo(() => {
    const allRecords = Object.values(interviewHistory).flat();
    const latest = allRecords[0];
    return {
      count: allRecords.length,
      latestScore: latest?.evaluation.score ?? null,
    };
  }, [interviewHistory]);

  const topJobs = useMemo(() => {
    return [...graph.jobs]
      .map((job) => ({ job, match: computeMatchScore(job.requiredSkillIds) }))
      .sort((a, b) => b.match - a.match)
      .slice(0, 2);
  }, [graph.jobs, computeMatchScore]);

  const verifiedSkillCount = graph.skills.filter((s) => s.verified).length;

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

    onAddSkill({
      id: graph.skills.some((s) => s.id === id) ? `${id}-${Date.now()}` : id,
      name: trimmed,
      category: newSkillCategory,
      level: Math.max(0, Math.min(100, Number(newSkillLevel) || 0)),
      verified: newSkillLevel >= 65,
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
    onUpdateSkill(skillId, {
      name: trimmed,
      category: editCategory,
      level: Math.max(0, Math.min(100, Number(editLevel) || 0)),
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
    <section className="max-w-5xl space-y-7">
      {/* 1. Welcome & Current Goal */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-medium text-violet-700 dark:text-violet-400">
              Block 1 · Discover
            </span>
            {graph.isSampleData && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-amber-700 dark:text-amber-400 font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded"
                >
                  Demo Data Active · Personalize Profile
                </button>
              </>
            )}
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            {graph.isSampleData
              ? `Welcome to CareerOS, ${graph.studentName.split(' ')[0]}`
              : `Welcome back, ${graph.studentName.split(' ')[0]}`}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Your current target role is{' '}
            <strong className="font-semibold text-slate-900 dark:text-white">
              {graph.northStarRole}
            </strong>
            . Diagnose missing skills, learn concepts, verify builds, and track placement readiness
            from one live Career Graph.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800/80 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        >
          <UserCog className="w-3.5 h-3.5" />
          Edit Profile
        </button>
      </header>

      {/* 2. Recommended Next Action + 3. Career Readiness Summary */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-7 bg-white dark:bg-[#11182B] border border-violet-300 dark:border-violet-500/40 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-violet-50 dark:bg-violet-600/20 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
              <Target className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
                Recommended Next Action
              </p>
              <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug text-balance">
                {priorityRecommendation.headline}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {priorityRecommendation.reason}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate(priorityRecommendation.targetModule)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#11182B]"
            >
              {priorityRecommendation.ctaLabel}
              <ArrowUpRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('roadmap')}
              className="min-h-[44px] inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              View Full Roadmap
            </button>
          </div>
        </div>

        <div className="md:col-span-5 bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Career Readiness
                </p>
                <Tooltip
                  align="right"
                  content="Average proficiency of the core skills prioritized for your selected Target Role."
                  label="How Career Readiness is calculated"
                />
              </div>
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
          </div>

          <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Active Target</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100 truncate">
                {graph.northStarRole}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Verified Skills</dt>
              <dd className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                {verifiedSkillCount} / {graph.skills.length}
              </dd>
            </div>
            <div className="pt-2 flex items-center justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Priority Gaps (&lt;65%)</dt>
              <dd
                className={`font-mono tabular-nums font-semibold ${
                  topGaps.length > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {topGaps.length} remaining
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* 4–8. Skill Gaps, Roadmap Progress, Learning & Projects, Interviews & Top Jobs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* 4. Skill-Gap Summary */}
        <article className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Skill-Gap Summary
                </h3>
              </div>
              <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                {topGaps.length} below 65%
              </span>
            </div>

            {topGaps.length === 0 ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 leading-relaxed">
                All core skills for {graph.northStarRole} meet or exceed the 65% milestone threshold.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {topGaps.slice(0, 3).map((sk) => (
                  <li key={sk.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-200 truncate">{sk.name}</span>
                    <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                      {sk.level}% / 65%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('learn')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline self-start"
          >
            Close gaps in Learn
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </article>

        {/* 5. Roadmap Progress */}
        <article className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Map className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Roadmap Progress
                </h3>
              </div>
              <span className="font-mono tabular-nums text-xs font-semibold text-slate-700 dark:text-slate-200">
                {roadmapSummary.completed}/{roadmapSummary.total} ({roadmapSummary.pct}%)
              </span>
            </div>

            <div className="h-1.5 w-full bg-slate-100 dark:bg-[#0D1426] rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                style={{ width: `${roadmapSummary.pct}%` }}
              />
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Active sprint:{' '}
              <strong className="font-medium text-slate-900 dark:text-slate-100">
                {roadmapSummary.activeTitle}
              </strong>{' '}
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                (~{roadmapSummary.weeksLeft} wks left)
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('roadmap')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline self-start"
          >
            Inspect Dependency Roadmap
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </article>

        {/* 6. Learning & Project Progress */}
        <article className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Learning &amp; Portfolio Builds
                </h3>
              </div>
            </div>

            <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="py-2 first:pt-0 flex items-center justify-between gap-2">
                <dt className="text-slate-600 dark:text-slate-300">Concept Defense Modules</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {buildLearnSummary.learnDone} / {buildLearnSummary.learnTotal} verified
                </dd>
              </div>
              <div className="pt-2 flex items-center justify-between gap-2">
                <dt className="text-slate-600 dark:text-slate-300">Verified Proof-of-Work Repos</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {buildLearnSummary.projDone} / {buildLearnSummary.projTotal} verified
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('learn')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline"
            >
              Open Learn
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('build')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline"
            >
              Verify Projects in Build
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </article>

        {/* 7 & 8. Interview Readiness & Recommended Jobs */}
        <article className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Interviews &amp; Recommended Jobs
                </h3>
              </div>
              <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                {interviewSummary.count} practiced
                {interviewSummary.latestScore !== null
                  ? ` · ${interviewSummary.latestScore}/100`
                  : ''}
              </span>
            </div>

            {topJobs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No target roles tracked yet. Add one in Jobs &amp; Internships.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {topJobs.map(({ job, match }) => (
                  <li key={job.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {job.company} · {job.role}
                      </p>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-semibold shrink-0 ${
                        match >= 75
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-violet-700 dark:text-violet-400'
                      }`}
                    >
                      {match}% match
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('jobs')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline self-start"
          >
            Practice Interviews &amp; Apply
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </article>
      </div>

      {/* Target Career Role Selector */}
      <div id="north-star-section" className="space-y-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Select Your Target Career Role
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switching your North Star recalibrates roadmap milestones, skill weights, and job fit scores.
          </p>
        </div>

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
                className={`text-left p-5 rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                  selected
                    ? 'border-violet-600 dark:border-violet-500 bg-violet-50/70 dark:bg-violet-600/15'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <Compass
                    className={`w-4 h-4 shrink-0 ${
                      selected
                        ? 'text-violet-700 dark:text-violet-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <span
                    className={`text-xs font-mono tabular-nums font-semibold ${
                      selected
                        ? 'text-violet-700 dark:text-violet-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {fit}% baseline fit
                  </span>
                </div>
                <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                  {sim.role}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                  {sim.summary}
                </p>
                <p
                  className={`text-xs font-medium mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 ${
                    selected
                      ? 'text-violet-700 dark:text-violet-300'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {selected ? 'Active Target Role' : 'Set as Target Role'}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Role Simulation Inspector */}
      {activeSimulation && (
        <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Role Benchmark</p>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {activeSimulation.role}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('roadmap')}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Inspect Calibrated Roadmap
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-6 text-sm">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Compensation Benchmark</p>
              <p className="font-medium text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {activeSimulation.salaryRange}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Market Demand</p>
              <p className="font-medium text-slate-900 dark:text-slate-100 mt-1">
                {activeSimulation.marketDemand}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Entry Barrier</p>
              <p className="font-medium text-slate-900 dark:text-slate-100 mt-1">
                {activeSimulation.entryBarrier}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">A Day in the Life</p>
            <p className="text-sm text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
              {activeSimulation.dayInLife}
            </p>
          </div>
        </div>
      )}

      {/* Live Skill Vector */}
      <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                Live Skill Vector
              </h3>
              <Tooltip
                content="Skills at 65%+ unlock dependent Roadmap milestones. Update levels manually or earn verified boosts in Learn and Build."
                label="How Live Skill Vector works"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Add, calibrate, or filter your technical strengths across the Career Graph
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => setShowAddSkill((prev) => !prev)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Skill
            </button>
            <button
              type="button"
              onClick={() => onNavigate('learn')}
              className="text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0"
            >
              Verify in Learn
            </button>
          </div>
        </div>

        {/* Add Skill Inline Form */}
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
                    Self-Assessed Level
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

        {/* Filter & Sort Controls */}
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

        {/* Skills List */}
        {filteredSkills.length === 0 ? (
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
              const statusLabel =
                skill.level >= 70
                  ? 'Strong'
                  : skill.level >= 45
                    ? 'Developing'
                    : 'Priority Gap';
              const statusTone =
                skill.level >= 70
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : skill.level >= 45
                    ? 'text-violet-700 dark:text-violet-400'
                    : 'text-amber-700 dark:text-amber-400';
              const barColor =
                skill.level >= 70
                  ? 'bg-emerald-600 dark:bg-emerald-500'
                  : skill.level >= 45
                    ? 'bg-violet-600 dark:bg-violet-500'
                    : 'bg-amber-600 dark:bg-amber-500';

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
                      <span>Mark as verified skill on Pro Identity resume</span>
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
                <div
                  key={skill.id}
                  className="py-3.5 grid grid-cols-1 sm:grid-cols-12 items-center gap-3"
                >
                  <div className="sm:col-span-4 flex items-center gap-2 min-w-0">
                    <span className="font-medium text-sm text-slate-900 dark:text-slate-100 truncate">
                      {skill.name}
                    </span>
                    {skill.verified && (
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                        aria-label="Verified skill"
                      />
                    )}
                  </div>

                  <div className="sm:col-span-3 text-xs text-slate-500 dark:text-slate-400">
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

                  <div className="sm:col-span-3 space-y-1">
                    <div className="h-2 w-full bg-slate-100 dark:bg-[#0D1426] rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${skill.level}%` }}
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                    <div className="text-left sm:text-right">
                      <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200 block">
                        {skill.level}%
                      </span>
                      <span className={`text-[11px] font-medium ${statusTone}`}>
                        {statusLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEditSkill(skill)}
                        aria-label={`Edit ${skill.name}`}
                        title="Edit skill level"
                        className="p-2 rounded-md text-slate-400 hover:text-violet-700 dark:hover:text-violet-400 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSkill(skill.id)}
                        aria-label={`Delete ${skill.name}`}
                        title="Delete skill"
                        className="p-2 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
