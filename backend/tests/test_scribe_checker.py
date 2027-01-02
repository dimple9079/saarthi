"""Tests for the neuro-symbolic Voice Stepwise Math Scribe Checker."""
from __future__ import annotations

import unittest

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.ai.llm import DisabledProvider, set_provider_override
from app.deps import get_current_user
from app.models import Role, User
from app.routers import stem
from app.stem.scribe_checker import ScribeCheckIn, check_derivation_steps


class ScribeCheckerTests(unittest.TestCase):
    def setUp(self):
        stem._scribe_hits.clear()
        set_provider_override(DisabledProvider())
        self.app = FastAPI()
        self.app.include_router(stem.router)
        self.authed = True
        self.user = User(id=99, email="scribe@saarthi.app", password_hash="x", display_name="Scribe", role=Role.student, class_level=11)

        def override_user():
            if not self.authed:
                raise HTTPException(401, "Not signed in.")
            return self.user

        self.app.dependency_overrides[get_current_user] = override_user
        self.client = TestClient(self.app)

    def tearDown(self):
        set_provider_override(None)

    def test_valid_linear_chain_and_both_sides_variables(self):
        out = check_derivation_steps(ScribeCheckIn(
            problem_statement="Solve 2x + 6 = 14",
            steps=["2x + 6 = 14", "2x = 8", "x = 4"],
            language="en",
        ))
        self.assertEqual(out.overall_status, "all_valid")
        self.assertIsNone(out.first_error_step)
        self.assertTrue(out.verified_deterministically)

        out2 = check_derivation_steps(ScribeCheckIn(
            steps=["3x - 4 = x + 6", "2x = 10", "x = 5"],
            language="en",
        ))
        self.assertEqual(out2.overall_status, "all_valid")
        self.assertTrue(out2.verified_deterministically)

    def test_sign_flip_pinpointed_without_spoilers(self):
        out = check_derivation_steps(ScribeCheckIn(
            steps=["2x + 6 = 14", "2x = 20", "x = 10"],
            language="en",
        ))
        self.assertEqual(out.overall_status, "error_found")
        self.assertEqual(out.first_error_step, 2)
        self.assertEqual(out.steps_audit[1].error_type, "sign_flip")
        self.assertNotIn("8", out.socratic_nudge)
        self.assertNotIn("4", out.socratic_nudge)
        self.assertTrue(out.verified_deterministically)

    def test_kinematics_and_ohms_law_substitution_slips(self):
        kin = check_derivation_steps(ScribeCheckIn(
            steps=["u = 0, a = 4, t = 5", "s = u*t + 0.5*a*t^2 = 40"],
            language="en",
        ))
        self.assertEqual(kin.overall_status, "error_found")
        self.assertEqual(kin.first_error_step, 2)
        self.assertEqual(kin.steps_audit[1].error_type, "arithmetic_slip")
        self.assertNotIn("50", kin.socratic_nudge)

        ohm = check_derivation_steps(ScribeCheckIn(
            steps=["V = 12, R = 4", "I = V/R = 48"],
            language="en",
        ))
        self.assertEqual(ohm.overall_status, "error_found")
        self.assertEqual(ohm.first_error_step, 2)
        self.assertNotIn("3", ohm.socratic_nudge)

    def test_out_of_scope_returns_honest_needs_review(self):
        out = check_derivation_steps(ScribeCheckIn(
            steps=["d/dx (sin x) = cos x"],
            language="en",
        ))
        self.assertEqual(out.overall_status, "needs_review")
        self.assertFalse(out.verified_deterministically)

    def test_hindi_screen_reader_formatting(self):
        out = check_derivation_steps(ScribeCheckIn(
            steps=["2x + 6 = 14", "2x = 20"],
            language="hi",
        ))
        self.assertEqual(out.first_error_step, 2)
        self.assertNotIn("[", out.socratic_nudge)
        self.assertNotIn("]", out.socratic_nudge)
        self.assertNotIn("**", out.socratic_nudge)
        self.assertNotIn("$", out.socratic_nudge)
        self.assertIn("(sign)", out.socratic_nudge)

    def test_auth_and_strict_schema_guards(self):
        self.authed = False
        r_unauth = self.client.post("/api/stem/check-steps", json={"steps": ["x = 1"]})
        self.assertEqual(r_unauth.status_code, 401)

        self.authed = True
        r_extra = self.client.post("/api/stem/check-steps", json={"steps": ["x = 1"], "unexpected": True})
        self.assertEqual(r_extra.status_code, 422)

        r_many = self.client.post("/api/stem/check-steps", json={"steps": ["x = 1"] * 13})
        self.assertEqual(r_many.status_code, 422)

        r_ok = self.client.post("/api/stem/check-steps", json={"steps": ["2x + 6 = 14", "2x = 20"], "language": "en"})
        self.assertEqual(r_ok.status_code, 200)
        self.assertEqual(r_ok.json()["first_error_step"], 2)


if __name__ == "__main__":
    unittest.main()
