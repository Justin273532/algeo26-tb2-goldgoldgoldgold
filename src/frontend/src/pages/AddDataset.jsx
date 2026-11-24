import { useEffect, useState } from 'react';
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

  useEffect(() => {
    getSubjects()
      .then(setSubjects)
      .catch(() => setError('Daftar subjek gagal dimuat.'));
  }, [status?.version]);

  useEffect(() => () => items.forEach((i) => URL.revokeObjectURL(i.url)), []);

  const addFiles = async (files) => {
    const problems = [];
    const accepted = [];
    for (const f of files) {
      const problem = checkImageFile(f);
      if (problem) {
        problems.push(problem);
        continue;
      }
      try {
        accepted.push({ file: f, url: await decodeImage(f) });
      } catch (e) {
        problems.push(e.message);
      }
    }
    setFileErrors(problems);
    setItems((prev) => [...prev, ...accepted]);
    setDone(null);
    setError('');
  };

  const remove = (idx) => {
    setItems((prev) => {
      URL.revokeObjectURL(prev[idx].url);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setDone(null);
    if (mode === 'existing' && !subjectId) return setError('Pilih subjek tujuan terlebih dahulu.');
    if (mode === 'new' && !newName.trim()) return setError('Nama subjek baru tidak boleh kosong.');
    if (!items.length) return setError('Pilih minimal satu citra wajah.');

    setUpdating(true);
    try {
      const res = await addImages({
        subjectId: mode === 'existing' ? subjectId : undefined,
        newSubject: mode === 'new' ? newName : undefined,
        files: items.map((i) => i.file),
      });
      setStatus(res.status);
      setDone(res);
      setFileErrors([]);
      items.forEach((i) => URL.revokeObjectURL(i.url));
      setItems([]);
      setNewName('');
      if (mode === 'new') {
        setMode('existing');
        setSubjectId(res.subjectId);
      }
    } catch (err) {
      setError(err.message || 'Penyimpanan gagal.');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <>
      <PageHead title="Tambah Dataset" lead="Model dilatih ulang otomatis setelah citra disimpan." />

      <div className="grid items-start gap-10 md:grid-cols-[minmax(0,1fr)_352px] md:gap-14">
        <form onSubmit={submit} noValidate className="space-y-6">
          <hr className="mb-7 border-ink" />

          <fieldset className="min-w-0">
            <legend className="label">Tujuan citra</legend>
            <div role="radiogroup" className="flex rounded-[2px] border border-ink-2 sm:inline-flex">
              {MODES.map(([value, label], i) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={mode === value}
                  onClick={() => {
                    setMode(value);
                    setError('');
                  }}
                  className={`h-[46px] flex-1 cursor-pointer px-3 text-[15px] transition-colors sm:flex-none sm:px-5 ${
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
              <select className="select" value={subjectId} onChange={(e) => {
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
            {fileErrors.map((m) => (
              <p key={m} className="error-text">
                {m}
              </p>
            ))}
            {items.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-3">
                {items.map((it, i) => (
                  <li key={it.url} className="relative w-20">
                    <img src={it.url} alt={it.file.name} className="h-[100px] w-20 border border-line-soft object-cover" />
                    <button
                      type="button"
                      aria-label={`Hapus ${it.file.name}`}
                      onClick={() => remove(i)}
                      disabled={updating}
                      className="absolute top-1 right-1 grid size-6 cursor-pointer place-items-center rounded-[2px] bg-page/85 text-ink hover:bg-danger hover:text-page"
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

          <button type="submit" className="btn btn-lg" disabled={updating}>
            {updating && <span className="spinner" aria-hidden="true" />}
            {updating ? 'Memperbarui model…' : `Simpan & perbarui model${items.length ? ` (${items.length})` : ''}`}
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