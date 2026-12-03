import { ArrowLeft, ArrowRight } from 'lucide-react';

const buttonClass = 'inline-flex min-w-9 items-center justify-center gap-1 rounded-lg border border-blue-100 bg-white px-2.5 py-2 text-sm font-semibold text-blue-800 enabled:hover:border-blue-400 disabled:opacity-40 aria-[current=page]:bg-blue-700 aria-[current=page]:text-white';

export default function PaginationBar({ page, totalPages, onChange }: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;

  const visiblePages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((number) => number > 0 && number <= totalPages)
    .sort((a, b) => a - b);

  return (
    <nav aria-label="Question pagination" className="flex flex-wrap items-center gap-2">
      <button className={buttonClass} type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ArrowLeft size={14} aria-hidden="true" /> Previous
      </button>
      {visiblePages.map((number, index) => (
        <span key={number} className="inline-flex items-center gap-2">
          {index > 0 && number > visiblePages[index - 1] + 1 && <span aria-hidden="true">…</span>}
          <button className={buttonClass} type="button" aria-label={`Page ${number}`}
            aria-current={page === number ? 'page' : undefined} onClick={() => onChange(number)}>
            {number}
          </button>
        </span>
      ))}
      <button className={buttonClass} type="button" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Next <ArrowRight size={14} aria-hidden="true" />
      </button>
    </nav>
  );
}
