import { ChevronLeft, ChevronRight } from './Icons.jsx';

const btn = 'btn btn-outline h-10 px-4 text-sm font-medium';

export default function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Halaman subjek" className="mt-10 flex items-center justify-center gap-3 sm:gap-6">
      <button type="button" className={btn} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft /> Sebelumnya
      </button>
      <span className="text-[13px] sm:text-[14.5px]">
        Halaman <strong>{page}</strong> dari {pages}
      </span>
      <button type="button" className={btn} disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Berikutnya <ChevronRight />
      </button>
    </nav>
  );
}
