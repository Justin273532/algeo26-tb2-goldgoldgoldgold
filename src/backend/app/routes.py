from __future__ import annotations

import logging
import math
from dataclasses import dataclass, field
from io import BytesIO
from pathlib import Path
from threading import Lock
from time import perf_counter
from types import ModuleType
from typing import TYPE_CHECKING, Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, StrictBool, StrictFloat, StrictInt

from eigenfaces import validate_k

if TYPE_CHECKING:
    from .state import ModelStore, Snapshot


MAX_IMAGE_BYTES = 5 * 1024**2
IMAGE_FORMATS = ("PNG", "JPEG")
logger = logging.getLogger(__name__)
router = APIRouter()


@dataclass(frozen=True)
class Runtime:
    dataset: ModuleType
    engine: ModuleType
    store: ModelStore
    write_lock: Lock = field(default_factory=Lock, init=False)


class SettingsRequest(BaseModel):
    k: StrictInt
    tau: StrictInt | StrictFloat | None = None
    rejectUnknown: StrictBool


def _runtime(request: Request) -> Runtime:
    runtime = request.app.state.runtime
    if runtime is None:
        raise HTTPException(status_code=503, detail="Runtime Eigenfaces belum tersedia.")
    return runtime


def _snapshot(runtime: Runtime) -> Snapshot:
    snapshot = runtime.store.current
    if snapshot is None:
        raise HTTPException(status_code=503, detail="Model belum siap digunakan.")
    return snapshot


def _positive_tau(value: float | None) -> float | None:
    if value is None or not math.isfinite(value) or value <= 0:
        return None
    return float(value)


def _model_number(value) -> float:
    result = float(value)
    if not math.isfinite(result):
        raise HTTPException(status_code=503, detail="Model menghasilkan nilai yang tidak valid.")
    return result


def _status(snapshot: Snapshot) -> dict:
    return {
        "version": int(snapshot.version),
        "k": int(snapshot.k),
        "tau": _positive_tau(snapshot.tau),
        "rejectUnknown": bool(snapshot.reject_unknown),
        "imageCount": len(snapshot.paths),
        "subjectCount": len(set(snapshot.labels)),
        "rank": int(snapshot.rank),
        "eta": _model_number(snapshot.eta),
        "etaCurve": [_model_number(value) for value in snapshot.eta_by_k],
    }


def _image_url(runtime: Runtime, path: Path) -> str:
    return quote(runtime.dataset.image_url(path), safe="/")


def _read_image(upload: UploadFile) -> Image.Image:
    upload.file.seek(0)
    content = upload.file.read(MAX_IMAGE_BYTES + 1)
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Ukuran citra melebihi batas 5 MiB.")
    if not content:
        raise HTTPException(status_code=400, detail="Berkas citra kosong.")

    try:
        with Image.open(BytesIO(content), formats=IMAGE_FORMATS) as image:
            limit = Image.MAX_IMAGE_PIXELS
            if limit is not None and image.width * image.height > limit:
                raise HTTPException(status_code=413, detail="Dimensi citra terlalu besar.")
            image.verify()
        with Image.open(BytesIO(content), formats=IMAGE_FORMATS) as image:
            image.load()
            return image.copy()
    except Image.DecompressionBombError as exc:
        raise HTTPException(status_code=413, detail="Dimensi citra terlalu besar.") from exc
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, OverflowError) as exc:
        raise HTTPException(status_code=400, detail="Berkas harus berupa citra PNG atau JPEG yang dapat dibaca.") from exc


RuntimeDependency = Annotated[Runtime, Depends(_runtime)]


@router.get("/status")
def status(runtime: RuntimeDependency):
    return _status(_snapshot(runtime))


@router.get("/subjects")
def subjects(runtime: RuntimeDependency):
    snapshot = _snapshot(runtime)
    grouped: dict[str, list[Path]] = {}
    for subject_id, path in zip(snapshot.labels, snapshot.paths):
        grouped.setdefault(subject_id, []).append(path)
    return [
        {"id": subject_id, "count": len(paths), "cover": _image_url(runtime, paths[0])}
        for subject_id, paths in grouped.items()
    ]


@router.get("/subjects/{id}")
def subject(id: str, runtime: RuntimeDependency):
    snapshot = _snapshot(runtime)
    images = [
        _image_url(runtime, path)
        for label, path in zip(snapshot.labels, snapshot.paths)
        if label == id
    ]
    if not images:
        raise HTTPException(status_code=404, detail="Subjek tidak ditemukan.")
    return {"id": id, "images": images}


@router.get("/images/{image_path:path}", response_class=FileResponse)
def image(image_path: str, runtime: RuntimeDependency):
    relative = Path(image_path)
    if relative.is_absolute() or ".." in relative.parts:
        raise HTTPException(status_code=404, detail="Citra tidak ditemukan.")
    try:
        path = runtime.dataset.resolve_image(image_path)
    except (OSError, RuntimeError, ValueError):
        path = None
    if path is None:
        raise HTTPException(status_code=404, detail="Citra tidak ditemukan.")
    return FileResponse(path, media_type="image/png" if path.suffix.lower() == ".png" else "image/jpeg")


@router.post("/recognize")
def recognize(runtime: RuntimeDependency, file: Annotated[list[UploadFile], File()]):
    if len(file) != 1:
        raise HTTPException(status_code=400, detail="Unggah tepat satu citra wajah.")
    snapshot = _snapshot(runtime)
    tau = _positive_tau(snapshot.tau)
    if snapshot.reject_unknown and tau is None:
        raise HTTPException(status_code=503, detail="Pengaturan ambang model tidak valid.")

    started = perf_counter()
    with _read_image(file[0]) as query:
        vector = runtime.engine.preprocess(query)
    result = snapshot.index.match(vector, tau=tau if snapshot.reject_unknown else None)
    elapsed = (perf_counter() - started) * 1000
    return {
        "subjectId": snapshot.labels[result.index],
        "matchImage": _image_url(runtime, snapshot.paths[result.index]),
        "distance": _model_number(result.distance),
        "recognized": bool(result.recognized),
        "tau": tau,
        "rejectUnknown": bool(snapshot.reject_unknown),
        "k": int(snapshot.k),
        "eta": _model_number(snapshot.eta),
        "timeMs": elapsed,
    }


def _target_subject(runtime: Runtime, subject_id: str | None, new_subject: str | None) -> str:
    subjects_by_id = runtime.dataset.subjects()
    if new_subject is not None:
        label = new_subject.strip()
        if not runtime.dataset.valid_name(label):
            raise HTTPException(status_code=400, detail="Nama subjek baru tidak valid.")
        if any(existing.casefold() == label.casefold() for existing in subjects_by_id):
            raise HTTPException(status_code=400, detail="Nama subjek sudah terdaftar.")
        if runtime.dataset.is_flat() and ("_" in label or "-" in label):
            raise HTTPException(status_code=400, detail="Nama subjek pada dataset datar tidak boleh memuat _ atau -.")
    else:
        if subject_id is None or subject_id not in subjects_by_id:
            raise HTTPException(status_code=404, detail="Subjek tujuan tidak ditemukan.")
        label = subject_id

    folder = runtime.dataset.ROOT / label
    if folder.resolve() != folder or folder.parent != runtime.dataset.ROOT:
        raise HTTPException(status_code=400, detail="Direktori subjek tidak valid.")
    return label


async def _validate_subject_fields(request: Request) -> None:
    form = await request.form()
    names = form.getlist("subjectId") + form.getlist("newSubject")
    if len(names) != 1 or not isinstance(names[0], str) or not names[0].strip():
        raise HTTPException(status_code=400, detail="Pilih tepat satu subjek terdaftar atau nama subjek baru.")


@router.post("/dataset", dependencies=[Depends(_validate_subject_fields)])
def add_images(
    runtime: RuntimeDependency,
    files: Annotated[list[UploadFile], File()],
    subjectId: Annotated[str | None, Form()] = None,
    newSubject: Annotated[str | None, Form()] = None,
):
    if not files:
        raise HTTPException(status_code=400, detail="Unggah minimal satu citra wajah.")

    # Keep one decoded image in memory while validating a batch before the first save.
    for file in files:
        _read_image(file).close()

    with runtime.write_lock:
        label = _target_subject(runtime, subjectId, newSubject)
        for number, file in enumerate(files):
            with _read_image(file) as image, image.convert("RGB") as rgb:
                runtime.dataset.save_upload(label, rgb, number)

        updated = runtime.store.train()
        if updated is None:
            logger.error("Pelatihan ulang gagal: %s", runtime.store.error)
            raise HTTPException(status_code=503, detail="Model gagal diperbarui setelah citra disimpan.")
        return {"subjectId": label, "added": len(files), "status": _status(updated)}


@router.put("/settings")
def settings(body: SettingsRequest, runtime: RuntimeDependency):
    with runtime.write_lock:
        snapshot = _snapshot(runtime)
        try:
            k = validate_k(body.k, snapshot.rank)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

        try:
            submitted = float(body.tau) if body.tau is not None else None
        except OverflowError as exc:
            raise HTTPException(status_code=422, detail="Ambang τ harus berupa angka hingga yang positif.") from exc
        tau = _positive_tau(submitted)
        if not body.rejectUnknown and submitted in (None, 0):
            tau = _positive_tau(snapshot.tau)
        if tau is None:
            raise HTTPException(status_code=422, detail="Ambang τ harus berupa angka hingga yang positif.")

        updated = runtime.store.update_settings(k, tau, body.rejectUnknown)
        return _status(updated)
