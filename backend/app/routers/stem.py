"""Authenticated FastAPI router for deterministic Advanced STEM Intelligence solvers."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.deps import require_student
from app.models import User
from app.stem.engine import StemError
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

router = APIRouter(prefix="/api/stem", tags=["stem"])

ProblemType = Literal[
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


class StemSolveIn(BaseModel):
    problem_type: ProblemType
    expression: str | None = Field(default=None, max_length=240)
    a: float | None = None
    b: float | None = None
    c: float | None = None
    coefficients: list[float] | None = Field(default=None, max_length=12)
    evaluate_at: float | None = None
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


@router.get("/capabilities")
def stem_capabilities(_: User = Depends(require_student)) -> dict:
    return {
        "source": "deterministic_solver",
        "subjects": {
            "mathematics": ["math_expression", "math_quadratic", "math_derivative"],
            "physics": ["physics_kinematics", "physics_ohms_law", "physics_force"],
            "chemistry": ["chemistry_balance", "chemistry_half_life"],
            "biology": ["biology_punnett"],
            "graph": ["graph_analyze"],
        },
    }


@router.post("/solve")
def stem_solve(data: StemSolveIn, _: User = Depends(require_student)) -> dict:
    try:
        pt = data.problem_type
        if pt == "math_expression":
            if not data.expression:
                raise StemError("expression is required.")
            return solve_math_expression(data.expression).to_dict()
        if pt == "math_quadratic":
            if data.a is None or data.b is None or data.c is None:
                raise StemError("Coefficients a, b, and c are required.")
            return solve_quadratic(data.a, data.b, data.c).to_dict()
        if pt == "math_derivative":
            if not data.coefficients:
                raise StemError("coefficients list is required.")
            return solve_polynomial_derivative(data.coefficients, data.evaluate_at).to_dict()
        if pt == "physics_kinematics":
            return solve_kinematics(u=data.u, v=data.v, a=data.a, t=data.t).to_dict()
        if pt == "physics_ohms_law":
            return solve_ohms_law(voltage=data.voltage, current=data.current, resistance=data.resistance).to_dict()
        if pt == "physics_force":
            if data.mass_kg is None or data.acceleration_ms2 is None:
                raise StemError("mass_kg and acceleration_ms2 are required.")
            return solve_force(data.mass_kg, data.acceleration_ms2).to_dict()
        if pt == "chemistry_balance":
            if not data.equation:
                raise StemError("equation is required.")
            return balance_chemical_equation(data.equation).to_dict()
        if pt == "chemistry_half_life":
            if data.order is None or data.rate_constant is None:
                raise StemError("order and rate_constant are required.")
            return solve_half_life(data.order, data.rate_constant, data.initial_conc).to_dict()
        if pt == "biology_punnett":
            if not data.parent1 or not data.parent2:
                raise StemError("parent1 and parent2 genotypes are required.")
            return solve_punnett_monohybrid(data.parent1, data.parent2).to_dict()
        if pt == "graph_analyze":
            if not data.points:
                raise StemError("points list is required.")
            return analyze_graph_points(data.points, data.x_label, data.y_label).to_dict()
        raise StemError(f"Unsupported problem_type: {pt}")
    except StemError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
