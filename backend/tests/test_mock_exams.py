"""Unit tests for request-level hint idempotency and Exam Intelligence (mock_exams router)."""
from datetime import UTC, datetime, timedelta
import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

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
    Subject,
    Topic,
    TopicContent,
    User,
)

HDR = {"X-Requested-With": "saarthi"}


class ExamIntelligenceAndHintIdempotencyTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            ua = User(email="a@test.app", display_name="Student A", role=Role.student, class_level=11, password_hash="x")
            ub = User(email="b@test.app", display_name="Student B", role=Role.student, class_level=11, password_hash="x")
            subj = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([ua, ub, subj])
            db.flush()
            ch1 = Chapter(subject_id=subj.id, class_level=11, number=1, slug="ch1", title="Motion", availability=Availability.available)
            ch2 = Chapter(subject_id=subj.id, class_level=11, number=2, slug="ch2", title="Forces", availability=Availability.available)
            db.add_all([ch1, ch2])
            db.flush()
            t1 = Topic(chapter_id=ch1.id, order=1, slug="t1", title="Speed", availability=Availability.available)
            t2 = Topic(chapter_id=ch2.id, order=1, slug="t2", title="Newton 1", availability=Availability.available)
            db.add_all([t1, t2])
            db.flush()
            for t in (t1, t2):
                db.add(TopicContent(topic_id=t.id, language="en", version=1, status=ContentStatus.approved, body={"summary": "ok", "sections": []}, sources=[], authored_by="t"))
            q1 = Question(topic_id=t1.id, kind=QuestionKind.assessment, qtype=QuestionType.mcq, slug="q1", order=1, status=ContentStatus.approved, prompt="Unit of speed?", options=[{"id": "a", "text": "m/s"}, {"id": "b", "text": "kg"}], correct_option="a", explanation="Distance/time.")
            q2 = Question(topic_id=t2.id, kind=QuestionKind.assessment, qtype=QuestionType.numeric, slug="q2", order=1, status=ContentStatus.approved, prompt="2+3=?", numeric_answer=5.0, tolerance=0.0, unit="", explanation="2+3=5.")
            q_draft = Question(topic_id=t1.id, kind=QuestionKind.assessment, qtype=QuestionType.mcq, slug="qd", order=2, status=ContentStatus.draft, prompt="Draft?", options=[{"id": "a", "text": "x"}], correct_option="a", explanation="no.")
            db.add_all([q1, q2, q_draft])
            db.commit()
            self.ua_id, self.ub_id = ua.id, ub.id
            self.t1_id, self.q1_id, self.q2_id = t1.id, q1.id, q2.id
            self.ch1_id, self.ch2_id = ch1.id, ch2.id

        self.active_user_id = self.ua_id
        self.prev_db = app.dependency_overrides.get(get_db)
        self.prev_student = app.dependency_overrides.get(require_student)

        def db_override():
            with Session(self.engine) as db:
                yield db

        def student_override():
            with Session(self.engine) as db:
                return db.get(User, self.active_user_id)

        app.dependency_overrides[get_db] = db_override
        app.dependency_overrides[require_student] = student_override
        self.client = TestClient(app)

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

    def test_hint_request_idempotency_under_retries(self):
        r1 = self.client.post(f"/api/progress/topics/{self.t1_id}/hint", headers={**HDR, "Idempotency-Key": "req-abc-1"})
        r2 = self.client.post(f"/api/progress/topics/{self.t1_id}/hint", headers={**HDR, "Idempotency-Key": "req-abc-1"})
        r3 = self.client.post(f"/api/progress/topics/{self.t1_id}/hint", headers={**HDR, "Idempotency-Key": "req-abc-2"})
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.json()["hints_used"], 1)
        self.assertFalse(r1.json()["duplicate"])
        self.assertEqual(r2.json()["hints_used"], 1)
        self.assertTrue(r2.json()["duplicate"])
        self.assertEqual(r3.json()["hints_used"], 2)
        self.assertFalse(r3.json()["duplicate"])

    def test_multi_chapter_exam_lifecycle_isolation_and_idempotent_submit(self):
        # Insufficient evidence before exams/assessments.
        rd0 = self.client.get("/api/exams/readiness").json()
        self.assertEqual(rd0["status"], "insufficient_evidence")
        self.assertIsNone(rd0["readiness_percent"])

        # Create multi-chapter exam strictly from approved questions (draft excluded).
        created = self.client.post("/api/exams", headers=HDR, json={
            "chapter_ids": [self.ch1_id, self.ch2_id],
            "question_count": 10,
            "duration_minutes": 15,
        })
        self.assertEqual(created.status_code, 201, created.text)
        ex = created.json()
        self.assertEqual(len(ex["questions"]), 2)
        self.assertEqual(ex["status"], "in_progress")
        eid = ex["id"]

        # Student B cannot view or submit Student A's exam.
        self.active_user_id = self.ub_id
        self.assertEqual(self.client.get(f"/api/exams/{eid}").status_code, 404)
        self.assertEqual(self.client.post(f"/api/exams/{eid}/submit", headers=HDR, json={"answers": {}}).status_code, 404)

        # Student A autosaves and submits with idempotency key.
        self.active_user_id = self.ua_id
        sv = self.client.put(f"/api/exams/{eid}/answers", headers=HDR, json={"answers": {str(self.q1_id): "a"}})
        self.assertEqual(sv.status_code, 200)
        sub1 = self.client.post(f"/api/exams/{eid}/submit", headers=HDR, json={
            "answers": {str(self.q2_id): "5"},
            "submission_key": "sub-1",
        })
        self.assertEqual(sub1.status_code, 200, sub1.text)
        self.assertEqual(sub1.json()["score"], 2)
        self.assertEqual(sub1.json()["total_marks"], 2)
        self.assertTrue(sub1.json()["passed"])

        # Retry with same key is idempotent; different key returns 409.
        sub2 = self.client.post(f"/api/exams/{eid}/submit", headers=HDR, json={"answers": {}, "submission_key": "sub-1"})
        self.assertEqual(sub2.status_code, 200)
        self.assertEqual(sub2.json()["score"], 2)
        sub3 = self.client.post(f"/api/exams/{eid}/submit", headers=HDR, json={"answers": {}, "submission_key": "sub-other"})
        self.assertEqual(sub3.status_code, 409)

    def test_expired_exam_blocks_autosave(self):
        created = self.client.post("/api/exams", headers=HDR, json={"question_count": 2, "duration_minutes": 5}).json()
        with Session(self.engine) as db:
            row = db.get(MockExam, created["id"])
            row.expires_at = datetime.now(UTC) - timedelta(seconds=10)
            db.commit()
        res = self.client.put(f"/api/exams/{created['id']}/answers", headers=HDR, json={"answers": {str(self.q1_id): "a"}})
        self.assertEqual(res.status_code, 409)
        self.assertEqual(self.client.get(f"/api/exams/{created['id']}").json()["status"], "expired")


if __name__ == "__main__":
    unittest.main()
