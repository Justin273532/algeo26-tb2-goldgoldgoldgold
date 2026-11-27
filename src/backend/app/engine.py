from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageOps

from eigenfaces import PCAModel, fit_pca, validate_k

IMAGE_WIDTH = 64
IMAGE_HEIGHT = 80

@dataclass(frozen=True)
class Model:
    pca: PCAModel
    shape: tuple[int, int]

    @property
    def mean(self) -> np.ndarray:
        return self.pca.mean

    @property
    def U(self) -> np.ndarray:
        return self.pca.decomposition.U

    @property
    def sigmas(self) -> np.ndarray:
        return self.pca.sigma

def normalize_orientation(img: Image.Image) -> Image.Image:
    try:
        return ImageOps.exif_transpose(img)
    except (OSError, ValueError, TypeError, KeyError, SyntaxError, RuntimeError):
        return img.copy()

def preprocess(img: Image.Image) -> np.ndarray:
    with normalize_orientation(img) as upright:
        with upright.convert("L") as gray_full:
            with gray_full.resize((IMAGE_WIDTH, IMAGE_HEIGHT), Image.Resampling.BILINEAR) as gray:
                pixels = np.asarray(gray, dtype=np.float64) / 255.0
    return pixels.flatten(order="F")

def to_image(vector: np.ndarray, shape: tuple[int, int]) -> Image.Image:
    lo, hi = float(vector.min()), float(vector.max())
    if hi - lo == 0:
        scaled = np.full(vector.shape, 128.0)
    else:
        scaled = 255.0 * (vector - lo) / (hi - lo)
    return Image.fromarray(scaled.reshape(shape, order="F").astype(np.uint8), mode="L")

def train(X: np.ndarray) -> Model:
    pca = fit_pca(X.T)
    validate_k(1, pca.rank)
    return Model(pca=pca, shape=(IMAGE_HEIGHT, IMAGE_WIDTH))
