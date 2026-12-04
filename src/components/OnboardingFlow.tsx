import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  FolderGit2,
  Sparkles,
  Target,
  User,
} from 'lucide-react';
import type { CareerGraph, SkillCategory, SkillNode } from '../types/careeros';
import {
  DEFAULT_SKILLS_CATALOG,
  ROLE_SIMULATIONS,
  createPersonalCareerGraph,
} from '../data/initialGraph';

interface OnboardingFlowProps {
  onCompletePersonal: (graph: CareerGraph) => void;
  onUseSampleWorkspace: () => void;
}

const STEPS = [
  { id: 1, label: 'Student profile', icon: User },
  { id: 2, label: 'Target role', icon: Compass },
  { id: 3, label: 'Skills & evidence', icon: FolderGit2 },
  { id: 4, label: 'First action plan', icon: Target },
];

const CATEGORIES: SkillCategory[] = ['Backend', 'AI/ML', 'Frontend', 'Core CS'];

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  onCompletePersonal,
  onUseSampleWorkspace,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Profile
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [collegeYear, setCollegeYear] = useState('3rd Year B.Tech CSE');
  const [university, setUniversity] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [step1Errors, setStep1Errors] = useState<Record<string, string>>({});

  // Step 2: Target Role
  const [northStarRole, setNorthStarRole] = useState(ROLE_SIMULATIONS[0].role);

  // Step 3: Existing Skills & Evidence
  const [selectedSkills, setSelectedSkills] = useState<Record<string, number>>({
    python: 45,
    sql: 35,
  });
  const [customSkillName, setCustomSkillName] = useState('');
  const [customSkillCategory, setCustomSkillCategory] = useState<SkillCategory>('Backend');
  const [customSkillLevel, setCustomSkillLevel] = useState(40);
  const [customSkills, setCustomSkills] = useState<SkillNode[]>([]);
  const [skillError, setSkillError] = useState<string | null>(null);

  const [includeStarterProject, setIncludeStarterProject] = useState(false);
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projRepo, setProjRepo] = useState('');
  const [projError, setProjError] = useState<string | null>(null);

  const activeSim =
    ROLE_SIMULATIONS.find((r) => r.role === northStarRole) ?? ROLE_SIMULATIONS[0];

  const assembledSkills: SkillNode[] = useMemo(() => {
    const catalogNodes = DEFAULT_SKILLS_CATALOG.filter(
      (s) => selectedSkills[s.id] !== undefined
    ).map((s) => {
      const lvl = selectedSkills[s.id];
      return {
        ...s,
        level: lvl,
        verified: false, // Onboarding self-assessment is Applied Evidence until verified in Build
        conceptScore: Math.round(lvl * 0.7),
        appliedScore: lvl,
        verifiedScore: 0,
        scoreSource: 'self_reported',
      };
    });
    return [...catalogNodes, ...customSkills];
  }, [selectedSkills, customSkills]);

  const estimatedStartingReadiness = useMemo(() => {
    const priorityIds = activeSim.prioritySkillIds;
    if (assembledSkills.length === 0) return 0;
    const sum = priorityIds.reduce((acc, id) => {
      const sk = assembledSkills.find((s) => s.id === id);
      return acc + (sk ? sk.level : 0);
    }, 0);
    return Math.round(sum / Math.max(1, priorityIds.length));
  }, [activeSim, assembledSkills]);

  const recommendedFirstStep = useMemo(() => {
    if (assembledSkills.length === 0) {
      return {
        title: 'Add your first core skills in Discover',
        detail: `Start by rating 2–3 core skills for ${northStarRole} so CareerOS can diagnose your exact gaps.`,
      };
    }
    const missingPriority = activeSim.prioritySkillIds.find(
      (id) => !assembledSkills.some((s) => s.id === id)
    );
    const weakest = [...assembledSkills].sort((a, b) => a.level - b.level)[0];
    if (missingPriority) {
      const ref = DEFAULT_SKILLS_CATALOG.find((s) => s.id === missingPriority);
      return {
        title: `Build foundation in ${ref?.name ?? missingPriority}`,
        detail: `You haven't logged ${ref?.name ?? missingPriority} yet. Complete its Learn module to start building concept knowledge.`,
      };
    }
    return {
      title: `Strengthen ${weakest.name} (${weakest.level}%) in Learn`,
      detail: `Passing its Concept Check raises Concept Knowledge toward the 65% milestone threshold, then verify a project in Build.`,
    };
  }, [assembledSkills, activeSim, northStarRole]);

  const validateAndAdvanceStep1 = () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = 'Please enter your name.';
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Enter a valid email address.';
    }
    if (!collegeYear.trim()) errs.collegeYear = 'Enter your current year or track.';
    if (!university.trim()) errs.university = 'Enter your college or university.';
    if (portfolioUrl.trim()) {
      try {
        const u = new URL(portfolioUrl.trim());
        if (u.protocol !== 'https:' && u.protocol !== 'http:') {
          errs.portfolioUrl = 'URL must start with https:// or http://';
        }
      } catch {
        errs.portfolioUrl = 'Enter a valid GitHub or portfolio URL.';
      }
    }
    if (Object.keys(errs).length > 0) {
      setStep1Errors(errs);
      return;
    }
    setStep1Errors({});
    setStep(2);
  };

  const handleToggleCatalogSkill = (skillId: string) => {
    setSelectedSkills((prev) => {
      const next = { ...prev };
      if (next[skillId] !== undefined) {
        delete next[skillId];
      } else {
        next[skillId] = 40;
      }
      return next;
    });
  };

  const handleAddCustomSkill = () => {
    const trimmed = customSkillName.trim();
    if (!trimmed) {
      setSkillError('Enter a skill name first.');
      return;
    }
    if (
      DEFAULT_SKILLS_CATALOG.some((s) => s.name.toLowerCase() === trimmed.toLowerCase()) ||
      customSkills.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())
    ) {
      setSkillError('That skill is already listed.');
      return;
    }
    const id =
      trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `skill-${Date.now()}`;

    setCustomSkills((prev) => [
      ...prev,
      {
        id: `${id}-${Date.now()}`,
        name: trimmed,
        category: customSkillCategory,
        level: customSkillLevel,
        verified: false,
        custom: true,
        conceptScore: Math.round(customSkillLevel * 0.7),
        appliedScore: customSkillLevel,
        verifiedScore: 0,
        scoreSource: 'self_reported',
      },
    ]);
    setCustomSkillName('');
    setSkillError(null);
  };

  const validateAndAdvanceStep3 = () => {
    if (includeStarterProject) {
      if (!projTitle.trim() || !projDesc.trim()) {
        setProjError('Enter both a project title and short description, or uncheck starter project.');
        return;
      }
      if (projRepo.trim()) {
        try {
          const u = new URL(projRepo.trim());
          if (u.protocol !== 'https:' && u.protocol !== 'http:') {
            setProjError('Repository URL must start with https:// or http://.');
            return;
          }
        } catch {
          setProjError('Enter a valid repository URL.');
          return;
        }
      }
    }
    setProjError(null);
    setStep(4);
  };

  const handleFinish = () => {
    const personalGraph = createPersonalCareerGraph({
      studentName: name.trim(),
      studentEmail: email.trim(),
      collegeYear: collegeYear.trim(),
      university: university.trim(),
      portfolioUrl: portfolioUrl.trim() || undefined,
      northStarRole,
      skills: assembledSkills,
      starterProject: includeStarterProject
        ? {
            title: projTitle.trim(),
            description: projDesc.trim(),
            repoUrl: projRepo.trim() || undefined,
            techStack: assembledSkills.slice(0, 3).map((s) => s.name.split('&')[0].trim()),
          }
        : undefined,
    });
    onCompletePersonal(personalGraph);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#070B16] text-slate-900 dark:text-slate-100 flex flex-col justify-center px-4 py-8 sm:px-6 lg:px-8">
      <div className="w-full max-w-3xl mx-auto space-y-6">
        {/* Top Brand + Sample Escape Hatch */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              CareerOS
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Set up your personal Career Graph in 4 quick steps
            </p>
          </div>
          <button
            type="button"
            onClick={onUseSampleWorkspace}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
            Explore Sample Workspace
          </button>
        </div>

        {/* Stepper */}
        <nav aria-label="Onboarding progress" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEPS.map((item) => {
            const Icon = item.icon;
            const isCurrent = step === item.id;
            const isDone = step > item.id;
            return (
              <div
                key={item.id}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs transition-colors ${
                  isCurrent
                    ? 'border-violet-600 dark:border-violet-500 bg-violet-50 dark:bg-violet-600/15 text-slate-900 dark:text-white font-semibold'
                    : isDone
                      ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 font-medium'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11182B] text-slate-500 dark:text-slate-400'
                }`}
              >
                {isDone ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <Icon className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">
                  {item.id}. {item.label}
                </span>
              </div>
            );
          })}
        </nav>

        {/* Active Step Card */}
        <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  1. Tell us about your student profile
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Stored locally in your browser. Used to format your ATS resume and tailor coaching.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label htmlFor="ob-name" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Full Name *
                  </label>
                  <input
                    id="ob-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (step1Errors.name) setStep1Errors((p) => ({ ...p, name: '' }));
                    }}
                    placeholder="e.g. Priya Nair"
                    className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                  {step1Errors.name && (
                    <p className="text-[11px] text-red-600 dark:text-red-400">{step1Errors.name}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label htmlFor="ob-email" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email Address *
                  </label>
                  <input
                    id="ob-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (step1Errors.email) setStep1Errors((p) => ({ ...p, email: '' }));
                    }}
                    placeholder="priya@university.edu"
                    className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                  {step1Errors.email && (
                    <p className="text-[11px] text-red-600 dark:text-red-400">{step1Errors.email}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label htmlFor="ob-year" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Year &amp; Degree *
                  </label>
                  <input
                    id="ob-year"
                    type="text"
                    value={collegeYear}
                    onChange={(e) => {
                      setCollegeYear(e.target.value);
                      if (step1Errors.collegeYear) setStep1Errors((p) => ({ ...p, collegeYear: '' }));
                    }}
                    placeholder="e.g. 3rd Year B.Tech CSE"
                    className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                  {step1Errors.collegeYear && (
                    <p className="text-[11px] text-red-600 dark:text-red-400">{step1Errors.collegeYear}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label htmlFor="ob-uni" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    University / College *
                  </label>
                  <input
                    id="ob-uni"
                    type="text"
                    value={university}
                    onChange={(e) => {
                      setUniversity(e.target.value);
                      if (step1Errors.university) setStep1Errors((p) => ({ ...p, university: '' }));
                    }}
                    placeholder="e.g. IIIT Hyderabad"
                    className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                  {step1Errors.university && (
                    <p className="text-[11px] text-red-600 dark:text-red-400">{step1Errors.university}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="ob-portfolio" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  GitHub or Portfolio Link (optional)
                </label>
                <input
                  id="ob-portfolio"
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => {
                    setPortfolioUrl(e.target.value);
                    if (step1Errors.portfolioUrl) setStep1Errors((p) => ({ ...p, portfolioUrl: '' }));
                  }}
                  placeholder="https://github.com/username"
                  className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                />
                {step1Errors.portfolioUrl && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">{step1Errors.portfolioUrl}</p>
                )}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={validateAndAdvanceStep1}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors"
                >
                  Continue to Target Role
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  2. Choose your target role
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  This calibrates your readiness benchmark, skill gaps, and recommended learning order. You can change it anytime.
                </p>
              </div>

              <div className="grid sm:grid-cols-3 gap-3.5">
                {ROLE_SIMULATIONS.map((sim) => {
                  const selected = sim.role === northStarRole;
                  return (
                    <button
                      key={sim.role}
                      type="button"
                      onClick={() => setNorthStarRole(sim.role)}
                      aria-pressed={selected}
                      className={`text-left p-4 rounded-xl border transition-colors ${
                        selected
                          ? 'border-violet-600 dark:border-violet-500 bg-violet-50/70 dark:bg-violet-600/15'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0D1426] hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {sim.role}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                        {sim.summary}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-violet-700 dark:text-violet-400 mt-3">
                        {sim.marketDemand}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors"
                >
                  Continue to Skills &amp; Evidence
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  3. Log existing skills and initial evidence
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Select skills you have already practiced (or uncheck all to start from a blank slate). Self-rated skills count as Applied Evidence until verified with a Build project.
                </p>
              </div>

              <div className="space-y-2.5 divide-y divide-slate-100 dark:divide-slate-800">
                {DEFAULT_SKILLS_CATALOG.map((sk) => {
                  const active = selectedSkills[sk.id] !== undefined;
                  const level = selectedSkills[sk.id] ?? 40;
                  const isPriority = activeSim.prioritySkillIds.includes(sk.id);
                  return (
                    <div key={sk.id} className="pt-2.5 first:pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => handleToggleCatalogSkill(sk.id)}
                          className="accent-violet-600"
                        />
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {sk.name}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {sk.category}
                          {isPriority ? ' · Core target' : ''}
                        </span>
                      </label>

                      {active && (
                        <div className="flex items-center gap-3 sm:w-56">
                          <input
                            type="range"
                            min={10}
                            max={90}
                            value={level}
                            aria-label={`${sk.name} starting level`}
                            onChange={(e) =>
                              setSelectedSkills((prev) => ({
                                ...prev,
                                [sk.id]: Number(e.target.value),
                              }))
                            }
                            className="flex-1 accent-violet-600"
                          />
                          <span className="font-mono tabular-nums text-xs font-semibold text-violet-700 dark:text-violet-400 w-10 text-right">
                            {level}%
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Add custom skill */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Add another skill (optional)
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={customSkillName}
                    onChange={(e) => {
                      setCustomSkillName(e.target.value);
                      if (skillError) setSkillError(null);
                    }}
                    placeholder="e.g. Go & gRPC"
                    className="flex-1 min-w-[150px] min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                  <select
                    value={customSkillCategory}
                    onChange={(e) => setCustomSkillCategory(e.target.value as SkillCategory)}
                    aria-label="Custom skill category"
                    className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-800 dark:text-slate-200"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddCustomSkill}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1426] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    Add Skill
                  </button>
                </div>
                {skillError && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">{skillError}</p>
                )}
                {customSkills.length > 0 && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    Added: {customSkills.map((s) => `${s.name} (${s.level}%)`).join(' · ')}
                  </p>
                )}
              </div>

              {/* Optional existing project evidence */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeStarterProject}
                    onChange={(e) => setIncludeStarterProject(e.target.checked)}
                    className="accent-violet-600"
                  />
                  <span>Add an existing project I have already started (optional)</span>
                </label>

                {includeStarterProject && (
                  <div className="grid sm:grid-cols-2 gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-700">
                    <input
                      type="text"
                      value={projTitle}
                      onChange={(e) => {
                        setProjTitle(e.target.value);
                        if (projError) setProjError(null);
                      }}
                      placeholder="Project title *"
                      className="min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="url"
                      value={projRepo}
                      onChange={(e) => setProjRepo(e.target.value)}
                      placeholder="https://github.com/you/project (optional)"
                      className="min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100"
                    />
                    <textarea
                      rows={2}
                      value={projDesc}
                      onChange={(e) => setProjDesc(e.target.value)}
                      placeholder="Brief description of what it does *"
                      className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100"
                    />
                  </div>
                )}
                {projError && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">{projError}</p>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={validateAndAdvanceStep3}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors"
                >
                  Preview First Action Plan
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  4. Your first action plan is ready
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Here is your calibrated baseline for {northStarRole}. Nothing is marked verified until you earn concept checks and project reviews.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Starting Readiness</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {estimatedStartingReadiness}%
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {assembledSkills.length} tracked skill(s) ·{' '}
                    {includeStarterProject ? '1 project draft' : '0 projects logged yet'}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-violet-50/70 dark:bg-violet-600/15 border border-violet-300 dark:border-violet-500/40 space-y-1.5">
                  <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
                    #1 Recommended First Action
                  </p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {recommendedFirstStep.title}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {recommendedFirstStep.detail}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleFinish}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors"
                >
                  Launch My Workspace
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
