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

import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import (  # noqa: E402
    WorkerError,
    file_record,
    project_path,
    require,
    safe_name,
    serve,
    write_json,
)

TOOL = {"name": "trimesh+manifold3d", "version": "unknown", "kernel": "manifold"}

try:
    import cv2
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


def _raw_stl_counts(path) -> dict:
    """Raw saved-STL counts before trimesh cleanup.

    STL stores 3 vertices per face, so load with process=False and weld vertices
    only at 4-decimal STL precision (no face removal) to share edges.  Then
    count raw zero-area triangles (area < 1e-9 mm2) and raw edges used by more
    than 2 faces.  This catches degenerate slivers that process=True hides.
    """
    raw = trimesh.load(str(path), force="mesh", process=False)
    v = np.asarray(raw.vertices, float)
    f = np.asarray(raw.faces, int)
    vr = np.round(v, 4)
    uv, inv = np.unique(vr, axis=0, return_inverse=True)
    fw = inv[f]
    # Use each cluster's mean original coordinate for area so a collinear face
    # is not made exactly zero by rounding; only truly repeated vertices are zero.
    vrep = np.zeros_like(uv, dtype=float)
    np.add.at(vrep, inv, v)
    counts = np.bincount(inv, minlength=len(uv))
    vrep /= counts[:, None]
    tri = vrep[fw]
    area = 0.5 * np.linalg.norm(
        np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1
    )
    e = np.vstack([fw[:, [0, 1]], fw[:, [1, 2]], fw[:, [2, 0]]])
    e.sort(axis=1)
    _, cnt = np.unique(e, axis=0, return_counts=True)
    repeated = int(((fw[:, 0] == fw[:, 1]) | (fw[:, 1] == fw[:, 2]) | (fw[:, 0] == fw[:, 2])).sum())
    return {
        "raw_load_process": False,
        "weld_precision_decimals": 4,
        "raw_faces": int(len(f)),
        "welded_vertices": int(len(uv)),
        "raw_zero_area_triangles": int((area < 1e-9).sum()),
        "raw_edges_more_than_2_faces": int((cnt > 2).sum()),
        "raw_boundary_edges": int((cnt == 1).sum()),
        "raw_repeated_vertex_triangles": repeated,
    }


def op_inspect(params: dict) -> dict:
    _need_engine()
    project_id = require(params, "project_id", str)
    relative = require(params, "path", str)
    path = project_path(project_id, relative, must_exist=True)
    mesh = trimesh.load(str(path), force="mesh")
    health = _health(mesh)
    raw = _raw_stl_counts(path)
    health.update(raw)
    return {"path": relative, "health": health}


# ------------------------------------------------------------------ compare

def _load_mesh(project_id: str, relative: str):
    path = project_path(project_id, relative, must_exist=True)
    mesh = trimesh.load(str(path), force="mesh")
    if not isinstance(mesh, trimesh.Trimesh) or len(mesh.faces) == 0:
        raise WorkerError("unreadable_mesh", f"trimesh could not read {relative} as one mesh")
    return mesh, path


def _sample(mesh, count: int, seed: int):
    points, _ = trimesh.sample.sample_surface(mesh, count, seed=seed)
    return np.asarray(points, dtype=np.float64)


def _closest_on_triangles(points, triangles):
    """Closest point on each paired triangle for each point (Ericson's regions)."""
    a, b, c = triangles[:, 0], triangles[:, 1], triangles[:, 2]
    ab = b - a
    ac = c - a
    ap = points - a
    d1 = np.einsum("ij,ij->i", ab, ap)
    d2 = np.einsum("ij,ij->i", ac, ap)
    bp = points - b
    d3 = np.einsum("ij,ij->i", ab, bp)
    d4 = np.einsum("ij,ij->i", ac, bp)
    cp = points - c
    d5 = np.einsum("ij,ij->i", ab, cp)
    d6 = np.einsum("ij,ij->i", ac, cp)
    vc = d1 * d4 - d3 * d2
    vb = d5 * d2 - d1 * d6
    va = d3 * d6 - d5 * d4
    denom = va + vb + vc
    safe = np.where(np.abs(denom) < 1e-30, 1e-30, denom)
    v = vb / safe
    w = vc / safe
    result = a + ab * v[:, None] + ac * w[:, None]

    mask = (d1 <= 0) & (d2 <= 0)
    result[mask] = a[mask]
    mask = (d3 >= 0) & (d4 <= d3)
    result[mask] = b[mask]
    mask = (vc <= 0) & (d1 >= 0) & (d3 <= 0)
    den = np.where(np.abs(d1 - d3) < 1e-30, 1e-30, d1 - d3)
    t = (d1 / den)[mask]
    result[mask] = a[mask] + ab[mask] * t[:, None]
    mask = (d6 >= 0) & (d5 <= d6)
    result[mask] = c[mask]
    mask = (vb <= 0) & (d2 >= 0) & (d6 <= 0)
    den = np.where(np.abs(d2 - d6) < 1e-30, 1e-30, d2 - d6)
    t = (d2 / den)[mask]
    result[mask] = a[mask] + ac[mask] * t[:, None]
    mask = (va <= 0) & ((d4 - d3) >= 0) & ((d5 - d6) >= 0)
    den = np.where(np.abs((d4 - d3) + (d5 - d6)) < 1e-30, 1e-30, (d4 - d3) + (d5 - d6))
    t = ((d4 - d3) / den)[mask]
    result[mask] = b[mask] + (c[mask] - b[mask]) * t[:, None]
    return result


def _surface_distances(points, mesh):
    """Exact distance from each point to the surface of the mesh.

    trimesh.proximity.closest_point uses an rtree index over the triangles, so
    a point on the same surface returns zero, not a sampling error.
    """
    _, distances, _ = trimesh.proximity.closest_point(mesh, points)
    return np.asarray(distances, dtype=np.float64)


def op_compare(params: dict) -> dict:
    """Hausdorff distance both ways between two meshes, point to surface."""
    _need_engine()
    project_id = require(params, "project_id", str)
    mesh_a_path = require(params, "mesh_a", str)
    mesh_b_path = require(params, "mesh_b", str)
    samples = int(require(params, "samples", int, default=4000))
    seed = int(require(params, "seed", int, default=7))

    a, path_a = _load_mesh(project_id, mesh_a_path)
    b, path_b = _load_mesh(project_id, mesh_b_path)
    points_a = _sample(a, samples, seed)
    points_b = _sample(b, samples, seed + 1)
    dist_ab = _surface_distances(points_a, b)
    dist_ba = _surface_distances(points_b, a)

    def summary(distances):
        return {
            "max_mm": round(float(distances.max()), 4),
            "p95_mm": round(float(np.percentile(distances, 95)), 4),
            "mean_mm": round(float(distances.mean()), 4),
        }

    vol_a = float(a.volume)
    vol_b = float(b.volume)
    box_a = float(np.prod(a.extents))
    box_b = float(np.prod(b.extents))
    return {
        "samples": samples,
        "a": {
            "path": mesh_a_path,
            "sha256": file_record(path_a)["sha256"],
            "volume_mm3": round(vol_a, 3),
            "bbox_volume_mm3": round(box_a, 3),
            "volume_over_bbox": round(vol_a / box_a, 4) if box_a else None,
            "components": _components(a),
            "extents_mm": [round(float(v), 3) for v in a.extents],
        },
        "b": {
            "path": mesh_b_path,
            "sha256": file_record(path_b)["sha256"],
            "volume_mm3": round(vol_b, 3),
            "bbox_volume_mm3": round(box_b, 3),
            "volume_over_bbox": round(vol_b / box_b, 4) if box_b else None,
            "components": _components(b),
            "extents_mm": [round(float(v), 3) for v in b.extents],
        },
        "hausdorff_a_to_b": summary(dist_ab),
        "hausdorff_b_to_a": summary(dist_ba),
        "hausdorff_symmetric_mm": round(max(float(dist_ab.max()), float(dist_ba.max())), 4),
        "volume_delta_mm3": round(vol_b - vol_a, 3),
        "volume_delta_fraction": round((vol_b - vol_a) / vol_a, 6) if vol_a else None,
    }


def _components(mesh) -> int:
    adjacency = mesh.face_adjacency
    if not len(adjacency):
        return int(len(mesh.faces))
    import scipy.sparse as sps
    from scipy.sparse.csgraph import connected_components

    face_count = len(mesh.faces)
    rows = np.concatenate([adjacency[:, 0], adjacency[:, 1]])
    cols = np.concatenate([adjacency[:, 1], adjacency[:, 0]])
    graph = sps.coo_matrix((np.ones(len(rows)), (rows, cols)), shape=(face_count, face_count))
    return int(connected_components(graph, directed=False)[0])


def _view(name: str):
    import render_worker

    return render_worker._camera(name, None, None, up_axis="z")


def _masks(mesh_a, mesh_b, view_name: str, mm_per_px: float, max_pixels: int = 1600):
    """Orthographic silhouette masks of both meshes in one shared frame."""
    import render_worker

    forward, right, up = _view(view_name)

    def projected(mesh):
        v = np.asarray(mesh.vertices, dtype=np.float64)
        return v @ right / mm_per_px, -(v @ up) / mm_per_px, v @ forward

    xs = []
    ys = []
    proj = []
    for mesh in (mesh_a, mesh_b):
        x, y, z = projected(mesh)
        proj.append((x, y, z))
        xs.extend([float(x.min()), float(x.max())])
        ys.extend([float(y.min()), float(y.max())])
    min_x, max_x, min_y, max_y = min(xs), max(xs), min(ys), max(ys)
    margin = 4
    width = int(np.ceil(max_x - min_x)) + 2 * margin
    height = int(np.ceil(max_y - min_y)) + 2 * margin
    if width > max_pixels or height > max_pixels:
        raise WorkerError("too_large", f"silhouette would be {width} x {height} px", "use a larger mm_per_px")

    masks = []
    for mesh, (x, y, z) in zip((mesh_a, mesh_b), proj):
        faces = np.asarray(mesh.faces, dtype=np.int64)
        sx = x - min_x + margin
        sy = y - min_y + margin
        triangles = np.stack([sx[faces], sy[faces]], axis=-1)
        corner = z[faces]
        colours = np.full((len(faces), 3), 255, dtype=np.uint8)
        image, _ = render_worker._rasterise(triangles, (corner[:, 0], corner[:, 1], corner[:, 2]), colours, width, height)
        masks.append(image[:, :, 0] == 255)
    return masks[0], masks[1], (width, height, margin, min_x, min_y)


def op_silhouette(params: dict) -> dict:
    _need_engine()
    project_id = require(params, "project_id", str)
    mesh_a_path = require(params, "mesh_a", str)
    mesh_b_path = require(params, "mesh_b", str)
    views = require(params, "views", list, default=["front", "right", "top"])
    mm_per_px = float(require(params, "mm_per_px", (int, float), default=1.0))
    name = safe_name(require(params, "name", str, default="silhouette"))

    a, _ = _load_mesh(project_id, mesh_a_path)
    b, _ = _load_mesh(project_id, mesh_b_path)
    results = []
    files = []
    for view_name in views:
        mask_a, mask_b, (width, height, margin, min_x, min_y) = _masks(a, b, view_name, mm_per_px)
        inter = int(np.logical_and(mask_a, mask_b).sum())
        union = int(np.logical_or(mask_a, mask_b).sum())
        only_a = int(np.logical_and(mask_a, ~mask_b).sum())
        only_b = int(np.logical_and(~mask_a, mask_b).sum())
        iou = round(inter / union, 4) if union else None
        results.append(
            {
                "view": view_name,
                "iou": iou,
                "area_a_mm2": round(int(mask_a.sum()) * mm_per_px**2, 3),
                "area_b_mm2": round(int(mask_b.sum()) * mm_per_px**2, 3),
                "intersection_mm2": round(inter * mm_per_px**2, 3),
                "only_a_mm2": round(only_a * mm_per_px**2, 3),
                "only_b_mm2": round(only_b * mm_per_px**2, 3),
                "difference_mm2": round((only_a + only_b) * mm_per_px**2, 3),
                "image_px": [width, height],
            }
        )
        picture = np.zeros((height, width, 3), dtype=np.uint8)
        picture[mask_a & mask_b] = (200, 200, 200)
        picture[mask_a & ~mask_b] = (60, 60, 220)
        picture[~mask_a & mask_b] = (220, 140, 60)
        out = project_path(project_id, f"observations/{name}-{view_name}-diff.png")
        out.parent.mkdir(parents=True, exist_ok=True)
        cv2.imwrite(str(out), picture)
        files.append(file_record(out))

    report = {
        "a": mesh_a_path,
        "b": mesh_b_path,
        "mm_per_px": mm_per_px,
        "views": results,
        "files": files,
    }
    write_json(project_path(project_id, f"measurements/{name}.json"), report)
    return report


# ------------------------------------------------------------------ defects

def _segment_triangle(p, q, tri) -> bool:
    """Moller-Trumbore segment against triangle. True if they cross."""
    direction = q - p
    v0, v1, v2 = tri[0], tri[1], tri[2]
    e1 = v1 - v0
    e2 = v2 - v0
    h = np.cross(direction, e2)
    det = float(np.dot(e1, h))
    if abs(det) < 1e-12:
        return False
    inv = 1.0 / det
    s = p - v0
    u = float(np.dot(s, h)) * inv
    if u < -1e-9 or u > 1.0 + 1e-9:
        return False
    qv = np.cross(s, e1)
    v = float(np.dot(direction, qv)) * inv
    if v < -1e-9 or u + v > 1.0 + 1e-9:
        return False
    t = float(np.dot(e2, qv)) * inv
    return 1e-9 < t < 1.0 - 1e-9


def _self_intersections(mesh, max_faces: int = 2000) -> int | None:
    if len(mesh.faces) > max_faces:
        return None
    tris = np.asarray(mesh.vertices)[np.asarray(mesh.faces)]
    faces = np.asarray(mesh.faces)
    lo = tris.min(axis=1)
    hi = tris.max(axis=1)
    count = 0
    n = len(tris)
    for i in range(n):
        overlap = np.all((lo <= hi[i]) & (hi >= lo[i]), axis=1)
        candidates = np.nonzero(overlap)[0]
        for j in candidates:
            if j <= i:
                continue
            if set(faces[i]) & set(faces[j]):
                continue
            ti, tj = tris[i], tris[j]
            hit = False
            for edge in ((ti[0], ti[1]), (ti[1], ti[2]), (ti[2], ti[0])):
                if _segment_triangle(edge[0], edge[1], tj):
                    hit = True
                    break
            if not hit:
                for edge in ((tj[0], tj[1]), (tj[1], tj[2]), (tj[2], tj[0])):
                    if _segment_triangle(edge[0], edge[1], ti):
                        hit = True
                        break
            if hit:
                count += 1
    return count


def _thickness(mesh, samples: int = 200, max_faces: int = 50000, seed: int = 3):
    if len(mesh.faces) > max_faces:
        return None
    from trimesh.ray.ray_triangle import RayMeshIntersector

    points, face_index = trimesh.sample.sample_surface(mesh, samples, seed=seed)
    normals = mesh.face_normals[face_index]
    origins = points - normals * 1e-4
    intersector = RayMeshIntersector(mesh)
    locations, index_ray, _ = intersector.intersects_location(origins, -normals, multiple_hits=False)
    if len(locations) == 0:
        return np.array([0.0])
    distances = np.linalg.norm(locations - origins[index_ray], axis=1)
    return distances


def op_defects(params: dict) -> dict:
    _need_engine()
    project_id = require(params, "project_id", str)
    relative = require(params, "path", str)
    name = safe_name(require(params, "name", str, default="defects"))
    limits = {
        "max_components": int(params.get("max_components", 1)),
        "max_boundary_edges": int(params.get("max_boundary_edges", 0)),
        "max_nonmanifold_edges": int(params.get("max_nonmanifold_edges", 0)),
        "max_self_intersections": int(params.get("max_self_intersections", 0)),
        "max_zero_area_triangles": int(params.get("max_zero_area_triangles", 0)),
        "min_wall_mm": float(params.get("min_wall_mm", 0.5)),
        "min_hole_mm": float(params.get("min_hole_mm", 1.0)),
        "max_edge_ragged_mm": float(params.get("max_edge_ragged_mm", 1.0)),
        "max_edge_reversals": int(params.get("max_edge_reversals", 3)),
        "min_feature_mm": float(params.get("min_feature_mm", 0.5)),
    }

    mesh, source = _load_mesh(project_id, relative)
    health = _health(mesh)
    areas = np.asarray(mesh.area_faces)
    zero_area = int((areas < 1e-9).sum())
    self_intersections = _self_intersections(mesh)
    thickness = _thickness(mesh)

    defects = []

    def add(entry):
        defects.append(entry)

    add({"name": "watertight", "measured": health["watertight"], "limit": True, "ok": bool(health["watertight"]), "unit": "bool"})
    add({"name": "boundary_edges", "measured": health["boundary_edges"], "limit": limits["max_boundary_edges"], "ok": health["boundary_edges"] <= limits["max_boundary_edges"], "unit": "edges"})
    add({"name": "nonmanifold_edges", "measured": health["nonmanifold_edges"], "limit": limits["max_nonmanifold_edges"], "ok": health["nonmanifold_edges"] <= limits["max_nonmanifold_edges"], "unit": "edges"})
    add({"name": "components", "measured": health["component_count"], "limit": limits["max_components"], "ok": health["component_count"] <= limits["max_components"], "unit": "count"})
    add({"name": "zero_area_triangles", "measured": zero_area, "limit": limits["max_zero_area_triangles"], "ok": zero_area <= limits["max_zero_area_triangles"], "unit": "triangles"})

    if self_intersections is None:
        add({"name": "self_intersections", "measured": None, "limit": limits["max_self_intersections"], "ok": None, "unit": "pairs", "reason": f"mesh has {len(mesh.faces)} faces; the check is capped at 2000"})
    else:
        add({"name": "self_intersections", "measured": self_intersections, "limit": limits["max_self_intersections"], "ok": self_intersections <= limits["max_self_intersections"], "unit": "pairs"})

    if thickness is None:
        add({"name": "thin_wall_mm", "measured": None, "limit": limits["min_wall_mm"], "ok": None, "unit": "mm", "reason": f"mesh has {len(mesh.faces)} faces; the ray thickness check is capped at 50000"})
    else:
        worst = float(np.percentile(thickness, 5))
        add({"name": "thin_wall_mm", "measured": round(worst, 4), "limit": limits["min_wall_mm"], "ok": worst >= limits["min_wall_mm"], "unit": "mm"})

    if len(mesh.edges_unique):
        edge_vectors = mesh.vertices[mesh.edges_unique[:, 0]] - mesh.vertices[mesh.edges_unique[:, 1]]
        smallest_edge = float(np.min(np.linalg.norm(edge_vectors, axis=1)))
    else:
        smallest_edge = 0.0
    add({"name": "small_feature_mm", "measured": round(smallest_edge, 6), "limit": limits["min_feature_mm"], "ok": smallest_edge >= limits["min_feature_mm"], "unit": "mm"})

    # Boundary loops: a closed loop around a hole. A loop smaller than the
    # stated minimum diameter is a hole that should not be there.
    pairs, counts = np.unique(mesh.edges_sorted, axis=0, return_counts=True)
    boundary_edges = pairs[counts == 1]
    loop_count = 0
    small_holes = 0
    if len(boundary_edges):
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components

        graph = coo_matrix(
            (np.ones(len(boundary_edges)), (boundary_edges[:, 0], boundary_edges[:, 1])),
            shape=(len(mesh.vertices), len(mesh.vertices)),
        )
        _, labels = connected_components(graph, directed=False)
        touching = labels[boundary_edges[:, 0]]
        loop_count = int(len(np.unique(touching)))
        for label in np.unique(touching):
            verts = np.unique(boundary_edges[touching == label].ravel())
            points = mesh.vertices[verts]
            diameter = float(np.linalg.norm(points.max(axis=0) - points.min(axis=0)))
            if diameter < limits["min_hole_mm"]:
                small_holes += 1
    add({"name": "holes_below_min_mm", "measured": small_holes, "limit": 0, "ok": small_holes == 0, "unit": "holes", "boundary_loops": loop_count})

    failed = [d for d in defects if d["ok"] is False]
    unknown = [d for d in defects if d["ok"] is None]
    report = {
        "source": file_record(source),
        "limits": limits,
        "health": health,
        "defects": defects,
        "verdict": "FAIL" if failed else ("UNKNOWN" if unknown else "PASS"),
    }

    # Picture: highlight the defect location. Non-watertight meshes get the
    # boundary edges drawn over the front silhouette.
    import render_worker

    image = None
    try:
        view = render_worker._camera("front", None, None, up_axis="z" if source.suffix.lower() not in {".glb", ".gltf"} else "y")
        img, info = render_worker._render_mesh(mesh, view, max(float(max(mesh.extents)) / 420.0, 0.01), label="defects front")
        image = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)
        if health["boundary_edges"] > 0:
            edges = mesh.edges_sorted
            pairs, counts = np.unique(edges, axis=0, return_counts=True)
            boundary = pairs[counts == 1]
            forward, right, up = view
            v = np.asarray(mesh.vertices, dtype=np.float64)
            local = v - v.mean(axis=0)
            mm = max(float(max(mesh.extents)) / 420.0, 0.01)
            px_x = (local @ right) / mm
            px_y = -(local @ up) / mm
            ox = -px_x.min() + 46
            oy = -px_y.min() + 46
            sample = boundary[:: max(1, len(boundary) // 4000)] if len(boundary) else boundary
            for a, b in sample:
                p0 = (int(round(px_x[a] + ox)), int(round(px_y[a] + oy)))
                p1 = (int(round(px_x[b] + ox)), int(round(px_y[b] + oy)))
                cv2.line(image, p0, p1, (0, 0, 255), 1)
        out = project_path(project_id, f"observations/{name}-defects.png")
        out.parent.mkdir(parents=True, exist_ok=True)
        cv2.imwrite(str(out), image)
        report["pictures"] = [file_record(out)]
    except Exception as exc:  # noqa: BLE001
        report["pictures"] = []
        report["picture_error"] = f"{type(exc).__name__}: {exc}"

    write_json(project_path(project_id, f"measurements/{name}-defects.json"), report)
    return report


def op_ragged_edge(params: dict) -> dict:
    """Teeth detector: fit a smooth curve to the silhouette edge and measure the wobble."""
    _need_engine()
    project_id = require(params, "project_id", str)
    relative = require(params, "path", str)
    view_name = require(params, "view", str, default="front")
    boundary = require(params, "boundary", str, default="top")
    span = require(params, "span", list, default=[0.0, 1.0])
    mm_per_px = float(require(params, "mm_per_px", (int, float), default=1.0))
    name = safe_name(require(params, "name", str, default="ragged"))
    tolerance_mm = float(params.get("tolerance_mm", 1.0))
    max_reversals = int(params.get("max_reversals", 3))

    mesh, source = _load_mesh(project_id, relative)
    up_axis = "y" if source.suffix.lower() in {".glb", ".gltf"} else "z"
    forward, right, up = _camera_with_up(view_name, up_axis)
    v = np.asarray(mesh.vertices, dtype=np.float64)
    px = (v @ right) / mm_per_px
    py = -(v @ up) / mm_per_px
    width = int(np.ceil(px.max() - px.min())) + 8
    height = int(np.ceil(py.max() - py.min())) + 8
    sx = px - px.min() + 4
    sy = py - py.min() + 4
    faces = np.asarray(mesh.faces, dtype=np.int64)
    corner = (v @ forward)[faces]
    colours = np.full((len(faces), 3), 255, dtype=np.uint8)
    import render_worker

    image, _ = render_worker._rasterise(np.stack([sx[faces], sy[faces]], axis=-1), (corner[:, 0], corner[:, 1], corner[:, 2]), colours, width, height)
    mask = image[:, :, 0] == 255
    if not mask.any():
        raise WorkerError("empty_silhouette", "the mesh projects to no pixels")

    x0 = max(int(span[0] * width), 0)
    x1 = min(int(span[1] * width), width - 1)
    columns = np.arange(x0, x1 + 1)
    rows = []
    xs = []
    for x in columns:
        column = np.nonzero(mask[:, x])[0]
        if len(column) == 0:
            continue
        y = column[0] if boundary == "top" else column[-1]
        rows.append(float(y))
        xs.append(float(x))
    if len(xs) < 5:
        raise WorkerError("edge_too_short", "fewer than 5 silhouette columns on that boundary")
    xs_mm = np.array(xs) * mm_per_px
    ys_mm = np.array(rows) * mm_per_px

    degree = 3 if len(xs_mm) > 6 else 1
    coefficients = np.polyfit(xs_mm - xs_mm.min(), ys_mm, degree)
    fitted = np.polyval(coefficients, xs_mm - xs_mm.min())
    residual = ys_mm - fitted
    max_deviation = float(np.max(np.abs(residual)))

    # reversals: local extrema of the residual that are clearly a change of direction
    reversals = 0
    significant = 0.15  # mm; smaller wobble is noise
    direction = 0
    for i in range(1, len(residual)):
        step = residual[i] - residual[i - 1]
        if abs(step) < significant / 4.0:
            continue
        sign = 1 if step > 0 else -1
        if direction and sign != direction:
            reversals += 1
        direction = sign

    ok = max_deviation <= tolerance_mm and reversals <= max_reversals
    report = {
        "source": file_record(source),
        "view": view_name,
        "boundary": boundary,
        "span": span,
        "mm_per_px": mm_per_px,
        "columns": len(xs),
        "fit_degree": degree,
        "max_deviation_mm": round(max_deviation, 4),
        "rms_deviation_mm": round(float(np.sqrt(np.mean(residual**2))), 4),
        "reversals": reversals,
        "limits": {"tolerance_mm": tolerance_mm, "max_reversals": max_reversals},
        "verdict": "PASS" if ok else "FAIL",
    }

    # Picture: the silhouette edge with the fitted curve in green and the
    # deviation spikes marked in red.
    picture = np.full((height, width, 3), 30, dtype=np.uint8)
    picture[mask] = (90, 90, 90)
    for i, x in enumerate(xs):
        px = int(round(xs_mm[i] / mm_per_px))
        py = int(round(fitted[i] / mm_per_px))
        cv2.circle(picture, (px, py), 1, (0, 220, 0), -1)
    if max_deviation > tolerance_mm:
        worst = int(np.argmax(np.abs(residual)))
        cv2.circle(picture, (int(round(xs_mm[worst] / mm_per_px)), int(round(ys_mm[worst] / mm_per_px))), 6, (0, 0, 255), 2)
    out = project_path(project_id, f"observations/{name}-edge.png")
    out.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out), picture)
    report["files"] = [file_record(out)]
    write_json(project_path(project_id, f"measurements/{name}-edge.json"), report)
    return report


def _face_component_labels(mesh):
    """Connected component label for every face (vertices joined by edges)."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components

    vertices = np.asarray(mesh.vertices, dtype=np.float64)
    faces = np.asarray(mesh.faces, dtype=np.int64)
    edges = np.asarray(mesh.edges_unique, dtype=np.int64)
    n = len(vertices)
    if len(edges) == 0:
        return np.zeros(len(faces), dtype=np.int64), 0
    graph = coo_matrix((np.ones(len(edges)), (edges[:, 0], edges[:, 1])), shape=(n, n))
    count, labels = connected_components(graph, directed=False)
    face_labels = labels[faces[:, 0]]
    return face_labels, int(count)


def op_components(params: dict) -> dict:
    """Colour every connected piece of a mesh so the pieces can be seen and counted."""
    _need_engine()
    project_id = require(params, "project_id", str)
    relative = require(params, "path", str)
    name = safe_name(require(params, "name", str, default="components"))
    max_pixels = int(params.get("max_pixels", 900))

    mesh, source = _load_mesh(project_id, relative)
    face_labels, count = _face_component_labels(mesh)
    unique, sizes = np.unique(face_labels, return_counts=True)
    order = np.argsort(-sizes)
    total = int(sizes.sum())
    stats = {
        "component_count": count,
        "faces_in_largest": int(sizes[order[0]]),
        "largest_fraction": round(float(sizes[order[0]]) / total, 4),
        "median_faces": int(np.median(sizes)),
        "components_with_one_face": int((sizes == 1).sum()),
        "components_under_10_faces": int((sizes < 10).sum()),
        "triangle_count": total,
    }

    # Distinct colour per component: golden-ratio hue walk, shaded by the face normal.
    index = np.arange(len(unique), dtype=np.float64)
    hue = (index * 0.61803398875) % 1.0
    colours = cv2.cvtColor(
        np.stack([(hue * 180).astype(np.uint8), np.full(len(unique), 220, np.uint8), np.full(len(unique), 235, np.uint8)], axis=1)[:, None, :],
        cv2.COLOR_HSV2BGR,
    )[:, 0, :].astype(np.float64)
    palette = {int(label): colours[i] for i, label in enumerate(unique)}
    face_colour = np.array([palette[int(label)] for label in face_labels], dtype=np.float64)

    import render_worker

    up_axis = "z" if source.suffix.lower() not in {".glb", ".gltf"} else "y"
    faces = np.asarray(mesh.faces, dtype=np.int64)
    vertices = np.asarray(mesh.vertices, dtype=np.float64)
    files = []
    for label, view in (("front", render_worker._camera("front", None, None, up_axis=up_axis)), ("3q", render_worker._camera(None, 30.0, 20.0, up_axis=up_axis))):
        forward, right, up = view
        local = vertices - vertices.mean(axis=0)
        mm = max(float(max(mesh.extents)) / 420.0, 0.01)
        px = local @ right / mm
        py = local @ up / mm
        width = int(np.ceil(px.max() - px.min())) + 92
        height = int(np.ceil(py.max() - py.min())) + 92
        scale = max(width / max_pixels, height / max_pixels, 1.0)
        width = int(width / scale)
        height = int(height / scale)
        step = mm * scale
        sx = px / scale + 46 - px.min() / scale
        sy = 46 + py.max() / scale - py / scale
        normals = np.asarray(mesh.face_normals, dtype=np.float64)
        light = -forward + 0.35 * up + 0.25 * right
        light = light / np.linalg.norm(light)
        shade = 0.45 + 0.55 * np.abs(normals @ light)
        flat = np.clip(face_colour * shade[:, None], 0, 255).astype(np.uint8)
        depth = local @ forward
        triangles = np.stack([sx[faces], sy[faces]], axis=-1)
        image, painted = render_worker._rasterise(triangles, (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]), flat, width, height)
        render_worker._caption(
            image,
            [
                f"components {label}  {count} pieces",
                f"source {source.name}  {len(faces)} tris",
                f"scale {step:.4f} mm/px  ({width} x {height} px)",
            ],
        )
        out = project_path(project_id, f"observations/{name}-{label}.png")
        out.parent.mkdir(parents=True, exist_ok=True)
        cv2.imwrite(str(out), image)
        files.append(file_record(out))

    report = {"source": file_record(source), **stats, "files": files}
    write_json(project_path(project_id, f"measurements/{name}-components.json"), report)
    return report


def _voxel_mesh(matrix, pitch: float, origin):
    """Build a closed blocky surface mesh from a filled boolean voxel grid."""
    padded = np.pad(matrix.astype(bool), 1, constant_values=False)
    vertices = []
    faces = []
    offsets = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]
    base_index = 0
    for axis in range(3):
        for sign in (1, -1):
            neighbour = np.roll(padded, -sign, axis=axis)
            exposed = padded & ~neighbour
            cells = np.argwhere(exposed) - 1  # undo pad
            if len(cells) == 0:
                continue
            # the four corners of the face on the voxel boundary
            a = cells.copy()
            if sign == 1:
                a[:, axis] += 1
            u = (axis + 1) % 3
            v = (axis + 2) % 3
            corners = []
            for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1)):
                c = a.copy()
                c[:, u] += du
                c[:, v] += dv
                corners.append(c)
            block = np.stack(corners, axis=1)  # (n,4,3)
            block = block * pitch + np.asarray(origin)
            vertices.append(block.reshape(-1, 3))
            n = len(cells)
            quads = np.array([[0, 1, 2], [0, 2, 3]]) + np.arange(n)[:, None, None] * 4 + base_index
            if sign == -1:
                quads = quads[:, ::-1]
            faces.append(quads.reshape(-1, 3))
            base_index += n * 4
    if not vertices:
        return None
    mesh = trimesh.Trimesh(vertices=np.vstack(vertices), faces=np.vstack(faces), process=True)
    return mesh


def op_repair(params: dict) -> dict:
    """Try to make a clean solid from a mesh and measure the shape drift."""
    _need_engine()
    project_id = require(params, "project_id", str)
    relative = require(params, "path", str)
    pitch = float(require(params, "pitch_mm", (int, float), default=4.0))
    max_drift = float(require(params, "max_drift_mm", (int, float), default=0.3))
    name = safe_name(require(params, "name", str, default="repair"))
    samples = int(require(params, "samples", int, default=2000))

    mesh, source = _load_mesh(project_id, relative)
    steps = []

    # Step 1: manifold3d cleaning. It only accepts a manifold triangle mesh.
    step1 = {"step": "manifold3d_clean", "ok": False}
    try:
        import manifold3d

        solid = manifold3d.Manifold(manifold3d.Mesh(
            vert_properties=np.asarray(mesh.vertices, dtype=np.float32),
            tri_verts=np.asarray(mesh.faces, dtype=np.uint32),
        ))
        step1["status"] = str(solid.status())
        step1["ok"] = solid.status() == manifold3d.Error.NoError
    except Exception as exc:  # noqa: BLE001
        step1["error"] = f"{type(exc).__name__}: {exc}"
    steps.append(step1)

    # Step 2: voxel remesh at a stated pitch.
    started = time.perf_counter()
    step2 = {"step": "voxel_remesh", "pitch_mm": pitch, "ok": False}
    repaired = None
    try:
        grid = mesh.voxelized(pitch=pitch)
        filled = grid.fill()
        repaired = _voxel_mesh(filled.matrix, pitch, filled.transform[:3, 3])
        if repaired is not None:
            step2.update(
                {
                    "ok": bool(repaired.is_watertight),
                    "voxels": int(filled.matrix.sum()),
                    "triangles": int(len(repaired.faces)),
                    "watertight": bool(repaired.is_watertight),
                    "components": _components(repaired),
                }
            )
    except Exception as exc:  # noqa: BLE001
        step2["error"] = f"{type(exc).__name__}: {exc}"
    step2["seconds"] = round(time.perf_counter() - started, 2)
    steps.append(step2)

    report = {
        "source": file_record(source),
        "max_drift_mm": max_drift,
        "steps": steps,
        "status": "failed",
    }

    if repaired is not None:
        # Step 3: dimension drift against the round 33 measurements.
        original_box = mesh.bounds
        repaired_box = repaired.bounds
        box_drift = np.abs(original_box - repaired_box).max(axis=0)
        points_a = _sample(mesh, samples, 11)
        points_b = _sample(repaired, samples, 12)
        drift_ab = _surface_distances(points_a, repaired)
        drift_ba = _surface_distances(points_b, mesh)
        worst = float(max(drift_ab.max(), drift_ba.max()))
        report["drift"] = {
            "bbox_min_mm": [round(float(v), 3) for v in repaired_box[0]],
            "bbox_max_mm": [round(float(v), 3) for v in repaired_box[1]],
            "bbox_delta_mm": [round(float(v), 3) for v in box_drift],
            "hausdorff_mm": round(worst, 4),
            "p95_mm": round(float(max(np.percentile(drift_ab, 95), np.percentile(drift_ba, 95))), 4),
            "volume_original_mm3": round(float(mesh.volume), 1),
            "volume_repaired_mm3": round(float(repaired.volume), 1),
            "volume_delta_fraction": round((float(repaired.volume) - float(mesh.volume)) / float(mesh.volume), 4),
        }
        report["drift"]["exceeds_limit"] = worst > max_drift
        candidate = project_path(project_id, f"observations/{name}-candidate.stl")
        candidate.parent.mkdir(parents=True, exist_ok=True)
        repaired.export(str(candidate))
        report["candidate_stl"] = file_record(candidate)
        if worst <= max_drift:
            report["status"] = "clean"
            shipped = project_path(project_id, f"exports/{name}.stl")
            shipped.parent.mkdir(parents=True, exist_ok=True)
            repaired.export(str(shipped))
            report["shipped_stl"] = file_record(shipped)
        else:
            report["status"] = "stopped"
            report["message"] = (
                f"repair drift {worst:.3f} mm exceeds the {max_drift} mm limit; not shipped"
            )

    write_json(project_path(project_id, f"measurements/{name}-repair.json"), report)
    return report


def _revision_manifest(project_id: str, revision) -> tuple[str, dict]:
    text = str(revision)
    name = f"rev-{int(text):03d}" if text.isdigit() else text
    path = project_path(project_id, f"checkpoints/{name}.json")
    if not path.exists():
        raise WorkerError("no_revision", f"revision {name} has no checkpoint", "run the operation that creates it first")
    return name, json.loads(path.read_text(encoding="utf-8"))


def _revision_model(project_id: str, revision) -> dict:
    name, manifest = _revision_manifest(project_id, revision)
    for entry in manifest["files"]:
        if entry["path"].lower().endswith((".stl", ".glb")):
            return {"revision": name, "path": entry["path"], "sha256": entry["sha256"], "bytes": entry["bytes"]}
    raise WorkerError("no_model", f"revision {name} contains no mesh file")


def op_revision_diff(params: dict) -> dict:
    """mesh_compare and silhouette_compare between two revisions of one project."""
    _need_engine()
    project_id = require(params, "project_id", str)
    revision_a = require(params, "revision_a", (int, str))
    revision_b = require(params, "revision_b", (int, str))
    samples = int(require(params, "samples", int, default=2000))
    mm_per_px = float(require(params, "mm_per_px", (int, float), default=1.0))
    name = safe_name(require(params, "name", str, default="revision-diff"))

    a = _revision_model(project_id, revision_a)
    b = _revision_model(project_id, revision_b)
    identical = a["sha256"] == b["sha256"]

    def materialise(entry: dict, tag: str) -> str:
        blob = project_path(project_id, f"checkpoints/blobs/{entry['sha256']}")
        target = project_path(project_id, f"observations/{name}-{tag}{Path(entry['path']).suffix.lower()}")
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.exists() or file_record(target)["sha256"] != entry["sha256"]:
            if not blob.exists():
                raise WorkerError("missing_blob", f"the blob for {entry['path']} is gone")
            target.write_bytes(blob.read_bytes())
        return f"observations/{name}-{tag}{Path(entry['path']).suffix.lower()}"

    path_a = materialise(a, "a")
    path_b = materialise(b, "b")
    compared = op_compare({"project_id": project_id, "mesh_a": path_a, "mesh_b": path_b, "samples": samples})
    silhouette = op_silhouette(
        {
            "project_id": project_id,
            "mesh_a": path_a,
            "mesh_b": path_b,
            "views": ["front", "right", "top"],
            "mm_per_px": mm_per_px,
            "name": name,
        }
    )
    report = {
        "revision_a": a,
        "revision_b": b,
        "identical_bytes": identical,
        "compare": compared,
        "silhouette": silhouette,
    }
    write_json(project_path(project_id, f"measurements/{name}.json"), report)
    return report



def op_export_gate(params: dict) -> dict:
    """Export gate: refuse to export a vest model that fails health or teeth.

    Checks: watertight true, component_count 1, boundary_edges 0,
    nonmanifold_edges 0, no zero-area triangles, and the teeth detector on
    every requested silhouette edge (deviation and reversals limits).
    On pass the model is copied to `dest`; on fail the call is refused with
    the reasons and nothing is exported.
    """
    _need_engine()
    import shutil

    project_id = require(params, "project_id", str)
    relative = require(params, "path", str)
    dest = params.get("dest")
    expect_components = int(params.get("expect_components", 1))
    teeth = params.get("teeth", {}) or {}
    views = teeth.get("views", ["front"])
    boundaries = teeth.get("boundaries", ["top", "bottom"])
    spans = teeth.get("spans", [[0.0, 0.25], [0.25, 0.5], [0.5, 0.75], [0.75, 1.0]])
    mm_per_px = float(teeth.get("mm_per_px", 0.25))
    tolerance_mm = float(teeth.get("tolerance_mm", 0.15))
    max_reversals = int(teeth.get("max_reversals", 0))

    mesh, source = _load_mesh(project_id, relative)
    health = _health(mesh)
    raw = _raw_stl_counts(source)
    reasons = []
    if raw["raw_zero_area_triangles"]:
        reasons.append("raw_zero_area_triangles %d (need 0)" % raw["raw_zero_area_triangles"])
    if raw["raw_edges_more_than_2_faces"]:
        reasons.append("raw_nonmanifold_edges %d (need 0)" % raw["raw_edges_more_than_2_faces"])
    if not health["watertight"]:
        reasons.append("watertight false")
    if health["component_count"] != expect_components:
        reasons.append("component_count %d (need %d)" % (health["component_count"], expect_components))
    if health["boundary_edges"] != 0:
        reasons.append("boundary_edges %d (need 0)" % health["boundary_edges"])
    if health["nonmanifold_edges"] != 0:
        reasons.append("nonmanifold_edges %d (need 0)" % health["nonmanifold_edges"])
    if not health["winding_consistent"]:
        reasons.append("winding inconsistent")
    if not health["is_volume"]:
        reasons.append("is_volume false")
    zero = int((np.asarray(mesh.area_faces) < 1e-9).sum())
    if zero:
        reasons.append("zero_area_triangles %d (need 0)" % zero)
    if expect_components > 1 and health["component_count"] == expect_components:
        # Multi-body assembly gate: every body must be its own closed manifold solid.
        try:
            from scipy.sparse import coo_matrix
            from scipy.sparse.csgraph import connected_components as _cc
            vv = np.asarray(mesh.vertices, float); ff = np.asarray(mesh.faces, int)
            ee = np.unique(np.sort(np.vstack([ff[:, [0, 1]], ff[:, [1, 2]], ff[:, [2, 0]]]), axis=1), axis=0)
            aa = coo_matrix((np.ones(len(ee)), (ee[:, 0], ee[:, 1])), shape=(len(vv), len(vv)))
            ncomp, vlab = _cc(aa, directed=False)
            flab = vlab[ff[:, 0]]
            for k in range(ncomp):
                idx = np.where(flab == k)[0]
                fs = ff[idx]; used, inv = np.unique(fs, return_inverse=True)
                bm = mesh.__class__(vertices=vv[used], faces=inv.reshape(-1, 3), process=False)
                bh = _health(bm)
                bz = int((np.asarray(bm.area_faces) < 1e-9).sum())
                if not bh["watertight"]:
                    reasons.append("body %d watertight false" % k)
                if bh["boundary_edges"] != 0:
                    reasons.append("body %d boundary_edges %d (need 0)" % (k, bh["boundary_edges"]))
                if bh["nonmanifold_edges"] != 0:
                    reasons.append("body %d nonmanifold_edges %d (need 0)" % (k, bh["nonmanifold_edges"]))
                if not bh["winding_consistent"]:
                    reasons.append("body %d winding inconsistent" % k)
                if not bh["is_volume"]:
                    reasons.append("body %d is_volume false" % k)
                if bz:
                    reasons.append("body %d zero_area_triangles %d (need 0)" % (k, bz))
        except Exception as exc:
            reasons.append("multi-body split failed: %s" % exc)

    teeth_rows = []
    if not reasons:
        for view in views:
            for boundary in boundaries:
                for index, span in enumerate(spans):
                    span = [float(span[0]), float(span[1])]
                    row = op_ragged_edge({
                        "project_id": project_id,
                        "path": relative,
                        "view": view,
                        "boundary": boundary,
                        "span": span,
                        "mm_per_px": mm_per_px,
                        "name": "gate-%s-%s-%02d" % (view, boundary, index + 1),
                        "tolerance_mm": tolerance_mm,
                        "max_reversals": max_reversals,
                    })
                    teeth_rows.append({
                        "view": view,
                        "boundary": boundary,
                        "span": span,
                        "max_deviation_mm": row["max_deviation_mm"],
                        "reversals": row["reversals"],
                        "verdict": row["verdict"],
                    })
                    if row["verdict"] != "PASS":
                        reasons.append(
                            "teeth %s %s span [%.2f, %.2f]: %.3f mm, %d reversals (limit %.2f mm, %d)"
                            % (view, boundary, span[0], span[1], row["max_deviation_mm"], row["reversals"], tolerance_mm, max_reversals)
                        )

    report = {
        "path": relative,
        "health": health,
        "raw": raw,
        "zero_area_triangles": zero,
        "teeth": teeth_rows,
        "dest": dest,
        "verdict": "PASS" if not reasons else "REFUSED",
        "reasons": reasons,
    }
    if reasons:
        raise WorkerError(
            "export_refused",
            "vest export gate refused %s: %s" % (relative, "; ".join(reasons)),
            "the model did not export; fix the listed faults and run the gate again",
        )
    if dest:
        target = project_path(project_id, dest)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
        report["exported"] = file_record(target)
    return report


def _camera_with_up(view_name: str, up_axis: str):
    import render_worker

    return render_worker._camera(view_name, None, None, up_axis=up_axis)


OPERATIONS = {
    "health": op_health,
    "boolean": op_boolean,
    "inspect": op_inspect,
    "compare": op_compare,
    "silhouette": op_silhouette,
    "defects": op_defects,
    "ragged_edge": op_ragged_edge,
    "repair": op_repair,
    "revision_diff": op_revision_diff,
    "components": op_components,
    "export_gate": op_export_gate,
}

if __name__ == "__main__":
    raise SystemExit(serve("mesh", TOOL, OPERATIONS))
