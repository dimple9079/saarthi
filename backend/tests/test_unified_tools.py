import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.ai.llm import ChatMessage, set_provider_override
from app.db import Base, get_db
from app.deps import require_student
from app.main import app
from app.models import (
    Availability,
    Chapter,
    ContentStatus,
    MockExam,
    Question,
    QuestionKind,
    QuestionType,
    Role,
    StemInteraction,
    Subject,
    Topic,
    TopicContent,
    User,
)


class _GroundedFakeLLM:
    name = "fake:teacher"

    def complete(self, messages: list[ChatMessage], max_tokens: int = 220) -> str:
        return "Force causes acceleration proportional to mass according to approved physics notes."


class UnifiedToolsTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            u1 = User(
                email="uni.a@example.com", password_hash="x", display_name="Uni A",
                role=Role.student, class_level=11,
            )
            u2 = User(
                email="uni.b@example.com", password_hash="x", display_name="Uni B",
                role=Role.student, class_level=11,
            )
            subj = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([u1, u2, subj])
            db.flush()
            ch = Chapter(
                subject_id=subj.id, class_level=11, number=4, slug="laws-of-motion",
                title="Laws of Motion", availability=Availability.available,
            )
            db.add(ch)
            db.flush()
            t_ok = Topic(
                chapter_id=ch.id, order=1, slug="newtons-second-law",
                title="Newtons second law", availability=Availability.available,
            )
            t_draft = Topic(
                chapter_id=ch.id, order=2, slug="draft-laws",
                title="Draft laws", availability=Availability.coming_soon,
            )
            db.add_all([t_ok, t_draft])
            db.flush()
            db.add(TopicContent(
                topic_id=t_ok.id, language="en", version=1, status=ContentStatus.approved,
                authored_by="Test",
                sources=[{"title": "NCERT Physics", "publisher": "NCERT", "url": "https://ncert.nic.in"}],
                body={
                    "summary": "Force equals mass times acceleration.",
                    "sections": [{"type": "concept", "heading": "Second law", "text": "Force causes acceleration proportional to mass."}],
                },
            ))
            db.add(Question(
                topic_id=t_ok.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="si-unit-force", order=1,
                status=ContentStatus.approved,
                prompt="What is the SI unit of force?",
                options=[{"id": "a", "text": "Newton"}, {"id": "b", "text": "Joule"}],
                correct_option="a",
                explanation="SI unit of force is Newton.",
            ))
            from datetime import datetime, timedelta, timezone
            db.add(MockExam(
                user_id=u1.id, title="Physics Check", status="submitted",
                score=8, passed=True, total_marks=10,
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=20),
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
        set_provider_override(_GroundedFakeLLM())

    def tearDown(self):
        set_provider_override(None)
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

    def test_unified_six_step_workflow_returns_real_verified_outputs(self):
        r = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "uni-wf-1",
            "original_request": "Explain Newton's law, solve F=ma, give practice, check exam status",
            "steps": [
                {"tool": "open_topic", "args": {"topic_id": self.t_ok_id}},
                {"tool": "teacher_explain", "args": {
                    "topic_id": self.t_ok_id,
                    "question": "Explain Newton's second law simply",
                    "explanation_mode": "simple",
                    "language": "en",
                }},
                {"tool": "stem_solve", "args": {
                    "problem_type": "physics_force",
                    "params": {"mass_kg": 4, "acceleration_ms2": 3},
                    "topic_id": self.t_ok_id,
                    "request_key": "stem-uni-1",
                }},
                {"tool": "adaptive_recommendations", "args": {}},
                {"tool": "practice_question", "args": {"topic_id": self.t_ok_id}},
                {"tool": "exam_status", "args": {}},
            ],
        })
        self.assertEqual(r.status_code, 201, r.text)
        ex_id = r.json()["id"]

        for _ in range(6):
            sr = self.client.post(f"/api/agent/executions/{ex_id}/step", headers=self.hdr)
            self.assertEqual(sr.status_code, 200, sr.text)

        final = self.client.get(f"/api/agent/executions/{ex_id}").json()
        self.assertEqual(final["status"], "completed", final["steps"])
        self.assertEqual(final["completed_count"], 6)

        # Verify actual verified outputs (not just URLs!)
        teacher_res = final["steps"][1]["result"]
        self.assertEqual(teacher_res["outcome"], "answered")
        self.assertTrue(teacher_res["grounded"])
        self.assertGreaterEqual(len(teacher_res["sources"]), 1)

        stem_res = final["steps"][2]["result"]
        self.assertTrue(stem_res["deterministic"])
        self.assertEqual(stem_res["answer"], "F = 12 N")
        self.assertFalse(stem_res["duplicate"])

        # StemInteraction persisted with event_type='solution_requested' (never mastery!)
        with Session(self.engine) as db:
            rows = list(db.scalars(select(StemInteraction).where(StemInteraction.user_id == self.u1_id)).all())
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0].event_type, "solution_requested")

        # Practice question NEVER leaks correct_option
        prac_res = final["steps"][4]["result"]
        self.assertIn("SI unit of force", prac_res["prompt"])
        self.assertNotIn("correct_option", prac_res)

        # Exam status reflects Student A's real exam
        exam_res = final["steps"][5]["result"]
        self.assertEqual(exam_res["total_exams"], 1)
        self.assertEqual(exam_res["latest_score"], 8)

        # Student B sees 0 exams (isolation)
        self.active_user_id = self.u2_id
        r_b = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "uni-b-1",
            "steps": [{"tool": "exam_status", "args": {}}],
        })
        b_res = self.client.post(f"/api/agent/executions/{r_b.json()['id']}/step", headers=self.hdr).json()
        self.assertEqual(b_res["steps"][0]["result"]["total_exams"], 0)

    def test_stem_solve_idempotency_and_unapproved_topic_rejection(self):
        # First solve persists StemInteraction
        r1 = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "idem-stem-a",
            "steps": [{"tool": "stem_solve", "args": {
                "problem_type": "physics_force",
                "params": {"mass_kg": 5, "acceleration_ms2": 2},
                "request_key": "shared-stem-rk",
            }}],
        })
        s1 = self.client.post(f"/api/agent/executions/{r1.json()['id']}/step", headers=self.hdr).json()
        self.assertFalse(s1["steps"][0]["result"]["duplicate"])

        # Second execution sharing same stem request_key returns duplicate=True without new DB row
        r2 = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "idem-stem-b",
            "steps": [{"tool": "stem_solve", "args": {
                "problem_type": "physics_force",
                "params": {"mass_kg": 5, "acceleration_ms2": 2},
                "request_key": "shared-stem-rk",
            }}],
        })
        s2 = self.client.post(f"/api/agent/executions/{r2.json()['id']}/step", headers=self.hdr).json()
        self.assertTrue(s2["steps"][0]["result"]["duplicate"])

        # Unapproved topic fails closed on teacher_explain & practice_question
        r3 = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "unapp-t",
            "steps": [{"tool": "practice_question", "args": {"topic_id": self.t_draft_id}}],
        })
        s3 = self.client.post(f"/api/agent/executions/{r3.json()['id']}/step", headers=self.hdr).json()
        self.assertEqual(s3["steps"][0]["status"], "failed")
        self.assertIn("not an approved", s3["steps"][0]["error"])
