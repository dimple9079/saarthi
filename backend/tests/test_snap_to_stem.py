"""Tests for the neuro-symbolic Snap-to-STEM backend engine and router."""
from __future__ import annotations

import json
import struct
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.ai.llm import DisabledProvider, set_provider_override
from app.ai.snap_to_stem import MAX_IMAGE_BYTES, sanitize_plain_stem_text
from app.braille.louis import available as louis_available
from app.deps import get_current_user
from app.models import Role, User
from app.routers import snap_to_stem


def _make_png(width: int, height: int, pad: int = 512) -> bytes:
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + struct.pack(">I", 13) + b"IHDR" + ihdr + b"\x00" * pad


class _FakeVisionProvider:
    name = "fake:vision"

    def __init__(self, payload: dict):
        self.payload = payload
        self.calls = 0

    def complete(self, messages, max_tokens: int = 1400) -> str:
        self.calls += 1
        return json.dumps(self.payload)


class SnapToStemTests(unittest.TestCase):
    def setUp(self):
        snap_to_stem._hits.clear()
        self.app = FastAPI()
        self.app.include_router(snap_to_stem.router)
        self.user = User(id=42, email="snap@saarthi.app", password_hash="x", display_name="Snap", role=Role.student, class_level=11)
        self.authed = True

        def override_user():
            if not self.authed:
                from fastapi import HTTPException
                raise HTTPException(401, "Not signed in.")
            return self.user

        self.app.dependency_overrides[get_current_user] = override_user
        self.client = TestClient(self.app)

    def tearDown(self):
        set_provider_override(None)

    def test_sanitizer_strips_markdown_latex_brackets_and_visual_pointers(self):
        raw = "**Force** is $F = ma$ [SI unit: N] as shown above."
        out = sanitize_plain_stem_text(raw)
        self.assertNotIn("**", out)
        self.assertNotIn("$", out)
        self.assertNotIn("[", out)
        self.assertNotIn("]", out)
        self.assertNotIn("as shown above", out.lower())
        self.assertIn("(SI unit: N)", out)

    def test_auth_guard_rejects_unauthenticated(self):
        self.authed = False
        png = _make_png(400, 400)
        r = self.client.post("/api/snap-to-stem/analyze", files={"image": ("a.png", png, "image/png")})
        self.assertEqual(r.status_code, 401)
        r2 = self.client.post("/api/snap-to-stem/braille", json={"title": "T", "plain_summary": "Hello"})
        self.assertEqual(r2.status_code, 401)

    def test_rejects_invalid_mime_spoofed_magic_and_oversize(self):
        r_mime = self.client.post("/api/snap-to-stem/analyze", files={"image": ("a.txt", b"hello", "text/plain")})
        self.assertEqual(r_mime.status_code, 415)

        r_magic = self.client.post("/api/snap-to-stem/analyze", files={"image": ("fake.png", b"not-a-png-file", "image/png")})
        self.assertEqual(r_magic.status_code, 415)

        huge = _make_png(400, 400, pad=MAX_IMAGE_BYTES + 10)
        r_big = self.client.post("/api/snap-to-stem/analyze", files={"image": ("big.png", huge, "image/png")})
        self.assertEqual(r_big.status_code, 413)

    def test_provider_none_returns_honest_503(self):
        set_provider_override(DisabledProvider())
        png = _make_png(400, 400)
        r = self.client.post("/api/snap-to-stem/analyze", files={"image": ("q.png", png, "image/png")})
        self.assertEqual(r.status_code, 503)
        self.assertIn("no AI vision provider", r.json()["detail"])

    def test_tiny_image_warning_and_neuro_symbolic_solver_verification(self):
        fake = _FakeVisionProvider({
            "title": "Quadratic Roots",
            "subject": "mathematics",
            "plain_summary": "**Solve** $x^2 - 5x + 6 = 0$ [NCERT] as shown above.",
            "spoken_equations": [{"raw": "x^2 - 5x + 6 = 0", "spoken_text": "x squared minus 5 x plus 6 equals 0"}],
            "graph_data": {"title": "Parabola", "x_label": "x", "x_unit": "", "y_label": "y", "y_unit": "", "points": [{"x": 0, "y": 6}, {"x": 2, "y": 0}, {"x": 3, "y": 0}], "trend_summary": "Opens upward"},
            "diagram_nodes": [{"id": "n1", "label": "Vertex", "spatial_position": "bottom center", "role": "minimum point", "connections": ["n2"]}],
            "practice_question": {"prompt": "Find the roots of x^2 - 5x + 6 = 0.", "options": ["2 and 3", "1 and 6"], "answer": "2 and 3", "explanation": "Factor into (x-2)(x-3)=0."},
            "solver_request": {"problem_type": "math_quadratic", "params": {"a": 1, "b": -5, "c": 6}},
        })
        set_provider_override(fake)
        tiny_png = _make_png(120, 120)
        r = self.client.post(
            "/api/snap-to-stem/analyze",
            data={"language": "en", "reading_level": "exam"},
            files={"image": ("tiny.png", tiny_png, "image/png")},
        )
        self.assertEqual(r.status_code, 200, r.text)
        body = r.json()
        self.assertEqual(body["quality_warning"]["code"], "too_small")
        self.assertEqual(body["verification_status"], "solver_verified")
        self.assertTrue(body["verified_solution"]["verified"])
        self.assertEqual(body["verified_solution"]["answer"], "x = 3, 2")
        self.assertNotIn("[", body["plain_summary"])
        self.assertNotIn("$", body["plain_summary"])
        self.assertTrue(body["practice_question"]["socratic_hint"])
        self.assertNotIn("2 and 3", body["practice_question"]["socratic_hint"])

    def test_unverified_fallback_when_no_solver_matches(self):
        fake = _FakeVisionProvider({
            "title": "Human Heart",
            "subject": "biology",
            "plain_summary": "The heart pumps blood through four chambers.",
            "spoken_equations": [],
            "diagram_nodes": [],
            "solver_request": None,
        })
        set_provider_override(fake)
        r = self.client.post(
            "/api/snap-to-stem/analyze",
            data={"language": "hi", "reading_level": "simple"},
            files={"image": ("heart.png", _make_png(500, 500), "image/png")},
        )
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertIsNone(body["quality_warning"])
        self.assertEqual(body["verification_status"], "vision_extracted_unverified")
        self.assertIsNone(body["verified_solution"])
        self.assertIn("शिक्षक", body["verification_note"])

    def test_braille_export_endpoint(self):
        payload = {
            "title": "Ohm Law",
            "plain_summary": "Voltage equals current times resistance.",
            "spoken_equations": ["V equals I times R"],
            "language": "en",
        }
        r = self.client.post("/api/snap-to-stem/braille", json=payload)
        if louis_available():
            self.assertEqual(r.status_code, 200)
            self.assertIn("saarthi-snap-stem.brf", r.headers.get("content-disposition", ""))
            self.assertGreater(len(r.content), 10)
        else:
            self.assertEqual(r.status_code, 503)


if __name__ == "__main__":
    unittest.main()
