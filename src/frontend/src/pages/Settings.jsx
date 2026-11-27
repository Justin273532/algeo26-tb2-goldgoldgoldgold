import { useEffect, useRef, useState } from 'react';
import Equation from '../components/Equation.jsx';
import PageHead from '../components/PageHead.jsx';
import StatRows from '../components/StatRows.jsx';
import { saveSettings } from '../api.js';
import { useModel } from '../context/ModelContext.jsx';
import { num, pct, texNum } from '../format.js';

const tauFormatter = new Intl.NumberFormat('id-ID', {
  useGrouping: false,
  maximumFractionDigits: 20,
});

export function formatTauInput(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  if (value === 0) return '0';
  const formatted = tauFormatter.format(value);
  if (formatted !== '0' && formatted !== '-0') return formatted;
  return String(value).replace('.', ',');
}

export function parseK(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!/^\d+$/.test(trimmed)) return Number.NaN;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : Number.NaN;
}

export function parseTau(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || !/^[+-]?[\d.,]+$/.test(trimmed)) return Number.NaN;

  let sign = '';
  let body = trimmed;
  if (body[0] === '+' || body[0] === '-') {
    sign = body[0];
    body = body.slice(1);
  }
  if (!body) return Number.NaN;

  const hasDot = body.includes('.');
  const hasComma = body.includes(',');
  let normalized;

  if (hasDot && hasComma) {
    const lastDot = body.lastIndexOf('.');
    const lastComma = body.lastIndexOf(',');
    if (lastComma > lastDot) {
      if (!/^\d{1,3}(?:\.\d{3})+,\d+$/.test(body)) return Number.NaN;
      normalized = body.replaceAll('.', '').replace(',', '.');
    } else {
      if (!/^\d{1,3}(?:,\d{3})+\.\d+$/.test(body)) return Number.NaN;
      normalized = body.replaceAll(',', '');
    }
  } else if (hasComma) {
    const commas = body.split(',').length - 1;
    if (commas > 1) {
      if (!/^\d{1,3}(?:,\d{3})+$/.test(body)) return Number.NaN;
      normalized = body.replaceAll(',', '');
    } else {
      if (!/^(?:\d+,\d+|,\d+)$/.test(body)) return Number.NaN;
      normalized = body.replace(',', '.');
    }
  } else if (hasDot) {
    const dots = body.split('.').length - 1;
    if (dots > 1) {
      if (!/^\d{1,3}(?:\.\d{3})+$/.test(body)) return Number.NaN;
      normalized = body.replaceAll('.', '');
    } else {
      if (!/^(?:\d+\.\d+|\.\d+)$/.test(body)) return Number.NaN;
      normalized = body;
    }
  } else {
    if (!/^\d+$/.test(body)) return Number.NaN;
    normalized = body;
  }

  const value = Number(`${sign}${normalized}`);
  return Number.isFinite(value) ? value : Number.NaN;
}

export default function Settings() {
  const { status, setStatus, updating, error: modelError, refresh } = useModel();
  const [k, setK] = useState('');
  const [tau, setTau] = useState('');
  const [reject, setReject] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  const mountedRef = useRef(true);
  const savingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!status) return;
    setK(String(status.k));
    setTau(formatTauInput(status.tau));
    setReject(status.rejectUnknown);
  }, [status?.version, status?.k, status?.tau, status?.rejectUnknown]);

  const rank = status?.rank ?? 1;
  const kNum = parseK(k);
  const tauNum = parseTau(tau);
  let kError = '';
  if (status) {
    if (k.trim() === '') kError = 'Isi jumlah komponen k.';
    else if (!Number.isInteger(kNum) || kNum < 1 || kNum > rank) kError = `Harus bilangan bulat 1–${rank}.`;
  }
  const tauValid = Number.isFinite(tauNum) && tauNum > 0;
  const tauError = status && reject && (tau.trim() === '' || !tauValid) ? 'Harus angka lebih besar dari 0.' : '';

  const submit = async (e) => {
    e.preventDefault();
    if (savingRef.current || !status || updating) return;
    setMessage(null);
    if (kError || tauError) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const next = await saveSettings({
        k: kNum,
        tau: tauValid ? tauNum : null,
        rejectUnknown: reject,
      });
      setStatus(next);
      if (mountedRef.current) {
        setK(String(next.k));
        setTau(formatTauInput(next.tau));
        setReject(next.rejectUnknown);
        setMessage({ type: 'success', text: 'Pengaturan disimpan.' });
      }
    } catch (err) {
      if (mountedRef.current) {
        setMessage({ type: 'error', text: err?.message || 'Pengaturan gagal disimpan.' });
      }
    } finally {
      savingRef.current = false;
      if (mountedRef.current) {
        setSaving(false);
      }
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

      {!status && modelError && (
        <div className="alert alert-error mb-8 flex flex-wrap items-center justify-between gap-3" role="alert">
          <span>{modelError}</span>
          <button type="button" onClick={refresh} className="btn btn-outline h-9 px-3.5 text-[13.5px]">
            Coba lagi
          </button>
        </div>
      )}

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
              disabled={!status}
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
              disabled={!status}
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
              disabled={!status || !reject}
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

          <button type="submit" className="btn btn-lg mt-7" disabled={saving || updating || !status}>
            {saving && <span className="spinner" aria-hidden="true" />}
            {saving ? 'Menyimpan…' : 'Simpan pengaturan'}
          </button>
          {updating && <p className="hint mt-2">Model sedang diperbarui.</p>}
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
