"""PostgreSQL-backed sliding-window rate limiting (no Redis needed)."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, select, text
from sqlalchemy.orm import Session

from app.models import RateLimitEvent


def _lock(db: Session, bucket: str, key: str) -> None:
    # Serialise concurrent requests for the same bucket/key within this transaction (PostgreSQL in deployment;
    # the isolated SQLite unit tests run single-threaded and need no lock).
    if db.get_bind().dialect.name != "postgresql":
        return
    db.execute(text("SELECT pg_advisory_xact_lock(hashtext(:k))"), {"k": f"{bucket}:{key}"})


def count(db: Session, bucket: str, key: str, window_seconds: int) -> int:
    since = datetime.now(timezone.utc) - timedelta(seconds=window_seconds)
    return db.scalar(
        select(func.count()).select_from(RateLimitEvent).where(
            RateLimitEvent.bucket == bucket, RateLimitEvent.key == key, RateLimitEvent.created_at > since
        )
    ) or 0


def record(db: Session, bucket: str, key: str) -> None:
    db.add(RateLimitEvent(bucket=bucket, key=key))
    db.commit()


def hit(db: Session, bucket: str, key: str, limit: int, window_seconds: int) -> bool:
    """Count one event; return False (and record nothing) if the limit is already reached."""
    _lock(db, bucket, key)
    if count(db, bucket, key, window_seconds) >= limit:
        db.rollback()
        return False
    record(db, bucket, key)
    return True


def clear(db: Session, bucket: str, key: str) -> None:
    db.execute(delete(RateLimitEvent).where(RateLimitEvent.bucket == bucket, RateLimitEvent.key == key))
    db.commit()


def prune(db: Session, older_than_seconds: int = 24 * 3600) -> int:
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=older_than_seconds)
    n = db.execute(delete(RateLimitEvent).where(RateLimitEvent.created_at < cutoff)).rowcount
    db.commit()
    return n or 0
