"""Phase 2: practice, assessment, grading and AI Teacher behaviour."""

import pytest
from sqlalchemy import select

from app.ai import llm
from app.ai.llm import LLMUnavailable
from app.ai.retrieval import build_passages
from app.ai.teacher import NO_CONTENT_MESSAGE, is_degenerate
from app.db import SessionLocal
from app.grading import parse_number
from app.models import ContentStatus, Question, QuestionKind, QuestionType, Topic, TopicContent

from conftest import DEMO, HDR

OTHER = {"email": "phase2.other@example.com", "password": "another-pass-123", "display_name": "Other"}


def physics_topic(title: str) -> int:
    with SessionLocal() as db:
        return db.scalars(select(Topic.id).where(Topic.title == title)).one()


def correct_response(q: Question) -> str:
    return q.correct_option if q.qtype == QuestionType.mcq else f"{q.numeric_answer:g}"


def wrong_response(q: Question) -> str:
    if q.qtype == QuestionType.mcq:
        return next(o["id"] for o in q.options if o["id"] != q.correct_option)
    return f"{q.numeric_answer + 1000:g}"


def questions(topic_id: int, kind: QuestionKind) -> list[Question]:
    with SessionLocal() as db:
        qs = list(db.scalars(select(Question).where(Question.topic_id == topic_id, Question.kind == kind).order_by(Question.order)))
        db.expunge_all()
        return qs


# ---------- grading ----------


@pytest.mark.parametrize(
    "raw,expected",
    [("12", 12), ("-2.5", -2.5), ("−2.5", -2.5), ("+20 m", 20), ("11.25 m/s", 11.25), ("3 m/s²", 3), ("0,5", 0.5), (".5", 0.5)],
)
def test_parse_number_accepts(raw, expected):
    assert parse_number(raw) == pytest.approx(expected)


@pytest.mark.parametrize("raw", ["", "abc", "1e999", "five", "nan"])
def test_parse_number_rejects(raw):
    assert parse_number(raw) is None


def test_every_numeric_answer_is_self_consistent():
    """Each seeded question must accept its own stored answer and reject far-off values."""
    with SessionLocal() as db:
        qs = list(db.scalars(select(Question)))
        assert len(qs) >= 40
        from app.grading import grade

        for q in qs:
            assert q.explanation.strip(), q.slug
            assert grade(q, correct_response(q)), q.slug
            assert not grade(q, wrong_response(q)), q.slug
            if q.qtype == QuestionType.numeric:
                assert q.unit is not None, q.slug
                assert q.correct_option is None
            else:
                assert q.correct_option in {o["id"] for o in q.options}, q.slug


# ---------- practice ----------


def test_practice_list_hides_answers(student):
    tid = physics_topic("Acceleration")
    r = student.get(f"/api/topics/{tid}/practice")
    assert r.status_code == 200
    body = r.json()
    assert len(body["questions"]) == 3
    text = r.text
    for banned in ("correct_option", "numeric_answer", "tolerance", "explanation"):
        assert banned not in text


def test_practice_check_grades_and_persists(student):
    tid = physics_topic("Equations of motion")
    q = questions(tid, QuestionKind.practice)[0]
    r = student.post(f"/api/practice/questions/{q.id}/check", json={"response": wrong_response(q)}, headers=HDR)
    assert r.status_code == 200 and r.json()["is_correct"] is False
    assert r.json()["explanation"] and r.json()["correct_answer"]
    r = student.post(f"/api/practice/questions/{q.id}/check", json={"response": correct_response(q)}, headers=HDR)
    assert r.json()["is_correct"] is True
    listed = {x["id"]: x["last_result"] for x in student.get(f"/api/topics/{tid}/practice").json()["questions"]}
    assert listed[q.id] is True


def test_practice_check_rejects_empty_and_assessment_questions(student):
    tid = physics_topic("Acceleration")
    pq = questions(tid, QuestionKind.practice)[0]
    aq = questions(tid, QuestionKind.assessment)[0]
    assert student.post(f"/api/practice/questions/{pq.id}/check", json={"response": "  "}, headers=HDR).status_code == 422
    # Assessment answers must not be checkable one by one through the practice endpoint.
    assert student.post(f"/api/practice/questions/{aq.id}/check", json={"response": "a"}, headers=HDR).status_code == 404


# ---------- assessment ----------


def test_assessment_submit_scores_and_completes_topic(client):
    client.post("/api/auth/login", json=DEMO, headers=HDR)
    tid = physics_topic("Motion graphs")
    qs = questions(tid, QuestionKind.assessment)
    listed = client.get(f"/api/topics/{tid}/assessment").json()
    assert listed["pass_mark_percent"] == 60 and len(listed["questions"]) == 5
    assert "correct_option" not in str(listed) and "numeric_answer" not in str(listed)

    # 2 of 5 correct = 40%: fail, topic not completed by the assessment.
    answers = {q.id: (correct_response(q) if i < 2 else wrong_response(q)) for i, q in enumerate(qs)}
    r = client.post(f"/api/topics/{tid}/assessment", json={"answers": answers}, headers=HDR)
    assert r.status_code == 201, r.text
    res = r.json()
    assert (res["score"], res["total"], res["percent"], res["passed"]) == (2, 5, 40, False)
    assert len(res["review"]) == 5 and all(x["explanation"] for x in res["review"])

    # 3 of 5 = 60%: pass, topic marked complete. One question left unanswered counts as wrong.
    answers = {q.id: correct_response(q) for q in qs[:3]}
    res = client.post(f"/api/topics/{tid}/assessment", json={"answers": answers}, headers=HDR).json()
    assert (res["score"], res["percent"], res["passed"]) == (3, 60, True)
    assert any(x["your_answer"] == "No answer" for x in res["review"])

    # Persisted across a fresh session.
    client.post("/api/auth/logout", headers=HDR)
    client.post("/api/auth/login", json=DEMO, headers=HDR)
    again = client.get(f"/api/topics/{tid}/assessment").json()
    assert len(again["attempts"]) >= 2
    summary = client.get("/api/progress").json()
    assert any(a["topic_id"] == tid and a["passed"] and a["best_score"] == 3 for a in summary["assessments"])
    assert client.get(f"/api/assessment-attempts/{res['id']}").status_code == 200


def test_assessment_rejects_foreign_question_ids(student):
    tid = physics_topic("Acceleration")
    other_q = questions(physics_topic("Speed and velocity"), QuestionKind.assessment)[0]
    r = student.post(f"/api/topics/{tid}/assessment", json={"answers": {other_q.id: "a"}}, headers=HDR)
    assert r.status_code == 422


def test_attempt_not_visible_to_other_user(client):
    client.post("/api/auth/login", json=DEMO, headers=HDR)
    tid = physics_topic("Acceleration")
    attempt_id = client.post(f"/api/topics/{tid}/assessment", json={"answers": {}}, headers=HDR).json()["id"]
    client.post("/api/auth/logout", headers=HDR)
    r = client.post("/api/auth/register", json=OTHER, headers=HDR)
    if r.status_code != 201:
        client.post("/api/auth/login", json={"email": OTHER["email"], "password": OTHER["password"]}, headers=HDR)
    assert client.get(f"/api/assessment-attempts/{attempt_id}").status_code == 404


def test_unapproved_questions_are_never_served(student):
    tid = physics_topic("Acceleration")
    q = questions(tid, QuestionKind.practice)[0]
    with SessionLocal() as db:
        db.get(Question, q.id).status = ContentStatus.review
        db.commit()
    try:
        ids = [x["id"] for x in student.get(f"/api/topics/{tid}/practice").json()["questions"]]
        assert q.id not in ids
        assert student.post(f"/api/practice/questions/{q.id}/check", json={"response": "a"}, headers=HDR).status_code == 404
    finally:
        with SessionLocal() as db:
            db.get(Question, q.id).status = ContentStatus.approved
            db.commit()


# ---------- AI Teacher ----------


class FakeProvider:
    name = "fake"

    def __init__(self, reply="The first equation of motion is v equals u plus a t.\nSources: [1]", error=False):
        self.reply, self.error, self.calls = reply, error, []

    def complete(self, messages, max_tokens=600):
        self.calls.append(messages)
        if self.error:
            raise LLMUnavailable("down")
        return self.reply


@pytest.fixture
def fake():
    from app.routers import ai_teacher

    ai_teacher._recent.clear()
    p = FakeProvider()
    llm.set_provider_override(p)
    yield p
    llm.set_provider_override(None)
    ai_teacher._recent.clear()


def ask(c, question, **kw):
    return c.post("/api/ai-teacher/ask", json={"question": question, **kw}, headers=HDR)


def test_ai_grounded_answer_with_sources(student, fake):
    r = ask(student, "What is the first equation of motion?", topic_id=physics_topic("Equations of motion"))
    body = r.json()
    assert body["outcome"] == "answered", body
    assert "v equals u plus a t" in body["answer"]
    assert body["sources"] and body["sources"][0]["topic_title"] == "Equations of motion"
    assert "[1]" not in body["answer"] and "Sources" not in body["answer"]
    # The prompt carried approved passages.
    assert "v = u + at" in fake.calls[0][1].content


@pytest.mark.parametrize("q", ["What is photosynthesis?", "Explain Newton's third law", "Who won the cricket world cup?"])
def test_ai_no_content_without_calling_llm(student, fake, q):
    body = ask(student, q).json()
    assert body["outcome"] == "no_content"
    assert body["message"] == NO_CONTENT_MESSAGE
    assert fake.calls == []


def test_ai_sentinel_maps_to_no_content(student, fake):
    fake.reply = "NO_ANSWER"
    body = ask(student, "What is acceleration?").json()
    assert body["outcome"] == "no_content" and body["message"] == NO_CONTENT_MESSAGE


def test_ai_unavailable_returns_lesson_passages(student, fake):
    fake.error = True
    body = ask(student, "What is acceleration?").json()
    assert body["outcome"] == "unavailable"
    assert body["lesson_passages"] and body["answer"] is None


def test_ai_disabled_provider_is_unavailable(student):
    from app.routers import ai_teacher

    ai_teacher._recent.clear()
    llm.set_provider_override(llm.DisabledProvider())
    try:
        assert student.get("/api/ai-teacher/status").json()["configured"] is False
        body = ask(student, "What is displacement?").json()
        assert body["outcome"] == "unavailable" and body["lesson_passages"]
        # Lessons keep working without AI.
        assert student.get(f"/api/topics/{physics_topic('Acceleration')}").status_code == 200
    finally:
        llm.set_provider_override(None)


def test_ai_degenerate_output_falls_back(student, fake):
    fake.reply = "वेग अवकाश एक वेग अवकाश के अर्थ है " * 10
    body = ask(student, "What is velocity?", explanation_language="hi").json()
    assert body["outcome"] == "unavailable" and body["lesson_passages"] and body["answer"] is None


def test_is_degenerate():
    assert is_degenerate("a b c d " * 5)
    assert is_degenerate("ok")
    assert not is_degenerate("Acceleration is the rate of change of velocity with time. Its SI unit is metre per second squared.")


def test_ai_hindi_and_hinglish_queries_retrieve(student, fake):
    for q, lang in [("त्वरण क्या है?", "hi"), ("velocity aur speed mein kya difference hai?", "hinglish")]:
        body = ask(student, q, explanation_language=lang).json()
        assert body["outcome"] == "answered", (q, body)
    assert "Hindi" in fake.calls[0][0].content or "हिंदी" in fake.calls[0][0].content


def test_ai_rate_limit(student, fake):
    for _ in range(15):
        assert ask(student, "What is photosynthesis?").status_code == 200
    assert ask(student, "What is photosynthesis?").status_code == 429


def test_ai_input_validation(student, fake):
    assert ask(student, "x").status_code == 422
    assert ask(student, "What is speed?", explanation_language="fr").status_code == 422
    assert ask(student, "What is speed?", topic_id=999999).status_code == 404


def test_unapproved_content_not_in_retrieval_corpus():
    with SessionLocal() as db:
        passages = build_passages(db)
        assert len(passages) > 100
        corpus = "\n".join(p.text for p in passages)
        drafts = list(db.scalars(select(TopicContent).where(TopicContent.status != ContentStatus.approved)))
        assert drafts, "seed should contain at least one unapproved draft"
        for d in drafts:
            assert d.body.get("summary") and d.body["summary"] not in corpus
        approved_topics = {c.topic_id for c in db.scalars(select(TopicContent).where(TopicContent.status == ContentStatus.approved))}
        assert {p.topic_id for p in passages} <= approved_topics
