# Tugas Besar 2 Aljabar Linier dan Geometri

Pengenalan wajah dengan eigenfaces (PCA via SVD). Aplikasi terdiri dari dua layanan:

| Layanan    | Isi                                                    | Lokasi          |
| ---------- | ------------------------------------------------------ | --------------- |
| `frontend` | React + Vite, disajikan nginx, meneruskan `/api` ke backend | `src/frontend`  |
| `backend`  | FastAPI + library `eigenfaces`                          | `src/backend`   |

## Penjelasan Singkat Program

**EigenTsar** adalah aplikasi web pengenalan wajah (*Face Recognition*) berbasis metode **Eigenfaces** menggunakan *Principal Component Analysis* (PCA) melalui *Singular Value Decomposition* (SVD). Seluruh inti perhitungan aljabar linier—mulai dari *mean-centering*, matriks Gram $G = A^TA$, tridiagonalisasi Householder, iterasi QR implisit dengan *Wilkinson shift*, SVD ringkas, proyeksi ruang eigenfaces, hingga pencocokan jarak Euclidean—diimplementasikan sendiri pada paket `src/backend/eigenfaces/` tanpa fungsi siap pakai seperti `numpy.linalg.svd`, `numpy.linalg.eigh`, atau `sklearn.decomposition.PCA`.

Aplikasi menggunakan *Georgia Tech Face Database* (50 subjek dengan 550 citra *training* dan 100 citra *validation*), memungkinkan pengguna menelusuri dataset, mengenali citra wajah yang diunggah, menambahkan citra atau subjek baru dengan pembaruan model otomatis tanpa memulai ulang server, melihat galeri *eigenfaces*, serta mengatur jumlah komponen utama $k$ dan ambang penolakan $\tau$.

## Alur Program

1. **Inisialisasi dan Pelatihan Model:** Saat server backend dinyalakan, seluruh citra di direktori *training* dipindai dengan urutan *natural sort*, disesuaikan orientasi EXIF-nya, dikonversi ke *grayscale*, diseragamkan ukurannya, dinormalisasi, lalu divektorisasi per kolom. Backend menghitung *mean face*, matriks terpusat $A$, SVD ringkas via matriks Gram $G = A^TA$, memilih $k$ komponen utama teratas ($U_k$), dan memproyeksikan seluruh citra *training* menjadi $Z = U_k^TA$ yang disimpan sebagai *snapshot* model aktif (*immutable*).
2. **Pengenalan Wajah:** Pengguna mengunggah satu citra wajah (PNG/JPEG, maks. 5 MB). Citra diproses melalui prapemrosesan yang sama, diproyeksikan ke ruang eigenfaces, lalu dicari citra *training* dengan jarak Euclidean terkecil. Apabila fitur penolakan wajah tidak dikenal aktif dan, kueri dinyatakan tidak dikenali. Citra kueri tidak ditambahkan ke data *training*.
3. **Penambahan Dataset dan Pembaruan Dinamis:** Pengguna dapat menambahkan satu atau lebih citra ke subjek terdaftar maupun subjek baru. Backend memvalidasi berkas, menyimpannya sebagai PNG, dan melatih ulang seluruh model secara konsisten di balik *write lock* sambil tetap melayani kueri menggunakan *snapshot* lama. Setelah pelatihan selesai, model aktif diperbarui secara atomik; jika penyimpanan atau pelatihan ulang gagal, berkas yang baru diunggah dibatalkan (*rollback*) dan model lama tetap berjalan.
4. **Eksplorasi dan Konfigurasi:** Pengguna dapat melihat daftar subjek beserta citranya, memeriksa visualisasi *mean face* dan *eigenfaces* teratas beserta *singular value* $\sigma_i$, serta mengubah parameter $k$ (bawaan `50`, rentang `1..rank`), status penolakan wajah tidak dikenal, dan ambang $\tau$ (bawaan `12.5`) secara langsung tanpa perlu melatih ulang SVD.

## Fitur Bonus yang Dikerjakan

- **Kontainerisasi dengan Docker** Tersedia `src/backend/Dockerfile`, `src/frontend/Dockerfile`, dan `docker-compose.yml` dengan *persistent volume* `store` (`/app/data`) agar aplikasi dapat dijalankan langsung melalui `docker compose up --build`.
- **Beautiful UI/UX:** Antarmuka responsif untuk layar ponsel hingga desktop, font *IBM Plex Sans* dan *IBM Plex Mono* (`tabular-nums`), dukungan *Light Mode* dan *Dark Mode*, tampilan persamaan matematika dinamis dengan KaTeX, serta indikator status pembaruan model dan pesan yang informatif.
- **Galeri Eigenfaces:** Menampilkan *mean face* $\mu$ serta 8, 16, atau 32 *eigenfaces* teratas yang diurutkan dari *singular value* $\sigma_i$ terbesar (menggunakan normalisasi khusus tampilan tanpa mengubah basis perhitungan), dan otomatis diperbarui setelah model dilatih ulang.
- **Threshold untuk Unknown Face:** Mekanisme ambang jarak Euclidean $\tau$ untuk menyatakan wajah masukan tidak dikenali apabila $d_{\min} > \tau$. Nilai $\tau$ dan status aktivasi penolakan dapat diatur melalui antarmuka, disimpan secara persisten pada `settings.json`, dan ditampilkan bersama status pengenalan serta jarak terdekat pada hasil pengenalan.

## Menjalankan dengan Docker

Prasyarat: [Docker Desktop](https://www.docker.com/products/docker-desktop/) (atau Docker Engine + Compose v2).

```bash
docker compose up --build
```

Buka <http://localhost:8080>. Saat start pertama, backend menyalin 550 citra latih ke volume `store`, lalu melatih model dari isi volume. Citra tambahan dan pengaturan (k, τ) disimpan di volume yang sama, sehingga keduanya tetap ada setelah container dimatikan. Jika dataset di repositori berubah, jalankan `docker compose down -v` agar volume diisi ulang.

| Perintah                       | Fungsi                                         |
| ------------------------------ | ---------------------------------------------- |
| `docker compose up --build -d` | Menjalankan di latar belakang                  |
| `docker compose logs -f backend` | Melihat log backend                          |
| `docker compose down`          | Menghentikan container                         |
| `docker compose down -v`       | Menghentikan dan menghapus citra tambahan serta pengaturan |

Untuk mengubah port, salin `.env.example` menjadi `.env` lalu isi, misalnya, `PORT=3000`.

## Deploy

Deploy kedua layanan ke penyedia hosting container (misalnya Render, Railway, atau Fly.io):

| Layanan  | Dockerfile                | Build context | Variabel lingkungan |
| -------- | ------------------------- | ------------- | ------------------- |
| backend  | `src/backend/Dockerfile`  | root repo     | `PORT`, default 8000. |
| frontend | `src/frontend/Dockerfile` | `src/frontend` | `BACKEND_URL` = URL publik backend, mis. `https://eigentsar-api.onrender.com` |

Frontend meneruskan `/api` ke `BACKEND_URL`, sehingga tidak perlu pengaturan CORS. Jalankan backend dengan satu instance saja, karena setiap proses melatih dan menyimpan modelnya sendiri di memori. Pasang persistent disk di `/app/data` agar citra tambahan tidak hilang saat redeploy. Saat start pertama, backend menyalin 550 citra latih ke disk tersebut. Tanpa disk, aplikasi kembali ke 550 citra latih setiap kali redeploy.

## Pengembangan tanpa Docker

Backend (Python 3.11+):

```bash
cd src/backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Tanpa Docker, backend menyimpan citra tambahan di `data/train` dan pengaturan di `data/settings.json`. Citra tambahan muncul sebagai berkas baru di git, jadi jangan di-commit kecuali memang ingin menambah dataset.

Untuk frontend, lihat [`src/frontend/README.md`](src/frontend/README.md).

Frontend (Node.js 18+):

```bash
cd src/frontend
npm ci
npm run dev
```

Untuk memeriksa *build* produksi frontend:

```bash
cd src/frontend
npm run build
```

## API

| Metode | Endpoint                 | Fungsi                                      |
| ------ | ------------------------ | ------------------------------------------- |
| GET    | `/api/status`            | Versi model, k, τ, rank, η                  |
| GET    | `/api/subjects`          | Daftar subjek                               |
| GET    | `/api/subjects/{id}`     | Citra milik satu subjek                     |
| GET    | `/api/images/{id}`       | Berkas citra                                |
| POST   | `/api/recognize`         | Kenali wajah (`file`)                       |
| POST   | `/api/images`            | Tambah citra (`files`, `subjectId` atau `newSubject`), model dilatih ulang |
| GET    | `/api/eigenfaces?count=` | Mean face dan eigenfaces                    |
| PUT    | `/api/settings`          | Simpan `k`, `tau`, `rejectUnknown`          |

Sebelum melatih atau mengenali, backend mengubah setiap citra ke grayscale, memotongnya ke rasio 4:5, lalu mengubah ukurannya menjadi 64×80 piksel.

## Pencocokan wajah dan aturan tie-break

Citra kueri diproyeksikan ke ruang eigenfaces, lalu dibandingkan dengan setiap citra training menggunakan jarak Euclidean dᵢ = ‖c_q − cᵢ‖₂. Identitas hasil adalah label citra training dengan jarak terkecil d_min.

Jika beberapa citra training memiliki jarak yang sama, program memakai aturan berikut:

- Sebuah jarak dianggap sama dengan d_min jika selisihnya paling besar max(10⁻¹², 10⁻⁹ · d_min). Batas ini menyerap galat pembulatan floating-point.
- Dari citra yang jaraknya sama, program memilih citra dengan indeks training terkecil.
- Indeks training mengikuti urutan pemuatan dataset. Nama subjek diurutkan secara natural, sehingga s2 berada sebelum s10. Di dalam satu subjek, nama berkas diurutkan dengan cara yang sama.

Aturan ini deterministik, sehingga kueri yang sama pada dataset yang sama selalu menghasilkan citra pembanding yang sama. Ambang τ dibandingkan dengan d_min, sehingga tie-break tidak mengubah status dikenali atau tidak dikenali. Implementasinya ada di fungsi `nearest` pada `src/backend/eigenfaces/matching.py`.

## Link Video Demo

https://drive.google.com/file/d/1jCrMA_7uSt9J0P9u3itySbirbQiHyIuc/view?usp=sharing

## Anggota Kelompok

| Nama | NIM |
| ---- | --- |
| David Christian | 13525025 |
| Justin William | 13525042 |
| Christian Immanuel | 13525116 |