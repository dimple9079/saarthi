from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.config import get_settings
from app.db import engine
from app.routers import accessible, ai_teacher, assessment, auth, curriculum, progress

app = FastAPI(title="SAARTHI API", version="0.1.0")

UNSAFE = {"POST", "PUT", "PATCH", "DELETE"}


@app.middleware("http")
async def csrf_guard(request: Request, call_next):
    # Session cookie is SameSite=Lax; additionally require a custom header on state-changing
    # API calls. Browsers cannot send custom headers cross-site without a CORS preflight,
    # and no CORS origins are allowed, so this blocks cross-site request forgery.
    if request.method in UNSAFE and request.url.path.startswith("/api/"):
        if request.headers.get("x-requested-with") != "saarthi":
            return JSONResponse({"detail": "Missing request header."}, status_code=403)
    return await call_next(request)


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
