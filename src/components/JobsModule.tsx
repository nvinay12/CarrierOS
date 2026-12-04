import React, { useMemo, useState } from 'react';
import {
  MessageSquare,
  CheckCircle2,
  Loader2,
  AlertCircle,
  ArrowUpRight,
  Search,
  Bookmark,
  Plus,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  History,
  ExternalLink,
  FileCheck2,
} from 'lucide-react';
import type {
  CareerGraph,
  InterviewEvaluation,
  InterviewRecord,
  JobApplicationStatus,
  JobRole,
  ModuleId,
  WorkMode,
} from '../types/careeros';
import { fetchWithTimeout, parseApiJson } from '../utils/api';
import { computeJobMatchDetails, getEffectiveJobStatus } from '../utils/scoring';
import { sanitizeSafeHttpUrl } from '../utils/storage';
import { SkeletonBlock } from './ui/SkeletonBlock';
import { ScoreExplainerPopover } from './ui/ScoreExplainerPopover';

interface JobsModuleProps {
  graph: CareerGraph;
  computeMatchScore: (requiredIds: string[]) => number;
  interviewHistory: Record<string, InterviewRecord[]>;
  onSaveInterviewRecord: (record: InterviewRecord) => void;
  onUpdateJob: (jobId: string, updates: Partial<JobRole>, eventNote?: string) => void;
  onToggleSaveJob: (jobId: string) => void;
  onAddCustomJob: (job: JobRole) => void;
  onDeleteJob: (jobId: string) => void;
  onNavigate: (module: ModuleId) => void;
  onNotify?: (title: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

const PAGE_SIZE = 5;

const APPLICATION_STATUSES: JobApplicationStatus[] = [
  'Not Started',
  'Saved',
  'Preparing',
  'Ready to Apply',
  'Applied',
  'Interview',
  'Rejected',
  'Archived',
];

const APPLY_STEPS = [
  { step: 1, title: 'Review match' },
  { step: 2, title: 'Review tailored resume' },
  { step: 3, title: 'Review cover note' },
  { step: 4, title: 'Open application' },
];

export const JobsModule: React.FC<JobsModuleProps> = ({
  graph,
  computeMatchScore,
  interviewHistory,
  onSaveInterviewRecord,
  onUpdateJob,
  onToggleSaveJob,
  onAddCustomJob,
  onDeleteJob,
  onNavigate,
  onNotify,
}) => {
  const [listingScope, setListingScope] = useState<'all' | 'live' | 'sample'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | JobApplicationStatus>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'match' | 'stipend' | 'company'>('match');
  const [page, setPage] = useState(1);

  // 4-step safer apply flow state per job
  const [applyWizardJobId, setApplyWizardJobId] = useState<string | null>(null);
  const [applyWizardStep, setApplyWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [coverNoteDrafts, setCoverNoteDrafts] = useState<Record<string, string>>({});

  // Mock interview state
  const [activeInterviewJobId, setActiveInterviewJobId] = useState<string | null>(null);
  const [selectedRecordIds, setSelectedRecordIds] = useState<Record<string, string>>({});
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [copiedEvalId, setCopiedEvalId] = useState<string | null>(null);

  // Add Live Job / Analyze JD state
  const [showJdForm, setShowJdForm] = useState(false);
  const [jdCompany, setJdCompany] = useState('');
  const [jdRole, setJdRole] = useState('');
  const [jdLocation, setJdLocation] = useState('Bengaluru');
  const [jdWorkMode, setJdWorkMode] = useState<WorkMode>('Hybrid');
  const [jdStipend, setJdStipend] = useState('₹45,000 / mo');
  const [jdSource, setJdSource] = useState('Company Careers');
  const [jdDeadline, setJdDeadline] = useState('Dec 30, 2026');
  const [jdUrl, setJdUrl] = useState('');
  const [jdText, setJdText] = useState('');
  const [isAnalyzingJd, setIsAnalyzingJd] = useState(false);
  const [jdError, setJdError] = useState<string | null>(null);
  const [jdFieldErrors, setJdFieldErrors] = useState<{
    company?: string;
    role?: string;
    jdUrl?: string;
    jdText?: string;
  }>({});

  const parseStipendValue = (s: string) => {
    const digits = s.replace(/[^0-9]/g, '');
    return parseInt(digits, 10) || 0;
  };

  const liveCount = graph.jobs.filter((j) => !j.isSample).length;
  const sampleCount = graph.jobs.filter((j) => Boolean(j.isSample)).length;

  const filteredJobs = useMemo(() => {
    return [...graph.jobs]
      .filter((job) => {
        if (listingScope === 'live' && job.isSample) return false;
        if (listingScope === 'sample' && !job.isSample) return false;
        const st = getEffectiveJobStatus(job);
        if (statusFilter !== 'all' && st !== statusFilter) return false;
        if (query.trim()) {
          const q = query.trim().toLowerCase();
          return (
            job.company.toLowerCase().includes(q) ||
            job.role.toLowerCase().includes(q) ||
            job.location.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'stipend') return parseStipendValue(b.stipend) - parseStipendValue(a.stipend);
        if (sortBy === 'company') return a.company.localeCompare(b.company);
        return computeMatchScore(b.requiredSkillIds) - computeMatchScore(a.requiredSkillIds);
      });
  }, [graph.jobs, listingScope, statusFilter, query, sortBy, computeMatchScore]);

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleJobs = filteredJobs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const approvedVerifiedProjects = graph.projects.filter(
    (p) => p.verified && p.bulletApproved !== false
  );
  const unapprovedVerifiedCount = graph.projects.filter(
    (p) => p.verified && p.bulletApproved === false
  ).length;

  const getDefaultCoverNote = (job: JobRole) => {
    if (job.coverNoteDraft?.trim()) return job.coverNoteDraft;
    const matchInfo = computeJobMatchDetails(job, graph);
    const projectSnippet =
      approvedVerifiedProjects.length > 0
        ? `In ${approvedVerifiedProjects[0].title}, I ${approvedVerifiedProjects[0].resumeBullet.charAt(0).toLowerCase()}${approvedVerifiedProjects[0].resumeBullet.slice(1)}`
        : `I have been actively building production skills in ${matchInfo.strongSkills.map((s) => s.name).join(', ') || graph.northStarRole}.`;

    return `Dear ${job.company} Hiring Team,\n\nI'm ${graph.studentName}, a ${graph.collegeYear} student at ${graph.university} applying for the ${job.role} position. ${projectSnippet}\n\nThank you for your time and consideration.\n\nSincerely,\n${graph.studentName}${graph.portfolioUrl ? `\n${graph.portfolioUrl}` : ''}`;
  };

  const openApplyWizard = (job: JobRole) => {
    setApplyWizardJobId(job.id);
    setApplyWizardStep(1);
    setCoverNoteDrafts((prev) => ({
      ...prev,
      [job.id]: prev[job.id] ?? getDefaultCoverNote(job),
    }));
    const current = getEffectiveJobStatus(job);
    if (current === 'Not Started' || current === 'Saved') {
      onUpdateJob(job.id, { applicationStatus: 'Preparing' });
    }
  };

  const handleStatusChange = (job: JobRole, nextStatus: JobApplicationStatus) => {
    const isAppliedState = nextStatus === 'Applied' || nextStatus === 'Interview';
    onUpdateJob(
      job.id,
      {
        applicationStatus: nextStatus,
        applied: isAppliedState,
        appliedAt:
          nextStatus === 'Applied' && !job.appliedAt
            ? new Date().toISOString().slice(0, 10)
            : job.appliedAt,
      },
      `Updated ${job.company} (${job.role}) status to ${nextStatus}.`
    );
    onNotify?.(`${job.company}: status set to ${nextStatus}`, 'info');
  };

  const handleEvaluateInterview = async (job: JobRole) => {
    const answerText = (draftAnswers[job.id] ?? '').trim();
    if (!answerText) {
      setEvalError('Enter your architectural response before requesting an evaluation.');
      return;
    }

    setIsEvaluating(true);
    setEvalError(null);

    try {
      const verifiedProjects = graph.projects
        .filter((p) => p.verified)
        .map((p) => `${p.title}: ${p.resumeBullet}`);

      const res = await fetchWithTimeout('/api/interview/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company: job.company,
          role: job.role,
          question: job.interviewQuestion,
          answer: answerText,
          verifiedProjects,
        }),
      });

      const data = await parseApiJson<InterviewEvaluation>(res);
      const newRecord: InterviewRecord = {
        id: `eval-${Date.now()}`,
        jobId: job.id,
        question: job.interviewQuestion,
        answer: answerText,
        evaluation: data,
        evaluatedAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      onSaveInterviewRecord(newRecord);
      setSelectedRecordIds((prev) => ({ ...prev, [job.id]: newRecord.id }));
    } catch (err) {
      setEvalError(
        err instanceof Error ? err.message : 'Unable to evaluate answer right now.'
      );
    } finally {
      setIsEvaluating(false);
    }
  };

  const runAnalyzeCustomJd = async () => {
    const errs: { company?: string; role?: string; jdUrl?: string; jdText?: string } = {};
    if (!jdCompany.trim()) errs.company = 'Company name is required.';
    if (!jdRole.trim()) errs.role = 'Role title is required.';
    if (jdUrl.trim() && !sanitizeSafeHttpUrl(jdUrl)) {
      errs.jdUrl = 'Application URL must start with https:// or http://.';
    }
    if (!jdText.trim() || jdText.trim().length < 20) {
      errs.jdText = 'Paste at least a couple sentences from the job description.';
    }
    if (Object.keys(errs).length > 0) {
      setJdFieldErrors(errs);
      return;
    }

    setIsAnalyzingJd(true);
    setJdError(null);

    try {
      const res = await fetchWithTimeout('/api/jobs/analyze-jd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company: jdCompany.trim(),
          role: jdRole.trim(),
          location: jdLocation.trim(),
          stipend: jdStipend.trim(),
          jobDescription: jdText.trim(),
          availableSkills: graph.skills.map((s) => ({ id: s.id, name: s.name })),
        }),
      });

      const data = await parseApiJson<{
        requiredSkillIds: string[];
        jdHighlights: string[];
        interviewQuestion: string;
      }>(res);

      onAddCustomJob({
        id: `job-live-${Date.now()}`,
        company: jdCompany.trim(),
        role: jdRole.trim(),
        location: jdLocation.trim() || 'Remote',
        workMode: jdWorkMode,
        stipend: jdStipend.trim() || 'Competitive',
        source: jdSource.trim() || 'Live Listing',
        isSample: false,
        lastUpdated: new Date().toISOString().slice(0, 10),
        deadline: jdDeadline.trim() || 'Rolling',
        applicationUrl: sanitizeSafeHttpUrl(jdUrl),
        applicationStatus: 'Saved',
        requiredSkillIds: data.requiredSkillIds,
        jdHighlights: data.jdHighlights,
        applied: false,
        saved: true,
        custom: true,
        interviewQuestion: data.interviewQuestion,
      });

      setJdCompany('');
      setJdRole('');
      setJdUrl('');
      setJdText('');
      setJdFieldErrors({});
      setShowJdForm(false);
      setListingScope('all');
      setStatusFilter('all');
      setQuery('');
      setPage(1);
    } catch (err) {
      setJdError(
        err instanceof Error ? err.message : 'Unable to reverse-engineer JD right now.'
      );
    } finally {
      setIsAnalyzingJd(false);
    }
  };

  const handleCopyEval = async (record: InterviewRecord, company: string) => {
    const text = [
      `CareerOS Mock Interview Assessment — ${company} (${record.evaluatedAt})`,
      `Score: ${record.evaluation.score}/100`,
      `Question: ${record.question}`,
      `Summary: ${record.evaluation.summary}`,
      `Strengths:\n- ${record.evaluation.strengths.join('\n- ')}`,
      `To Improve:\n- ${record.evaluation.improvements.join('\n- ')}`,
    ].join('\n\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedEvalId(record.id);
      onNotify?.('Copied interview evaluation', 'success');
      setTimeout(() => setCopiedEvalId(null), 1800);
    } catch {
      onNotify?.('Clipboard blocked — select text to copy manually.', 'warning');
    }
  };

  return (
    <section className="max-w-5xl space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            Block 7 · Transparent Placement Pipeline
          </p>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              Internships &amp; Jobs
            </h2>
            <ScoreExplainerPopover
              compact
              title="How Job Match & Application Tracking Work"
              summary="Job Match averages your current proficiency across the role's required skills. Nothing is marked Applied unless you open the external application and confirm submission yourself."
              bullets={[
                'Live Tracked Roles: roles you add via Analyze Live JD.',
                'Sample Benchmark Listings: illustrative openings for practice and benchmarking.',
              ]}
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Compare live listings against sample benchmarks, see why each role matches your graph,
            prepare tailored materials safely, and log confirmed applications.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowJdForm((prev) => !prev)}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 self-start"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Live JD
        </button>
      </header>

      {/* Custom Live JD Form */}
      {showJdForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAnalyzeCustomJd();
          }}
          noValidate
          className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Add &amp; Analyze Live Job Listing
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Maps requirements to your Career Graph skills and generates a tailored technical interview prompt.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label htmlFor="jd-company" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Company *
              </label>
              <input
                id="jd-company"
                type="text"
                value={jdCompany}
                onChange={(e) => {
                  setJdCompany(e.target.value);
                  if (jdFieldErrors.company) setJdFieldErrors((p) => ({ ...p, company: undefined }));
                }}
                placeholder="e.g. Zepto"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
              {jdFieldErrors.company && (
                <p className="text-[11px] text-red-600 dark:text-red-400">{jdFieldErrors.company}</p>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="jd-role" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Role Title *
              </label>
              <input
                id="jd-role"
                type="text"
                value={jdRole}
                onChange={(e) => {
                  setJdRole(e.target.value);
                  if (jdFieldErrors.role) setJdFieldErrors((p) => ({ ...p, role: undefined }));
                }}
                placeholder="e.g. Backend Intern"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
              {jdFieldErrors.role && (
                <p className="text-[11px] text-red-600 dark:text-red-400">{jdFieldErrors.role}</p>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="jd-location" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Location
              </label>
              <input
                id="jd-location"
                type="text"
                value={jdLocation}
                onChange={(e) => setJdLocation(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="jd-mode" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Work Mode
              </label>
              <select
                id="jd-mode"
                value={jdWorkMode}
                onChange={(e) => setJdWorkMode(e.target.value as WorkMode)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
              >
                <option value="Hybrid">Hybrid</option>
                <option value="Remote">Remote</option>
                <option value="On-site">On-site</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="jd-stipend" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Compensation
              </label>
              <input
                id="jd-stipend"
                type="text"
                value={jdStipend}
                onChange={(e) => setJdStipend(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="jd-source" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Listing Source
              </label>
              <input
                id="jd-source"
                type="text"
                value={jdSource}
                onChange={(e) => setJdSource(e.target.value)}
                placeholder="Company Careers / LinkedIn"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="jd-deadline" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Application Deadline
              </label>
              <input
                id="jd-deadline"
                type="text"
                value={jdDeadline}
                onChange={(e) => setJdDeadline(e.target.value)}
                placeholder="e.g. Dec 30, 2026"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="jd-url" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Direct Application Link
              </label>
              <input
                id="jd-url"
                type="url"
                value={jdUrl}
                onChange={(e) => {
                  setJdUrl(e.target.value);
                  if (jdFieldErrors.jdUrl) setJdFieldErrors((p) => ({ ...p, jdUrl: undefined }));
                }}
                placeholder="https://company.com/careers/123"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
              />
              {jdFieldErrors.jdUrl && (
                <p className="text-[11px] text-red-600 dark:text-red-400">{jdFieldErrors.jdUrl}</p>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="jd-text" className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Job Description / Requirements *
            </label>
            <textarea
              id="jd-text"
              rows={3}
              value={jdText}
              onChange={(e) => {
                setJdText(e.target.value);
                if (jdFieldErrors.jdText) setJdFieldErrors((p) => ({ ...p, jdText: undefined }));
              }}
              placeholder="Paste key responsibilities, tech stack, and requirements..."
              className="w-full p-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
            />
            {jdFieldErrors.jdText && (
              <p className="text-[11px] text-red-600 dark:text-red-400">{jdFieldErrors.jdText}</p>
            )}
          </div>

          {isAnalyzingJd && (
            <SkeletonBlock lines={2} label="Analyzing live job description" />
          )}

          {jdError && (
            <div
              role="alert"
              className="flex items-start justify-between gap-2 text-xs text-red-700 dark:text-red-400 font-medium"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{jdError}</span>
              </div>
              <button
                type="button"
                disabled={isAnalyzingJd}
                onClick={runAnalyzeCustomJd}
                className="inline-flex items-center gap-1 underline shrink-0 disabled:opacity-50"
              >
                <RefreshCw className="w-3 h-3" />
                Retry
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={isAnalyzingJd}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-xs font-medium transition-colors"
            >
              {isAnalyzingJd ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Analyzing JD...
                </>
              ) : (
                'Analyze & Save Live Role'
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowJdForm(false);
                setJdError(null);
              }}
              className="min-h-[40px] px-3 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Separation of Live vs Sample + Pipeline State Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#0D1426] rounded-lg">
          {(
            [
              ['all', `All (${graph.jobs.length})`],
              ['live', `My Live Roles (${liveCount})`],
              ['sample', `Sample Benchmarks (${sampleCount})`],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => {
                setListingScope(val);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                listingScope === val
                  ? 'bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            aria-label="Filter by application state"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | JobApplicationStatus);
              setPage(1);
            }}
            className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500"
          >
            <option value="all">All Statuses</option>
            {APPLICATION_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <div className="relative flex-1 sm:w-44 min-w-[140px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Company or role..."
              aria-label="Search job roles"
              className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
            />
          </div>

          <select
            aria-label="Sort job roles"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as 'match' | 'stipend' | 'company');
              setPage(1);
            }}
            className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500"
          >
            <option value="match">Sort: Highest Match</option>
            <option value="stipend">Sort: Highest Comp</option>
            <option value="company">Sort: Company A–Z</option>
          </select>
        </div>
      </div>

      {visibleJobs.length === 0 ? (
        <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            {listingScope === 'live' && liveCount === 0
              ? 'No live job listings tracked yet'
              : 'No internship or job roles match your current filter.'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {listingScope === 'live' && liveCount === 0
              ? 'Paste any real internship or engineering job description to get transparent match explanations and a safe preparation workflow.'
              : 'Try adjusting your status filter or search terms.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {listingScope === 'live' && liveCount === 0 && (
              <button
                type="button"
                onClick={() => setShowJdForm(true)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Live JD
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setListingScope('all');
                setStatusFilter('all');
                setQuery('');
                setPage(1);
              }}
              className="min-h-[38px] px-3 py-2 text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
            >
              Show all listings
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {visibleJobs.map((job) => {
            const matchDetails = computeJobMatchDetails(job, graph);
            const match = matchDetails.score;
            const appStatus = getEffectiveJobStatus(job);
            const isWizardOpen = applyWizardJobId === job.id;
            const isInterviewOpen = activeInterviewJobId === job.id;
            const jobRecords = interviewHistory[job.id] ?? [];
            const selectedRecord =
              jobRecords.find((r) => r.id === selectedRecordIds[job.id]) ?? jobRecords[0];
            const safeApplyUrl = sanitizeSafeHttpUrl(job.applicationUrl);

            const matchTone =
              match >= 75
                ? 'text-emerald-700 dark:text-emerald-400'
                : match >= 55
                  ? 'text-violet-700 dark:text-violet-400'
                  : 'text-amber-700 dark:text-amber-400';

            return (
              <article
                key={job.id}
                className={`rounded-xl p-5 sm:p-6 space-y-4 border ${
                  job.isSample
                    ? 'border-dashed border-amber-300/90 dark:border-amber-700/70 bg-amber-50/25 dark:bg-amber-950/15'
                    : 'bg-white dark:bg-[#11182B] border-slate-200 dark:border-slate-800'
                }`}
              >
                {/* Top Metadata + Match Score */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      {job.isSample ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700/70 text-[11px] font-semibold text-amber-900 dark:text-amber-300">
                          Sample
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                          Live Listing
                        </span>
                      )}
                      <span>Source: {job.source || (job.isSample ? 'Sample Benchmark' : 'User Added')}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Updated {job.lastUpdated || '2026-12-01'}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {job.company} — {job.role}
                    </h3>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <span>{job.location}</span>
                      <span aria-hidden="true">·</span>
                      <span>{job.workMode || 'Hybrid'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{job.stipend}</span>
                      <span aria-hidden="true">·</span>
                      <span>Deadline: {job.deadline || 'Rolling'}</span>
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0 space-y-1">
                    <div className="inline-flex items-center gap-1 sm:justify-end">
                      <p className={`text-lg font-bold font-mono tabular-nums ${matchTone}`}>
                        {match}% Job Match
                      </p>
                      <ScoreExplainerPopover
                        compact
                        align="right"
                        label={`How ${job.company} match works`}
                        title={`${job.company} Match Calculation`}
                        summary="Job Match averages your current proficiency across each required skill in this listing."
                        bullets={matchDetails.reqSkills.map(
                          (s) => `${s.name}: ${s.level}% (${s.verified ? 'Verified' : 'Concept/Applied'})`
                        )}
                        improvementNote={
                          matchDetails.gapSkills.length > 0
                            ? `Focus on ${matchDetails.gapSkills[0].name} (${matchDetails.gapSkills[0].level}%) via Learn and Build to cross 75%+ readiness.`
                            : 'All required skills meet 65%+ baseline. Practice the mock interview before applying.'
                        }
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Mean of {job.requiredSkillIds.length} required skills ({matchDetails.verifiedMatches} verified)
                    </p>
                    <div className="flex items-center sm:justify-end gap-2">
                      <label htmlFor={`status-${job.id}`} className="sr-only">
                        Application status for {job.company}
                      </label>
                      <select
                        id={`status-${job.id}`}
                        value={appStatus}
                        onChange={(e) =>
                          handleStatusChange(job, e.target.value as JobApplicationStatus)
                        }
                        className="min-h-[32px] px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1426] text-slate-800 dark:text-slate-200"
                      >
                        {APPLICATION_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            Status: {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Why This Role Matches You */}
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0D1426] border border-slate-200/80 dark:border-slate-800 space-y-1 text-xs">
                  <p className="font-semibold text-slate-800 dark:text-slate-200">
                    Why this role matches you
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {matchDetails.reasonSummary}
                  </p>
                </div>

                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                  {job.jdHighlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>

                {/* Primary Controls */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        isWizardOpen ? setApplyWizardJobId(null) : openApplyWizard(job)
                      }
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      {isWizardOpen
                        ? 'Close Apply Prep'
                        : appStatus === 'Applied'
                          ? 'Application Confirmed · Review'
                          : 'Prepare & Apply Safely'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEvalError(null);
                        setActiveInterviewJobId(isInterviewOpen ? null : job.id);
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-violet-700 dark:text-violet-400" />
                      {isInterviewOpen
                        ? 'Hide Mock Interview'
                        : jobRecords.length > 0
                          ? `Mock Interview (${jobRecords.length})`
                          : 'Mock Interview'}
                    </button>

                    {safeApplyUrl && (
                      <a
                        href={safeApplyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        Direct Link
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleSaveJob(job.id)}
                      aria-pressed={job.saved}
                      aria-label={job.saved ? `Unsave ${job.company}` : `Save ${job.company}`}
                      className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-2 rounded-lg border transition-colors ${
                        job.saved
                          ? 'border-violet-400 dark:border-violet-500/70 bg-violet-50 dark:bg-violet-600/20 text-violet-700 dark:text-violet-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteJob(job.id)}
                      aria-label={`Delete ${job.company}`}
                      className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 4-Step Safer Application Flow */}
                {isWizardOpen && (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {APPLY_STEPS.map((s) => (
                        <button
                          key={s.step}
                          type="button"
                          onClick={() => setApplyWizardStep(s.step as 1 | 2 | 3 | 4)}
                          className={`px-2.5 py-2 rounded-lg border text-left text-[11px] font-medium transition-colors ${
                            applyWizardStep === s.step
                              ? 'border-violet-600 dark:border-violet-500 bg-violet-50 dark:bg-violet-600/20 text-violet-800 dark:text-violet-200 font-semibold'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1426] text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {s.step}. {s.title}
                        </button>
                      ))}
                    </div>

                    {applyWizardStep === 1 && (
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          Step 1 · Review Role Match ({match}%)
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {matchDetails.reasonSummary}
                        </p>
                        {matchDetails.gapSkills.length > 0 && (
                          <div className="pt-1 flex flex-wrap items-center gap-3">
                            <span className="text-amber-700 dark:text-amber-400">
                              Recommended prep before applying: {matchDetails.gapSkills[0].name}
                            </span>
                            <button
                              type="button"
                              onClick={() => onNavigate('learn')}
                              className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-400 hover:underline"
                            >
                              Open Learn
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                        <div className="pt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => setApplyWizardStep(2)}
                            className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-medium"
                          >
                            Next: Review Tailored Resume
                          </button>
                        </div>
                      </div>
                    )}

                    {applyWizardStep === 2 && (
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            Step 2 · Review Tailored Resume Evidence
                          </p>
                          <button
                            type="button"
                            onClick={() => onNavigate('identity')}
                            className="inline-flex items-center gap-1 font-medium text-violet-700 dark:text-violet-400 hover:underline"
                          >
                            Open Full ATS Resume
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {unapprovedVerifiedCount > 0 && (
                          <p className="text-amber-700 dark:text-amber-400">
                            Note: {unapprovedVerifiedCount} AI-drafted project bullet(s) still await your review in Build or Pro Identity before export.
                          </p>
                        )}

                        {approvedVerifiedProjects.length === 0 ? (
                          <p className="text-slate-600 dark:text-slate-300">
                            No approved project bullets yet. Verify and approve a project in Build to include quantified evidence.
                          </p>
                        ) : (
                          <ul className="space-y-1.5 text-slate-700 dark:text-slate-300 list-disc pl-4">
                            {approvedVerifiedProjects.map((p) => (
                              <li key={p.id}>
                                <span className="font-medium text-slate-900 dark:text-slate-100">
                                  {p.title}:
                                </span>{' '}
                                {p.resumeBullet}
                              </li>
                            ))}
                          </ul>
                        )}

                        <div className="pt-2 flex justify-between">
                          <button
                            type="button"
                            onClick={() => setApplyWizardStep(1)}
                            className="px-3 py-1.5 text-slate-600 dark:text-slate-400"
                          >
                            Back
                          </button>
                          <button
                            type="button"
                            onClick={() => setApplyWizardStep(3)}
                            className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-medium"
                          >
                            Next: Review Cover Note
                          </button>
                        </div>
                      </div>
                    )}

                    {applyWizardStep === 3 && (
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          Step 3 · Review &amp; Customize Cover Note (Editable)
                        </p>
                        <textarea
                          rows={5}
                          value={coverNoteDrafts[job.id] ?? getDefaultCoverNote(job)}
                          onChange={(e) =>
                            setCoverNoteDrafts((prev) => ({ ...prev, [job.id]: e.target.value }))
                          }
                          aria-label={`Editable cover note for ${job.company}`}
                          className="w-full p-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500 leading-relaxed"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setApplyWizardStep(2)}
                            className="px-3 py-1.5 text-slate-600 dark:text-slate-400"
                          >
                            Back
                          </button>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const text = coverNoteDrafts[job.id] ?? getDefaultCoverNote(job);
                                onUpdateJob(job.id, {
                                  coverNoteDraft: text,
                                  applicationStatus: 'Ready to Apply',
                                });
                                try {
                                  await navigator.clipboard.writeText(text);
                                  onNotify?.('Cover note saved & copied', 'success');
                                } catch {
                                  onNotify?.('Cover note saved', 'success');
                                }
                              }}
                              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-700 dark:text-slate-200 font-medium"
                            >
                              Save &amp; Copy Note
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateJob(job.id, {
                                  coverNoteDraft: coverNoteDrafts[job.id] ?? getDefaultCoverNote(job),
                                  applicationStatus: 'Ready to Apply',
                                });
                                setApplyWizardStep(4);
                              }}
                              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-medium"
                            >
                              Next: Open Application
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {applyWizardStep === 4 && (
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          Step 4 · Open External Application &amp; Confirm Submission
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          CareerOS never auto-submits applications without your confirmation. Open the official posting below, submit your application, and then confirm here to log it in your tracker.
                        </p>

                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          {safeApplyUrl ? (
                            <a
                              href={safeApplyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-800 dark:text-slate-100 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              Open {job.company} Application
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">
                              No direct URL provided — edit or add a direct career portal link.
                            </span>
                          )}

                          {appStatus !== 'Applied' ? (
                            <button
                              type="button"
                              onClick={() => {
                                handleStatusChange(job, 'Applied');
                                setApplyWizardJobId(null);
                              }}
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Confirm I Submitted Application
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-4 h-4" />
                              Confirmed Applied{job.appliedAt ? ` on ${job.appliedAt}` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Mock Interview Panel */}
                {isInterviewOpen && (
                  <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
                        AI Technical Interviewer · {job.company}
                      </p>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                        {job.interviewQuestion}
                      </p>
                    </div>

                    <textarea
                      rows={4}
                      disabled={isEvaluating}
                      value={draftAnswers[job.id] ?? ''}
                      onChange={(e) => {
                        setDraftAnswers((prev) => ({ ...prev, [job.id]: e.target.value }));
                        if (evalError) setEvalError(null);
                      }}
                      placeholder="Outline data structures, idempotency/caching keys, failure modes, and latency trade-offs..."
                      className="w-full p-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 disabled:opacity-60 focus:bg-white dark:focus:bg-[#0D1426] focus:outline-none focus:border-violet-500 leading-relaxed"
                    />

                    {evalError && (
                      <div
                        role="alert"
                        className="flex items-start justify-between gap-2 text-xs text-red-700 dark:text-red-400 font-medium"
                      >
                        <div className="flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{evalError}</span>
                        </div>
                        <button
                          type="button"
                          disabled={isEvaluating}
                          onClick={() => handleEvaluateInterview(job)}
                          className="inline-flex items-center gap-1 underline shrink-0 disabled:opacity-50"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Retry
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isEvaluating}
                        onClick={() => handleEvaluateInterview(job)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        {isEvaluating ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Evaluating Response...
                          </>
                        ) : selectedRecord ? (
                          'Re-evaluate Answer'
                        ) : (
                          'Evaluate My Answer'
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={isEvaluating}
                        onClick={() => setActiveInterviewJobId(null)}
                        className="min-h-[40px] px-3 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-40"
                      >
                        Close
                      </button>
                    </div>

                    {isEvaluating && (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                        <SkeletonBlock lines={3} label="Evaluating interview response" />
                      </div>
                    )}

                    {selectedRecord && !isEvaluating && (
                      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              Interviewer Assessment
                            </span>
                            <span className="font-mono tabular-nums text-[11px] text-slate-400">
                              {selectedRecord.evaluatedAt}
                            </span>
                          </div>

                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleCopyEval(selectedRecord, job.company)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                            >
                              {copiedEvalId === selectedRecord.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copy Feedback
                                </>
                              )}
                            </button>
                            <span
                              className={`font-mono tabular-nums font-bold ${
                                selectedRecord.evaluation.score >= 75
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {selectedRecord.evaluation.score}/100
                            </span>
                          </div>
                        </div>

                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                          {selectedRecord.evaluation.summary}
                        </p>

                        <div className="grid sm:grid-cols-2 gap-4 pt-1">
                          <div>
                            <p className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                              Strengths
                            </p>
                            <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4">
                              {selectedRecord.evaluation.strengths.map((s) => (
                                <li key={s}>{s}</li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <p className="font-semibold text-amber-800 dark:text-amber-400 mb-1">
                              To Improve
                            </p>
                            <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4">
                              {selectedRecord.evaluation.improvements.map((imp) => (
                                <li key={imp}>{imp}</li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        {jobRecords.length > 1 && (
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <History className="w-3.5 h-3.5 shrink-0" />
                            <span>Attempts:</span>
                            {jobRecords.map((r, idx) => {
                              const isCurrent = selectedRecord.id === r.id;
                              return (
                                <button
                                  key={r.id}
                                  type="button"
                                  onClick={() =>
                                    setSelectedRecordIds((prev) => ({ ...prev, [job.id]: r.id }))
                                  }
                                  className={`px-2 py-0.5 rounded-md font-mono tabular-nums transition-colors ${
                                    isCurrent
                                      ? 'bg-violet-100 dark:bg-violet-600/25 text-violet-800 dark:text-violet-300 font-semibold'
                                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  #{jobRecords.length - idx} · {r.evaluation.score}/100 ({r.evaluatedAt})
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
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
            Page {safePage} of {totalPages} ({filteredJobs.length} roles)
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
