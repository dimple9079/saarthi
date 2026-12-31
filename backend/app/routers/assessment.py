from types import SimpleNamespace

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.adaptive import compute_adaptive_summary, order_practice_questions
from app.content_access import approved_questions, topic_has_approved_content
from app.db import get_db
from app.deps import require_student
from app.grading import correct_answer_text, grade, response_text
from app.models import (
    AssessmentAttempt,
    AssessmentDraft,
    ContentStatus,
    PracticeAnswer,
    Question,
    QuestionKind,
    QuestionType,
    Topic,
    TopicProgress,
    User,
)
from app.schemas import (
    AnswerIn,
    AnswerReview,
    AssessmentDraftIn,
    AssessmentDraftOut,
    AssessmentSubmissionIn,
    AssessmentSet,
    AttemptBrief,
    AttemptResult,
    CheckOut,
    PracticeQuestionOut,
    PracticeSet,
    QuestionOut,
)

router = APIRouter(prefix="/api", tags=["practice and assessment"])

PASS_MARK_PERCENT = 60


def _topic_or_404(db: Session, topic_id: int) -> Topic:
    topic = db.get(Topic, topic_id)
    if topic is None or not topic_has_approved_content(db, topic_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Topic not found.")
    return topic


def _q_out(q: Question) -> dict:
    return dict(id=q.id, order=q.order, qtype=q.qtype.value, prompt=q.prompt, options=q.options, unit=q.unit)


@router.get("/topics/{topic_id}/practice", response_model=PracticeSet)
def practice_set(
    topic_id: int,
    adaptive: bool = True,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
):
    topic = _topic_or_404(db, topic_id)
    qs = approved_questions(db, topic_id, QuestionKind.practice)
    last: dict[int, bool] = {}
    for a in db.scalars(
        select(PracticeAnswer)
        .where(PracticeAnswer.user_id == user.id, PracticeAnswer.topic_id == topic_id)
        .order_by(PracticeAnswer.answered_at)
    ):
        last[a.question_id] = a.is_correct

    if not adaptive:
        return PracticeSet(
            topic_id=topic.id,
            topic_title=topic.title,
            questions=[PracticeQuestionOut(**_q_out(q), last_result=last.get(q.id)) for q in qs],
            adaptive_mode=False,
        )

    summary = compute_adaptive_summary(db, user)
    diag = next((d for d in summary.diagnoses if d.topic_id == topic_id), None)
    target_diff = diag.recommended_difficulty if diag else "foundational"
    diag_status = diag.status if diag else "not_assessed"
    ordered, reason = order_practice_questions(qs, last, target_diff, diag_status)
    return PracticeSet(
        topic_id=topic.id,
        topic_title=topic.title,
        questions=[
            PracticeQuestionOut(**_q_out(q), last_result=last.get(q.id), difficulty=diff)
            for q, diff in ordered
        ],
        recommended_difficulty=target_diff,
        selection_reason=reason,
        adaptive_mode=True,
    )


@router.post("/practice/questions/{question_id}/check", response_model=CheckOut)
def check_practice(question_id: int, data: AnswerIn, db: Session = Depends(get_db), user: User = Depends(require_student)):
    q = db.get(Question, question_id)
    if q is None or q.status != ContentStatus.approved or q.kind != QuestionKind.practice:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Question not found.")
    _topic_or_404(db, q.topic_id)
    if not data.response.strip():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Please give an answer before checking.")
    ok = grade(q, data.response)
    db.add(PracticeAnswer(user_id=user.id, question_id=q.id, topic_id=q.topic_id, response=data.response.strip()[:100], is_correct=ok))
    db.commit()
    return CheckOut(
        question_id=q.id,
        is_correct=ok,
        your_answer=response_text(q, data.response),
        correct_answer=correct_answer_text(q),
        explanation=q.explanation,
    )


@router.get("/topics/{topic_id}/offline-package")
def offline_practice_package(topic_id: int, db: Session = Depends(get_db), _: User = Depends(require_student)):
    """Approved MCQ/numeric practice questions for offline provisional grading (never cached in shared SW cache)."""
    topic = _topic_or_404(db, topic_id)
    qs = approved_questions(db, topic_id, QuestionKind.practice)
    items = []
    for q in qs:
        if q.qtype == QuestionType.mcq and q.correct_option:
            items.append({
                "id": q.id,
                "qtype": "mcq",
                "prompt": q.prompt,
                "options": q.options,
                "unit": q.unit,
                "correct_answer": q.correct_option,
            })
        elif q.qtype == QuestionType.numeric and q.numeric_answer is not None:
            items.append({
                "id": q.id,
                "qtype": "numeric",
                "prompt": q.prompt,
                "unit": q.unit,
                "correct_answer": str(q.numeric_answer),
                "tolerance": q.tolerance if q.tolerance is not None else 0.01,
            })
    return {"topic_id": topic.id, "topic_title": topic.title, "practice_questions": items}


def _attempts(db: Session, user: User, topic_id: int) -> list[AssessmentAttempt]:
    return list(
        db.scalars(
            select(AssessmentAttempt)
            .where(AssessmentAttempt.user_id == user.id, AssessmentAttempt.topic_id == topic_id)
            .order_by(AssessmentAttempt.submitted_at.desc())
        )
    )


def _brief(a: AssessmentAttempt) -> AttemptBrief:
    return AttemptBrief(id=a.id, score=a.score, total=a.total, passed=a.passed, submitted_at=a.submitted_at)


@router.get("/topics/{topic_id}/assessment", response_model=AssessmentSet)
def assessment_set(topic_id: int, db: Session = Depends(get_db), user: User = Depends(require_student)):
    topic = _topic_or_404(db, topic_id)
    qs = approved_questions(db, topic_id, QuestionKind.assessment)
    return AssessmentSet(
        topic_id=topic.id,
        topic_title=topic.title,
        pass_mark_percent=PASS_MARK_PERCENT,
        questions=[QuestionOut(**_q_out(q)) for q in qs],
        attempts=[_brief(a) for a in _attempts(db, user, topic_id)],
    )


@router.get("/topics/{topic_id}/assessment/draft", response_model=AssessmentDraftOut)
def get_assessment_draft(topic_id: int, db: Session = Depends(get_db), user: User = Depends(require_student)):
    _topic_or_404(db, topic_id)
    draft = db.scalars(
        select(AssessmentDraft).where(
            AssessmentDraft.user_id == user.id,
            AssessmentDraft.topic_id == topic_id,
        )
    ).first()
    return AssessmentDraftOut(
        topic_id=topic_id,
        answers=draft.answers if draft else {},
        version=draft.version if draft else None,
    )


@router.put("/topics/{topic_id}/assessment/draft", response_model=AssessmentDraftOut)
def save_assessment_draft(topic_id: int, data: AssessmentDraftIn, db: Session = Depends(get_db), user: User = Depends(require_student)):
    _topic_or_404(db, topic_id)
    qs = approved_questions(db, topic_id, QuestionKind.assessment)
    valid_ids = {q.id for q in qs}
    answers = {str(k): str(v).strip()[:100] for k, v in data.answers.items() if k in valid_ids}
    draft = db.scalars(
        select(AssessmentDraft)
        .where(AssessmentDraft.user_id == user.id, AssessmentDraft.topic_id == topic_id)
        .with_for_update()
    ).first()
    if draft is None:
        if data.expected_version is not None:
            raise HTTPException(status.HTTP_409_CONFLICT, "The saved draft changed. Reload it before saving.")
        draft = AssessmentDraft(user_id=user.id, topic_id=topic_id, version=1)
        db.add(draft)
    else:
        if data.expected_version is None or draft.version != data.expected_version:
            db.rollback()
            raise HTTPException(status.HTTP_409_CONFLICT, "The saved draft changed. Reload it before saving.")
        draft.version += 1
    draft.answers = answers
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "The saved draft changed. Reload it before saving.") from exc
    db.refresh(draft)
    return AssessmentDraftOut(topic_id=topic_id, answers={int(k): v for k, v in answers.items()}, version=draft.version)


def _result(db: Session, topic: Topic, attempt: AssessmentAttempt) -> AttemptResult:
    qs = {q.id: q for q in db.scalars(select(Question).where(Question.id.in_([a["question_id"] for a in attempt.answers])))}
    review = []
    for a in attempt.answers:
        snapshot = a.get("question_snapshot")
        if snapshot:
            # New attempts are immutable with respect to later question edits.
            q = SimpleNamespace(
                id=a["question_id"],
                qtype=QuestionType(snapshot["qtype"]),
                **{k: v for k, v in snapshot.items() if k != "qtype"},
            )
        else:
            # Backwards compatibility for attempts submitted before snapshots existed.
            q = qs.get(a["question_id"])
        if q is None:
            continue
        review.append(
            AnswerReview(
                question_id=q.id,
                order=q.order,
                prompt=q.prompt,
                is_correct=a["is_correct"],
                your_answer=response_text(q, a.get("response")),
                correct_answer=correct_answer_text(q),
                explanation=q.explanation,
            )
        )
    return AttemptResult(
        **_brief(attempt).model_dump(),
        topic_id=topic.id,
        topic_title=topic.title,
        percent=round(100 * attempt.score / attempt.total) if attempt.total else 0,
        pass_mark_percent=PASS_MARK_PERCENT,
        review=sorted(review, key=lambda r: r.order),
    )


@router.post("/topics/{topic_id}/assessment", response_model=AttemptResult, status_code=201)
def submit_assessment(topic_id: int, data: AssessmentSubmissionIn, db: Session = Depends(get_db), user: User = Depends(require_student)):
    topic = _topic_or_404(db, topic_id)
    submission_key = str(data.submission_key) if data.submission_key else None
    if submission_key:
        existing = db.scalars(
            select(AssessmentAttempt).where(
                AssessmentAttempt.user_id == user.id,
                AssessmentAttempt.topic_id == topic_id,
                AssessmentAttempt.submission_key == submission_key,
            )
        ).first()
        if existing:
            return _result(db, topic, existing)
    qs = approved_questions(db, topic_id, QuestionKind.assessment)
    if not qs:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This topic has no assessment yet.")
    valid_ids = {q.id for q in qs}
    unknown = set(data.answers) - valid_ids
    if unknown:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Some answers do not belong to this assessment.")
    graded = []
    for q in qs:
        resp = data.answers.get(q.id)
        resp = resp.strip()[:100] if resp else None
        graded.append({
            "question_id": q.id,
            "response": resp,
            "is_correct": grade(q, resp),
            "question_snapshot": {
                "order": q.order,
                "qtype": q.qtype.value,
                "prompt": q.prompt,
                "options": q.options,
                "accepted_answers": q.accepted_answers,
                "correct_option": q.correct_option,
                "numeric_answer": q.numeric_answer,
                "tolerance": q.tolerance,
                "unit": q.unit,
                "explanation": q.explanation,
            },
        })
    score = sum(1 for g in graded if g["is_correct"])
    passed = score * 100 >= PASS_MARK_PERCENT * len(qs)
    attempt = AssessmentAttempt(
        user_id=user.id,
        topic_id=topic_id,
        score=score,
        total=len(qs),
        passed=passed,
        answers=graded,
        submission_key=submission_key,
    )
    db.add(attempt)
    if passed:
        prog = db.scalars(select(TopicProgress).where(TopicProgress.user_id == user.id, TopicProgress.topic_id == topic_id)).first()
        if prog is None:
            prog = TopicProgress(user_id=user.id, topic_id=topic_id)
            db.add(prog)
        if prog.lesson_status != "completed":
            from datetime import UTC, datetime

            prog.lesson_status = "completed"
            prog.completed_at = datetime.now(UTC)
    db.execute(delete(AssessmentDraft).where(AssessmentDraft.user_id == user.id, AssessmentDraft.topic_id == topic_id))
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if submission_key:
            existing = db.scalars(
                select(AssessmentAttempt).where(
                    AssessmentAttempt.user_id == user.id,
                    AssessmentAttempt.topic_id == topic_id,
                    AssessmentAttempt.submission_key == submission_key,
                )
            ).first()
            if existing:
                return _result(db, topic, existing)
        raise
    db.refresh(attempt)
    return _result(db, topic, attempt)


@router.get("/assessment-attempts/{attempt_id}", response_model=AttemptResult)
def get_attempt(attempt_id: int, db: Session = Depends(get_db), user: User = Depends(require_student)):
    attempt = db.get(AssessmentAttempt, attempt_id)
    # Same 404 for missing, another user's, or no-longer-published topic attempts.
    if attempt is None or attempt.user_id != user.id or not topic_has_approved_content(db, attempt.topic_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Result not found.")
    topic = db.get(Topic, attempt.topic_id)
    if topic is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Result not found.")
    return _result(db, topic, attempt)
