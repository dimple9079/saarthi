import unittest
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.deps import require_student
from app.models import (
    Availability,
    Chapter,
    ContentStatus,
    Question,
    QuestionKind,
    QuestionType,
    Role,
    Subject,
    Topic,
    TopicContent,
    User,
)
from app.routers.assessment import router
from app.seed.questions import short_answer


class ShortAnswerIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            user = User(
                email="short-answer-test@local.test",
                password_hash="unused",
                display_name="Test student",
                role=Role.student,
                class_level=11,
                content_language="en",
            )
            subject = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([user, subject])
            db.flush()
            chapter = Chapter(
                subject_id=subject.id,
                class_level=11,
                number=1,
                slug="test-chapter",
                title="Test chapter",
                availability=Availability.available,
            )
            db.add(chapter)
            db.flush()
            topic = Topic(
                chapter_id=chapter.id,
                order=1,
                slug="test-topic",
                title="Test topic",
                availability=Availability.available,
            )
            db.add(topic)
            db.flush()
            db.add(TopicContent(
                topic_id=topic.id,
                language="en",
                version=1,
                status=ContentStatus.approved,
                body={"summary": "Test lesson", "sections": []},
                sources=[],
                authored_by="isolated test fixture",
            ))
            for kind in (QuestionKind.practice, QuestionKind.assessment):
                db.add_all([
                    Question(
                        topic_id=topic.id, kind=kind, slug=f"{kind.value}-mcq", order=1,
                        language="en", version=1, status=ContentStatus.approved,
                        qtype=QuestionType.mcq, prompt="Choose the correct option.",
                        options=[{"id": "a", "text": "Correct"}, {"id": "b", "text": "Incorrect"}],
                        correct_option="a", explanation="The first option is correct.",
                    ),
                    Question(
                        topic_id=topic.id, kind=kind, slug=f"{kind.value}-numeric", order=2,
                        language="en", version=1, status=ContentStatus.approved,
                        qtype=QuestionType.numeric, prompt="Give the numeric answer.",
                        numeric_answer=2.5, tolerance=0.01, unit="m", explanation="The result is 2.5 m.",
                    ),
                    Question(
                        topic_id=topic.id, kind=kind, slug=f"{kind.value}-short", order=3,
                        language="en", version=1, status=ContentStatus.approved,
                        qtype=QuestionType.short_answer, prompt="Name the process.",
                        accepted_answers=["photosynthesis", "food synthesis in plants"],
                        explanation="Photosynthesis is the accepted process.",
                    ),
                ])
            self.topic_id = topic.id
            db.commit()
            self.user_id = user.id

        app = FastAPI()
        app.include_router(router)

        def db_override():
            with Session(self.engine) as db:
                yield db

        def student_override():
            with Session(self.engine) as db:
                return db.get(User, self.user_id)

        app.dependency_overrides[get_db] = db_override
        app.dependency_overrides[require_student] = student_override
        self.app = app
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        self.app.dependency_overrides.clear()
        self.engine.dispose()

    def test_practice_accepts_normalized_short_answers_without_exposing_rubric(self):
        listed = self.client.get(f"/api/topics/{self.topic_id}/practice")
        self.assertEqual(listed.status_code, 200)
        short = next(q for q in listed.json()["questions"] if q["qtype"] == "short_answer")
        self.assertNotIn("accepted_answers", short)

        checked = self.client.post(
            f"/api/practice/questions/{short['id']}/check",
            json={"response": "  PHOTOSYNTHESIS! "},
        )
        self.assertEqual(checked.status_code, 200, checked.text)
        self.assertTrue(checked.json()["is_correct"])
        self.assertEqual(checked.json()["your_answer"], "PHOTOSYNTHESIS!")

        wrong = self.client.post(
            f"/api/practice/questions/{short['id']}/check",
            json={"response": "plants make food"},
        )
        self.assertEqual(wrong.status_code, 200, wrong.text)
        self.assertFalse(wrong.json()["is_correct"])

    def test_assessment_grades_all_answer_types_and_submission_retry_is_idempotent(self):
        assessment = self.client.get(f"/api/topics/{self.topic_id}/assessment")
        self.assertEqual(assessment.status_code, 200)
        questions = assessment.json()["questions"]
        self.assertEqual({q["qtype"] for q in questions}, {"mcq", "numeric", "short_answer"})
        short = next(q for q in questions if q["qtype"] == "short_answer")
        self.assertNotIn("accepted_answers", short)

        answers = {}
        with Session(self.engine) as db:
            rows = db.query(Question).filter(Question.topic_id == self.topic_id, Question.kind == QuestionKind.assessment).all()
            for question in rows:
                answers[str(question.id)] = {
                    QuestionType.mcq: "a",
                    QuestionType.numeric: "2.5 m",
                    QuestionType.short_answer: "Food synthesis in plants.",
                }[question.qtype]

        key = str(uuid4())
        payload = {"answers": answers, "submission_key": key}
        first = self.client.post(f"/api/topics/{self.topic_id}/assessment", json=payload)
        second = self.client.post(f"/api/topics/{self.topic_id}/assessment", json=payload)
        self.assertEqual(first.status_code, 201, first.text)
        self.assertEqual(second.status_code, 201, second.text)
        self.assertEqual(first.json()["score"], 3)
        self.assertEqual(first.json()["id"], second.json()["id"])
        short_review = next(item for item in first.json()["review"] if item["question_id"] == short["id"])
        self.assertTrue(short_review["is_correct"])
        self.assertEqual(short_review["correct_answer"], "photosynthesis")

    def test_short_answer_authoring_requires_an_explicit_accepted_answer(self):
        authored = short_answer(
            "test-short",
            "Name the process.",
            ["photosynthesis"],
            "Photosynthesis is the accepted process.",
        )
        self.assertEqual(authored["qtype"], "short_answer")
        with self.assertRaises(ValueError):
            short_answer("invalid", "Prompt", [], "Explanation")
        with self.assertRaises(ValueError):
            short_answer("too-long", "Prompt", ["x" * 101], "Explanation")

    def test_assessment_rejects_overlong_answers_instead_of_truncating_them(self):
        question = self.client.get(f"/api/topics/{self.topic_id}/assessment").json()["questions"][0]
        response = self.client.post(
            f"/api/topics/{self.topic_id}/assessment",
            json={"answers": {str(question["id"]): "a" * 101}, "submission_key": str(uuid4())},
        )
        self.assertEqual(response.status_code, 422)
