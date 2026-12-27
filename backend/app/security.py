from datetime import UTC, datetime, timedelta
import hashlib
import secrets

import bcrypt
import jwt

from app.config import get_settings

ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except ValueError:
        return False


def create_access_token(user_id: int, family_id: str) -> str:
    if not family_id:
        raise ValueError("family_id is required for revocable access tokens")
    s = get_settings()
    now = datetime.now(UTC)
    payload: dict[str, object] = {
        "sub": str(user_id),
        "fam": family_id,
        "iat": now,
        "exp": now + timedelta(minutes=s.access_token_minutes),
    }
    return jwt.encode(payload, s.secret_key, algorithm=ALGORITHM)


def decode_access_token_claims(token: str) -> tuple[int, str] | None:
    try:
        payload = jwt.decode(token, get_settings().secret_key, algorithms=[ALGORITHM])
        fam = payload.get("fam")
        if not fam:
            return None
        return int(payload["sub"]), str(fam)
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def decode_access_token(token: str) -> int | None:
    claims = decode_access_token_claims(token)
    return claims[0] if claims is not None else None


def generate_refresh_token() -> str:
    return secrets.token_urlsafe(32)


def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
