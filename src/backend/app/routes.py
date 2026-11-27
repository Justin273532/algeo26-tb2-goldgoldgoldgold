from __future__ import annotations

import base64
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

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import StrictBool, StrictFloat, StrictInt

from eigenfaces import validate_k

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

class SettingsRequest(SettingsIn):
    k: StrictInt
    tau: StrictInt | StrictFloat | None = None
    reject_unknown: StrictBool

def _runtime(request: Request) -> Runtime:
    runtime = request.app.state.runtime
    if runtime is None:
        raise HTTPException(status_code=500, detail="Runtime Eigenfaces belum tersedia.")
    return runtime

def _snapshot(runtime: Runtime) -> Snapshot:
    snapshot = runtime.store.current
    if snapshot is None:
        reason = getattr(runtime.store, "error", "")
        detail = f"Model belum siap digunakan. {reason}" if reason else "Model belum siap digunakan."
        raise HTTPException(status_code=500, detail=detail)
    return snapshot

def _positive_tau(value: float | None) -> float | None:
    if value is None or not math.isfinite(value) or value <= 0:
        return None
    return float(value)

def _model_number(value) -> float:
    result = float(value)
    if not math.isfinite(result):
        raise HTTPException(status_code=500, detail="Model menghasilkan nilai yang tidak valid.")
    return result

def _status(snapshot: Snapshot) -> Status:
    return Status(
        version=int(snapshot.version),
        k=int(snapshot.k),
        tau=_model_number(snapshot.tau),
        reject_unknown=bool(snapshot.reject_unknown),
        image_count=len(snapshot.paths),
        subject_count=len(set(snapshot.labels)),
        rank=int(snapshot.rank),
        eta=_model_number(snapshot.eta),
        eta_by_k=[round(_model_number(value), 6) for value in snapshot.eta_by_k],
    )

def _image_url(runtime: Runtime, path: Path) -> str:
    return quote(runtime.dataset.image_url(path), safe="/")

def _data_uri(image: Image.Image) -> str:
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")

def _render_vector(runtime: Runtime, vector, shape: tuple[int, int]) -> str:
    with runtime.engine.to_image(vector, shape) as rendered:
        return _data_uri(rendered)

def _read_image(upload: UploadFile) -> Image.Image:
    name = upload.filename or "berkas"
    upload.file.seek(0)
    content = upload.file.read(MAX_IMAGE_BYTES + 1)
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail=f'"{name}" lebih dari 5 MB.')
    if not content:
        raise HTTPException(status_code=400, detail=f'"{name}" kosong.')

    try:
        with Image.open(BytesIO(content), formats=IMAGE_FORMATS) as image:
            limit = Image.MAX_IMAGE_PIXELS
            if limit is not None and image.width * image.height > limit:
                raise HTTPException(status_code=400, detail=f'Dimensi "{name}" terlalu besar.')
            image.verify()
        with Image.open(BytesIO(content), formats=IMAGE_FORMATS) as image:
            image.load()
            try:
                return ImageOps.exif_transpose(image)
            except (OSError, ValueError, TypeError, KeyError, SyntaxError, RuntimeError):
                return image.copy()
    except Image.DecompressionBombError as exc:
        raise HTTPException(status_code=400, detail=f'Dimensi "{name}" terlalu besar.') from exc
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, OverflowError) as exc:
        raise HTTPException(
            status_code=400,
            detail=f'"{name}" harus berupa citra PNG atau JPEG yang dapat dibaca.',
        ) from exc

RuntimeDependency = Annotated[Runtime, Depends(_runtime)]

@router.get("/status", response_model=Status)
def status(runtime: RuntimeDependency) -> Status:
    return _status(_snapshot(runtime))

@router.get("/subjects", response_model=list[SubjectSummary])
def subjects(runtime: RuntimeDependency) -> list[SubjectSummary]:
    snapshot = _snapshot(runtime)
    grouped: dict[str, list[Path]] = {}
    for subject_id, path in zip(snapshot.labels, snapshot.paths):
        grouped.setdefault(subject_id, []).append(path)
    return [
        SubjectSummary(id=subject_id, count=len(paths), cover=_image_url(runtime, paths[0]))
        for subject_id, paths in grouped.items()
    ]

@router.get("/subjects/{id}", response_model=SubjectDetail)
def subject(id: str, runtime: RuntimeDependency) -> SubjectDetail:
    snapshot = _snapshot(runtime)
    images = [
        _image_url(runtime, path)
        for label, path in zip(snapshot.labels, snapshot.paths)
        if label == id
    ]
    if not images:
        raise HTTPException(status_code=404, detail=f'Subjek "{id}" tidak ditemukan.')
    return SubjectDetail(id=id, images=images)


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


@router.post("/recognize", response_model=RecognizeResult)
def recognize(runtime: RuntimeDependency, image: Annotated[list[UploadFile], File()]) -> RecognizeResult:
    if len(image) != 1:
        raise HTTPException(status_code=400, detail="Unggah tepat satu citra wajah.")
    snapshot = _snapshot(runtime)
    tau = _positive_tau(snapshot.tau)
    if snapshot.reject_unknown and tau is None:
        raise HTTPException(status_code=500, detail="Pengaturan ambang model tidak valid.")

    with _read_image(image[0]) as query:
        started = perf_counter()
        vector = runtime.engine.preprocess(query)
        result = snapshot.index.match(vector, tau=tau if snapshot.reject_unknown else None)
        elapsed = round((perf_counter() - started) * 1000, 2)

    return RecognizeResult(
        subject_id=snapshot.labels[result.index],
        match_image=_image_url(runtime, snapshot.paths[result.index]),
        distance=_model_number(result.distance),
        recognized=bool(result.recognized),
        tau=_model_number(snapshot.tau),
        reject_unknown=bool(snapshot.reject_unknown),
        k=int(snapshot.k),
        eta=_model_number(snapshot.eta),
        time_ms=elapsed,
    )

def _target_subject(runtime: Runtime, subject_id: str | None, new_subject: str | None) -> str:
    subjects_by_id = runtime.dataset.subjects()
    if new_subject is not None:
        label = new_subject.strip()
        if not label:
            raise HTTPException(status_code=400, detail="Nama subjek baru tidak boleh kosong.")
        if not runtime.dataset.valid_name(label):
            raise HTTPException(
                status_code=400,
                detail="Nama subjek hanya boleh berisi huruf, angka, spasi, titik, _ dan -.",
            )
        if any(existing.casefold() == label.casefold() for existing in subjects_by_id):
            raise HTTPException(
                status_code=400,
                detail=f'Subjek "{label}" sudah terdaftar. Pilih "Subjek terdaftar".',
            )
        if runtime.dataset.is_flat() and ("_" in label or "-" in label):
            raise HTTPException(
                status_code=400,
                detail="Nama subjek pada dataset datar tidak boleh memuat _ atau -.",
            )
    else:
        label = (subject_id or "").strip()
        if not label:
            raise HTTPException(status_code=400, detail="Pilih subjek tujuan terlebih dahulu.")
        if label not in subjects_by_id:
            raise HTTPException(status_code=404, detail=f'Subjek "{label}" tidak ditemukan.')

    root = runtime.dataset.ROOT.resolve()
    folder = (root / label).resolve()
    if folder.parent != root:
        raise HTTPException(status_code=400, detail="Direktori subjek tidak valid.")
    return label

async def _validate_subject_fields(request: Request) -> None:
    form = await request.form()
    subject_ids = form.getlist("subjectId")
    new_subjects = form.getlist("newSubject")
    if len(subject_ids) + len(new_subjects) != 1:
        raise HTTPException(
            status_code=400,
            detail="Pilih tepat satu subjek terdaftar atau nama subjek baru.",
        )
    if new_subjects:
        value = new_subjects[0]
        if not isinstance(value, str) or not value.strip():
            raise HTTPException(status_code=400, detail="Nama subjek baru tidak boleh kosong.")
    else:
        value = subject_ids[0]
        if not isinstance(value, str) or not value.strip():
            raise HTTPException(status_code=400, detail="Pilih subjek tujuan terlebih dahulu.")

def _rollback_uploads(
    saved_paths: list[Path],
    target_dir: Path,
    before_files: set[Path],
    subject_dir: Path,
    created_subject_dir: bool,
) -> None:
    to_remove = set(saved_paths)
    if target_dir.is_dir():
        try:
            for entry in target_dir.iterdir():
                if entry.is_file() and entry not in before_files:
                    to_remove.add(entry)
        except OSError:
            logger.exception("Gagal memindai berkas baru untuk rollback di %s", target_dir)

    for path in to_remove:
        try:
            path.unlink(missing_ok=True)
        except OSError:
            logger.exception("Gagal menghapus berkas rollback: %s", path)

    if created_subject_dir and subject_dir.is_dir():
        try:
            subject_dir.rmdir()
        except OSError:
            logger.warning("Direktori subjek baru tidak dapat dihapus saat rollback: %s", subject_dir)


@router.post(
    "/dataset",
    response_model=AddResult,
    status_code=201,
    dependencies=[Depends(_validate_subject_fields)],
)
def add_images(
    runtime: RuntimeDependency,
    images: Annotated[list[UploadFile], File()],
    subjectId: Annotated[str | None, Form()] = None,
    newSubject: Annotated[str | None, Form()] = None,
) -> AddResult:
    if not images:
        raise HTTPException(status_code=400, detail="Pilih minimal satu citra wajah.")
    for upload in images:
        _read_image(upload).close()
    with runtime.write_lock:
        label = _target_subject(runtime, subjectId, newSubject)
        root = runtime.dataset.ROOT.resolve()
        is_flat = runtime.dataset.is_flat()
        subject_dir = (root / label).resolve()
        target_dir = root if is_flat else subject_dir
        created_subject_dir = (not is_flat) and (not subject_dir.exists())
        before_files = set(target_dir.iterdir()) if target_dir.is_dir() else set()
        saved_paths: list[Path] = []

        try:
            for number, upload in enumerate(images):
                with _read_image(upload) as decoded, decoded.convert("RGB") as rgb:
                    saved_paths.append(runtime.dataset.save_upload(label, rgb, number))
        except HTTPException:
            _rollback_uploads(saved_paths, target_dir, before_files, subject_dir, created_subject_dir)
            raise
        except Exception as exc:
            logger.exception("Gagal menyimpan citra unggahan untuk subjek %s", label)
            _rollback_uploads(saved_paths, target_dir, before_files, subject_dir, created_subject_dir)
            raise HTTPException(
                status_code=500,
                detail="Gagal menyimpan citra ke penyimpanan. Perubahan dataset dibatalkan.",
            ) from exc

        try:
            updated = runtime.store.train(preserve_current=True)
        except Exception as exc:
            logger.exception("Pelatihan ulang memicu galat tak terduga.")
            _rollback_uploads(saved_paths, target_dir, before_files, subject_dir, created_subject_dir)
            raise HTTPException(
                status_code=500,
                detail="Model gagal diperbarui sehingga perubahan dataset dibatalkan.",
            ) from exc

        if updated is None:
            reason = getattr(runtime.store, "error", "")
            logger.error("Pelatihan ulang gagal: %s", reason)
            _rollback_uploads(saved_paths, target_dir, before_files, subject_dir, created_subject_dir)
            detail = (
                f"Model gagal diperbarui sehingga perubahan dataset dibatalkan. {reason}"
                if reason
                else "Model gagal diperbarui sehingga perubahan dataset dibatalkan."
            )
            raise HTTPException(status_code=500, detail=detail)
        return AddResult(subject_id=label, added=len(images), status=_status(updated))

@router.get("/eigenfaces", response_model=EigenfaceGallery)
def eigenfaces(
    runtime: RuntimeDependency, count: Annotated[int, Query(ge=1, le=64)] = 16
) -> EigenfaceGallery:
    snapshot = _snapshot(runtime)
    model = snapshot.model
    total = min(count, snapshot.rank)
    return EigenfaceGallery(
        mean_face=_render_vector(runtime, model.mean, model.shape),
        items=[
            Eigenface(
                index=i + 1,
                sigma=round(_model_number(model.sigmas[i]), 3),
                image=_render_vector(runtime, model.U[:, i], model.shape),
            )
            for i in range(total)
        ],
    )

@router.put("/settings", response_model=Status)
def settings(body: SettingsRequest, runtime: RuntimeDependency) -> Status:
    with runtime.write_lock:
        snapshot = _snapshot(runtime)
        try:
            k = validate_k(body.k, snapshot.rank)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        try:
            submitted = float(body.tau) if body.tau is not None else None
        except OverflowError as exc:
            raise HTTPException(status_code=400, detail="Ambang τ harus lebih besar dari 0.") from exc

        tau = _positive_tau(submitted)
        if body.reject_unknown:
            if tau is None:
                raise HTTPException(status_code=400, detail="Ambang τ harus lebih besar dari 0.")
        elif tau is None:
            tau = _positive_tau(snapshot.tau)
            if tau is None:
                raise HTTPException(status_code=400, detail="Ambang τ harus lebih besar dari 0.")

        try:
            updated = runtime.store.update_settings(k, tau, body.reject_unknown)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except RuntimeError as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc
        except OSError as exc:
            logger.exception("Gagal menyimpan pengaturan ke disk.")
            raise HTTPException(status_code=500, detail="Gagal menyimpan pengaturan ke penyimpanan.") from exc
        return _status(updated)
