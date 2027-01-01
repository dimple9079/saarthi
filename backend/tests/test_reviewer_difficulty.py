import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.deps import get_current_user, require_student
from app.main import app
from app.models import (
    Availability,
    Chapter,
    ContentReview,
    ContentStatus,
    Question,
    QuestionKind,
    QuestionType,
    Role,
    Subject,
    Topic,
    TopicContent,
    User,
)


class ReviewerDifficultyAndAgentToolTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            student = User(email="st@example.com", password_hash="x", display_name="Student", role=Role.student, class_level=11)
            reviewer = User(email="rev@example.com", password_hash="x", display_name="Reviewer", role=Role.reviewer, class_level=11)
            subj = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([student, reviewer, subj])
            db.flush()
            ch = Chapter(subject_id=subj.id, class_level=11, number=2, slug="motion", title="Motion", availability=Availability.available)
            db.add(ch)
            db.flush()
            t = Topic(chapter_id=ch.id, order=1, slug="pos", title="Position", availability=Availability.available)
            db.add(t)
            db.flush()
            db.add(TopicContent(
                topic_id=t.id, language="en", version=1, status=ContentStatus.approved,
                authored_by="T", sources=[{"title": "NCERT"}], body={"summary": "S.", "sections": []},
            ))
            q = Question(
                topic_id=t.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="rd-q1", order=1, status=ContentStatus.approved,
                prompt="Q1?", options=[{"id": "a", "text": "Yes"}], correct_option="a", explanation="Yes.",
            )
            db.add(q)
            db.commit()
            self.student_id, self.reviewer_id, self.q_id = student.id, reviewer.id, q.id
            self.active_user_id = student.id

        def db_override():
            with Session(self.engine) as db:
                yield db

        def user_override():
            with Session(self.engine) as db:
                return db.get(User, self.active_user_id)

        self.prev_db = app.dependency_overrides.get(get_db)
        self.prev_user = app.dependency_overrides.get(get_current_user)
        self.prev_student = app.dependency_overrides.get(require_student)
        app.dependency_overrides[get_db] = db_override
        app.dependency_overrides[get_current_user] = user_override
        app.dependency_overrides[require_student] = user_override
        self.client = TestClient(app, headers={"X-Requested-With": "saarthi"})

    def tearDown(self):
        self.client.close()
        for dep, prev in ((get_db, self.prev_db), (get_current_user, self.prev_user), (require_student, self.prev_student)):
            if prev is not None:
                app.dependency_overrides[dep] = prev
            else:
                app.dependency_overrides.pop(dep, None)
        self.engine.dispose()

    def test_student_forbidden_and_reviewer_classifies_with_audit(self):
        import os
        from app.config import get_settings

        # Student MUST be rejected with 403
        r_stu = self.client.patch(f"/api/review/questions/{self.q_id}/difficulty", json={"difficulty": "medium"})
        self.assertEqual(r_stu.status_code, 403)

        # Build-team reviewer MUST be rejected with 403 for difficulty classification
        self.active_user_id = self.reviewer_id
        r_bt = self.client.patch(f"/api/review/questions/{self.q_id}/difficulty", json={"difficulty": "hard"})
        self.assertEqual(r_bt.status_code, 403)

        prev_emails = os.environ.get("SAARTHI_INDEPENDENT_REVIEWER_EMAILS")
        prev_subjects = os.environ.get("SAARTHI_INDEPENDENT_REVIEWER_SUBJECTS")
        try:
            # Independent reviewer WITHOUT subject scope -> 403
            os.environ["SAARTHI_INDEPENDENT_REVIEWER_EMAILS"] = "rev@example.com"
            os.environ["SAARTHI_INDEPENDENT_REVIEWER_SUBJECTS"] = ""
            get_settings.cache_clear()
            r_noscope = self.client.patch(f"/api/review/questions/{self.q_id}/difficulty", json={"difficulty": "hard"})
            self.assertEqual(r_noscope.status_code, 403)

            # Independent reviewer with WRONG subject scope -> 403 (both difficulty & approval)
            os.environ["SAARTHI_INDEPENDENT_REVIEWER_SUBJECTS"] = "rev@example.com:biology"
            get_settings.cache_clear()
            r_wrong = self.client.patch(f"/api/review/questions/{self.q_id}/difficulty", json={"difficulty": "hard"})
            self.assertEqual(r_wrong.status_code, 403)
            r_wrong_app = self.client.post("/api/review/records", json={
                "topic_id": 1, "content_language": "en", "verdict": "approved",
                "checks": ["ncert_alignment", "terminology", "equations", "spoken_maths", "braille_maths"],
            })
            self.assertEqual(r_wrong_app.status_code, 403)

            # Authorized independent physics reviewer
            os.environ["SAARTHI_INDEPENDENT_REVIEWER_SUBJECTS"] = "rev@example.com:physics"
            get_settings.cache_clear()

            # Incomplete required checks on approval -> 422
            r_inc = self.client.post("/api/review/records", json={
                "topic_id": 1, "content_language": "en", "verdict": "approved",
                "checks": ["ncert_alignment"],
            })
            self.assertEqual(r_inc.status_code, 422)

            # Stale expected_version -> 409 for both records and difficulty
            r_stale_rec = self.client.post("/api/review/records", json={
                "topic_id": 1, "content_language": "en", "expected_version": 99, "verdict": "approved",
                "checks": ["ncert_alignment", "terminology", "equations", "spoken_maths", "braille_maths"],
            })
            self.assertEqual(r_stale_rec.status_code, 409)
            r_stale_diff = self.client.patch(
                f"/api/review/questions/{self.q_id}/difficulty",
                json={"difficulty": "hard", "expected_version": 99},
            )
            self.assertEqual(r_stale_diff.status_code, 409)

            # Valid independent physics reviewer succeeds, preserves status, writes ContentReview audit row
            r_rev = self.client.patch(
                f"/api/review/questions/{self.q_id}/difficulty",
                json={"difficulty": "hard", "expected_version": 1, "notes": "Multi-step reasoning."},
            )
            self.assertEqual(r_rev.status_code, 200)
            self.assertEqual(r_rev.json()["difficulty"], "hard")
            self.assertEqual(r_rev.json()["status"], "approved")
            self.assertEqual(r_rev.json()["reviewer_type"], "independent_teacher")
            self.assertTrue(r_rev.json()["independent_review"])

            with Session(self.engine) as db:
                q = db.get(Question, self.q_id)
                self.assertEqual(q.difficulty, "hard")
                rev = db.scalar(select(ContentReview).where(ContentReview.question_id == self.q_id))
                self.assertIsNotNone(rev)
                self.assertEqual(rev.checks, ["difficulty"])
                self.assertEqual(rev.reviewer_id, self.reviewer_id)
                self.assertEqual(rev.reviewer_type.value, "independent_teacher")

            # Missing question -> 404; invalid difficulty -> 422
            self.assertEqual(self.client.patch("/api/review/questions/9999/difficulty", json={"difficulty": "easy"}).status_code, 404)
            self.assertEqual(self.client.patch(f"/api/review/questions/{self.q_id}/difficulty", json={"difficulty": "impossible"}).status_code, 422)
        finally:
            if prev_emails is None:
                os.environ.pop("SAARTHI_INDEPENDENT_REVIEWER_EMAILS", None)
            else:
                os.environ["SAARTHI_INDEPENDENT_REVIEWER_EMAILS"] = prev_emails
            if prev_subjects is None:
                os.environ.pop("SAARTHI_INDEPENDENT_REVIEWER_SUBJECTS", None)
            else:
                os.environ["SAARTHI_INDEPENDENT_REVIEWER_SUBJECTS"] = prev_subjects
            get_settings.cache_clear()

    def test_curriculum_readiness_agent_tool(self):
        ex = self.client.post("/api/agent/executions", json={
            "request_key": "cr-tool-1",
            "steps": [{"tool": "curriculum_readiness", "args": {}}],
        })
        self.assertEqual(ex.status_code, 201)
        step = self.client.post(f"/api/agent/executions/{ex.json()['id']}/step").json()
        self.assertEqual(step["status"], "completed")
        self.assertEqual(step["steps"][0]["result"]["total_chapters"], 1)
        self.assertEqual(step["steps"][0]["result"]["route"], "/readiness")


if __name__ == "__main__":
    unittest.main()
