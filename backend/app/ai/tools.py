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

from datetime import UTC, datetime

from app.adaptive import compute_adaptive_summary
from app.ai import teacher as ai_teacher
from app.ai.improvement import compute_topic_improvement
from app.curriculum_readiness import build_curriculum_readiness
from app.ai.personalize import build_understanding_profile, diagnose_misconceptions, format_profile_for_prompt
from app.ai.socratic import build_socratic_hint
from app.content_access import topic_ids_with_approved_content
from app.models import (
    Chapter,
    ContentStatus,
    MockExam,
    PracticeAnswer,
    Question,
    QuestionKind,
    StemInteraction,
    Subject,
    Topic,
    TopicProgress,
    User,
)
from sqlalchemy import update
from app.stem.solvers import (
    analyze_graph_points,
    balance_chemical_equation,
    solve_force,
    solve_half_life,
    solve_kinematics,
    solve_math_expression,
    solve_ohms_law,
    solve_polynomial_derivative,
    solve_punnett_monohybrid,
    solve_quadratic,
)

RiskLevel = Literal["read_only", "reversible", "consequential"]


class TopicToolArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic_id: int = Field(gt=0)


class TeacherToolArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic_id: int = Field(gt=0)
    question: str | None = Field(default=None, max_length=300)


class TeacherExplainToolArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic_id: int = Field(gt=0)
    question: str = Field(min_length=1, max_length=300)
    explanation_mode: Literal[
        "auto", "simple", "detailed", "example", "exam", "analogy", "guided", "alternative"
    ] = "simple"
    language: Literal["en", "hi", "hinglish"] = "en"


class StemToolArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    problem_type: Literal[
        "math_expression",
        "math_quadratic",
        "math_derivative",
        "physics_kinematics",
        "physics_ohms_law",
        "physics_force",
        "chemistry_balance",
        "chemistry_half_life",
        "biology_punnett",
        "graph_analyze",
    ]
    params: dict = Field(default_factory=dict)
    topic_id: int | None = Field(default=None, gt=0)
    request_key: str | None = Field(default=None, max_length=64)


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
        "evidence_topics": sum(1 for t in summary.diagnoses if t.status != "insufficient_evidence"),
        "needs_review_count": sum(1 for t in summary.diagnoses if t.status == "needs_review"),
        "recommendation_count": len(summary.recommendations),
        "route": "/progress",
    }


def _run_adaptive_recommendations(db: Session, user: User, _args: BaseModel) -> dict:
    summary = compute_adaptive_summary(db, user)
    recs = [
        {"topic_id": r.topic_id, "action_type": r.action_type, "reason": r.reason[:160]}
        for r in summary.recommendations[:3]
    ]
    return {"recommendations": recs, "count": len(recs), "route": "/progress"}


def _run_open_exams(db: Session, user: User, _args: BaseModel) -> dict:
    count = db.scalar(select(func.count(MockExam.id)).where(MockExam.user_id == user.id)) or 0
    return {"exam_count": int(count), "route": "/exams"}


def _run_open_stem(_db: Session, _user: User, _args: BaseModel) -> dict:
    return {"route": "/stem", "deterministic": True}


def _run_teacher_explain(db: Session, user: User, args: BaseModel) -> dict:
    a = args  # type: TeacherExplainToolArgs
    t = _require_approved_topic(db, a.topic_id)
    profile = build_understanding_profile(db, user, t.id)
    student_ctx = format_profile_for_prompt(profile)
    chosen_mode = profile.recommended_strategy if a.explanation_mode == "auto" else a.explanation_mode
    ans = ai_teacher.ask(
        db=db,
        question=a.question,
        language=a.language,
        topic_id=t.id,
        current_topic_title=t.title,
        quick_explain=(chosen_mode == "simple"),
        explanation_mode=chosen_mode,
        student_context=student_ctx,
    )
    return {
        "topic_id": t.id,
        "title": t.title,
        "outcome": ans.outcome,
        "mode": chosen_mode,
        "evidence_state": profile.evidence_state,
        "strategy_reason": profile.strategy_reason,
        "answer": ans.answer,
        "sources": [
            {"topic_id": s.topic_id, "topic_title": s.topic_title, "chapter_title": s.chapter_title, "section": s.section}
            for s in ans.sources
        ],
        "grounded": ans.outcome == "answered",
        "route": f"/topics/{t.id}/ask",
    }


def _run_stem_solve(db: Session, user: User, args: BaseModel) -> dict:
    a = args  # type: StemToolArgs
    if a.topic_id is not None:
        _require_approved_topic(db, a.topic_id)
    p = a.params or {}
    pt = a.problem_type
    if a.request_key:
        existing = db.scalar(
            select(StemInteraction).where(
                StemInteraction.user_id == user.id,
                StemInteraction.request_key == a.request_key,
            )
        )
        if existing is not None:
            return {
                "interaction_id": existing.id,
                "subject": existing.subject,
                "problem_type": existing.problem_type,
                "answer": existing.answer,
                "unit": existing.unit,
                "spoken_summary": existing.spoken_summary,
                "steps": existing.steps,
                "deterministic": True,
                "duplicate": True,
            }
    if pt == "math_expression":
        sol = solve_math_expression(str(p.get("expression", "")))
    elif pt == "math_quadratic":
        sol = solve_quadratic(float(p["a"]), float(p["b"]), float(p["c"]))
    elif pt == "math_derivative":
        sol = solve_polynomial_derivative(list(p["coefficients"]), p.get("evaluate_at"))
    elif pt == "physics_kinematics":
        sol = solve_kinematics(u=p.get("u"), v=p.get("v"), a=p.get("a"), t=p.get("t"))
    elif pt == "physics_ohms_law":
        sol = solve_ohms_law(voltage=p.get("voltage"), current=p.get("current"), resistance=p.get("resistance"))
    elif pt == "physics_force":
        sol = solve_force(float(p["mass_kg"]), float(p["acceleration_ms2"]))
    elif pt == "chemistry_balance":
        sol = balance_chemical_equation(str(p.get("equation", "")))
    elif pt == "chemistry_half_life":
        sol = solve_half_life(int(p["order"]), float(p["rate_constant"]), p.get("initial_conc"))
    elif pt == "biology_punnett":
        sol = solve_punnett_monohybrid(str(p["parent1"]), str(p["parent2"]))
    elif pt == "graph_analyze":
        pts = [(float(x[0]), float(x[1])) for x in p["points"]]
        sol = analyze_graph_points(pts, str(p.get("x_label", "x")), str(p.get("y_label", "y")))
    else:
        raise ValueError(f"Unsupported STEM problem_type: {pt}")

    step_dicts = [
        {"index": s.index, "label": s.label, "expression": s.expression, "explanation": s.explanation}
        for s in sol.steps
    ]
    row = StemInteraction(
        user_id=user.id,
        topic_id=a.topic_id,
        subject=sol.subject,
        problem_type=sol.problem_type,
        params=p,
        answer=sol.answer,
        unit=sol.unit,
        spoken_summary=sol.spoken_summary,
        steps=step_dicts,
        step_index=0,
        event_type="solution_requested",
        request_key=a.request_key,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "interaction_id": row.id,
        "subject": sol.subject,
        "problem_type": sol.problem_type,
        "answer": sol.answer,
        "unit": sol.unit,
        "spoken_summary": sol.spoken_summary,
        "steps": step_dicts,
        "deterministic": True,
        "duplicate": False,
    }


def _run_practice_question(db: Session, user: User, args: BaseModel) -> dict:
    a = args  # type: TopicToolArgs
    t = _require_approved_topic(db, a.topic_id)
    questions = list(
        db.scalars(
            select(Question).where(
                Question.topic_id == t.id,
                Question.kind == QuestionKind.practice,
                Question.status == ContentStatus.approved,
            ).order_by(Question.id)
        ).all()
    )
    if not questions:
        raise ValueError(f"No approved practice questions found for topic {t.id}.")
    seen_ids = set(
        db.scalars(
            select(PracticeAnswer.question_id).where(PracticeAnswer.user_id == user.id)
        ).all()
    )
    picked = next((q for q in questions if q.id not in seen_ids), questions[0])
    # Never expose answer_key here.
    return {
        "topic_id": t.id,
        "question_id": picked.id,
        "qtype": picked.qtype.value if hasattr(picked.qtype, "value") else str(picked.qtype),
        "prompt": picked.prompt,
        "options": picked.options,
        "unit": picked.unit,
        "route": f"/topics/{t.id}/practice",
    }


def _run_exam_status(db: Session, user: User, _args: BaseModel) -> dict:
    exams = list(
        db.scalars(
            select(MockExam).where(MockExam.user_id == user.id).order_by(MockExam.id.desc())
        ).all()
    )
    in_prog = next((e for e in exams if e.status == "in_progress"), None)
    submitted = next((e for e in exams if e.status == "submitted"), None)
    return {
        "total_exams": len(exams),
        "in_progress_exam_id": in_prog.id if in_prog else None,
        "latest_score": submitted.score if submitted else None,
        "latest_passed": submitted.passed if submitted else None,
        "route": "/exams",
    }


def _run_diagnose_misconception(db: Session, user: User, args: BaseModel) -> dict:
    a = args  # type: TopicToolArgs
    t = _require_approved_topic(db, a.topic_id)
    diagnoses = diagnose_misconceptions(db, user, t.id)
    return {
        "topic_id": t.id,
        "title": t.title,
        "count": len(diagnoses),
        "diagnoses": [d.model_dump() for d in diagnoses],
        "route": f"/topics/{t.id}/ask",
    }


class SocraticHintToolArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic_id: int = Field(gt=0)
    question_id: int = Field(gt=0)
    hint_level: int = Field(default=1, ge=1, le=4)
    reveal_full: bool = False


def _run_socratic_hint(db: Session, user: User, args: BaseModel) -> dict:
    a = args  # type: SocraticHintToolArgs
    t = _require_approved_topic(db, a.topic_id)
    q = db.get(Question, a.question_id)
    if q is None or q.topic_id != t.id or q.status != ContentStatus.approved:
        raise ValueError(f"Approved question {a.question_id} not found for topic {t.id}.")
    ch = db.get(Chapter, t.chapter_id)
    subj = db.get(Subject, ch.subject_id) if ch is not None else None
    if not a.reveal_full:
        now = datetime.now(UTC)
        updated = db.execute(
            update(TopicProgress)
            .where(TopicProgress.user_id == user.id, TopicProgress.topic_id == t.id)
            .values(hints_used=TopicProgress.hints_used + 1, last_opened_at=now)
        ).rowcount
        if not updated:
            db.add(TopicProgress(user_id=user.id, topic_id=t.id, hints_used=1, last_opened_at=now))
        db.commit()
    tp = db.scalar(select(TopicProgress).where(TopicProgress.user_id == user.id, TopicProgress.topic_id == t.id))
    return build_socratic_hint(
        topic_id=t.id,
        topic_title=t.title,
        subject_name=subj.name if subj is not None else None,
        question_id=q.id,
        question_prompt=q.prompt,
        hint_level=a.hint_level,
        previous_hint_level=None,
        explanation_text=q.explanation or "",
        hints_used_total=tp.hints_used if tp is not None else 0,
        reveal_full=a.reveal_full,
    ).model_dump()


def _run_learning_improvement(db: Session, user: User, args: BaseModel) -> dict:
    a = args  # type: TopicToolArgs
    t = _require_approved_topic(db, a.topic_id)
    return compute_topic_improvement(db, user, t.id).model_dump()


def _run_curriculum_readiness(db: Session, _user: User, _args: BaseModel) -> dict:
    rep = build_curriculum_readiness(db)
    return {
        "total_chapters": rep.total_chapters,
        "total_topics": rep.total_topics,
        "duplicate_chapter_keys": rep.duplicate_chapter_keys,
        "status_counts": rep.status_counts,
        "cells": [
            {
                "subject_slug": c.subject_slug,
                "class_level": c.class_level,
                "total_chapters": c.total_chapters,
                "status_counts": c.status_counts,
                "showcase_candidates": [
                    {
                        "chapter_id": ch.chapter_id,
                        "title": ch.title,
                        "status": ch.status,
                        "blockers": ch.blockers,
                    }
                    for ch in c.showcase_candidates
                ],
            }
            for c in rep.cells
        ],
        "route": "/readiness",
    }


TOOL_REGISTRY: dict[str, ToolSpec] = {
    "open_topic": ToolSpec("open_topic", "read_only", TopicToolArgs, _run_open_topic),
    "curriculum_readiness": ToolSpec("curriculum_readiness", "read_only", EmptyToolArgs, _run_curriculum_readiness),
    "ask_teacher": ToolSpec("ask_teacher", "reversible", TeacherToolArgs, _run_ask_teacher),
    "teacher_explain": ToolSpec("teacher_explain", "reversible", TeacherExplainToolArgs, _run_teacher_explain),
    "diagnose_misconception": ToolSpec("diagnose_misconception", "read_only", TopicToolArgs, _run_diagnose_misconception),
    "learning_improvement": ToolSpec("learning_improvement", "read_only", TopicToolArgs, _run_learning_improvement),
    "socratic_hint": ToolSpec("socratic_hint", "reversible", SocraticHintToolArgs, _run_socratic_hint),
    "stem_solve": ToolSpec("stem_solve", "reversible", StemToolArgs, _run_stem_solve),
    "practice_question": ToolSpec("practice_question", "reversible", TopicToolArgs, _run_practice_question),
    "open_practice": ToolSpec("open_practice", "reversible", TopicToolArgs, _run_open_practice),
    "open_assessment": ToolSpec("open_assessment", "reversible", TopicToolArgs, _run_open_assessment),
    "progress": ToolSpec("progress", "read_only", EmptyToolArgs, _run_progress),
    "adaptive_recommendations": ToolSpec("adaptive_recommendations", "read_only", EmptyToolArgs, _run_adaptive_recommendations),
    "open_exams": ToolSpec("open_exams", "read_only", EmptyToolArgs, _run_open_exams),
    "exam_status": ToolSpec("exam_status", "read_only", EmptyToolArgs, _run_exam_status),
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
