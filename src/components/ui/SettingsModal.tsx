import React, { useEffect, useRef, useState } from 'react';
import { X, Sun, Moon, Download, Upload, RotateCcw, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { CareerGraph, ThemeMode } from '../../types/careeros';
import { isValidCareerGraph, safeJsonDownload, sanitizeImportedGraph } from '../../utils/storage';

interface SettingsModalProps {
  open: boolean;
  graph: CareerGraph;
  theme: ThemeMode;
  hasPersonalWorkspace?: boolean;
  onboardingDismissed?: boolean;
  onRestoreOnboarding?: () => void;
  onStartOnboarding?: () => void;
  onSwitchToPersonal?: () => void;
  onSwitchToSample?: () => void;
  onClose: () => void;
  onToggleTheme: (next: ThemeMode) => void;
  onUpdateProfile: (profile: {
    studentName: string;
    studentEmail: string;
    collegeYear: string;
    university: string;
    portfolioUrl: string;
  }) => void;
  onImportGraph: (imported: CareerGraph) => void;
  onRequestReset: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  graph,
  theme,
  hasPersonalWorkspace,
  onboardingDismissed,
  onRestoreOnboarding,
  onStartOnboarding,
  onSwitchToPersonal,
  onSwitchToSample,
  onClose,
  onToggleTheme,
  onUpdateProfile,
  onImportGraph,
  onRequestReset,
}) => {
  const [name, setName] = useState(graph.studentName);
  const [email, setEmail] = useState(graph.studentEmail);
  const [year, setYear] = useState(graph.collegeYear);
  const [university, setUniversity] = useState(graph.university);
  const [portfolioUrl, setPortfolioUrl] = useState(graph.portfolioUrl ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [importError, setImportError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      setName(graph.studentName);
      setEmail(graph.studentEmail);
      setYear(graph.collegeYear);
      setUniversity(graph.university);
      setPortfolioUrl(graph.portfolioUrl ?? '');
      setErrors({});
      setImportError(null);
      setSavedNotice(false);
      document.body.style.overflow = 'hidden';
      const timer = setTimeout(() => closeBtnRef.current?.focus(), 20);
      return () => {
        clearTimeout(timer);
        document.body.style.overflow = '';
        previousFocusRef.current?.focus?.();
      };
    }
  }, [open, graph]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) nextErrors.name = 'Full name is required.';
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (!year.trim()) nextErrors.year = 'Academic year or track is required.';
    if (!university.trim()) nextErrors.university = 'Institution name is required.';
    if (portfolioUrl.trim()) {
      try {
        const parsed = new URL(portfolioUrl.trim());
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          nextErrors.portfolioUrl = 'URL must start with https:// or http://';
        }
      } catch {
        nextErrors.portfolioUrl = 'Enter a valid portfolio or GitHub URL.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onUpdateProfile({
      studentName: name.trim(),
      studentEmail: email.trim(),
      collegeYear: year.trim(),
      university: university.trim(),
      portfolioUrl: portfolioUrl.trim(),
    });
    setErrors({});
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleExportJson = () => {
    const slug = graph.studentName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'student';
    safeJsonDownload(
      `careeros-graph-${slug}.json`,
      JSON.stringify(graph, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setImportError('Backup file is too large (maximum 1 MB).');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!isValidCareerGraph(parsed)) {
        setImportError('Selected file is not a valid CareerOS Graph JSON export.');
        return;
      }
      onImportGraph({ ...sanitizeImportedGraph(parsed), isSampleData: false });
      onClose();
    } catch {
      setImportError('Unable to parse JSON file. Please select a valid .json backup.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040711]/75 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2
              id="settings-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Workspace & Student Profile Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Customize your living resume identity, appearance, and Career Graph backup.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Appearance */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Appearance</p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onToggleTheme('light')}
              className={`min-h-[42px] flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                theme === 'light'
                  ? 'border-violet-600 bg-violet-50 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light Mode
            </button>
            <button
              type="button"
              onClick={() => onToggleTheme('dark')}
              className={`min-h-[42px] flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                theme === 'dark'
                  ? 'border-violet-500 bg-violet-600/15 text-violet-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark Navy
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-4 pt-1">
            {graph.isSampleData && onSwitchToPersonal && (
              <button
                type="button"
                onClick={onSwitchToPersonal}
                className="text-xs font-semibold text-amber-800 dark:text-amber-300 hover:underline"
              >
                {hasPersonalWorkspace ? 'Switch to My Workspace' : 'Create My Workspace'}
              </button>
            )}
            {!graph.isSampleData && onSwitchToSample && (
              <button
                type="button"
                onClick={onSwitchToSample}
                className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline"
              >
                Explore Sample Workspace (keeps yours safe)
              </button>
            )}
            {onboardingDismissed && onRestoreOnboarding && (
              <button
                type="button"
                onClick={() => {
                  onRestoreOnboarding();
                  onClose();
                }}
                className="text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
              >
                Show Quick Start checklist again
              </button>
            )}
            {onStartOnboarding && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartOnboarding();
                }}
                className="text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
              >
                {graph.isSampleData ? 'Run Personal Setup Wizard' : 'Run 4-step setup wizard'}
              </button>
            )}
          </div>
        </div>

        {/* Student Profile Form */}
        <form onSubmit={handleSaveProfile} className="space-y-3.5 pt-4 border-t border-slate-200 dark:border-slate-800" noValidate>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Student Identity (Synced to Profile & Agent)
            </p>
            {graph.isSampleData && (
              <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                Demo Data Active
              </span>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="settings-name" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Full Name
              </label>
              <input
                id="settings-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
              {errors.name && <p className="text-[11px] text-red-600 dark:text-red-400">{errors.name}</p>}
            </div>

            <div className="space-y-1">
              <label htmlFor="settings-email" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Email
              </label>
              <input
                id="settings-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
              {errors.email && <p className="text-[11px] text-red-600 dark:text-red-400">{errors.email}</p>}
            </div>

            <div className="space-y-1">
              <label htmlFor="settings-year" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Year / Degree
              </label>
              <input
                id="settings-year"
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
              {errors.year && <p className="text-[11px] text-red-600 dark:text-red-400">{errors.year}</p>}
            </div>

            <div className="space-y-1">
              <label htmlFor="settings-uni" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                University / College
              </label>
              <input
                id="settings-uni"
                type="text"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
              {errors.university && (
                <p className="text-[11px] text-red-600 dark:text-red-400">{errors.university}</p>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="settings-portfolio" className="text-xs font-medium text-slate-700 dark:text-slate-300">
              GitHub / Portfolio URL (optional)
            </label>
            <input
              id="settings-portfolio"
              type="url"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              placeholder="https://github.com/username"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
            />
            {errors.portfolioUrl && (
              <p className="text-[11px] text-red-600 dark:text-red-400">{errors.portfolioUrl}</p>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="submit"
              className="min-h-[38px] px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              Save Profile
            </button>
            {savedNotice && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Profile saved
              </span>
            )}
          </div>
        </form>

        {/* Data Backup & Reset */}
        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Career Graph Data & Backup (Stored Locally in Browser)
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export Graph JSON
            </button>

            <label className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Import Graph JSON
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileImport}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestReset();
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 text-xs font-medium text-red-700 dark:text-red-400 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Demo Data
            </button>
          </div>

          {importError && (
            <div role="alert" className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{importError}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
