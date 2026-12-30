import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.ai.llm import ChatMessage, set_provider_override
from app.ai.math_check import safe_eval_arithmetic, verify_calculations
from app.ai.teacher import MATH_ERROR_MESSAGE, is_followup_question, resolve_explanation_mode
from app.db import Base, get_db
from app.deps import require_student
from app.main import app
from app.models import Availability, Chapter, ContentStatus, Role, Subject, Topic, TopicContent, User


class _RecordingProvider:
    name = "fake:upgrade"

    def __init__(self, reply: str):
        self.reply = reply
        self.seen: list[list[ChatMessage]] = []

    def complete(self, messages: list[ChatMessage], max_tokens: int = 600) -> str:
        self.seen.append(messages)
        return self.reply


class MathCheckTests(unittest.TestCase):
    def test_accepts_correct_arithmetic_and_ignores_symbolic_equations(self):
        res = verify_calculations(
            "Using v = u + at. First, -5 - 15 = -20 m. Also 2^3 = 8 and 10 / 2 = 5."
        )
        self.assertEqual(res.checked, 3)
        self.assertEqual(res.discrepancies, [])

    def test_catches_wrong_calculation(self):
        res = verify_calculations("The displacement is 15 - 5 = 20 metres.")
        self.assertEqual(res.checked, 1)
        self.assertEqual(len(res.discrepancies), 1)
        self.assertIn("computed 10", res.discrepancies[0])

    def test_rejects_unsafe_expressions_and_huge_exponents(self):
        self.assertIsNone(safe_eval_arithmetic("__import__('os').system('echo hi')"))
        self.assertIsNone(safe_eval_arithmetic("9 ** 9999"))
        self.assertIsNone(safe_eval_arithmetic("10 / 0"))
        self.assertAlmostEqual(safe_eval_arithmetic("2 * (3 + 4)"), 14.0)


class AITeacherUpgradeTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            user = User(
                email="upgrade.student@example.com",
                password_hash="not-used",
                display_name="Upgrade Student",
                role=Role.student,
                class_level=11,
            )
            physics = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            chemistry = Subject(slug="chemistry", name="Chemistry", name_hi="रसायन", sort_order=2)
            db.add_all([user, physics, chemistry])
            db.flush()
            ch_phy = Chapter(subject_id=physics.id, class_level=11, number=2, slug="motion", title="Motion in a Straight Line", availability=Availability.available)
            ch_chem = Chapter(subject_id=chemistry.id, class_level=12, number=2, slug="electrochem", title="Electrochemistry", availability=Availability.available)
            db.add_all([ch_phy, ch_chem])
            db.flush()
            src = [{"title": "NCERT", "publisher": "NCERT", "url": "https://ncert.nic.in"}]
            t_disp = Topic(chapter_id=ch_phy.id, order=1, slug="displacement", title="Displacement", availability=Availability.available)
            t_cell = Topic(chapter_id=ch_chem.id, order=1, slug="galvanic-cell", title="Galvanic cell", availability=Availability.available)
            t_extra1 = Topic(chapter_id=ch_phy.id, order=2, slug="speed", title="Speed", availability=Availability.available)
            t_extra2 = Topic(chapter_id=ch_phy.id, order=3, slug="graphs", title="Graphs", availability=Availability.available)
            t_extra3 = Topic(chapter_id=ch_phy.id, order=4, slug="units", title="Units", availability=Availability.available)
            db.add_all([t_disp, t_cell, t_extra1, t_extra2, t_extra3])
            db.flush()
            db.add_all([
                TopicContent(
                    topic_id=t_disp.id, language="en", version=1, status=ContentStatus.approved, authored_by="Test", sources=src,
                    body={
                        "summary": "Displacement is final position minus initial position.",
                        "sections": [
                            {"type": "text", "heading": "Example", "paragraphs": ["A car moves from 15 m to -5 m. Displacement = -5 - 15 = -20 m."]}
                        ],
                    },
                ),
                TopicContent(
                    topic_id=t_cell.id, language="en", version=1, status=ContentStatus.approved, authored_by="Test", sources=src,
                    body={
                        "summary": "A galvanic cell converts chemical energy into electrical energy.",
                        "sections": [
                            {"type": "text", "heading": "Salt bridge", "paragraphs": ["The salt bridge maintains electrical neutrality in a galvanic cell."]}
                        ],
                    },
                ),
                TopicContent(topic_id=t_extra1.id, language="en", version=1, status=ContentStatus.approved, authored_by="Test", sources=src, body={"summary": "Speed is distance per unit time.", "sections": []}),
                TopicContent(topic_id=t_extra2.id, language="en", version=1, status=ContentStatus.approved, authored_by="Test", sources=src, body={"summary": "Graphs show slope and area.", "sections": []}),
                TopicContent(topic_id=t_extra3.id, language="en", version=1, status=ContentStatus.approved, authored_by="Test", sources=src, body={"summary": "SI units standardize measurement.", "sections": []}),
            ])
            db.commit()
            self.user_id = user.id
            self.disp_id = t_disp.id
            self.cell_id = t_cell.id

        def db_override():
            with Session(self.engine) as db:
                yield db

        def student_override():
            with Session(self.engine) as db:
                return db.get(User, self.user_id)

        self.prev_db = app.dependency_overrides.get(get_db)
        self.prev_student = app.dependency_overrides.get(require_student)
        app.dependency_overrides[get_db] = db_override
        app.dependency_overrides[require_student] = student_override
        self.client = TestClient(app)

    def tearDown(self):
        set_provider_override(None)
        self.client.close()
        if self.prev_db is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = self.prev_db
        if self.prev_student is None:
            app.dependency_overrides.pop(require_student, None)
        else:
            app.dependency_overrides[require_student] = self.prev_student
        self.engine.dispose()

    def test_followup_detection_and_mode_resolution(self):
        for q in ("why?", "explain that again", "give another example", "how did you get this answer?", "ek example se samjhao"):
            self.assertTrue(is_followup_question(q), f"Expected follow-up: {q}")
        self.assertFalse(is_followup_question("What is a galvanic cell salt bridge?"))
        self.assertEqual(resolve_explanation_mode("auto", "give another example", False), "example")
        self.assertEqual(resolve_explanation_mode("auto", "Explain displacement for CBSE board exam", False), "exam")
        self.assertEqual(resolve_explanation_mode("detailed", "simple question", False), "detailed")

    def test_topic_shift_drops_irrelevant_history(self):
        provider = _RecordingProvider("A galvanic cell converts chemical energy into electrical energy.\nSources: [1]")
        set_provider_override(provider)
        r = self.client.post(
            "/api/ai-teacher/ask",
            headers={"X-Requested-With": "saarthi"},
            json={
                "question": "What is a galvanic cell salt bridge?",
                "explanation_language": "en",
                "history": [
                    {"role": "user", "content": "What is displacement?"},
                    {"role": "assistant", "content": "Displacement is final position minus initial position."},
                ],
            },
        )
        self.assertEqual(r.status_code, 200, r.text)
        body = r.json()
        self.assertEqual(body["outcome"], "answered")
        self.assertTrue(body["topic_shift_detected"])
        self.assertEqual([m.role for m in provider.seen[0]], ["system", "user"])

    def test_exam_mode_is_injected_and_returned(self):
        provider = _RecordingProvider("Displacement equals final position minus initial position. SI unit is metre.\nSources: [1]")
        set_provider_override(provider)
        r = self.client.post(
            "/api/ai-teacher/ask",
            headers={"X-Requested-With": "saarthi"},
            json={
                "question": "What is displacement?",
                "topic_id": self.disp_id,
                "explanation_mode": "exam",
                "explanation_language": "en",
            },
        )
        self.assertEqual(r.status_code, 200, r.text)
        body = r.json()
        self.assertEqual(body["explanation_mode"], "exam")
        self.assertIn("CBSE Class XI-XII exams", provider.seen[0][0].content)

    def test_wrong_calculation_falls_back_to_approved_passages(self):
        provider = _RecordingProvider("From your lesson, displacement = -5 - 15 = 10 m.\nSources: [1]")
        set_provider_override(provider)
        r = self.client.post(
            "/api/ai-teacher/ask",
            headers={"X-Requested-With": "saarthi"},
            json={
                "question": "What is displacement from 15 m to -5 m?",
                "topic_id": self.disp_id,
                "explanation_language": "en",
            },
        )
        self.assertEqual(r.status_code, 200, r.text)
        body = r.json()
        self.assertEqual(body["outcome"], "unavailable")
        self.assertEqual(body["message"], MATH_ERROR_MESSAGE)
        self.assertEqual(body["math_checks"], 1)
        self.assertGreaterEqual(len(body["lesson_passages"]), 1)
