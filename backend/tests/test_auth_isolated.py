from datetime import UTC, datetime, timedelta
import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

import jwt

from app.config import get_settings
from app.db import Base, get_db
from app.main import app
from app.models import Role, User, UserSession
from app.security import ALGORITHM, hash_refresh_token, verify_password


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

    def test_refresh_token_rotation_reuse_detection_and_logout_revocation(self):
        s = get_settings()
        csrf = {"X-Requested-With": "saarthi"}
        reg = self.client.post(
            "/api/auth/register",
            headers=csrf,
            json={
                "email": "persist@example.com",
                "password": "safe-test-password",
                "display_name": "Persist Student",
                "class_level": 12,
            },
        )
        self.assertEqual(reg.status_code, 201, reg.text)
        first_refresh = self.client.cookies.get(s.refresh_cookie_name)
        self.assertIsNotNone(first_refresh)

        # Simulate browser restart where short-lived access cookie is gone, but refresh cookie remains.
        self.client.cookies.delete(s.cookie_name, path="/")
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

        refreshed = self.client.post("/api/auth/refresh", headers=csrf)
        self.assertEqual(refreshed.status_code, 200, refreshed.text)
        second_refresh = self.client.cookies.get(s.refresh_cookie_name)
        self.assertIsNotNone(second_refresh)
        self.assertNotEqual(second_refresh, first_refresh)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 200)

        # Reuse of the rotated (old) refresh token inside grace window rotates the successor
        # so the client receives a valid refresh cookie and does not lose its session.
        self.client.cookies.clear()
        self.client.cookies.set(s.refresh_cookie_name, first_refresh, path="/api/auth")
        grace = self.client.post("/api/auth/refresh", headers=csrf)
        self.assertEqual(grace.status_code, 200, grace.text)
        third_refresh = grace.cookies.get(s.refresh_cookie_name)
        self.assertIsNotNone(third_refresh)
        self.assertNotIn(third_refresh, (first_refresh, second_refresh))
        self.assertEqual(self.client.get("/api/auth/me").status_code, 200)

        # Backdate first_refresh revocation past the grace window: reuse must now revoke the entire session family.
        with Session(self.engine) as db:
            old_row = (
                db.query(UserSession)
                .filter(UserSession.token_hash == hash_refresh_token(first_refresh))
                .one()
            )
            old_row.revoked_at = datetime.now(UTC) - timedelta(seconds=s.refresh_grace_seconds + 10)
            db.commit()

        self.client.cookies.clear()
        self.client.cookies.set(s.refresh_cookie_name, first_refresh, path="/api/auth")
        reused = self.client.post("/api/auth/refresh", headers=csrf)
        self.assertEqual(reused.status_code, 401)

        self.client.cookies.clear()
        self.client.cookies.set(s.refresh_cookie_name, second_refresh, path="/api/auth")
        after_reuse = self.client.post("/api/auth/refresh", headers=csrf)
        self.assertEqual(after_reuse.status_code, 401)

        self.client.cookies.clear()
        self.client.cookies.set(s.refresh_cookie_name, third_refresh, path="/api/auth")
        after_reuse_current = self.client.post("/api/auth/refresh", headers=csrf)
        self.assertEqual(after_reuse_current.status_code, 401)

        # Immediate access-JWT revocation: after logout, even the previously issued access cookie must be rejected.
        self.client.cookies.clear()
        login_imm = self.client.post(
            "/api/auth/login",
            headers=csrf,
            json={"email": "persist@example.com", "password": "safe-test-password"},
        )
        self.assertEqual(login_imm.status_code, 200)
        old_access = login_imm.cookies.get(s.cookie_name)
        self.assertEqual(self.client.post("/api/auth/logout", headers=csrf).status_code, 204)
        self.client.cookies.clear()
        self.client.cookies.set(s.cookie_name, old_access, path="/")
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

        # Login on two devices; logout-all must revoke both sessions.
        self.client.cookies.clear()
        login1 = self.client.post(
            "/api/auth/login",
            headers=csrf,
            json={"email": "persist@example.com", "password": "safe-test-password"},
        )
        self.assertEqual(login1.status_code, 200)
        device1_refresh = login1.cookies.get(s.refresh_cookie_name)

        self.client.cookies.clear()
        login2 = self.client.post(
            "/api/auth/login",
            headers=csrf,
            json={"email": "persist@example.com", "password": "safe-test-password"},
        )
        self.assertEqual(login2.status_code, 200)
        logout_all = self.client.post("/api/auth/logout-all", headers=csrf)
        self.assertEqual(logout_all.status_code, 204)

        self.client.cookies.clear()
        self.client.cookies.set(s.refresh_cookie_name, device1_refresh, path="/api/auth")
        self.assertEqual(self.client.post("/api/auth/refresh", headers=csrf).status_code, 401)

        # Idle expiry must reject a refresh token whose last_used_at exceeds refresh_idle_days.
        self.client.cookies.clear()
        login_idle = self.client.post(
            "/api/auth/login",
            headers=csrf,
            json={"email": "persist@example.com", "password": "safe-test-password"},
        )
        self.assertEqual(login_idle.status_code, 200)
        with Session(self.engine) as db:
            row = db.query(UserSession).filter(UserSession.revoked_at.is_(None)).one()
            row.last_used_at = datetime.now(UTC) - timedelta(days=s.refresh_idle_days + 1)
            db.commit()
        self.assertEqual(self.client.post("/api/auth/refresh", headers=csrf).status_code, 401)

        # Expired refresh token must be rejected.
        self.client.cookies.clear()
        login3 = self.client.post(
            "/api/auth/login",
            headers=csrf,
            json={"email": "persist@example.com", "password": "safe-test-password"},
        )
        self.assertEqual(login3.status_code, 200)
        with Session(self.engine) as db:
            row = db.query(UserSession).filter(UserSession.revoked_at.is_(None)).one()
            row.expires_at = datetime.now(UTC) - timedelta(seconds=5)
            db.commit()
        self.assertEqual(self.client.post("/api/auth/refresh", headers=csrf).status_code, 401)

    def test_grace_recovery_issues_successor_refresh_cookie_and_keeps_reuse_detection(self):
        s = get_settings()
        csrf = {"X-Requested-With": "saarthi"}
        reg = self.client.post(
            "/api/auth/register",
            headers=csrf,
            json={
                "email": "grace@example.com",
                "password": "safe-test-password",
                "display_name": "Grace Student",
                "class_level": 11,
            },
        )
        self.assertEqual(reg.status_code, 201, reg.text)
        r1 = reg.cookies.get(s.refresh_cookie_name)
        self.assertIsNotNone(r1)

        # Rotate R1 -> R2, simulating a response lost in transit.
        rot1 = self.client.post("/api/auth/refresh", headers=csrf)
        self.assertEqual(rot1.status_code, 200, rot1.text)
        r2 = rot1.cookies.get(s.refresh_cookie_name)
        self.assertIsNotNone(r2)
        self.assertNotEqual(r2, r1)

        # Retry with R1 inside grace window: must return a fresh successor refresh cookie R3.
        self.client.cookies.clear()
        self.client.cookies.set(s.refresh_cookie_name, r1, path="/api/auth")
        retry = self.client.post("/api/auth/refresh", headers=csrf)
        self.assertEqual(retry.status_code, 200, retry.text)
        r3 = retry.cookies.get(s.refresh_cookie_name)
        self.assertIsNotNone(r3)
        self.assertNotIn(r3, (r1, r2))
        self.assertEqual(self.client.get("/api/auth/me").status_code, 200)

        # Subsequent refresh using R3 must succeed and rotate to R4.
        self.client.cookies.clear()
        self.client.cookies.set(s.refresh_cookie_name, r3, path="/api/auth")
        rot2 = self.client.post("/api/auth/refresh", headers=csrf)
        self.assertEqual(rot2.status_code, 200, rot2.text)
        r4 = rot2.cookies.get(s.refresh_cookie_name)
        self.assertIsNotNone(r4)
        self.assertNotIn(r4, (r1, r2, r3))

        # A second replay of R1 (whose successor R2 is already rotated) must revoke the entire family.
        self.client.cookies.clear()
        self.client.cookies.set(s.refresh_cookie_name, r1, path="/api/auth")
        replay = self.client.post("/api/auth/refresh", headers=csrf)
        self.assertEqual(replay.status_code, 401)

        self.client.cookies.clear()
        self.client.cookies.set(s.refresh_cookie_name, r4, path="/api/auth")
        self.assertEqual(self.client.post("/api/auth/refresh", headers=csrf).status_code, 401)

    def test_logout_without_refresh_cookie_revokes_only_current_session_family(self):
        s = get_settings()
        csrf = {"X-Requested-With": "saarthi"}
        reg = self.client.post(
            "/api/auth/register",
            headers=csrf,
            json={
                "email": "cookieless@example.com",
                "password": "safe-test-password",
                "display_name": "Cookie Student",
                "class_level": 12,
            },
        )
        self.assertEqual(reg.status_code, 201, reg.text)
        device1_access = reg.cookies.get(s.cookie_name)
        device1_refresh = reg.cookies.get(s.refresh_cookie_name)
        self.assertIsNotNone(device1_access)
        self.assertIsNotNone(device1_refresh)

        # Second device session must stay active when device 1 logs out.
        self.client.cookies.clear()
        login2 = self.client.post(
            "/api/auth/login",
            headers=csrf,
            json={"email": "cookieless@example.com", "password": "safe-test-password"},
        )
        self.assertEqual(login2.status_code, 200, login2.text)
        device2_access = login2.cookies.get(s.cookie_name)
        device2_refresh = login2.cookies.get(s.refresh_cookie_name)

        # Logout device 1 with ONLY the access cookie (no refresh cookie).
        self.client.cookies.clear()
        self.client.cookies.set(s.cookie_name, device1_access, path="/")
        logout = self.client.post("/api/auth/logout", headers=csrf)
        self.assertEqual(logout.status_code, 204)

        # Device 1's access token AND refresh token must both be revoked immediately.
        self.client.cookies.clear()
        self.client.cookies.set(s.cookie_name, device1_access, path="/")
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)
        self.client.cookies.clear()
        self.client.cookies.set(s.refresh_cookie_name, device1_refresh, path="/api/auth")
        self.assertEqual(self.client.post("/api/auth/refresh", headers=csrf).status_code, 401)

        # Forged access token on logout must not revoke device 2.
        self.client.cookies.clear()
        self.client.cookies.set(s.cookie_name, "not-a-valid-jwt", path="/")
        self.assertEqual(self.client.post("/api/auth/logout", headers=csrf).status_code, 204)

        # Device 2 remains active and can still authenticate and refresh.
        self.client.cookies.clear()
        self.client.cookies.set(s.cookie_name, device2_access, path="/")
        self.assertEqual(self.client.get("/api/auth/me").status_code, 200)
        self.client.cookies.clear()
        self.client.cookies.set(s.refresh_cookie_name, device2_refresh, path="/api/auth")
        self.assertEqual(self.client.post("/api/auth/refresh", headers=csrf).status_code, 200)

    def test_idle_expiry_rejects_access_jwt_and_legacy_token_without_family_is_rejected(self):
        s = get_settings()
        csrf = {"X-Requested-With": "saarthi"}
        reg = self.client.post(
            "/api/auth/register",
            headers=csrf,
            json={
                "email": "idle.access@example.com",
                "password": "safe-test-password",
                "display_name": "Idle Student",
                "class_level": 12,
            },
        )
        self.assertEqual(reg.status_code, 201, reg.text)
        access_cookie = reg.cookies.get(s.cookie_name)
        self.assertIsNotNone(access_cookie)

        # Backdate last_used_at past idle window: even an unexpired access JWT must be rejected.
        with Session(self.engine) as db:
            user = db.query(User).filter_by(email="idle.access@example.com").one()
            user_id = user.id
            row = db.query(UserSession).filter(UserSession.user_id == user_id).one()
            row.last_used_at = datetime.now(UTC) - timedelta(days=s.refresh_idle_days + 1)
            db.commit()

        self.client.cookies.clear()
        self.client.cookies.set(s.cookie_name, access_cookie, path="/")
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

        # Legacy JWT without fam claim must never bypass session-family checks.
        now = datetime.now(UTC)
        legacy_jwt = jwt.encode(
            {"sub": str(user_id), "iat": now, "exp": now + timedelta(minutes=15)},
            s.secret_key,
            algorithm=ALGORITHM,
        )
        self.client.cookies.clear()
        self.client.cookies.set(s.cookie_name, legacy_jwt, path="/")
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

        # Refreshing backdated absolute expiry must also reject unexpired access JWT.
        with Session(self.engine) as db:
            row = db.query(UserSession).filter(UserSession.user_id == user_id).one()
            row.last_used_at = datetime.now(UTC)
            row.expires_at = datetime.now(UTC) - timedelta(seconds=5)
            db.commit()
        self.client.cookies.clear()
        self.client.cookies.set(s.cookie_name, access_cookie, path="/")
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)
