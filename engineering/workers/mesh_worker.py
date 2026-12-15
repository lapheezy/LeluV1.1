#!/usr/bin/env python3
"""Mesh worker: real triangle-mesh booleans and mesh health.

Engines: trimesh 5.2.5 for inspection, manifold3d 4.0.0 for the boolean.

Operations
    health      build a 10 mm cube, check it is watertight, report its volume
    boolean     difference of two meshes, then watertightness, component count,
                volume before and after, and manifold status of the result
    inspect     read a mesh file and report its health

Run:
    python engineering/workers/mesh_worker.py --health
    python engineering/workers/mesh_worker.py --request '{"operation":"boolean",
        "params":{"project_id":"demo","name":"plate"}}'
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import (  # noqa: E402
    WorkerError,
    file_record,
    project_path,
    require,
    serve,
    write_json,
)

TOOL = {"name": "trimesh+manifold3d", "version": "unknown", "kernel": "manifold"}

try:
    import numpy as np
    import trimesh

    TOOL["version"] = f"trimesh {trimesh.__version__}"
    try:
        from importlib.metadata import version as _dist_version

        import manifold3d

        MANIFOLD_VERSION = _dist_version("manifold3d")
        TOOL["version"] += f", manifold3d {MANIFOLD_VERSION}"
        MANIFOLD_ERROR = None
    except Exception as exc:  # noqa: BLE001
        manifold3d = None
        MANIFOLD_VERSION = None
        MANIFOLD_ERROR = f"{type(exc).__name__}: {exc}"
    ENGINE_ERROR = None
except Exception as exc:  # noqa: BLE001
    trimesh = None
    ENGINE_ERROR = f"{type(exc).__name__}: {exc}"


def _need_engine() -> None:
    if trimesh is None:
        raise WorkerError(
            "engine_missing",
            f"trimesh did not import: {ENGINE_ERROR}",
            "run engineering/runtime/bootstrap.py",
        )


def _need_manifold() -> None:
    _need_engine()
    if manifold3d is None:
        raise WorkerError(
            "engine_missing",
            f"manifold3d did not import: {MANIFOLD_ERROR}",
            "run engineering/runtime/bootstrap.py",
        )


def _health(mesh: "trimesh.Trimesh") -> dict:
    """Real mesh health, measured on the triangles."""
    edges = mesh.edges_sorted
    _, counts = np.unique(edges, axis=0, return_counts=True)
    boundary = int((counts == 1).sum())
    nonmanifold = int((counts > 2).sum())
    # Connected components from face adjacency. trimesh's own split() is very
    # slow on a large non-watertight mesh; this takes milliseconds.
    adjacency = mesh.face_adjacency
    if len(adjacency):
        import scipy.sparse as sps
        from scipy.sparse.csgraph import connected_components

        face_count = len(mesh.faces)
        rows = np.concatenate([adjacency[:, 0], adjacency[:, 1]])
        cols = np.concatenate([adjacency[:, 1], adjacency[:, 0]])
        graph = sps.coo_matrix(
            (np.ones(len(rows)), (rows, cols)), shape=(face_count, face_count)
        )
        components = int(connected_components(graph, directed=False)[0])
    else:
        components = int(len(mesh.faces))
    return {
        "vertices": int(len(mesh.vertices)),
        "triangles": int(len(mesh.faces)),
        "volume_mm3": round(float(mesh.volume), 6),
        "area_mm2": round(float(mesh.area), 6),
        "watertight": bool(mesh.is_watertight),
        "winding_consistent": bool(mesh.is_winding_consistent),
        "is_volume": bool(mesh.is_volume),
        "euler_number": int(mesh.euler_number),
        "component_count": int(components),
        "boundary_edges": boundary,
        "nonmanifold_edges": nonmanifold,
        "manifold": bool(mesh.is_watertight and nonmanifold == 0 and boundary == 0),
        "bounding_box_size_mm": [round(float(v), 6) for v in mesh.extents],
    }


def op_health(params: dict) -> dict:
    _need_engine()
    cube = trimesh.creation.box(extents=[10.0, 10.0, 10.0])
    health = _health(cube)
    if not health["watertight"] or abs(health["volume_mm3"] - 1000.0) > 1e-6:
        raise WorkerError("health_failed", f"10 mm cube is not healthy: {health}")
    return {
        "engine": "trimesh",
        "version": trimesh.__version__,
        "manifold3d": MANIFOLD_VERSION,
        "probe": "10 mm cube",
        "health": health,
    }


def op_boolean(params: dict) -> dict:
    _need_manifold()
    project_id = require(params, "project_id", str)
    name = require(params, "name", str, default="boolean")
    box = require(params, "box_mm", list, default=[60.0, 40.0, 20.0])
    radius = float(require(params, "hole_radius_mm", (int, float), default=8.0))
    sections = int(require(params, "sections", int, default=96))
    if len(box) != 3:
        raise WorkerError("bad_param", "box_mm must be [x, y, z]")

    solid = trimesh.creation.box(extents=[float(v) for v in box])
    tool = trimesh.creation.cylinder(
        radius=radius, height=float(box[2]) * 2.0, sections=sections
    )
    before = {"a": _health(solid), "b": _health(tool)}

    result = trimesh.boolean.difference([solid, tool], engine="manifold")
    if isinstance(result, list):
        result = trimesh.util.concatenate(result)
    after = _health(result)

    expected_volume = before["a"]["volume_mm3"] - 3.141592653589793 * radius**2 * float(
        box[2]
    )
    checks = {
        "result_watertight": after["watertight"],
        "result_manifold": after["manifold"],
        "single_component": after["component_count"] == 1,
        "winding_consistent": after["winding_consistent"],
        "volume_below_source": after["volume_mm3"] < before["a"]["volume_mm3"],
        "volume_matches_analytic_within_0p5pct": abs(after["volume_mm3"] - expected_volume)
        <= max(0.005 * expected_volume, 1.0),
    }
    failed = [key for key, ok in checks.items() if not ok]
    if failed:
        raise WorkerError("check_failed", "failed checks: " + ", ".join(failed))

    stl_path = project_path(project_id, f"exports/{name}.stl")
    stl_path.parent.mkdir(parents=True, exist_ok=True)
    result.export(str(stl_path))

    reread = trimesh.load(str(stl_path), force="mesh")
    reread_health = _health(reread)

    report = {
        "operation": "difference",
        "engine": "manifold",
        "inputs": before,
        "result": after,
        "expected_volume_mm3": round(expected_volume, 6),
        "volume_removed_mm3": round(
            before["a"]["volume_mm3"] - after["volume_mm3"], 6
        ),
        "checks": checks,
        "reread_from_stl": reread_health,
        "files": [file_record(stl_path)],
    }
    report_path = project_path(project_id, f"measurements/{name}-mesh.json")
    write_json(report_path, report)
    return report


def op_inspect(params: dict) -> dict:
    _need_engine()
    project_id = require(params, "project_id", str)
    relative = require(params, "path", str)
    path = project_path(project_id, relative, must_exist=True)
    mesh = trimesh.load(str(path), force="mesh")
    return {"path": relative, "health": _health(mesh)}


OPERATIONS = {"health": op_health, "boolean": op_boolean, "inspect": op_inspect}

if __name__ == "__main__":
    raise SystemExit(serve("mesh", TOOL, OPERATIONS))
