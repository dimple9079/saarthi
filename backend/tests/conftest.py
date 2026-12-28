import os

os.environ["SAARTHI_DATABASE_URL"] = os.environ.get(
    "SAARTHI_TEST_DATABASE_URL", "postgresql+psycopg://saarthi:saarthi_dev@localhost:5432/saarthi_test"
)
os.environ["SAARTHI_FRONTEND_DIST"] = "/nonexistent"

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.seed.run import seed  # noqa: E402

DEMO = {"email": "demo.student@saarthi.app", "password": "saarthi-demo-2026"}
HDR = {"X-Requested-With": "saarthi"}


def _assert_test_database(url: str) -> None:
    # The suite downgrades to an empty schema. Refuse anything that is not clearly a throwaway test database.
    from sqlalchemy.engine import make_url

    name = make_url(url).database or ""
    if not name.endswith("_test"):
        raise RuntimeError(f"Refusing to run tests against database {name!r}: its name must end with '_test'.")


_assert_test_database(os.environ["SAARTHI_DATABASE_URL"])


@pytest.fixture(scope="session", autouse=True)
def database():
    cfg = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(os.path.dirname(__file__), "..", "alembic"))
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")
    with SessionLocal() as db:
        seed(db)
    yield


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def student(client):
    r = client.post("/api/auth/login", json=DEMO, headers=HDR)
    assert r.status_code == 200, r.text
    return client


@pytest.fixture(autouse=True)
def _reset_rate_limits():
    from sqlalchemy import delete

    from app.models import RateLimitEvent

    with SessionLocal() as db:
        db.execute(delete(RateLimitEvent))
        db.commit()
    yield


REVIEWER = {"email": "demo.reviewer@saarthi.app", "password": DEMO["password"]}
