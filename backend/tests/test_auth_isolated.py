import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models import Role, User
from app.security import verify_password


class IsolatedAuthenticationFlowTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)

        def db_override():
            with Session(self.engine) as db:
                yield db

        self.previous_override = app.dependency_overrides.get(get_db)
        app.dependency_overrides[get_db] = db_override
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        if self.previous_override is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = self.previous_override
        self.engine.dispose()

    def test_register_login_authenticated_dashboard_and_logout(self):
        csrf = {"X-Requested-With": "saarthi"}
        registration = self.client.post(
            "/api/auth/register",
            headers=csrf,
            json={
                "email": "new.student@example.com",
                "password": "safe-test-password",
                "display_name": "New Student",
                "class_level": 11,
            },
        )
        self.assertEqual(registration.status_code, 201, registration.text)
        self.assertEqual(registration.json()["role"], Role.student.value)
        self.assertTrue(self.client.cookies)

        with Session(self.engine) as db:
            user = db.query(User).filter_by(email="new.student@example.com").one()
            self.assertTrue(verify_password("safe-test-password", user.password_hash))

        me = self.client.get("/api/auth/me")
        self.assertEqual(me.status_code, 200, me.text)
        self.assertEqual(me.json()["display_name"], "New Student")

        progress = self.client.get("/api/progress")
        self.assertEqual(progress.status_code, 200, progress.text)
        self.assertEqual(progress.json()["topics_started"], 0)

        curriculum = self.client.get("/api/curriculum")
        self.assertEqual(curriculum.status_code, 200, curriculum.text)
        self.assertEqual([item["class_level"] for item in curriculum.json()], [11, 12])
        self.assertTrue(all(item["subjects"] == [] for item in curriculum.json()))

        duplicate = self.client.post(
            "/api/auth/register",
            headers=csrf,
            json={
                "email": "NEW.STUDENT@example.com",
                "password": "safe-test-password",
                "display_name": "Duplicate",
            },
        )
        self.assertEqual(duplicate.status_code, 409)

        logout = self.client.post("/api/auth/logout", headers=csrf)
        self.assertEqual(logout.status_code, 204)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

        login = self.client.post(
            "/api/auth/login",
            headers=csrf,
            json={"email": "new.student@example.com", "password": "safe-test-password"},
        )
        self.assertEqual(login.status_code, 200, login.text)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 200)
