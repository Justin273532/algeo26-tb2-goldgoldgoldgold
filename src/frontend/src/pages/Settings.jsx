import { useEffect, useState } from 'react';
import Equation from '../components/Equation.jsx';
import PageHead from '../components/PageHead.jsx';
import StatRows from '../components/StatRows.jsx';
import { saveSettings } from '../api.js';
import { useModel } from '../context/ModelContext.jsx';
import { num, pct, texNum } from '../format.js';

const parseNum = (v) => Number(String(v).trim().replace(',', '.'));

export default function Settings() {
  const { status, setStatus } = useModel();
  const [k, setK] = useState('');
  const [tau, setTau] = useState('');
  const [reject, setReject] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (!status) return;
    setK(String(status.k));
    setTau(num(status.tau));
    setReject(status.rejectUnknown);
  }, [status?.version, status == null]);

  const rank = status?.rank ?? 1;
  const kNum = parseNum(k);
  const tauNum = parseNum(tau);
  let kError = '';
  if (k.trim() === '') kError = 'Isi jumlah komponen k.';
  else if (!Number.isInteger(kNum) || kNum < 1 || kNum > rank) kError = `Harus bilangan bulat 1–${rank}.`;
  const tauError = reject && (tau.trim() === '' || !(tauNum > 0)) ? 'Harus angka lebih besar dari 0.' : '';

  const submit = async (e) => {
    e.preventDefault();
    setMessage(null);
    if (kError || tauError) return;
    setSaving(true);
    try {
      const next = await saveSettings({ k: kNum, tau: tauNum, rejectUnknown: reject });
      setStatus(next);
      setMessage({ type: 'success', text: 'Pengaturan disimpan.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Pengaturan gagal disimpan.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHead
        title="Pengaturan Model"
        lead={
          <>
            Jumlah komponen utama <i>k</i> dan ambang <i>τ</i>.
          </>
        }
      />

      <div className="grid items-start gap-10 md:grid-cols-2 md:gap-14">
        <form onSubmit={submit} noValidate>
          <label className="block">
            <span className="label">
              Jumlah komponen utama (<i>k</i>)
            </span>
            <input
              className="input"
              inputMode="numeric"
              value={k}
              onChange={(e) => setK(e.target.value)}
              aria-invalid={!!kError}
            />
            {kError ? (
              <p className="error-text">{kError}</p>
            ) : (
              <p className="hint">
                Valid: 1–{rank} · <i>η</i>(<i>k</i>) ={' '}
                {status?.etaByK?.[kNum - 1] != null ? pct(status.etaByK[kNum - 1]) : '–'}
              </p>
            )}
          </label>

          <label className="mt-8 flex cursor-pointer items-center gap-2.5 text-[15px] font-semibold">
            <input
              type="checkbox"
              checked={reject}
              onChange={(e) => setReject(e.target.checked)}
              className="size-[18px] accent-brand"
            />
            Tolak wajah tidak dikenal
          </label>

          <label className="mt-6 block">
            <span className="label">
              Ambang jarak <i>τ</i>
            </span>
            <input
              className="input"
              inputMode="decimal"
              value={tau}
              disabled={!reject}
              onChange={(e) => setTau(e.target.value)}
              aria-invalid={!!tauError}
            />
            {tauError && <p className="error-text">{tauError}</p>}
          </label>

          {message && (
            <p className={`alert alert-${message.type} mt-6`} role="status">
              {message.text}
            </p>
          )}

          <button type="submit" className="btn btn-lg mt-7" disabled={saving || !status}>
            {saving && <span className="spinner" aria-hidden="true" />}
            {saving ? 'Menyimpan…' : 'Simpan pengaturan'}
          </button>
        </form>

        <aside className="space-y-4">
          <hr className="mb-5 border-ink" />
          <Equation
            number={1}
            tex={String.raw`\Omega_q = U_k^{\mathsf T}(\Gamma_q - \mu) \quad {\small (k = ${status?.k ?? '\\dots'})}`}
          />
          <Equation
            number={2}
            tex={
              status && !status.rejectUnknown
                ? String.raw`\text{ambang nonaktif: selalu pilih } \arg\min_i d_i`
                : String.raw`d_{\min} > \tau = ${status ? texNum(status.tau) : '\\dots'} \Rightarrow \text{tidak dikenali}`
            }
          />
          <StatRows
            rows={[
              ['Versi model berlaku', status ? `v${status.version}` : '–'],
              [
                <span key="k">
                  <i>k</i> berlaku
                </span>,
                status?.k ?? '–',
              ],
              [
                <span key="r">
                  Batas atas <i>k</i> (rank)
                </span>,
                status?.rank ?? '–',
              ],
              [
                <span key="t">
                  <i>τ</i> berlaku
                </span>,
                status ? (status.rejectUnknown ? num(status.tau) : 'nonaktif') : '–',
              ],
            ]}
          />
        </aside>
      </div>
    </>
  );
}
