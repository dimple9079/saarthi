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
    Subject,
    Topic,
    TopicContent,
    User,
)


class AdaptivePracticeIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            sa = User(email="pa@example.com", password_hash="x", display_name="Student A", role=Role.student, class_level=11)
            sb = User(email="pb@example.com", password_hash="x", display_name="Student B", role=Role.student, class_level=11)
            phy = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([sa, sb, phy])
            db.flush()
            ch = Chapter(subject_id=phy.id, class_level=11, number=2, slug="motion", title="Motion", availability=Availability.available)
            db.add(ch)
            db.flush()
            t1 = Topic(chapter_id=ch.id, order=1, slug="velocity", title="Velocity", availability=Availability.available)
            t_empty = Topic(chapter_id=ch.id, order=2, slug="empty", title="Empty Topic", availability=Availability.available)
            t_other = Topic(chapter_id=ch.id, order=3, slug="other", title="Other Topic", availability=Availability.available)
            db.add_all([t1, t_empty, t_other])
            db.flush()
            src = [{"title": "NCERT", "publisher": "NCERT", "url": "https://ncert.nic.in"}]
            for t in (t1, t_empty, t_other):
                db.add(TopicContent(topic_id=t.id, language="en", version=1, status=ContentStatus.approved, authored_by="Test", sources=src, body={"summary": t.title, "sections": []}))

            # Order 1: challenge short answer
            q_challenge = Question(
                topic_id=t1.id, kind=QuestionKind.practice, qtype=QuestionType.short_answer,
                slug="q-ch", order=1, language="en", version=1, status=ContentStatus.approved,
                prompt="Explain why velocity can be negative while speed cannot be negative in one-dimensional motion.",
                accepted_answers=["direction"], explanation="Velocity has direction.",
            )
            # Order 2: standard numeric
            q_standard = Question(
                topic_id=t1.id, kind=QuestionKind.practice, qtype=QuestionType.numeric,
                slug="q-st", order=2, language="en", version=1, status=ContentStatus.approved,
                prompt="A car moves 20 m in 4 s. Find velocity.",
                numeric_answer=5.0, tolerance=0.1, unit="m/s", explanation="20 / 4 = 5 m/s.",
            )
            # Order 3: foundational MCQ
            q_foundational = Question(
                topic_id=t1.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="q-fd", order=3, language="en", version=1, status=ContentStatus.approved,
                prompt="Which is the SI unit of velocity?",
                options=[{"id": "a", "text": "m/s"}, {"id": "b", "text": "m"}],
                correct_option="a", explanation="Velocity uses metres per second.",
            )
            # Draft question must NEVER be served.
            q_draft = Question(
                topic_id=t1.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="q-draft", order=4, language="en", version=1, status=ContentStatus.draft,
                prompt="Secret draft question?",
                options=[{"id": "a", "text": "yes"}], correct_option="a", explanation="Draft.",
            )
            # Unrelated topic question must NEVER appear in t1 practice.
            q_other = Question(
                topic_id=t_other.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="q-other", order=1, language="en", version=1, status=ContentStatus.approved,
                prompt="Unrelated topic question?",
                options=[{"id": "a", "text": "no"}], correct_option="a", explanation="Other.",
            )
            # Assessment question to record proficiency.
            q_assess = Question(
                topic_id=t1.id, kind=QuestionKind.assessment, qtype=QuestionType.mcq,
                slug="qa-1", order=1, language="en", version=1, status=ContentStatus.approved,
                prompt="SI unit of speed?",
                options=[{"id": "a", "text": "m/s"}], correct_option="a", explanation="m/s.",
            )
            db.add_all([q_challenge, q_standard, q_foundational, q_draft, q_other, q_assess])
            db.commit()
            self.user_a_id, self.user_b_id = sa.id, sb.id
            self.t1_id, self.t_empty_id = t1.id, t_empty.id
            self.q_challenge_id, self.q_standard_id, self.q_foundational_id = q_challenge.id, q_standard.id, q_foundational.id
            self.q_draft_id, self.q_other_id, self.q_assess_id = q_draft.id, q_other.id, q_assess.id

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

    def test_baseline_orders_foundational_first_and_excludes_draft_and_other_topics(self):
        r = self.client.get(f"/api/topics/{self.t1_id}/practice")
        self.assertEqual(r.status_code, 200, r.text)
        body = r.json()
        self.assertTrue(body["adaptive_mode"])
        self.assertEqual(body["recommended_difficulty"], "foundational")
        ids = [q["id"] for q in body["questions"]]
        self.assertEqual(ids, [self.q_foundational_id, self.q_standard_id, self.q_challenge_id])
        self.assertNotIn(self.q_draft_id, ids)
        self.assertNotIn(self.q_other_id, ids)

    def test_remediation_prioritizes_missed_question_and_isolates_students(self):
        with Session(self.engine) as db:
            db.add(PracticeAnswer(user_id=self.user_a_id, question_id=self.q_standard_id, topic_id=self.t1_id, response="99", is_correct=False))
            db.commit()
        r_a = self.client.get(f"/api/topics/{self.t1_id}/practice")
        b_a = r_a.json()
        self.assertEqual(b_a["questions"][0]["id"], self.q_standard_id)
        self.assertIn("remediation", b_a["selection_reason"].lower())

        # Student B still gets foundational baseline order.
        self.active_user_id = self.user_b_id
        b_b = self.client.get(f"/api/topics/{self.t1_id}/practice").json()
        self.assertEqual(b_b["questions"][0]["id"], self.q_foundational_id)

    def test_proficient_student_progresses_to_challenge_first(self):
        with Session(self.engine) as db:
            db.add(AssessmentAttempt(
                user_id=self.user_a_id, topic_id=self.t1_id, score=5, total=5, passed=True,
                answers=[{"question_id": self.q_assess_id, "response": "a", "is_correct": True}],
            ))
            db.commit()
        body = self.client.get(f"/api/topics/{self.t1_id}/practice").json()
        self.assertEqual(body["recommended_difficulty"], "challenge")
        self.assertEqual([q["id"] for q in body["questions"]], [self.q_challenge_id, self.q_standard_id, self.q_foundational_id])

    def test_adaptive_false_preserves_original_order_and_empty_topic_is_graceful(self):
        fixed = self.client.get(f"/api/topics/{self.t1_id}/practice?adaptive=false").json()
        self.assertFalse(fixed["adaptive_mode"])
        self.assertEqual([q["id"] for q in fixed["questions"]], [self.q_challenge_id, self.q_standard_id, self.q_foundational_id])

        empty = self.client.get(f"/api/topics/{self.t_empty_id}/practice").json()
        self.assertEqual(empty["questions"], [])
        self.assertIn("no approved practice questions", empty["selection_reason"].lower())

    def test_requires_authentication(self):
        app.dependency_overrides.pop(require_student, None)
        self.assertEqual(self.client.get(f"/api/topics/{self.t1_id}/practice").status_code, 401)
