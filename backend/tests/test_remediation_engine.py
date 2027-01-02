"""Focused tests for the closed-loop Adaptive Learning & Remediation Engine."""
import unittest
from datetime import UTC, datetime

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.ai.tools import execute_tool
from app.db import Base, get_db
from app.deps import require_student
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
    Subject,
    Topic,
    TopicContent,
    TopicProgress,
    User,
)
from app.routers.progress import router as progress_router


class RemediationEngineTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            subj = Subject(slug="physics", name="Physics", name_hi="भौतिक विज्ञान", sort_order=1)
            db.add(subj)
            db.flush()
            ch = Chapter(
                subject_id=subj.id, class_level=11, number=2,
                slug="motion", title="Motion in a Straight Line",
                availability=Availability.available,
            )
            db.add(ch)
            db.flush()
            t_ok = Topic(chapter_id=ch.id, order=1, slug="accel", title="Acceleration", availability=Availability.available)
            t_draft = Topic(chapter_id=ch.id, order=2, slug="draft-t", title="Draft Topic", availability=Availability.under_development)
            db.add_all([t_ok, t_draft])
            db.flush()
            db.add(TopicContent(
                topic_id=t_ok.id, language="en", version=1, status=ContentStatus.approved,
                authored_by="Test", sources=[{"title": "NCERT"}],
                body={"summary": "Acceleration is rate of change of velocity.", "sections": []},
            ))
            q_easy = Question(
                topic_id=t_ok.id, kind=QuestionKind.practice, qtype=QuestionType.numeric,
                slug="q-easy", order=1, language="en", version=1, status=ContentStatus.approved,
                prompt="Easy: 20 N on 4 kg?", numeric_answer=5.0, tolerance=0.01, unit="m/s²",
                explanation="20 / 4 = 5 m/s².", difficulty="easy",
            )
            q_med = Question(
                topic_id=t_ok.id, kind=QuestionKind.practice, qtype=QuestionType.numeric,
                slug="q-med", order=2, language="en", version=1, status=ContentStatus.approved,
                prompt="Medium: v from 0 to 10 in 2 s?", numeric_answer=5.0, tolerance=0.01, unit="m/s²",
                explanation="10 / 2 = 5 m/s².", difficulty="medium",
            )
            q_hard = Question(
                topic_id=t_ok.id, kind=QuestionKind.practice, qtype=QuestionType.numeric,
                slug="q-hard", order=3, language="en", version=1, status=ContentStatus.approved,
                prompt="Hard: two-stage deceleration?", numeric_answer=2.0, tolerance=0.01, unit="m/s²",
                explanation="Multi-step.", difficulty="hard",
            )
            u1 = User(email="s1@saarthi.app", password_hash="x", display_name="Student 1", role=Role.student, class_level=11)
            u2 = User(email="s2@saarthi.app", password_hash="x", display_name="Student 2", role=Role.student, class_level=11)
            db.add_all([q_easy, q_med, q_hard, u1, u2])
            db.commit()
            self.t_ok_id = t_ok.id
            self.t_draft_id = t_draft.id
            self.q_easy_id = q_easy.id
            self.q_med_id = q_med.id
            self.q_hard_id = q_hard.id
            self.u1_id = u1.id
            self.u2_id = u2.id

        self.active_user_id = self.u1_id
        app = FastAPI()
        app.include_router(progress_router)

        def override_db():
            with Session(self.engine) as db:
                yield db

        def override_student():
            with Session(self.engine) as db:
                return db.get(User, self.active_user_id)

        app.dependency_overrides[get_db] = override_db
        app.dependency_overrides[require_student] = override_student
        self.client = TestClient(app)

    def tearDown(self):
        self.engine.dispose()

    def test_baseline_plan_no_answer_leak_and_unapproved_blocked(self):
        # Unapproved topic returns 404
        self.assertEqual(self.client.get(f"/api/progress/topics/{self.t_draft_id}/remediation").status_code, 404)

        r = self.client.get(f"/api/progress/topics/{self.t_ok_id}/remediation")
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertEqual(body["action"], "gather_baseline")
        self.assertEqual(body["target_difficulty"], "easy")
        self.assertFalse(body["independent_mastery_proven"])
        self.assertIsNotNone(body["next_question"])
        self.assertEqual(body["next_question"]["question_id"], self.q_easy_id)
        self.assertTrue(body["next_question"]["is_fresh_non_overlapping"])
        # Zero answer-key leakage
        nq = body["next_question"]
        self.assertNotIn("numeric_answer", nq)
        self.assertNotIn("correct_option", nq)
        self.assertNotIn("explanation", nq)

    def test_confirmed_misconception_triggers_remediation_and_avoids_seen_question(self):
        now = datetime.now(UTC)
        with Session(self.engine) as db:
            db.add(PracticeAnswer(
                user_id=self.u1_id, topic_id=self.t_ok_id, question_id=self.q_easy_id,
                response="80", is_correct=False,
            ))
            db.add(DiagnosticEvent(
                user_id=self.u1_id, topic_id=self.t_ok_id, category="formula_selection_error",
                event_kind="attempt", previous_status="suspected", new_status="confirmed",
                request_key="diag-1", response="80", is_correct=False,
            ))
            db.commit()

        r = self.client.get(f"/api/progress/topics/{self.t_ok_id}/remediation")
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertEqual(body["action"], "remediate_misconception")
        self.assertEqual(body["target_difficulty"], "easy")
        self.assertEqual(body["active_misconception_category"], "formula_selection_error")
        self.assertEqual(body["active_misconception_status"], "confirmed")
        # Must pick a FRESH question, not q_easy which was already answered
        self.assertNotEqual(body["next_question"]["question_id"], self.q_easy_id)
        self.assertTrue(body["next_question"]["is_fresh_non_overlapping"])

        # Student 2 MUST remain isolated (no Student 1 misconception leakage)
        self.active_user_id = self.u2_id
        r2 = self.client.get(f"/api/progress/topics/{self.t_ok_id}/remediation").json()
        self.assertEqual(r2["action"], "gather_baseline")
        self.assertIsNone(r2["active_misconception_category"])
        self.assertEqual(r2["next_question"]["question_id"], self.q_easy_id)

    def test_hint_assisted_answers_never_promote_to_step_up_challenge(self):
        now = datetime.now(UTC)
        with Session(self.engine) as db:
            db.add(TopicProgress(user_id=self.u1_id, topic_id=self.t_ok_id, hints_used=3, last_opened_at=now))
            for qid in (self.q_easy_id, self.q_med_id):
                db.add(PracticeAnswer(
                    user_id=self.u1_id, topic_id=self.t_ok_id, question_id=qid,
                    response="5", is_correct=True,
                ))
            db.commit()

        body = self.client.get(f"/api/progress/topics/{self.t_ok_id}/remediation").json()
        self.assertNotEqual(body["action"], "step_up_challenge")
        self.assertIn(body["action"], ("guided_practice", "independent_retest"))
        self.assertEqual(body["next_question"]["question_id"], self.q_hard_id)

    def test_central_agent_remediation_plan_tool(self):
        with Session(self.engine) as db:
            user = db.get(User, self.u1_id)
            out = execute_tool(db, user, "remediation_plan", {"topic_id": self.t_ok_id})
            self.assertEqual(out["topic_id"], self.t_ok_id)
            self.assertEqual(out["action"], "gather_baseline")
            self.assertEqual(out["available_fresh_count"], 3)

    def test_unclassified_fallback_and_draft_question_never_selected(self):
        with Session(self.engine) as db:
            # Remove approved questions on a new approved topic and add only a draft question.
            ch = db.query(Chapter).first()
            t_empty = Topic(chapter_id=ch.id, order=9, slug="empty-bank", title="Empty Bank", availability=Availability.available)
            db.add(t_empty)
            db.flush()
            db.add(TopicContent(
                topic_id=t_empty.id, language="en", version=1, status=ContentStatus.approved,
                authored_by="Test", sources=[{"title": "NCERT"}],
                body={"summary": "Approved lesson without approved questions.", "sections": []},
            ))
            db.add(Question(
                topic_id=t_empty.id, kind=QuestionKind.practice, qtype=QuestionType.numeric,
                slug="q-draft-only", order=1, language="en", version=1, status=ContentStatus.draft,
                prompt="Draft easy question", numeric_answer=1.0, tolerance=0.01, unit="m",
                explanation="Draft.", difficulty="easy",
            ))
            t_unclass = Topic(chapter_id=ch.id, order=10, slug="unclass", title="Unclassified Bank", availability=Availability.available)
            db.add(t_unclass)
            db.flush()
            db.add(TopicContent(
                topic_id=t_unclass.id, language="en", version=1, status=ContentStatus.approved,
                authored_by="Test", sources=[{"title": "NCERT"}],
                body={"summary": "Approved lesson with unclassified question.", "sections": []},
            ))
            q_u = Question(
                topic_id=t_unclass.id, kind=QuestionKind.practice, qtype=QuestionType.numeric,
                slug="q-unclass", order=1, language="en", version=1, status=ContentStatus.approved,
                prompt="Unclassified approved question", numeric_answer=2.0, tolerance=0.01, unit="m",
                explanation="Approved.", difficulty=None,
            )
            db.add(q_u)
            db.commit()
            t_empty_id, t_unclass_id, q_u_id = t_empty.id, t_unclass.id, q_u.id

        # Draft question with matching difficulty MUST NOT be returned.
        body_empty = self.client.get(f"/api/progress/topics/{t_empty_id}/remediation").json()
        self.assertIsNone(body_empty["next_question"])
        self.assertEqual(body_empty["available_fresh_count"], 0)

        # Unclassified approved question IS used as fallback when no exact match exists.
        body_unclass = self.client.get(f"/api/progress/topics/{t_unclass_id}/remediation").json()
        self.assertIsNotNone(body_unclass["next_question"])
        self.assertEqual(body_unclass["next_question"]["question_id"], q_u_id)
        self.assertIsNone(body_unclass["next_question"]["difficulty"])

    def test_viewing_lesson_does_not_promote_mastery_and_reads_are_idempotent(self):
        now = datetime.now(UTC)
        with Session(self.engine) as db:
            db.add(TopicProgress(user_id=self.u1_id, topic_id=self.t_ok_id, hints_used=0, last_opened_at=now))
            db.commit()

        r1 = self.client.get(f"/api/progress/topics/{self.t_ok_id}/remediation").json()
        r2 = self.client.get(f"/api/progress/topics/{self.t_ok_id}/remediation").json()
        self.assertEqual(r1["action"], "gather_baseline")
        self.assertFalse(r1["independent_mastery_proven"])
        self.assertEqual(r1, r2)

    def test_repeated_mistakes_trigger_guided_practice_and_step_up_selects_hard(self):
        from app.models import AssessmentAttempt

        with Session(self.engine) as db:
            # Student 1: two wrong answers (repeated mistake) -> guided_practice (easy)
            for _ in range(2):
                db.add(PracticeAnswer(
                    user_id=self.u1_id, topic_id=self.t_ok_id, question_id=self.q_easy_id,
                    response="99", is_correct=False,
                ))
            # Student 2: practice-only correct answers -> independent_retest (medium), NOT step_up_challenge
            for qid, ans in ((self.q_easy_id, "5"), (self.q_med_id, "5")):
                db.add(PracticeAnswer(
                    user_id=self.u2_id, topic_id=self.t_ok_id, question_id=qid,
                    response=ans, is_correct=True,
                ))
            db.commit()

        b1 = self.client.get(f"/api/progress/topics/{self.t_ok_id}/remediation").json()
        self.assertEqual(b1["action"], "guided_practice")
        self.assertEqual(b1["target_difficulty"], "easy")
        self.assertNotEqual(b1["next_question"]["question_id"], self.q_easy_id)

        self.active_user_id = self.u2_id
        b2_practice_only = self.client.get(f"/api/progress/topics/{self.t_ok_id}/remediation").json()
        self.assertEqual(b2_practice_only["action"], "independent_retest")
        self.assertEqual(b2_practice_only["target_difficulty"], "medium")

        # After passing assessment (>=80%) independently with 0 hints and 0 repeated mistakes -> step_up_challenge (hard)
        with Session(self.engine) as db:
            db.add(AssessmentAttempt(
                user_id=self.u2_id, topic_id=self.t_ok_id,
                score=4, total=4, passed=True, answers={},
            ))
            db.commit()

        b2 = self.client.get(f"/api/progress/topics/{self.t_ok_id}/remediation").json()
        self.assertEqual(b2["action"], "step_up_challenge")
        self.assertEqual(b2["target_difficulty"], "hard")
        self.assertEqual(b2["next_question"]["question_id"], self.q_hard_id)


if __name__ == "__main__":
    unittest.main()
