import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.ai.tools import execute_tool
from app.db import Base, get_db
from app.deps import require_student
from app.main import app
from app.models import (
    AgentExecution,
    Availability,
    Chapter,
    ContentStatus,
    Role,
    Subject,
    Topic,
    TopicContent,
    User,
)


class AgentOrchestratorTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            u1 = User(
                email="orch.a@example.com", password_hash="x", display_name="Student A",
                role=Role.student, class_level=11,
            )
            u2 = User(
                email="orch.b@example.com", password_hash="x", display_name="Student B",
                role=Role.student, class_level=11,
            )
            subj = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([u1, u2, subj])
            db.flush()
            ch = Chapter(
                subject_id=subj.id, class_level=11, number=2, slug="motion",
                title="Motion in a Straight Line", availability=Availability.available,
            )
            db.add(ch)
            db.flush()
            t_ok = Topic(
                chapter_id=ch.id, order=1, slug="position-and-displacement",
                title="Position and displacement", availability=Availability.available,
            )
            t_draft = Topic(
                chapter_id=ch.id, order=2, slug="draft-only",
                title="Draft only", availability=Availability.coming_soon,
            )
            db.add_all([t_ok, t_draft])
            db.flush()
            db.add(TopicContent(
                topic_id=t_ok.id, language="en", version=1, status=ContentStatus.approved,
                authored_by="Test",
                sources=[{"title": "NCERT", "publisher": "NCERT", "url": "https://ncert.nic.in"}],
                body={"summary": "Motion.", "sections": []},
            ))
            db.commit()
            self.u1_id = u1.id
            self.u2_id = u2.id
            self.t_ok_id = t_ok.id
            self.t_draft_id = t_draft.id
            self.active_user_id = u1.id

        def db_override():
            with Session(self.engine) as db:
                yield db

        def student_override():
            with Session(self.engine) as db:
                return db.get(User, self.active_user_id)

        self.prev_db = app.dependency_overrides.get(get_db)
        self.prev_student = app.dependency_overrides.get(require_student)
        app.dependency_overrides[get_db] = db_override
        app.dependency_overrides[require_student] = student_override
        self.client = TestClient(app)
        self.hdr = {"X-Requested-With": "saarthi"}

    def tearDown(self):
        self.client.close()
        if self.prev_db is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = self.prev_db
        if self.prev_student is None:
            app.dependency_overrides.pop(require_student, None)
        else:
            app.dependency_overrides[require_student] = self.prev_student
        self.engine.dispose()

    def test_rejects_disallowed_tools_and_invalid_args(self):
        r1 = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "bad-tool",
            "steps": [{"tool": "run_sql", "args": {"q": "DROP TABLE users"}}],
        })
        self.assertEqual(r1.status_code, 422)

        r2 = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "bad-args",
            "steps": [{"tool": "open_topic", "args": {"topic_id": -1, "extra": "nope"}}],
        })
        self.assertEqual(r2.status_code, 422)

    def test_idempotent_creation_and_student_isolation(self):
        payload = {
            "request_key": "idem-1",
            "original_request": "open motion then progress",
            "steps": [
                {"tool": "open_topic", "args": {"topic_id": self.t_ok_id}},
                {"tool": "progress", "args": {}},
            ],
        }
        r1 = self.client.post("/api/agent/executions", headers=self.hdr, json=payload)
        self.assertEqual(r1.status_code, 201, r1.text)
        ex_id = r1.json()["id"]
        self.assertFalse(r1.json()["duplicate"])

        # Retry with same request_key returns existing execution (duplicate=True)
        r2 = self.client.post("/api/agent/executions", headers=self.hdr, json=payload)
        self.assertEqual(r2.json()["id"], ex_id)
        self.assertTrue(r2.json()["duplicate"])

        # Student B MUST get 404 on Student A's execution
        self.active_user_id = self.u2_id
        self.assertEqual(self.client.get(f"/api/agent/executions/{ex_id}").status_code, 404)
        self.assertEqual(self.client.post(f"/api/agent/executions/{ex_id}/step", headers=self.hdr).status_code, 404)
        self.assertEqual(self.client.post(f"/api/agent/executions/{ex_id}/cancel", headers=self.hdr).status_code, 404)

    def test_partial_failure_retry_never_repeats_completed_steps(self):
        r = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "pf-1",
            "original_request": "Motion lesson, explain, practice, mock exams",
            "steps": [
                {"tool": "open_topic", "args": {"topic_id": self.t_ok_id}},
                {"tool": "ask_teacher", "args": {"topic_id": self.t_ok_id, "question": "Simple explanation"}},
                {"tool": "open_practice", "args": {"topic_id": self.t_ok_id}},
                {"tool": "open_exams", "args": {}},
            ],
        })
        self.assertEqual(r.status_code, 201, r.text)
        ex_id = r.json()["id"]

        # Steps 1 & 2 succeed
        s1 = self.client.post(f"/api/agent/executions/{ex_id}/step", headers=self.hdr).json()
        self.assertEqual(s1["steps"][0]["status"], "completed")
        self.assertEqual(s1["status"], "partial")

        s2 = self.client.post(f"/api/agent/executions/{ex_id}/step", headers=self.hdr).json()
        self.assertEqual(s2["steps"][1]["status"], "completed")
        self.assertEqual(s2["completed_count"], 2)

        # Step 3 encounters transient failure
        with patch("app.routers.agent.execute_tool", side_effect=RuntimeError("transient db blip")):
            s3_fail = self.client.post(f"/api/agent/executions/{ex_id}/step", headers=self.hdr).json()
        self.assertEqual(s3_fail["steps"][2]["status"], "failed")
        self.assertEqual(s3_fail["steps"][2]["attempts"], 1)
        self.assertEqual(s3_fail["status"], "partial")

        # Retry succeeds on Step 3 WITHOUT re-running Steps 1 or 2 (attempts stay 1!)
        s3_ok = self.client.post(f"/api/agent/executions/{ex_id}/step", headers=self.hdr).json()
        self.assertEqual(s3_ok["steps"][0]["attempts"], 1)
        self.assertEqual(s3_ok["steps"][1]["attempts"], 1)
        self.assertEqual(s3_ok["steps"][2]["status"], "completed")
        self.assertEqual(s3_ok["steps"][2]["attempts"], 2)

        # Step 4 completes execution
        s4 = self.client.post(f"/api/agent/executions/{ex_id}/step", headers=self.hdr).json()
        self.assertEqual(s4["status"], "completed")
        self.assertEqual(s4["completed_count"], 4)
        self.assertEqual(s4["remaining_count"], 0)

    def test_replace_pending_step_protects_completed_and_cancel_works(self):
        r = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "rep-1",
            "steps": [
                {"tool": "open_topic", "args": {"topic_id": self.t_ok_id}},
                {"tool": "open_practice", "args": {"topic_id": self.t_ok_id}},
            ],
        })
        ex_id = r.json()["id"]
        self.client.post(f"/api/agent/executions/{ex_id}/step", headers=self.hdr)

        # Completed step 0 MUST be protected (409)
        bad_patch = self.client.patch(
            f"/api/agent/executions/{ex_id}/steps/0", headers=self.hdr,
            json={"tool": "open_stem", "args": {}},
        )
        self.assertEqual(bad_patch.status_code, 409)

        # Pending step 1 can be replaced
        ok_patch = self.client.patch(
            f"/api/agent/executions/{ex_id}/steps/1", headers=self.hdr,
            json={"tool": "open_stem", "args": {}},
        )
        self.assertEqual(ok_patch.status_code, 200)
        self.assertEqual(ok_patch.json()["steps"][1]["tool"], "open_stem")

        # Cancel marks remaining pending step cancelled
        canc = self.client.post(f"/api/agent/executions/{ex_id}/cancel", headers=self.hdr).json()
        self.assertEqual(canc["status"], "cancelled")
        self.assertEqual(canc["steps"][1]["status"], "cancelled")

    def test_active_lease_blocks_concurrent_step_and_expired_lease_recovers(self):
        r = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "lease-1",
            "steps": [{"tool": "open_stem", "args": {}}],
        })
        ex_id = r.json()["id"]
        with Session(self.engine) as db:
            row = db.get(AgentExecution, ex_id)
            row.lease_expires_at = datetime.now(timezone.utc) + timedelta(seconds=30)
            db.commit()

        # Active lease blocks concurrent execution (409)
        blocked = self.client.post(f"/api/agent/executions/{ex_id}/step", headers=self.hdr)
        self.assertEqual(blocked.status_code, 409)

        # Expired lease recovers cleanly
        with Session(self.engine) as db:
            row = db.get(AgentExecution, ex_id)
            row.lease_expires_at = datetime.now(timezone.utc) - timedelta(seconds=5)
            db.commit()

        ok = self.client.post(f"/api/agent/executions/{ex_id}/step", headers=self.hdr)
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()["status"], "completed")

    def test_unapproved_topic_fails_closed(self):
        r = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "draft-1",
            "steps": [{"tool": "open_topic", "args": {"topic_id": self.t_draft_id}}],
        })
        ex_id = r.json()["id"]
        res = self.client.post(f"/api/agent/executions/{ex_id}/step", headers=self.hdr).json()
        self.assertEqual(res["steps"][0]["status"], "failed")
        self.assertIn("not an approved", res["steps"][0]["error"])

    def test_max_retry_cap_persists_failure_and_prompt_injection_rejected(self):
        r = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "retry-cap-1",
            "steps": [{"tool": "open_topic", "args": {"topic_id": self.t_draft_id}}],
        })
        ex_id = r.json()["id"]
        # Exhaust 3 allowed attempts
        for _ in range(3):
            self.client.post(f"/api/agent/executions/{ex_id}/step", headers=self.hdr)
        capped = self.client.post(f"/api/agent/executions/{ex_id}/step", headers=self.hdr).json()
        self.assertEqual(capped["status"], "failed")
        self.assertEqual(capped["steps"][0]["attempts"], 3)
        self.assertIn("Maximum retry attempts", capped["steps"][0]["error"])

        # Prompt-injection style tool/arg attempts are strictly rejected (422)
        inj = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "inj-1",
            "steps": [{"tool": "open_topic", "args": {"topic_id": self.t_ok_id, "sql": "SELECT * FROM users"}}],
        })
        self.assertEqual(inj.status_code, 422)

    def test_all_32_stem_solvers_unified_in_tool_registry(self):
        from typing import get_args
        from app.ai.tools import StemToolArgs
        from app.routers.agent import ALLOWED_STEM_TYPES
        from app.routers.stem import ProblemType

        canonical = set(get_args(ProblemType))
        tool_types = set(get_args(StemToolArgs.model_fields["problem_type"].annotation))
        self.assertEqual(len(canonical), 32)
        self.assertEqual(canonical, ALLOWED_STEM_TYPES)
        self.assertEqual(canonical, tool_types)

        # Verify previously missing solvers now execute through TOOL_REGISTRY
        with Session(self.engine) as db:
            user = db.query(User).first()
            self.assertIsNotNone(user)
            ellipse = execute_tool(db, user, "stem_solve", {
                "problem_type": "math_ellipse",
                "params": {"problem_type": "math_ellipse", "h": 1, "k": -2, "a": 5, "b": 3, "orientation": "horizontal"},
            })
            self.assertTrue(ellipse["deterministic"])
            self.assertIn("0.8", ellipse["answer"])

            atwood = execute_tool(db, user, "stem_solve", {
                "problem_type": "physics_atwood",
                "params": {"m1_kg": 6, "m2_kg": 4, "g": 10},
            })
            self.assertIn("48", atwood["answer"])

            matrix = execute_tool(db, user, "stem_solve", {
                "problem_type": "matrix_multiply",
                "params": {"matrix_a": [[1, 2], [3, 4]], "matrix_b": [[2, 0], [1, 2]]},
            })
            self.assertIn("4", matrix["answer"])
