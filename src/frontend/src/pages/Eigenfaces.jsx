import { useEffect, useState } from 'react';
import Equation from '../components/Equation.jsx';
import PageHead from '../components/PageHead.jsx';
import StatRows from '../components/StatRows.jsx';
import { getEigenfaces } from '../api.js';
import { useModel } from '../context/ModelContext.jsx';
import { num, pct } from '../format.js';

const COUNTS = [8, 16, 32];

export default function Eigenfaces() {
  const { status } = useModel();
  const [count, setCount] = useState(16);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getEigenfaces(count)
      .then((d) => {
        setData(d);
        setError('');
      })
      .catch((e) => setError(e.message || 'Eigenfaces gagal dimuat.'));
  }, [count, status?.version]);

  const etaTex = status ? pct(status.eta).replace('%', '\\%').replace(',', '{,}') : '';
  const items = data?.items || Array.from({ length: count }, (_, i) => ({ index: i + 1 }));

  return (
    <>
      <PageHead title="Galeri Eigenfaces" lead="Diurutkan dari singular value terbesar.">
        <label className="block w-full sm:w-[220px]">
          <span className="label">Tampilkan</span>
          <select className="select" value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {COUNTS.map((c) => (
              <option key={c} value={c}>
                {c} eigenface teratas
              </option>
            ))}
          </select>
        </label>
      </PageHead>

      {error && <p className="alert alert-error mb-6">{error}</p>}

      <hr className="mb-5 border-ink" />
      <section className="grid items-start gap-6 sm:grid-cols-[192px_minmax(0,1fr)] sm:gap-10">
        <figure className="w-40 sm:w-auto">
          <div className="face-frame border-frame">{data && <img src={data.meanFace} alt="Mean face" />}</div>
          <figcaption className="mt-2.5 text-[13px] text-ink-2">
            Mean face <i>μ</i>
          </figcaption>
        </figure>
        <div className="space-y-4">
          <Equation
            number={1}
            size="lg"
            tex={String.raw`\mu = \dfrac{1}{M}\displaystyle\sum_{i=1}^{M} \Gamma_i \quad {\small (M = ${status?.imageCount ?? '\\dots'})}`}
          />
          <StatRows
            rows={[
              ['Versi model', status ? `v${status.version}` : '–'],
              [
                <span key="m">
                  Citra training <i>M</i>
                </span>,
                status?.imageCount ?? '–',
              ],
              [
                <span key="k">
                  Komponen dipakai <i>k</i>
                </span>,
                status?.k ?? '–',
              ],
              [
                <span key="eta">
                  Variansi dipertahankan <i>η</i>(<i>k</i>)
                </span>,
                status ? pct(status.eta) : '–',
              ],
            ]}
          />
        </div>
      </section>

      <hr className="mt-10 mb-6 border-ink" />
      <Equation
        number={2}
        size="lg"
        tex={String.raw`\eta(k) = \frac{\sum\limits_{i=1}^{k} \sigma_i^2}{\sum\limits_{j} \sigma_j^2} = \mathbf{${etaTex}} \quad {\small (k = ${status?.k ?? '\\dots'})}`}
      />

      <ul className="mt-8 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-5 sm:gap-y-6 md:grid-cols-6 lg:grid-cols-8">
        {items.map((e) => (
          <li key={e.index}>
            <div className="face-frame border-frame">
              {e.image && <img src={e.image} alt={`Eigenface ${e.index}`} loading="lazy" />}
            </div>
            <div className="mt-2 flex flex-col items-start text-[12.5px] whitespace-nowrap text-ink-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-1">
              <span className="text-sm text-ink">
                <i>u</i>
                <sub>{e.index}</sub>
              </span>
              {e.sigma != null && <span className="font-mono">σ = {num(e.sigma)}</span>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}