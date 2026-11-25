import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import Pagination from '../components/Pagination.jsx';
import { getSubjects } from '../api.js';
import { useModel } from '../context/ModelContext.jsx';

const PER_PAGE = 20;
const GRID = 'mt-10 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-8 lg:grid-cols-5';

export default function Subjects() {
  const { status } = useModel();
  const [subjects, setSubjects] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    getSubjects()
      .then(setSubjects)
      .catch((e) => setError(e.message || 'Daftar subjek gagal dimuat.'));
  }, [status?.version]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (subjects || []).filter((s) => s.id.toLowerCase().includes(q));
  }, [subjects, query]);

  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * PER_PAGE, current * PER_PAGE);
  const imageCount = status?.imageCount ?? 0;

  return (
    <>
      <PageHead
        title="Daftar Subjek"
        lead={subjects ? `${subjects.length} subjek dan ${imageCount} citra training.` : error ? '' : 'Memuat subjek…'}
      >
        <div className="flex w-full gap-3.5 sm:w-auto lg:hidden">
          <Link to="/kenali" className="btn btn-lg flex-1 px-3.5 whitespace-nowrap sm:flex-none sm:px-6">
            Kenali wajah
          </Link>
          <Link to="/tambah" className="btn btn-lg btn-outline flex-1 px-3.5 whitespace-nowrap sm:flex-none sm:px-6">
            Tambah dataset
          </Link>
        </div>
      </PageHead>

      <label className="block max-w-[480px]">
        <span className="label">Cari subjek</span>
        <input
          className="input h-[54px]"
          type="search"
          placeholder="ID subjek, mis. s07"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
      </label>

      <hr className="mt-10 border-ink" />

      {error && <p className="alert alert-error mt-6">{error}</p>}

      {subjects && shown.length === 0 && (
        <p className="mt-6 text-ink-2">Tidak ada subjek yang cocok dengan “{query}”.</p>
      )}

      <ul className={GRID}>
        {!subjects &&
          !error &&
          Array.from({ length: 10 }, (_, i) => (
            <li key={i}>
              <div className="face-frame animate-pulse" />
            </li>
          ))}
        {shown.map((s) => (
          <li key={s.id}>
            <Link to={`/subjek/${encodeURIComponent(s.id)}`} className="group block text-ink no-underline">
              <div className="face-frame transition-colors group-hover:border-brand">
                <img src={s.cover} alt={`Citra wajah ${s.id}`} loading="lazy" />
              </div>
              <div className="mt-2.5 flex items-baseline justify-between">
                <span className="font-mono text-[17px] font-semibold group-hover:text-brand">{s.id}</span>
                <span className="font-mono text-[12.5px] text-ink-2">{s.count} citra</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <Pagination
        page={current}
        pages={pages}
        onChange={(p) => {
          setPage(p);
          window.scrollTo(0, 0);
        }}
      />
    </>
  );
}
