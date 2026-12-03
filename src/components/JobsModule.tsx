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
} from 'lucide-react';
import type {
  CareerGraph,
  InterviewEvaluation,
  InterviewRecord,
  JobRole,
  ModuleId,
} from '../types/careeros';
import { fetchWithTimeout, parseApiJson } from '../utils/api';
import { SkeletonBlock } from './ui/SkeletonBlock';
import { Tooltip } from './ui/Tooltip';

interface JobsModuleProps {
  graph: CareerGraph;
  computeMatchScore: (requiredIds: string[]) => number;
  interviewHistory: Record<string, InterviewRecord[]>;
  onSaveInterviewRecord: (record: InterviewRecord) => void;
  onApplyJob: (jobId: string) => void;
  onWithdrawJob: (jobId: string) => void;
  onToggleSaveJob: (jobId: string) => void;
  onAddCustomJob: (job: JobRole) => void;
  onDeleteJob: (jobId: string) => void;
  onNavigate: (module: ModuleId) => void;
  onNotify?: (title: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

const PAGE_SIZE = 5;

export const JobsModule: React.FC<JobsModuleProps> = ({
  graph,
  computeMatchScore,
  interviewHistory,
  onSaveInterviewRecord,
  onApplyJob,
  onWithdrawJob,
  onToggleSaveJob,
  onAddCustomJob,
  onDeleteJob,
  onNavigate,
  onNotify,
}) => {
  const [filter, setFilter] = useState<'all' | 'ready' | 'saved' | 'applied'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'match' | 'stipend' | 'company'>('match');
  const [page, setPage] = useState(1);

  const [activeInterviewJobId, setActiveInterviewJobId] = useState<string | null>(null);
  const [selectedRecordIds, setSelectedRecordIds] = useState<Record<string, string>>({});
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [copiedEvalId, setCopiedEvalId] = useState<string | null>(null);

  // Add Custom Job / Analyze JD state
  const [showJdForm, setShowJdForm] = useState(false);
  const [jdCompany, setJdCompany] = useState('');
  const [jdRole, setJdRole] = useState('');
  const [jdLocation, setJdLocation] = useState('Bengaluru · Hybrid');
  const [jdStipend, setJdStipend] = useState('₹45,000 / mo');
  const [jdText, setJdText] = useState('');
  const [isAnalyzingJd, setIsAnalyzingJd] = useState(false);
  const [jdError, setJdError] = useState<string | null>(null);
  const [jdFieldErrors, setJdFieldErrors] = useState<{
    company?: string;
    role?: string;
    jdText?: string;
  }>({});

  const parseStipendValue = (s: string) => {
    const digits = s.replace(/[^0-9]/g, '');
    return parseInt(digits, 10) || 0;
  };

  const filteredJobs = useMemo(() => {
    return [...graph.jobs]
      .filter((job) => {
        const match = computeMatchScore(job.requiredSkillIds);
        if (filter === 'ready' && match < 75) return false;
        if (filter === 'saved' && !job.saved) return false;
        if (filter === 'applied' && !job.applied) return false;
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
  }, [graph.jobs, filter, query, sortBy, computeMatchScore]);

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleJobs = filteredJobs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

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
    const errs: { company?: string; role?: string; jdText?: string } = {};
    if (!jdCompany.trim()) errs.company = 'Company name is required.';
    if (!jdRole.trim()) errs.role = 'Role title is required.';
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
        id: `job-custom-${Date.now()}`,
        company: jdCompany.trim(),
        role: jdRole.trim(),
        location: jdLocation.trim() || 'Remote',
        stipend: jdStipend.trim() || 'Competitive',
        requiredSkillIds: data.requiredSkillIds,
        jdHighlights: data.jdHighlights,
        applied: false,
        saved: true,
        custom: true,
        interviewQuestion: data.interviewQuestion,
      });

      setJdCompany('');
      setJdRole('');
      setJdText('');
      setJdFieldErrors({});
      setShowJdForm(false);
      setFilter('all');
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

  const handleAnalyzeCustomJd = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAnalyzeCustomJd();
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
    <section className="max-w-5xl space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            Block 7 · Readiness-First Placements
          </p>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              How do I get selected?
            </h2>
            <Tooltip
              content="Roles at 75%+ match are marked Ready to Apply. Paste any external job description to generate gap scores and a custom mock interview."
              label="About Placement Readiness"
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Reverse-engineered job description readiness scores, transparent skill gaps, and
            role-specific AI mock interviews grounded in your Career Graph.
            {graph.isSampleData && (
              <span className="text-amber-700 dark:text-amber-400">
                {' '}
                (Preloaded openings are demo benchmarks — use Analyze Custom JD to add real targets.)
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowJdForm((prev) => !prev)}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 self-start"
        >
          <Plus className="w-3.5 h-3.5" />
          Analyze Custom JD
        </button>
      </header>

      {/* Custom JD Analyzer Form */}
      {showJdForm && (
        <form
          onSubmit={handleAnalyzeCustomJd}
          noValidate
          className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Reverse-Engineer External Job Description (AI)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Gemini maps the JD onto your Career Graph skills and generates a tailored systems interview question.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label htmlFor="jd-company" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Company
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
                Role Title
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
              <label htmlFor="jd-stipend" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Stipend / CTC
              </label>
              <input
                id="jd-stipend"
                type="text"
                value={jdStipend}
                onChange={(e) => setJdStipend(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="jd-text" className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Job Description / Requirements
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
            <SkeletonBlock lines={2} label="Reverse-engineering job description" />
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
                'Analyze & Add Role'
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

      {/* Filter, Search & Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#0D1426] rounded-lg">
          {(
            [
              ['all', 'All Roles'],
              ['ready', 'Ready (75%+)'],
              ['saved', 'Saved'],
              ['applied', 'Applied'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => {
                setFilter(val);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === val
                  ? 'bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-48 min-w-[140px]">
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
            <option value="stipend">Sort: Highest Stipend</option>
            <option value="company">Sort: Company A–Z</option>
          </select>
        </div>
      </div>

      {visibleJobs.length === 0 ? (
        <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No internship or job roles match your current filter.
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
            Reset placement filters
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {visibleJobs.map((job) => {
            const match = computeMatchScore(job.requiredSkillIds);
            const missingSkills = job.requiredSkillIds
              .map((id) => graph.skills.find((s) => s.id === id))
              .filter((s): s is NonNullable<typeof s> => Boolean(s && s.level < 65));

            const matchTone =
              match >= 75
                ? 'text-emerald-700 dark:text-emerald-400'
                : match >= 55
                  ? 'text-violet-700 dark:text-violet-400'
                  : 'text-amber-700 dark:text-amber-400';

            const isInterviewOpen = activeInterviewJobId === job.id;
            const jobRecords = interviewHistory[job.id] ?? [];
            const selectedRecord =
              jobRecords.find((r) => r.id === selectedRecordIds[job.id]) ?? jobRecords[0];

            return (
              <article
                key={job.id}
                className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {job.company}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{job.location}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{job.stipend}</span>
                      {job.saved && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-violet-700 dark:text-violet-400 font-medium">
                            Saved
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {job.role}
                    </h3>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <p className={`text-lg font-bold font-mono tabular-nums ${matchTone}`}>
                      {match}% Match
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {match >= 75 ? 'Ready to apply' : 'Close gaps to boost odds'}
                    </p>
                  </div>
                </div>

                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                  {job.jdHighlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>

                {missingSkills.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <p className="text-amber-800 dark:text-amber-300">
                      <span className="font-semibold">Missing for 80%+ readiness:</span>{' '}
                      {missingSkills.map((s) => `${s.name} (${s.level}%)`).join(' · ')}
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('learn')}
                      className="inline-flex items-center gap-1 font-medium text-violet-700 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
                    >
                      Close gap in Learn
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEvalError(null);
                        setActiveInterviewJobId(isInterviewOpen ? null : job.id);
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-violet-700 dark:text-violet-400" />
                      {isInterviewOpen
                        ? 'Hide Mock Interview'
                        : jobRecords.length > 0
                          ? `Mock Interview (${jobRecords.length} saved)`
                          : 'Launch Role Mock Interview'}
                    </button>

                    {job.applied ? (
                      <div className="inline-flex flex-wrap items-center gap-2">
                        <span className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Applied · Tailored Resume Sent
                        </span>
                        <button
                          type="button"
                          onClick={() => onWithdrawJob(job.id)}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          Withdraw
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onApplyJob(job.id)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white transition-colors whitespace-nowrap"
                      >
                        1-Click Tailored Apply
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleSaveJob(job.id)}
                      aria-pressed={job.saved}
                      aria-label={job.saved ? `Unsave ${job.company}` : `Save ${job.company}`}
                      title={job.saved ? 'Remove bookmark' : 'Bookmark role'}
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
                      title="Remove role"
                      className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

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
                              {selectedRecord.id === jobRecords[0]?.id
                                ? 'Latest Interviewer Assessment'
                                : 'Saved Interviewer Assessment'}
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

                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1426] border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            Submitted answer:{' '}
                          </span>
                          {selectedRecord.answer}
                        </div>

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
