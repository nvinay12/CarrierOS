import type {
  CareerGraph,
  JobRole,
  LearningModule,
  LearningStatus,
  ProjectProof,
  ProjectWorkflowStage,
  SkillNode,
} from '../types/careeros';

export interface SkillEvidenceBreakdown {
  conceptKnowledge: number;
  appliedEvidence: number;
  verifiedExperience: number;
  hasConceptPass: boolean;
  hasVerifiedProject: boolean;
}

export type ScoreProvenanceLabel =
  | 'Repository-verified'
  | 'Manually reviewed'
  | 'Quiz-based'
  | 'AI-estimated'
  | 'Self-reported';

export const PROVENANCE_DESCRIPTIONS: Record<ScoreProvenanceLabel, string> = {
  'Repository-verified': 'Measured by a completed server-validated repository test run.',
  'Manually reviewed': 'Confirmed via manual skill or architecture review.',
  'Quiz-based': 'Derived from passing a Learn Concept Check quiz.',
  'AI-estimated': 'Estimated from AI-parsed job description or rubric analysis.',
  'Self-reported': 'Entered by you during onboarding or skill calibration.',
};

export function getSkillProvenanceLabel(
  skill: SkillNode,
  graph: CareerGraph
): ScoreProvenanceLabel {
  const hasCompletedRepoRun = (graph.evaluationHistory ?? []).some(
    (att) =>
      att.evaluationStatus === 'completed' &&
      (att.affectedSkillIds.includes(skill.id) || att.targetSkill === skill.id) &&
      (att.scoreSource === 'verified_test_suite' ||
        att.scoreSource === 'explicit_zero_score_test_suite')
  );

  if (
    hasCompletedRepoRun ||
    skill.scoreSource === 'verified_test_suite' ||
    skill.scoreSource === 'explicit_zero_score_test_suite' ||
    skill.scoreSource === 'repository_verified'
  ) {
    return 'Repository-verified';
  }
  if (skill.scoreSource === 'manual_review') {
    return 'Manually reviewed';
  }
  if (skill.scoreSource === 'ai_estimated') {
    return 'AI-estimated';
  }
  if (
    skill.scoreSource === 'quiz_based' ||
    (!skill.verified &&
      graph.learningModules.some((m) => m.targetSkillId === skill.id && m.completed))
  ) {
    return 'Quiz-based';
  }
  if (skill.verified) {
    const hasLinkedRepo = graph.projects.some(
      (p) => p.verified && p.skillIds.includes(skill.id) && Boolean(p.repoUrl)
    );
    return hasLinkedRepo ? 'Repository-verified' : 'Manually reviewed';
  }
  return 'Self-reported';
}

/**
 * Separates Concept Knowledge (quizzes/modules), Applied Evidence (practice & self-calibration),
 * and Verified Experience (verified proof-of-work builds) cleanly so a quiz alone never implies
 * production mastery.
 */
export function getSkillEvidenceBreakdown(
  skill: SkillNode,
  graph: CareerGraph
): SkillEvidenceBreakdown {
  const hasConceptPass = graph.learningModules.some(
    (m) => m.targetSkillId === skill.id && m.completed
  );
  const hasVerifiedProject = graph.projects.some(
    (p) => p.verified && p.skillIds.includes(skill.id)
  );

  const conceptKnowledge =
    skill.conceptScore !== undefined
      ? Math.round(skill.conceptScore)
      : hasConceptPass
        ? Math.min(100, Math.max(45, skill.level))
        : Math.min(60, Math.round(skill.level * 0.65));

  const verifiedExperience =
    skill.verifiedScore !== undefined
      ? Math.round(skill.verifiedScore)
      : hasVerifiedProject
        ? Math.min(100, Math.max(65, skill.level))
        : skill.verified
          ? Math.min(85, skill.level)
          : 0;

  const appliedEvidence =
    skill.appliedScore !== undefined
      ? Math.round(skill.appliedScore)
      : Math.min(
          100,
          hasVerifiedProject ? Math.max(65, skill.level) : Math.round(skill.level * 0.85)
        );

  return {
    conceptKnowledge,
    appliedEvidence,
    verifiedExperience,
    hasConceptPass,
    hasVerifiedProject,
  };
}

/**
 * Computes conservative preview of passing a learning module.
 * Concept checks lift Concept Knowledge (capped at 60% overall unless paired with verified build proof).
 */
export function previewLearnSkillImpact(
  skill: SkillNode | undefined,
  mod: LearningModule
): { before: number; after: number; milestoneThreshold: number; needsProjectForMilestone: boolean } {
  const before = skill?.level ?? 0;
  const conceptBoost = Math.min(mod.skillBoost, 25);
  const rawAfter = Math.min(100, before + conceptBoost);
  // Prevent a quiz alone from marking a low-evidence skill above 60% unless it was already >= 60
  const after = before < 60 && !skill?.verified ? Math.min(60, rawAfter) : rawAfter;
  return {
    before,
    after,
    milestoneThreshold: 65,
    needsProjectForMilestone: after < 65 || !skill?.verified,
  };
}

export function getEffectiveLearningStatus(
  mod: LearningModule,
  graph: CareerGraph
): LearningStatus {
  const hasVerifiedProject = graph.projects.some(
    (p) => p.verified && p.skillIds.includes(mod.targetSkillId)
  );
  if (mod.completed && hasVerifiedProject) return 'Verified';
  if (mod.status) return mod.status;
  if (mod.completed) return 'Passed';
  return 'Not Started';
}

export function getEffectiveProjectStage(proj: ProjectProof): ProjectWorkflowStage {
  if (proj.verified) return 'Verified';
  if (proj.workflowStage) return proj.workflowStage;
  const checklistDone = proj.checklist?.filter((c) => c.done).length ?? 0;
  if (checklistDone > 0 || proj.repoUrl) return 'In Progress';
  return 'Idea';
}

export function getEffectiveJobStatus(job: JobRole) {
  if (job.applicationStatus) return job.applicationStatus;
  if (job.applied) return 'Applied' as const;
  if (job.saved) return 'Saved' as const;
  return 'Not Started' as const;
}

export function computeRoleReadinessExplanation(
  graph: CareerGraph,
  overallReadiness: number
) {
  const sim =
    graph.roleSimulations.find((r) => r.role === graph.northStarRole) ??
    graph.roleSimulations[0];
  const priorityIds = sim?.prioritySkillIds ?? [];
  const targetSkills =
    priorityIds.length > 0
      ? priorityIds
          .map((id) => graph.skills.find((s) => s.id === id))
          .filter((s): s is SkillNode => Boolean(s))
      : graph.skills;

  const gaps = targetSkills.filter((s) => s.level < 65).sort((a, b) => a.level - b.level);
  const verifiedSkills = targetSkills.filter((s) => {
    const b = getSkillEvidenceBreakdown(s, graph);
    return b.hasVerifiedProject || s.verified;
  });

  return {
    formula:
      'Overall readiness is the unweighted mean of the core skills prioritized for your selected Target Role. Skills below 65% represent active gaps; reaching 65%+ with applied project evidence clears Roadmap milestones.',
    contributingSkills: targetSkills.map((s) => ({
      id: s.id,
      name: s.name,
      level: s.level,
      verified: s.verified,
    })),
    nextImprovementTip:
      gaps.length > 0
        ? `Raising ${gaps[0].name} from ${gaps[0].level}% to 65% lifts overall readiness by ~${Math.round(
            (65 - gaps[0].level) / Math.max(1, targetSkills.length)
          )} pts.`
        : verifiedSkills.length < targetSkills.length
          ? 'Verify a Build project linked to your remaining unverified skills to convert concept knowledge into verified experience.'
          : 'All target skills meet baseline readiness. Focus on mock interviews and tailored role applications.',
    score: overallReadiness,
  };
}

export function computeJobMatchDetails(job: JobRole, graph: CareerGraph) {
  const reqSkills = job.requiredSkillIds
    .map((id) => graph.skills.find((s) => s.id === id))
    .filter((s): s is SkillNode => Boolean(s));

  const missingSkillIds = job.requiredSkillIds.filter(
    (id) => !graph.skills.some((s) => s.id === id)
  );

  const score =
    job.requiredSkillIds.length === 0
      ? 50
      : Math.round(
          job.requiredSkillIds.reduce((sum, id) => {
            const sk = graph.skills.find((s) => s.id === id);
            return sum + (sk ? sk.level : 0);
          }, 0) / job.requiredSkillIds.length
        );

  const strongSkills = reqSkills.filter((s) => s.level >= 65);
  const gapSkills = reqSkills.filter((s) => s.level < 65).sort((a, b) => a.level - b.level);
  const verifiedMatches = reqSkills.filter((s) => s.verified).length;

  const reasonSummary =
    reqSkills.length === 0
      ? 'Add the required skills from this listing to your Skill Vector to measure fit.'
      : strongSkills.length > 0 && gapSkills.length > 0
        ? `Strong alignment on ${strongSkills.map((s) => `${s.name} (${s.level}%)`).join(', ')}, while ${gapSkills
            .map((s) => `${s.name} (${s.level}%)`)
            .join(', ')} ${gapSkills.length === 1 ? 'remains' : 'remain'} below the 65% readiness target.`
        : gapSkills.length === 0
          ? `All ${reqSkills.length} required skills meet or exceed the 65% benchmark (${verifiedMatches} verified with proof-of-work).`
          : `All tracked requirements (${gapSkills.map((s) => `${s.name} at ${s.level}%`).join(', ')}) need strengthening before applying.`;

  return {
    score,
    reqSkills,
    missingSkillIds,
    strongSkills,
    gapSkills,
    verifiedMatches,
    reasonSummary,
  };
}

export function computeResumeCompleteness(graph: CareerGraph) {
  const verifiedProjects = graph.projects.filter((p) => p.verified);
  const approvedProjects = verifiedProjects.filter((p) => p.bulletApproved !== false);
  const hasLinks = Boolean(graph.portfolioUrl?.trim() || graph.linkedinUrl?.trim());
  const hasSummary = Boolean(graph.summaryOverride?.trim() || graph.headlineOverride?.trim());
  const hasSkills = graph.skills.length >= 3;
  const hasVerifiedSkill = graph.skills.some((s) => s.verified);
  const hasApprovedProject = approvedProjects.length >= 1;
  const hasEducation = Boolean(graph.university?.trim() && graph.collegeYear?.trim());
  const hasAchievements =
    (graph.achievements?.filter((a) => a.trim()).length ?? 0) >= 1 ||
    graph.roadmap.some((r) => r.status === 'completed');

  const checklist = [
    {
      id: 'education',
      label: 'Education & academic track details',
      done: hasEducation,
      weight: 15,
      actionLabel: 'Edit Profile',
      target: 'settings' as const,
    },
    {
      id: 'links',
      label: 'GitHub, Portfolio, or LinkedIn link',
      done: hasLinks,
      weight: 15,
      actionLabel: 'Add Links',
      target: 'edit-identity' as const,
    },
    {
      id: 'summary',
      label: 'Tailored professional summary or headline',
      done: hasSummary,
      weight: 15,
      actionLabel: 'Write Summary',
      target: 'edit-identity' as const,
    },
    {
      id: 'skills',
      label: 'At least 3 tracked skills (with 1+ verified)',
      done: hasSkills && hasVerifiedSkill,
      weight: 20,
      actionLabel: 'Verify Skills',
      target: 'learn' as const,
    },
    {
      id: 'project',
      label: 'At least 1 verified & user-approved project bullet',
      done: hasApprovedProject,
      weight: 25,
      actionLabel: verifiedProjects.length > 0 ? 'Review Bullet' : 'Verify a Project',
      target: 'build' as const,
    },
    {
      id: 'achievements',
      label: 'Achievements or completed career milestones',
      done: hasAchievements,
      weight: 10,
      actionLabel: 'Add Achievement',
      target: 'edit-identity' as const,
    },
  ];

  const score = checklist.reduce((sum, item) => sum + (item.done ? item.weight : 0), 0);

  return {
    score,
    checklist,
    missingItems: checklist.filter((i) => !i.done),
  };
}
