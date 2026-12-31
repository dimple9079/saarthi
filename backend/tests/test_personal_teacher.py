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


if __name__ == "__main__":
    unittest.main()
