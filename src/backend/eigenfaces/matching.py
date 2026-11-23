from __future__ import annotations

import numbers
from dataclasses import dataclass
from typing import Optional, Sequence, Tuple

import numpy as np

from .pca import PCAModel, validate_k

TIE_RTOL = 1e-9
TIE_ATOL = 1e-12


def euclidean_distances(Z: np.ndarray, c_q: np.ndarray) -> np.ndarray:
    Z = np.asarray(Z, dtype=np.float64)
    c_q = np.asarray(c_q, dtype=np.float64).reshape(-1)
    if Z.ndim != 2 or Z.shape[0] != c_q.shape[0]:
        raise ValueError(f"Dimensi tidak cocok: Z {Z.shape}, c_q {c_q.shape}.")
    return np.sqrt(np.sum((Z - c_q[:, None]) ** 2, axis=0))


def nearest(
    distances: np.ndarray, *, rtol: float = TIE_RTOL, atol: float = TIE_ATOL
) -> Tuple[int, Tuple[int, ...]]:
    distances = np.asarray(distances, dtype=np.float64).reshape(-1)
    if distances.size == 0:
        raise ValueError("Tidak ada citra latih untuk dicocokkan.")
    d_min = float(distances.min())
    ties = np.flatnonzero(distances <= d_min + max(atol, rtol * d_min))
    return int(ties[0]), tuple(int(i) for i in ties)


def _validate_tau(tau) -> Optional[float]:
    if tau is None:
        return None
    if isinstance(tau, bool) or not isinstance(tau, numbers.Real) or not (np.isfinite(tau) and tau > 0):
        raise ValueError("Ambang τ harus lebih besar dari 0.")
    return float(tau)


@dataclass(frozen=True)
class MatchResult:
    index: int
    label: Optional[str]
    distance: float
    recognized: bool
    tau: Optional[float]
    ties: Tuple[int, ...]
    tied_labels: Tuple[str, ...]
    coefficients: np.ndarray
    distances: np.ndarray

    @property
    def ambiguous(self) -> bool:
        if len(self.ties) < 2:
            return False
        return not self.tied_labels or len(set(self.tied_labels)) > 1


class FaceIndex:
    def __init__(self, model: PCAModel, k: int, labels: Optional[Sequence[str]] = None):
        self.k = validate_k(k, model.rank)
        self.model = model
        self.basis = model.basis(self.k)
        self.weights = self.basis.T @ model.A
        if labels is not None:
            labels = tuple(labels)
            if len(labels) != model.n_images:
                raise ValueError(
                    f"Jumlah label ({len(labels)}) harus sama dengan jumlah citra latih ({model.n_images})."
                )
        self.labels = labels

    @property
    def eta(self) -> float:
        return self.model.eta(self.k)

    def project(self, image: np.ndarray) -> np.ndarray:
        query = np.asarray(image, dtype=np.float64)
        if query.ndim != 1:
            raise ValueError(f"Citra uji harus sudah divektorisasi (1 dimensi), didapat bentuk {query.shape}.")
        if query.shape[0] != self.model.n_pixels:
            raise ValueError(
                f"Ukuran citra uji ({query.shape[0]} piksel) tidak sama dengan citra latih "
                f"({self.model.n_pixels} piksel)."
            )
        if not np.all(np.isfinite(query)):
            raise ValueError("Citra uji mengandung NaN atau tak hingga.")
        return self.basis.T @ (query - self.model.mean)

    def match(self, image: np.ndarray, *, tau: Optional[float] = None) -> MatchResult:
        tau = _validate_tau(tau)
        c_q = self.project(image)
        distances = euclidean_distances(self.weights, c_q)
        best, ties = nearest(distances)
        d_min = float(distances[best])
        return MatchResult(
            index=best,
            label=self.labels[best] if self.labels is not None else None,
            distance=d_min,
            recognized=True if tau is None else d_min <= tau,
            tau=tau,
            ties=ties,
            tied_labels=tuple(self.labels[i] for i in ties) if self.labels is not None else (),
            coefficients=c_q,
            distances=distances,
        )
