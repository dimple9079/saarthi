from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import Role, User
from app.security import decode_access_token


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    s = get_settings()
    token = request.cookies.get(s.cookie_name)
    if not token and s.allow_bearer_tokens:
        auth = request.headers.get("authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth[7:].strip()
        else:
            # The hosted preview proxy strips Authorization, so a custom header is accepted too (same gate).
            token = request.headers.get("x-saarthi-session", "").strip() or None
    user_id = decode_access_token(token) if token else None
    user = db.get(User, user_id) if user_id else None
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in to continue.")
    return user


def require_student(user: User = Depends(get_current_user)) -> User:
    if user.role not in (Role.student, Role.reviewer):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not allowed.")
    return user
