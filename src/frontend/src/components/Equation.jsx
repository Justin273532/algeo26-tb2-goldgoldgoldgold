import { useMemo } from 'react';
import katex from 'katex';

export default function Equation({ tex, number, children, size = 'md' }) {
  const html = useMemo(
    () => katex.renderToString(tex, { displayMode: false, throwOnError: false }),
    [tex],
  );
  return (
    <div className="flex items-center gap-5 bg-brand-soft px-4 py-3.5 sm:px-6 sm:py-[18px]">
      <div className="no-scrollbar min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
        <span className={`eq-math ${size === 'lg' ? 'eq-lg' : ''}`} dangerouslySetInnerHTML={{ __html: html }} />
        {children && <div className="mt-1 text-[14.5px] text-ink-2">{children}</div>}
      </div>
      {number != null && <span className="shrink-0 font-serif text-base">({number})</span>}
    </div>
  );
}
