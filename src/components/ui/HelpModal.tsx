import React, { useEffect, useRef, useState } from 'react';
import { X, Keyboard, Compass, Send, CheckCircle2 } from 'lucide-react';
import type { FeedbackSubmission } from '../../types/careeros';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitFeedback: (item: FeedbackSubmission) => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ open, onClose, onSubmitFeedback }) => {
  const [category, setCategory] = useState<FeedbackSubmission['category']>('feature');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    const timer = setTimeout(() => closeBtnRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
      previousFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      setError('Please enter your feedback or suggestion before sending.');
      return;
    }
    onSubmitFeedback({
      id: `fb-${Date.now()}`,
      category,
      message: message.trim(),
      createdAt: new Date().toISOString(),
    });
    setMessage('');
    setError(null);
    setSubmitted(true);
    setTimeout(() => setSubmitted(false), 3000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040711]/75 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl bg-white dark:bg-[#11182B] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2
              id="help-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              CareerOS Guide, Shortcuts & Feedback
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              How the interconnected Student Career Graph works.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close help"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* How CareerOS Works */}
        <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
            <Compass className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            <span>Closed-Loop Workflow</span>
          </div>
          <ol className="list-decimal pl-4 space-y-1.5">
            <li>
              <strong className="text-slate-900 dark:text-slate-100">Calibrate (1. Discover):</strong>{' '}
              Pick your North Star role and customize skills in your live vector.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">Close Gaps (2–3. Roadmap & Learn):</strong>{' '}
              Pass Concept Defense quizzes to push skills past the 65% milestone threshold.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">Verify Proof-of-Work (4. Build):</strong>{' '}
              Submit repos for Gemini architecture review, auto-injecting bullets into{' '}
              <strong className="text-slate-900 dark:text-slate-100">6. Pro Identity</strong>.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">Convert Placements (5 & 7):</strong>{' '}
              Join fit-ranked hackathons, paste any custom JD, and practice AI mock interviews.
            </li>
          </ol>
        </div>

        {/* Keyboard Shortcuts */}
        <div className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Keyboard className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            <span>Keyboard Shortcuts</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Switch Block 1–7</span>
              <kbd className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                Alt + 1..7
              </kbd>
            </div>
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Focus AI Agent</span>
              <kbd className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                Ctrl / ⌘ + K
              </kbd>
            </div>
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Close Dialog / Drawer</span>
              <kbd className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                Esc
              </kbd>
            </div>
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Open Settings</span>
              <kbd className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                Alt + S
              </kbd>
            </div>
          </div>
        </div>

        {/* Feedback Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800"
          noValidate
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Share Product Feedback
            </p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Saved locally in browser log
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['feature', 'Feature Idea'],
                ['bug', 'Bug Report'],
                ['content', 'Role / Track Content'],
                ['general', 'General'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setCategory(val)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                  category === val
                    ? 'border-violet-600 bg-violet-50 text-violet-800 dark:bg-violet-600/15 dark:text-violet-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <textarea
            rows={2}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Tell us what would make CareerOS sharper for your internship prep..."
            aria-label="Feedback message"
            className="w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1426] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
          />

          {error && <p className="text-[11px] text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex items-center justify-between gap-2">
            <button
              type="submit"
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              Save Feedback
            </button>
            {submitted && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Feedback recorded
              </span>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
