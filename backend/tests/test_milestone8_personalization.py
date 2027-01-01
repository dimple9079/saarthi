import unittest
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.ai.llm import ChatMessage, set_provider_override
from app.db import Base, get_db
from app.deps import require_student
from app.main import app
from app.models import (
    AssessmentAttempt,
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


class _GroundedTeacherStub:
    name = "fake:m8"

    def complete(self, messages: list[ChatMessage], max_tokens: int = 220) -> str:
        return "Displacement is the shortest change in position measured in metres according to the approved lesson."


class Milestone8PersonalizationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            ua = User(email="m8.a@example.com", password_hash="x", display_name="A", role=Role.student, class_level=11)
            ub = User(email="m8.b@example.com", password_hash="x", display_name="B", role=Role.student, class_level=11)
            uc = User(email="m8.c@example.com", password_hash="x", display_name="C", role=Role.student, class_level=11)
            ud = User(email="m8.d@example.com", password_hash="x", display_name="D", role=Role.student, class_level=11)
            subj = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([ua, ub, uc, ud, subj])
            db.flush()
            ch = Chapter(
                subject_id=subj.id, class_level=11, number=2, slug="motion",
                title="Motion in a Straight Line", availability=Availability.available,
            )
            db.add(ch)
            db.flush()
            t_ok = Topic(chapter_id=ch.id, order=1, slug="pos-disp", title="Position and displacement", availability=Availability.available)
            t_other = Topic(chapter_id=ch.id, order=3, slug="speed-vel", title="Speed and velocity", availability=Availability.available)
            t_draft = Topic(chapter_id=ch.id, order=2, slug="draft-t", title="Draft topic", availability=Availability.coming_soon)
            db.add_all([t_ok, t_other, t_draft])
            db.flush()
            db.add(TopicContent(
                topic_id=t_other.id, language="en", version=1, status=ContentStatus.approved,
                authored_by="Test",
                sources=[{"title": "NCERT", "publisher": "NCERT", "url": "https://ncert.nic.in"}],
                body={"summary": "Average speed is path length divided by elapsed time.", "sections": []},
            ))
            db.add(TopicContent(
                topic_id=t_ok.id, language="en", version=1, status=ContentStatus.approved,
                authored_by="Test",
                sources=[{"title": "NCERT", "publisher": "NCERT", "url": "https://ncert.nic.in"}],
                body={
                    "summary": "Displacement is the shortest change in position measured in metres. Displacement can be positive, negative, or zero.",
                    "sections": [{"type": "concept", "heading": "Displacement", "text": "Displacement is the shortest change in position measured in metres. Explain displacement as final position minus initial position."}],
                },
            ))
            q = Question(
                topic_id=t_ok.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="q1", order=1, status=ContentStatus.approved,
                prompt="Which quantity can be negative?",
                options=[{"id": "a", "text": "Displacement"}, {"id": "b", "text": "Distance"}],
                correct_option="a", explanation="Displacement is signed.",
            )
            db.add(q)
            db.flush()

            # Student A: 2 repeated wrong practice answers + 2 incorrect STEM attempts
            for i in range(2):
                db.add(PracticeAnswer(user_id=ua.id, question_id=q.id, topic_id=t_ok.id, response="b", is_correct=False, request_key=f"a-p-{i}"))
                db.add(StemInteraction(
                    user_id=ua.id, topic_id=t_ok.id, subject="physics", problem_type="kinematics",
                    params={}, answer="10 m/s", spoken_summary="v is 10", steps=[],
                    event_type="attempted", student_attempt="99", is_correct=False, request_key=f"a-s-{i}",
                ))

            # Student B: zero attempts, ONLY viewed a STEM solution (must NEVER award mastery or invent weakness!)
            db.add(StemInteraction(
                user_id=ub.id, topic_id=t_ok.id, subject="physics", problem_type="kinematics",
                params={}, answer="10 m/s", spoken_summary="v is 10", steps=[],
                event_type="solution_viewed", request_key="b-v-1",
            ))

            # Student C: 1 single ambiguous wrong attempt (must stay unconfirmed!)
            db.add(PracticeAnswer(user_id=uc.id, question_id=q.id, topic_id=t_ok.id, response="b", is_correct=False, request_key="c-p-1"))

            # Student D: baseline 60% -> latest 90% passed assessment (improvement delta +30%)
            now = datetime.now(timezone.utc)
            db.add(AssessmentAttempt(user_id=ud.id, topic_id=t_ok.id, score=3, total=5, passed=False, answers={}, submitted_at=now - timedelta(days=1)))
            db.add(AssessmentAttempt(user_id=ud.id, topic_id=t_ok.id, score=9, total=10, passed=True, answers={}, submitted_at=now))
            db.commit()

            self.ua_id, self.ub_id, self.uc_id, self.ud_id = ua.id, ub.id, uc.id, ud.id
            self.t_ok_id, self.t_draft_id = t_ok.id, t_draft.id
            self.active_user_id = ua.id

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
        set_provider_override(_GroundedTeacherStub())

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

    def test_four_student_profiles_produce_distinct_evidence_based_strategies(self):
        # Student A: probable misconception -> alternative
        self.active_user_id = self.ua_id
        pa = self.client.get(f"/api/ai-teacher/profile/{self.t_ok_id}").json()
        self.assertEqual(pa["evidence_state"], "probable_misconception")
        self.assertEqual(pa["misconception_category"], "repeated_conceptual_error")
        self.assertEqual(pa["recommended_strategy"], "alternative")
        self.assertEqual(pa["confidence"], "medium")

        # Student B: viewed solution only -> insufficient_evidence -> simple
        self.active_user_id = self.ub_id
        pb = self.client.get(f"/api/ai-teacher/profile/{self.t_ok_id}").json()
        self.assertEqual(pb["evidence_state"], "insufficient_evidence")
        self.assertEqual(pb["misconception_category"], "none")
        self.assertEqual(pb["recommended_strategy"], "simple")
        self.assertEqual(pb["confidence"], "none")
        self.assertEqual(pb["stem_solutions_viewed"], 1)

        # Student C: 1 single wrong answer -> unconfirmed_error -> guided
        self.active_user_id = self.uc_id
        pc = self.client.get(f"/api/ai-teacher/profile/{self.t_ok_id}").json()
        self.assertEqual(pc["evidence_state"], "unconfirmed_error")
        self.assertEqual(pc["misconception_category"], "unconfirmed_single_error")
        self.assertEqual(pc["confidence"], "low")
        self.assertEqual(pc["recommended_strategy"], "guided")

        # Student D: mastery with +30% improvement delta -> exam
        self.active_user_id = self.ud_id
        pd = self.client.get(f"/api/ai-teacher/profile/{self.t_ok_id}").json()
        self.assertEqual(pd["evidence_state"], "demonstrated_mastery")
        self.assertEqual(pd["recommended_strategy"], "exam")
        self.assertEqual(pd["improvement_delta"], 30.0)

        # Unapproved topic returns 404
        self.assertEqual(self.client.get(f"/api/ai-teacher/profile/{self.t_draft_id}").status_code, 404)

    def test_auto_strategy_personalizes_and_manual_override_wins(self):
        self.active_user_id = self.ua_id
        auto_r = self.client.post("/api/ai-teacher/ask", headers=self.hdr, json={
            "topic_id": self.t_ok_id,
            "question": "Explain displacement",
            "explanation_mode": "auto",
            "explanation_language": "en",
        })
        self.assertEqual(auto_r.status_code, 200, auto_r.text)
        body = auto_r.json()
        self.assertEqual(body["explanation_mode"], "alternative")
        self.assertEqual(body["evidence_state"], "probable_misconception")
        self.assertIn("alternative mental model", body["strategy_reason"])
        self.assertEqual(body["outcome"], "answered")

        # Manual override wins while keeping student evidence metadata intact
        man_r = self.client.post("/api/ai-teacher/ask", headers=self.hdr, json={
            "topic_id": self.t_ok_id,
            "question": "Explain displacement",
            "explanation_mode": "analogy",
            "explanation_language": "en",
        })
        self.assertEqual(man_r.status_code, 200, man_r.text)
        self.assertEqual(man_r.json()["explanation_mode"], "analogy")
        self.assertEqual(man_r.json()["evidence_state"], "probable_misconception")
