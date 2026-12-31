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


if __name__ == "__main__":
    unittest.main()
