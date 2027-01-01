"""Authenticated FastAPI router for deterministic & persistent Advanced STEM Intelligence."""
from __future__ import annotations

import re
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_student
from app.models import StemInteraction, User
from app.stem.engine import StemError, check_explanation_consistency
from app.stem.solvers import (
    analyze_graph_points,
    balance_chemical_equation,
    solve_force,
    solve_half_life,
    solve_kinematics,
    solve_math_expression,
    solve_matrix_multiply,
    solve_ohms_law,
    solve_polynomial_derivative,
    solve_punnett_monohybrid,
    solve_quadratic,
)

router = APIRouter(prefix="/api/stem", tags=["stem"])

ProblemType = Literal[
    "math_expression",
    "math_quadratic",
    "math_derivative",
    "matrix_multiply",
    "physics_kinematics",
    "physics_ohms_law",
    "physics_force",
    "chemistry_balance",
    "chemistry_half_life",
    "biology_punnett",
    "graph_analyze",
]


class StemSolveIn(BaseModel):
    problem_type: ProblemType
    topic_id: int | None = None
    request_key: str | None = Field(default=None, min_length=1, max_length=64)
    expression: str | None = Field(default=None, max_length=240)
    a: float | None = None
    b: float | None = None
    c: float | None = None
    coefficients: list[float] | None = Field(default=None, max_length=12)
    evaluate_at: float | None = None
    matrix_a: list[list[float]] | None = Field(default=None, max_length=10)
    matrix_b: list[list[float]] | None = Field(default=None, max_length=10)
    u: float | None = None
    v: float | None = None
    t: float | None = None
    voltage: float | None = None
    current: float | None = None
    resistance: float | None = None
    mass_kg: float | None = None
    acceleration_ms2: float | None = None
    equation: str | None = Field(default=None, max_length=240)
    order: int | None = Field(default=None, ge=0, le=1)
    rate_constant: float | None = None
    initial_conc: float | None = None
    parent1: str | None = Field(default=None, max_length=8)
    parent2: str | None = Field(default=None, max_length=8)
    points: list[tuple[float, float]] | None = Field(default=None, max_length=200)
    x_label: str = Field(default="x", max_length=40)
    y_label: str = Field(default="y", max_length=40)


class StepUpdateIn(BaseModel):
    step_index: int = Field(ge=0, le=50)


class AttemptIn(BaseModel):
    answer: str = Field(min_length=1, max_length=240)


class CheckExplanationIn(BaseModel):
    explanation: str = Field(min_length=1, max_length=2000)


def _serialize(row: StemInteraction) -> dict:
    return {
        "interaction_id": row.id,
        "topic_id": row.topic_id,
        "subject": row.subject,
        "problem_type": row.problem_type,
        "params": row.params or {},
        "answer": row.answer,
        "unit": row.unit,
        "spoken_summary": row.spoken_summary,
        "steps": row.steps or [],
        "step_index": row.step_index,
        "event_type": row.event_type,
        "student_attempt": row.student_attempt,
        "is_correct": row.is_correct,
        "verified": True,
        "source": "deterministic_solver",
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


def _owned(interaction_id: int, db: Session, user: User) -> StemInteraction:
    row = db.get(StemInteraction, interaction_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "STEM interaction not found.")
    return row


@router.get("/capabilities")
def stem_capabilities(_: User = Depends(require_student)) -> dict:
    return {
        "source": "deterministic_solver",
        "subjects": {
            "mathematics": ["math_expression", "math_quadratic", "math_derivative", "matrix_multiply"],
            "physics": ["physics_kinematics", "physics_ohms_law", "physics_force"],
            "chemistry": ["chemistry_balance", "chemistry_half_life"],
            "biology": ["biology_punnett"],
            "graph": ["graph_analyze"],
        },
    }


@router.get("/history")
def stem_history(limit: int = 10, db: Session = Depends(get_db), user: User = Depends(require_student)) -> list[dict]:
    cap = max(1, min(limit, 50))
    rows = db.scalars(
        select(StemInteraction)
        .where(StemInteraction.user_id == user.id)
        .order_by(StemInteraction.updated_at.desc(), StemInteraction.id.desc())
        .limit(cap)
    ).all()
    return [_serialize(r) for r in rows]


@router.get("/latest")
def stem_latest(db: Session = Depends(get_db), user: User = Depends(require_student)) -> dict:
    row = db.scalars(
        select(StemInteraction)
        .where(StemInteraction.user_id == user.id)
        .order_by(StemInteraction.updated_at.desc(), StemInteraction.id.desc())
        .limit(1)
    ).first()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No previous STEM problem found.")
    return _serialize(row)


@router.post("/solve")
def stem_solve(
    data: StemSolveIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
) -> dict:
    req_key = (idempotency_key or data.request_key or "").strip()[:64] or None
    if req_key:
        existing = db.scalars(
            select(StemInteraction).where(
                StemInteraction.user_id == user.id,
                StemInteraction.request_key == req_key,
            )
        ).first()
        if existing is not None:
            out = _serialize(existing)
            out["duplicate"] = True
            return out

    try:
        pt = data.problem_type
        if pt == "math_expression":
            if not data.expression:
                raise StemError("expression is required.")
            sol = solve_math_expression(data.expression)
        elif pt == "math_quadratic":
            if data.a is None or data.b is None or data.c is None:
                raise StemError("Coefficients a, b, and c are required.")
            sol = solve_quadratic(data.a, data.b, data.c)
        elif pt == "math_derivative":
            if not data.coefficients:
                raise StemError("coefficients list is required.")
            sol = solve_polynomial_derivative(data.coefficients, data.evaluate_at)
        elif pt == "matrix_multiply":
            if data.matrix_a is None or data.matrix_b is None:
                raise StemError("matrix_a and matrix_b are required.")
            sol = solve_matrix_multiply(data.matrix_a, data.matrix_b)
        elif pt == "physics_kinematics":
            sol = solve_kinematics(u=data.u, v=data.v, a=data.a, t=data.t)
        elif pt == "physics_ohms_law":
            sol = solve_ohms_law(voltage=data.voltage, current=data.current, resistance=data.resistance)
        elif pt == "physics_force":
            if data.mass_kg is None or data.acceleration_ms2 is None:
                raise StemError("mass_kg and acceleration_ms2 are required.")
            sol = solve_force(data.mass_kg, data.acceleration_ms2)
        elif pt == "chemistry_balance":
            if not data.equation:
                raise StemError("equation is required.")
            sol = balance_chemical_equation(data.equation)
        elif pt == "chemistry_half_life":
            if data.order is None or data.rate_constant is None:
                raise StemError("order and rate_constant are required.")
            sol = solve_half_life(data.order, data.rate_constant, data.initial_conc)
        elif pt == "biology_punnett":
            if not data.parent1 or not data.parent2:
                raise StemError("parent1 and parent2 genotypes are required.")
            sol = solve_punnett_monohybrid(data.parent1, data.parent2)
        elif pt == "graph_analyze":
            if not data.points:
                raise StemError("points list is required.")
            sol = analyze_graph_points(data.points, data.x_label, data.y_label)
        else:
            raise StemError(f"Unsupported problem_type: {pt}")
    except StemError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc

    sol_dict = sol.to_dict()
    row = StemInteraction(
        user_id=user.id,
        topic_id=data.topic_id,
        subject=sol.subject,
        problem_type=sol.problem_type,
        params=data.model_dump(exclude_none=True, exclude={"request_key"}),
        answer=sol.answer,
        unit=sol.unit,
        spoken_summary=sol.spoken_summary,
        steps=sol_dict["steps"],
        step_index=0,
        event_type="solution_requested",
        request_key=req_key,
    )
    try:
        db.add(row)
        db.commit()
        db.refresh(row)
        sol_dict["interaction_id"] = row.id
        sol_dict["step_index"] = row.step_index
        sol_dict["event_type"] = row.event_type
        sol_dict["duplicate"] = False
    except IntegrityError:
        db.rollback()
        if req_key:
            existing = db.scalars(
                select(StemInteraction).where(
                    StemInteraction.user_id == user.id,
                    StemInteraction.request_key == req_key,
                )
            ).first()
            if existing is not None:
                out = _serialize(existing)
                out["duplicate"] = True
                return out
    return sol_dict


@router.patch("/{interaction_id}/step")
def update_step(
    interaction_id: int,
    data: StepUpdateIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
) -> dict:
    row = _owned(interaction_id, db, user)
    max_idx = max(0, len(row.steps or []) - 1)
    row.step_index = min(data.step_index, max_idx)
    if row.event_type == "solution_requested":
        row.event_type = "solution_viewed"
    db.commit()
    db.refresh(row)
    return _serialize(row)


def _norm_answer(text: str) -> str:
    return re.sub(r"\s+", "", text.strip().lower())


@router.post("/{interaction_id}/attempt")
def submit_attempt(
    interaction_id: int,
    data: AttemptIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
) -> dict:
    row = _owned(interaction_id, db, user)
    submitted = _norm_answer(data.answer)
    expected = _norm_answer(row.answer)
    # Exact normalized match (handles optional whitespace around operators/arrows).
    ok = submitted == expected
    row.student_attempt = data.answer.strip()[:240]
    row.is_correct = ok
    row.event_type = "correct" if ok else "attempted"
    db.commit()
    db.refresh(row)
    return _serialize(row)


@router.post("/{interaction_id}/check-explanation")
def verify_explanation(
    interaction_id: int,
    data: CheckExplanationIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
) -> dict:
    row = _owned(interaction_id, db, user)
    return check_explanation_consistency(row.answer, data.explanation)
