import { faceSvg, meanFaceSvg, eigenfaceSvg, rng } from './faceSvg.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const state = {
  version: 1,
  k: 50,
  tau: 12.5,
  rejectUnknown: true,
  subjects: [],
};

for (let s = 1; s <= 50; s += 1) {
  const id = `s${String(s).padStart(2, '0')}`;
  state.subjects.push({
    id,
    seed: s,
    images: Array.from({ length: 11 }, (_, i) => faceSvg(s, i)),
  });
}

const totalImages = () => state.subjects.reduce((n, s) => n + s.images.length, 0);
const rank = () => Math.max(1, totalImages() - 1);

function sigmas() {
  const r = rng(state.version * 17 + 3);
  return Array.from({ length: rank() }, (_, i) => {
    const v = 300 * Math.exp(-0.16 * i) + 36 * Math.exp(-0.007 * i) + 0.4 * r();
    return Math.round(v * 1000) / 1000;
  });
}

function eta(k) {
  const s = sigmas();
  const total = s.reduce((a, v) => a + v * v, 0);
  const kept = s.slice(0, k).reduce((a, v) => a + v * v, 0);
  return total === 0 ? 0 : kept / total;
}

function status() {
  return {
    version: state.version,
    k: state.k,
    tau: state.tau,
    rejectUnknown: state.rejectUnknown,
    imageCount: totalImages(),
    subjectCount: state.subjects.length,
    rank: rank(),
    eta: eta(state.k),
  };
}

export async function getStatus() {
  await delay(150);
  return status();
}

export async function getSubjects() {
  await delay(200);
  return state.subjects.map((s) => ({ id: s.id, count: s.images.length, cover: s.images[0] }));
}

export async function getSubject(id) {
  await delay(150);
  const subject = state.subjects.find((s) => s.id === id);
  if (!subject) throw new Error(`Subjek "${id}" tidak ditemukan.`);
  return { id: subject.id, images: [...subject.images] };
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export async function recognize(file) {
  const started = performance.now();
  await delay(700);
  const r = rng(hash(`${file.name}:${file.size}`));
  const subject = state.subjects[Math.floor(r() * state.subjects.length)];
  const imageIndex = Math.floor(r() * subject.images.length);
  const distance = Math.round((5 + r() * 13) * 1000) / 1000;
  const recognized = !state.rejectUnknown || distance <= state.tau;
  return {
    subjectId: subject.id,
    matchImage: subject.images[imageIndex],
    distance,
    recognized,
    tau: state.tau,
    rejectUnknown: state.rejectUnknown,
    k: state.k,
    eta: eta(state.k),
    timeMs: Math.round(performance.now() - started - 700 + 3 + r() * 6),
  };
}

const fileToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Berkas "${file.name}" tidak dapat dibaca.`));
    reader.readAsDataURL(file);
  });

export async function addImages({ subjectId, newSubject, files }) {
  if (!files.length) throw new Error('Pilih minimal satu citra wajah.');
  let subject;
  if (newSubject) {
    const name = newSubject.trim();
    if (!name) throw new Error('Nama subjek baru tidak boleh kosong.');
    if (state.subjects.some((s) => s.id.toLowerCase() === name.toLowerCase())) {
      throw new Error(`Subjek "${name}" sudah terdaftar. Pilih "Subjek terdaftar".`);
    }
    subject = { id: name, seed: state.subjects.length + 1, images: [] };
  } else {
    subject = state.subjects.find((s) => s.id === subjectId);
    if (!subject) throw new Error('Pilih subjek tujuan terlebih dahulu.');
  }
  const urls = await Promise.all(files.map(fileToDataUrl));
  await delay(1400);
  if (newSubject) state.subjects.push(subject);
  subject.images.push(...urls);
  state.version += 1;
  state.k = Math.min(state.k, rank());
  return { subjectId: subject.id, added: urls.length, status: status() };
}

export async function getEigenfaces(count) {
  await delay(250);
  const s = sigmas();
  const n = Math.min(count, s.length);
  return {
    meanFace: meanFaceSvg(),
    items: s.slice(0, n).map((sigma, i) => ({
      index: i + 1,
      sigma,
      image: eigenfaceSvg(i + state.version * 1000),
    })),
  };
}

export async function saveSettings({ k, tau, rejectUnknown }) {
  await delay(400);
  if (!Number.isInteger(k) || k < 1 || k > rank()) {
    throw new Error(`Jumlah komponen k harus bilangan bulat 1–${rank()}.`);
  }
  if (rejectUnknown && !(tau > 0)) {
    throw new Error('Ambang τ harus lebih besar dari 0.');
  }
  state.k = k;
  state.tau = tau;
  state.rejectUnknown = rejectUnknown;
  return status();
}

export function etaFor(k) {
  return eta(k);
}
