import json
import os
import threading
from dataclasses import dataclass, replace
from pathlib import Path

import numpy as np
from eigenfaces import FaceIndex
from PIL import Image

from . import dataset, engine

SETTINGS_PATH = Path(os.environ.get("SETTINGS_PATH", dataset.REPO_ROOT / "data" / "settings.json"))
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

def _load_settings() -> dict:
    try:
        data = json.loads(SETTINGS_PATH.read_text(encoding="utf-8"))
        return {**DEFAULT_SETTINGS, **{key: data[key] for key in DEFAULT_SETTINGS if key in data}}
    except (OSError, ValueError):
        return dict(DEFAULT_SETTINGS)

def _save_settings(k: int, tau: float, reject_unknown: bool) -> None:
    SETTINGS_PATH.parent.mkdir(parents=True, exist_ok=True)
    SETTINGS_PATH.write_text(
        json.dumps({"k": k, "tau": tau, "rejectUnknown": reject_unknown}, indent=2), encoding="utf-8"
    )

class ModelStore:
    def __init__(self) -> None:
        self._train_lock = threading.Lock()
        self.current: Snapshot | None = None
        self.error = "Model belum dibentuk."
        self.version = 0

    def _fail(self, message: str) -> None:
        self.current = None
        self.error = message

    def train(self) -> Snapshot | None:
        with self._train_lock:
            items = dataset.scan()
            if not items:
                return self._fail(f"Dataset kosong. Letakkan citra training di {dataset.ROOT}.")

            columns, labels, paths = [], [], []
            for subject, path in items:
                try:
                    with Image.open(path) as img:
                        columns.append(engine.preprocess(img))
                except OSError:
                    continue
                labels.append(subject)
                paths.append(path)

            if not columns:
                return self._fail("Tidak ada citra training yang dapat dibaca.")

            X = np.stack(columns, axis=1)
            try:
                model = engine.train(X)
            except (ValueError, RuntimeError, NotImplementedError) as exc:
                return self._fail(str(exc))

            settings = _load_settings()
            k = max(1, min(int(settings["k"]), model.pca.rank))
            self.version += 1
            self.current = Snapshot(
                version=self.version,
                model=model,
                labels=labels,
                paths=paths,
                index=FaceIndex(model.pca, k, labels),
                tau=float(settings["tau"]),
                reject_unknown=bool(settings["rejectUnknown"]),
            )
            self.error = ""
            return self.current

    def update_settings(self, k: int, tau: float, reject_unknown: bool) -> Snapshot:
        _save_settings(k, tau, reject_unknown)
        index = FaceIndex(self.current.model.pca, k, self.current.labels)
        self.current = replace(self.current, index=index, tau=tau, reject_unknown=reject_unknown)
        return self.current

store = ModelStore()