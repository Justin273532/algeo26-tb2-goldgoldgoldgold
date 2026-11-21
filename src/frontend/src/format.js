const nf = (digits) =>
  new Intl.NumberFormat('id-ID', { maximumFractionDigits: digits, minimumFractionDigits: 0 });

export const num = (v, digits = 3) => nf(digits).format(v);
export const pct = (v) =>
  `${new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v * 100)}%`;
export const texNum = (v, digits = 3) => num(v, digits).replace(',', '{,}');

export const ACCEPTED_TYPES = ['image/png', 'image/jpeg'];
export const MAX_BYTES = 5 * 1024 * 1024;

export function checkImageFile(file) {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return `"${file.name}" bukan PNG atau JPEG.`;
  }
  if (file.size > MAX_BYTES) {
    return `"${file.name}" lebih dari 5 MB.`;
  }
  return '';
}

export function decodeImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(url);
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`"${file.name}" tidak dapat dibaca sebagai gambar.`));
    };
    img.src = url;
  });
}
