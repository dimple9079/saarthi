import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.ai.personalize import evaluate_diagnostic_outcome
from app.db import Base, get_db
from app.deps import require_student
from app.main import app
from app.models import (
    Availability,
    Chapter,
    ContentStatus,
    PracticeAnswer,
    Question,
    QuestionKind,
    QuestionType,
    Role,
    StemInteraction,
    Subject,
    Topic,
    TopicContent,
    User,
)


class MisconceptionDiagnosisTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            u_empty = User(email="d.empty@example.com", password_hash="x", display_name="Empty", role=Role.student, class_level=11)
            u_one = User(email="d.one@example.com", password_hash="x", display_name="One", role=Role.student, class_level=11)
            u_stem = User(email="d.stem@example.com", password_hash="x", display_name="Stem", role=Role.student, class_level=11)
            u_conc = User(email="d.conc@example.com", password_hash="x", display_name="Conc", role=Role.student, class_level=11)
            subj = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([u_empty, u_one, u_stem, u_conc, subj])
            db.flush()
            ch = Chapter(
                subject_id=subj.id, class_level=11, number=2, slug="motion",
                title="Motion in a Straight Line", availability=Availability.available,
            )
            db.add(ch)
            db.flush()
            t_ok = Topic(chapter_id=ch.id, order=1, slug="pos-disp", title="Position and displacement", availability=Availability.available)
            t_draft = Topic(chapter_id=ch.id, order=2, slug="draft-d", title="Draft topic", availability=Availability.coming_soon)
            db.add_all([t_ok, t_draft])
            db.flush()
            db.add(TopicContent(
                topic_id=t_ok.id, language="en", version=1, status=ContentStatus.approved,
                authored_by="Test",
                sources=[{"title": "NCERT", "publisher": "NCERT", "url": "https://ncert.nic.in"}],
                body={"summary": "Displacement.", "sections": []},
            ))
            q = Question(
                topic_id=t_ok.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="d-q1", order=1, status=ContentStatus.approved,
                prompt="Can displacement be negative?",
                options=[{"id": "a", "text": "Yes"}, {"id": "b", "text": "No"}],
                correct_option="a", explanation="Yes.",
            )
            db.add(q)
            db.flush()

            # u_empty: ONLY viewed STEM solution
            db.add(StemInteraction(
                user_id=u_empty.id, topic_id=t_ok.id, subject="physics", problem_type="kinematics",
                params={}, answer="10 m/s", spoken_summary="v=10", steps=[],
                event_type="solution_viewed", request_key="e-v-1",
            ))

            # u_one: 1 single wrong practice answer
            db.add(PracticeAnswer(user_id=u_one.id, question_id=q.id, topic_id=t_ok.id, response="b", is_correct=False, request_key="o-1"))

            # u_stem: 2 incorrect STEM attempts only -> calculation_error
            for i in range(2):
                db.add(StemInteraction(
                    user_id=u_stem.id, topic_id=t_ok.id, subject="physics", problem_type="kinematics",
                    params={}, answer="10 m/s", spoken_summary="v=10", steps=[],
                    event_type="attempted", student_attempt="99", is_correct=False, request_key=f"s-{i}",
                ))

            # u_conc: repeated practice mistakes + 2 incorrect STEM attempts -> conceptual_misunderstanding (suspected)
            for i in range(2):
                db.add(PracticeAnswer(user_id=u_conc.id, question_id=q.id, topic_id=t_ok.id, response="b", is_correct=False, request_key=f"c-p-{i}"))
                db.add(StemInteraction(
                    user_id=u_conc.id, topic_id=t_ok.id, subject="physics", problem_type="kinematics",
                    params={}, answer="10 m/s", spoken_summary="v=10", steps=[],
                    event_type="attempted", student_attempt="99", is_correct=False, request_key=f"c-s-{i}",
                ))
            db.commit()

            self.ids = {
                "empty": u_empty.id,
                "one": u_one.id,
                "stem": u_stem.id,
                "conc": u_conc.id,
            }
            self.t_ok_id, self.t_draft_id = t_ok.id, t_draft.id
            self.active_user_id = u_empty.id

        def db_override():
            with Session(self.engine) as db:
                yield db

        def student_override():
            with Session(self.engine) as db:
                return db.get(User, self.active_user_id)

        self.prev_db = app.dependency_overrides.get(get_db)
        self.prev_student = app.dependency_overrides.get(require_student)
        app.dependency_overrides[get_db] = db_override
        app.dependency_overrides[require_student] = student_override
        self.client = TestClient(app)
        self.hdr = {"X-Requested-With": "saarthi"}

    def tearDown(self):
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

    def test_diagnostic_lifecycle_and_evidence_taxonomy(self):
        # Lifecycle helper rules
        self.assertEqual(evaluate_diagnostic_outcome("suspected", True), "rejected")
        self.assertEqual(evaluate_diagnostic_outcome("suspected", None), "inconclusive")
        self.assertEqual(evaluate_diagnostic_outcome("suspected", False), "diagnostic_pending")
        self.assertEqual(evaluate_diagnostic_outcome("diagnostic_pending", False), "confirmed")

        # Viewed-only STEM solution -> no diagnosis
        self.active_user_id = self.ids["empty"]
        self.assertEqual(self.client.get(f"/api/ai-teacher/diagnose/{self.t_ok_id}").json(), [])

        # One ambiguous error -> isolated_error / inconclusive / low
        self.active_user_id = self.ids["one"]
        d_one = self.client.get(f"/api/ai-teacher/diagnose/{self.t_ok_id}").json()
        self.assertEqual(len(d_one), 1)
        self.assertEqual(d_one[0]["category"], "isolated_error")
        self.assertEqual(d_one[0]["status"], "inconclusive")
        self.assertEqual(d_one[0]["confidence"], "low")

        # Repeated STEM mistakes -> calculation_error / suspected / example
        self.active_user_id = self.ids["stem"]
        d_stem = self.client.get(f"/api/ai-teacher/diagnose/{self.t_ok_id}").json()
        self.assertEqual(d_stem[0]["category"], "calculation_error")
        self.assertEqual(d_stem[0]["status"], "suspected")
        self.assertEqual(d_stem[0]["corrective_strategy"], "example")

        # Repeated conceptual mistakes -> suspected (NEVER auto-confirmed!) / alternative
        self.active_user_id = self.ids["conc"]
        d_conc = self.client.get(f"/api/ai-teacher/diagnose/{self.t_ok_id}").json()
        self.assertEqual(d_conc[0]["category"], "conceptual_misunderstanding")
        self.assertEqual(d_conc[0]["status"], "suspected")
        self.assertEqual(d_conc[0]["corrective_strategy"], "alternative")
        self.assertTrue(any("repeated_mistakes=" in ref for ref in d_conc[0]["evidence_refs"]))

        # Unapproved topic returns 404
        self.assertEqual(self.client.get(f"/api/ai-teacher/diagnose/{self.t_draft_id}").status_code, 404)

    def test_central_agent_diagnose_misconception_tool(self):
        self.active_user_id = self.ids["conc"]
        r = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "diag-tool-1",
            "steps": [{"tool": "diagnose_misconception", "args": {"topic_id": self.t_ok_id}}],
        })
        self.assertEqual(r.status_code, 201, r.text)
        res = self.client.post(f"/api/agent/executions/{r.json()['id']}/step", headers=self.hdr).json()
        self.assertEqual(res["status"], "completed")
        out = res["steps"][0]["result"]
        self.assertEqual(out["count"], 1)
        self.assertEqual(out["diagnoses"][0]["category"], "conceptual_misunderstanding")
        self.assertEqual(out["diagnoses"][0]["status"], "suspected")

        # Isolation: u_empty gets 0 diagnoses from the tool
        self.active_user_id = self.ids["empty"]
        r2 = self.client.post("/api/agent/executions", headers=self.hdr, json={
            "request_key": "diag-tool-2",
            "steps": [{"tool": "diagnose_misconception", "args": {"topic_id": self.t_ok_id}}],
        })
        res2 = self.client.post(f"/api/agent/executions/{r2.json()['id']}/step", headers=self.hdr).json()
        self.assertEqual(res2["steps"][0]["result"]["count"], 0)
