#!/usr/bin/env python3
"""Phase 4 tests: defect detection, geometric comparison, observation, rollback.

Every test builds a real mesh file and calls the worker as a separate process.
Each defect test fails when the defect is present and passes when the mesh is
clean, so a silent pass cannot hide a broken check.

Run:
    .lelu-engineering/shared/venv/bin/python -m unittest \
        engineering/tests/test_observe.py -v
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
WORKERS = REPO_ROOT / "engineering" / "workers"
PROJECT = "h1-59-tests"


def call(worker: str, operation: str, params: dict | None = None, env: dict | None = None) -> dict:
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
    except json.JSONDecodeError as exc:  # pragma: no cover
        raise AssertionError(f"{worker} did not answer with JSON: {proc.stdout[-400:]} {proc.stderr[-400:]}") from exc
    payload["_exit_code"] = proc.returncode
    return payload


def ok(worker: str, operation: str, params: dict | None = None, env: dict | None = None) -> dict:
    payload = call(worker, operation, params, env)
    if not payload.get("ok"):
        raise AssertionError(f"{worker}.{operation} failed: {payload.get('error')}")
    return payload["result"]


def fixture_dir() -> Path:
    path = REPO_ROOT / ".lelu-engineering" / "projects" / PROJECT / "exports"
    path.mkdir(parents=True, exist_ok=True)
    return path


def export(name: str, mesh) -> str:
    target = fixture_dir() / name
    mesh.export(str(target))
    return f"exports/{name}"


def box_mesh(extents=(20.0, 20.0, 20.0)):
    import trimesh

    return trimesh.creation.box(extents=extents)


def defects(path: str, **extra) -> dict:
    return ok("mesh", "defects", {"project_id": PROJECT, "path": path, "name": "t", **extra})


class TestMeshHealth(unittest.TestCase):
    def test_clean_cube_passes(self):
        report = defects(export("clean-cube.stl", box_mesh()))
        self.assertEqual(report["verdict"], "PASS")

    def test_open_shell_is_not_watertight_and_has_boundary_edges(self):
        import trimesh

        cube = box_mesh()
        open_mesh = trimesh.Trimesh(vertices=cube.vertices, faces=cube.faces[:-1], process=False)
        report = defects(export("open-cube.stl", open_mesh))
        names = {item["name"]: item for item in report["defects"]}
        self.assertEqual(report["verdict"], "FAIL")
        self.assertFalse(names["watertight"]["measured"])
        self.assertGreater(names["boundary_edges"]["measured"], 0)

    def test_two_components_fail(self):
        import trimesh

        a = box_mesh()
        b = trimesh.creation.box(extents=(5.0, 5.0, 5.0))
        b.apply_translation([40.0, 0.0, 0.0])
        joined = trimesh.util.concatenate([a, b])
        report = defects(export("two-cubes.stl", joined))
        names = {item["name"]: item for item in report["defects"]}
        self.assertEqual(names["components"]["measured"], 2)
        self.assertFalse(names["components"]["ok"])

    def test_nonmanifold_edge_fails(self):
        import trimesh

        cube = box_mesh()
        # Add a fin on one edge: three faces share the edge.
        vertices = list(cube.vertices) + [[0.0, 0.0, 15.0]]
        faces = list(cube.faces) + [[0, 1, 8]]
        fin = trimesh.Trimesh(vertices=vertices, faces=faces, process=False)
        report = defects(export("fin.stl", fin))
        names = {item["name"]: item for item in report["defects"]}
        self.assertGreater(names["nonmanifold_edges"]["measured"], 0)
        self.assertFalse(names["nonmanifold_edges"]["ok"])

    def test_zero_area_triangle_fails(self):
        import trimesh

        cube = box_mesh()
        vertices = list(cube.vertices)
        faces = list(cube.faces) + [[0, 0, 1]]
        bad = trimesh.Trimesh(vertices=vertices, faces=faces, process=False)
        report = defects(export("zero-area.stl", bad))
        names = {item["name"]: item for item in report["defects"]}
        self.assertGreaterEqual(names["zero_area_triangles"]["measured"], 1)
        self.assertFalse(names["zero_area_triangles"]["ok"])

    def test_thin_wall_fails_below_limit(self):
        plate = box_mesh(extents=(20.0, 20.0, 0.2))
        report = defects(export("thin-plate.stl", plate), min_wall_mm=1.0)
        names = {item["name"]: item for item in report["defects"]}
        self.assertLess(names["thin_wall_mm"]["measured"], 1.0)
        self.assertFalse(names["thin_wall_mm"]["ok"])

    def test_small_hole_fails_below_limit(self):
        import numpy as np
        import trimesh

        # An open 20 x 20 mm plate of 2 mm quads with one quad missing.
        vertices = []
        faces = []
        for i in range(10):
            for j in range(10):
                if i == 5 and j == 5:
                    continue
                x0, y0 = i * 2.0, j * 2.0
                base = len(vertices)
                vertices += [[x0, y0, 0.0], [x0 + 2.0, y0, 0.0], [x0 + 2.0, y0 + 2.0, 0.0], [x0, y0 + 2.0, 0.0]]
                faces += [[base, base + 1, base + 2], [base, base + 2, base + 3]]
        plate = trimesh.Trimesh(vertices=np.array(vertices), faces=np.array(faces), process=True)
        report = defects(export("small-hole.stl", plate), min_hole_mm=3.0)
        names = {item["name"]: item for item in report["defects"]}
        self.assertGreaterEqual(names["holes_below_min_mm"]["measured"], 1)
        self.assertFalse(names["holes_below_min_mm"]["ok"])


class TestTeethDetector(unittest.TestCase):
    def test_smooth_cylinder_edge_is_smooth(self):
        import trimesh

        cylinder = trimesh.creation.cylinder(radius=30.0, height=80.0, sections=96)
        result = ok(
            "mesh",
            "ragged_edge",
            {"project_id": PROJECT, "path": export("smooth-cylinder.stl", cylinder), "view": "front", "boundary": "top", "span": [0.15, 0.85], "mm_per_px": 0.5, "name": "t"},
        )
        self.assertLess(result["max_deviation_mm"], 0.05)
        self.assertEqual(result["reversals"], 0)
        self.assertEqual(result["verdict"], "PASS")

    def test_jagged_edge_is_flagged(self):
        import numpy as np
        import trimesh

        # A flat plate in the XZ plane (seen from the front) whose top edge has
        # a row of alternating 1.5 mm teeth.
        width, height = 60.0, 40.0
        step = 4.0
        teeth = int(width / step)
        vertices = []
        faces = []
        for i in range(teeth):
            x0 = -width / 2 + i * step
            top = height / 2 + (1.5 if i % 2 == 0 else 0.0)
            x1 = x0 + step
            bottom = -height / 2
            vertices += [[x0, 0.0, bottom], [x1, 0.0, bottom], [x1, 0.0, top], [x0, 0.0, top]]
            base = len(vertices) - 4
            faces += [[base, base + 1, base + 2], [base, base + 2, base + 3]]
        teeth_mesh = trimesh.Trimesh(vertices=np.array(vertices), faces=np.array(faces), process=True)
        result = ok(
            "mesh",
            "ragged_edge",
            {"project_id": PROJECT, "path": export("teeth.stl", teeth_mesh), "view": "front", "boundary": "top", "span": [0.05, 0.95], "mm_per_px": 0.5, "name": "t"},
        )
        self.assertGreater(result["max_deviation_mm"], 0.3)
        self.assertGreater(result["reversals"], 3)
        self.assertEqual(result["verdict"], "FAIL")


class TestGeometryComparison(unittest.TestCase):
    def test_compare_and_silhouette_measure_a_real_shift(self):
        import trimesh

        a = trimesh.creation.box(extents=(20.0, 20.0, 20.0))
        b = trimesh.creation.box(extents=(20.0, 20.0, 20.0))
        b.apply_translation([2.0, 0.0, 0.0])
        path_a = export("cmp-a.stl", a)
        path_b = export("cmp-b.stl", b)
        compared = ok("mesh", "compare", {"project_id": PROJECT, "mesh_a": path_a, "mesh_b": path_b, "samples": 400})
        self.assertAlmostEqual(compared["hausdorff_symmetric_mm"], 2.0, delta=0.05)
        self.assertAlmostEqual(compared["volume_delta_mm3"], 0.0, places=3)
        self.assertEqual(compared["a"]["components"], 1)
        self.assertEqual(compared["b"]["components"], 1)
        sil = ok(
            "mesh",
            "silhouette",
            {"project_id": PROJECT, "mesh_a": path_a, "mesh_b": path_b, "views": ["front"], "mm_per_px": 0.5, "name": "t"},
        )
        view = sil["views"][0]
        self.assertLess(view["iou"], 1.0)
        self.assertGreater(view["difference_mm2"], 0.0)
        self.assertEqual(view["only_a_mm2"], view["only_b_mm2"])


class TestObservationAndRollback(unittest.TestCase):
    def setUp(self):
        self.runtime = Path(tempfile.mkdtemp(prefix="lelu-obs-"))
        self.env = dict(os.environ, LELU_ENG_RUNTIME_ROOT=str(self.runtime))
        project = self.runtime / "projects" / "obs-demo"
        for folder in ("models", "exports", "drawings", "measurements", "observations"):
            (project / folder).mkdir(parents=True, exist_ok=True)
        (project / "project.json").write_text(json.dumps({"id": "obs-demo", "name": "Obs demo"}), encoding="utf-8")
        self.project = project
        self.cli = REPO_ROOT / "engineering" / "bin" / "lelu-eng"

    def tearDown(self):
        shutil.rmtree(self.runtime, ignore_errors=True)

    def cli_call(self, *args: str, params: dict | None = None) -> dict:
        proc = subprocess.run(
            [str(self.cli), *args, "--in", "-"],
            input=json.dumps(params or {}),
            capture_output=True,
            text=True,
            cwd=str(REPO_ROOT),
            env=self.env,
        )
        return json.loads(proc.stdout)

    def test_observation_record_and_report(self):
        import trimesh

        (self.project / "exports" / "cube.stl").write_bytes(box_mesh().export(file_type="stl"))
        response = self.cli_call("mesh", "inspect", "--project", "obs-demo", params={"path": "exports/cube.stl"})
        self.assertTrue(response["ok"], response)
        observation = response["_observation"]
        self.assertEqual(observation["verdict"], "PASS")
        record_dir = self.project / "validation" / observation["op_id"]
        self.assertTrue((record_dir / "validation.json").is_file())
        for picture in ("front.png", "3q.png"):
            self.assertTrue((record_dir / picture).is_file(), picture)
        record = json.loads((record_dir / "validation.json").read_text(encoding="utf-8"))
        self.assertIn("params_sha256", record["input_hashes"])
        self.assertIn("exports/cube.stl", json.dumps(record["input_hashes"]))
        self.assertTrue(record["tool_version"])
        self.assertGreater(len(record["numbers"]), 0)
        report = (self.project / "validation" / "report.md").read_text(encoding="utf-8")
        self.assertIn("## Revisions", report)
        self.assertIn("validation/" + observation["op_id"], report)

    def test_broken_edit_is_caught_and_rolled_back(self):
        import trimesh

        cube = box_mesh()
        (self.project / "exports" / "cube.stl").write_bytes(cube.export(file_type="stl"))
        good = self.cli_call("mesh", "inspect", "--project", "obs-demo", params={"path": "exports/cube.stl"})
        self.assertEqual(good["_observation"]["verdict"], "PASS")
        revisions = json.loads((self.project / "validation" / "revisions.json").read_text(encoding="utf-8"))
        good_hash = revisions[-1]["state_hash"]

        broken = trimesh.Trimesh(vertices=cube.vertices, faces=cube.faces[:-1], process=False)
        (self.project / "exports" / "broken.stl").write_bytes(broken.export(file_type="stl"))
        bad = self.cli_call("mesh", "inspect", "--project", "obs-demo", params={"path": "exports/broken.stl"})
        self.assertEqual(bad["_observation"]["verdict"], "FAIL")
        self.assertIn("mesh.watertight", bad["_observation"]["failed_checks"])

        rolled = self.cli_call("rollback", "--project", "obs-demo")
        self.assertTrue(rolled["ok"], rolled)
        self.assertTrue(rolled["result"]["restored"])
        self.assertEqual(rolled["result"]["after_state_hash"], good_hash)
        self.assertFalse((self.project / "exports" / "broken.stl").exists())
        pictures = rolled["result"]["pictures"]
        self.assertEqual({p["name"] for p in pictures}, {"before", "after"})
        for picture in pictures:
            self.assertTrue((self.project / picture["path"]).is_file())

        sys.path.insert(0, str(REPO_ROOT / "engineering" / "service"))
        os.environ["LELU_ENG_RUNTIME_ROOT"] = str(self.runtime)
        from workspace import Workspace

        try:
            self.assertEqual(Workspace("obs-demo").state_hash(), good_hash)
        finally:
            os.environ.pop("LELU_ENG_RUNTIME_ROOT", None)

    def test_revision_diff_between_two_revisions(self):
        import trimesh

        cube = box_mesh()
        (self.project / "exports" / "cube.stl").write_bytes(cube.export(file_type="stl"))
        first = self.cli_call("mesh", "inspect", "--project", "obs-demo", params={"path": "exports/cube.stl"})
        self.assertEqual(first["_observation"]["verdict"], "PASS")

        moved = box_mesh()
        moved.apply_translation([3.0, 0.0, 0.0])
        (self.project / "exports" / "moved.stl").write_bytes(moved.export(file_type="stl"))
        # A different revision: remove the cube so only the moved mesh is present.
        (self.project / "exports" / "cube.stl").unlink()
        second = self.cli_call("mesh", "inspect", "--project", "obs-demo", params={"path": "exports/moved.stl"})
        self.assertEqual(second["_observation"]["verdict"], "PASS")
        revisions = json.loads((self.project / "validation" / "revisions.json").read_text(encoding="utf-8"))
        self.assertEqual([r["revision"] for r in revisions], [1, 2])

        diff = ok(
            "mesh",
            "revision_diff",
            {"project_id": "obs-demo", "revision_a": 1, "revision_b": 2, "samples": 300, "mm_per_px": 1.0, "name": "t"},
            env=self.env,
        )
        self.assertFalse(diff["identical_bytes"])
        self.assertAlmostEqual(diff["compare"]["hausdorff_symmetric_mm"], 3.0, delta=0.05)
        self.assertLess(diff["silhouette"]["views"][0]["iou"], 1.0)

    def test_unmeasured_check_gives_unknown_not_pass(self):
        import trimesh

        # 3000 faces: above the 2000-face cap for the self-intersection check.
        sphere = trimesh.creation.icosphere(subdivisions=4, radius=20.0)
        report = defects(export("big-sphere.stl", sphere))
        names = {item["name"]: item for item in report["defects"]}
        self.assertIsNone(names["self_intersections"]["ok"])
        self.assertIn("capped at 2000", names["self_intersections"]["reason"])
        self.assertEqual(report["verdict"], "UNKNOWN")


if __name__ == "__main__":
    unittest.main()
