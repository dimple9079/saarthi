import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.deps import require_student
from app.main import app
from app.models import (
    Availability,
    Chapter,
    ContentStatus,
    DiagnosticEvent,
    PracticeAnswer,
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


class DiagnosticLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            u_a = User(email="life.a@example.com", password_hash="x", display_name="Student A", role=Role.student, class_level=11)
            u_b = User(email="life.b@example.com", password_hash="x", display_name="Student B", role=Role.student, class_level=11)
            subj = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([u_a, u_b, subj])
            db.flush()
            ch = Chapter(
                subject_id=subj.id, class_level=11, number=2, slug="motion",
                title="Motion in a Straight Line", availability=Availability.available,
            )
            db.add(ch)
            db.flush()
            t_ok = Topic(chapter_id=ch.id, order=1, slug="pos-disp", title="Position and displacement", availability=Availability.available)
            t_other = Topic(chapter_id=ch.id, order=2, slug="velocity", title="Velocity", availability=Availability.available)
            t_draft = Topic(chapter_id=ch.id, order=3, slug="draft-life", title="Draft topic", availability=Availability.coming_soon)
            db.add_all([t_ok, t_other, t_draft])
            db.flush()
            for t in (t_ok, t_other):
                db.add(TopicContent(
                    topic_id=t.id, language="en", version=1, status=ContentStatus.approved,
                    authored_by="Test",
                    sources=[{"title": "NCERT", "publisher": "NCERT", "url": "https://ncert.nic.in"}],
                    body={"summary": "Approved.", "sections": []},
                ))
            q_ok = Question(
                topic_id=t_ok.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="life-q1", order=1, status=ContentStatus.approved,
                prompt="Can displacement be negative?",
                options=[{"id": "a", "text": "Yes"}, {"id": "b", "text": "No"}],
                correct_option="a", explanation="Yes.",
            )
            q_other = Question(
                topic_id=t_other.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="life-q-other", order=1, status=ContentStatus.approved,
                prompt="Is velocity a vector?",
                options=[{"id": "a", "text": "Yes"}, {"id": "b", "text": "No"}],
                correct_option="a", explanation="Yes.",
            )
            q_draft = Question(
                topic_id=t_ok.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="life-q-draft", order=2, status=ContentStatus.review,
                prompt="Draft question?",
                options=[{"id": "a", "text": "Yes"}, {"id": "b", "text": "No"}],
                correct_option="a", explanation="Draft.",
            )
            db.add_all([q_ok, q_other, q_draft])
            db.flush()

            # Give u_a repeated practice mistakes + 2 incorrect STEM attempts -> suspected conceptual_misunderstanding
            for i in range(2):
                db.add(PracticeAnswer(user_id=u_a.id, question_id=q_ok.id, topic_id=t_ok.id, response="b", is_correct=False, request_key=f"la-p-{i}"))
                db.add(StemInteraction(
                    user_id=u_a.id, topic_id=t_ok.id, subject="physics", problem_type="kinematics",
                    params={}, answer="10 m/s", spoken_summary="v=10", steps=[],
                    event_type="attempted", student_attempt="99", is_correct=False, request_key=f"la-s-{i}",
                ))
            db.commit()

            self.u_a_id = u_a.id
            self.u_b_id = u_b.id
            self.t_ok_id = t_ok.id
            self.t_other_id = t_other.id
            self.t_draft_id = t_draft.id
            self.q_ok_id = q_ok.id
            self.q_other_id = q_other.id
            self.q_draft_id = q_draft.id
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

    def test_full_suspected_to_confirmed_lifecycle_and_reload_overlay(self):
        # Initially suspected
        r0 = self.client.get(f"/api/ai-teacher/diagnose/{self.t_ok_id}")
        self.assertEqual(r0.status_code, 200)
        d0 = r0.json()
        self.assertEqual(d0[0]["category"], "conceptual_misunderstanding")
        self.assertEqual(d0[0]["status"], "suspected")

        # 1st wrong diagnostic attempt -> diagnostic_pending (NOT confirmed yet)
        r1 = self.client.post(
            "/api/ai-teacher/diagnose/evaluate",
            json={
                "topic_id": self.t_ok_id,
                "category": "conceptual_misunderstanding",
                "question_id": self.q_ok_id,
                "response": "b",
            },
            headers={"Idempotency-Key": "diag-wrong-1"},
        )
        self.assertEqual(r1.status_code, 200)
        self.assertFalse(r1.json()["is_correct"])
        self.assertEqual(r1.json()["previous_status"], "suspected")
        self.assertEqual(r1.json()["new_status"], "diagnostic_pending")
        self.assertFalse(r1.json()["duplicate"])

        # Duplicate retry with same key -> duplicate=True, status unchanged, no extra row
        r_dup = self.client.post(
            "/api/ai-teacher/diagnose/evaluate",
            json={
                "topic_id": self.t_ok_id,
                "category": "conceptual_misunderstanding",
                "question_id": self.q_ok_id,
                "response": "b",
            },
            headers={"Idempotency-Key": "diag-wrong-1"},
        )
        self.assertEqual(r_dup.status_code, 200)
        self.assertTrue(r_dup.json()["duplicate"])
        self.assertEqual(r_dup.json()["new_status"], "diagnostic_pending")
        self.assertEqual(r_dup.json()["id"], r1.json()["id"])

        # 2nd wrong diagnostic attempt -> confirmed
        r2 = self.client.post(
            "/api/ai-teacher/diagnose/evaluate",
            json={
                "topic_id": self.t_ok_id,
                "category": "conceptual_misunderstanding",
                "question_id": self.q_ok_id,
                "response": "b",
                "request_key": "diag-wrong-2",
            },
        )
        self.assertEqual(r2.status_code, 200)
        self.assertFalse(r2.json()["is_correct"])
        self.assertEqual(r2.json()["previous_status"], "diagnostic_pending")
        self.assertEqual(r2.json()["new_status"], "confirmed")

        # Reload diagnose + profile overlays persisted status & event count
        rd = self.client.get(f"/api/ai-teacher/diagnose/{self.t_ok_id}")
        self.assertEqual(rd.status_code, 200)
        self.assertEqual(rd.json()[0]["status"], "confirmed")
        self.assertIn("diagnostic_events=2", rd.json()[0]["evidence_refs"])

        rp = self.client.get(f"/api/ai-teacher/profile/{self.t_ok_id}")
        self.assertEqual(rp.status_code, 200)
        self.assertEqual(rp.json()["diagnoses"][0]["status"], "confirmed")

        rh = self.client.get(f"/api/ai-teacher/diagnose/{self.t_ok_id}/history")
        self.assertEqual(rh.status_code, 200)
        self.assertEqual(len(rh.json()), 2)

    def test_correct_answer_rejects_diagnosis(self):
        r = self.client.post(
            "/api/ai-teacher/diagnose/evaluate",
            json={
                "topic_id": self.t_ok_id,
                "category": "conceptual_misunderstanding",
                "question_id": self.q_ok_id,
                "response": "a",
                "request_key": "diag-right-1",
            },
        )
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()["is_correct"])
        self.assertEqual(r.json()["new_status"], "rejected")

        rd = self.client.get(f"/api/ai-teacher/diagnose/{self.t_ok_id}")
        self.assertEqual(rd.json()[0]["status"], "rejected")

    def test_challenge_sets_inconclusive_and_preserves_original_evidence(self):
        # First record a confirmed-track wrong attempt
        self.client.post(
            "/api/ai-teacher/diagnose/evaluate",
            json={
                "topic_id": self.t_ok_id,
                "category": "conceptual_misunderstanding",
                "question_id": self.q_ok_id,
                "response": "b",
                "request_key": "ch-wrong-1",
            },
        )
        # Student challenges the diagnosis
        rc = self.client.post(
            "/api/ai-teacher/diagnose/challenge",
            json={
                "topic_id": self.t_ok_id,
                "category": "conceptual_misunderstanding",
                "reason": "I misread the sign convention option.",
                "request_key": "ch-req-1",
            },
        )
        self.assertEqual(rc.status_code, 200)
        self.assertEqual(rc.json()["event_kind"], "challenge")
        self.assertIsNone(rc.json()["is_correct"])
        self.assertEqual(rc.json()["previous_status"], "diagnostic_pending")
        self.assertEqual(rc.json()["new_status"], "inconclusive")

        # Duplicate challenge returns duplicate=True
        rc_dup = self.client.post(
            "/api/ai-teacher/diagnose/challenge",
            json={
                "topic_id": self.t_ok_id,
                "category": "conceptual_misunderstanding",
                "reason": "Retry",
                "request_key": "ch-req-1",
            },
        )
        self.assertTrue(rc_dup.json()["duplicate"])

        # Both original attempt and challenge remain persisted
        with Session(self.engine) as db:
            rows = list(db.scalars(select(DiagnosticEvent).order_by(DiagnosticEvent.id.asc())).all())
            self.assertEqual([r.event_kind for r in rows], ["attempt", "challenge"])
            self.assertEqual(rows[0].is_correct, False)

        rd = self.client.get(f"/api/ai-teacher/diagnose/{self.t_ok_id}")
        self.assertEqual(rd.json()[0]["status"], "inconclusive")
        self.assertIn("diagnostic_events=2", rd.json()[0]["evidence_refs"])

    def test_cross_student_isolation_and_content_guards(self):
        self.client.post(
            "/api/ai-teacher/diagnose/evaluate",
            json={
                "topic_id": self.t_ok_id,
                "category": "conceptual_misunderstanding",
                "question_id": self.q_ok_id,
                "response": "b",
                "request_key": "iso-1",
            },
        )
        # Switch to Student B
        self.active_user_id = self.u_b_id
        rh_b = self.client.get(f"/api/ai-teacher/diagnose/{self.t_ok_id}/history")
        self.assertEqual(rh_b.status_code, 200)
        self.assertEqual(rh_b.json(), [])
        rd_b = self.client.get(f"/api/ai-teacher/diagnose/{self.t_ok_id}")
        self.assertEqual(rd_b.json(), [])

        # Unapproved topic -> 404
        self.assertEqual(self.client.get(f"/api/ai-teacher/diagnose/{self.t_draft_id}/history").status_code, 404)
        self.assertEqual(
            self.client.post(
                "/api/ai-teacher/diagnose/challenge",
                json={"topic_id": self.t_draft_id, "category": "conceptual_misunderstanding", "request_key": "d-1"},
            ).status_code,
            404,
        )

        # Unapproved question or wrong-topic question -> 404
        self.assertEqual(
            self.client.post(
                "/api/ai-teacher/diagnose/evaluate",
                json={
                    "topic_id": self.t_ok_id,
                    "category": "conceptual_misunderstanding",
                    "question_id": self.q_draft_id,
                    "response": "b",
                    "request_key": "q-d-1",
                },
            ).status_code,
            404,
        )
        self.assertEqual(
            self.client.post(
                "/api/ai-teacher/diagnose/evaluate",
                json={
                    "topic_id": self.t_ok_id,
                    "category": "conceptual_misunderstanding",
                    "question_id": self.q_other_id,
                    "response": "b",
                    "request_key": "q-o-1",
                },
            ).status_code,
            404,
        )

        # Missing idempotency key -> 422
        self.assertEqual(
            self.client.post(
                "/api/ai-teacher/diagnose/evaluate",
                json={
                    "topic_id": self.t_ok_id,
                    "category": "conceptual_misunderstanding",
                    "question_id": self.q_ok_id,
                    "response": "b",
                },
            ).status_code,
            422,
        )


if __name__ == "__main__":
    unittest.main()
