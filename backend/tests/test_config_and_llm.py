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
from app.config import Settings, production_problems, verified_non_english_languages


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


class NonEnglishLanguagePolicyTests(unittest.TestCase):
    def _prod_base(self, **overrides) -> Settings:
        defaults = dict(
            secret_key="s" * 40,
            demo_password="UniqueStrongDemoPassword!2027",
            cookie_secure=True,
            database_url="postgresql+psycopg://prod_user:strong_pw@db.example/saarthi",
            llm_provider="openai_compatible",
            llm_base_url="https://api.example.com/v1",
            llm_model="test-model",
            allow_bearer_tokens=False,
        )
        defaults.update(overrides)
        return Settings(**defaults)

    def test_default_keeps_non_english_disabled(self):
        s = self._prod_base()
        self.assertEqual(verified_non_english_languages(s), set())
        self.assertEqual(production_problems(s), [])

    def test_unreviewed_non_english_flag_blocked_in_production(self):
        s = self._prod_base(llm_non_english_verified=True, llm_non_english_review_ref="")
        probs = production_problems(s)
        self.assertTrue(any("SAARTHI_LLM_NON_ENGLISH_REVIEW_REF" in p for p in probs))

    def test_reviewed_per_language_allowlist_deployable_in_production(self):
        s = self._prod_base(
            llm_verified_non_english_languages="hi",
            llm_non_english_review_ref="eval-2027-01-hindi-reviewed",
        )
        self.assertEqual(production_problems(s), [])
        self.assertEqual(verified_non_english_languages(s), {"hi"})
        self.assertNotIn("hinglish", verified_non_english_languages(s))

    def test_invalid_language_code_and_none_provider_blocked(self):
        s_bad = self._prod_base(
            llm_verified_non_english_languages="hi,fr",
            llm_non_english_review_ref="eval-ref",
        )
        self.assertTrue(any("unsupported code" in p for p in production_problems(s_bad)))

        s_none = self._prod_base(
            llm_provider="none",
            llm_verified_non_english_languages="hinglish",
            llm_non_english_review_ref="eval-ref",
        )
        self.assertTrue(any("SAARTHI_LLM_PROVIDER is 'none'" in p for p in production_problems(s_none)))

    def test_allowlist_normalization_and_teacher_per_language_gating(self):
        from unittest.mock import patch
        from sqlalchemy import create_engine
        from sqlalchemy.orm import Session
        from sqlalchemy.pool import StaticPool
        from app.ai import teacher
        from app.db import Base
        from app.models import Availability, Chapter, ContentStatus, Subject, Topic, TopicContent

        s_mixed = self._prod_base(
            llm_verified_non_english_languages=" HI , , Hinglish ",
            llm_non_english_review_ref="eval-2027-01-hi-hinglish",
        )
        self.assertEqual(verified_non_english_languages(s_mixed), {"hi", "hinglish"})
        self.assertEqual(production_problems(s_mixed), [])

        class _FakeProvider:
            name = "fake:lang-policy"
            def __init__(self, reply: str):
                self.reply = reply
                self.calls = 0
            def complete(self, messages, max_tokens: int = 600) -> str:
                self.calls += 1
                return self.reply

        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(engine)
        try:
            with Session(engine) as db:
                subj = Subject(slug="physics", name="Physics", name_hi="भौतिक विज्ञान", sort_order=1)
                db.add(subj)
                db.flush()
                ch = Chapter(subject_id=subj.id, class_level=11, number=2, slug="motion", title="Motion in a Straight Line", availability=Availability.available)
                db.add(ch)
                db.flush()
                topic = Topic(chapter_id=ch.id, order=1, slug="velocity", title="Velocity", availability=Availability.available)
                t_other1 = Topic(chapter_id=ch.id, order=2, slug="speed", title="Speed", availability=Availability.available)
                t_other2 = Topic(chapter_id=ch.id, order=3, slug="graphs", title="Graphs", availability=Availability.available)
                db.add_all([topic, t_other1, t_other2])
                db.flush()
                db.add_all([
                    TopicContent(
                        topic_id=topic.id, language="en", version=1, status=ContentStatus.approved,
                        authored_by="Test", sources=[{"title": "NCERT"}],
                        body={"summary": "Velocity is the rate of change of displacement with time.", "sections": []},
                    ),
                    TopicContent(
                        topic_id=t_other1.id, language="en", version=1, status=ContentStatus.approved,
                        authored_by="Test", sources=[{"title": "NCERT"}],
                        body={"summary": "Speed is total distance divided by total time.", "sections": []},
                    ),
                    TopicContent(
                        topic_id=t_other2.id, language="en", version=1, status=ContentStatus.approved,
                        authored_by="Test", sources=[{"title": "NCERT"}],
                        body={"summary": "Graphs represent motion using slope and area.", "sections": []},
                    ),
                ])
                db.commit()

                # Only Hindi enabled via allowlist; Hinglish must stay blocked.
                hi_only = self._prod_base(
                    llm_verified_non_english_languages="hi",
                    llm_non_english_review_ref="eval-2027-01-hindi-fixture",
                )
                devanagari_reply = "वेग समय के साथ विस्थापन के परिवर्तन की दर है। यह एक सदिश राशि है।\nSources: [1]"
                fake = _FakeProvider(devanagari_reply)
                set_provider_override(fake)
                try:
                    with patch("app.ai.teacher.get_settings", return_value=hi_only):
                        res_hi = teacher.ask(db, "velocity kya hai?", language="hi", topic_id=topic.id, current_topic_title=topic.title)
                        self.assertEqual(res_hi.outcome, "answered")
                        self.assertEqual(fake.calls, 1)

                        res_hinglish = teacher.ask(db, "velocity kya hai?", language="hinglish", topic_id=topic.id, current_topic_title=topic.title)
                        self.assertEqual(res_hinglish.outcome, "unavailable")
                        self.assertEqual(res_hinglish.message, teacher.NON_ENGLISH_OFF_MESSAGE)
                        self.assertEqual(fake.calls, 1)

                        fake.reply = "Velocity is the rate of change of displacement with time.\nSources: [1]"
                        res_en = teacher.ask(db, "What is velocity?", language="en", topic_id=topic.id, current_topic_title=topic.title)
                        self.assertEqual(res_en.outcome, "answered")
                        self.assertEqual(fake.calls, 2)

                        # Script mismatch must still reject Latin-only output for Hindi even when hi is enabled.
                        res_mismatch = teacher.ask(db, "velocity kya hai?", language="hi", topic_id=topic.id, current_topic_title=topic.title)
                        self.assertEqual(res_mismatch.outcome, "unavailable")
                        self.assertEqual(res_mismatch.message, teacher.LOW_QUALITY_MESSAGE)
                        self.assertEqual(fake.calls, 3)
                finally:
                    set_provider_override(None)
        finally:
            engine.dispose()


if __name__ == "__main__":
    unittest.main()
