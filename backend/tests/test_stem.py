"""Tests for the deterministic Advanced STEM Intelligence engine and /api/stem endpoints."""
import unittest

from fastapi.testclient import TestClient

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import get_db
from app.deps import require_student
from app.main import app
from app.models import Base, User
from app.stem.engine import StemError, check_explanation_consistency, safe_eval_numeric
from app.stem.solvers import (
    analyze_graph_points,
    balance_chemical_equation,
    simulate_experiment,
    solve_conic_circle,
    solve_conic_parabola,
    solve_force,
    solve_half_life,
    solve_inclined_plane,
    solve_kinematics,
    solve_math_expression,
    solve_matrix_multiply,
    solve_ohms_law,
    solve_pendulum,
    solve_polynomial_derivative,
    solve_projectile,
    solve_punnett_monohybrid,
    solve_quadratic,
    solve_vector_ops,
)


class StemSolverUnitTests(unittest.TestCase):
    def test_safe_eval_rejects_arbitrary_code(self):
        self.assertEqual(safe_eval_numeric("2 + 3 * 4"), 14.0)
        self.assertEqual(safe_eval_numeric("2^3"), 8.0)
        with self.assertRaises(StemError):
            safe_eval_numeric("__import__('os').system('echo hi')")
        with self.assertRaises(StemError):
            safe_eval_numeric("1 / 0")

    def test_math_expression_quadratic_and_derivative(self):
        expr = solve_math_expression("three plus five times two")
        self.assertTrue(expr.verified)
        self.assertEqual(expr.answer, "13")

        q_real = solve_quadratic(1, -5, 6)
        self.assertEqual(q_real.data["nature"], "two_real")
        self.assertEqual(sorted(q_real.data["roots"]), [2.0, 3.0])

        q_eq = solve_quadratic(1, -4, 4)
        self.assertEqual(q_eq.data["nature"], "repeated_real")
        self.assertEqual(q_eq.data["roots"], [2.0])

        q_cx = solve_quadratic(1, 0, 1)
        self.assertEqual(q_cx.data["nature"], "complex_conjugate")

        deriv = solve_polynomial_derivative([5, -3, 2], evaluate_at=4)
        self.assertEqual(deriv.data["slope_value"], 13.0)

    def test_physics_solvers_with_si_units(self):
        kin = solve_kinematics(u=0, a=2, t=5)
        self.assertEqual(kin.data["v"], 10.0)
        self.assertEqual(kin.data["s"], 25.0)
        self.assertIn("m/s", kin.unit or "")

        kin_t = solve_kinematics(u=0, v=10, a=2)
        self.assertEqual(kin_t.data["t"], 5.0)

        ohm = solve_ohms_law(voltage=12, resistance=4)
        self.assertEqual(ohm.data["current"], 3.0)
        self.assertEqual(ohm.data["power"], 36.0)

        force = solve_force(5, 3)
        self.assertEqual(force.data["force"], 15.0)

    def test_chemistry_balancer_nested_parens_and_kinetics(self):
        h2o = balance_chemical_equation("H2 + O2 -> H2O")
        self.assertEqual(h2o.answer, "2H2 + O2 -> 2H2O")
        self.assertEqual(h2o.data["atom_audit"], {"H": 4, "O": 2})

        nested = balance_chemical_equation("Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O")
        self.assertEqual(nested.answer, "3Ca(OH)2 + 2H3PO4 -> Ca3(PO4)2 + 6H2O")
        self.assertEqual(nested.data["atom_audit"]["Ca"], 3)
        self.assertEqual(nested.data["atom_audit"]["O"], 14)

        t1 = solve_half_life(1, 0.69314718056)
        self.assertAlmostEqual(t1.data["half_life"], 1.0, places=3)

        t0 = solve_half_life(0, 0.5, initial_conc=2.0)
        self.assertAlmostEqual(t0.data["half_life"], 2.0, places=3)

    def test_biology_punnett_and_graph_analysis(self):
        cross = solve_punnett_monohybrid("Tt", "Tt")
        self.assertEqual(cross.data["dominant"], 3)
        self.assertEqual(cross.data["recessive"], 1)
        self.assertEqual(cross.data["genotypes"], {"TT": 1, "Tt": 2, "tt": 1})

        g = analyze_graph_points([(0, 0), (1, 2), (2, 4), (3, 6)], x_label="t", y_label="v")
        self.assertEqual(g.data["trend"], "strictly increasing")
        self.assertEqual(g.data["average_slope"], 2.0)

    def test_matrix_multiply_correctness_and_validation(self):
        sol = solve_matrix_multiply([[1, 2, 3], [4, 5, 6]], [[7, 8], [9, 10], [11, 12]])
        self.assertEqual(sol.data["matrix_c"], [[58.0, 64.0], [139.0, 154.0]])
        self.assertEqual(sol.data["rows"], 2)
        self.assertEqual(sol.data["cols"], 2)
        self.assertEqual(sol.answer, "[[58, 64]; [139, 154]]")
        self.assertIn("2 by 2", sol.spoken_summary)
        self.assertIn("Row 1: 58, 64", sol.spoken_summary)
        self.assertEqual(len(sol.steps), 5)  # 1 dimension check + 4 entries

        with self.assertRaises(StemError):
            solve_matrix_multiply([[1, 2, 3]], [[1, 2], [3, 4]])  # 1x3 vs 2x2
        with self.assertRaises(StemError):
            solve_matrix_multiply([[1, 2], [3]], [[1], [2]])  # jagged
        with self.assertRaises(StemError):
            solve_matrix_multiply([], [[1]])  # empty
        with self.assertRaises(StemError):
            solve_matrix_multiply([[True]], [[1]])  # bool rejected

    def test_experiment_simulations_all_four_subjects(self):
        phys = simulate_experiment("physics_motion", {"u": 0, "a": 2, "t_max": 5, "steps": 5}, "v=10")
        self.assertEqual(phys.data["final"], {"t": 5.0, "x": 25.0, "v": 10.0})
        self.assertIn("v=10", phys.spoken_summary)

        math_e = simulate_experiment("math_derivative_tangent", {"coefficients": [0, 1, 1], "x_at": 2})
        self.assertEqual(math_e.data["fx_at"], 6.0)
        self.assertEqual(math_e.data["slope_at"], 5.0)
        self.assertEqual(math_e.data["behaviour"], "increasing")

        chem = simulate_experiment("chemistry_kinetics", {"order": 1, "rate_constant": 0.693147, "initial_conc": 2.0, "t_max": 1.0})
        self.assertAlmostEqual(chem.data["half_life"], 1.0, places=3)

        bio = simulate_experiment("biology_population", {"model": "logistic", "n0": 10, "r": 0.5, "carrying_capacity": 100, "t_max": 5})
        self.assertTrue(10 < bio.data["series"][-1]["population"] < 100)

        with self.assertRaises(StemError):
            simulate_experiment("chemistry_kinetics", {"order": 2, "rate_constant": 0.1})
        with self.assertRaises(StemError):
            simulate_experiment("biology_population", {"model": "logistic", "n0": 10, "r": 0.2})

    def test_conics_vectors_and_mechanics_solvers(self):
        # Circle
        c = solve_conic_circle(2, 3, 5)
        self.assertEqual(c.data["area"], round(3.141592653589793 * 25, 4))
        self.assertEqual(c.data["points"][0], {"label": "East (rightmost)", "x": 7.0, "y": 3.0})
        with self.assertRaises(StemError):
            solve_conic_circle(0, 0, -2)

        # Parabola
        p = solve_conic_parabola(2, "y2=4ax")
        self.assertEqual(p.data["focus"], [2.0, 0.0])
        self.assertEqual(p.data["directrix"], "x = -2")
        self.assertEqual(p.data["latus_rectum"], 8.0)

        # Vectors
        v = solve_vector_ops([1, 0, 0], [0, 1, 0])
        self.assertEqual(v.data["dot"], 0.0)
        self.assertEqual(v.data["cross"], [0.0, 0.0, 1.0])
        self.assertTrue(v.data["orthogonal"])
        self.assertAlmostEqual(v.data["angle_deg"], 90.0, places=3)

        # Projectile
        pr = solve_projectile(20, 30, 10)
        self.assertAlmostEqual(pr.data["time_of_flight"], 2.0, places=3)
        self.assertAlmostEqual(pr.data["max_height"], 5.0, places=3)
        with self.assertRaises(StemError):
            solve_projectile(20, 95, 9.8)

        # Inclined plane (free-body forces)
        inc_slide = solve_inclined_plane(10, 30, 0.0, 10)
        self.assertEqual(inc_slide.data["status"], "sliding down the plane")
        self.assertAlmostEqual(inc_slide.data["acceleration"], 5.0, places=3)
        self.assertEqual(len(inc_slide.data["forces"]), 4)
        inc_hold = solve_inclined_plane(10, 30, 0.9, 10)
        self.assertEqual(inc_hold.data["status"], "stationary (held by friction)")
        self.assertEqual(inc_hold.data["acceleration"], 0.0)

        # Pendulum
        pend = solve_pendulum(1.0, 9.8)
        self.assertAlmostEqual(pend.data["period_s"], 2.007, places=2)
        with self.assertRaises(StemError):
            solve_pendulum(0.0, 9.8)
        # Non-finite and boolean rejection + zero/negative acceleration + zero-order kinetics
        with self.assertRaises(StemError):
            simulate_experiment("physics_motion", {"u": True, "a": 2, "t_max": 5})
        with self.assertRaises(StemError):
            simulate_experiment("physics_motion", {"u": float("nan"), "a": 2, "t_max": 5})
        with self.assertRaises(StemError):
            simulate_experiment("physics_motion", {"u": 0, "a": float("inf"), "t_max": 5})
        zero_a = simulate_experiment("physics_motion", {"u": 4, "a": 0, "t_max": 3})
        self.assertEqual(zero_a.data["trend"], "uniform velocity")
        self.assertEqual(zero_a.data["final"]["x"], 12.0)
        neg_a = simulate_experiment("physics_motion", {"u": 10, "a": -2, "t_max": 4})
        self.assertEqual(neg_a.data["trend"], "decelerating")
        self.assertEqual(neg_a.data["final"]["v"], 2.0)
        zero_ord = simulate_experiment("chemistry_kinetics", {"order": 0, "rate_constant": 0.5, "initial_conc": 4.0, "t_max": 4.0})
        self.assertEqual(zero_ord.data["half_life"], 4.0)
        self.assertEqual(zero_ord.data["series"][-1]["concentration"], 2.0)


class StemApiTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
        Base.metadata.create_all(self.engine)
        self.SessionLocal = sessionmaker(bind=self.engine, autoflush=False, expire_on_commit=False)
        with self.SessionLocal() as db:
            db.add(User(id=99, email="s@test.app", display_name="Test A", password_hash="x", role="student", class_level=12))
            db.add(User(id=100, email="s2@test.app", display_name="Test B", password_hash="x", role="student", class_level=12))
            db.commit()

        def _get_db():
            db = self.SessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = _get_db
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()
        self.engine.dispose()

    def test_requires_auth_and_csrf_header(self):
        r_csrf = self.client.post("/api/stem/solve", json={"problem_type": "physics_force", "mass_kg": 2, "acceleration_ms2": 3})
        self.assertEqual(r_csrf.status_code, 403)
        r_auth = self.client.post(
            "/api/stem/solve",
            headers={"X-Requested-With": "saarthi"},
            json={"problem_type": "physics_force", "mass_kg": 2, "acceleration_ms2": 3},
        )
        self.assertEqual(r_auth.status_code, 401)

    def test_capabilities_and_solve_endpoints(self):
        fake = User(id=99, email="s@test.app", display_name="Test", password_hash="x", role="student", class_level=12)
        app.dependency_overrides[require_student] = lambda: fake

        caps = self.client.get("/api/stem/capabilities")
        self.assertEqual(caps.status_code, 200)
        self.assertIn("chemistry", caps.json()["subjects"])

        bal = self.client.post(
            "/api/stem/solve",
            headers={"X-Requested-With": "saarthi"},
            json={"problem_type": "chemistry_balance", "equation": "Fe + O2 -> Fe2O3"},
        )
        self.assertEqual(bal.status_code, 200)
        self.assertEqual(bal.json()["answer"], "4Fe + 3O2 -> 2Fe2O3")
        self.assertTrue(bal.json()["verified"])

        bad = self.client.post(
            "/api/stem/solve",
            headers={"X-Requested-With": "saarthi"},
            json={"problem_type": "physics_ohms_law", "voltage": 12},
        )
        self.assertEqual(bad.status_code, 422)

        mat_ok = self.client.post(
            "/api/stem/solve",
            headers={"X-Requested-With": "saarthi"},
            json={"problem_type": "matrix_multiply", "matrix_a": [[1, 2], [3, 4]], "matrix_b": [[5, 6], [7, 8]]},
        )
        self.assertEqual(mat_ok.status_code, 200)
        self.assertEqual(mat_ok.json()["answer"], "[[19, 22]; [43, 50]]")

        mat_bad = self.client.post(
            "/api/stem/solve",
            headers={"X-Requested-With": "saarthi"},
            json={"problem_type": "matrix_multiply", "matrix_a": [[1, 2]], "matrix_b": [[3, 4]]},
        )
        self.assertEqual(mat_bad.status_code, 422)

        sim1 = self.client.post(
            "/api/stem/simulate",
            headers={"X-Requested-With": "saarthi", "Idempotency-Key": "sim-1"},
            json={"experiment_type": "physics_motion", "params": {"u": 0, "a": 2, "t_max": 5}},
        )
        self.assertEqual(sim1.status_code, 200)
        self.assertFalse(sim1.json()["duplicate"])
        self.assertEqual(sim1.json()["data"]["final"]["x"], 25.0)
        sim2 = self.client.post(
            "/api/stem/simulate",
            headers={"X-Requested-With": "saarthi", "Idempotency-Key": "sim-1"},
            json={"experiment_type": "physics_motion", "params": {"u": 0, "a": 2, "t_max": 5}},
        )
        self.assertEqual(sim2.json()["interaction_id"], sim1.json()["interaction_id"])
        self.assertTrue(sim2.json()["duplicate"])
        # Same idempotency key with DIFFERENT parameters -> 409 Conflict
        sim_conflict = self.client.post(
            "/api/stem/simulate",
            headers={"X-Requested-With": "saarthi", "Idempotency-Key": "sim-1"},
            json={"experiment_type": "physics_motion", "params": {"u": 5, "a": 2, "t_max": 5}},
        )
        self.assertEqual(sim_conflict.status_code, 409)

        # Real API dispatch for all 6 new conics, vectors & mechanics solvers + assumptions + invalid guards
        hdr = {"X-Requested-With": "saarthi"}
        self.assertEqual(self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_circle", "h": 2, "k": 3, "r": 5}).status_code, 200)
        self.assertEqual(self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_parabola", "a": 2, "orientation": "y2=4ax"}).status_code, 200)
        self.assertEqual(self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_vectors", "v1": [1, 0, 0], "v2": [0, 1, 0]}).status_code, 200)
        proj = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_projectile", "u": 20, "angle_deg": 30, "g": 10})
        self.assertEqual(proj.status_code, 200)
        self.assertIn("assumptions", proj.json()["data"])
        inc = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_inclined_plane", "mass_kg": 10, "angle_deg": 30, "mu": 0.2, "g": 10})
        self.assertEqual(inc.status_code, 200)
        self.assertTrue(any("static and kinetic" in a.lower() for a in inc.json()["data"]["assumptions"]))
        pend = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_pendulum", "length_m": 1.0, "g": 9.8})
        self.assertEqual(pend.status_code, 200)
        self.assertIn("assumptions", pend.json()["data"])
        # Invalid angle -> 422; unapproved topic_id on simulate -> 404
        self.assertEqual(self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_projectile", "u": 20, "angle_deg": 90}).status_code, 422)
        self.assertEqual(self.client.post("/api/stem/simulate", headers=hdr, json={"experiment_type": "physics_motion", "topic_id": 9999, "params": {"u": 0, "a": 2, "t_max": 5}}).status_code, 404)

        # Real API dispatch & reference checks for the 8 remaining STEM solvers
        el = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_ellipse", "h": 1, "k": -2, "a": 5, "b": 3, "orientation": "horizontal"})
        self.assertEqual(el.status_code, 200)
        self.assertAlmostEqual(el.json()["data"]["eccentricity"], 0.8, places=4)
        self.assertEqual(el.json()["data"]["foci"], [[-3.0, -2.0], [5.0, -2.0]])

        hyp = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_hyperbola", "h": 0, "k": 0, "a": 3, "b": 4, "orientation": "horizontal"})
        self.assertEqual(hyp.status_code, 200)
        self.assertAlmostEqual(hyp.json()["data"]["c"], 5.0, places=4)
        self.assertIn("asymptotes", hyp.json()["data"])

        integ_indef = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_integral", "coefficients": [2, 0, 3]})
        self.assertEqual(integ_indef.status_code, 200)
        self.assertIn("+ C", integ_indef.json()["answer"])

        integ_def = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_integral", "coefficients": [0, 0, 3], "lower": 0, "upper": 2})
        self.assertEqual(integ_def.status_code, 200)
        self.assertAlmostEqual(integ_def.json()["data"]["definite_value"], 8.0, places=6)

        pl = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_plane_distance", "point": [1, 2, 3], "normal": [2, -1, 2], "d": 3})
        self.assertEqual(pl.status_code, 200)
        self.assertAlmostEqual(pl.json()["data"]["distance"], 3.0, places=6)
        # Zero normal -> 422
        self.assertEqual(self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_plane_distance", "point": [0, 0, 0], "normal": [0, 0, 0], "d": 1}).status_code, 422)

        we = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_work_energy", "mass_kg": 2, "force_n": 10, "distance_m": 5, "angle_deg": 60, "speed_ms": 4, "height_m": 3, "g": 10})
        self.assertEqual(we.status_code, 200)
        self.assertAlmostEqual(we.json()["data"]["work_j"], 25.0, places=4)
        self.assertAlmostEqual(we.json()["data"]["ke_j"], 16.0, places=4)
        self.assertAlmostEqual(we.json()["data"]["pe_j"], 60.0, places=4)
        self.assertAlmostEqual(we.json()["data"]["mechanical_energy_j"], 76.0, places=4)

        cm = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_circular_motion", "mass_kg": 2, "radius_m": 4, "speed_ms": 8})
        self.assertEqual(cm.status_code, 200)
        self.assertAlmostEqual(cm.json()["data"]["omega_rad_s"], 2.0, places=4)
        self.assertAlmostEqual(cm.json()["data"]["a_c_ms2"], 16.0, places=4)
        self.assertAlmostEqual(cm.json()["data"]["f_c_n"], 32.0, places=4)

        gr = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_gravitation", "mass1_kg": 1e10, "mass2_kg": 10, "distance_m": 10})
        self.assertEqual(gr.status_code, 200)
        self.assertLess(gr.json()["data"]["potential_energy_j"], 0)
        self.assertEqual(self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_gravitation", "mass1_kg": 10, "mass2_kg": 10, "distance_m": 0}).status_code, 422)

        at = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_atwood", "m1_kg": 6, "m2_kg": 4, "g": 10})
        self.assertEqual(at.status_code, 200)
        self.assertAlmostEqual(at.json()["data"]["acceleration_ms2"], 2.0, places=4)
        self.assertAlmostEqual(at.json()["data"]["tension_n"], 48.0, places=4)
        self.assertEqual(len(at.json()["data"]["forces"]), 4)

        # Limits, Continuity, 3D Plane, 3D Line-Plane
        lim_sym = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_limit", "expression": "sin(x)/x", "x0": 0})
        self.assertEqual(lim_sym.status_code, 200)
        self.assertEqual(lim_sym.json()["data"]["method"], "symbolic")
        self.assertAlmostEqual(lim_sym.json()["data"]["limit"], 1.0, places=6)

        lim_jump = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_limit", "expression": "abs(x)/x", "x0": 0})
        self.assertEqual(lim_jump.status_code, 200)
        self.assertFalse(lim_jump.json()["data"]["exists"])
        self.assertAlmostEqual(lim_jump.json()["data"]["lhl"], -1.0, places=4)
        self.assertAlmostEqual(lim_jump.json()["data"]["rhl"], 1.0, places=4)

        # Unsupported expression -> 422 (never fabricated)
        self.assertEqual(self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_limit", "expression": "__import__('os')", "x0": 0}).status_code, 422)

        cont_rem = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_continuity", "expression": "(x**2-1)/(x-1)", "x0": 1})
        self.assertEqual(cont_rem.status_code, 200)
        self.assertEqual(cont_rem.json()["data"]["classification"], "removable_discontinuity")

        cont_ok = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_continuity", "expression": "x**2 + 1", "x0": 2})
        self.assertEqual(cont_ok.status_code, 200)
        self.assertEqual(cont_ok.json()["data"]["classification"], "continuous")

        pl3 = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_3d_plane", "point": [1, 2, 3], "normal": [1, 0, 0], "second_normal": [0, 1, 0]})
        self.assertEqual(pl3.status_code, 200)
        self.assertEqual(pl3.json()["data"]["plane_relationship"], "perpendicular")
        self.assertAlmostEqual(pl3.json()["data"]["angle_between_planes_deg"], 90.0, places=4)

        lp_hit = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_3d_line_plane", "line_point": [0, 0, 0], "line_dir": [0, 0, 1], "normal": [0, 0, 1], "d": -5})
        self.assertEqual(lp_hit.status_code, 200)
        self.assertEqual(lp_hit.json()["data"]["relationship"], "intersects_at_point")
        self.assertEqual(lp_hit.json()["data"]["intersection"], [0.0, 0.0, 5.0])
        self.assertAlmostEqual(lp_hit.json()["data"]["angle_deg"], 90.0, places=4)

        lp_par = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_3d_line_plane", "line_point": [0, 0, 3], "line_dir": [1, 0, 0], "normal": [0, 0, 1], "d": -1})
        self.assertEqual(lp_par.status_code, 200)
        self.assertEqual(lp_par.json()["data"]["relationship"], "parallel_to_plane")
        self.assertAlmostEqual(lp_par.json()["data"]["distance"], 2.0, places=4)

        # Rotational Mechanics: torque/alpha/L/K_rot, moment of inertia & pure rolling, angular momentum conservation
        tq = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_torque_angular", "radius_m": 0.5, "force_n": 20, "angle_deg": 90, "inertia_kgm2": 2, "omega_rads": 3})
        self.assertEqual(tq.status_code, 200)
        self.assertAlmostEqual(tq.json()["data"]["torque_nm"], 10.0, places=4)
        self.assertAlmostEqual(tq.json()["data"]["alpha_rads2"], 5.0, places=4)
        self.assertAlmostEqual(tq.json()["data"]["angular_momentum_kgm2s"], 6.0, places=4)
        self.assertAlmostEqual(tq.json()["data"]["rotational_ke_j"], 9.0, places=4)

        moi = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_moment_of_inertia", "shape": "solid_sphere", "mass_kg": 5, "radius_m": 2})
        self.assertEqual(moi.status_code, 200)
        self.assertAlmostEqual(moi.json()["data"]["inertia_kgm2"], 8.0, places=4)
        self.assertTrue(moi.json()["data"]["supports_pure_rolling"])
        self.assertEqual(self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_moment_of_inertia", "shape": "torus_unknown", "mass_kg": 5, "radius_m": 2}).status_code, 422)

        cons = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_angular_conservation", "i1_kgm2": 4, "omega1_rads": 5, "i2_kgm2": 2})
        self.assertEqual(cons.status_code, 200)
        self.assertAlmostEqual(cons.json()["data"]["angular_momentum_kgm2s"], 20.0, places=4)
        self.assertAlmostEqual(cons.json()["data"]["omega2_rads"], 10.0, places=4)
        self.assertAlmostEqual(cons.json()["data"]["delta_k_j"], 50.0, places=4)

        # Scientific hardening & independent reference checks
        osc = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_limit", "expression": "sin(1/x)", "x0": 0})
        self.assertEqual(osc.status_code, 200)
        self.assertFalse(osc.json()["data"]["exists"])
        self.assertEqual(osc.json()["data"]["status"], "inconclusive")

        inv_x = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_limit", "expression": "1/x", "x0": 0})
        self.assertEqual(inv_x.status_code, 200)
        self.assertEqual(inv_x.json()["data"]["lhl_status"], "minus_infinity")
        self.assertEqual(inv_x.json()["data"]["rhl_status"], "plus_infinity")
        self.assertFalse(inv_x.json()["data"]["exists"])

        cont_osc = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_continuity", "expression": "sin(1/x)", "x0": 0})
        self.assertEqual(cont_osc.json()["data"]["classification"], "discontinuous_indeterminate")
        cont_inf = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_continuity", "expression": "1/x", "x0": 0})
        self.assertEqual(cont_inf.json()["data"]["classification"], "infinite_discontinuity")
        cont_jmp = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_continuity", "expression": "abs(x)/x", "x0": 0})
        self.assertEqual(cont_jmp.json()["data"]["classification"], "jump_discontinuity")

        num_est = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_limit", "expression": "(x**2-1)/(x-1)", "x0": 1})
        self.assertEqual(num_est.json()["data"]["method"], "numerical_one_sided")
        self.assertIn("numerical estimate", num_est.json()["spoken_summary"].lower())

        # Speed cannot be negative in Work/Energy
        self.assertEqual(self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_work_energy", "mass_kg": 2, "force_n": 10, "distance_m": 5, "speed_ms": -3}).status_code, 422)

        # Atwood equal masses -> balanced equilibrium (a=0, T=mg=49 N)
        at_eq = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_atwood", "m1_kg": 5, "m2_kg": 5, "g": 9.8})
        self.assertEqual(at_eq.status_code, 200)
        self.assertAlmostEqual(at_eq.json()["data"]["acceleration_ms2"], 0.0, places=4)
        self.assertAlmostEqual(at_eq.json()["data"]["tension_n"], 49.0, places=4)

        # Zero torque when force is parallel to lever arm
        tq_zero = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_torque_angular", "radius_m": 2, "force_n": 15, "angle_deg": 0})
        self.assertAlmostEqual(tq_zero.json()["data"]["torque_nm"], 0.0, places=4)
        self.assertEqual(tq_zero.json()["data"]["direction"], "zero torque")

        # Parallel axis theorem check: rod_end / rod_center = (1/3)/(1/12) = 4.0
        rod_c = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_moment_of_inertia", "shape": "rod_center", "mass_kg": 12, "length_m": 2})
        rod_e = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "physics_moment_of_inertia", "shape": "rod_end", "mass_kg": 12, "length_m": 2})
        self.assertAlmostEqual(rod_c.json()["data"]["inertia_kgm2"], 4.0, places=4)
        self.assertAlmostEqual(rod_e.json()["data"]["inertia_kgm2"], 16.0, places=4)

        # Line lies completely inside plane
        lp_in = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_3d_line_plane", "line_point": [1, 2, 0], "line_dir": [1, 0, 0], "normal": [0, 0, 1], "d": 0})
        self.assertEqual(lp_in.json()["data"]["relationship"], "lies_in_plane")
        self.assertAlmostEqual(lp_in.json()["data"]["distance"], 0.0, places=4)

        # Definite integral orientation reversal: ∫[2,0] 3x^2 dx = -8
        integ_rev = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_integral", "coefficients": [0, 0, 3], "lower": 2, "upper": 0})
        self.assertAlmostEqual(integ_rev.json()["data"]["definite_value"], -8.0, places=6)

        # Phase 4: Exact symbolic polynomial derivative, second derivative, tangent line, critical points & monotonicity
        # f(x) = x^3 - 3x -> coeffs [0, -3, 0, 1]
        # f'(x) = 3x^2 - 3 -> critical points x=-1 (local max, y=2), x=1 (local min, y=-2)
        # f''(x) = 6x
        # Monotonicity: (-∞, -1) increasing, (-1, 1) decreasing, (1, +∞) increasing
        # Tangent at x=2: f(2)=2, f'(2)=9 -> y = 9x - 16
        cub = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_derivative", "coefficients": [0, -3, 0, 1], "evaluate_at": 2})
        self.assertEqual(cub.status_code, 200)
        cd = cub.json()["data"]
        self.assertEqual(cd["method"], "exact_symbolic_polynomial")
        self.assertEqual(cd["second_derivative"], "6x")
        self.assertEqual(cd["tangent_line"], "y = 9x - 16")
        self.assertEqual(cd["critical_points_status"], "closed_form")
        self.assertEqual(len(cd["critical_points"]), 2)
        self.assertEqual(cd["critical_points"][0]["x"], -1.0)
        self.assertEqual(cd["critical_points"][0]["classification"], "local_maximum")
        self.assertEqual(cd["critical_points"][1]["x"], 1.0)
        self.assertEqual(cd["critical_points"][1]["classification"], "local_minimum")
        self.assertEqual([m["behaviour"] for m in cd["monotonic_intervals"]], ["increasing", "decreasing", "increasing"])

        # Inflection point: f(x) = x^3 -> coeffs [0, 0, 0, 1] -> f''(0)=0, sign doesn't change -> stationary_inflection_or_saddle
        inf_pt = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_derivative", "coefficients": [0, 0, 0, 1]})
        self.assertEqual(inf_pt.json()["data"]["critical_points"][0]["classification"], "stationary_inflection_or_saddle")

        # Higher degree (x^4 - 4x^2 -> degree 4, f' degree 3) fails closed on closed-form critical points
        deg4 = self.client.post("/api/stem/solve", headers=hdr, json={"problem_type": "math_derivative", "coefficients": [0, 0, -4, 0, 1]})
        self.assertEqual(deg4.json()["data"]["critical_points_status"], "degree_exceeds_closed_form")

    def test_agent_stem_params_sanitizer(self):
        from app.routers.agent import _sanitize_stem_params

        clean = _sanitize_stem_params({
            "problem_type": "chemistry_balance",
            "equation": "H2 + O2 -> H2O",
            "__evil__": "rm -rf /",
            "a": True,
        })
        self.assertEqual(clean, {"problem_type": "chemistry_balance", "equation": "H2 + O2 -> H2O"})
        self.assertIsNone(_sanitize_stem_params({"problem_type": "exec_python", "code": "1+1"}))
        self.assertIsNone(_sanitize_stem_params("not a dict"))
        mat_clean = _sanitize_stem_params({
            "problem_type": "matrix_multiply",
            "matrix_a": [[1, 2], [3, 4]],
            "matrix_b": [[5, 6], [7, 8]],
        })
        self.assertEqual(mat_clean["matrix_a"], [[1.0, 2.0], [3.0, 4.0]])
        mat_jagged = _sanitize_stem_params({"problem_type": "matrix_multiply", "matrix_a": [[1, 2], [3]], "matrix_b": [[1], [2]]})
        self.assertNotIn("matrix_a", mat_jagged)

    def test_persistence_idempotency_step_attempt_isolation_and_consistency(self):
        hdr = {"X-Requested-With": "saarthi"}
        student_a = User(id=99, email="s@test.app", display_name="Test A", password_hash="x", role="student", class_level=12)
        student_b = User(id=100, email="s2@test.app", display_name="Test B", password_hash="x", role="student", class_level=12)
        app.dependency_overrides[require_student] = lambda: student_a

        # Solve with request_key (idempotent retry)
        r1 = self.client.post("/api/stem/solve", headers={**hdr, "Idempotency-Key": "k-1"}, json={"problem_type": "math_quadratic", "a": 1, "b": -5, "c": 6})
        self.assertEqual(r1.status_code, 200)
        iid = r1.json()["interaction_id"]
        self.assertFalse(r1.json()["duplicate"])
        self.assertEqual(r1.json()["event_type"], "solution_requested")

        r2 = self.client.post("/api/stem/solve", headers={**hdr, "Idempotency-Key": "k-1"}, json={"problem_type": "math_quadratic", "a": 1, "b": -5, "c": 6})
        self.assertEqual(r2.json()["interaction_id"], iid)
        self.assertTrue(r2.json()["duplicate"])

        # Step update marks solution_viewed (never mastery)
        st = self.client.patch(f"/api/stem/{iid}/step", headers=hdr, json={"step_index": 1})
        self.assertEqual(st.status_code, 200)
        self.assertEqual(st.json()["step_index"], 1)
        self.assertEqual(st.json()["event_type"], "solution_viewed")

        # Independent attempt evaluation (wrong then right)
        bad_att = self.client.post(f"/api/stem/{iid}/attempt", headers=hdr, json={"answer": "x = 9, 9"})
        self.assertFalse(bad_att.json()["is_correct"])
        self.assertEqual(bad_att.json()["event_type"], "attempted")

        ok_att = self.client.post(f"/api/stem/{iid}/attempt", headers=hdr, json={"answer": "x=3,2"})
        self.assertTrue(ok_att.json()["is_correct"])
        self.assertEqual(ok_att.json()["event_type"], "correct")

        # Deterministic explanation consistency check
        good_chk = check_explanation_consistency("x = 3, 2", "The two real roots are 3 and 2.")
        self.assertTrue(good_chk["consistent"])
        bad_chk = check_explanation_consistency("x = 3, 2", "The root is 7.")
        self.assertFalse(bad_chk["consistent"])
        self.assertEqual(bad_chk["missing_values"], ["3", "2"])

        # Cross-student isolation
        app.dependency_overrides[require_student] = lambda: student_b
        self.assertEqual(self.client.get("/api/stem/latest").status_code, 404)
        self.assertEqual(self.client.get("/api/stem/history").json(), [])
        self.assertEqual(self.client.patch(f"/api/stem/{iid}/step", headers=hdr, json={"step_index": 0}).status_code, 404)
        self.assertEqual(self.client.post(f"/api/stem/{iid}/attempt", headers=hdr, json={"answer": "x=3,2"}).status_code, 404)


if __name__ == "__main__":
    unittest.main()
