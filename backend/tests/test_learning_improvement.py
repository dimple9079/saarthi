import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.deps import require_student
from app.main import app
from app.models import (
    AIQueryLog,
    AssessmentAttempt,
    Availability,
    Chapter,
    ContentStatus,
    HintEvent,
    PracticeAnswer,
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


class LearningImprovementTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            u_a = User(email="imp.a@example.com", password_hash="x", display_name="A", role=Role.student, class_level=11)
            u_b = User(email="imp.b@example.com", password_hash="x", display_name="B", role=Role.student, class_level=11)
            subj = Subject(slug="physics", name="Physics", name_hi="भौतिकी", sort_order=1)
            db.add_all([u_a, u_b, subj])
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
            qids = []
            for i in range(6):
                q = Question(
                    topic_id=t_ok.id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                    slug=f"imp-q-{i}", order=i + 1, status=ContentStatus.approved,
                    prompt=f"Q{i+1}?",
                    options=[{"id": "a", "text": "Yes"}, {"id": "b", "text": "No"}],
                    correct_option="a", explanation="Yes.",
                    difficulty="medium",
                )
                db.add(q)
                db.flush()
                qids.append(q.id)
            db.commit()
            self.u_a_id, self.u_b_id = u_a.id, u_b.id
            self.t_ok_id, self.t_draft_id = t_ok.id, t_draft.id
            self.qids = qids
            self.active_user_id = u_a.id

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

    def _seed_answers(self, baseline_results: list[bool], followup_results: list[bool], repeat_baseline_qids: bool = False):
        with Session(self.engine) as db:
            for idx, ok in enumerate(baseline_results):
                db.add(PracticeAnswer(
                    user_id=self.u_a_id, question_id=self.qids[idx], topic_id=self.t_ok_id,
                    response="a" if ok else "b", is_correct=ok, request_key=f"b-{idx}-{len(followup_results)}",
                ))
            for idx, ok in enumerate(followup_results):
                qid = self.qids[idx] if repeat_baseline_qids else self.qids[3 + idx]
                db.add(PracticeAnswer(
                    user_id=self.u_a_id, question_id=qid, topic_id=self.t_ok_id,
                    response="a" if ok else "b", is_correct=ok, request_key=f"f-{idx}-{int(repeat_baseline_qids)}",
                ))
            db.commit()

    def _clear_answers(self):
        with Session(self.engine) as db:
            db.query(PracticeAnswer).delete()
            db.query(HintEvent).delete()
            db.query(TopicProgress).delete()
            db.query(AIQueryLog).delete()
            db.commit()

    def test_all_five_classifications_and_non_overlapping_guard(self):
        # 1. Insufficient evidence (0 answers)
        r0 = self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()
        self.assertEqual(r0["status"], "insufficient_evidence")
        self.assertIsNone(r0["delta_percent"])
        self.assertEqual(r0["confidence"], "none")

        # 2. Repeated baseline questions in follow-up MUST remain insufficient_evidence
        self._seed_answers([False, False, False], [True, True, True], repeat_baseline_qids=True)
        r_rep = self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()
        self.assertEqual(r_rep["status"], "insufficient_evidence")
        self.assertEqual(r_rep["followup"]["sample_size"], 0)

        # 3. improvement_observed (0% -> 100%, delta +100%)
        self._clear_answers()
        self._seed_answers([False, False, False], [True, True, True])
        r_imp = self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()
        self.assertEqual(r_imp["status"], "improvement_observed")
        self.assertEqual(r_imp["delta_percent"], 100.0)
        self.assertFalse(r_imp["independent_mastery_proven"])

        # 4. no_measurable_improvement (33.3% -> 33.3%)
        self._clear_answers()
        self._seed_answers([True, False, False], [True, False, False])
        self.assertEqual(self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()["status"], "no_measurable_improvement")

        # 5. performance_declined (100% -> 33.3%)
        self._clear_answers()
        self._seed_answers([True, True, True], [True, False, False])
        self.assertEqual(self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()["status"], "performance_declined")

    def test_interventions_hint_caveat_isolation_and_agent_tool(self):
        self._seed_answers([False, False, True], [True, True, True])
        with Session(self.engine) as db:
            db.add(TopicProgress(user_id=self.u_a_id, topic_id=self.t_ok_id, hints_used=2))
            db.add(HintEvent(user_id=self.u_a_id, topic_id=self.t_ok_id, request_key="hk-1"))
            db.add(AIQueryLog(
                user_id=self.u_a_id, topic_id=self.t_ok_id, question="Why?",
                explanation_language="en", outcome="answered", source_topic_ids=[self.t_ok_id],
            ))
            db.commit()

        r = self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()
        self.assertTrue(r["interventions"]["has_hint_assistance"])
        self.assertEqual(r["interventions"]["hints_used"], 2)
        self.assertEqual(r["interventions"]["ai_explanations"], 1)
        self.assertIn("not labeled as independent mastery", r["caveat"])

        # Summary endpoint returns Student A's topic; Student B gets empty list
        self.assertEqual(len(self.client.get("/api/ai-teacher/improvement/summary").json()), 1)
        self.active_user_id = self.u_b_id
        self.assertEqual(self.client.get("/api/ai-teacher/improvement/summary").json(), [])

        # Unapproved topic -> 404
        self.assertEqual(self.client.get(f"/api/ai-teacher/improvement/{self.t_draft_id}").status_code, 404)

        # Agent controlled read-only tool
        self.active_user_id = self.u_a_id
        ex = self.client.post("/api/agent/executions", json={
            "request_key": "imp-tool-1",
            "steps": [{"tool": "learning_improvement", "args": {"topic_id": self.t_ok_id}}],
        })
        self.assertEqual(ex.status_code, 201)
        step = self.client.post(f"/api/agent/executions/{ex.json()['id']}/step").json()
        self.assertEqual(step["status"], "completed")
        self.assertEqual(step["steps"][0]["result"]["status"], "improvement_observed")

    def test_unclassified_and_mismatched_difficulty_block_delta(self):
        self._seed_answers([False, False, False], [True, True, True])
        # Unclassified difficulty -> NO directional delta even on same source!
        with Session(self.engine) as db:
            for q in db.query(Question).filter(Question.id.in_(self.qids)).all():
                q.difficulty = None
            db.commit()
        r_un = self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()
        self.assertEqual(r_un["status"], "insufficient_evidence")
        self.assertEqual(r_un["reason_code"], "difficulty_unclassified")
        self.assertEqual(r_un["difficulty_comparability"], "not_tracked")
        self.assertIsNone(r_un["delta_percent"])
        self.assertEqual(r_un["baseline"]["accuracy_percent"], 0.0)
        self.assertEqual(r_un["followup"]["accuracy_percent"], 100.0)

        # Materially different difficulty (easy vs hard) -> NO directional delta!
        with Session(self.engine) as db:
            for qid in self.qids[:3]:
                db.get(Question, qid).difficulty = "easy"
            for qid in self.qids[3:]:
                db.get(Question, qid).difficulty = "hard"
            db.commit()
        r_mis = self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()
        self.assertEqual(r_mis["status"], "insufficient_evidence")
        self.assertEqual(r_mis["reason_code"], "difficulty_mismatch")
        self.assertEqual(r_mis["difficulty_comparability"], "not_comparable")
        self.assertIsNone(r_mis["delta_percent"])

        # Comparable difficulty (medium vs medium) -> valid directional comparison!
        with Session(self.engine) as db:
            for qid in self.qids:
                db.get(Question, qid).difficulty = "medium"
            db.commit()
        r_ok = self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()
        self.assertEqual(r_ok["status"], "improvement_observed")
        self.assertEqual(r_ok["difficulty_comparability"], "comparable")
        self.assertEqual(r_ok["delta_percent"], 100.0)

        # SAME MEAN (2.0 vs 2.0) but DIFFERENT DISTRIBUTIONS (3M vs 1E+1M+1H, TVD=0.667) -> BLOCKED!
        with Session(self.engine) as db:
            for qid in self.qids[:3]:
                db.get(Question, qid).difficulty = "medium"
            db.get(Question, self.qids[3]).difficulty = "easy"
            db.get(Question, self.qids[4]).difficulty = "medium"
            db.get(Question, self.qids[5]).difficulty = "hard"
            db.commit()
        r_same_mean = self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()
        self.assertEqual(r_same_mean["status"], "insufficient_evidence")
        self.assertEqual(r_same_mean["reason_code"], "difficulty_mismatch")
        self.assertEqual(r_same_mean["difficulty_comparability"], "not_comparable")
        self.assertIsNone(r_same_mean["delta_percent"])
        self.assertIn("Total Variation Distance 0.667", r_same_mean["caveat"])

        # Easy-heavy (2E+1M) vs medium-heavy (1E+2M) (TVD=0.333) -> BLOCKED!
        with Session(self.engine) as db:
            db.get(Question, self.qids[0]).difficulty = "easy"
            db.get(Question, self.qids[1]).difficulty = "easy"
            db.get(Question, self.qids[2]).difficulty = "medium"
            db.get(Question, self.qids[3]).difficulty = "easy"
            db.get(Question, self.qids[4]).difficulty = "medium"
            db.get(Question, self.qids[5]).difficulty = "medium"
            db.commit()
        r_shift = self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()
        self.assertEqual(r_shift["status"], "insufficient_evidence")
        self.assertEqual(r_shift["reason_code"], "difficulty_mismatch")
        self.assertIsNone(r_shift["delta_percent"])

        # Medium-heavy (2M+1H) vs hard-heavy (1M+2H) (TVD=0.333) -> BLOCKED!
        with Session(self.engine) as db:
            db.get(Question, self.qids[0]).difficulty = "medium"
            db.get(Question, self.qids[1]).difficulty = "medium"
            db.get(Question, self.qids[2]).difficulty = "hard"
            db.get(Question, self.qids[3]).difficulty = "medium"
            db.get(Question, self.qids[4]).difficulty = "hard"
            db.get(Question, self.qids[5]).difficulty = "hard"
            db.commit()
        r_mh = self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()
        self.assertEqual(r_mh["status"], "insufficient_evidence")
        self.assertEqual(r_mh["reason_code"], "difficulty_mismatch")
        self.assertIsNone(r_mh["delta_percent"])

        # Identical normalized proportions with DIFFERENT sample sizes (1E/1M/1H vs 2E/2M/2H, TVD=0.0) -> COMPARABLE!
        with Session(self.engine) as db:
            db.get(Question, self.qids[0]).difficulty = "easy"
            db.get(Question, self.qids[1]).difficulty = "medium"
            db.get(Question, self.qids[2]).difficulty = "hard"
            extra_diffs = ["easy", "medium", "hard", "easy", "medium", "hard"]
            for idx, d in enumerate(extra_diffs):
                if idx < 3:
                    db.get(Question, self.qids[3 + idx]).difficulty = d
                else:
                    q_ex = Question(
                        topic_id=self.t_ok_id, kind=QuestionKind.practice, qtype=QuestionType.mcq,
                        slug=f"imp-ex-{idx}", order=20 + idx, status=ContentStatus.approved,
                        prompt=f"EX{idx}?", options=[{"id": "a", "text": "Yes"}, {"id": "b", "text": "No"}],
                        correct_option="a", explanation="Yes.", difficulty=d,
                    )
                    db.add(q_ex)
                    db.flush()
                    db.add(PracticeAnswer(
                        user_id=self.u_a_id, question_id=q_ex.id, topic_id=self.t_ok_id,
                        response="a", is_correct=True, request_key=f"ex-f-{idx}",
                    ))
            db.commit()
        r_prop = self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()
        self.assertEqual(r_prop["status"], "improvement_observed")
        self.assertEqual(r_prop["difficulty_comparability"], "comparable")
        self.assertEqual(r_prop["baseline"]["sample_size"], 3)
        self.assertEqual(r_prop["followup"]["sample_size"], 6)
        self.assertEqual(r_prop["delta_percent"], 100.0)

    def test_assessment_item_evidence_and_aggregate_only_rejection(self):
        # 3 approved practice questions for baseline (0/3 = 0%)
        with Session(self.engine) as db:
            for idx in range(3):
                db.add(PracticeAnswer(
                    user_id=self.u_a_id, question_id=self.qids[idx], topic_id=self.t_ok_id,
                    response="b", is_correct=False, request_key=f"ass-b-{idx}",
                ))
            # Aggregate-only AssessmentAttempt (empty answers) MUST be ignored
            db.add(AssessmentAttempt(
                user_id=self.u_a_id, topic_id=self.t_ok_id, score=5, total=5, passed=True, answers=[],
            ))
            db.commit()

        r_agg = self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()
        self.assertEqual(r_agg["status"], "insufficient_evidence")
        self.assertEqual(r_agg["followup"]["sample_size"], 0)
        self.assertIsNone(r_agg["delta_percent"])

        # Add unapproved question and real item-level AssessmentAttempt for follow-up (3 fresh approved Q -> 100%)
        with Session(self.engine) as db:
            q_draft = Question(
                topic_id=self.t_ok_id, kind=QuestionKind.assessment, qtype=QuestionType.mcq,
                slug="imp-draft", order=99, status=ContentStatus.review,
                prompt="Draft?", options=[{"id": "a", "text": "Yes"}],
                correct_option="a", explanation="Draft.",
            )
            db.add(q_draft)
            db.flush()
            db.add(AssessmentAttempt(
                user_id=self.u_a_id,
                topic_id=self.t_ok_id,
                score=4,
                total=4,
                passed=True,
                answers=[
                    {"question_id": self.qids[3], "response": "a", "is_correct": True},
                    {"question_id": self.qids[4], "response": "a", "is_correct": True},
                    {"question_id": self.qids[5], "response": "a", "is_correct": True},
                    {"question_id": q_draft.id, "response": "a", "is_correct": True},  # unapproved -> excluded
                    {"question_id": self.qids[0], "response": "a", "is_correct": True},  # baseline overlap -> excluded
                ],
            ))
            db.commit()

        r_ok = self.client.get(f"/api/ai-teacher/improvement/{self.t_ok_id}").json()
        self.assertEqual(r_ok["status"], "insufficient_evidence")
        self.assertEqual(r_ok["reason_code"], "mixed_evidence_sources")
        self.assertEqual(r_ok["confidence"], "none")
        self.assertEqual(r_ok["baseline"]["sources"], ["practice"])
        self.assertEqual(r_ok["followup"]["sources"], ["assessment"])
        self.assertEqual(r_ok["baseline"]["sample_size"], 3)
        self.assertEqual(r_ok["followup"]["sample_size"], 3)
        self.assertEqual(r_ok["baseline"]["accuracy_percent"], 0.0)
        self.assertEqual(r_ok["followup"]["accuracy_percent"], 100.0)
        self.assertIsNone(r_ok["delta_percent"])
        self.assertFalse(r_ok["independent_mastery_proven"])
        self.assertEqual(r_ok["difficulty_comparability"], "not_tracked")


if __name__ == "__main__":
    unittest.main()
