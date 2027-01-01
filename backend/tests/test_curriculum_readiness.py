import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.deps import require_student
from app.main import app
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


def _full_body() -> dict:
    return {
        "summary": "Core summary.",
        "learning_objectives": ["Understand key concepts."],
        "sections": [
            {
                "heading": "Definitions and key terms",
                "blocks": [{"type": "example", "text": "Worked example."}],
            }
        ],
    }


class CurriculumReadinessTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            u = User(email="cr@example.com", password_hash="x", display_name="CR", role=Role.student, class_level=11)
            subj = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([u, subj])
            db.flush()

            ch_ns = Chapter(subject_id=subj.id, class_level=11, number=1, slug="ns", title="Not Started", availability=Availability.coming_soon)
            ch_dr = Chapter(subject_id=subj.id, class_level=11, number=2, slug="dr", title="Draft", availability=Availability.coming_soon)
            ch_rv = Chapter(subject_id=subj.id, class_level=11, number=3, slug="rv", title="Review", availability=Availability.coming_soon)
            ch_pa = Chapter(subject_id=subj.id, class_level=11, number=4, slug="pa", title="Partial", availability=Availability.available)
            ch_ap = Chapter(subject_id=subj.id, class_level=11, number=5, slug="ap", title="Approved Not Showcase", availability=Availability.available)
            ch_sc = Chapter(subject_id=subj.id, class_level=12, number=1, slug="sc", title="Showcase Ready", availability=Availability.available)
            db.add_all([ch_ns, ch_dr, ch_rv, ch_pa, ch_ap, ch_sc])
            db.flush()

            # draft
            db.add(Topic(chapter_id=ch_dr.id, order=1, slug="dr-t", title="Dr", availability=Availability.coming_soon))

            # review_required (must NOT auto-promote!)
            t_rv = Topic(chapter_id=ch_rv.id, order=1, slug="rv-t", title="Rv", availability=Availability.coming_soon)
            db.add(t_rv)
            db.flush()
            db.add(TopicContent(topic_id=t_rv.id, language="en", version=1, status=ContentStatus.review, authored_by="T", sources=[{"title": "NCERT"}], body=_full_body()))

            # partial
            t_p1 = Topic(chapter_id=ch_pa.id, order=1, slug="p1", title="P1", availability=Availability.available)
            t_p2 = Topic(chapter_id=ch_pa.id, order=2, slug="p2", title="P2", availability=Availability.coming_soon)
            db.add_all([t_p1, t_p2])
            db.flush()
            db.add(TopicContent(topic_id=t_p1.id, language="en", version=1, status=ContentStatus.approved, authored_by="T", sources=[{"title": "NCERT"}], body=_full_body()))

            # approved but missing difficulty classification
            t_ap = Topic(chapter_id=ch_ap.id, order=1, slug="ap-t", title="Ap", availability=Availability.available)
            db.add(t_ap)
            db.flush()
            db.add(TopicContent(topic_id=t_ap.id, language="en", version=1, status=ContentStatus.approved, authored_by="T", sources=[{"title": "NCERT"}], body=_full_body()))
            for i in range(6):
                db.add(Question(
                    topic_id=t_ap.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                    slug=f"ap-q-{i}", order=i + 1, status=ContentStatus.approved,
                    prompt=f"Q{i}?", options=[{"id": "a", "text": "Yes"}], correct_option="a",
                    explanation="Yes.", difficulty=None,
                ))

            # showcase_ready (6 same-source approved questions with reviewed difficulty)
            t_sc = Topic(chapter_id=ch_sc.id, order=1, slug="sc-t", title="Sc", availability=Availability.available)
            db.add(t_sc)
            db.flush()
            db.add(TopicContent(topic_id=t_sc.id, language="en", version=1, status=ContentStatus.approved, authored_by="T", sources=[{"title": "NCERT"}], body=_full_body()))
            for i in range(6):
                db.add(Question(
                    topic_id=t_sc.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                    slug=f"sc-q-{i}", order=i + 1, status=ContentStatus.approved,
                    prompt=f"Q{i}?", options=[{"id": "a", "text": "Yes"}], correct_option="a",
                    explanation="Yes.", difficulty="medium",
                ))
            db.commit()
            self.u_id = u.id
            self.ids = {
                "ns": ch_ns.id, "dr": ch_dr.id, "rv": ch_rv.id,
                "pa": ch_pa.id, "ap": ch_ap.id, "sc": ch_sc.id,
            }

        def db_override():
            with Session(self.engine) as db:
                yield db

        def student_override():
            with Session(self.engine) as db:
                return db.get(User, self.u_id)

        self.prev_db = app.dependency_overrides.get(get_db)
        self.prev_student = app.dependency_overrides.get(require_student)
        app.dependency_overrides[get_db] = db_override
        app.dependency_overrides[require_student] = student_override
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        if self.prev_db is not None:
            app.dependency_overrides[get_db] = self.prev_db
        else:
            app.dependency_overrides.pop(get_db, None)
        if self.prev_student is not None:
            app.dependency_overrides[require_student] = self.prev_student
        else:
            app.dependency_overrides.pop(require_student, None)
        self.engine.dispose()

    def test_all_six_statuses_and_missing_chapter_404(self):
        r = self.client.get("/api/curriculum/readiness")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data["total_chapters"], 6)
        self.assertEqual(data["duplicate_chapter_keys"], [])
        self.assertEqual(data["status_counts"]["not_started"], 1)
        self.assertEqual(data["status_counts"]["draft"], 1)
        self.assertEqual(data["status_counts"]["review_required"], 1)
        self.assertEqual(data["status_counts"]["content_partially_complete"], 1)
        self.assertEqual(data["status_counts"]["approved"], 1)
        self.assertEqual(data["status_counts"]["showcase_ready"], 1)

        rv = self.client.get(f"/api/curriculum/readiness/{self.ids['rv']}").json()
        self.assertEqual(rv["status"], "review_required")
        self.assertFalse(rv["quality"]["comparable_improvement_ready"])

        ap = self.client.get(f"/api/curriculum/readiness/{self.ids['ap']}").json()
        self.assertEqual(ap["status"], "approved")
        self.assertFalse(ap["quality"]["comparable_improvement_ready"])

        sc = self.client.get(f"/api/curriculum/readiness/{self.ids['sc']}").json()
        self.assertEqual(sc["status"], "showcase_ready")
        self.assertTrue(sc["quality"]["comparable_improvement_ready"])

        self.assertEqual(self.client.get("/api/curriculum/readiness/9999").status_code, 404)


if __name__ == "__main__":
    unittest.main()
