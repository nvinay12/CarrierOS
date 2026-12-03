import React from 'react';

interface SkeletonBlockProps {
  lines?: number;
  label?: string;
}

export const SkeletonBlock: React.FC<SkeletonBlockProps> = ({
  lines = 3,
  label = 'Loading response...',
}) => {
  return (
    <div
      role="status"
      aria-label={label}
      className="space-y-2.5 py-2 animate-pulse"
    >
      <div className="h-3 w-1/3 rounded bg-slate-200 dark:bg-slate-700/80" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={`h-2.5 rounded bg-slate-200/80 dark:bg-slate-800/90 ${
            idx === lines - 1 ? 'w-3/4' : 'w-full'
          }`}
        />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
};
