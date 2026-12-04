import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

interface EvidenceBreakdown {
  conceptKnowledge: number;
  appliedEvidence: number;
  verifiedExperience: number;
}

interface ScoreExplainerPopoverProps {
  title: string;
  summary: string;
  improvementNote?: string;
  evidenceBreakdown?: EvidenceBreakdown;
  bullets?: string[];
  label?: string;
  align?: 'left' | 'right';
  compact?: boolean;
}

export const ScoreExplainerPopover: React.FC<ScoreExplainerPopoverProps> = ({
  title,
  summary,
  improvementNote,
  evidenceBreakdown,
  bullets,
  label = 'How this score works',
  align = 'left',
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={label}
        className={`inline-flex items-center gap-1 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
          compact
            ? 'p-1 text-slate-600 hover:text-violet-700 dark:text-slate-400 dark:hover:text-violet-400'
            : 'px-2 py-1 text-slate-600 dark:text-slate-400 hover:text-violet-700 dark:hover:text-violet-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        {!compact && <span className="whitespace-nowrap">{label}</span>}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={title}
          className={`absolute top-full mt-2 z-50 w-72 sm:w-80 max-w-[85vw] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] p-4 shadow-xl text-left space-y-3 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{title}</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close score explanation"
              className="p-0.5 rounded text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{summary}</p>

          {evidenceBreakdown && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-[11px]">
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                Evidence Breakdown (Quiz ≠ Mastery)
              </p>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Concept Knowledge (Learn checks)</span>
                <span className="font-mono tabular-nums font-semibold">
                  {evidenceBreakdown.conceptKnowledge}%
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Applied Evidence (Practice &amp; drafts)</span>
                <span className="font-mono tabular-nums font-semibold">
                  {evidenceBreakdown.appliedEvidence}%
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Verified Experience (Build proof)</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    evidenceBreakdown.verifiedExperience >= 65
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {evidenceBreakdown.verifiedExperience}%
                </span>
              </div>
            </div>
          )}

          {bullets && bullets.length > 0 && (
            <ul className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px] text-slate-600 dark:text-slate-300 list-disc pl-4">
              {bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}

          {improvementNote && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-violet-700 dark:text-violet-300 leading-relaxed">
              <span className="font-semibold">What moves this score:</span> {improvementNote}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
