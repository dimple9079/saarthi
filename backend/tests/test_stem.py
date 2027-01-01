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
