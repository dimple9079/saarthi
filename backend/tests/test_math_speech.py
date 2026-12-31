"""Dedicated tests for safe spoken-math parsing and the /api/agent/parse-math endpoint."""
import unittest

from fastapi.testclient import TestClient

from app.deps import require_student
from app.main import app
from app.models import Role, User
from app.stem.math_speech import (
    MathSpeechError,
    expression_result,
    parse_spoken_expression,
    to_mathml,
    to_plain_text,
    to_spoken_text,
)

HDR = {"X-Requested-With": "saarthi"}


class MathSpeechParserTests(unittest.TestCase):
    def test_valid_spoken_expressions_and_words(self):
        node = parse_spoken_expression("two plus three")
        self.assertEqual(to_plain_text(node), "(2 + 3)")
        self.assertEqual(to_spoken_text(node), "2, plus, 3")

        eq = parse_spoken_expression("v equals u plus a times t")
        self.assertEqual(to_plain_text(eq), "(v = (u + (a * t)))")

        sq = parse_spoken_expression("x squared plus y cubed")
        self.assertEqual(to_plain_text(sq), "((x ^ 2) + (y ^ 3))")

        div = parse_spoken_expression("ten divided by two point five")
        self.assertEqual(to_plain_text(div), "(10 / 2.5)")

    def test_operator_precedence_and_right_associative_power(self):
        prec = parse_spoken_expression("2 plus 3 multiplied by 4 minus 6 divided by 2")
        self.assertEqual(to_plain_text(prec), "((2 + (3 * 4)) - (6 / 2))")

        power = parse_spoken_expression("2 to the power of 3 to the power of 2")
        self.assertEqual(to_plain_text(power), "(2 ^ (3 ^ 2))")

        unary = parse_spoken_expression("negative 5 plus 3")
        self.assertEqual(to_plain_text(unary), "(-5 + 3)")

    def test_brackets_and_nested_expressions(self):
        nested = parse_spoken_expression(
            "open bracket open bracket 2 plus 3 close bracket into 4 close bracket divided by 5"
        )
        self.assertEqual(to_plain_text(nested), "(((2 + 3) * 4) / 5)")

    def test_incomplete_and_mismatched_brackets(self):
        with self.assertRaisesRegex(MathSpeechError, "closing bracket is missing"):
            parse_spoken_expression("open bracket 2 plus 3")

        with self.assertRaisesRegex(MathSpeechError, "extra closing bracket"):
            parse_spoken_expression("2 plus 3 close bracket")

        with self.assertRaises(MathSpeechError):
            parse_spoken_expression("   ")

        with self.assertRaises(MathSpeechError):
            parse_spoken_expression("x equals")

        with self.assertRaises(MathSpeechError):
            parse_spoken_expression("plus")

    def test_ambiguous_inputs_rejected(self):
        with self.assertRaises(MathSpeechError):
            parse_spoken_expression("a equals b equals c")

        with self.assertRaises(MathSpeechError):
            parse_spoken_expression("x y")

        with self.assertRaises(MathSpeechError):
            parse_spoken_expression("x negative y")

    def test_unsupported_syntax_and_injection_rejected(self):
        for bad in (
            "__import__('os').system('ls')",
            "2 + 3; drop table users",
            "x < 5",
            "eval(1 + 1)",
            "a" * 241,
        ):
            with self.subTest(bad=bad):
                with self.assertRaises(MathSpeechError):
                    parse_spoken_expression(bad)

    def test_mathml_output_and_expression_result(self):
        res = expression_result("x squared divided by 2")
        self.assertEqual(res["notation"], "((x ^ 2) / 2)")
        self.assertIn("<mfrac>", res["mathml"])
        self.assertIn("<msup>", res["mathml"])
        self.assertEqual(res["confirmation_required"], "true")

        # Sanity check direct AST escaping for XML safety
        node = parse_spoken_expression("a plus b")
        self.assertEqual(to_mathml(node), "<mrow><mi>a</mi><mo>+</mo><mi>b</mi></mrow>")


class ParseMathEndpointTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.prev_override = app.dependency_overrides.get(require_student)

    def tearDown(self):
        if self.prev_override is None:
            app.dependency_overrides.pop(require_student, None)
        else:
            app.dependency_overrides[require_student] = self.prev_override
        self.client.close()

    def _override_student(self):
        student = User(
            id=1,
            email="student@saarthi.app",
            display_name="Student",
            password_hash="x",
            role=Role.student,
            class_level=11,
        )
        app.dependency_overrides[require_student] = lambda: student

    def test_requires_csrf_and_authentication(self):
        no_csrf = self.client.post("/api/agent/parse-math", json={"text": "2 plus 2"})
        self.assertEqual(no_csrf.status_code, 403)

        no_auth = self.client.post("/api/agent/parse-math", json={"text": "2 plus 2"}, headers=HDR)
        self.assertEqual(no_auth.status_code, 401)

    def test_parses_valid_expression_with_confirmation_flag(self):
        self._override_student()
        r = self.client.post("/api/agent/parse-math", json={"text": "v equals u plus a times t"}, headers=HDR)
        self.assertEqual(r.status_code, 200, r.text)
        body = r.json()
        self.assertEqual(body["notation"], "(v = (u + (a * t)))")
        self.assertIn("equals", body["spoken"])
        self.assertTrue(body["mathml"].startswith("<math "))
        self.assertTrue(body["confirmation_required"])

    def test_rejects_invalid_expression_with_422(self):
        self._override_student()
        r = self.client.post("/api/agent/parse-math", json={"text": "open bracket 2 plus 3"}, headers=HDR)
        self.assertEqual(r.status_code, 422, r.text)
        self.assertIn("closing bracket", r.json()["detail"].lower())


if __name__ == "__main__":
    unittest.main()
