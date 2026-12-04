import React, { useMemo, useState } from 'react';
import {
  Download,
  Printer,
  Copy,
  Check,
  ArrowUpRight,
  Pencil,
  RotateCcw,
  CheckCircle2,
  Circle,
  Eye,
  X,
  Plus,
  Trash2,
} from 'lucide-react';
import type { CareerGraph, ModuleId, ProjectProof } from '../types/careeros';
import { safeJsonDownload, sanitizeSafeHttpUrl } from '../utils/storage';
import { computeResumeCompleteness } from '../utils/scoring';

interface IdentityModuleProps {
  graph: CareerGraph;
  onNavigate: (module: ModuleId) => void;
  onUpdateOverrides: (updates: {
    summaryOverride?: string;
    headlineOverride?: string;
    portfolioUrl?: string;
    linkedinUrl?: string;
    outreachOverride?: string;
    achievements?: string[];
  }) => void;
  onUpdateProject?: (projectId: string, updates: Partial<ProjectProof>) => void;
  onOpenSettings?: () => void;
  onNotify?: (title: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

export const IdentityModule: React.FC<IdentityModuleProps> = ({
  graph,
  onNavigate,
  onUpdateOverrides,
  onUpdateProject,
  onOpenSettings,
  onNotify,
}) => {
  const [view, setView] = useState<'resume' | 'outreach'>('resume');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [editingHeader, setEditingHeader] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState('');
  const [headlineDraft, setHeadlineDraft] = useState('');
  const [portfolioDraft, setPortfolioDraft] = useState(graph.portfolioUrl ?? '');
  const [linkedinDraft, setLinkedinDraft] = useState(graph.linkedinUrl ?? '');
  const [linkError, setLinkError] = useState<string | null>(null);

  const [editingBulletId, setEditingBulletId] = useState<string | null>(null);
  const [bulletEditText, setBulletEditText] = useState('');

  const [newAchievement, setNewAchievement] = useState('');
  const [outreachDraft, setOutreachDraft] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const verifiedProjects = graph.projects.filter((p) => p.verified);
  const approvedProjects = verifiedProjects.filter((p) => p.bulletApproved !== false);
  const pendingApprovalProjects = verifiedProjects.filter((p) => p.bulletApproved === false);

  const verifiedSkills = graph.skills.filter((s) => s.verified);
  const developingSkills = graph.skills.filter((s) => !s.verified);
  const completedMilestones = graph.roadmap.filter((r) => r.status === 'completed');

  const completeness = useMemo(() => computeResumeCompleteness(graph), [graph]);

  const defaultSummary = `${graph.collegeYear} student at ${graph.university} targeting ${graph.northStarRole} roles. ${
    verifiedSkills.length > 0
      ? `Proven applied foundations in ${verifiedSkills.map((s) => s.name.split('&')[0].trim()).join(', ')}.`
      : `Building production systems across Python, APIs, databases, and applied AI.`
  }`;
  const activeSummary = graph.summaryOverride?.trim() || defaultSummary;

  const generatedHeadline = `${graph.collegeYear} · Aspiring ${graph.northStarRole} | ${
    verifiedSkills.length > 0
      ? verifiedSkills.map((s) => s.name.split('&')[0].trim()).join(' · ')
      : 'Full-Stack & AI Systems'
  } | ${approvedProjects.length} Verified Systems Builds`;

  const linkedinHeadline = graph.headlineOverride?.trim() || generatedHeadline;

  const defaultOutreach = `Hi [Hiring Manager Name],

I'm ${graph.studentName}, a ${graph.collegeYear} student at ${graph.university} focused on ${graph.northStarRole} systems. ${
    approvedProjects.length > 0
      ? `Recently, I shipped ${approvedProjects[0].title} (${approvedProjects[0].techStack.join(', ')}), where I ${approvedProjects[0].resumeBullet.charAt(0).toLowerCase()}${approvedProjects[0].resumeBullet.slice(1)}`
      : `I'm currently building production-grade Python, PostgreSQL, and RAG pipelines mapped to industry backend benchmarks.`
  }

Would love to share my proof-of-work portfolio${graph.portfolioUrl ? ` (${graph.portfolioUrl})` : ''} and be considered for upcoming engineering intern openings on your team.

Best,
${graph.studentName}`;

  const savedOrDefaultOutreach = graph.outreachOverride ?? defaultOutreach;
  const activeOutreach = outreachDraft ?? savedOrDefaultOutreach;
  const hasUnsavedOutreach =
    outreachDraft !== null && outreachDraft !== savedOrDefaultOutreach;

  const achievements = graph.achievements ?? [];

  const buildResumeMarkdown = () => {
    const linksLine = [graph.portfolioUrl, graph.linkedinUrl].filter(Boolean).join(' · ');
    const lines = [
      `# ${graph.studentName}`,
      `${graph.studentEmail}${linksLine ? ` · ${linksLine}` : ''}`,
      '',
      '## Professional Summary',
      activeSummary,
      '',
      '## Technical Skills',
      verifiedSkills.length > 0
        ? `- **Verified Experience:** ${verifiedSkills.map((s) => s.name).join(', ')}`
        : '- **Verified Experience:** Pending Build verification',
      developingSkills.length > 0
        ? `- **Developing / Concept Knowledge:** ${developingSkills.map((s) => s.name).join(', ')}`
        : '',
      '',
      '## Verified Projects',
      ...(approvedProjects.length > 0
        ? approvedProjects.map(
            (p) =>
              `### ${p.title} (${p.techStack.join(', ')})${p.repoUrl ? ` — ${p.repoUrl}` : ''}\n- ${p.resumeBullet}`
          )
        : ['- No approved verified projects included yet.']),
      '',
      '## Education',
      `- **${graph.university}** — ${graph.collegeYear}`,
      '',
      '## Achievements & Milestones',
      ...(achievements.length > 0 || completedMilestones.length > 0
        ? [
            ...achievements.map((a) => `- ${a}`),
            ...completedMilestones.map((m) => `- Completed: ${m.title} (${m.deliverable})`),
          ]
        : ['- No achievements logged yet.']),
    ];
    return lines.filter((l) => l !== undefined).join('\n');
  };

  const handleCopy = async (key: string, text: string, notice: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify?.(notice, 'success');
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onNotify?.('Clipboard blocked — use Download or select text manually.', 'warning');
    }
  };

  const handleDownloadMarkdown = () => {
    const slug = graph.studentName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'student';
    safeJsonDownload(`${slug}-resume.md`, buildResumeMarkdown(), 'text/markdown;charset=utf-8');
    onNotify?.('Exported ATS Resume (.md)');
  };

  const handleDownloadPlainText = () => {
    const slug = graph.studentName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'student';
    const plain = buildResumeMarkdown().replace(/[#*]/g, '');
    safeJsonDownload(`${slug}-resume.txt`, plain, 'text/plain;charset=utf-8');
    onNotify?.('Exported ATS Resume (.txt)');
  };

  const openEditIdentity = () => {
    setSummaryDraft(graph.summaryOverride ?? defaultSummary);
    setHeadlineDraft(graph.headlineOverride ?? generatedHeadline);
    setPortfolioDraft(graph.portfolioUrl ?? '');
    setLinkedinDraft(graph.linkedinUrl ?? '');
    setLinkError(null);
    setEditingHeader(true);
  };

  const saveEditIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    if (portfolioDraft.trim() && !sanitizeSafeHttpUrl(portfolioDraft)) {
      setLinkError('GitHub / Portfolio link must start with https:// or http://.');
      return;
    }
    if (linkedinDraft.trim() && !sanitizeSafeHttpUrl(linkedinDraft)) {
      setLinkError('LinkedIn link must start with https:// or http://.');
      return;
    }

    setLinkError(null);
    onUpdateOverrides({
      summaryOverride: summaryDraft.trim() || undefined,
      headlineOverride: headlineDraft.trim() || undefined,
      portfolioUrl: portfolioDraft.trim() || undefined,
      linkedinUrl: linkedinDraft.trim() || undefined,
    });
    setEditingHeader(false);
  };

  const handleAddAchievement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAchievement.trim()) return;
    onUpdateOverrides({
      achievements: [...achievements, newAchievement.trim()],
    });
    setNewAchievement('');
  };

  const handleRemoveAchievement = (idx: number) => {
    onUpdateOverrides({
      achievements: achievements.filter((_, i) => i !== idx),
    });
  };

  return (
    <section className="max-w-5xl space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            Block 6 · Living ATS Identity
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Pro Identity &amp; ATS Resume
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Scan-ready ATS resume compiled from verified skills, user-reviewed project bullets,
            education, links, and achievements. Review every bullet before export.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0D1426] rounded-lg shrink-0 self-start">
          <button
            type="button"
            onClick={() => setView('resume')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              view === 'resume'
                ? 'bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            ATS Resume
          </button>
          <button
            type="button"
            onClick={() => setView('outreach')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              view === 'outreach'
                ? 'bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            LinkedIn &amp; Outreach
          </button>
        </div>
      </header>

      {view === 'resume' ? (
        <div className="space-y-5">
          {/* Resume Completeness Score & Missing-Content Checklist */}
          <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 no-print">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Resume Completeness
                  </h3>
                  <span className="font-mono tabular-nums text-sm font-bold text-violet-700 dark:text-violet-400">
                    {completeness.score}%
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {completeness.missingItems.length === 0
                    ? 'All core ATS resume sections are populated and reviewed.'
                    : `Complete ${completeness.missingItems.length} item(s) below to strengthen your ATS export.`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={openEditIdentity}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Summary &amp; Links
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(true)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Preview Before Export
                </button>
              </div>
            </div>

            <div className="h-1.5 w-full bg-slate-100 dark:bg-[#0D1426] rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                style={{ width: `${completeness.score}%` }}
              />
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              {completeness.checklist.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border ${
                    item.done
                      ? 'border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0D1426] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {item.done ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {!item.done && (
                    <button
                      type="button"
                      onClick={() => {
                        if (item.target === 'settings') onOpenSettings?.();
                        else if (item.target === 'edit-identity') openEditIdentity();
                        else onNavigate(item.target);
                      }}
                      className="text-[11px] font-semibold text-violet-700 dark:text-violet-400 hover:underline shrink-0"
                    >
                      {item.actionLabel}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {editingHeader && (
            <form
              onSubmit={saveEditIdentity}
              noValidate
              className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5 no-print"
            >
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Edit Summary, Links &amp; Headline
              </p>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  ATS Professional Summary
                </label>
                <textarea
                  rows={2}
                  value={summaryDraft}
                  onChange={(e) => setSummaryDraft(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    GitHub / Portfolio Link
                  </label>
                  <input
                    type="url"
                    value={portfolioDraft}
                    onChange={(e) => {
                      setPortfolioDraft(e.target.value);
                      if (linkError) setLinkError(null);
                    }}
                    placeholder="https://github.com/username"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    LinkedIn URL
                  </label>
                  <input
                    type="url"
                    value={linkedinDraft}
                    onChange={(e) => {
                      setLinkedinDraft(e.target.value);
                      if (linkError) setLinkError(null);
                    }}
                    placeholder="https://linkedin.com/in/username"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  LinkedIn Headline Override (optional)
                </label>
                <input
                  type="text"
                  value={headlineDraft}
                  onChange={(e) => setHeadlineDraft(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                />
              </div>

              {linkError && <p className="text-[11px] text-red-600 dark:text-red-400">{linkError}</p>}

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium"
                >
                  Save Changes
                </button>
                <button
                  type="button"
                  onClick={() => setEditingHeader(false)}
                  className="min-h-[36px] px-3 py-1.5 text-xs text-slate-500"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Pending AI-generated bullet review warning */}
          {pendingApprovalProjects.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 space-y-2 no-print">
              <p className="font-semibold">
                {pendingApprovalProjects.length} AI-generated project bullet(s) require your review before appearing in exports
              </p>
              <div className="space-y-2">
                {pendingApprovalProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-white/80 dark:bg-[#11182B] border border-amber-200/70 dark:border-amber-800/50"
                  >
                    <p className="text-slate-800 dark:text-slate-200">
                      <span className="font-semibold">{proj.title}:</span> {proj.resumeBullet}
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBulletId(proj.id);
                          setBulletEditText(proj.resumeBullet);
                        }}
                        className="text-[11px] font-medium text-violet-700 dark:text-violet-400 hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateProject?.(proj.id, { bulletApproved: true });
                          onNotify?.(`Approved bullet for ${proj.title}`, 'success');
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                      >
                        Approve Bullet
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Scannable ATS Resume Document Sheet */}
          <article className="bg-white border border-slate-200 dark:border-slate-700 rounded-xl p-6 sm:p-10 space-y-6 text-slate-900 shadow-xs">
            {/* Header & Links */}
            <header className="border-b border-slate-200 pb-4 space-y-1.5">
              <h3 className="text-2xl font-bold tracking-tight text-slate-900">
                {graph.studentName}
              </h3>
              <p className="text-xs font-mono text-slate-600 flex flex-wrap gap-x-2 gap-y-1">
                <span>{graph.studentEmail}</span>
                {graph.portfolioUrl && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{graph.portfolioUrl}</span>
                  </>
                )}
                {graph.linkedinUrl && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{graph.linkedinUrl}</span>
                  </>
                )}
              </p>
            </header>

            {/* Professional Summary */}
            <section className="space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1">
                Summary
              </h4>
              <p className="text-sm text-slate-700 leading-relaxed">{activeSummary}</p>
            </section>

            {/* Technical Skills */}
            <section className="space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1">
                Technical Skills
              </h4>
              <div className="space-y-1 text-xs text-slate-700">
                <p>
                  <span className="font-semibold text-slate-900">Verified Experience: </span>
                  {verifiedSkills.length > 0
                    ? verifiedSkills.map((s) => s.name).join(' · ')
                    : 'Pending project verification'}
                </p>
                {developingSkills.length > 0 && (
                  <p>
                    <span className="font-semibold text-slate-900">Developing / Coursework: </span>
                    {developingSkills.map((s) => s.name).join(' · ')}
                  </p>
                )}
              </div>
            </section>

            {/* Verified & Approved Projects (with inline bullet edit) */}
            <section className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1">
                Verified Projects
              </h4>

              {approvedProjects.length === 0 ? (
                <div className="py-2 space-y-1.5">
                  <p className="text-xs text-slate-500">
                    No approved project bullets yet. Verify and approve a project in Build &amp;
                    Showcase to include it here.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('build')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 hover:underline no-print"
                  >
                    Go to Build &amp; Showcase
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <ul className="space-y-3.5">
                  {approvedProjects.map((proj) => {
                    const isEditingThis = editingBulletId === proj.id;
                    return (
                      <li key={proj.id} className="space-y-1">
                        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                          <span className="text-sm font-semibold text-slate-900">
                            {proj.title}{' '}
                            <span className="font-normal text-xs text-slate-500">
                              ({proj.techStack.join(', ')})
                            </span>
                          </span>
                          <div className="flex items-center gap-3">
                            {proj.repoUrl && (
                              <span className="text-xs font-mono text-violet-700 truncate">
                                {proj.repoUrl}
                              </span>
                            )}
                            {onUpdateProject && !isEditingThis && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBulletId(proj.id);
                                  setBulletEditText(proj.resumeBullet);
                                }}
                                className="text-[11px] font-medium text-violet-700 hover:underline no-print"
                              >
                                Edit bullet
                              </button>
                            )}
                          </div>
                        </div>

                        {isEditingThis ? (
                          <div className="space-y-2 pt-1 no-print">
                            <textarea
                              rows={2}
                              value={bulletEditText}
                              onChange={(e) => setBulletEditText(e.target.value)}
                              className="w-full p-2 text-xs rounded-lg border border-slate-300 bg-slate-50 text-slate-900 focus:outline-none focus:border-violet-600"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (bulletEditText.trim()) {
                                    onUpdateProject?.(proj.id, {
                                      resumeBullet: bulletEditText.trim(),
                                      bulletApproved: true,
                                    });
                                    onNotify?.('Resume bullet updated', 'success');
                                  }
                                  setEditingBulletId(null);
                                }}
                                className="px-3 py-1 rounded bg-violet-600 text-white text-xs font-medium"
                              >
                                Save Bullet
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingBulletId(null)}
                                className="px-2 py-1 text-xs text-slate-500"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm text-slate-700 leading-relaxed">
                            • {proj.resumeBullet}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Education */}
            <section className="space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1">
                Education
              </h4>
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 text-xs text-slate-700">
                <span className="font-semibold text-slate-900">{graph.university}</span>
                <span>{graph.collegeYear}</span>
              </div>
            </section>

            {/* Achievements & Milestones */}
            <section className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1">
                Achievements &amp; Milestones
              </h4>

              {achievements.length === 0 && completedMilestones.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Add hackathon placements, honors, or complete roadmap milestones to display them here.
                </p>
              ) : (
                <ul className="text-xs text-slate-700 space-y-1">
                  {achievements.map((ach, idx) => (
                    <li key={`${ach}-${idx}`} className="flex items-start justify-between gap-2">
                      <span>• {ach}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveAchievement(idx)}
                        aria-label="Remove achievement"
                        className="text-slate-400 hover:text-red-600 no-print shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </li>
                  ))}
                  {completedMilestones.map((r) => (
                    <li key={r.id}>
                      • <span className="font-medium text-slate-900">{r.title}</span> —{' '}
                      {r.deliverable}
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={handleAddAchievement} className="flex gap-2 pt-2 no-print">
                <input
                  type="text"
                  value={newAchievement}
                  onChange={(e) => setNewAchievement(e.target.value)}
                  placeholder="Add an achievement (e.g. Top 10 in Regional Hackathon)..."
                  aria-label="Add achievement"
                  className="flex-1 min-h-[34px] px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:border-violet-600"
                />
                <button
                  type="submit"
                  className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                >
                  <Plus className="w-3 h-3" />
                  Add
                </button>
              </form>
            </section>
          </article>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Tailored LinkedIn Headline
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Updated dynamically with your target role and approved verified builds
                </p>
              </div>
              <div className="flex items-center gap-2">
                {graph.headlineOverride && (
                  <button
                    type="button"
                    onClick={() => onUpdateOverrides({ headlineOverride: undefined })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    handleCopy('headline', linkedinHeadline, 'Copied LinkedIn headline')
                  }
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'headline' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>
            <p className="text-sm text-slate-800 dark:text-slate-200 pt-2 border-t border-slate-100 dark:border-slate-800 leading-relaxed">
              {linkedinHeadline}
            </p>
          </div>

          <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Cold Recruiter / Engineering Manager Note
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Editable template grounded in your approved proof-of-work bullets
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {hasUnsavedOutreach && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateOverrides({
                        outreachOverride: outreachDraft?.trim() ? outreachDraft : undefined,
                      });
                      setOutreachDraft(null);
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    Save Draft
                  </button>
                )}
                {(graph.outreachOverride !== undefined || outreachDraft !== null) && (
                  <button
                    type="button"
                    onClick={() => {
                      setOutreachDraft(null);
                      if (graph.outreachOverride !== undefined) {
                        onUpdateOverrides({ outreachOverride: undefined });
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    handleCopy('outreach', activeOutreach, 'Copied recruiter outreach note')
                  }
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'outreach' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>
            <textarea
              rows={8}
              value={activeOutreach}
              onChange={(e) => setOutreachDraft(e.target.value)}
              aria-label="Editable cold recruiter outreach note"
              className="w-full p-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1426] text-slate-800 dark:text-slate-200 focus:bg-white dark:focus:bg-[#0D1426] focus:outline-none focus:border-violet-500 leading-relaxed"
            />
          </div>
        </div>
      )}

      {/* Prominent "Preview Before Export" Modal */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040711]/75 backdrop-blur-[2px] no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-preview-title"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3
                  id="export-preview-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Preview Before Export
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Verify exact ATS wording before downloading Markdown, TXT, or printing to PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                aria-label="Close export preview"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pendingApprovalProjects.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300">
                {pendingApprovalProjects.length} AI-generated bullet(s) are currently excluded because they have not been reviewed and approved yet.
              </div>
            )}

            <pre className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto">
              {buildResumeMarkdown()}
            </pre>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() =>
                  handleCopy('preview-copy', buildResumeMarkdown(), 'Copied ATS resume Markdown')
                }
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <Download className="w-3.5 h-3.5" />
                Download .MD
              </button>
              <button
                type="button"
                onClick={handleDownloadPlainText}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <Download className="w-3.5 h-3.5" />
                Download .TXT
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewOpen(false);
                  setTimeout(() => window.print(), 80);
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
