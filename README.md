# Tugas Besar 2 Aljabar Linier dan Geometri

Pengenalan wajah dengan eigenfaces (PCA via SVD). Aplikasi terdiri dari dua layanan:

| Layanan    | Isi                                                    | Lokasi          |
| ---------- | ------------------------------------------------------ | --------------- |
| `frontend` | React + Vite, disajikan nginx, meneruskan `/api` ke backend | `src/frontend`  |
| `backend`  | FastAPI + library `eigenfaces`                          | `src/backend`   |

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
