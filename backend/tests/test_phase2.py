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
    if q.qtype == QuestionType.mcq:
        return q.correct_option
    if q.qtype == QuestionType.short_answer:
        return q.accepted_answers[0]
    return f"{q.numeric_answer:g}"


def wrong_response(q: Question) -> str:
    if q.qtype == QuestionType.mcq:
        return next(o["id"] for o in q.options if o["id"] != q.correct_option)
    if q.qtype == QuestionType.short_answer:
        return f"not {q.accepted_answers[0]}"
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
            elif q.qtype == QuestionType.short_answer:
                assert q.accepted_answers and q.accepted_answers[0].strip(), q.slug
                assert q.correct_option is None and q.numeric_answer is None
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
    for banned in ("correct_option", "numeric_answer", "accepted_answers", "tolerance", "explanation"):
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


def test_assessment_result_uses_submission_time_question_snapshot(student):
    tid = physics_topic("Motion graphs")
    q = questions(tid, QuestionKind.assessment)[0]
    original = {
        "prompt": q.prompt,
        "explanation": q.explanation,
        "correct_option": q.correct_option,
        "numeric_answer": q.numeric_answer,
        "options": q.options,
        "accepted_answers": q.accepted_answers,
        "tolerance": q.tolerance,
        "unit": q.unit,
        "order": q.order,
    }
    response = correct_response(q)
    submitted = student.post(
        f"/api/topics/{tid}/assessment",
        json={"answers": {q.id: response}},
        headers=HDR,
    )
    assert submitted.status_code == 201, submitted.text
    attempt_id = submitted.json()["id"]
    try:
        with SessionLocal() as db:
            row = db.get(Question, q.id)
            row.prompt = "Changed after this attempt"
            row.explanation = "Changed explanation"
            if row.qtype == QuestionType.mcq:
                row.correct_option = next(o["id"] for o in row.options if o["id"] != original["correct_option"])
            db.commit()
        result = student.get(f"/api/assessment-attempts/{attempt_id}").json()
        review = next(item for item in result["review"] if item["question_id"] == q.id)
        assert review["prompt"] == original["prompt"]
        assert review["explanation"] == original["explanation"]
        if q.qtype == QuestionType.mcq:
            assert review["correct_answer"] == next(
                o["text"] for o in original["options"] if o["id"] == original["correct_option"]
            )
    finally:
        with SessionLocal() as db:
            row = db.get(Question, q.id)
            for name, value in original.items():
                setattr(row, name, value)
            db.commit()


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

    p = FakeProvider()
    llm.set_provider_override(p)
    yield p
    llm.set_provider_override(None)


def ask(c, question, **kw):
    return c.post("/api/ai-teacher/ask", json={"question": question, **kw}, headers=HDR)


def test_voice_quick_explain_uses_approved_passages_for_current_topic(student):
    tid = physics_topic("Motion graphs")
    response = student.post(
        "/api/ai-teacher/ask",
        json={
            "question": "Explain this topic simply.",
            "topic_id": tid,
            "explanation_language": "en",
            "quick_explain": True,
        },
        headers=HDR,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    # With the model disabled, generic wording must still retrieve the current approved topic.
    assert body["outcome"] == "unavailable"
    assert body["lesson_passages"]
    assert all(p["source"]["topic_id"] == tid for p in body["lesson_passages"])


def test_voice_quick_explain_requires_a_topic(student):
    response = student.post(
        "/api/ai-teacher/ask",
        json={"question": "Explain this topic simply.", "quick_explain": True},
        headers=HDR,
    )
    assert response.status_code == 422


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
    fake.reply = "velocity is velocity is velocity is the velocity " * 10
    body = ask(student, "What is velocity?").json()
    assert body["outcome"] == "unavailable" and body["lesson_passages"] and body["answer"] is None


def test_is_degenerate():
    assert is_degenerate("a b c d " * 5)
    assert is_degenerate("ok")
    assert not is_degenerate("Acceleration is the rate of change of velocity with time. Its SI unit is metre per second squared.")


def test_ai_hindi_hinglish_off_by_default_shows_passages(student, fake):
    for q, lang in [("त्वरण क्या है?", "hi"), ("velocity aur speed mein kya difference hai?", "hinglish")]:
        body = ask(student, q, explanation_language=lang).json()
        assert body["outcome"] == "unavailable", (q, body)
        assert "not switched on" in body["message"] and body["lesson_passages"] and body["answer"] is None
    assert fake.calls == []  # retrieval found content, but no unverified generation was attempted


@pytest.fixture
def non_english_verified():
    from app.config import get_settings

    s = get_settings()
    s.llm_non_english_verified = True
    yield
    s.llm_non_english_verified = False


def test_ai_hindi_when_verified_requires_devanagari(student, fake, non_english_verified):
    fake.reply = "त्वरण वेग में परिवर्तन की दर है। इसकी SI इकाई मीटर प्रति सेकंड वर्ग है।\nSources: [1]"
    body = ask(student, "त्वरण क्या है?", explanation_language="hi").json()
    assert body["outcome"] == "answered" and "त्वरण" in body["answer"]
    assert "Hindi" in fake.calls[0][0].content
    fake.reply = "Acceleration is the rate of change of velocity with respect to time.\nSources: [1]"
    body = ask(student, "त्वरण क्या है?", explanation_language="hi").json()
    assert body["outcome"] == "unavailable" and body["answer"] is None


def test_ai_hinglish_when_verified_requires_latin_script(student, fake, non_english_verified):
    fake.reply = "Velocity mein direction hoti hai, speed mein nahi. Speed sirf kitna tez hai batati hai.\nSources: [1]"
    body = ask(student, "velocity aur speed mein kya difference hai?", explanation_language="hinglish").json()
    assert body["outcome"] == "answered"
    fake.reply = "वेग में दिशा होती है और चाल में नहीं होती है, यह अदिश है।\nSources: [1]"
    body = ask(student, "velocity aur speed mein kya difference hai?", explanation_language="hinglish").json()
    assert body["outcome"] == "unavailable"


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


# ---------- language settings and command support ----------


def test_four_language_settings_are_independent(client):
    email = "phase3.lang@example.com"
    r = client.post("/api/auth/register", json={"email": email, "password": "lang-pass-1234", "display_name": "Lang"}, headers=HDR)
    if r.status_code != 201:
        client.post("/api/auth/login", json={"email": email, "password": "lang-pass-1234"}, headers=HDR)
    me = client.get("/api/auth/me").json()
    assert me["voice_command_language"] == "en" and me["voice_response_language"] == "en"
    r = client.patch("/api/auth/me", json={"content_language": "en", "explanation_language": "hinglish",
                                            "voice_command_language": "hi", "voice_response_language": "hinglish"}, headers=HDR)
    assert r.status_code == 200
    me = client.get("/api/auth/me").json()
    assert (me["content_language"], me["explanation_language"], me["voice_command_language"], me["voice_response_language"]) == ("en", "hinglish", "hi", "hinglish")
    # Changing one leaves the others alone.
    client.patch("/api/auth/me", json={"voice_command_language": "hinglish"}, headers=HDR)
    me = client.get("/api/auth/me").json()
    assert me["explanation_language"] == "hinglish" and me["voice_response_language"] == "hinglish" and me["voice_command_language"] == "hinglish"
    # Hinglish is not an academic content language.
    assert client.patch("/api/auth/me", json={"content_language": "hinglish"}, headers=HDR).status_code == 422
    assert client.patch("/api/auth/me", json={"content_language": "mr"}, headers=HDR).status_code == 422
    assert client.patch("/api/auth/me", json={"voice_command_language": "fr"}, headers=HDR).status_code == 422
    r = client.patch("/api/auth/me", json={"voice_command_language": "mr", "voice_response_language": "mr"}, headers=HDR)
    assert r.status_code == 200
    assert r.json()["voice_command_language"] == r.json()["voice_response_language"] == "mr"


def test_available_topics_lists_only_approved(student):
    topics = student.get("/api/available-topics").json()
    assert len(topics) == 11
    assert {t["subject_slug"] for t in topics} == {"physics", "biology", "mathematics", "chemistry"}


def test_every_showcase_topic_has_practice_and_assessment(student):
    for t in student.get("/api/available-topics").json():
        detail = student.get(f"/api/topics/{t['id']}").json()
        assert (detail["practice_count"], detail["assessment_count"]) == (3, 5), t["title"]


def test_ai_invented_numbers_fall_back_to_passages(student, fake):
    # Observed with qwen2.5 1.5B: an invented worked example with numbers that are not in the lessons.
    fake.reply = "Displacement is the change in position. For example, walk 7 metres east and 3 metres west: displacement is 4 metres.\nSources: [1]"
    body = ask(student, "What is displacement?", topic_id=physics_topic("Position and displacement")).json()
    assert body["outcome"] == "unavailable" and body["lesson_passages"], body


def test_ungrounded_numbers_ignores_list_markers():
    from app.ai.teacher import ungrounded_numbers
    ctx = "v = u + at. A body accelerates at 2 m/s² for 5 s."
    assert ungrounded_numbers("1. Use v = u + at.\n2. Put a = 2 and t = 5.", ctx) == set()
    assert ungrounded_numbers("Step 3 multiply 2 by 5 to get 10.", ctx) == {"10"}
    assert ungrounded_numbers("It is −0.76 V.", "E = -0.76 V") == set()
