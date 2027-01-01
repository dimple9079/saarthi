import unittest

from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.content.draft_practice_expansion import (
    DRAFT_PRACTICE_QUESTIONS,
    apply_draft_practice_expansion,
)
from app.content_access import approved_questions
from app.db import Base
from app.grading import grade
from app.models import Availability, Chapter, ContentStatus, Question, QuestionKind, QuestionType, Subject, Topic


class PracticeExpansionTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            subj = Subject(slug="science", name="Science", name_hi="विज्ञान", sort_order=1)
            db.add(subj)
            db.flush()
            ch = Chapter(subject_id=subj.id, class_level=11, number=1, slug="ch1", title="Ch 1", availability=Availability.available)
            db.add(ch)
            db.flush()
            seen = set()
            for item in DRAFT_PRACTICE_QUESTIONS:
                if item["topic_slug"] in seen:
                    continue
                seen.add(item["topic_slug"])
                db.add(Topic(chapter_id=ch.id, order=len(seen), slug=item["topic_slug"], title=item["topic_slug"], availability=Availability.available))
            db.commit()

    def tearDown(self):
        self.engine.dispose()

    def test_idempotent_draft_practice_isolation_and_grading(self):
        with Session(self.engine) as db:
            r1 = apply_draft_practice_expansion(db)
            r2 = apply_draft_practice_expansion(db)
            self.assertEqual(r1, {"inserted": 33, "skipped": 0, "missing": 0})
            self.assertEqual(r2, {"inserted": 0, "skipped": 33, "missing": 0})
            self.assertEqual(db.scalar(select(func.count(Question.id))), 33)

            for q in db.scalars(select(Question)).all():
                self.assertEqual(q.status, ContentStatus.draft)
                self.assertIsNone(q.difficulty)
                self.assertEqual(q.kind, QuestionKind.practice)
                self.assertEqual(approved_questions(db, q.topic_id, QuestionKind.practice), [])
                if q.qtype == QuestionType.mcq:
                    self.assertTrue(grade(q, q.correct_option))
                    wrong = "c" if q.correct_option != "c" else "d"
                    self.assertFalse(grade(q, wrong))
                else:
                    self.assertTrue(grade(q, str(q.numeric_answer)))
                    self.assertFalse(grade(q, str(q.numeric_answer + 100)))


if __name__ == "__main__":
    unittest.main()
