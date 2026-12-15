#!/usr/bin/env python3
"""Real tests for the H1.59 engineering workers.

Every test calls a worker as a separate process, exactly as LÉLU does, and
checks a measured result. A test that only imports a module is not a test.

Run:
    .lelu-engineering/shared/venv/bin/python -m unittest discover \
        -s engineering/tests -t engineering/tests -v
"""

from __future__ import annotations

import json
import subprocess
import sys
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
WORKERS = REPO_ROOT / "engineering" / "workers"
CACHE = REPO_ROOT / ".lelu-engineering" / "shared" / "cache"
PROJECT = "h1-59-tests"


def call(worker: str, operation: str, params: dict | None = None, env: dict | None = None) -> dict:
    """Call one worker with one JSON request and return the parsed response."""
    request = json.dumps({"operation": operation, "params": params or {}})
    proc = subprocess.run(
        [sys.executable, str(WORKERS / f"{worker}_worker.py"), "--request", request],
        capture_output=True,
        text=True,
        cwd=str(REPO_ROOT),
        env=env,
    )
    try:
        payload = json.loads(proc.stdout)
    except json.JSONDecodeError as exc:  # pragma: no cover - a crash is a failure
        raise AssertionError(
            f"{worker} did not answer with JSON (exit {proc.returncode}): "
            f"{proc.stdout[-500:]} {proc.stderr[-500:]}"
        ) from exc
    payload["_exit_code"] = proc.returncode
    return payload


def ok(worker: str, operation: str, params: dict | None = None) -> dict:
    payload = call(worker, operation, params)
    if not payload.get("ok"):
        raise AssertionError(f"{worker}.{operation} failed: {payload.get('error')}")
    return payload["result"]


class TestCadWorker(unittest.TestCase):
    def test_health_makes_a_real_solid(self):
        result = ok("cad", "health")
        self.assertAlmostEqual(result["volume_mm3"], 1000.0, places=6)
        self.assertTrue(result["valid"])
        self.assertEqual(result["kernel"], "OCCT")

    def test_part_roundtrip_measures_from_the_exported_file(self):
        result = ok(
            "cad",
            "make_part",
            {
                "project_id": PROJECT,
                "name": "test-bracket",
                "length": 60,
                "width": 40,
                "height": 20,
                "hole_diameter": 16,
                "fillet_radius": 4,
            },
        )
        measured = result["measured_from_step"]
        self.assertTrue(measured["valid"])
        self.assertAlmostEqual(result["measured_hole_diameter_mm"], 16.0, places=3)
        self.assertEqual(measured["solid_count"], 1)
        # A 60x40x20 box is 48000 mm3; the hole and the fillets remove material.
        self.assertLess(measured["volume_mm3"], 48000.0)
        self.assertGreater(measured["volume_mm3"], 40000.0)
        self.assertTrue(result["checks"]["stl_watertight"])
        self.assertEqual(len(result["files"]), 2)

    def test_bad_parameters_are_refused(self):
        payload = call(
            "cad",
            "make_part",
            {
                "project_id": PROJECT,
                "length": 10,
                "width": 10,
                "height": 10,
                "hole_diameter": 50,
                "fillet_radius": 1,
            },
        )
        self.assertFalse(payload["ok"])
        self.assertEqual(payload["error"]["code"], "bad_param")
        self.assertEqual(payload["_exit_code"], 2)


class TestMeshWorker(unittest.TestCase):
    def test_health_cube_is_watertight(self):
        result = ok("mesh", "health")
        self.assertTrue(result["health"]["watertight"])
        self.assertTrue(result["health"]["manifold"])
        self.assertAlmostEqual(result["health"]["volume_mm3"], 1000.0, places=6)

    def test_boolean_is_a_real_watertight_difference(self):
        result = ok(
            "mesh",
            "boolean",
            {
                "project_id": PROJECT,
                "name": "test-plate",
                "box_mm": [60, 40, 20],
                "hole_radius_mm": 8,
                "sections": 96,
            },
        )
        after = result["result"]
        self.assertTrue(after["watertight"], "the boolean result must be watertight")
        self.assertTrue(after["manifold"], "the boolean result must be manifold")
        self.assertEqual(after["component_count"], 1)
        self.assertEqual(after["nonmanifold_edges"], 0)
        self.assertEqual(after["boundary_edges"], 0)
        self.assertLess(after["volume_mm3"], result["inputs"]["a"]["volume_mm3"])
        self.assertAlmostEqual(
            after["volume_mm3"], result["expected_volume_mm3"], delta=0.005 * result["expected_volume_mm3"]
        )
        self.assertTrue(result["reread_from_stl"]["watertight"])


class TestVisionWorker(unittest.TestCase):
    def setUp(self):
        import cv2
        import numpy as np

        CACHE.mkdir(parents=True, exist_ok=True)
        self.image = CACHE / "test-rect.png"
        canvas = np.zeros((400, 600), dtype=np.uint8)
        cv2.rectangle(canvas, (100, 150), (299, 249), 255, thickness=-1)
        cv2.imwrite(str(self.image), canvas)

    def test_health_finds_a_known_circle(self):
        result = ok("vision", "health")
        self.assertLess(abs(result["measured_area_px2"] - result["expected_area_px2"]), 0.02 * result["expected_area_px2"])

    def test_contour_measures_in_millimetres(self):
        result = ok(
            "vision",
            "contour",
            {
                "project_id": PROJECT,
                "image_path": str(self.image.relative_to(REPO_ROOT)),
                "mm_per_px": 0.5,
                "name": "test-rect",
                "threshold": 127,
            },
        )
        box = result["measurement"]["bounding_box_mm"]
        # 200 x 100 px at 0.5 mm/px is 100 x 50 mm.
        self.assertAlmostEqual(box["width"], 100.0, delta=1.0)
        self.assertAlmostEqual(box["height"], 50.0, delta=1.0)
        overlay = REPO_ROOT / result["files"][0]["path"]
        self.assertTrue(overlay.exists())
        self.assertGreater(overlay.stat().st_size, 1000)

    def test_difference_reports_changed_pixels(self):
        import cv2
        import numpy as np

        other = CACHE / "test-rect-changed.png"
        image = cv2.imread(str(self.image), cv2.IMREAD_GRAYSCALE)
        image[150:250, 100:150] = 0
        cv2.imwrite(str(other), image)
        result = ok(
            "vision",
            "difference",
            {
                "project_id": PROJECT,
                "image_a": str(self.image.relative_to(REPO_ROOT)),
                "image_b": str(other.relative_to(REPO_ROOT)),
                "name": "test-diff",
            },
        )
        self.assertGreater(result["changed_pixels"], 4000)
        self.assertLess(result["changed_pixels"], 6000)
        self.assertGreater(result["mean_abs_difference"], 0.0)


class TestDrawWorker(unittest.TestCase):
    def test_health_writes_and_reads_a_dxf(self):
        result = ok("draw", "health")
        self.assertEqual(result["units"]["$INSUNITS"], 4)
        self.assertGreaterEqual(result["dimension_count"], 3)

    def test_drawing_dimensions_match_the_model(self):
        result = ok(
            "draw",
            "drawing",
            {
                "project_id": PROJECT,
                "name": "test-drawing",
                "length": 60,
                "height": 20,
                "hole_diameter": 16,
                "hole_center_x": 30,
                "scale": 1.0,
                "source": "test",
            },
        )
        check = result["check"]
        self.assertTrue(check["checks"]["units_are_millimetres"])
        self.assertTrue(check["checks"]["scale_is_one_to_one"])
        self.assertGreaterEqual(check["dimension_count"], 3)
        self.assertTrue(check["checks"]["every_dimension_matches_model"])
        for key in ("length", "height", "hole_diameter", "hole_center_x"):
            self.assertLessEqual(check["matched"][key]["delta_mm"], 0.01)
        self.assertEqual(len(result["files"]), 3)

    def test_wrong_scale_is_refused(self):
        payload = call(
            "draw",
            "check_dxf",
            {
                "project_id": PROJECT,
                "path": "drawings/test-drawing.dxf",
                "length": 60,
                "height": 20,
                "hole_diameter": 16,
                "hole_center_x": 30,
                "scale": 2.0,
            },
        )
        self.assertFalse(payload["ok"])
        self.assertEqual(payload["error"]["code"], "check_failed")
        self.assertIn("scale_is_one_to_one", payload["error"]["message"])

    def test_wrong_dimension_is_refused(self):
        payload = call(
            "draw",
            "check_dxf",
            {
                "project_id": PROJECT,
                "path": "drawings/test-drawing.dxf",
                "length": 61,
                "height": 20,
                "hole_diameter": 16,
                "hole_center_x": 30,
                "scale": 1.0,
            },
        )
        self.assertFalse(payload["ok"])
        self.assertIn("every_dimension_matches_model", payload["error"]["message"])


class TestFailurePaths(unittest.TestCase):
    """A worker must fail loudly when its engine is missing or the call is wrong."""

    def _shadowed(self, module: str) -> dict:
        import os

        broken = CACHE / "broken-engine"
        broken.mkdir(parents=True, exist_ok=True)
        (broken / f"{module}.py").write_text(
            f"raise ImportError('simulated missing {module}')\n", encoding="utf-8"
        )
        env = dict(os.environ)
        env["PYTHONPATH"] = str(broken)
        return env

    def test_missing_cad_engine_is_reported(self):
        payload = call("cad", "health", env=self._shadowed("build123d"))
        self.assertFalse(payload["ok"])
        self.assertEqual(payload["error"]["code"], "engine_missing")
        self.assertIn("simulated missing build123d", payload["error"]["message"])
        self.assertEqual(payload["_exit_code"], 2)

    def test_missing_mesh_engine_is_reported(self):
        payload = call("mesh", "health", env=self._shadowed("trimesh"))
        self.assertFalse(payload["ok"])
        self.assertEqual(payload["error"]["code"], "engine_missing")

    def test_missing_vision_engine_is_reported(self):
        payload = call("vision", "health", env=self._shadowed("cv2"))
        self.assertFalse(payload["ok"])
        self.assertEqual(payload["error"]["code"], "engine_missing")

    def test_unknown_operation_is_reported(self):
        payload = call("cad", "explode")
        self.assertFalse(payload["ok"])
        self.assertEqual(payload["error"]["code"], "unknown_operation")

    def test_project_path_escape_is_refused(self):
        payload = call(
            "cad",
            "measure_step",
            {"project_id": PROJECT, "path": "../../../etc/passwd"},
        )
        self.assertFalse(payload["ok"])
        self.assertIn(payload["error"]["code"], {"path_escape", "missing_input"})

    def test_bad_project_id_is_refused(self):
        payload = call("mesh", "boolean", {"project_id": "../escape"})
        self.assertFalse(payload["ok"])
        self.assertEqual(payload["error"]["code"], "bad_project_id")


class TestRegistry(unittest.TestCase):
    def test_registry_matches_the_installed_versions(self):
        path = REPO_ROOT / "engineering" / "capabilities" / "registry.json"
        self.assertTrue(path.exists(), "run engineering/capabilities/probe.py first")
        registry = json.loads(path.read_text())
        self.assertEqual(registry["generated_by"], "engineering/capabilities/probe.py")
        suite_status = registry["tests"]["status"]
        self.assertIn(suite_status, {"pass", "fail"})
        tools = {tool["name"]: tool for tool in registry["tools"]}
        for name in ("build123d", "trimesh", "manifold3d", "opencv-python-headless", "ezdxf"):
            self.assertIn(name, tools)
            # health_status is measured live by the probe, so it must be ok.
            self.assertEqual(tools[name]["health_status"], "ok")
            # test_status must agree with the suite result the probe recorded.
            self.assertEqual(tools[name]["test_status"], suite_status)
            self.assertTrue(tools[name]["version"])
            self.assertTrue(tools[name]["license"])
            self.assertEqual(tools[name]["install_status"], "installed")
            self.assertTrue(tools[name]["worker_operations"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
