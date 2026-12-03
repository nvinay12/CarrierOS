import React from 'react';

interface FormattedAiTextProps {
  text: string;
}

function renderInline(line: string): React.ReactNode[] {
  const tokens = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-[#0D1426] font-mono text-[11px] text-violet-800 dark:text-violet-300 border border-transparent dark:border-slate-800"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

export const FormattedAiText: React.FC<FormattedAiTextProps> = ({ text }) => {
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2.5 text-xs leading-relaxed">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);

        // Heading check (#, ##, ###)
        if (lines.length === 1 && /^#{1,3}\s+/.test(lines[0])) {
          const clean = lines[0].replace(/^#{1,3}\s+/, '');
          return (
            <h4
              key={bIdx}
              className="text-xs font-semibold text-slate-900 dark:text-slate-100 pt-0.5"
            >
              {renderInline(clean)}
            </h4>
          );
        }

        // Bullet list check (- or *)
        const isBulletList = lines.every((l) => /^[-*•]\s+/.test(l));
        if (isBulletList) {
          return (
            <ul key={bIdx} className="space-y-1.5 list-disc pl-4 text-slate-700 dark:text-slate-300">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInline(line.replace(/^[-*•]\s+/, ''))}</li>
              ))}
            </ul>
          );
        }

        // Numbered list check (1., 2.)
        const isNumberList = lines.every((l) => /^\d+\.\s+/.test(l));
        if (isNumberList) {
          return (
            <ol
              key={bIdx}
              className="space-y-1.5 list-decimal pl-4 text-slate-700 dark:text-slate-300"
            >
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInline(line.replace(/^\d+\.\s+/, ''))}</li>
              ))}
            </ol>
          );
        }

        // Mixed lines (heading + list or paragraphs)
        return (
          <div key={bIdx} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              if (/^#{1,3}\s+/.test(line)) {
                return (
                  <h4
                    key={lIdx}
                    className="text-xs font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {renderInline(line.replace(/^#{1,3}\s+/, ''))}
                  </h4>
                );
              }
              if (/^[-*•]\s+/.test(line)) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="text-violet-600 dark:text-violet-400 font-bold">•</span>
                    <span>{renderInline(line.replace(/^[-*•]\s+/, ''))}</span>
                  </div>
                );
              }
              return <p key={lIdx}>{renderInline(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
};
