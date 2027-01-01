import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.ai.personalize import MisconceptionDiagnosis, UnderstandingProfile
from app.ai.socratic import (
    build_socratic_hint,
    select_adaptive_difficulty,
    select_socratic_response,
)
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
    TopicProgress,
    User,
)


def _profile(**kw) -> UnderstandingProfile:
    base = dict(
        topic_id=1,
        evidence_state="developing",
        confidence="medium",
        misconception_category="none",
        recommended_strategy="detailed",
        strategy_reason="Developing.",
        hints_used=0,
        repeated_mistakes=0,
        practice_attempts=2,
        practice_correct=1,
        stem_attempts=0,
        stem_incorrect=0,
        stem_solutions_viewed=0,
        baseline_percent=None,
        latest_percent=None,
        improvement_delta=None,
    )
    base.update(kw)
    return UnderstandingProfile(**base)


class SocraticEngineUnitTests(unittest.TestCase):
    def test_hint_ladder_no_repeat_and_no_spoiler_before_reveal(self):
        seen = []
        prev = None
        for req in (1, 1, 2, 3, 4):
            h = build_socratic_hint(
                topic_id=1,
                topic_title="Motion in a Straight Line",
                subject_name="Physics",
                question_id=10,
                question_prompt="Find velocity after 5 seconds.",
                hint_level=req,
                previous_hint_level=prev,
                explanation_text="Final answer is 10 m/s because v = u + at.",
                hints_used_total=req,
                reveal_full=False,
            )
            self.assertFalse(h.reveals_answer)
            self.assertNotIn("10 m/s", h.hint)
            if prev is not None and prev < 4:
                self.assertGreater(h.level, prev)
            seen.append(h.level)
            prev = h.level
        self.assertEqual(seen, [1, 2, 3, 4, 4])

        final = build_socratic_hint(
            topic_id=1,
            topic_title="Motion in a Straight Line",
            subject_name="Physics",
            question_id=10,
            question_prompt="Find velocity after 5 seconds.",
            hint_level=4,
            previous_hint_level=4,
            explanation_text="Final answer is 10 m/s because v = u + at.",
            hints_used_total=4,
            reveal_full=True,
        )
        self.assertTrue(final.reveals_answer)
        self.assertEqual(final.level, 5)
        self.assertIn("10 m/s", final.hint)

    def test_subject_specific_cues(self):
        p = build_socratic_hint(topic_id=1, topic_title="Kinematics", subject_name="Physics", question_id=1, question_prompt="q", hint_level=1, previous_hint_level=None, explanation_text="e", hints_used_total=1)
        m = build_socratic_hint(topic_id=1, topic_title="Quadratic", subject_name="Mathematics", question_id=1, question_prompt="q", hint_level=1, previous_hint_level=None, explanation_text="e", hints_used_total=1)
        c = build_socratic_hint(topic_id=1, topic_title="Reactions", subject_name="Chemistry", question_id=1, question_prompt="q", hint_level=1, previous_hint_level=None, explanation_text="e", hints_used_total=1)
        b = build_socratic_hint(topic_id=1, topic_title="Genetics", subject_name="Biology", question_id=1, question_prompt="q", hint_level=1, previous_hint_level=None, explanation_text="e", hints_used_total=1)
        self.assertIn("SI units", p.hint)
        self.assertIn("mathematical rule", m.hint)
        self.assertIn("reactants", c.hint)
        self.assertIn("biological term", b.hint)

    def test_adaptive_difficulty_and_response_matrix(self):
        diag_conc = [MisconceptionDiagnosis(
            topic_id=1, concept="Displacement", category="conceptual_misunderstanding",
            status="suspected", confidence="medium", evidence_refs=[],
            reasoning_summary="r", corrective_strategy="alternative",
        )]
        self.assertEqual(select_adaptive_difficulty(_profile(evidence_state="insufficient_evidence"), []), 1)
        self.assertEqual(select_adaptive_difficulty(_profile(evidence_state="developing"), diag_conc), 1)
        # Mastery with zero hints -> 3; heavy hints -> capped at 2
        self.assertEqual(select_adaptive_difficulty(_profile(evidence_state="demonstrated_mastery", hints_used=0), []), 3)
        self.assertEqual(select_adaptive_difficulty(_profile(evidence_state="demonstrated_mastery", hints_used=3), []), 2)

        # Response matrix
        self.assertEqual(select_socratic_response(_profile(), [], paused=True).stage, "paused")
        self.assertTrue(select_socratic_response(_profile(), [], student_requested_answer=True).reveal_full)
        self.assertEqual(select_socratic_response(_profile(), [], student_requested_simpler=True).recommended_strategy, "simple")
        self.assertEqual(select_socratic_response(_profile(), [], is_correct=True, hints_used_this_question=1).stage, "independent_check")
        self.assertEqual(select_socratic_response(_profile(), [], is_correct=True, hints_used_this_question=0).difficulty, 3)
        self.assertEqual(select_socratic_response(_profile(), [], is_correct=None).ask_clarification, True)
        self.assertEqual(select_socratic_response(_profile(), [], is_correct=False).stage, "hinting")
        self.assertEqual(select_socratic_response(_profile(repeated_mistakes=2), [], is_correct=False).stage, "corrective_explanation")


class SocraticApiAndAgentTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            u = User(email="soc@example.com", password_hash="x", display_name="Soc", role=Role.student, class_level=11)
            subj = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([u, subj])
            db.flush()
            ch = Chapter(subject_id=subj.id, class_level=11, number=2, slug="motion", title="Motion", availability=Availability.available)
            db.add(ch)
            db.flush()
            t_ok = Topic(chapter_id=ch.id, order=1, slug="pos", title="Position and displacement", availability=Availability.available)
            t_draft = Topic(chapter_id=ch.id, order=2, slug="draft", title="Draft", availability=Availability.coming_soon)
            db.add_all([t_ok, t_draft])
            db.flush()
            db.add(TopicContent(
                topic_id=t_ok.id, language="en", version=1, status=ContentStatus.approved,
                authored_by="Test",
                sources=[{"title": "NCERT", "publisher": "NCERT", "url": "https://ncert.nic.in"}],
                body={"summary": "Approved.", "sections": []},
            ))
            q_ok = Question(
                topic_id=t_ok.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="s-q1", order=1, status=ContentStatus.approved,
                prompt="Can displacement be negative?",
                options=[{"id": "a", "text": "Yes"}, {"id": "b", "text": "No"}],
                correct_option="a", explanation="Yes, because displacement is a vector.",
            )
            q_draft = Question(
                topic_id=t_ok.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                slug="s-q2", order=2, status=ContentStatus.review,
                prompt="Draft?", options=[{"id": "a", "text": "Yes"}],
                correct_option="a", explanation="Draft.",
            )
            db.add_all([q_ok, q_draft])
            db.commit()
            self.u_id = u.id
            self.t_ok_id = t_ok.id
            self.t_draft_id = t_draft.id
            self.q_ok_id = q_ok.id
            self.q_draft_id = q_draft.id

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
        self.client = TestClient(app, headers={"X-Requested-With": "saarthi"})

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

    def test_socratic_hint_and_next_endpoints_and_guards(self):
        rn = self.client.post("/api/ai-teacher/socratic/next", json={"topic_id": self.t_ok_id})
        self.assertEqual(rn.status_code, 200)
        self.assertEqual(rn.json()["stage"], "assessing")
        self.assertEqual(rn.json()["difficulty"], 1)

        r1 = self.client.post("/api/ai-teacher/socratic/hint", json={
            "topic_id": self.t_ok_id, "question_id": self.q_ok_id, "hint_level": 1,
        })
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.json()["level"], 1)
        self.assertFalse(r1.json()["reveals_answer"])
        self.assertEqual(r1.json()["hints_used"], 1)

        # Unapproved topic / question -> 404
        self.assertEqual(self.client.post("/api/ai-teacher/socratic/hint", json={
            "topic_id": self.t_draft_id, "question_id": self.q_ok_id, "hint_level": 1,
        }).status_code, 404)
        self.assertEqual(self.client.post("/api/ai-teacher/socratic/hint", json={
            "topic_id": self.t_ok_id, "question_id": self.q_draft_id, "hint_level": 1,
        }).status_code, 404)

        # Central agent controlled socratic_hint tool
        ex = self.client.post("/api/agent/executions", json={
            "request_key": "soc-tool-1",
            "steps": [{"tool": "socratic_hint", "args": {"topic_id": self.t_ok_id, "question_id": self.q_ok_id, "hint_level": 2}}],
        })
        self.assertEqual(ex.status_code, 201, ex.text)
        step = self.client.post(f"/api/agent/executions/{ex.json()['id']}/step").json()
        self.assertEqual(step["status"], "completed")
        self.assertEqual(step["steps"][0]["result"]["level"], 2)
        self.assertEqual(step["steps"][0]["result"]["subject_focus"], "physics")

        with Session(self.engine) as db:
            tp = db.scalar(select(TopicProgress).where(TopicProgress.user_id == self.u_id, TopicProgress.topic_id == self.t_ok_id))
            self.assertEqual(tp.hints_used, 2)

    def test_neuro_symbolic_genai_hint_zero_spoiler_and_grounding_gates(self):
        from app.ai.llm import ChatMessage, LLMUnavailable, set_provider_override
        from app.ai.socratic import build_socratic_hint, hint_leaks_answer

        class FakeProvider:
            name = "fake-reasoning"

            def __init__(self, reply):
                self.reply = reply

            def complete(self, messages: list[ChatMessage], max_tokens: int = 140) -> str:
                if isinstance(self.reply, Exception):
                    raise self.reply
                return self.reply

        # Direct validator checks (MCQ letter, MCQ text, direct & indirect numeric leaks)
        self.assertTrue(hint_leaks_answer("Try computing it; you will get 48 N.", numeric_answer=48.0))
        self.assertTrue(hint_leaks_answer("Since 20 / 4 = 5, think about the units.", numeric_answer=5.0))
        self.assertTrue(hint_leaks_answer("The answer is option b.", correct_option="b"))
        self.assertTrue(hint_leaks_answer("Consider choice b carefully.", correct_option="b"))
        self.assertTrue(hint_leaks_answer("That means inertia of motion applies.", correct_option="a", options=[{"id": "a", "text": "Inertia of motion"}]))
        self.assertFalse(hint_leaks_answer("You used sine for the component down the slope. Which trig function is perpendicular to the surface?", numeric_answer=86.6))
        self.assertFalse(hint_leaks_answer("You multiplied force and mass. Which mathematical operation connects them?", numeric_answer=5.0))

        try:
            # 1. Valid error-specific GenAI hint passes all gates
            good = "You used sine for the component along the slope. Which trig function gives the perpendicular normal reaction?"
            set_provider_override(FakeProvider(good))
            r_ok = build_socratic_hint(
                topic_id=1, topic_title="Inclined planes", subject_name="Physics",
                question_id=10, question_prompt="Find normal reaction for a 10 kg block on a 30 degree incline (g = 10).",
                hint_level=1, previous_hint_level=None, explanation_text="N = mg cos 30 = 86.6 N.",
                hints_used_total=1, student_answer="50", numeric_answer=86.6, use_genai=True,
            )
            self.assertEqual(r_ok.source, "genai_verified")
            self.assertTrue(r_ok.spoiler_checked)
            self.assertFalse(r_ok.reveals_answer)
            self.assertEqual(r_ok.hint, good)

            # 2. Spoiler leak is blocked and replaced with safe static cue
            set_provider_override(FakeProvider("Recall N = mg cos 30, so you should get 86.6 N."))
            r_leak = build_socratic_hint(
                topic_id=1, topic_title="Inclined planes", subject_name="Physics",
                question_id=10, question_prompt="Find normal reaction for a 10 kg block on a 30 degree incline (g = 10).",
                hint_level=1, previous_hint_level=None, explanation_text="N = mg cos 30 = 86.6 N.",
                hints_used_total=1, student_answer="50", numeric_answer=86.6, use_genai=True,
            )
            self.assertEqual(r_leak.source, "genai_fallback_spoiler_blocked")
            self.assertTrue(r_leak.spoiler_checked)
            self.assertNotIn("86.6", r_leak.hint)

            # 3. Invented ungrounded number is blocked
            set_provider_override(FakeProvider("Compare your value to a standard 999 newton reference first. Which direction is normal?"))
            r_badnum = build_socratic_hint(
                topic_id=1, topic_title="Inclined planes", subject_name="Physics",
                question_id=10, question_prompt="Find normal reaction for a 10 kg block on a 30 degree incline (g = 10).",
                hint_level=1, previous_hint_level=None, explanation_text="N = mg cos 30 = 86.6 N.",
                hints_used_total=1, student_answer="50", numeric_answer=86.6, use_genai=True,
            )
            self.assertEqual(r_badnum.source, "genai_fallback_ungrounded")
            self.assertNotIn("999", r_badnum.hint)

            # 4. Provider failure falls back cleanly
            set_provider_override(FakeProvider(LLMUnavailable("down")))
            r_down = build_socratic_hint(
                topic_id=1, topic_title="Inclined planes", subject_name="Physics",
                question_id=10, question_prompt="Find normal reaction for a 10 kg block on a 30 degree incline (g = 10).",
                hint_level=1, previous_hint_level=None, explanation_text="N = mg cos 30 = 86.6 N.",
                hints_used_total=1, student_answer="50", numeric_answer=86.6, use_genai=True,
            )
            self.assertEqual(r_down.source, "deterministic_template")
        finally:
            set_provider_override(None)


if __name__ == "__main__":
    unittest.main()
