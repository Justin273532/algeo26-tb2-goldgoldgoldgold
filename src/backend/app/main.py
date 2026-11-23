import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from .routes import Runtime, router


logger = logging.getLogger(__name__)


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
    fields = dict.fromkeys(".".join(map(str, issue["loc"][1:])) for issue in issues)
    names = ", ".join(name for name in fields if name)
    detail = f"Masukan tidak valid pada {names}." if names else "Format permintaan tidak valid."
    return JSONResponse({"detail": detail}, status_code=422)


@app.exception_handler(Exception)
async def unexpected_error(request: Request, error: Exception):
    logger.error("Kesalahan saat menangani %s %s", request.method, request.url.path, exc_info=error)
    return JSONResponse({"detail": "Terjadi kesalahan internal pada server."}, status_code=500)
