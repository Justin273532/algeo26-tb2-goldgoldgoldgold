import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Dropzone from '../components/Dropzone.jsx';
import PageHead from '../components/PageHead.jsx';
import StatRows from '../components/StatRows.jsx';
import { CloseIcon } from '../components/Icons.jsx';
import { addImages, getSubjects } from '../api.js';
import { useModel } from '../context/ModelContext.jsx';
import { checkImageFile, decodeImage } from '../format.js';

const MODES = [
  ['existing', 'Subjek terdaftar'],
  ['new', 'Subjek baru'],
];

export default function AddDataset() {
  const location = useLocation();
  const { status, setStatus, updating, setUpdating } = useModel();
  const [mode, setMode] = useState('existing');
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState(location.state?.subjectId || '');
  const [newName, setNewName] = useState('');
  const [items, setItems] = useState([]);
  const [fileErrors, setFileErrors] = useState([]);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [decodingCount, setDecodingCount] = useState(0);

  const mountedRef = useRef(true);
  const activeUrlsRef = useRef(new Set());
  const decodingRef = useRef(0);
  const submittingRef = useRef(false);

  const isDecoding = decodingCount > 0;
  const busy = updating || isDecoding;

  const revokeUrl = (url) => {
    if (activeUrlsRef.current.delete(url)) {
      URL.revokeObjectURL(url);
    }
  };

  useEffect(() => {
    let cancelled = false;
    getSubjects()
      .then((list) => {
        if (cancelled) return;
        setSubjects(list);
        setError((prev) => (prev === 'Daftar subjek gagal dimuat.' ? '' : prev));
      })
      .catch(() => {
        if (!cancelled) setError('Daftar subjek gagal dimuat.');
      });
    return () => {
      cancelled = true;
    };
  }, [status?.version]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      activeUrlsRef.current.clear();
    };
  }, []);

  const addFiles = async (files) => {
    if (!files?.length || submittingRef.current || updating) return;

    const isFreshDrop = decodingRef.current === 0;
    decodingRef.current += 1;
    setDecodingCount((c) => c + 1);
    if (isFreshDrop) {
      setFileErrors([]);
    }
    setDone(null);

    const problems = [];
    const accepted = [];
    try {
      for (const f of files) {
        if (!mountedRef.current || submittingRef.current) break;
        const problem = checkImageFile(f);
        if (problem) {
          problems.push(problem);
          continue;
        }
        try {
          const url = await decodeImage(f);
          if (!mountedRef.current || submittingRef.current) {
            URL.revokeObjectURL(url);
            break;
          }
          activeUrlsRef.current.add(url);
          accepted.push({ file: f, url });
        } catch (e) {
          if (!mountedRef.current || submittingRef.current) break;
          problems.push(e.message);
        }
      }

      if (!mountedRef.current || submittingRef.current) {
        accepted.forEach((it) => revokeUrl(it.url));
        return;
      }

      if (problems.length) {
        setFileErrors((prev) => [...prev, ...problems]);
      }

      if (accepted.length) {
        setItems((prev) => [...prev, ...accepted]);
        setError('');
      }
    } finally {
      decodingRef.current = Math.max(0, decodingRef.current - 1);
      if (mountedRef.current) {
        setDecodingCount((c) => Math.max(0, c - 1));
      }
    }
  };

  const remove = (url) => {
    if (submittingRef.current || updating) return;
    revokeUrl(url);
    setItems((prev) => prev.filter((it) => it.url !== url));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || updating || decodingRef.current > 0) return;

    setError('');
    setDone(null);
    if (mode === 'existing' && !subjectId) return setError('Pilih subjek tujuan terlebih dahulu.');
    if (mode === 'new' && !newName.trim()) return setError('Nama subjek baru tidak boleh kosong.');
    if (!items.length) return setError('Pilih minimal satu citra wajah.');

    const targetMode = mode;
    const targetSubjectId = subjectId;
    const targetNewName = newName;
    const submitted = [...items];
    const submittedUrls = new Set(submitted.map((it) => it.url));

    submittingRef.current = true;
    setUpdating(true);
    try {
      const res = await addImages({
        subjectId: targetMode === 'existing' ? targetSubjectId : undefined,
        newSubject: targetMode === 'new' ? targetNewName : undefined,
        files: submitted.map((it) => it.file),
      });
      setStatus(res.status);
      submitted.forEach((it) => revokeUrl(it.url));
      if (!mountedRef.current) return;
      setDone(res);
      setFileErrors([]);
      setItems((prev) => prev.filter((it) => !submittedUrls.has(it.url)));
      setNewName('');
      if (targetMode === 'new') {
        setMode('existing');
        setSubjectId(res.subjectId);
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err.message || 'Penyimpanan gagal.');
      }
    } finally {
      submittingRef.current = false;
      setUpdating(false);
    }
  };

  return (
    <>
      <PageHead title="Tambah Dataset" lead="Model dilatih ulang otomatis setelah citra disimpan." />

      <div className="grid items-start gap-10 md:grid-cols-[minmax(0,1fr)_352px] md:gap-14">
        <form onSubmit={submit} noValidate className="space-y-6">
          <hr className="mb-7 border-ink" />

          <fieldset className="min-w-0" disabled={updating}>
            <legend className="label">Tujuan citra</legend>
            <div role="radiogroup" className="flex rounded-[2px] border border-ink-2 sm:inline-flex">
              {MODES.map(([value, label], i) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={mode === value}
                  disabled={updating}
                  onClick={() => {
                    setMode(value);
                    setError('');
                  }}
                  className={`h-[46px] flex-1 cursor-pointer px-3 text-[15px] transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none sm:px-5 ${
                    i > 0 ? 'border-l border-ink-2' : ''
                  } ${mode === value ? 'bg-cta font-semibold text-page' : 'bg-page font-medium text-ink hover:bg-soft'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          {mode === 'existing' ? (
            <label className="block">
              <span className="label">Subjek</span>
              <select
                className="select"
                value={subjectId}
                disabled={updating}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setError('');
                }}
              >
                <option value="">— Pilih subjek —</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id} · {s.count} citra
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="block">
              <span className="label">Nama subjek baru</span>
              <input
                className="input"
                value={newName}
                maxLength={40}
                disabled={updating}
                placeholder="mis. s51"
                onChange={(e) => {
                  setNewName(e.target.value);
                  setError('');
                }}
              />
            </label>
          )}

          <div>
            <span className="label">Citra wajah</span>
            <Dropzone multiple title="Masukkan citra wajah ke sini" onFiles={addFiles} disabled={updating} />
            {fileErrors.map((m, i) => (
              <p key={`${i}-${m}`} className="error-text">
                {m}
              </p>
            ))}
            {items.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-3">
                {items.map((it) => (
                  <li key={it.url} className="relative w-20">
                    <img src={it.url} alt={it.file.name} className="h-[100px] w-20 border border-line-soft object-cover" />
                    <button
                      type="button"
                      aria-label={`Hapus ${it.file.name}`}
                      onClick={() => remove(it.url)}
                      disabled={updating}
                      className="absolute top-1 right-1 grid size-6 cursor-pointer place-items-center rounded-[2px] bg-page/85 text-ink hover:bg-danger hover:text-page disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <CloseIcon />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {error && (
            <p className="alert alert-error" role="alert">
              {error}
            </p>
          )}
          {updating && (
            <p className="alert alert-info" role="status">
              Menghitung ulang mean face, SVD, dan proyeksi…
            </p>
          )}
          {done && (
            <p className="alert alert-success" role="status">
              {done.added} citra ditambahkan ke {done.subjectId}. Model diperbarui ke v{done.status.version}.
            </p>
          )}

          <button type="submit" className="btn btn-lg" disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            {updating
              ? 'Memperbarui model…'
              : isDecoding
                ? 'Memeriksa citra…'
                : `Simpan & perbarui model${items.length ? ` (${items.length})` : ''}`}
          </button>
        </form>

        <aside className="[&_dl]:border-t-0">
          <hr className="border-ink" />
          <StatRows
            rows={[
              ['Versi model', status ? `v${status.version}` : '–'],
              ['Subjek', status?.subjectCount ?? '–'],
              [
                <span key="m">
                  Citra training <i>M</i>
                </span>,
                status?.imageCount ?? '–',
              ],
            ]}
          />
        </aside>
      </div>
    </>
  );
}
