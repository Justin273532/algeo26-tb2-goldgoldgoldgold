import os
import re
import time
from pathlib import Path

from PIL import Image

def repo_data(*parts: str) -> Path:
    return Path(__file__).resolve().parents[3].joinpath("data", *parts)

ROOT = Path(os.environ.get("DATASET_DIR") or repo_data("train")).resolve()
EXTENSIONS = {".png", ".jpg", ".jpeg"}
NAME_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 _.-]{0,39}$")

def _is_image(path: Path) -> bool:
    return path.is_file() and path.suffix.lower() in EXTENSIONS

def _natural_key(text: str):
    return [int(part) if part.isdigit() else part.lower() for part in re.split(r"(\d+)", text)]

def _flat_label(path: Path) -> str:
    return re.split(r"[_-]", path.stem, maxsplit=1)[0]

def is_flat() -> bool:
    if not ROOT.is_dir():
        return False
    has_dirs = any(p.is_dir() for p in ROOT.iterdir())
    return not has_dirs and any(_is_image(p) for p in ROOT.iterdir())

def scan() -> list[tuple[str, Path]]:
    if not ROOT.is_dir():
        return []
    items: list[tuple[str, Path]] = []
    if is_flat():
        items = [(_flat_label(p), p) for p in ROOT.iterdir() if _is_image(p)]
    else:
        for folder in ROOT.iterdir():
            if folder.is_dir():
                items.extend((folder.name, p) for p in folder.iterdir() if _is_image(p))
    items.sort(key=lambda item: (_natural_key(item[0]), _natural_key(item[1].name)))
    return items

def subjects() -> dict[str, list[Path]]:
    grouped: dict[str, list[Path]] = {}
    for subject, path in scan():
        grouped.setdefault(subject, []).append(path)
    return grouped

def image_url(path: Path) -> str:
    return "/api/images/" + path.relative_to(ROOT).as_posix()

def resolve_image(relative: str) -> Path | None:
    candidate = (ROOT / relative).resolve()
    if ROOT not in candidate.parents or not _is_image(candidate):
        return None
    return candidate

def valid_name(name: str) -> bool:
    return bool(NAME_PATTERN.match(name))

def save_upload(subject: str, image: Image.Image, n: int) -> Path:
    stamp = time.time_ns()
    if is_flat():
        target = ROOT / f"{subject}_upload_{stamp}_{n}.png"
    else:
        folder = ROOT / subject
        folder.mkdir(parents=True, exist_ok=True)
        target = folder / f"upload_{stamp}_{n}.png"
    image.save(target, format="PNG")
    return target