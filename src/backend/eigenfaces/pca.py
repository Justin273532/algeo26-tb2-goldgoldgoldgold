from __future__ import annotations

import numbers
from dataclasses import dataclass
from typing import Optional

import numpy as np

from .svd import EigenSolver, SVDResult, frobenius_norm, svd


def validate_k(k, rank: int) -> int:
    if rank < 1:
        raise ValueError(
            "Rank dataset 0: dibutuhkan minimal dua citra yang berbeda untuk membentuk ruang wajah."
        )
    if isinstance(k, (bool, np.bool_)) or not isinstance(k, numbers.Integral) or not 1 <= k <= rank:
        raise ValueError(f"Jumlah komponen k harus bilangan bulat 1–{rank}.")
    return int(k)


@dataclass(frozen=True)
class PCAModel:
    mean: np.ndarray
    A: np.ndarray
    decomposition: SVDResult

    @property
    def rank(self) -> int:
        return self.decomposition.rank

    @property
    def sigma(self) -> np.ndarray:
        return self.decomposition.sigma

    @property
    def n_pixels(self) -> int:
        return int(self.A.shape[0])

    @property
    def n_images(self) -> int:
        return int(self.A.shape[1])

    def basis(self, k: int) -> np.ndarray:
        k = validate_k(k, self.rank)
        return self.decomposition.U[:, :k]

    def eta_curve(self) -> np.ndarray:
        energy = np.cumsum(self.sigma**2)
        if energy.size == 0:
            return energy
        return energy / energy[-1]

    def eta(self, k: int) -> float:
        k = validate_k(k, self.rank)
        return float(self.eta_curve()[k - 1])

    def k_for_eta(self, target: float) -> int:
        if not (isinstance(target, numbers.Real) and 0 < target <= 1):
            raise ValueError("Target η harus di antara 0 (eksklusif) dan 1.")
        if self.rank < 1:
            validate_k(1, self.rank)
        return int(np.searchsorted(self.eta_curve(), target, side="left")) + 1


def fit_pca(
    images: np.ndarray,
    *,
    rtol: Optional[float] = None,
    eigh: Optional[EigenSolver] = None,
) -> PCAModel:
    images = np.asarray(images, dtype=np.float64)
    if images.ndim != 2:
        raise ValueError("Data latih harus berbentuk (jumlah citra, jumlah piksel).")
    if images.shape[0] < 1 or images.shape[1] < 1:
        raise ValueError("Data latih tidak boleh kosong.")
    mean = images.sum(axis=0) / images.shape[0]
    A = (images - mean).T
    if frobenius_norm(A) <= images.shape[0] * np.finfo(np.float64).eps * frobenius_norm(images):
        A = np.zeros_like(A)
    return PCAModel(mean=mean, A=A, decomposition=svd(A, rtol=rtol, eigh=eigh))
