import json
import logging
import math
import os
import tempfile
import threading
from dataclasses import dataclass, replace
from pathlib import Path

import numpy as np
from eigenfaces import FaceIndex, validate_k
from PIL import Image

from . import dataset, engine

logger = logging.getLogger(__name__)

SETTINGS_PATH = Path(os.environ.get("SETTINGS_PATH") or dataset.repo_data("settings.json"))
DEFAULT_SETTINGS = {"k": 50, "tau": 12.5, "rejectUnknown": True}


@dataclass(frozen=True)
class Snapshot:
    version: int
    model: engine.Model
    labels: list[str]
    paths: list[Path]
    index: FaceIndex
    tau: float
    reject_unknown: bool

    @property
    def k(self) -> int:
        return self.index.k

    @property
    def rank(self) -> int:
        return self.model.pca.rank

    @property
    def eta_by_k(self) -> np.ndarray:
        return self.model.pca.eta_curve()

    @property
    def eta(self) -> float:
        return self.index.eta


def _valid_k_setting(value) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        return None
    return value


def _valid_tau_setting(value) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    try:
        result = float(value)
    except OverflowError:
        return None
    if not math.isfinite(result) or result <= 0:
        return None
    return result


def _sanitize_settings(raw) -> dict:
    if not isinstance(raw, dict):
        logger.warning("Format settings.json tidak valid (bukan objek JSON); menggunakan nilai bawaan.")
        return dict(DEFAULT_SETTINGS)

    result = dict(DEFAULT_SETTINGS)

    if "k" in raw:
        k = _valid_k_setting(raw["k"])
        if k is not None:
            result["k"] = k
        else:
            logger.warning("Nilai k pada settings.json tidak valid (%r); menggunakan bawaan.", raw["k"])

    if "tau" in raw:
        tau = _valid_tau_setting(raw["tau"])
        if tau is not None:
            result["tau"] = tau
        else:
            logger.warning("Nilai tau pada settings.json tidak valid (%r); menggunakan bawaan.", raw["tau"])

    if "rejectUnknown" in raw:
        if isinstance(raw["rejectUnknown"], bool):
            result["rejectUnknown"] = raw["rejectUnknown"]
        else:
            logger.warning(
                "Nilai rejectUnknown pada settings.json tidak valid (%r); menggunakan bawaan.",
                raw["rejectUnknown"],
            )

    return result


def _load_settings() -> dict:
    try:
        raw = json.loads(SETTINGS_PATH.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return dict(DEFAULT_SETTINGS)
    except (OSError, ValueError) as exc:
        logger.warning("Gagal membaca %s (%s); menggunakan nilai bawaan.", SETTINGS_PATH, exc)
        return dict(DEFAULT_SETTINGS)
    return _sanitize_settings(raw)


def _save_settings(k: int, tau: float, reject_unknown: bool) -> None:
    valid_k = _valid_k_setting(k)
    valid_tau = _valid_tau_setting(tau)
    if valid_k is None:
        raise ValueError("Jumlah komponen k harus bilangan bulat positif.")
    if valid_tau is None:
        raise ValueError("Ambang τ harus berupa angka hingga yang positif.")
    if not isinstance(reject_unknown, bool):
        raise ValueError("Pengaturan rejectUnknown harus berupa boolean.")

    payload = json.dumps(
        {"k": valid_k, "tau": valid_tau, "rejectUnknown": reject_unknown},
        indent=2,
    )
    SETTINGS_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            dir=SETTINGS_PATH.parent,
            prefix=".settings.",
            suffix=".tmp",
            delete=False,
        ) as handle:
            tmp_path = Path(handle.name)
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_path, SETTINGS_PATH)
        tmp_path = None
    finally:
        if tmp_path is not None:
            try:
                tmp_path.unlink(missing_ok=True)
            except OSError:
                logger.warning("Gagal membersihkan berkas sementara pengaturan: %s", tmp_path)


class ModelStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.current: Snapshot | None = None
        self.error = "Model belum dibentuk."
        self.version = 0

    def _fail(self, message: str, *, preserve_current: bool) -> None:
        if not preserve_current:
            self.current = None
        self.error = message
        return None

    def train(self, *, preserve_current: bool = False) -> Snapshot | None:
        with self._lock:
            items = dataset.scan()
            if not items:
                return self._fail(
                    f"Dataset kosong. Letakkan citra training di {dataset.ROOT}.",
                    preserve_current=preserve_current,
                )

            columns, labels, paths = [], [], []
            for subject, path in items:
                try:
                    with Image.open(path) as img:
                        columns.append(engine.preprocess(img))
                except (Image.DecompressionBombError, OSError, ValueError, SyntaxError, OverflowError) as exc:
                    logger.warning("Melewati citra training yang tidak dapat dibaca: %s (%s)", path, exc)
                    continue
                labels.append(subject)
                paths.append(path)

            if not columns:
                return self._fail(
                    "Tidak ada citra training yang dapat dibaca.",
                    preserve_current=preserve_current,
                )

            X = np.stack(columns, axis=1)
            try:
                model = engine.train(X)
                settings = _load_settings()
                k = max(1, min(settings["k"], model.pca.rank))
                index = FaceIndex(model.pca, k, labels)
            except (ValueError, RuntimeError, NotImplementedError) as exc:
                return self._fail(str(exc), preserve_current=preserve_current)

            next_version = self.version + 1
            snapshot = Snapshot(
                version=next_version,
                model=model,
                labels=labels,
                paths=paths,
                index=index,
                tau=settings["tau"],
                reject_unknown=settings["rejectUnknown"],
            )
            self.version = next_version
            self.current = snapshot
            self.error = ""
            return snapshot

    def update_settings(self, k: int, tau: float, reject_unknown: bool) -> Snapshot:
        with self._lock:
            snap = self.current
            if snap is None:
                raise RuntimeError("Model belum siap digunakan.")
            valid_k = validate_k(k, snap.rank)
            valid_tau = _valid_tau_setting(tau)
            if valid_tau is None:
                raise ValueError("Ambang τ harus lebih besar dari 0.")
            if not isinstance(reject_unknown, bool):
                raise ValueError("Pengaturan penolakan wajah tidak dikenal harus berupa boolean.")

            index = FaceIndex(snap.model.pca, valid_k, snap.labels)
            _save_settings(valid_k, valid_tau, reject_unknown)
            updated = replace(snap, index=index, tau=valid_tau, reject_unknown=reject_unknown)
            self.current = updated
            return updated


store = ModelStore()
