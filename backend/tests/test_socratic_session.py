import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.deps import require_student
from app.main import app
from app.models import (
    Availability,
    Chapter,
    ContentStatus,
    HintEvent,
    PracticeAnswer,
    Question,
    QuestionKind,
    QuestionType,
    Role,
    Subject,
    Topic,
    TopicContent,
    TopicProgress,
    User,
)


class SocraticSessionContinuityTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            u_a = User(email="sc.a@example.com", password_hash="x", display_name="A", role=Role.student, class_level=11)
            u_b = User(email="sc.b@example.com", password_hash="x", display_name="B", role=Role.student, class_level=11)
            subj = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([u_a, u_b, subj])
            db.flush()
            ch = Chapter(subject_id=subj.id, class_level=11, number=2, slug="motion", title="Motion", availability=Availability.available)
            db.add(ch)
            db.flush()
            t1 = Topic(chapter_id=ch.id, order=1, slug="pos", title="Position and displacement", availability=Availability.available)
            t2 = Topic(chapter_id=ch.id, order=2, slug="vel", title="Velocity", availability=Availability.available)
            t_draft = Topic(chapter_id=ch.id, order=3, slug="draft", title="Draft", availability=Availability.coming_soon)
            db.add_all([t1, t2, t_draft])
            db.flush()
            for t in (t1, t2):
                db.add(TopicContent(
                    topic_id=t.id, language="en", version=1, status=ContentStatus.approved,
                    authored_by="Test",
                    sources=[{"title": "NCERT", "publisher": "NCERT", "url": "https://ncert.nic.in"}],
                    body={"summary": "Approved.", "sections": []},
                ))
            q1 = Question(
                topic_id=t1.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="sc-q1", order=1, status=ContentStatus.approved,
                prompt="Can displacement be negative?",
                options=[{"id": "a", "text": "Yes"}, {"id": "b", "text": "No"}],
                correct_option="a", explanation="Yes, displacement is a vector.",
            )
            q2 = Question(
                topic_id=t2.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="sc-q2", order=1, status=ContentStatus.approved,
                prompt="Is velocity a vector?",
                options=[{"id": "a", "text": "Yes"}, {"id": "b", "text": "No"}],
                correct_option="a", explanation="Yes, velocity has magnitude and direction.",
            )
            db.add_all([q1, q2])
            db.commit()
            self.u_a_id, self.u_b_id = u_a.id, u_b.id
            self.t1_id, self.t2_id, self.t_draft_id = t1.id, t2.id, t_draft.id
            self.q1_id, self.q2_id = q1.id, q2.id
            self.active_user_id = u_a.id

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
        self.client = TestClient(app, headers={"X-Requested-With": "saarthi"})

    def tearDown(self):
        self.client.close()
        if self.prev_db is not None:
            app.dependency_overrides[get_db] = self.prev_db
        else:
            app.dependency_overrides.pop(get_db, None)
        if self.prev_student is not None:
            app.dependency_overrides[require_student] = self.prev_student
        else:
            app.dependency_overrides.pop(require_student, None)
        self.engine.dispose()

    def test_hint_idempotency_draft_recovery_and_completion(self):
        # Create session
        s = self.client.put(f"/api/ai-teacher/socratic/session/{self.t1_id}", json={
            "question_id": self.q1_id,
            "status": "active",
            "stage": "questioning",
            "answer_draft": "a",
            "diagnostic_category": "conceptual_misunderstanding",
            "seen_question_ids": [self.q1_id],
            "new_session": True,
        })
        self.assertEqual(s.status_code, 200)
        sid = s.json()["session_id"]

        # Request hint 1 twice with same request_key -> hints_used stays 1, delivered_hints has 1 entry
        h1 = self.client.post("/api/ai-teacher/socratic/hint", json={
            "topic_id": self.t1_id, "question_id": self.q1_id, "hint_level": 1, "request_key": f"{sid}-L1",
        })
        h1_dup = self.client.post("/api/ai-teacher/socratic/hint", json={
            "topic_id": self.t1_id, "question_id": self.q1_id, "hint_level": 1, "request_key": f"{sid}-L1",
        })
        self.assertEqual(h1.status_code, 200)
        self.assertEqual(h1_dup.status_code, 200)
        self.assertEqual(h1.json()["hints_used"], 1)
        self.assertEqual(h1_dup.json()["hints_used"], 1)
        self.assertEqual(h1_dup.json()["level"], 1)

        # Request hint 2
        h2 = self.client.post("/api/ai-teacher/socratic/hint", json={
            "topic_id": self.t1_id, "question_id": self.q1_id, "hint_level": 2, "previous_hint_level": 1, "request_key": f"{sid}-L2",
        })
        self.assertEqual(h2.json()["level"], 2)
        self.assertEqual(h2.json()["hints_used"], 2)

        # Reload session -> restores question, draft, diagnostic_category, 2 hints; hints_used NOT incremented
        got = self.client.get(f"/api/ai-teacher/socratic/session/{self.t1_id}")
        self.assertEqual(got.status_code, 200)
        body = got.json()
        self.assertEqual(body["hint_level"], 2)
        self.assertEqual(len(body["delivered_hints"]), 2)
        self.assertEqual(body["answer_draft"], "a")
        self.assertEqual(body["diagnostic_category"], "conceptual_misunderstanding")
        self.assertEqual(body["question"]["question_id"], self.q1_id)

        # Client cannot forge status='completed'
        bad = self.client.put(f"/api/ai-teacher/socratic/session/{self.t1_id}", json={
            "question_id": self.q1_id, "status": "completed", "stage": "completed",
        })
        self.assertEqual(bad.status_code, 422)

        # Backend evaluation marks session completed and keeps duplicate answers out
        ev1 = self.client.post("/api/ai-teacher/teach/evaluate", json={
            "question_id": self.q1_id, "response": "a", "request_key": "ev-once-1",
        })
        ev2 = self.client.post("/api/ai-teacher/teach/evaluate", json={
            "question_id": self.q1_id, "response": "a", "request_key": "ev-once-1",
        })
        self.assertEqual(ev1.status_code, 200)
        self.assertTrue(ev2.json()["duplicate"])

        after = self.client.get(f"/api/ai-teacher/socratic/session/{self.t1_id}").json()
        self.assertEqual(after["status"], "completed")
        self.assertEqual(after["answer_draft"], "")

        with Session(self.engine) as db:
            self.assertEqual(db.scalar(select(func.count(HintEvent.id))), 2)
            self.assertEqual(db.scalar(select(func.count(PracticeAnswer.id))), 1)
            tp = db.scalar(select(TopicProgress).where(TopicProgress.user_id == self.u_a_id, TopicProgress.topic_id == self.t1_id))
            self.assertEqual(tp.hints_used, 2)

    def test_isolation_cancellation_and_topic_guards(self):
        self.client.put(f"/api/ai-teacher/socratic/session/{self.t1_id}", json={
            "question_id": self.q1_id, "status": "active", "answer_draft": "secret-a",
        })
        # Topic 2 is completely isolated from Topic 1
        self.assertIsNone(self.client.get(f"/api/ai-teacher/socratic/session/{self.t2_id}").json())
        # Wrong-topic question or unapproved topic -> 404
        self.assertEqual(self.client.put(f"/api/ai-teacher/socratic/session/{self.t1_id}", json={
            "question_id": self.q2_id, "status": "active",
        }).status_code, 404)
        self.assertEqual(self.client.get(f"/api/ai-teacher/socratic/session/{self.t_draft_id}").status_code, 404)

        # Student B cannot see Student A's session
        self.active_user_id = self.u_b_id
        self.assertIsNone(self.client.get(f"/api/ai-teacher/socratic/session/{self.t1_id}").json())

        # Student A cancels cleanly
        self.active_user_id = self.u_a_id
        c = self.client.delete(f"/api/ai-teacher/socratic/session/{self.t1_id}")
        self.assertEqual(c.status_code, 200)
        self.assertEqual(c.json()["status"], "cancelled")


if __name__ == "__main__":
    unittest.main()
