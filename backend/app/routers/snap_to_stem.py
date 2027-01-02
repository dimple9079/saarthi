"""Authenticated FastAPI router for Snap-to-STEM multimodal analysis and Braille export."""
from __future__ import annotations

import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from pydantic import BaseModel, Field

from app.ai.llm import LLMRateLimited, LLMUnavailable, busy_message
from app.ai.snap_to_stem import (
    ALLOWED_MIME_TYPES,
    MAX_IMAGE_BYTES,
    ReadingLevel,
    SnapLanguage,
    SnapToStemResult,
    analyze_stem_image,
    detect_mime_from_magic,
    render_snap_brf,
)
from app.braille.louis import BrailleUnavailable
from app.deps import get_current_user
from app.models import User

router = APIRouter(prefix="/api/snap-to-stem", tags=["snap-to-stem"])

_RATE_LIMIT_MAX = 20
_RATE_LIMIT_WINDOW_S = 60.0
_hits: dict[int, deque[float]] = defaultdict(deque)


def _check_rate_limit(user_id: int) -> None:
    now = time.monotonic()
    q = _hits[user_id]
    while q and now - q[0] > _RATE_LIMIT_WINDOW_S:
        q.popleft()
    if len(q) >= _RATE_LIMIT_MAX:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Too many Snap-to-STEM requests. Please wait a minute and try again.",
        )
    q.append(now)


@router.post("/analyze", response_model=SnapToStemResult)
async def analyze(
    image: UploadFile = File(...),
    language: SnapLanguage = Form("en"),
    reading_level: ReadingLevel = Form("standard"),
    user: User = Depends(get_current_user),
) -> SnapToStemResult:
    _check_rate_limit(user.id)
    declared_mime = (image.content_type or "").split(";", 1)[0].strip().lower()
    if declared_mime not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            "Only PNG, JPEG, and WebP images are supported.",
        )
    raw = await image.read(MAX_IMAGE_BYTES + 1)
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            "Image exceeds the 5 MB upload limit.",
        )
    if not raw:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Uploaded image file is empty.")
    actual_mime = detect_mime_from_magic(raw)
    if actual_mime not in ALLOWED_MIME_TYPES or actual_mime != declared_mime:
        raise HTTPException(
            status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            "Image file content does not match a valid PNG, JPEG, or WebP format.",
        )
    try:
        return analyze_stem_image(
            raw_bytes=raw,
            mime_type=actual_mime,
            language=language,
            reading_level=reading_level,
        )
    except LLMRateLimited as exc:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            busy_message(language),
        ) from exc
    except LLMUnavailable as exc:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Snap-to-STEM vision analysis is unavailable right now because no AI vision provider is configured.",
        ) from exc
    except ValueError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc)) from exc


class SnapBrailleIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    plain_summary: str = Field(min_length=1, max_length=4000)
    extracted_text: str | None = Field(default=None, max_length=8000)
    spoken_equations: list[str] = Field(default_factory=list, max_length=40)
    language: SnapLanguage = "en"


@router.post("/braille")
def export_braille(
    data: SnapBrailleIn,
    _: User = Depends(get_current_user),
) -> Response:
    try:
        brf = render_snap_brf(
            title=data.title,
            plain_summary=data.plain_summary,
            spoken_equations=data.spoken_equations,
            extracted_text=data.extracted_text,
            language=data.language,
        )
    except BrailleUnavailable as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from exc
    return Response(
        content=brf,
        media_type="application/octet-stream",
        headers={"Content-Disposition": 'attachment; filename="saarthi-snap-stem.brf"'},
    )
