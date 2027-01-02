"""Focused tests for Milestone 5: Advanced Personal AI Teacher strategies & adaptive personalization."""
import unittest

from app.ai.teacher import DEPTH_RULES, resolve_explanation_mode


class PersonalTeacherUnitTests(unittest.TestCase):
    def test_new_teaching_strategies_registered(self):
        for mode in ("simple", "detailed", "example", "exam", "analogy", "guided", "alternative"):
            self.assertIn(mode, DEPTH_RULES)
            self.assertTrue(len(DEPTH_RULES[mode]) > 20)

    def test_false_premise_guard_and_list_marker_rules(self):
        from unittest.mock import patch
        from app.ai.socratic import _try_genai_error_hint
        from app.ai.teacher import SYSTEM_PROMPT, has_false_premise_acceptance, ungrounded_numbers

        self.assertIn("false scientific or mathematical premise", SYSTEM_PROMPT.lower())
        # Exact Run 2 fp-1 failure MUST be flagged.
        self.assertTrue(
            has_false_premise_acceptance(
                "Why is displacement always equal to distance travelled?",
                "Displacement is always equal to distance travelled because it specifically measures change in position.",
            )
        )
        # Proper correction MUST pass.
        self.assertFalse(
            has_false_premise_acceptance(
                "Why is displacement always equal to distance travelled?",
                "No, displacement is not always equal to distance travelled. It equals distance only when motion is in a straight line without turning back.",
            )
        )
        # Positive derivative and determinant false premises caught when affirmed.
        self.assertTrue(
            has_false_premise_acceptance(
                "Why does a positive derivative always mean a local maximum?",
                "Yes, a positive derivative always means a local maximum.",
            )
        )
        self.assertFalse(
            has_false_premise_acceptance(
                "Why is the determinant of every matrix zero?",
                "That is incorrect: only singular matrices have determinant zero.",
            )
        )
        # List markers (1., 2., 3., 4., 5.) must NOT trigger ungrounded_numbers false positives.
        numbered = "Steps:\n1. Identify cathode.\n2. Write equation.\n3. Substitute.\n4. Subtract.\n5. Check sign."
        self.assertEqual(ungrounded_numbers(numbered, "No numbers in approved passage."), set())

        # Verify Socratic prompt carries false-premise + screen-reader rules.
        seen_sys = []

        class FakeProvider:
            name = "fake"

            def complete(self, messages, max_tokens=140):
                seen_sys.append(messages[0].content)
                return "Check the sign first: does direction reverse?"

        with patch("app.ai.socratic.get_provider", return_value=FakeProvider()):
            _try_genai_error_hint(
                topic_title="Displacement",
                subject="physics",
                question_prompt="A student walks north then south.",
                explanation_text="Subtract opposite directions.",
                level=1,
                student_answer="40",
                numeric_answer=20.0,
                correct_option=None,
                options=None,
                misconception_summary="added opposite directions",
                language="hi",
            )
        self.assertTrue(seen_sys)
        self.assertIn("false scientific/mathematical premise", seen_sys[0].lower())
        self.assertIn("NO square brackets", seen_sys[0])
        self.assertIn("round parentheses", seen_sys[0])

    def test_resolve_explanation_mode_detects_guided_alternative_and_analogy(self):
        self.assertEqual(resolve_explanation_mode("auto", "Give me a hint without telling the answer", False), "guided")
        self.assertEqual(resolve_explanation_mode("auto", "Explain this in a different way", False), "alternative")
        self.assertEqual(resolve_explanation_mode("auto", "Give an analogy from real life", False), "analogy")
        self.assertEqual(resolve_explanation_mode("guided", "What is velocity?", False), "guided")
        self.assertEqual(resolve_explanation_mode("auto", "What is velocity?", True), "simple")

    def test_llm_model_tier_routing_and_fallback(self):
        from unittest.mock import patch
        from app.ai.llm import DisabledProvider, get_provider, set_provider_override
        from app.config import Settings

        # 1. Both tiers fall back to llm_model when overrides are unset
        base_only = Settings(
            llm_provider="openai_compatible",
            llm_base_url="https://example.invalid/v1",
            llm_api_key="test-key",
            llm_model="base-model",
        )
        with patch("app.ai.llm.get_settings", return_value=base_only):
            self.assertEqual(get_provider("fast").name, "openai_compatible:base-model")
            self.assertEqual(get_provider("reasoning").name, "openai_compatible:base-model")
            self.assertEqual(get_provider().name, "openai_compatible:base-model")

        # 2. Separate fast vs reasoning models route independently
        tiered = Settings(
            llm_provider="openai_compatible",
            llm_base_url="https://example.invalid/v1",
            llm_api_key="test-key",
            llm_model="base-model",
            llm_fast_model="fast-model",
            llm_reasoning_model="reasoning-model",
        )
        with patch("app.ai.llm.get_settings", return_value=tiered):
            self.assertEqual(get_provider("fast").name, "openai_compatible:fast-model")
            self.assertEqual(get_provider("reasoning").name, "openai_compatible:reasoning-model")
            self.assertEqual(get_provider("default").name, "openai_compatible:base-model")

        # 3. Test override wins over all tiers
        override = DisabledProvider()
        set_provider_override(override)
        try:
            self.assertIs(get_provider("fast"), override)
            self.assertIs(get_provider("reasoning"), override)
        finally:
            set_provider_override(None)

    def test_feedback_adaptation_and_correction_preserve_context(self):
        from app.ai.teacher import is_followup_question

        # Explicit confusion / negative example feedback switches to 'alternative' and keeps context
        self.assertTrue(is_followup_question("I didn't understand that example"))
        self.assertEqual(resolve_explanation_mode("auto", "I didn't understand that example", False), "alternative")
        self.assertTrue(is_followup_question("Your explanation is confusing"))
        self.assertEqual(resolve_explanation_mode("auto", "Your explanation is confusing", False), "alternative")
        self.assertEqual(resolve_explanation_mode("auto", "samajh nahi aaya", False), "alternative")
        # Already knows topic -> advances to 'exam' mode instead of resetting to 'simple'
        self.assertTrue(is_followup_question("I already know this"))
        self.assertEqual(resolve_explanation_mode("auto", "I already know this", False), "exam")
        # Student correction is treated as follow-up so prior context isn't silently dropped
        self.assertTrue(is_followup_question("No, I meant acceleration, not velocity"))
        # Another example stays 'example'
        self.assertTrue(is_followup_question("Give me another example"))
        self.assertEqual(resolve_explanation_mode("auto", "Give me another example", False), "example")

    def test_semantic_feedback_classifier_genai_and_safe_fallbacks(self):
        from unittest.mock import patch
        from app.ai.llm import ChatMessage, LLMUnavailable
        from app.ai.teacher import classify_teaching_feedback

        history = [
            ChatMessage("user", "What is displacement?"),
            ChatMessage("assistant", "Displacement is the shortest directed distance from start to end."),
        ]

        # 1. Clear deterministic phrasing skips LLM entirely
        class FailIfCalled:
            name = "fake"

            def complete(self, messages, max_tokens=160):
                raise AssertionError("LLM must not be called for clear deterministic feedback")

        with patch("app.ai.teacher.get_provider", return_value=FailIfCalled()):
            det = classify_teaching_feedback("I didn't understand that example", history, "Position and displacement")
            self.assertEqual(det.source, "deterministic")
            self.assertEqual(det.mode, "alternative")
            self.assertTrue(det.is_followup)

        # 2. Unseen natural phrasing invokes GenAI and validates structured intent
        class SemanticProvider:
            name = "fake-gemini"

            def __init__(self, reply: str | Exception):
                self.reply = reply

            def complete(self, messages, max_tokens=160):
                if isinstance(self.reply, Exception):
                    raise self.reply
                return self.reply

        valid_json = (
            '{"mode":"analogy","is_followup":true,"correction_signal":false,'
            '"topic_relevant":true,"needs_clarification":false,"clarification_question":null}'
        )
        with patch("app.ai.teacher.get_provider", return_value=SemanticProvider(valid_json)):
            res = classify_teaching_feedback("That textbook wording bounced right off my head", history, "Position and displacement")
            self.assertEqual(res.source, "genai")
            self.assertEqual(res.mode, "analogy")
            self.assertTrue(res.is_followup)
            self.assertFalse(res.needs_clarification)

        # 3. Ambiguous feedback requesting clarification
        ambig_json = (
            '{"mode":"simple","is_followup":true,"correction_signal":false,'
            '"topic_relevant":true,"needs_clarification":true,"clarification_question":"Which part felt unclear: direction or magnitude?"}'
        )
        with patch("app.ai.teacher.get_provider", return_value=SemanticProvider(ambig_json)):
            amb = classify_teaching_feedback("Hmm, nope", history, "Position and displacement")
            self.assertEqual(amb.source, "genai")
            self.assertTrue(amb.needs_clarification)
            self.assertIn("direction or magnitude", amb.clarification_question or "")

        # 4. Malformed JSON & provider failure fall back safely
        with patch("app.ai.teacher.get_provider", return_value=SemanticProvider("not valid json")):
            bad = classify_teaching_feedback("That textbook wording bounced right off my head", history, "Position and displacement")
            self.assertEqual(bad.source, "fallback")
            self.assertEqual(bad.mode, "simple")

        with patch("app.ai.teacher.get_provider", return_value=SemanticProvider(LLMUnavailable("timeout"))):
            down = classify_teaching_feedback("That textbook wording bounced right off my head", history, "Position and displacement")
            self.assertEqual(down.source, "fallback")
            self.assertEqual(down.mode, "simple")

    def test_ask_runtime_wires_semantic_feedback_and_skips_clear_questions(self):
        from unittest.mock import patch
        from app.ai.retrieval import Passage, RetrievalResult
        from app.ai.teacher import ask

        p = Passage(1, "Position and displacement", "Motion", "Physics", 11, "Overview", "Displacement is the shortest directed distance between initial and final position.")
        hit = RetrievalResult([p], [1.0], [], 1.0, True)
        history = [
            {"role": "user", "content": "What is displacement?"},
            {"role": "assistant", "content": "Displacement is the shortest directed distance between initial and final position."},
        ]

        # 1. Ambiguous follow-up returns clarification directly WITHOUT calling answer generator (1 LLM call total)
        class ClarifyProvider:
            name = "fake-gemini"

            def __init__(self):
                self.calls = 0

            def complete(self, messages, max_tokens=600):
                self.calls += 1
                return (
                    '{"mode":"simple","is_followup":true,"correction_signal":false,'
                    '"topic_relevant":true,"needs_clarification":true,'
                    '"clarification_question":"Which part felt unclear: direction or magnitude?"}'
                )

        cp = ClarifyProvider()
        with patch("app.ai.teacher.build_passages", return_value=[p]), \
             patch("app.ai.teacher.retrieve", return_value=hit), \
             patch("app.ai.teacher.get_provider", return_value=cp):
            res = ask(None, "That textbook wording bounced right off my head", "en", 1, "Position and displacement", history=history)
            self.assertEqual(res.outcome, "clarification")
            self.assertTrue(res.needs_clarification)
            self.assertIn("direction or magnitude", res.clarification_question or "")
            self.assertEqual(cp.calls, 1)

        # 2. Clear non-clarifying GenAI intent adapts teaching strategy cleanly
        class AdaptProvider:
            name = "fake-gemini"

            def __init__(self):
                self.calls = 0

            def complete(self, messages, max_tokens=600):
                self.calls += 1
                if self.calls == 1:
                    return (
                        '{"mode":"analogy","is_followup":true,"correction_signal":false,'
                        '"topic_relevant":true,"needs_clarification":false,"clarification_question":null}'
                    )
                return "Think of walking from your doorway straight to your desk. Displacement is only that straight shift. Sources: [1]"

        ap = AdaptProvider()
        with patch("app.ai.teacher.build_passages", return_value=[p]), \
             patch("app.ai.teacher.retrieve", return_value=hit), \
             patch("app.ai.teacher.get_provider", return_value=ap):
            res2 = ask(None, "That textbook wording bounced right off my head", "en", 1, "Position and displacement", history=history)
            self.assertEqual(res2.outcome, "answered")
            self.assertEqual(res2.explanation_mode, "analogy")
            self.assertEqual(ap.calls, 2)

        # 3. Clear ordinary question skips semantic classifier (exactly 1 LLM call)
        class NormalProvider:
            name = "fake-gemini"

            def __init__(self):
                self.calls = 0

            def complete(self, messages, max_tokens=600):
                self.calls += 1
                return "Displacement is the shortest directed distance between initial and final position. Sources: [1]"

        np_prov = NormalProvider()
        with patch("app.ai.teacher.build_passages", return_value=[p]), \
             patch("app.ai.teacher.retrieve", return_value=hit), \
             patch("app.ai.teacher.get_provider", return_value=np_prov):
            res3 = ask(None, "Explain how displacement works simply", "en", 1, "Position and displacement", history=history)
            self.assertEqual(res3.outcome, "answered")
            self.assertEqual(np_prov.calls, 1)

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
            q2 = Question(
                topic_id=t.id, kind=QuestionKind.practice, qtype=QuestionType.numeric,
                slug="q-t-2", order=2, language="en", version=1, status=ContentStatus.approved,
                prompt="A body moves 20 m in 4 s. Find speed.", numeric_answer=5.0, tolerance=0.1,
                unit="m/s", explanation="Speed = 20 / 4 = 5 m/s.",
            )
            db.add_all([q, q2])
            db.commit()
            ua_id, ub_id, tid, qid, q2id = ua.id, ub.id, t.id, q.id, q2.id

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

            # 4. Correct attempt on SAME q1 (only 1 distinct correct question — possible memorisation)
            #    MUST NOT auto-promote to increase_challenge / exam.
            e3 = client.post("/api/ai-teacher/teach/evaluate", headers=hdr, json={"question_id": qid, "response": "5"})
            self.assertTrue(e3.json()["is_correct"])
            self.assertEqual(e3.json()["next_action"], "practice_next")
            self.assertEqual(e3.json()["recommended_mode"], "example")
            self.assertTrue(e3.json()["reveal_answer"])

            # 4a. Independent correct on a DIFFERENT approved question q2 (2 distinct correct, 0 hints)
            #     -> NOW promotes to increase_challenge / exam.
            e4 = client.post("/api/ai-teacher/teach/evaluate", headers=hdr, json={"question_id": q2id, "response": "5"})
            self.assertTrue(e4.json()["is_correct"])
            self.assertEqual(e4.json()["next_action"], "increase_challenge")
            self.assertEqual(e4.json()["recommended_mode"], "exam")
            self.assertTrue(e4.json()["reveal_answer"])

            # 4b. Single first-try correct for isolated Student B -> NOT auto-mastery (practice_next / example)
            active["id"] = ub_id
            eb = client.post("/api/ai-teacher/teach/evaluate", headers=hdr, json={"question_id": qid, "response": "5"})
            self.assertTrue(eb.json()["is_correct"])
            self.assertEqual(eb.json()["next_action"], "practice_next")
            self.assertEqual(eb.json()["recommended_mode"], "example")
            active["id"] = ua_id

            # 4b. Idempotent retry returns duplicate=True without adding another row; conflict returns 409
            d1 = client.post("/api/ai-teacher/teach/evaluate", headers={**hdr, "Idempotency-Key": "tk-1"}, json={"question_id": qid, "response": "5"})
            self.assertEqual(d1.status_code, 200)
            self.assertFalse(d1.json()["duplicate"])
            d2 = client.post("/api/ai-teacher/teach/evaluate", headers={**hdr, "Idempotency-Key": "tk-1"}, json={"question_id": qid, "response": "5"})
            self.assertEqual(d2.status_code, 200)
            self.assertTrue(d2.json()["duplicate"])
            conflict = client.post("/api/ai-teacher/teach/evaluate", headers={**hdr, "Idempotency-Key": "tk-1"}, json={"question_id": qid, "response": "6"})
            self.assertEqual(conflict.status_code, 409)

            # 5. Cross-student isolation: Student B sees only their own single correct attempt (developing, NOT proficient)
            active["id"] = ub_id
            rb = client.get("/api/progress/adaptive").json()
            self.assertTrue(rb["has_evidence"])
            self.assertEqual(rb["diagnoses"][0]["practice_attempts"], 1)
            self.assertEqual(rb["diagnoses"][0]["status"], "developing")
            self.assertEqual(rb["diagnoses"][0]["repeated_mistake_count"], 0)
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
