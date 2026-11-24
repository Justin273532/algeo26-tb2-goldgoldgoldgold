async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, options);
  } catch {
    throw new Error('Server tidak dapat dihubungi. Pastikan backend sudah berjalan.');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (typeof body?.detail === 'string') throw new Error(body.detail);
    if (response.status >= 500) throw new Error('Server tidak dapat dihubungi. Pastikan backend sudah berjalan.');
    throw new Error(`Permintaan gagal (${response.status}).`);
  }
  return body;
}

export const getStatus = () => request('/status');

export const getSubjects = () => request('/subjects');

export const getSubject = (id) => request(`/subjects/${encodeURIComponent(id)}`);

export function recognize(file) {
  const form = new FormData();
  form.append('image', file);
  return request('/recognize', { method: 'POST', body: form });
}

export function addImages({ subjectId, newSubject, files }) {
  const form = new FormData();
  if (newSubject !== undefined) form.append('newSubject', newSubject.trim());
  else if (subjectId) form.append('subjectId', subjectId);
  files.forEach((file) => form.append('images', file));
  return request('/dataset', { method: 'POST', body: form });
}

export const getEigenfaces = (count) => request(`/eigenfaces?count=${count}`);

export const saveSettings = (settings) =>
  request('/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
