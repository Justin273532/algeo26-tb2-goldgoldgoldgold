import { useEffect, useState } from 'react';
import Dropzone from '../components/Dropzone.jsx';
import Equation from '../components/Equation.jsx';
import StatRows from '../components/StatRows.jsx';
import { ArrowRight } from '../components/Icons.jsx';
import { recognize } from '../api.js';
import { useModel } from '../context/ModelContext.jsx';
import { checkImageFile, decodeImage, num, pct, texNum } from '../format.js';

const FRAME = 'face-frame flex items-center justify-center border-frame';
const CAPTION = 'mt-2.5 text-[13px] text-ink-2';

export default function Recognize() {
  const { status, updating, error: modelError } = useModel();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [result, setResult] = useState(null);
  const [fileError, setFileError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const choose = async ([f]) => {
    setResult(null);
    setError('');
    const problem = checkImageFile(f);
    if (problem) {
      setFileError(problem);
      return;
    }
    try {
      const url = await decodeImage(f);
      setFile(f);
      setPreview(url);
      setFileError('');
    } catch (e) {
      setFileError(e.message);
    }
  };

  const run = async () => {
    if (!file) return;
    if (!status || modelError) {
      setError(modelError || 'Model belum siap digunakan. Coba lagi sebentar.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      setResult(await recognize(file));
    } catch (e) {
      setError(e.message || 'Pengenalan gagal.');
    } finally {
      setBusy(false);
    }
  };

  const tau = result?.tau ?? status?.tau;
  const rejectUnknown = result?.rejectUnknown ?? status?.rejectUnknown;
  const k = result?.k ?? status?.k;
  const eta = result?.eta ?? status?.eta;

  return (
    <div className="grid items-start gap-10 md:grid-cols-[360px_minmax(0,1fr)] md:gap-14">
      <section className="space-y-5">
        <h1>Kenali Wajah</h1>
        <p className="mt-3.5 mb-8 text-[17px] text-ink-2">Unggah satu citra wajah yang sudah dipotong.</p>

        <Dropzone
          title="Unggah citra wajah ke sini"
          onFiles={choose}
          preview={
            file && (
              <div className="flex min-w-0 items-center gap-4 text-left">
                <img src={preview} alt="" className="h-[90px] w-[72px] shrink-0 border border-line-soft object-cover" />
                <div>
                  <p className="font-mono text-[14.5px] font-semibold break-all">{file.name}</p>
                  <p className="mt-1 text-[12.5px] text-ink-2">Klik untuk mengganti</p>
                </div>
              </div>
            )
          }
        />
        {fileError && (
          <p className="error-text" role="alert">
            {fileError}
          </p>
        )}

        {error && (
          <p className="alert alert-error" role="alert">
            {error}
          </p>
        )}

        <button type="button" className="btn btn-lg" disabled={!file || busy || updating} onClick={run}>
          {busy && <span className="spinner" aria-hidden="true" />}
          {busy ? 'Mengenali…' : 'Mulai pengenalan'}
        </button>
        {updating && <p className="hint">Model sedang diperbarui.</p>}
      </section>

      <section className="space-y-6" aria-live="polite">
        <hr className="mb-5 border-ink" />
        <div className="grid grid-cols-[minmax(0,244px)_auto_minmax(0,244px)] items-center gap-3 sm:gap-6">
          <figure>
            <div className={FRAME}>{preview && <img src={preview} alt="Citra kueri" />}</div>
            <figcaption className={CAPTION}>Citra kueri</figcaption>
          </figure>
          <span className="mb-6 inline-flex text-brand [&_svg]:w-7 sm:[&_svg]:w-11">
            <ArrowRight />
          </span>
          <figure>
            <div className={FRAME}>
              {result ? (
                <img
                  src={result.matchImage}
                  alt={`Citra training terdekat, ${result.subjectId}`}
                  className={result.recognized ? '' : 'opacity-45 grayscale'}
                />
              ) : (
                <span className="text-3xl font-light text-ink-2">?</span>
              )}
            </div>
            <figcaption className={CAPTION}>Citra training terdekat</figcaption>
          </figure>
        </div>

        {result && (
          <div className="flex flex-wrap items-baseline gap-3.5 pt-3.5">
            <span className={`text-[14.5px] font-semibold ${result.recognized ? 'text-ok' : 'text-danger'}`}>
              {result.recognized ? 'Dikenali sebagai' : 'Wajah tidak dikenali'}
            </span>
            {result.recognized ? (
              <span className="font-mono text-3xl leading-none font-semibold">{result.subjectId}</span>
            ) : (
              <span className="text-lg leading-none font-semibold text-ink-2">
                terdekat: <span className="font-mono">{result.subjectId}</span>
              </span>
            )}
          </div>
        )}

        <Equation
          number={1}
          tex={
            result
              ? String.raw`d = \min_i \lVert \Omega_q - \Omega_i \rVert = ${texNum(result.distance)}`
              : String.raw`d = \min_i \lVert \Omega_q - \Omega_i \rVert`
          }
        >
          {rejectUnknown && tau != null ? `Dikenali bila d ≤ τ = ${num(tau)}` : 'Ambang τ nonaktif'}
        </Equation>

        <StatRows
          rows={[
            ...(result
              ? [
                  ['Jarak Euclidean d', num(result.distance)],
                  ['Waktu pengenalan', `${result.timeMs} ms`],
                ]
              : []),
            [
              <span key="k">
                Komponen utama <i>k</i>
              </span>,
              k ?? '–',
            ],
            [
              <span key="eta">
                Variansi dipertahankan <i>η</i>(<i>k</i>)
              </span>,
              eta != null ? pct(eta) : '–',
            ],
          ]}
        />
      </section>
    </div>
  );
}
