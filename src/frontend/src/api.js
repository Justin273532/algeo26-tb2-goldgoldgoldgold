const UNREACHABLE = 'Server tidak dapat dihubungi. Pastikan backend berjalan.';

async function request(path, options) {
  let res;
  try {
    res = await fetch(`/api${path}`, options);
  } catch {
    throw new Error(UNREACHABLE);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok && !body && res.status >= 500) throw new Error(UNREACHABLE);
  if (!res.ok) {
    const detail = Array.isArray(body?.detail) ? body.detail[0]?.msg : body?.detail;
    throw new Error(detail || `Permintaan gagal (${res.status}).`);
  }
  return body;
}

const json = (method, data) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(data),
});

export const getStatus = () => request('/status');

export const getSubjects = () => request('/subjects');

export const getSubject = (id) => request(`/subjects/${encodeURIComponent(id)}`);

export function recognize(file) {
  const form = new FormData();
  form.append('file', file);
  return request('/recognize', { method: 'POST', body: form });
}

export function addImages({ subjectId, newSubject, files }) {
  const form = new FormData();
  if (subjectId) form.append('subjectId', subjectId);
  if (newSubject) form.append('newSubject', newSubject.trim());
  files.forEach((f) => form.append('files', f));
  return request('/dataset', { method: 'POST', body: form });
}

export const getEigenfaces = (count) => request(`/eigenfaces?count=${count}`);

export const saveSettings = (settings) => request('/settings', json('PUT', settings));
