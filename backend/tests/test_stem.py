"""Tests for the deterministic Advanced STEM Intelligence engine and /api/stem endpoints."""
import unittest

from fastapi.testclient import TestClient

from app.deps import require_student
from app.main import app
from app.models import User
from app.stem.engine import StemError, safe_eval_numeric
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


class StemApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()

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


if __name__ == "__main__":
    unittest.main()
