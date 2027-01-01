"""Focused tests for SAARTHI's reusable Batch Curriculum Authoring Pipeline."""
from __future__ import annotations

import unittest

from app.content.authoring_pipeline import (
    build_draft_package,
    laws_of_motion_to_package,
    validate_draft_package,
)


class AuthoringPipelineTests(unittest.TestCase):
    def test_laws_of_motion_poc_passes_reusable_pipeline(self):
        pkg, report = laws_of_motion_to_package()
        self.assertTrue(report.valid, f"Unexpected validation errors: {report.errors}")
        self.assertEqual(report.summary["subject"], "physics")
        self.assertEqual(report.summary["class_level"], 11)
        self.assertEqual(report.summary["topic_count"], 4)
        self.assertEqual(report.summary["question_count"], 6)
        self.assertEqual(pkg["status"], "draft")

    def test_reusable_across_pcmb_classes_11_and_12(self):
        for subj, cls, ch in [
            ("mathematics", 12, "Matrices"),
            ("chemistry", 11, "Thermodynamics"),
            ("biology", 12, "Molecular Basis of Inheritance"),
        ]:
            _, report = build_draft_package(
                subject=subj,
                class_level=cls,
                chapter_title=ch,
                provenance=f"SAARTHI internal draft package for {subj} Class {cls} {ch}. Not approved.",
                topics=[{
                    "slug": "intro-topic",
                    "order": 1,
                    "title": f"Introduction to {ch}",
                    "status": "draft",
                    "sources": [f"Draft syllabus scope: {ch}"],
                    "summary": f"Core overview of {ch} awaiting independent subject-expert review.",
                    "learning_objectives": [f"Explain foundational concepts of {ch}."],
                }],
            )
            self.assertTrue(report.valid, f"{subj} failed: {report.errors}")

    def test_rejects_self_approval_anywhere_in_package(self):
        pkg, _ = laws_of_motion_to_package()
        bad = {**pkg, "status": "approved"}
        rep = validate_draft_package(bad)
        self.assertFalse(rep.valid)
        self.assertTrue(any(e.code == "approval_forbidden" for e in rep.errors))

        bad_topic = {**pkg, "topics": [{**pkg["topics"][0], "status": "approved"}]}
        rep_t = validate_draft_package(bad_topic)
        self.assertFalse(rep_t.valid)
        self.assertTrue(any(e.code == "approval_forbidden" for e in rep_t.errors))

    def test_rejects_missing_provenance_and_duplicate_slugs_and_orphans(self):
        _, rep_missing_src = build_draft_package(
            subject="physics",
            class_level=11,
            chapter_title="Work Energy",
            provenance="Internal draft awaiting review.",
            topics=[{
                "slug": "work",
                "order": 1,
                "title": "Work done",
                "status": "draft",
                "sources": ["   "],
                "summary": "Work done by a constant force along a straight line.",
                "learning_objectives": ["Compute W = F d cos theta."],
            }],
        )
        self.assertFalse(rep_missing_src.valid)
        self.assertTrue(any(e.code == "schema_error" for e in rep_missing_src.errors))

        _, rep_dup = build_draft_package(
            subject="chemistry",
            class_level=12,
            chapter_title="Solutions",
            provenance="Internal draft awaiting review.",
            topics=[
                {"slug": "molarity", "order": 1, "title": "Molarity", "status": "draft", "sources": ["Draft"], "summary": "Concentration in moles per litre.", "learning_objectives": ["Compute molarity."]},
                {"slug": "molarity", "order": 2, "title": "Molarity Again", "status": "draft", "sources": ["Draft"], "summary": "Duplicate slug test entry.", "learning_objectives": ["Should fail."]},
            ],
            questions=[
                {"topic_slug": "nonexistent", "status": "draft", "qtype": "numeric", "prompt": "What is the molarity of 1 mol in 1 L?", "expected_numeric": 1.0, "unit": "M", "explanation": "1 / 1 = 1 M.", "sources": ["Draft"]},
            ],
        )
        self.assertFalse(rep_dup.valid)
        codes = {e.code for e in rep_dup.errors}
        self.assertIn("duplicate_topic_slug", codes)
        self.assertIn("orphan_topic_slug", codes)

    def test_warns_on_missing_numeric_unit_and_rejects_unsupported_subject_or_class(self):
        _, rep_unit = build_draft_package(
            subject="mathematics",
            class_level=11,
            chapter_title="Sets",
            provenance="Internal draft awaiting review.",
            topics=[{"slug": "sets-intro", "order": 1, "title": "Sets intro", "status": "draft", "sources": ["Draft"], "summary": "Well-defined collection of objects.", "learning_objectives": ["Identify sets."]}],
            questions=[{"topic_slug": "sets-intro", "status": "draft", "qtype": "numeric", "prompt": "How many elements are in {1, 2, 3}?", "expected_numeric": 3.0, "explanation": "There are 3 distinct elements.", "sources": ["Draft"]}],
        )
        self.assertTrue(rep_unit.valid)
        self.assertTrue(any(w.code == "missing_unit" for w in rep_unit.warnings))

        _, rep_bad_subj = build_draft_package(
            subject="history",
            class_level=10,
            chapter_title="Unsupported",
            provenance="Internal draft awaiting review.",
            topics=[],
        )
        self.assertFalse(rep_bad_subj.valid)

    def test_import_draft_endpoint_idempotency_rbac_and_student_isolation(self):
        from fastapi.testclient import TestClient
        from sqlalchemy import create_engine, select
        from sqlalchemy.orm import sessionmaker
        from sqlalchemy.pool import StaticPool

        from app.content_access import approved_content, approved_questions
        from app.db import Base, get_db
        from app.main import app
        from app.models import (
            Availability, Chapter, ContentStatus, Question, QuestionKind,
            Role, Subject, Topic, TopicContent, User,
        )
        from app.routers.review import require_reviewer
        from app.deps import get_current_user

        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(engine)
        SessionLocal = sessionmaker(bind=engine)
        db = SessionLocal()
        subj = Subject(slug="physics", name="Physics", name_hi="भौतिक विज्ञान")
        db.add(subj)
        db.flush()
        ch = Chapter(subject_id=subj.id, class_level=11, number=4, slug="laws-of-motion", title="Laws of Motion", availability=Availability.under_development)
        db.add(ch)
        student = User(id=1, email="stu@test.app", display_name="Stu", password_hash="x", role=Role.student, class_level=11)
        reviewer = User(id=2, email="rev@test.app", display_name="Rev", password_hash="x", role=Role.reviewer, class_level=11)
        db.add_all([student, reviewer])
        db.commit()

        app.dependency_overrides[get_db] = lambda: db
        client = TestClient(app)
        hdr = {"X-Requested-With": "saarthi"}
        pkg, _ = laws_of_motion_to_package()

        try:
            # 1. Student blocked with 403
            app.dependency_overrides[get_current_user] = lambda: student
            r_stu = client.post("/api/review/import-draft", headers=hdr, json=pkg)
            self.assertEqual(r_stu.status_code, 403)

            # 2. Reviewer invalid / self-approved package rejected with 422 before write
            app.dependency_overrides[get_current_user] = lambda: reviewer
            app.dependency_overrides[require_reviewer] = lambda: reviewer
            r_bad = client.post("/api/review/import-draft", headers=hdr, json={**pkg, "status": "approved"})
            self.assertEqual(r_bad.status_code, 422)
            self.assertEqual(db.query(Topic).count(), 0)

            # 3. First valid import creates 4 topics & 6 questions strictly as DRAFT
            r1 = client.post("/api/review/import-draft", headers=hdr, json=pkg)
            self.assertEqual(r1.status_code, 200)
            b1 = r1.json()
            self.assertEqual(b1["status"], "draft")
            self.assertEqual(b1["topics_created"], 4)
            self.assertEqual(b1["topics_skipped"], 0)
            self.assertEqual(b1["questions_created"], 6)
            self.assertEqual(b1["questions_skipped"], 0)

            # 4. Second import is idempotent (zero duplicates created)
            r2 = client.post("/api/review/import-draft", headers=hdr, json=pkg)
            self.assertEqual(r2.status_code, 200)
            b2 = r2.json()
            self.assertEqual(b2["topics_created"], 0)
            self.assertEqual(b2["topics_skipped"], 4)
            self.assertEqual(b2["questions_created"], 0)
            self.assertEqual(b2["questions_skipped"], 6)
            self.assertEqual(db.query(Topic).count(), 4)
            self.assertEqual(db.query(Question).count(), 6)

            # 5. Student content-access helpers expose ZERO draft rows
            for tc in db.scalars(select(TopicContent)).all():
                self.assertEqual(tc.status, ContentStatus.draft)
                self.assertIsNone(approved_content(db, tc.topic_id, "en"))
                self.assertEqual(approved_questions(db, tc.topic_id, QuestionKind.practice), [])
        finally:
            app.dependency_overrides.clear()
            db.close()
            engine.dispose()


if __name__ == "__main__":
    unittest.main()
