import React from 'react';
import { HelpCircle } from 'lucide-react';

interface TooltipProps {
  content: string;
  label?: string;
  align?: 'left' | 'center' | 'right';
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  label = 'More information',
  align = 'center',
}) => {
  const alignClasses =
    align === 'left'
      ? 'left-0'
      : align === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <span className="relative inline-flex items-center group align-middle">
      <button
        type="button"
        aria-label={label}
        className="inline-flex items-center justify-center text-slate-600 hover:text-violet-700 dark:text-slate-400 dark:hover:text-violet-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-sm"
      >
        <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <span
        role="tooltip"
        className={`pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute bottom-full ${alignClasses} mb-2 w-56 max-w-[80vw] p-2.5 rounded-lg bg-[#0B1120] text-slate-100 text-[11px] leading-snug shadow-lg z-40 border border-slate-700/90 text-left font-normal`}
      >
        {content}
      </span>
    </span>
  );
};
