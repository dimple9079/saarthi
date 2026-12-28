from datetime import UTC, datetime, timedelta
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import ratelimit
from app.config import get_settings
from app.db import get_db
from app.deps import extract_access_token, get_current_user
from app.models import Role, User, UserSession
from app.schemas import LoginIn, PreferencesIn, RegisterIn, SessionOut, UserOut
from app.security import (
    create_access_token,
    decode_access_token_claims,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])

# Constant hash used to equalise timing when the email does not exist.
_DUMMY_HASH = hash_password("timing-equaliser-not-a-real-password")


def _clear_auth_cookies(response: Response) -> None:
    s = get_settings()
    response.delete_cookie(s.cookie_name, path="/")
    response.delete_cookie(s.refresh_cookie_name, path="/api/auth")


def _as_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def _set_access_cookie(response: Response, user_id: int, family_id: str) -> str:
    s = get_settings()
    access_token = create_access_token(user_id, family_id=family_id)
    if s.allow_bearer_tokens:
        response.headers["X-Session-Token"] = access_token
    response.set_cookie(
        s.cookie_name,
        access_token,
        httponly=True,
        secure=s.cookie_secure,
        samesite="lax",
        max_age=s.access_token_minutes * 60,
        path="/",
    )
    return access_token


def _issue_session(
    response: Response,
    db: Session,
    user: User,
    *,
    family_id: str | None = None,
    previous: UserSession | None = None,
) -> SessionOut:
    s = get_settings()
    now = datetime.now(UTC)
    fam = family_id or str(uuid4())
    # Preserve the original absolute expiry across rotations so sessions cannot live indefinitely.
    expires_at = _as_utc(previous.expires_at) if previous is not None else now + timedelta(days=s.refresh_token_days)
    refresh_raw = generate_refresh_token()
    session_row = UserSession(
        user_id=user.id,
        family_id=fam,
        token_hash=hash_refresh_token(refresh_raw),
        created_at=now,
        last_used_at=now,
        expires_at=expires_at,
    )
    db.add(session_row)
    db.flush()
    if previous is not None:
        # Atomic conditional consume: prevents concurrent double-rotation of the same refresh token.
        result = db.execute(
            update(UserSession)
            .where(UserSession.id == previous.id, UserSession.revoked_at.is_(None))
            .values(revoked_at=now, last_used_at=now, replaced_by_id=session_row.id)
        )
        if result.rowcount != 1:
            db.rollback()
            raise HTTPException(status.HTTP_409_CONFLICT, "Session refresh already in progress. Please retry.")
    db.commit()

    access_token = _set_access_cookie(response, user.id, fam)
    remaining_seconds = max(0, int((expires_at - now).total_seconds()))
    response.set_cookie(
        s.refresh_cookie_name,
        refresh_raw,
        httponly=True,
        secure=s.cookie_secure,
        samesite="lax",
        max_age=remaining_seconds,
        path="/api/auth",
    )
    out = SessionOut.model_validate(user)
    if s.allow_bearer_tokens:
        out.session_token = access_token
    return out


# Failed-login limits (PostgreSQL-backed). Per account and per client address.
LOGIN_WINDOW_SECONDS = 15 * 60
LOGIN_MAX_FAILS_PER_EMAIL = 5
LOGIN_MAX_FAILS_PER_IP = 30
_LOCKED = "Too many failed sign-in attempts. Please wait 15 minutes and try again."


def _client_ip(request: Request) -> str:
    # Only trust X-Forwarded-For when explicitly configured to sit behind a proxy.
    if get_settings().trust_proxy_headers:
        fwd = request.headers.get("x-forwarded-for", "")
        if fwd:
            return fwd.split(",")[0].strip()[:64]
    return (request.client.host if request.client else "unknown")[:64]


@router.post("/login", response_model=SessionOut)
def login(data: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)) -> SessionOut:
    email = data.email.lower()
    ip = _client_ip(request)
    if (
        ratelimit.count(db, "login_email", email, LOGIN_WINDOW_SECONDS) >= LOGIN_MAX_FAILS_PER_EMAIL
        or ratelimit.count(db, "login_ip", ip, LOGIN_WINDOW_SECONDS) >= LOGIN_MAX_FAILS_PER_IP
    ):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, _LOCKED, headers={"Retry-After": str(LOGIN_WINDOW_SECONDS)})
    user = db.scalars(select(User).where(func.lower(User.email) == email)).first()
    ok = verify_password(data.password, user.password_hash if user else _DUMMY_HASH) and user is not None
    if not ok:
        ratelimit.record(db, "login_email", email)
        ratelimit.record(db, "login_ip", ip)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email or password is incorrect.")
    ratelimit.clear(db, "login_email", email)
    return _issue_session(response, db, user)


_EMAIL_TAKEN = "An account with this email already exists."


@router.post("/register", response_model=SessionOut, status_code=201)
def register(data: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)) -> SessionOut:
    limit = get_settings().register_max_per_ip_per_hour
    if not ratelimit.hit(db, "register_ip", _client_ip(request), limit, 3600):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Too many new accounts were created from this network. Please wait an hour and try again.",
            headers={"Retry-After": "3600"},
        )
    exists = db.scalars(select(User).where(func.lower(User.email) == data.email.lower())).first()
    if exists:
        raise HTTPException(status.HTTP_409_CONFLICT, _EMAIL_TAKEN)
    user = User(
        email=data.email.lower(),
        password_hash=hash_password(data.password),
        display_name=data.display_name.strip(),
        role=Role.student,  # self-registration can never grant reviewer access
        class_level=data.class_level,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        # Two sign-ups for the same email at the same moment: the unique index decides, the loser gets a clear 409.
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, _EMAIL_TAKEN) from None
    return _issue_session(response, db, user)


@router.post("/refresh", response_model=SessionOut)
def refresh_session(request: Request, response: Response, db: Session = Depends(get_db)) -> SessionOut:
    s = get_settings()
    raw = request.cookies.get(s.refresh_cookie_name)
    if not raw:
        _clear_auth_cookies(response)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in to continue.")
    now = datetime.now(UTC)
    row = db.scalars(select(UserSession).where(UserSession.token_hash == hash_refresh_token(raw))).first()
    if row is None:
        _clear_auth_cookies(response)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in to continue.")
    if row.revoked_at is not None:
        revoked_at = _as_utc(row.revoked_at)
        within_grace = (now - revoked_at).total_seconds() <= s.refresh_grace_seconds
        if within_grace and row.replaced_by_id is not None:
            successor = db.get(UserSession, row.replaced_by_id)
            if (
                successor is not None
                and successor.revoked_at is None
                and successor.family_id == row.family_id
                and _as_utc(successor.expires_at) > now
            ):
                user = db.get(User, row.user_id)
                if user is not None:
                    # Legitimate lost-response retry inside the strict grace window:
                    # rotate the unrevoked successor atomically so the client receives both
                    # a fresh access cookie and a valid refresh cookie without weakening reuse detection.
                    return _issue_session(response, db, user, family_id=row.family_id, previous=successor)
        # Refresh-token reuse detected outside grace window (or successor revoked): revoke entire family.
        family_rows = db.scalars(
            select(UserSession).where(UserSession.family_id == row.family_id, UserSession.revoked_at.is_(None))
        ).all()
        for active in family_rows:
            active.revoked_at = now
        db.commit()
        _clear_auth_cookies(response)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Your session was revoked for security. Please sign in again.")
    if _as_utc(row.expires_at) <= now:
        row.revoked_at = now
        db.commit()
        _clear_auth_cookies(response)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Your session has expired. Please sign in again.")
    idle_limit = _as_utc(row.last_used_at) + timedelta(days=s.refresh_idle_days)
    if idle_limit <= now:
        row.revoked_at = now
        db.commit()
        _clear_auth_cookies(response)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Your session expired due to inactivity. Please sign in again.")
    user = db.get(User, row.user_id)
    if user is None:
        row.revoked_at = now
        db.commit()
        _clear_auth_cookies(response)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in to continue.")
    return _issue_session(response, db, user, family_id=row.family_id, previous=row)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db)) -> Response:
    s = get_settings()
    target: tuple[int, str] | None = None
    raw = request.cookies.get(s.refresh_cookie_name)
    if raw:
        row = db.scalars(select(UserSession).where(UserSession.token_hash == hash_refresh_token(raw))).first()
        if row is not None:
            target = (row.user_id, row.family_id)
    if target is None:
        access_token = extract_access_token(request)
        claims = decode_access_token_claims(access_token) if access_token else None
        if claims is not None and claims[1] is not None:
            target = (claims[0], claims[1])
    if target is not None:
        user_id, family_id = target
        now = datetime.now(UTC)
        result = db.execute(
            update(UserSession)
            .where(
                UserSession.user_id == user_id,
                UserSession.family_id == family_id,
                UserSession.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
        if result.rowcount:
            db.commit()
    _clear_auth_cookies(response)
    response.status_code = 204
    return response


@router.post("/logout-all", status_code=204)
def logout_all(
    response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Response:
    now = datetime.now(UTC)
    active = db.scalars(
        select(UserSession).where(UserSession.user_id == user.id, UserSession.revoked_at.is_(None))
    ).all()
    for row in active:
        row.revoked_at = now
    db.commit()
    _clear_auth_cookies(response)
    response.status_code = 204
    return response


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> User:
    return user


@router.patch("/me", response_model=UserOut)
def update_me(
    data: PreferencesIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> User:
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(user, field, value)
    db.commit()
    return user
