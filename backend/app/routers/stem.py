"""Authenticated FastAPI router for deterministic & persistent Advanced STEM Intelligence."""
from __future__ import annotations

import re
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.content_access import topic_ids_with_approved_content
from app.db import get_db
from app.deps import get_current_user, require_student
from app.models import StemInteraction, User
from app.stem.engine import StemError, check_explanation_consistency
from app.stem.solvers import (
    analyze_graph_points,
    balance_chemical_equation,
    simulate_experiment,
    solve_3d_line_plane,
    solve_3d_plane_equation,
    solve_angular_momentum_conservation,
    solve_atwood_machine,
    solve_circular_motion,
    solve_conic_circle,
    solve_conic_ellipse,
    solve_conic_hyperbola,
    solve_conic_parabola,
    solve_continuity,
    solve_force,
    solve_gravitation,
    solve_half_life,
    solve_inclined_plane,
    solve_kinematics,
    solve_limit,
    solve_math_expression,
    solve_matrix_multiply,
    solve_moment_of_inertia,
    solve_ohms_law,
    solve_pendulum,
    solve_plane_distance,
    solve_polynomial_derivative,
    solve_polynomial_integral,
    solve_projectile,
    solve_punnett_monohybrid,
    solve_quadratic,
    solve_torque_angular,
    solve_vector_ops,
    solve_work_energy,
)

from collections import defaultdict, deque
router = APIRouter(prefix="/api/stem", tags=["stem"])
_scribe_hits: dict[int, deque[float]] = defaultdict(deque)

ProblemType = Literal[
    "math_expression",
    "math_quadratic",
    "math_derivative",
    "math_integral",
    "math_limit",
    "math_continuity",
    "matrix_multiply",
    "math_circle",
    "math_parabola",
    "math_ellipse",
    "math_hyperbola",
    "math_vectors",
    "math_plane_distance",
    "math_3d_plane",
    "math_3d_line_plane",
    "physics_kinematics",
    "physics_ohms_law",
    "physics_force",
    "physics_projectile",
    "physics_inclined_plane",
    "physics_pendulum",
    "physics_work_energy",
    "physics_circular_motion",
    "physics_gravitation",
    "physics_atwood",
    "physics_torque_angular",
    "physics_moment_of_inertia",
    "physics_angular_conservation",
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
    h: float | None = None
    k: float | None = None
    r: float | None = None
    orientation: str | None = Field(default=None, max_length=20)
    v1: list[float] | None = Field(default=None, max_length=3)
    v2: list[float] | None = Field(default=None, max_length=3)
    point: list[float] | None = Field(default=None, max_length=3)
    normal: list[float] | None = Field(default=None, max_length=3)
    second_normal: list[float] | None = Field(default=None, max_length=3)
    line_point: list[float] | None = Field(default=None, max_length=3)
    line_dir: list[float] | None = Field(default=None, max_length=3)
    d: float | None = None
    x0: float | None = None
    side: str | None = Field(default=None, max_length=12)
    lower: float | None = None
    upper: float | None = None
    shape: str | None = Field(default=None, max_length=32)
    inertia_kgm2: float | None = None
    omega_rads: float | None = None
    i1_kgm2: float | None = None
    omega1_rads: float | None = None
    i2_kgm2: float | None = None
    angle_deg: float | None = None
    mu: float | None = None
    g: float | None = None
    length_m: float | None = None
    force_n: float | None = None
    distance_m: float | None = None
    speed_ms: float | None = None
    height_m: float | None = None
    radius_m: float | None = None
    mass1_kg: float | None = None
    mass2_kg: float | None = None
    m1_kg: float | None = None
    m2_kg: float | None = None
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


class StemSimulateIn(BaseModel):
    experiment_type: Literal[
        "physics_motion",
        "math_derivative_tangent",
        "chemistry_kinetics",
        "biology_population",
    ]
    topic_id: int | None = None
    params: dict = Field(default_factory=dict)
    prediction: str | None = Field(default=None, max_length=240)
    request_key: str | None = Field(default=None, min_length=1, max_length=64)


@router.post("/simulate")
def stem_simulate(
    data: StemSimulateIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_student),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
) -> dict:
    """Run a reproducible, parameter-driven scientific experiment persisted in StemInteraction."""
    req_key = (idempotency_key or data.request_key or "").strip()[:64] or None
    expected_params = {"experiment_type": data.experiment_type, **data.params}
    if req_key:
        existing = db.scalars(
            select(StemInteraction).where(
                StemInteraction.user_id == user.id,
                StemInteraction.request_key == req_key,
            )
        ).first()
        if existing is not None:
            if existing.params != expected_params or existing.topic_id != data.topic_id:
                raise HTTPException(
                    status.HTTP_409_CONFLICT,
                    "This idempotency key was already used for a different experiment.",
                )
            out = _serialize(existing)
            out["duplicate"] = True
            return out

    if data.topic_id is not None and data.topic_id not in set(topic_ids_with_approved_content(db)):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Approved topic not found.")

    try:
        sol = simulate_experiment(data.experiment_type, data.params, data.prediction)
    except (StemError, TypeError, ValueError) as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc

    sol_dict = sol.to_dict()
    row = StemInteraction(
        user_id=user.id,
        topic_id=data.topic_id,
        subject=sol.subject,
        problem_type=sol.problem_type,
        params={"experiment_type": data.experiment_type, **data.params},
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


@router.get("/capabilities")
def stem_capabilities(_: User = Depends(require_student)) -> dict:
    return {
        "source": "deterministic_solver",
        "subjects": {
            "mathematics": [
                "math_expression",
                "math_quadratic",
                "math_derivative",
                "math_integral",
                "math_limit",
                "math_continuity",
                "matrix_multiply",
                "math_circle",
                "math_parabola",
                "math_ellipse",
                "math_hyperbola",
                "math_vectors",
                "math_plane_distance",
                "math_3d_plane",
                "math_3d_line_plane",
            ],
            "physics": [
                "physics_kinematics",
                "physics_ohms_law",
                "physics_force",
                "physics_projectile",
                "physics_inclined_plane",
                "physics_pendulum",
                "physics_work_energy",
                "physics_circular_motion",
                "physics_gravitation",
                "physics_atwood",
                "physics_torque_angular",
                "physics_moment_of_inertia",
                "physics_angular_conservation",
            ],
            "chemistry": ["chemistry_balance", "chemistry_half_life"],
            "biology": ["biology_punnett"],
            "graph": ["graph_analyze"],
        },
        "experiments": [
            "physics_motion",
            "math_derivative_tangent",
            "chemistry_kinetics",
            "biology_population",
        ],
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


def dispatch_stem_solve(data: StemSolveIn):
    """Single canonical deterministic solver dispatcher shared by /api/stem/solve and TOOL_REGISTRY."""
    pt = data.problem_type
    if pt == "math_expression":
        if not data.expression:
            raise StemError("expression is required.")
        return solve_math_expression(data.expression)
    if pt == "math_quadratic":
        if data.a is None or data.b is None or data.c is None:
            raise StemError("Coefficients a, b, and c are required.")
        return solve_quadratic(data.a, data.b, data.c)
    if pt == "math_derivative":
        if not data.coefficients:
            raise StemError("coefficients list is required.")
        return solve_polynomial_derivative(data.coefficients, data.evaluate_at)
    if pt == "matrix_multiply":
        if data.matrix_a is None or data.matrix_b is None:
            raise StemError("matrix_a and matrix_b are required.")
        return solve_matrix_multiply(data.matrix_a, data.matrix_b)
    if pt == "math_circle":
        if data.h is None or data.k is None or data.r is None:
            raise StemError("h, k, and r are required.")
        return solve_conic_circle(data.h, data.k, data.r)
    if pt == "math_parabola":
        if data.a is None:
            raise StemError("Parameter a is required.")
        return solve_conic_parabola(data.a, data.orientation or "y2=4ax")
    if pt == "math_ellipse":
        if data.h is None or data.k is None or data.a is None or data.b is None:
            raise StemError("h, k, a, and b are required.")
        return solve_conic_ellipse(data.h, data.k, data.a, data.b, data.orientation or "horizontal")
    if pt == "math_hyperbola":
        if data.h is None or data.k is None or data.a is None or data.b is None:
            raise StemError("h, k, a, and b are required.")
        return solve_conic_hyperbola(data.h, data.k, data.a, data.b, data.orientation or "horizontal")
    if pt == "math_integral":
        if not data.coefficients:
            raise StemError("coefficients list is required.")
        return solve_polynomial_integral(data.coefficients, data.lower, data.upper)
    if pt == "math_plane_distance":
        if data.point is None or data.normal is None or data.d is None:
            raise StemError("point, normal, and d are required.")
        return solve_plane_distance(data.point, data.normal, data.d)
    if pt == "math_limit":
        if not data.expression or data.x0 is None:
            raise StemError("expression and x0 are required.")
        return solve_limit(data.expression, data.x0, data.side or "both")
    if pt == "math_continuity":
        if not data.expression or data.x0 is None:
            raise StemError("expression and x0 are required.")
        return solve_continuity(data.expression, data.x0)
    if pt == "math_3d_plane":
        if data.point is None or data.normal is None:
            raise StemError("point and normal are required.")
        return solve_3d_plane_equation(data.point, data.normal, data.second_normal)
    if pt == "math_3d_line_plane":
        if data.line_point is None or data.line_dir is None or data.normal is None or data.d is None:
            raise StemError("line_point, line_dir, normal, and d are required.")
        return solve_3d_line_plane(data.line_point, data.line_dir, data.normal, data.d)
    if pt == "math_vectors":
        if data.v1 is None or data.v2 is None:
            raise StemError("v1 and v2 are required.")
        return solve_vector_ops(data.v1, data.v2)
    if pt == "physics_projectile":
        if data.u is None or data.angle_deg is None:
            raise StemError("u and angle_deg are required.")
        return solve_projectile(data.u, data.angle_deg, data.g if data.g is not None else 9.8)
    if pt == "physics_inclined_plane":
        if data.mass_kg is None or data.angle_deg is None:
            raise StemError("mass_kg and angle_deg are required.")
        return solve_inclined_plane(
            data.mass_kg,
            data.angle_deg,
            data.mu if data.mu is not None else 0.0,
            data.g if data.g is not None else 9.8,
        )
    if pt == "physics_pendulum":
        if data.length_m is None:
            raise StemError("length_m is required.")
        return solve_pendulum(data.length_m, data.g if data.g is not None else 9.8)
    if pt == "physics_work_energy":
        if data.mass_kg is None or data.force_n is None or data.distance_m is None:
            raise StemError("mass_kg, force_n, and distance_m are required.")
        return solve_work_energy(
            data.mass_kg,
            data.force_n,
            data.distance_m,
            data.angle_deg if data.angle_deg is not None else 0.0,
            data.speed_ms,
            data.height_m,
            data.g if data.g is not None else 9.8,
        )
    if pt == "physics_circular_motion":
        if data.mass_kg is None or data.radius_m is None or data.speed_ms is None:
            raise StemError("mass_kg, radius_m, and speed_ms are required.")
        return solve_circular_motion(data.mass_kg, data.radius_m, data.speed_ms)
    if pt == "physics_gravitation":
        if data.mass1_kg is None or data.mass2_kg is None or data.distance_m is None:
            raise StemError("mass1_kg, mass2_kg, and distance_m are required.")
        return solve_gravitation(data.mass1_kg, data.mass2_kg, data.distance_m)
    if pt == "physics_atwood":
        if data.m1_kg is None or data.m2_kg is None:
            raise StemError("m1_kg and m2_kg are required.")
        return solve_atwood_machine(data.m1_kg, data.m2_kg, data.g if data.g is not None else 9.8)
    if pt == "physics_torque_angular":
        if data.radius_m is None or data.force_n is None:
            raise StemError("radius_m and force_n are required.")
        return solve_torque_angular(
            data.radius_m,
            data.force_n,
            data.angle_deg if data.angle_deg is not None else 90.0,
            data.inertia_kgm2,
            data.omega_rads,
        )
    if pt == "physics_moment_of_inertia":
        if not data.shape or data.mass_kg is None:
            raise StemError("shape and mass_kg are required.")
        return solve_moment_of_inertia(data.shape, data.mass_kg, data.radius_m, data.length_m)
    if pt == "physics_angular_conservation":
        if data.i1_kgm2 is None or data.omega1_rads is None or data.i2_kgm2 is None:
            raise StemError("i1_kgm2, omega1_rads, and i2_kgm2 are required.")
        return solve_angular_momentum_conservation(data.i1_kgm2, data.omega1_rads, data.i2_kgm2)
    if pt == "physics_kinematics":
        return solve_kinematics(u=data.u, v=data.v, a=data.a, t=data.t)
    if pt == "physics_ohms_law":
        return solve_ohms_law(voltage=data.voltage, current=data.current, resistance=data.resistance)
    if pt == "physics_force":
        if data.mass_kg is None or data.acceleration_ms2 is None:
            raise StemError("mass_kg and acceleration_ms2 are required.")
        return solve_force(data.mass_kg, data.acceleration_ms2)
    if pt == "chemistry_balance":
        if not data.equation:
            raise StemError("equation is required.")
        return balance_chemical_equation(data.equation)
    if pt == "chemistry_half_life":
        if data.order is None or data.rate_constant is None:
            raise StemError("order and rate_constant are required.")
        return solve_half_life(data.order, data.rate_constant, data.initial_conc)
    if pt == "biology_punnett":
        if not data.parent1 or not data.parent2:
            raise StemError("parent1 and parent2 genotypes are required.")
        return solve_punnett_monohybrid(data.parent1, data.parent2)
    if pt == "graph_analyze":
        if not data.points:
            raise StemError("points list is required.")
        return analyze_graph_points(data.points, data.x_label, data.y_label)
    raise StemError(f"Unsupported problem_type: {pt}")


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
        sol = dispatch_stem_solve(data)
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


@router.post("/check-steps")
def check_steps(
    data: dict,
    user: User = Depends(get_current_user),
) -> dict:
    """Deterministically audit a student's multi-step math/physics derivation with zero-spoiler nudge."""
    import time
    from collections import defaultdict, deque
    from pydantic import ValidationError
    from app.stem.scribe_checker import ScribeCheckIn, check_derivation_steps

    now = time.monotonic()
    q = _scribe_hits[user.id]
    while q and now - q[0] > 60.0:
        q.popleft()
    if len(q) >= 30:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many step-check requests. Please wait a minute.")
    q.append(now)
    try:
        parsed = ScribeCheckIn.model_validate(data)
    except ValidationError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, exc.errors()) from exc
    return check_derivation_steps(parsed).model_dump()
