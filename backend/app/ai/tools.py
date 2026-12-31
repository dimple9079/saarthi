"""Centralized typed tool registry for SAARTHI's multi-step agent orchestrator.

Security invariants:
- Strict allowlist of approved tools with typed Pydantic argument schemas.
- Approved-content gate checks on every topic-targeted tool.
- Student ownership checks on every student-scoped query.
- Zero arbitrary URLs, SQL, shell commands, or unrestricted model-generated tool names.
- Never auto-executes consequential actions (assessment submission, account deletion, logout).
"""
from dataclasses import dataclass
from typing import Callable, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.adaptive import compute_adaptive_summary
from app.content_access import topic_ids_with_approved_content
from app.models import Chapter, ContentStatus, MockExam, Question, QuestionKind, Topic, User

RiskLevel = Literal["read_only", "reversible", "consequential"]


class TopicToolArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic_id: int = Field(gt=0)


class TeacherToolArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic_id: int = Field(gt=0)
    question: str | None = Field(default=None, max_length=300)


class EmptyToolArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")


@dataclass(frozen=True)
class ToolSpec:
    name: str
    risk: RiskLevel
    schema: type[BaseModel]
    runner: Callable[[Session, User, BaseModel], dict]


def _require_approved_topic(db: Session, topic_id: int) -> Topic:
    approved_ids = topic_ids_with_approved_content(db)
    if topic_id not in approved_ids:
        raise ValueError(f"Topic {topic_id} is not an approved learning topic.")
    topic = db.scalar(
        select(Topic)
        .where(Topic.id == topic_id)
        .options(joinedload(Topic.chapter).joinedload(Chapter.subject))
    )
    if topic is None:
        raise ValueError(f"Topic {topic_id} not found.")
    return topic


def _run_open_topic(db: Session, _user: User, args: BaseModel) -> dict:
    a = args  # type: TopicToolArgs
    t = _require_approved_topic(db, a.topic_id)
    return {
        "topic_id": t.id,
        "title": t.title,
        "subject": t.chapter.subject.slug,
        "class_level": t.chapter.class_level,
        "route": f"/topics/{t.id}",
    }


def _run_ask_teacher(db: Session, _user: User, args: BaseModel) -> dict:
    a = args  # type: TeacherToolArgs
    t = _require_approved_topic(db, a.topic_id)
    return {
        "topic_id": t.id,
        "title": t.title,
        "question": (a.question or f"Explain {t.title} simply.").strip()[:300],
        "route": f"/topics/{t.id}/ask",
        "grounded": True,
    }


def _run_open_practice(db: Session, _user: User, args: BaseModel) -> dict:
    a = args  # type: TopicToolArgs
    t = _require_approved_topic(db, a.topic_id)
    count = db.scalar(
        select(func.count(Question.id)).where(
            Question.topic_id == t.id,
            Question.kind == QuestionKind.practice,
            Question.status == ContentStatus.approved,
        )
    ) or 0
    return {
        "topic_id": t.id,
        "title": t.title,
        "practice_count": int(count),
        "route": f"/topics/{t.id}/practice",
    }


def _run_open_assessment(db: Session, _user: User, args: BaseModel) -> dict:
    a = args  # type: TopicToolArgs
    t = _require_approved_topic(db, a.topic_id)
    count = db.scalar(
        select(func.count(Question.id)).where(
            Question.topic_id == t.id,
            Question.kind == QuestionKind.assessment,
            Question.status == ContentStatus.approved,
        )
    ) or 0
    return {
        "topic_id": t.id,
        "title": t.title,
        "assessment_count": int(count),
        "route": f"/topics/{t.id}/assessment",
        "submit_requires_confirmation": True,
    }


def _run_progress(db: Session, user: User, _args: BaseModel) -> dict:
    summary = compute_adaptive_summary(db, user)
    return {
        "evidence_topics": sum(1 for t in summary.topics if t.has_evidence),
        "needs_review_count": sum(1 for t in summary.topics if t.status == "needs_review"),
        "recommendation_count": len(summary.recommendations),
        "route": "/progress",
    }


def _run_adaptive_recommendations(db: Session, user: User, _args: BaseModel) -> dict:
    summary = compute_adaptive_summary(db, user)
    recs = [
        {"topic_id": r.topic_id, "kind": r.kind, "reason": r.reason[:160]}
        for r in summary.recommendations[:3]
    ]
    return {"recommendations": recs, "count": len(recs), "route": "/progress"}


def _run_open_exams(db: Session, user: User, _args: BaseModel) -> dict:
    count = db.scalar(select(func.count(MockExam.id)).where(MockExam.user_id == user.id)) or 0
    return {"exam_count": int(count), "route": "/exams"}


def _run_open_stem(_db: Session, _user: User, _args: BaseModel) -> dict:
    return {"route": "/stem", "deterministic": True}


TOOL_REGISTRY: dict[str, ToolSpec] = {
    "open_topic": ToolSpec("open_topic", "read_only", TopicToolArgs, _run_open_topic),
    "ask_teacher": ToolSpec("ask_teacher", "reversible", TeacherToolArgs, _run_ask_teacher),
    "open_practice": ToolSpec("open_practice", "reversible", TopicToolArgs, _run_open_practice),
    "open_assessment": ToolSpec("open_assessment", "reversible", TopicToolArgs, _run_open_assessment),
    "progress": ToolSpec("progress", "read_only", EmptyToolArgs, _run_progress),
    "adaptive_recommendations": ToolSpec("adaptive_recommendations", "read_only", EmptyToolArgs, _run_adaptive_recommendations),
    "open_exams": ToolSpec("open_exams", "read_only", EmptyToolArgs, _run_open_exams),
    "open_stem": ToolSpec("open_stem", "read_only", EmptyToolArgs, _run_open_stem),
}


def validate_tool_call(tool_name: str, raw_args: dict | None) -> tuple[ToolSpec, BaseModel]:
    spec = TOOL_REGISTRY.get(tool_name)
    if spec is None:
        raise ValueError(f"Tool '{tool_name}' is not in the allowed registry.")
    try:
        parsed = spec.schema.model_validate(raw_args or {})
    except ValidationError as exc:
        raise ValueError(f"Invalid arguments for tool '{tool_name}': {exc.errors()[0]['msg']}") from exc
    return spec, parsed


def execute_tool(db: Session, user: User, tool_name: str, raw_args: dict | None) -> dict:
    spec, parsed = validate_tool_call(tool_name, raw_args)
    return spec.runner(db, user, parsed)
