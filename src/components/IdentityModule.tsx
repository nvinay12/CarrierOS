import React, { useState } from 'react';
import {
  Download,
  Printer,
  Copy,
  Check,
  ArrowUpRight,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import type { CareerGraph, ModuleId } from '../types/careeros';
import { safeJsonDownload } from '../utils/storage';

interface IdentityModuleProps {
  graph: CareerGraph;
  onNavigate: (module: ModuleId) => void;
  onUpdateOverrides: (updates: {
    headlineOverride?: string;
    portfolioUrl?: string;
    outreachOverride?: string;
  }) => void;
  onNotify?: (title: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

export const IdentityModule: React.FC<IdentityModuleProps> = ({
  graph,
  onNavigate,
  onUpdateOverrides,
  onNotify,
}) => {
  const [view, setView] = useState<'resume' | 'outreach'>('resume');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editingHeader, setEditingHeader] = useState(false);
  const [headlineDraft, setHeadlineDraft] = useState('');
  const [portfolioDraft, setPortfolioDraft] = useState(graph.portfolioUrl ?? '');
  const [portfolioError, setPortfolioError] = useState<string | null>(null);
  const [outreachDraft, setOutreachDraft] = useState<string | null>(null);

  const verifiedProjects = graph.projects.filter((p) => p.verified);
  const verifiedSkills = graph.skills.filter((s) => s.verified);
  const developingSkills = graph.skills.filter((s) => !s.verified);

  const generatedHeadline = `${graph.collegeYear} · Aspiring ${graph.northStarRole} | ${
    verifiedSkills.length > 0
      ? verifiedSkills.map((s) => s.name.split('&')[0].trim()).join(' · ')
      : 'Full-Stack & AI Systems'
  } | ${verifiedProjects.length} Verified Systems Builds`;

  const linkedinHeadline = graph.headlineOverride?.trim() || generatedHeadline;

  const defaultOutreach = `Hi [Hiring Manager Name],

I'm ${graph.studentName}, a ${graph.collegeYear} student at ${graph.university} focused on ${graph.northStarRole} systems. ${
    verifiedProjects.length > 0
      ? `Recently, I shipped ${verifiedProjects[0].title} (${verifiedProjects[0].techStack.join(', ')}), where I ${verifiedProjects[0].resumeBullet.charAt(0).toLowerCase()}${verifiedProjects[0].resumeBullet.slice(1)}`
      : `I'm currently building production-grade Python, PostgreSQL, and RAG pipelines mapped to industry backend benchmarks.`
  }

Would love to share my proof-of-work portfolio${graph.portfolioUrl ? ` (${graph.portfolioUrl})` : ''} and be considered for upcoming engineering intern openings on your team.

Best,
${graph.studentName}`;

  const savedOrDefaultOutreach = graph.outreachOverride ?? defaultOutreach;
  const activeOutreach = outreachDraft ?? savedOrDefaultOutreach;
  const hasUnsavedOutreach =
    outreachDraft !== null && outreachDraft !== savedOrDefaultOutreach;

  const buildResumeMarkdown = () => {
    const lines = [
      `# ${graph.studentName}`,
      `${graph.collegeYear} · ${graph.university} · ${graph.studentEmail}${graph.portfolioUrl ? ` · ${graph.portfolioUrl}` : ''}`,
      `Target Role: ${graph.northStarRole}`,
      '',
      '## Verified Technical Skills',
      ...graph.skills.map(
        (s) => `- **${s.name}** (${s.level}%${s.verified ? ' · Verified' : ''})`
      ),
      '',
      '## Verified Proof-of-Work Projects',
      ...(verifiedProjects.length > 0
        ? verifiedProjects.map(
            (p) => `### ${p.title}${p.repoUrl ? ` (${p.repoUrl})` : ''}\n- ${p.resumeBullet}`
          )
        : ['- No verified projects yet.']),
      '',
      '## Completed Career Milestones',
      ...graph.roadmap
        .filter((r) => r.status === 'completed')
        .map((r) => `- **${r.title}** — ${r.deliverable}`),
    ];
    return lines.join('\n');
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

  const openEditOverride = () => {
    setHeadlineDraft(graph.headlineOverride ?? generatedHeadline);
    setPortfolioDraft(graph.portfolioUrl ?? '');
    setPortfolioError(null);
    setEditingHeader(true);
  };

  const saveEditOverride = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = portfolioDraft.trim();
    if (trimmedUrl) {
      try {
        const parsed = new URL(trimmedUrl);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          setPortfolioError('Portfolio link must start with https:// or http://.');
          return;
        }
      } catch {
        setPortfolioError('Enter a valid URL (e.g. https://github.com/username).');
        return;
      }
    }

    setPortfolioError(null);
    onUpdateOverrides({
      headlineOverride: headlineDraft.trim() || undefined,
      portfolioUrl: trimmedUrl || undefined,
    });
    setEditingHeader(false);
  };

  return (
    <section className="max-w-5xl space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            Block 6 · Living Professional Identity
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            How do I present myself?
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            One Career Ledger compiling infinite tailored assets. Every quiz passed and repo
            verified updates your ATS resume and outreach kit automatically.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('build')}
              className="inline-flex items-center gap-1 font-medium text-violet-700 dark:text-violet-400 hover:underline"
            >
              Verify Projects in Build
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="inline-flex items-center gap-1 font-medium text-violet-700 dark:text-violet-400 hover:underline"
            >
              Open Jobs &amp; Mock Interviews
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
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
            Live ATS Resume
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
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 no-print">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Compiled for{' '}
              <strong className="text-slate-800 dark:text-slate-200">{graph.northStarRole}</strong>{' '}
              ·{' '}
              <span className="font-mono tabular-nums">
                {verifiedProjects.length} verified project(s)
              </span>
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openEditOverride}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Links
              </button>
              <button
                type="button"
                onClick={() =>
                  handleCopy('full-resume', buildResumeMarkdown(), 'Copied ATS resume Markdown')
                }
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                {copiedKey === 'full-resume' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Text
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                .MD
              </button>
              <button
                type="button"
                onClick={handleDownloadPlainText}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                .TXT
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
            </div>
          </div>

          {editingHeader && (
            <form
              onSubmit={saveEditOverride}
              noValidate
              className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 no-print"
            >
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Customize Portfolio URL &amp; Headline Override
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="identity-portfolio-url"
                    className="text-[11px] font-medium text-slate-600 dark:text-slate-400"
                  >
                    GitHub / Portfolio Link
                  </label>
                  <input
                    id="identity-portfolio-url"
                    type="url"
                    value={portfolioDraft}
                    onChange={(e) => {
                      setPortfolioDraft(e.target.value);
                      if (portfolioError) setPortfolioError(null);
                    }}
                    placeholder="https://github.com/username"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                  {portfolioError && (
                    <p className="text-[11px] text-red-600 dark:text-red-400">{portfolioError}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Custom LinkedIn Headline (optional)
                  </label>
                  <input
                    type="text"
                    value={headlineDraft}
                    onChange={(e) => setHeadlineDraft(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                </div>
              </div>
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
                  className="min-h-[36px] px-3 py-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* ATS Resume Sheet (Clean white paper surface even in dark mode for authentic print fidelity) */}
          <article className="bg-white border border-slate-200 dark:border-slate-700 rounded-xl p-6 sm:p-10 space-y-6 text-slate-900 shadow-xs">
            <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h3 className="text-2xl font-bold tracking-tight text-slate-900">
                  {graph.studentName}
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  {graph.collegeYear} · {graph.university}
                </p>
              </div>
              <div className="text-xs text-slate-600 sm:text-right font-mono space-y-0.5 min-w-0">
                <p className="truncate">{graph.studentEmail}</p>
                {graph.portfolioUrl && (
                  <p className="text-slate-700 truncate">{graph.portfolioUrl}</p>
                )}
                <p className="text-violet-700 font-medium">{graph.northStarRole} Track</p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-500 border-b border-slate-100 pb-1.5">
                Technical Proficiency Matrix
              </h4>
              <div className="grid sm:grid-cols-2 gap-x-8 gap-y-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">Verified Core Skills: </span>
                  <span className="text-slate-700">
                    {verifiedSkills.length > 0
                      ? verifiedSkills
                          .map((s) => `${s.name} (${s.level}%)`)
                          .join(' · ')
                      : 'Complete assessments in Learn to verify'}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-slate-900">Active Growth Stack: </span>
                  <span className="text-slate-600">
                    {developingSkills.length > 0
                      ? developingSkills
                          .map((s) => `${s.name} (${s.level}%)`)
                          .join(' · ')
                      : 'All baseline skills verified'}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-slate-500 border-b border-slate-100 pb-1.5">
                Verified Proof-of-Work Engineering Projects
              </h4>

              {verifiedProjects.length === 0 ? (
                <div className="py-4 space-y-2">
                  <p className="text-sm text-slate-500">
                    No verified repositories synced yet. Verify a project in Build &amp; Showcase to
                    inject architecture-reviewed impact bullets here automatically.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('build')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 hover:text-violet-900 no-print"
                  >
                    Go to Build &amp; Showcase
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <ul className="space-y-4">
                  {verifiedProjects.map((proj) => (
                    <li key={proj.id} className="space-y-1">
                      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                        <span className="text-sm font-semibold text-slate-900">
                          {proj.title}{' '}
                          <span className="font-normal text-xs text-slate-500">
                            · {proj.techStack.join(', ')}
                          </span>
                        </span>
                        {proj.repoUrl && (
                          <span className="text-xs font-mono text-violet-700 truncate">
                            {proj.repoUrl}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed">
                        • {proj.resumeBullet}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-500 border-b border-slate-100 pb-1.5">
                Completed Career Milestones
              </h4>
              {graph.roadmap.filter((r) => r.status === 'completed').length === 0 ? (
                <p className="text-xs text-slate-500">
                  No roadmap milestones completed yet — close priority gaps in Learn or verify a
                  repository in Build.
                </p>
              ) : (
                <ul className="text-xs text-slate-700 space-y-1">
                  {graph.roadmap
                    .filter((r) => r.status === 'completed')
                    .map((r) => (
                      <li key={r.id}>
                        • <span className="font-medium text-slate-900">{r.title}</span> —{' '}
                        {r.deliverable}
                      </li>
                    ))}
                </ul>
              )}
            </div>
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
                  Updated dynamically with your North Star and verified stack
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
                  Editable template grounded in your verified proof-of-work bullets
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
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                {hasUnsavedOutreach ? (
                  <span className="text-amber-700 dark:text-amber-400 font-medium">
                    Unsaved edits — click Save Draft to persist across sessions
                  </span>
                ) : graph.outreachOverride ? (
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                    Custom outreach draft saved to your Career Graph
                  </span>
                ) : (
                  <span>Auto-synced with your verified builds</span>
                )}
              </span>
              <span className="font-mono tabular-nums">
                {activeOutreach.trim() ? activeOutreach.trim().split(/\s+/).length : 0} words ·{' '}
                {activeOutreach.length} chars
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
