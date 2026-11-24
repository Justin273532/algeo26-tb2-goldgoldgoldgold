import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException as StarletteHTTPException

from .routes import Runtime, router

logger = logging.getLogger(__name__)

ALLOWED_ERRORS = {400, 404, 500}
FIELD_MESSAGES = {
    "image": "Pilih satu citra wajah.",
    "images": "Pilih minimal satu citra wajah.",
    "k": "Jumlah komponen k harus bilangan bulat.",
    "tau": "Ambang τ harus berupa angka.",
    "rejectUnknown": "Pilihan penolakan wajah tidak dikenal harus berupa boolean.",
    "reject_unknown": "Pilihan penolakan wajah tidak dikenal harus berupa boolean.",
    "count": "Jumlah eigenface harus 1-64.",
}


def _load_runtime() -> Runtime:
    from . import dataset, engine
    from .state import store

    return Runtime(dataset, engine, store)


@asynccontextmanager
async def lifespan(application: FastAPI):
    application.state.runtime = None
    try:
        runtime = _load_runtime()
    except ImportError:
        logger.exception("Modul runtime Eigenfaces belum tersedia.")
    except Exception:
        logger.exception("Modul runtime Eigenfaces gagal dimuat.")
    else:
        try:
            snapshot = await run_in_threadpool(runtime.store.train)
        except Exception:
            logger.exception("Inisialisasi model Eigenfaces gagal.")
        else:
            application.state.runtime = runtime
            if snapshot is None:
                logger.error("Inisialisasi model gagal: %s", runtime.store.error)
    yield


app = FastAPI(title="EigenTsar API", lifespan=lifespan)
app.state.runtime = None
app.include_router(router, prefix="/api")


@app.exception_handler(RequestValidationError)
async def invalid_request(request: Request, error: RequestValidationError):
    issues = error.errors()
    if any(issue["type"] in {"json_invalid", "value_error.jsondecode"} for issue in issues):
        return JSONResponse({"detail": "Format JSON tidak valid."}, status_code=400)
    messages = []
    for issue in issues:
        field_name = str(issue["loc"][-1]) if issue.get("loc") else ""
        if field_name in FIELD_MESSAGES:
            messages.append(FIELD_MESSAGES[field_name])
        elif field_name:
            messages.append(f"Isian {field_name} tidak valid.")
        else:
            messages.append("Format permintaan tidak valid.")
    detail = " ".join(dict.fromkeys(messages)) or "Format permintaan tidak valid."
    return JSONResponse({"detail": detail}, status_code=400)


@app.exception_handler(StarletteHTTPException)
async def http_error(request: Request, error: StarletteHTTPException):
    code = error.status_code
    if code not in ALLOWED_ERRORS:
        code = 500 if code >= 500 else 400
    detail = error.detail if isinstance(error.detail, str) else "Permintaan tidak valid."
    if error.status_code == 404 and detail == "Not Found":
        detail = "Sumber daya tidak ditemukan."
    elif code != error.status_code:
        detail = "Permintaan tidak valid." if code == 400 else "Terjadi kesalahan di server."
    return JSONResponse({"detail": detail}, status_code=code)


@app.exception_handler(Exception)
async def unexpected_error(request: Request, error: Exception):
    logger.error("Kesalahan saat menangani %s %s", request.method, request.url.path, exc_info=error)
    return JSONResponse({"detail": "Terjadi kesalahan internal pada server."}, status_code=500)
