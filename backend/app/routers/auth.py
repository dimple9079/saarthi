from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import ratelimit
from app.config import get_settings
from app.db import get_db
from app.deps import get_current_user
from app.models import Role, User
from app.schemas import LoginIn, PreferencesIn, RegisterIn, UserOut
from app.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])

# Constant hash used to equalise timing when the email does not exist.
_DUMMY_HASH = hash_password("timing-equaliser-not-a-real-password")


def _set_session(response: Response, user: User) -> None:
    s = get_settings()
    response.set_cookie(
        s.cookie_name,
        create_access_token(user.id),
        httponly=True,
        secure=s.cookie_secure,
        samesite="lax",
        max_age=s.access_token_minutes * 60,
        path="/",
    )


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


@router.post("/login", response_model=UserOut)
def login(data: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)) -> User:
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
    _set_session(response, user)
    return user


@router.post("/register", response_model=UserOut, status_code=201)
def register(data: RegisterIn, response: Response, db: Session = Depends(get_db)) -> User:
    exists = db.scalars(select(User).where(func.lower(User.email) == data.email.lower())).first()
    if exists:
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists.")
    user = User(
        email=data.email.lower(),
        password_hash=hash_password(data.password),
        display_name=data.display_name.strip(),
        role=Role.student,  # self-registration can never grant reviewer access
        class_level=data.class_level,
    )
    db.add(user)
    db.commit()
    _set_session(response, user)
    return user


@router.post("/logout", status_code=204)
def logout(response: Response) -> Response:
    response.delete_cookie(get_settings().cookie_name, path="/")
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
