from __future__ import annotations

from dataclasses import dataclass
from typing import Callable, Optional, Tuple

import numpy as np

from .eigen import symmetric_eigen

EigenSolver = Callable[[np.ndarray], Tuple[np.ndarray, np.ndarray]]
ACCURACY_TOL = 1e-6


def frobenius_norm(A: np.ndarray) -> float:
    A = np.asarray(A, dtype=np.float64)
    return float(np.sqrt(np.sum(A * A)))


@dataclass(frozen=True)
class SVDResult:
    U: np.ndarray
    sigma: np.ndarray
    V: np.ndarray
    gamma: np.ndarray
    tol: float

    @property
    def rank(self) -> int:
        return int(self.sigma.shape[0])

    def reconstruct(self, k: Optional[int] = None) -> np.ndarray:
        k = self.rank if k is None else k
        return (self.U[:, :k] * self.sigma[:k]) @ self.V[:, :k].T


def default_rtol(shape: Tuple[int, int]) -> float:
    return max(shape) * np.finfo(np.float64).eps


def _fix_signs(V: np.ndarray) -> np.ndarray:
    if V.size == 0:
        return V
    pivots = np.argmax(np.abs(V), axis=0)
    signs = np.sign(V[pivots, np.arange(V.shape[1])])
    signs[signs == 0] = 1.0
    return V * signs


def svd(
    A: np.ndarray,
    *,
    rtol: Optional[float] = None,
    eigh: Optional[EigenSolver] = None,
) -> SVDResult:
    A = np.asarray(A, dtype=np.float64)
    if A.ndim != 2:
        raise ValueError(f"Matriks A harus 2 dimensi, didapat {A.ndim} dimensi.")
    N, M = A.shape
    if N == 0 or M == 0:
        raise ValueError("Matriks A tidak boleh kosong.")
    if not np.all(np.isfinite(A)):
        raise ValueError("Matriks A mengandung NaN atau tak hingga.")
    if rtol is not None and not (np.isfinite(rtol) and rtol >= 0):
        raise ValueError("Toleransi rank harus bilangan tak negatif.")
    rtol = max(rtol or 0.0, default_rtol(A.shape))

    gram = A.T @ A
    gram = 0.5 * (gram + gram.T)

    gamma, V = (eigh or symmetric_eigen)(gram)
    gamma = np.asarray(gamma, dtype=np.float64).reshape(-1)
    V = np.asarray(V, dtype=np.float64)
    if gamma.shape != (M,) or V.shape != (M, M):
        raise ValueError(
            f"Eigen solver harus mengembalikan nilai ({M},) dan vektor ({M}, {M}), "
            f"didapat {gamma.shape} dan {V.shape}."
        )

    order = np.argsort(-gamma, kind="stable")
    gamma = gamma[order]
    V = V[:, order]

    if gamma[-1] < -rtol * float(np.max(np.abs(gamma))):
        raise RuntimeError(
            f"Nilai eigen AᵀA negatif terlalu besar ({gamma[-1]:.3e}), indikasi kesalahan perhitungan."
        )

    gamma_max = max(float(gamma[0]), 0.0)
    tol = rtol * gamma_max
    rank = int(np.count_nonzero(gamma > tol)) if gamma_max > 0 else 0

    V_r = _fix_signs(V[:, :rank])
    sigma = np.sqrt(gamma[:rank])
    U = (A @ V_r) / sigma if rank else np.zeros((N, 0))

    result = SVDResult(U=U, sigma=sigma, V=V_r, gamma=gamma, tol=tol)
    positive = np.clip(gamma, 0.0, None)
    total = float(positive.sum())
    truncation = float(np.sqrt(positive[rank:].sum() / total)) if total > 0 else 0.0
    ortho = orthonormality_error(U)
    recon = reconstruction_error(A, result)
    if ortho > ACCURACY_TOL or recon > truncation + ACCURACY_TOL:
        raise RuntimeError(
            f"Hasil SVD tidak akurat: max|UᵀU − I| = {ortho:.1e}, ‖A − UΣVᵀ‖/‖A‖ = {recon:.1e}."
        )
    return result


def orthonormality_error(Q: np.ndarray) -> float:
    Q = np.asarray(Q, dtype=np.float64)
    if Q.shape[1] == 0:
        return 0.0
    return float(np.max(np.abs(Q.T @ Q - np.eye(Q.shape[1]))))


def reconstruction_error(A: np.ndarray, result: SVDResult) -> float:
    A = np.asarray(A, dtype=np.float64)
    norm = frobenius_norm(A)
    residual = frobenius_norm(A - result.reconstruct())
    return residual / norm if norm > 0 else residual
