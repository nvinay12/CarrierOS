import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Loader2,
  AlertCircle,
  Plus,
  Search,
  Copy,
  Check,
  Pencil,
  Trash2,
  Files,
  RefreshCw,
} from 'lucide-react';
import type { CareerGraph, ProjectProof } from '../types/careeros';
import { fetchWithTimeout, parseApiJson } from '../utils/api';
import { SkeletonBlock } from './ui/SkeletonBlock';

interface BuildModuleProps {
  graph: CareerGraph;
  onVerifyProject: (
    projectId: string,
    repoUrl: string,
    resumeBullet: string,
    architectureReview: string
  ) => void;
  onAddCustomProject: (project: ProjectProof) => void;
  onUpdateProject: (projectId: string, updates: Partial<ProjectProof>) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onNotify?: (title: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

export const BuildModule: React.FC<BuildModuleProps> = ({
  graph,
  onVerifyProject,
  onAddCustomProject,
  onUpdateProject,
  onDuplicateProject,
  onDeleteProject,
  onNotify,
}) => {
  const [repoInputs, setRepoInputs] = useState<Record<string, string>>({});
  const [notesInputs, setNotesInputs] = useState<Record<string, string>>({});
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [verifyErrors, setVerifyErrors] = useState<Record<string, string>>({});

  const [statusFilter, setStatusFilter] = useState<'all' | 'recommended' | 'verified'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'verified' | 'title'>('default');

  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customStack, setCustomStack] = useState('Python, FastAPI, PostgreSQL');
  const [customSkillIds, setCustomSkillIds] = useState<string[]>(['python', 'sql']);
  const [formErrors, setFormErrors] = useState<{ title?: string; desc?: string; skills?: string }>({});

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editStack, setEditStack] = useState('');
  const [editRepoUrl, setEditRepoUrl] = useState('');
  const [editBullet, setEditBullet] = useState('');
  const [editErrors, setEditErrors] = useState<{
    title?: string;
    desc?: string;
    repoUrl?: string;
    bullet?: string;
  }>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredProjects = useMemo(() => {
    return [...graph.projects]
      .filter((p) => {
        if (statusFilter === 'recommended' && p.verified) return false;
        if (statusFilter === 'verified' && !p.verified) return false;
        if (query.trim()) {
          const q = query.trim().toLowerCase();
          return (
            p.title.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q) ||
            p.techStack.some((t) => t.toLowerCase().includes(q))
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'verified') return Number(b.verified) - Number(a.verified);
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        return 0;
      });
  }, [graph.projects, statusFilter, query, sortBy]);

  const handleRunVerification = async (proj: ProjectProof) => {
    const rawUrl = repoInputs[proj.id]?.trim() ?? proj.repoUrl ?? '';
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          setVerifyErrors((prev) => ({
            ...prev,
            [proj.id]: 'Repository URL must start with https:// or http://',
          }));
          return;
        }
      } catch {
        setVerifyErrors((prev) => ({
          ...prev,
          [proj.id]: 'Enter a valid URL (or leave blank to evaluate spec + notes).',
        }));
        return;
      }
    }

    setVerifyingId(proj.id);
    setVerifyErrors((prev) => {
      const next = { ...prev };
      delete next[proj.id];
      return next;
    });

    const submittedUrl =
      rawUrl ||
      `${graph.portfolioUrl || 'https://github.com/student'}/${proj.id}`;

    try {
      const res = await fetchWithTimeout('/api/build/verify-repo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectTitle: proj.title,
          projectDescription: proj.description,
          techStack: proj.techStack,
          repoUrl: submittedUrl,
          implementationNotes: notesInputs[proj.id] || '',
          northStarRole: graph.northStarRole,
        }),
      });

      const data = await parseApiJson<{
        resumeBullet?: string;
        architectureReview?: string;
      }>(res);

      onVerifyProject(
        proj.id,
        submittedUrl,
        data.resumeBullet || proj.resumeBullet,
        data.architectureReview || 'Architecture verified against target role rubric.'
      );
    } catch (err) {
      setVerifyErrors((prev) => ({
        ...prev,
        [proj.id]:
          err instanceof Error
            ? err.message
            : 'Unable to verify repository right now.',
      }));
    } finally {
      setVerifyingId(null);
    }
  };

  const toggleCustomSkill = (skillId: string) => {
    setCustomSkillIds((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId]
    );
    if (formErrors.skills) setFormErrors((p) => ({ ...p, skills: undefined }));
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { title?: string; desc?: string; skills?: string } = {};
    if (!customTitle.trim()) errs.title = 'Project title is required.';
    if (!customDesc.trim()) errs.desc = 'Describe the architecture scope or problem solved.';
    if (customSkillIds.length === 0) errs.skills = 'Select at least 1 skill linked to this project.';
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    const stackList = customStack
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const newProject: ProjectProof = {
      id: `proj-custom-${Date.now()}`,
      title: customTitle.trim(),
      description: customDesc.trim(),
      architectureSpec: `${(stackList.length ? stackList : ['Python', 'PostgreSQL']).join(' · ')} custom implementation`,
      techStack: stackList.length > 0 ? stackList : ['Python', 'PostgreSQL'],
      skillIds: customSkillIds,
      verified: false,
      custom: true,
      resumeBullet: `Built ${customTitle.trim()} using ${(stackList.length ? stackList : ['Python', 'PostgreSQL']).join(', ')}.`,
    };

    onAddCustomProject(newProject);
    setCustomTitle('');
    setCustomDesc('');
    setFormErrors({});
    setShowCustomForm(false);
  };

  const handleCopyBullet = async (id: string, bullet: string) => {
    try {
      await navigator.clipboard.writeText(bullet);
      setCopiedId(id);
      onNotify?.('Copied ATS resume bullet', 'success');
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onNotify?.('Clipboard blocked — copy bullet manually.', 'warning');
    }
  };

  const startEditing = (proj: ProjectProof) => {
    setEditingId(proj.id);
    setEditTitle(proj.title);
    setEditDesc(proj.description);
    setEditStack(proj.techStack.join(', '));
    setEditRepoUrl(proj.repoUrl ?? '');
    setEditBullet(proj.resumeBullet);
    setEditErrors({});
  };

  const saveEditing = (projectId: string) => {
    const errs: { title?: string; desc?: string; repoUrl?: string; bullet?: string } = {};
    if (!editTitle.trim()) errs.title = 'Project title is required.';
    if (!editDesc.trim()) errs.desc = 'Project description is required.';
    if (!editBullet.trim()) errs.bullet = 'Resume bullet cannot be empty.';
    if (editRepoUrl.trim()) {
      try {
        const parsed = new URL(editRepoUrl.trim());
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          errs.repoUrl = 'Repository URL must start with https:// or http://';
        }
      } catch {
        errs.repoUrl = 'Enter a valid repository URL.';
      }
    }

    if (Object.keys(errs).length > 0) {
      setEditErrors(errs);
      return;
    }

    const parsedStack = editStack
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    onUpdateProject(projectId, {
      title: editTitle.trim(),
      description: editDesc.trim(),
      techStack: parsedStack.length > 0 ? parsedStack : ['Python'],
      repoUrl: editRepoUrl.trim() || undefined,
      resumeBullet: editBullet.trim(),
    });
    setEditingId(null);
    setEditErrors({});
  };

  return (
    <section className="max-w-5xl space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-violet-700 dark:text-violet-400">
            Block 4 · Proof-of-Work Engine
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            What can I create?
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            Ship scoped industry builds instead of generic clones. Verifying a repository runs an
            AI architecture review, upgrades your skill vector, and injects metrics-ready bullets
            into your resume.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCustomForm((prev) => !prev)}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 self-start"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Custom Project
        </button>
      </header>

      {/* Search, Filter & Sort Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0D1426] rounded-lg">
          {(['all', 'recommended', 'verified'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === tab
                  ? 'bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab === 'all' ? 'All Builds' : tab === 'recommended' ? 'Recommended' : 'Verified'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-48 min-w-[140px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title or tech..."
              aria-label="Search build projects"
              className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
            />
          </div>
          <select
            aria-label="Sort build projects"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'default' | 'verified' | 'title')}
            className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11182B] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500"
          >
            <option value="default">Sort: Queue Order</option>
            <option value="verified">Sort: Verified First</option>
            <option value="title">Sort: Title A–Z</option>
          </select>
        </div>
      </div>

      {showCustomForm && (
        <form
          onSubmit={handleCreateCustom}
          noValidate
          className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Register Custom Proof-of-Work Spec
          </h3>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
                htmlFor="custom-proj-title"
              >
                Project Title
              </label>
              <input
                id="custom-proj-title"
                type="text"
                value={customTitle}
                onChange={(e) => {
                  setCustomTitle(e.target.value);
                  if (formErrors.title) setFormErrors((p) => ({ ...p, title: undefined }));
                }}
                placeholder="e.g. Distributed Log Aggregator"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
              {formErrors.title && (
                <p className="text-[11px] text-red-600 dark:text-red-400">{formErrors.title}</p>
              )}
            </div>
            <div className="space-y-1">
              <label
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
                htmlFor="custom-proj-stack"
              >
                Tech Stack (comma-separated)
              </label>
              <input
                id="custom-proj-stack"
                type="text"
                value={customStack}
                onChange={(e) => setCustomStack(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label
              className="text-xs font-medium text-slate-700 dark:text-slate-300"
              htmlFor="custom-proj-desc"
            >
              System Scope &amp; Problem Solved
            </label>
            <textarea
              id="custom-proj-desc"
              rows={2}
              value={customDesc}
              onChange={(e) => {
                setCustomDesc(e.target.value);
                if (formErrors.desc) setFormErrors((p) => ({ ...p, desc: undefined }));
              }}
              placeholder="Describe the architecture, scale, or problem addressed..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
            />
            {formErrors.desc && (
              <p className="text-[11px] text-red-600 dark:text-red-400">{formErrors.desc}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Linked Career Graph Skills (+20% on verification)
            </p>
            <div className="flex flex-wrap gap-2">
              {graph.skills.map((sk) => {
                const checked = customSkillIds.includes(sk.id);
                return (
                  <label
                    key={sk.id}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'border-violet-600 bg-violet-50 dark:bg-violet-600/20 text-violet-800 dark:text-violet-300 font-medium'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCustomSkill(sk.id)}
                      className="accent-violet-600"
                    />
                    <span>{sk.name}</span>
                  </label>
                );
              })}
            </div>
            {formErrors.skills && (
              <p className="text-[11px] text-red-600 dark:text-red-400">{formErrors.skills}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="min-h-[38px] px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors"
            >
              Add to Build Queue
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCustomForm(false);
                setFormErrors({});
              }}
              className="min-h-[38px] px-3 py-2 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {filteredProjects.length === 0 ? (
        <div className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No project builds match your filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('all');
              setQuery('');
            }}
            className="text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
          >
            Reset project filters
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {filteredProjects.map((proj) => {
            const isBusy = verifyingId === proj.id;
            const errMsg = verifyErrors[proj.id];
            const isEditing = editingId === proj.id;

            return (
              <article
                key={proj.id}
                className="bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
                      <Code2 className="w-4 h-4 text-violet-700 dark:text-violet-400 shrink-0" />
                      <span className="truncate">{proj.techStack.join(' · ')}</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {proj.verified ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap mr-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap mr-1">
                          Recommended
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => startEditing(proj)}
                        title="Edit project"
                        aria-label={`Edit ${proj.title}`}
                        className="p-1.5 rounded text-slate-400 hover:text-violet-700 dark:hover:text-violet-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateProject(proj.id)}
                        title="Duplicate project spec"
                        aria-label={`Duplicate ${proj.title}`}
                        className="p-1.5 rounded text-slate-400 hover:text-violet-700 dark:hover:text-violet-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Files className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(proj.id)}
                        title="Delete project"
                        aria-label={`Delete ${proj.title}`}
                        className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2.5 pt-1">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          Project Title
                        </label>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => {
                            setEditTitle(e.target.value);
                            if (editErrors.title) setEditErrors((p) => ({ ...p, title: undefined }));
                          }}
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                        />
                        {editErrors.title && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">{editErrors.title}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          Description
                        </label>
                        <textarea
                          rows={2}
                          value={editDesc}
                          onChange={(e) => {
                            setEditDesc(e.target.value);
                            if (editErrors.desc) setEditErrors((p) => ({ ...p, desc: undefined }));
                          }}
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                        />
                        {editErrors.desc && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">{editErrors.desc}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          Tech Stack (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={editStack}
                          onChange={(e) => setEditStack(e.target.value)}
                          placeholder="Python, FastAPI, Redis"
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          Repository URL (optional)
                        </label>
                        <input
                          type="url"
                          value={editRepoUrl}
                          onChange={(e) => {
                            setEditRepoUrl(e.target.value);
                            if (editErrors.repoUrl) setEditErrors((p) => ({ ...p, repoUrl: undefined }));
                          }}
                          placeholder="https://github.com/username/repo"
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                        />
                        {editErrors.repoUrl && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">{editErrors.repoUrl}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          ATS Resume Bullet
                        </label>
                        <textarea
                          rows={2}
                          value={editBullet}
                          onChange={(e) => {
                            setEditBullet(e.target.value);
                            if (editErrors.bullet) setEditErrors((p) => ({ ...p, bullet: undefined }));
                          }}
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100"
                        />
                        {editErrors.bullet && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">{editErrors.bullet}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => saveEditing(proj.id)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium"
                        >
                          Save Edits
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditErrors({});
                          }}
                          className="min-h-[36px] px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <h3 className="font-semibold text-base text-slate-900 dark:text-slate-100">
                          {proj.title}
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                          {proj.description}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Architecture Blueprint
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                          {proj.architectureSpec}
                        </p>
                      </div>
                    </>
                  )}
                </div>

                {isBusy ? (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-violet-700 dark:text-violet-400">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Running Principal Engineer Architecture Review...</span>
                    </div>
                    <SkeletonBlock lines={3} label="Verifying repository architecture" />
                  </div>
                ) : proj.verified ? (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                    {proj.repoUrl && (
                      <p className="font-mono text-violet-700 dark:text-violet-400 truncate">
                        {proj.repoUrl}
                      </p>
                    )}
                    {proj.architectureReview && (
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          AI Architecture Review
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                          {proj.architectureReview}
                        </p>
                      </div>
                    )}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Synced ATS Resume Bullet
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyBullet(proj.id, proj.resumeBullet)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                          >
                            {copiedId === proj.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                Copy
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRunVerification(proj)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-700 dark:text-violet-400 hover:underline"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Regenerate
                          </button>
                        </div>
                      </div>
                      <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                        • {proj.resumeBullet}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <input
                      type="url"
                      aria-label={`GitHub repository URL for ${proj.title}`}
                      placeholder="https://github.com/username/repo (optional)"
                      value={repoInputs[proj.id] ?? ''}
                      onChange={(e) => {
                        setRepoInputs((prev) => ({ ...prev, [proj.id]: e.target.value }));
                        if (verifyErrors[proj.id]) {
                          setVerifyErrors((prev) => {
                            const next = { ...prev };
                            delete next[proj.id];
                            return next;
                          });
                        }
                      }}
                      className="w-full min-h-[38px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                    <input
                      type="text"
                      aria-label={`Implementation notes for ${proj.title}`}
                      placeholder="Key implementation note (e.g. used HNSW index + Redis ZSET)"
                      value={notesInputs[proj.id] ?? ''}
                      onChange={(e) =>
                        setNotesInputs((prev) => ({ ...prev, [proj.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !isBusy) {
                          e.preventDefault();
                          handleRunVerification(proj);
                        }
                      }}
                      className="w-full min-h-[38px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />

                    {errMsg && (
                      <div
                        role="alert"
                        className="flex items-start justify-between gap-2 text-xs text-red-700 dark:text-red-400 font-medium"
                      >
                        <div className="flex items-start gap-1.5">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{errMsg}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRunVerification(proj)}
                          className="inline-flex items-center gap-1 underline shrink-0"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Retry
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRunVerification(proj)}
                      className="min-h-[42px] w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-xs font-medium transition-colors"
                    >
                      Verify Repo &amp; Sync to Resume
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
