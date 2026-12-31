"""Regression tests for database URL normalization and OpenAI-compatible/Gemini LLM payloads."""
import unittest
from unittest.mock import MagicMock, patch

import httpx

from app.ai.llm import (
    ChatMessage,
    DisabledProvider,
    LLMUnavailable,
    OpenAICompatibleProvider,
    get_provider,
    set_provider_override,
)
from app.config import Settings


class DatabaseUrlNormalizationTests(unittest.TestCase):
    def test_postgres_scheme_normalized_to_psycopg(self):
        s = Settings(database_url="postgres://user:pass@host:5432/saarthi")
        self.assertEqual(s.database_url, "postgresql+psycopg://user:pass@host:5432/saarthi")

    def test_postgresql_scheme_normalized_to_psycopg(self):
        s = Settings(database_url="postgresql://user:pass@host:5432/saarthi")
        self.assertEqual(s.database_url, "postgresql+psycopg://user:pass@host:5432/saarthi")

    def test_explicit_driver_and_sqlite_preserved(self):
        pg = Settings(database_url="postgresql+psycopg://user:pass@host:5432/saarthi")
        self.assertEqual(pg.database_url, "postgresql+psycopg://user:pass@host:5432/saarthi")
        sq = Settings(database_url="sqlite+pysqlite:///:memory:")
        self.assertEqual(sq.database_url, "sqlite+pysqlite:///:memory:")


class LLMProviderTests(unittest.TestCase):
    def tearDown(self):
        set_provider_override(None)

    def test_gemini_endpoint_omits_frequency_penalty(self):
        provider = OpenAICompatibleProvider(
            base_url="https://generativelanguage.googleapis.com/v1beta/openai",
            api_key="test-key",
            model="gemini-2.5-flash",
            timeout=10.0,
        )
        fake_response = MagicMock()
        fake_response.status_code = 200
        fake_response.json.return_value = {"choices": [{"message": {"content": "Velocity is rate of change of displacement."}}]}

        with patch("app.ai.llm.httpx.post", return_value=fake_response) as mock_post:
            text = provider.complete([ChatMessage(role="user", content="Define velocity")])

        self.assertEqual(text, "Velocity is rate of change of displacement.")
        payload = mock_post.call_args.kwargs["json"]
        self.assertNotIn("frequency_penalty", payload)
        self.assertEqual(payload["model"], "gemini-2.5-flash")

    def test_generic_openai_compatible_keeps_frequency_penalty(self):
        provider = OpenAICompatibleProvider(
            base_url="https://api.example.com/v1",
            api_key="test-key",
            model="test-model",
            timeout=10.0,
        )
        fake_response = MagicMock()
        fake_response.status_code = 200
        fake_response.json.return_value = {"choices": [{"message": {"content": "Answer"}}]}

        with patch("app.ai.llm.httpx.post", return_value=fake_response) as mock_post:
            provider.complete([ChatMessage(role="user", content="Question")])

        payload = mock_post.call_args.kwargs["json"]
        self.assertEqual(payload.get("frequency_penalty"), 0.5)

    def test_http_error_and_timeout_raise_unavailable(self):
        provider = OpenAICompatibleProvider("https://api.example.com/v1", "k", "m", 5.0)
        err_resp = MagicMock()
        err_resp.status_code = 400
        with patch("app.ai.llm.httpx.post", return_value=err_resp):
            with self.assertRaises(LLMUnavailable):
                provider.complete([ChatMessage(role="user", content="q")])

        with patch("app.ai.llm.httpx.post", side_effect=httpx.ReadTimeout("timed out")):
            with self.assertRaises(LLMUnavailable):
                provider.complete([ChatMessage(role="user", content="q")])

    def test_default_provider_disabled_when_none(self):
        with patch("app.ai.llm.get_settings", return_value=Settings(llm_provider="none")):
            p = get_provider()
        self.assertIsInstance(p, DisabledProvider)


if __name__ == "__main__":
    unittest.main()
