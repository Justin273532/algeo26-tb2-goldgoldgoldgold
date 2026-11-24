import base64
import time
from contextlib import asynccontextmanager
from io import BytesIO

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from PIL import Image
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import dataset, engine
from .schemas import (
    AddResult,
    Eigenface,
    EigenfaceGallery,
    RecognizeResult,
    SettingsIn,
    Status,
    SubjectDetail,
    SubjectSummary,
)
from .state import Snapshot, store

MAX_BYTES = 5 * 1024 * 1024
IMAGE_TYPES = {"image/png", "image/jpeg"}
ALLOWED_ERRORS = {400, 404, 500}

@asynccontextmanager
async def lifespan(_: FastAPI):
    store.train()
    yield

app = FastAPI(title="EigenTsar API", lifespan=lifespan)

FIELD_MESSAGES = {
    "image": "Pilih satu citra wajah.",
    "images": "Pilih minimal satu citra wajah.",
    "k": "Jumlah komponen k harus bilangan bulat.",
    "tau": "Ambang τ harus berupa angka.",
    "count": "Jumlah eigenface harus 1-64.",
}

@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    fields = [str(err["loc"][-1]) for err in exc.errors()]
    messages = dict.fromkeys(FIELD_MESSAGES.get(f, f"Isian {f} tidak valid.") for f in fields)
    return JSONResponse(status_code=400, content={"detail": " ".join(messages)})

@app.exception_handler(StarletteHTTPException)
async def http_error(_: Request, exc: StarletteHTTPException):
    code = exc.status_code
    if code not in ALLOWED_ERRORS:
        code = 500 if code >= 500 else 400
    detail = exc.detail if isinstance(exc.detail, str) else "Permintaan tidak valid."
    if exc.status_code == 404 and detail == "Not Found":
        detail = "Sumber daya tidak ditemukan."
    elif code != exc.status_code:
        detail = "Permintaan tidak valid." if code == 400 else "Terjadi kesalahan di server."
    return JSONResponse(status_code=code, content={"detail": detail})

@app.exception_handler(Exception)
async def server_error(_: Request, __: Exception):
    return JSONResponse(status_code=500, content={"detail": "Terjadi kesalahan di server."})

def require_model() -> Snapshot:
    snap = store.current
    if snap is None:
        raise HTTPException(500, f"Model belum siap. {store.error}")
    return snap

def status_of(snap: Snapshot) -> Status:
    return Status(
        version=snap.version,
        k=snap.k,
        tau=snap.tau,
        reject_unknown=snap.reject_unknown,
        image_count=len(snap.paths),
        subject_count=len(set(snap.labels)),
        rank=snap.rank,
        eta=snap.eta,
        eta_by_k=[round(float(v), 6) for v in snap.eta_by_k],
    )

def read_image(upload: UploadFile) -> Image.Image:
    name = upload.filename or "berkas"
    if upload.content_type not in IMAGE_TYPES:
        raise HTTPException(400, f'"{name}" bukan PNG atau JPEG.')
    data = upload.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(400, f'"{name}" lebih dari 5 MB.')
    try:
        img = Image.open(BytesIO(data))
        img.load()
    except Exception:
        raise HTTPException(400, f'"{name}" tidak dapat dibaca sebagai gambar.') from None
    if img.format not in ("PNG", "JPEG"):
        raise HTTPException(400, f'"{name}" bukan PNG atau JPEG.')
    return img

def data_uri(img: Image.Image) -> str:
    buffer = BytesIO()
    img.save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")

@app.get("/api/status", response_model=Status)
def get_status():
    return status_of(require_model())

@app.get("/api/subjects", response_model=list[SubjectSummary])
def get_subjects():
    grouped = dataset.subjects()
    return [SubjectSummary(id=s, count=len(p), cover=dataset.image_url(p[0])) for s, p in grouped.items()]

@app.get("/api/subjects/{subject_id}", response_model=SubjectDetail)
def get_subject(subject_id: str):
    paths = dataset.subjects().get(subject_id)
    if not paths:
        raise HTTPException(404, f'Subjek "{subject_id}" tidak ditemukan.')
    return SubjectDetail(id=subject_id, images=[dataset.image_url(p) for p in paths])

@app.get("/api/images/{relative:path}")
def get_image(relative: str):
    path = dataset.resolve_image(relative)
    if path is None:
        raise HTTPException(404, "Citra tidak ditemukan.")
    return FileResponse(path)

@app.post("/api/recognize", response_model=RecognizeResult)
def recognize(image: UploadFile = File(...)):
    snap = require_model()
    img = read_image(image)

    started = time.perf_counter()
    match = snap.index.match(engine.preprocess(img))
    elapsed = (time.perf_counter() - started) * 1000

    return RecognizeResult(
        subject_id=snap.labels[match.index],
        match_image=dataset.image_url(snap.paths[match.index]),
        distance=match.distance,
        recognized=not snap.reject_unknown or match.distance <= snap.tau,
        tau=snap.tau,
        reject_unknown=snap.reject_unknown,
        k=snap.k,
        eta=snap.eta,
        time_ms=round(elapsed, 2),
    )

@app.post("/api/dataset", response_model=AddResult, status_code=201)
def add_images(
    images: list[UploadFile] = File(...),
    subjectId: str | None = Form(None),
    newSubject: str | None = Form(None),
):
    existing = dataset.subjects()
    if newSubject is not None:
        subject = newSubject.strip()
        if not subject:
            raise HTTPException(400, "Nama subjek baru tidak boleh kosong.")
        if not dataset.valid_name(subject):
            raise HTTPException(400, "Nama subjek hanya boleh berisi huruf, angka, spasi, titik, _ dan -.")
        if any(s.lower() == subject.lower() for s in existing):
            raise HTTPException(400, f'Subjek "{subject}" sudah terdaftar. Pilih "Subjek terdaftar".')
    else:
        subject = (subjectId or "").strip()
        if not subject:
            raise HTTPException(400, "Pilih subjek tujuan terlebih dahulu.")
        if subject not in existing:
            raise HTTPException(404, f'Subjek "{subject}" tidak ditemukan.')

    decoded = [read_image(upload) for upload in images]
    for n, img in enumerate(decoded):
        dataset.save_upload(subject, img, n)

    snap = store.train()
    if snap is None:
        raise HTTPException(500, f"Citra tersimpan, tetapi model gagal dibentuk. {store.error}")
    return AddResult(subject_id=subject, added=len(decoded), status=status_of(snap))

@app.get("/api/eigenfaces", response_model=EigenfaceGallery)
def get_eigenfaces(count: int = Query(16, ge=1, le=64)):
    snap = require_model()
    model = snap.model

    def render(vector):
        return data_uri(engine.to_image(vector, model.shape))

    return EigenfaceGallery(
        mean_face=render(model.mean),
        items=[
            Eigenface(index=i + 1, sigma=round(float(model.sigmas[i]), 3), image=render(model.U[:, i]))
            for i in range(min(count, snap.rank))
        ],
    )

@app.put("/api/settings", response_model=Status)
def put_settings(body: SettingsIn):
    snap = require_model()
    if not 1 <= body.k <= snap.rank:
        raise HTTPException(400, f"Jumlah komponen k harus bilangan bulat 1–{snap.rank}.")
    if body.reject_unknown and not body.tau > 0:
        raise HTTPException(400, "Ambang τ harus lebih besar dari 0.")
    return status_of(store.update_settings(body.k, body.tau, body.reject_unknown))