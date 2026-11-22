from __future__ import annotations

import math
from typing import List, Tuple

import numpy as np

EPS = float(np.finfo(np.float64).eps)
MAX_IT = 60


def householder_vector(x: np.ndarray) -> Tuple[np.ndarray, float, float]:
    tail_sq = float(x[1:] @ x[1:])
    v = x.copy()
    if tail_sq == 0.0:
        return v, 0.0, float(x[0])
    alpha = math.sqrt(float(x[0]) ** 2 + tail_sq)
    if x[0] > 0:
        alpha = -alpha
    v[0] = x[0] - alpha
    beta = 2.0 / float(v @ v)
    return v, beta, alpha


def tridiagonalize(S: np.ndarray) -> Tuple[List[float], List[float], np.ndarray]:
    T = np.array(S, dtype=np.float64)
    n = T.shape[0]
    reflectors = []
    for k in range(n - 2):
        x = T[k + 1 :, k]
        v, beta, alpha = householder_vector(x)
        reflectors.append((v, beta))
        if beta == 0.0:
            continue
        trailing = T[k + 1 :, k + 1 :]
        p = beta * (trailing @ v)
        w = p - (0.5 * beta * float(p @ v)) * v
        trailing -= np.outer(v, w)
        trailing -= np.outer(w, v)
        T[k + 1 :, k] = 0.0
        T[k, k + 1 :] = 0.0
        T[k + 1, k] = alpha
        T[k, k + 1] = alpha

    Q = np.eye(n)
    for k in range(len(reflectors) - 1, -1, -1):
        v, beta = reflectors[k]
        if beta == 0.0:
            continue
        block = Q[k + 1 :, k + 1 :]
        block -= np.outer(beta * v, v @ block)

    diag = [float(T[i, i]) for i in range(n)]
    off = [float(T[i + 1, i]) for i in range(n - 1)]
    return diag, off, Q


def _wilkinson_shift(a: float, b: float, c: float) -> float:
    delta = 0.5 * (a - c)
    if b == 0.0:
        return c
    sign = 1.0 if delta >= 0 else -1.0
    return c - b * b / (delta + sign * math.hypot(delta, b))


def _negligible(off: float, diag_a: float, diag_b: float) -> bool:
    return abs(off) <= EPS * (abs(diag_a) + abs(diag_b))


def tridiagonal_qr(diag: List[float], off: List[float], Qt: np.ndarray) -> None:
    end = len(diag) - 1
    it = 0
    rotation = np.empty((2, 2))
    while end > 0:
        if _negligible(off[end - 1], diag[end - 1], diag[end]):
            off[end - 1] = 0.0
            end -= 1
            it = 0
            continue
        start = end - 1
        while start > 0 and not _negligible(off[start - 1], diag[start - 1], diag[start]):
            start -= 1
        if start > 0:
            off[start - 1] = 0.0

        it += 1
        if it > MAX_IT:
            raise RuntimeError("Iterasi QR tidak konvergen.")

        shift = _wilkinson_shift(diag[end - 1], off[end - 1], diag[end])
        x = diag[start] - shift
        z = off[start]
        for k in range(start, end):
            norm = math.hypot(x, z)
            if norm == 0.0:
                c, s = 1.0, 0.0
            else:
                c, s = x / norm, z / norm
            if k > start:
                off[k - 1] = norm

            a, b, cc = diag[k], off[k], diag[k + 1]
            cs = c * s
            diag[k] = c * c * a + 2.0 * cs * b + s * s * cc
            diag[k + 1] = s * s * a - 2.0 * cs * b + c * c * cc
            off[k] = cs * (cc - a) + (c * c - s * s) * b

            if k < end - 1:
                z = s * off[k + 1]
                off[k + 1] = c * off[k + 1]
                x = off[k]

            rotation[0, 0] = c
            rotation[0, 1] = s
            rotation[1, 0] = -s
            rotation[1, 1] = c
            Qt[k : k + 2] = rotation @ Qt[k : k + 2]


def symmetric_eigen(S: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    S = np.asarray(S, dtype=np.float64)
    if S.ndim != 2 or S.shape[0] != S.shape[1]:
        raise ValueError(f"Matriks harus persegi, didapat {S.shape}.")
    n = S.shape[0]
    if n == 0:
        return np.zeros(0), np.zeros((0, 0))
    if not np.all(np.isfinite(S)):
        raise ValueError("Matriks mengandung NaN atau tak hingga.")
    if np.max(np.abs(S - S.T)) > 1e-10 * max(np.max(np.abs(S)), 1.0):
        raise ValueError("Matriks harus simetris.")

    diag, off, Q = tridiagonalize(0.5 * (S + S.T))
    Qt = np.ascontiguousarray(Q.T)
    tridiagonal_qr(diag, off, Qt)

    values = np.array(diag)
    order = np.argsort(-values, kind="stable")
    return values[order], Qt[order].T
