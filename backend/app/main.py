import json
import logging
import time
import uuid
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.config import get_settings, production_problems
from app.db import engine
from app.routers import accessible, ai_teacher, assessment, auth, curriculum, progress, review

settings = get_settings()
if settings.environment == "production":
    _problems = production_problems(settings)
    if _problems:
        raise RuntimeError("Refusing to start in production:\n- " + "\n- ".join(_problems))


class _JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        out = {"time": self.formatTime(record), "level": record.levelname, "logger": record.name, "msg": record.getMessage()}
        for k in ("request_id", "method", "path", "status", "ms"):
            if hasattr(record, k):
                out[k] = getattr(record, k)
        if record.exc_info:
            out["exc"] = self.formatException(record.exc_info)
        return json.dumps(out)


_handler = logging.StreamHandler()
_handler.setFormatter(_JsonFormatter())
log = logging.getLogger("saarthi")
log.handlers = [_handler]
log.setLevel(settings.log_level)
log.propagate = False

app = FastAPI(
    title="SAARTHI API",
    version="0.1.0",
    # No public API docs in production.
    docs_url=None if settings.environment == "production" else "/docs",
    redoc_url=None,
    openapi_url=None if settings.environment == "production" else "/openapi.json",
)

CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; "
    "media-src 'self' blob:; connect-src 'self'; font-src 'self'; object-src 'none'; "
    "base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
)


@app.middleware("http")
async def csrf_guard(request: Request, call_next):
    # Session cookie is SameSite=Lax; additionally require a custom header on state-changing
    # API calls. Browsers cannot send custom headers cross-site without a CORS preflight,
    # and no CORS origins are allowed, so this blocks cross-site request forgery.
    if request.method in UNSAFE and request.url.path.startswith("/api/"):
        if request.headers.get("x-requested-with") != "saarthi":
            return JSONResponse({"detail": "Missing request header."}, status_code=403)
    return await call_next(request)


@app.middleware("http")
async def security_and_logging(request: Request, call_next):
    rid = request.headers.get("x-request-id") or uuid.uuid4().hex[:16]
    start = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        # Never leak stack traces or internals to the client; log them server-side.
        log.exception("unhandled error", extra={"request_id": rid, "method": request.method, "path": request.url.path})
        response = JSONResponse(
            {"detail": "Something went wrong on our side. Please try again.", "request_id": rid}, status_code=500
        )
    h = response.headers
    h["X-Request-ID"] = rid
    h["X-Content-Type-Options"] = "nosniff"
    h["Referrer-Policy"] = "same-origin"
    h["X-Frame-Options"] = "DENY"
    # Microphone stays available to this site only (voice commands); camera and location are off.
    h["Permissions-Policy"] = "microphone=(self), camera=(), geolocation=()"
    h["Content-Security-Policy"] = CSP
    if settings.cookie_secure:
        h["Strict-Transport-Security"] = "max-age=31536000"
    if request.url.path.startswith("/api/"):
        h.setdefault("Cache-Control", "no-store")
    if request.url.path != "/api/health":
        log.info(
            "request",
            extra={"request_id": rid, "method": request.method, "path": request.url.path,
                   "status": response.status_code, "ms": round((time.perf_counter() - start) * 1000)},
        )
    return response

UNSAFE = {"POST", "PUT", "PATCH", "DELETE"}


@app.get("/api/health")
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ok", "database": "ok"}


app.include_router(auth.router)
app.include_router(curriculum.router)
app.include_router(progress.router)
app.include_router(assessment.router)
app.include_router(ai_teacher.router)
app.include_router(accessible.router)
app.include_router(review.router)

# Serve the built frontend (single-service deployment). In development Vite proxies /api.
dist = Path(get_settings().frontend_dist).resolve()
if dist.is_dir():
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        if full_path.startswith("api/"):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        candidate = (dist / full_path).resolve()
        if full_path and candidate.is_file() and dist in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(dist / "index.html")
