import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import { ChevronLeft } from '../components/Icons.jsx';
import { getSubject } from '../mock/api.js';

export default function SubjectDetail() {
  const { id } = useParams();
  const [subject, setSubject] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setSubject(null);
    setError('');
    getSubject(id).then(setSubject).catch((e) => setError(e.message));
  }, [id]);

  let lead = 'Memuat…';
  if (subject) lead = `${subject.images.length} citra training`;
  else if (error) lead = '';

  return (
    <>
      <Link to="/" className="mb-5 inline-flex items-center gap-1 text-[14.5px] font-medium no-underline hover:underline">
        <ChevronLeft /> Daftar subjek
      </Link>
      <PageHead title={id} lead={lead}>
        {!error && (
          <Link to="/tambah" state={{ subjectId: id }} className="btn btn-lg btn-outline">
            Tambah citra
          </Link>
        )}
      </PageHead>
      <hr className="mt-10 mb-6 border-ink" />
      {error && <p className="alert alert-error">{error}</p>}
      {!error && (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 sm:gap-x-5 lg:grid-cols-6">
          {!subject &&
            Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <div className="face-frame animate-pulse" />
              </li>
            ))}
          {subject?.images.map((src, i) => (
            <li key={i}>
              <div className="face-frame">
                <img src={src} alt={`${id}, citra ${i + 1}`} loading="lazy" />
              </div>
              <span className="mt-1.5 block text-[12.5px] text-ink-2">{String(i + 1).padStart(2, '0')}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
