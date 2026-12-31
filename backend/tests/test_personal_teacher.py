"""Focused tests for Milestone 5: Advanced Personal AI Teacher strategies & adaptive personalization."""
import unittest

from app.ai.teacher import DEPTH_RULES, resolve_explanation_mode


class PersonalTeacherUnitTests(unittest.TestCase):
    def test_new_teaching_strategies_registered(self):
        for mode in ("simple", "detailed", "example", "exam", "analogy", "guided", "alternative"):
            self.assertIn(mode, DEPTH_RULES)
            self.assertTrue(len(DEPTH_RULES[mode]) > 20)

    def test_resolve_explanation_mode_detects_guided_alternative_and_analogy(self):
        self.assertEqual(resolve_explanation_mode("auto", "Give me a hint without telling the answer", False), "guided")
        self.assertEqual(resolve_explanation_mode("auto", "Explain this in a different way", False), "alternative")
        self.assertEqual(resolve_explanation_mode("auto", "Give an analogy from real life", False), "analogy")
        self.assertEqual(resolve_explanation_mode("guided", "What is velocity?", False), "guided")
        self.assertEqual(resolve_explanation_mode("auto", "What is velocity?", True), "simple")

    def test_controlled_retry_regenerates_without_ungrounded_numbers(self):
        from unittest.mock import patch
        from app.ai.retrieval import Passage, RetrievalResult
        from app.ai.teacher import ask

        class FakeProvider:
            name = "fake"

            def __init__(self):
                self.calls = 0

            def complete(self, messages):
                self.calls += 1
                if self.calls == 1:
                    return "Walk 5 steps forward from your desk to understand displacement. Sources: [1]"
                return "Walk forward from your doorway to your desk to understand displacement. What changed about your position? Sources: [1]"

        fake = FakeProvider()
        p = Passage(1, "Position and displacement", "Motion", "Physics", 11, "Overview", "Position tells where an object is; displacement is change in position.")
        rr = RetrievalResult([p], [1.0], [], 1.0, True)
        with patch("app.ai.teacher.build_passages", return_value=[p]), \
             patch("app.ai.teacher.retrieve", return_value=rr), \
             patch("app.ai.teacher.get_provider", return_value=fake):
            out = ask(None, "Give me a hint for position and displacement", "en", 1, "Position and displacement", explanation_mode="guided")
        self.assertEqual(fake.calls, 2)
        self.assertEqual(out.outcome, "answered")
        self.assertEqual(out.explanation_mode, "guided")
        self.assertEqual(len(out.sources), 1)
        self.assertNotIn("5", out.answer or "")

    def test_exam_mode_retries_within_open_approved_topic_only(self):
        from unittest.mock import patch
        from app.ai.retrieval import Passage, RetrievalResult
        from app.ai.teacher import ask

        class FakeProvider:
            name = "fake"

            def complete(self, messages):
                return "Definition: position locates an object using an origin and sign convention. Sources: [1]"

        p = Passage(1, "Position and displacement", "Motion", "Physics", 11, "Overview", "Position locates an object using an origin and sign convention.")
        empty = RetrievalResult([], [], [], 0.0, False)
        hit = RetrievalResult([p], [1.0], [], 1.0, True)
        seen_queries = []

        def fake_retrieve(passages, query, topic_id=None):
            seen_queries.append((query, topic_id))
            return hit if query == "Position and displacement" and topic_id == 1 else empty

        with patch("app.ai.teacher.build_passages", return_value=[p]), \
             patch("app.ai.teacher.retrieve", side_effect=fake_retrieve), \
             patch("app.ai.teacher.get_provider", return_value=FakeProvider()):
            ok = ask(None, "How should I write this in a CBSE exam?", "en", 1, "Position and displacement", explanation_mode="exam")
            self.assertEqual(ok.outcome, "answered")
            self.assertEqual(ok.explanation_mode, "exam")
            self.assertEqual(seen_queries[-1], ("Position and displacement", 1))

            miss = ask(None, "How should I write quantum gravity in a CBSE exam?", "en", None, None, explanation_mode="exam")
            self.assertEqual(miss.outcome, "no_content")

    def test_interactive_teach_question_evaluate_and_adaptive_loop(self):
        from fastapi.testclient import TestClient
        from sqlalchemy import create_engine
        from sqlalchemy.orm import Session
        from sqlalchemy.pool import StaticPool
        from app.db import Base, get_db
        from app.deps import require_student
        from app.main import app
        from app.models import (
            Availability, Chapter, ContentStatus, Question, QuestionKind, QuestionType,
            Role, Subject, Topic, TopicContent, User,
        )

        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(engine)
        with Session(engine) as db:
            ua = User(email="ta@test.app", password_hash="x", display_name="A", role=Role.student, class_level=11)
            ub = User(email="tb@test.app", password_hash="x", display_name="B", role=Role.student, class_level=11)
            phy = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([ua, ub, phy])
            db.flush()
            ch = Chapter(subject_id=phy.id, class_level=11, number=2, slug="m", title="Motion", availability=Availability.available)
            db.add(ch)
            db.flush()
            t = Topic(chapter_id=ch.id, order=1, slug="pos", title="Position", availability=Availability.available)
            db.add(t)
            db.flush()
            db.add(TopicContent(
                topic_id=t.id, language="en", version=1, status=ContentStatus.approved,
                authored_by="Test", sources=[{"title": "NCERT", "publisher": "NCERT", "url": "https://ncert.nic.in"}],
                body={"summary": "Position", "sections": []},
            ))
            q = Question(
                topic_id=t.id, kind=QuestionKind.practice, qtype=QuestionType.numeric,
                slug="q-t-1", order=1, language="en", version=1, status=ContentStatus.approved,
                prompt="A body moves 10 m in 2 s. Find speed.", numeric_answer=5.0, tolerance=0.1,
                unit="m/s", explanation="Speed = 10 / 2 = 5 m/s.",
            )
            db.add(q)
            db.commit()
            ua_id, ub_id, tid, qid = ua.id, ub.id, t.id, q.id

        active = {"id": ua_id}
        app.dependency_overrides[get_db] = lambda: (yield from _yield_session(engine))
        app.dependency_overrides[require_student] = lambda: Session(engine).get(User, active["id"])
        client = TestClient(app)
        hdr = {"X-Requested-With": "saarthi"}
        try:
            # 1. Fetch diagnostic question
            dq = client.post("/api/ai-teacher/teach/question", headers=hdr, json={"topic_id": tid})
            self.assertEqual(dq.status_code, 200)
            self.assertEqual(dq.json()["question_id"], qid)

            # 2. First wrong attempt -> guided hint, final answer NOT revealed
            e1 = client.post("/api/ai-teacher/teach/evaluate", headers=hdr, json={"question_id": qid, "response": "9"})
            self.assertEqual(e1.status_code, 200)
            self.assertFalse(e1.json()["is_correct"])
            self.assertEqual(e1.json()["next_action"], "diagnose_and_hint")
            self.assertEqual(e1.json()["recommended_mode"], "guided")
            self.assertFalse(e1.json()["reveal_answer"])
            self.assertIsNone(e1.json()["correct_answer"])

            # 3. Second wrong attempt -> alternative explanation
            e2 = client.post("/api/ai-teacher/teach/evaluate", headers=hdr, json={"question_id": qid, "response": "8"})
            self.assertEqual(e2.json()["next_action"], "alternative_explanation")
            self.assertEqual(e2.json()["recommended_mode"], "alternative")

            # 4. Correct attempt -> increase_challenge
            e3 = client.post("/api/ai-teacher/teach/evaluate", headers=hdr, json={"question_id": qid, "response": "5"})
            self.assertTrue(e3.json()["is_correct"])
            self.assertEqual(e3.json()["next_action"], "increase_challenge")
            self.assertEqual(e3.json()["recommended_mode"], "exam")
            self.assertTrue(e3.json()["reveal_answer"])

            # 4b. Idempotent retry returns duplicate=True without adding another row; conflict returns 409
            d1 = client.post("/api/ai-teacher/teach/evaluate", headers={**hdr, "Idempotency-Key": "tk-1"}, json={"question_id": qid, "response": "5"})
            self.assertEqual(d1.status_code, 200)
            self.assertFalse(d1.json()["duplicate"])
            d2 = client.post("/api/ai-teacher/teach/evaluate", headers={**hdr, "Idempotency-Key": "tk-1"}, json={"question_id": qid, "response": "5"})
            self.assertEqual(d2.status_code, 200)
            self.assertTrue(d2.json()["duplicate"])
            conflict = client.post("/api/ai-teacher/teach/evaluate", headers={**hdr, "Idempotency-Key": "tk-1"}, json={"question_id": qid, "response": "6"})
            self.assertEqual(conflict.status_code, 409)

            # 5. Cross-student isolation
            active["id"] = ub_id
            rb = client.get("/api/progress/adaptive").json()
            self.assertFalse(rb["has_evidence"])
        finally:
            client.close()
            app.dependency_overrides.clear()
            engine.dispose()


def _yield_session(engine):
    from sqlalchemy.orm import Session
    with Session(engine) as db:
        yield db


if __name__ == "__main__":
    unittest.main()
