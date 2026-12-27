from datetime import UTC, datetime, timedelta

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import Role, User, UserSession
from app.security import decode_access_token_claims


def _is_family_active(db: Session, user_id: int, family_id: str) -> bool:
    now = datetime.now(UTC)
    idle_cutoff = now - timedelta(days=get_settings().refresh_idle_days)
    active = db.scalars(
        select(UserSession.id).where(
            UserSession.user_id == user_id,
            UserSession.family_id == family_id,
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > now,
            UserSession.last_used_at > idle_cutoff,
        )
    ).first()
    return active is not None


def extract_access_token(request: Request) -> str | None:
    s = get_settings()
    token = request.cookies.get(s.cookie_name)
    if not token and s.allow_bearer_tokens:
        auth = request.headers.get("authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth[7:].strip()
        else:
            # The hosted preview proxy strips Authorization, so a custom header is accepted too (same gate).
            token = request.headers.get("x-saarthi-session", "").strip() or None
    return token or None


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = extract_access_token(request)
    claims = decode_access_token_claims(token) if token else None
    if claims is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in to continue.")
    user_id, family_id = claims
    if not family_id or not _is_family_active(db, user_id, family_id):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in to continue.")
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in to continue.")
    return user


def require_student(user: User = Depends(get_current_user)) -> User:
    if user.role not in (Role.student, Role.reviewer):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not allowed.")
    return user
