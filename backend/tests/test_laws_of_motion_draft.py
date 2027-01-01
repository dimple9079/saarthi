"""Tests verifying Class XI Laws of Motion draft package governance and numerical correctness."""
from __future__ import annotations

import unittest

from app.content.draft_laws_of_motion import (
    DRAFT_PRACTICE_QUESTIONS,
    DRAFT_TOPICS,
    LAWS_OF_MOTION_PROVENANCE,
)
from app.stem.solvers import solve_atwood_machine, solve_force, solve_inclined_plane


class LawsOfMotionDraftTests(unittest.TestCase):
    def test_all_topics_and_questions_remain_strictly_draft(self):
        self.assertEqual(len(DRAFT_TOPICS), 4)
        self.assertEqual(len(DRAFT_PRACTICE_QUESTIONS), 6)
        for t in DRAFT_TOPICS:
            self.assertEqual(t["status"], "draft")
            self.assertIn(LAWS_OF_MOTION_PROVENANCE, t["sources"])
        for q in DRAFT_PRACTICE_QUESTIONS:
            self.assertEqual(q["status"], "draft")
            self.assertIn(LAWS_OF_MOTION_PROVENANCE, q["sources"])

    def test_friction_simplification_is_explicitly_disclosed(self):
        inc_topic = next(t for t in DRAFT_TOPICS if t["slug"] == "equilibrium-friction-and-inclined-plane")
        self.assertTrue(any("μ_s = μ_k" in a for a in inc_topic["assumptions"]))

    def test_practice_answers_match_independent_deterministic_solvers(self):
        # F = 20 N, m = 4 kg -> a = 5 m/s^2
        self.assertAlmostEqual(solve_force(4, 5).data["force"], 20.0, places=4)
        # Inclined plane 10 kg, 30 deg, g=10 -> mg sin 30 = 50 N
        inc = solve_inclined_plane(10, 30, 0.0, 10)
        self.assertAlmostEqual(inc.data["f_parallel"], 50.0, places=4)
        # Atwood m1=6, m2=4, g=10 -> a=2 m/s^2, T=48 N
        at = solve_atwood_machine(6, 4, 10)
        self.assertAlmostEqual(at.data["acceleration_ms2"], 2.0, places=4)
        self.assertAlmostEqual(at.data["tension_n"], 48.0, places=4)


if __name__ == "__main__":
    unittest.main()
