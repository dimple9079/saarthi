import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.deps import require_student
from app.main import app
from app.models import (
    AssessmentAttempt,
    Availability,
    Chapter,
    ContentStatus,
    PracticeAnswer,
    Question,
    QuestionKind,
    QuestionType,
    Role,
    StemInteraction,
    Subject,
    Topic,
    TopicContent,
    TopicProgress,
    User,
)


class AdaptiveLearningTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            student_a = User(email="a@example.com", password_hash="x", display_name="Student A", role=Role.student, class_level=11)
            student_b = User(email="b@example.com", password_hash="x", display_name="Student B", role=Role.student, class_level=11)
            phy = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([student_a, student_b, phy])
            db.flush()
            ch = Chapter(subject_id=phy.id, class_level=11, number=2, slug="motion", title="Motion in a Straight Line", availability=Availability.available)
            db.add(ch)
            db.flush()
            t1 = Topic(chapter_id=ch.id, order=1, slug="position", title="Position and displacement", availability=Availability.available)
            t2 = Topic(chapter_id=ch.id, order=2, slug="velocity", title="Velocity", availability=Availability.available)
            t3 = Topic(chapter_id=ch.id, order=3, slug="acceleration", title="Acceleration", availability=Availability.available)
            db.add_all([t1, t2, t3])
            db.flush()
            src = [{"title": "NCERT", "publisher": "NCERT", "url": "https://ncert.nic.in"}]
            for t in (t1, t2, t3):
                db.add(TopicContent(topic_id=t.id, language="en", version=1, status=ContentStatus.approved, authored_by="Test", sources=src, body={"summary": t.title, "sections": []}))
            q2 = Question(
                topic_id=t2.id, kind=QuestionKind.assessment, qtype=QuestionType.numeric,
                slug="q-vel-1", order=1, language="en", version=1, status=ContentStatus.approved,
                prompt="A body moves 20 m in 4 s. Find velocity.",
                numeric_answer=5.0, tolerance=0.1, unit="m/s",
                explanation="Velocity equals displacement divided by time: 20 / 4 = 5 m/s.",
            )
            qp2 = Question(
                topic_id=t2.id, kind=QuestionKind.practice, qtype=QuestionType.numeric,
                slug="qp-vel-1", order=1, language="en", version=1, status=ContentStatus.approved,
                prompt="Find average velocity for 10 m in 2 s.",
                numeric_answer=5.0, tolerance=0.1, unit="m/s",
                explanation="Average velocity is 10 / 2 = 5 m/s.",
            )
            db.add_all([q2, qp2])
            db.commit()
            self.user_a_id = student_a.id
            self.user_b_id = student_b.id
            self.t1_id, self.t2_id, self.t3_id = t1.id, t2.id, t3.id
            self.q2_id, self.qp2_id = q2.id, qp2.id

        def db_override():
            with Session(self.engine) as db:
                yield db

        self.active_user_id = self.user_a_id

        def student_override():
            with Session(self.engine) as db:
                return db.get(User, self.active_user_id)

        self.prev_db = app.dependency_overrides.get(get_db)
        self.prev_student = app.dependency_overrides.get(require_student)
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

    def test_lesson_completion_alone_does_not_infer_mastery(self):
        with Session(self.engine) as db:
            db.add(TopicProgress(user_id=self.user_a_id, topic_id=self.t1_id, lesson_status="completed"))
            db.commit()
        r = self.client.get("/api/progress/adaptive")
        self.assertEqual(r.status_code, 200, r.text)
        body = r.json()
        self.assertFalse(body["has_evidence"])
        d1 = next(d for d in body["diagnoses"] if d["topic_id"] == self.t1_id)
        self.assertEqual(d1["status"], "not_assessed")
        self.assertIn("not inferred", d1["explanation"].lower())

    def test_failed_assessment_diagnoses_weak_topic_and_prerequisite_and_recalculates(self):
        with Session(self.engine) as db:
            db.add(PracticeAnswer(user_id=self.user_a_id, question_id=self.qp2_id, topic_id=self.t2_id, response="2", is_correct=False))
            db.add(AssessmentAttempt(
                user_id=self.user_a_id, topic_id=self.t2_id, score=1, total=5, passed=False,
                answers=[{"question_id": self.q2_id, "response": "2", "is_correct": False}],
            ))
            db.commit()

        r1 = self.client.get("/api/progress/adaptive")
        self.assertEqual(r1.status_code, 200, r1.text)
        b1 = r1.json()
        self.assertTrue(b1["has_evidence"])
        weak_ids = [w["topic_id"] for w in b1["weak_topics"]]
        self.assertEqual(weak_ids, [self.t2_id])
        d2 = b1["weak_topics"][0]
        self.assertEqual(d2["recommended_difficulty"], "foundational")
        self.assertGreaterEqual(len(d2["weak_concepts"]), 1)
        self.assertIn("20 / 4 = 5 m/s", d2["weak_concepts"][0]["explanation"])
        rec_types = [rec["action_type"] for rec in b1["recommendations"]]
        self.assertIn("revise_prerequisite", rec_types)
        self.assertEqual(b1["recommendations"][0]["topic_id"], self.t1_id)

        # Student B must NOT see Student A's diagnosis.
        self.active_user_id = self.user_b_id
        rb = self.client.get("/api/progress/adaptive")
        self.assertEqual(rb.status_code, 200)
        self.assertFalse(rb.json()["has_evidence"])
        self.assertEqual(rb.json()["weak_topics"], [])

        # New passing assessment for Student A recalculates immediately to proficient + challenge + next topic.
        self.active_user_id = self.user_a_id
        with Session(self.engine) as db:
            db.add(AssessmentAttempt(
                user_id=self.user_a_id, topic_id=self.t2_id, score=5, total=5, passed=True,
                answers=[{"question_id": self.q2_id, "response": "5", "is_correct": True}],
            ))
            db.commit()
        r2 = self.client.get("/api/progress/adaptive")
        b2 = r2.json()
        self.assertEqual(b2["weak_topics"], [])
        d2_after = next(d for d in b2["diagnoses"] if d["topic_id"] == self.t2_id)
        self.assertEqual(d2_after["status"], "proficient")
        self.assertEqual(d2_after["recommended_difficulty"], "challenge")
        self.assertTrue(any(rec["action_type"] == "next_topic" and rec["topic_id"] == self.t3_id for rec in b2["recommendations"]))

    def test_requires_authentication(self):
        app.dependency_overrides.pop(require_student, None)
        r = self.client.get("/api/progress/adaptive")
        self.assertEqual(r.status_code, 401)

    def test_hints_used_isolated_and_triggers_alternative_explanation(self):
        hdr = {"X-Requested-With": "saarthi"}
        # Record 2 hints for Student A on topic 2.
        h1 = self.client.post(f"/api/progress/topics/{self.t2_id}/hint", headers=hdr)
        h2 = self.client.post(f"/api/progress/topics/{self.t2_id}/hint", headers=hdr)
        self.assertEqual(h1.status_code, 200, h1.text)
        self.assertEqual(h2.status_code, 200, h2.text)
        self.assertEqual(h2.json()["hints_used"], 2)

        # Student A gets alternative_explanation recommendation.
        ra = self.client.get("/api/progress/adaptive").json()
        d2 = next(d for d in ra["diagnoses"] if d["topic_id"] == self.t2_id)
        self.assertEqual(d2["hints_used"], 2)
        self.assertTrue(d2["alternative_explanation_recommended"])
        self.assertTrue(any(rec["action_type"] == "alternative_explanation" and rec["topic_id"] == self.t2_id for rec in ra["recommendations"]))

        # Student B remains completely isolated (0 hints used).
        self.active_user_id = self.user_b_id
        rb = self.client.get("/api/progress/adaptive").json()
        d2_b = next(d for d in rb["diagnoses"] if d["topic_id"] == self.t2_id)
        self.assertEqual(d2_b["hints_used"], 0)
        self.assertFalse(d2_b["alternative_explanation_recommended"])

    def test_stem_viewed_never_grants_mastery_and_independent_attempts_drive_recommendations(self):
        with Session(self.engine) as db:
            # Viewed-only STEM solutions must NOT count as evidence or mastery.
            db.add(StemInteraction(
                user_id=self.user_a_id, topic_id=self.t2_id, subject="physics",
                problem_type="ohms_law", params={}, answer="I = 3 A",
                spoken_summary="Current is 3 amperes.", steps=[], event_type="solution_viewed",
            ))
            db.commit()

        r_view = self.client.get("/api/progress/adaptive").json()
        self.assertFalse(r_view["has_evidence"])
        self.assertEqual(r_view["stem_solutions_viewed_total"], 1)
        self.assertEqual(r_view["stem_attempts_total"], 0)
        d2_view = next(d for d in r_view["diagnoses"] if d["topic_id"] == self.t2_id)
        self.assertEqual(d2_view["status"], "not_assessed")
        self.assertEqual(d2_view["stem_solutions_viewed"], 1)

        # Two independent incorrect STEM attempts flag needs_review + alternative_explanation.
        with Session(self.engine) as db:
            for i in range(2):
                db.add(StemInteraction(
                    user_id=self.user_a_id, topic_id=self.t2_id, subject="physics",
                    problem_type="ohms_law", params={}, answer="I = 3 A",
                    spoken_summary="Current is 3 amperes.", steps=[],
                    event_type="attempted", student_attempt=f"I = {i + 8} A", is_correct=False,
                ))
            db.commit()

        r_err = self.client.get("/api/progress/adaptive").json()
        self.assertTrue(r_err["has_evidence"])
        self.assertEqual(r_err["stem_attempts_total"], 2)
        self.assertEqual(r_err["stem_incorrect_total"], 2)
        d2_err = next(d for d in r_err["diagnoses"] if d["topic_id"] == self.t2_id)
        self.assertEqual(d2_err["status"], "needs_review")
        self.assertTrue(d2_err["alternative_explanation_recommended"])
        self.assertTrue(any(rec["action_type"] == "alternative_explanation" and rec["topic_id"] == self.t2_id for rec in r_err["recommendations"]))

        # Student B remains completely isolated.
        self.active_user_id = self.user_b_id
        rb = self.client.get("/api/progress/adaptive").json()
        self.assertFalse(rb["has_evidence"])
        self.assertEqual(rb["stem_solutions_viewed_total"], 0)
        self.assertEqual(rb["stem_attempts_total"], 0)
