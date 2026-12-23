#!/usr/bin/env python3
"""CAD worker: parametric B-rep solid, STEP/STL export, measurement from file.

Engine: build123d 0.14.0 on the OCCT kernel (cadquery-ocp-novtk).

Operations
    health          make a 10 mm cube and report its volume
    make_part       box with a through hole and filleted vertical edges,
                    exported to STEP and STL, then re-read and measured
    measure_step    read a STEP file and measure it from the file

Run:
    python engineering/workers/cad_worker.py --health
    python engineering/workers/cad_worker.py --request '{"operation":"make_part",
        "params":{"project_id":"demo","length":60,"width":40,"height":20,
                  "hole_diameter":16,"fillet_radius":4}}'
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import (  # noqa: E402
    WorkerError,
    file_record,
    prepare_native_libs,
    project_path,
    require,
    serve,
    write_json,
)

TOOL = {"name": "build123d", "version": "unknown", "kernel": "OCCT"}
NATIVE = prepare_native_libs()

try:
    import build123d as bd
    from OCP.BRepAdaptor import BRepAdaptor_Surface
    from OCP.BRepCheck import BRepCheck_Analyzer
    from OCP.GeomAbs import GeomAbs_Cylinder

    TOOL["version"] = getattr(bd, "__version__", "unknown")
    ENGINE_ERROR = None
except Exception as exc:  # noqa: BLE001
    bd = None
    ENGINE_ERROR = f"{type(exc).__name__}: {exc}"


def _need_engine() -> None:
    if bd is None:
        raise WorkerError(
            "engine_missing",
            f"build123d/OCP did not import: {ENGINE_ERROR}",
            "run engineering/runtime/bootstrap.py to install the pinned runtime",
        )


def _solid_volume(shape) -> float:
    solids = list(shape.solids())
    if not solids:
        raise WorkerError("no_solid", "the shape holds no solid")
    return sum(s.volume for s in solids)


def _is_valid(shape) -> bool:
    return bool(BRepCheck_Analyzer(shape.wrapped).IsValid())


def _cylinders(shape) -> list[dict]:
    """Every cylindrical face, with its radius measured from the geometry."""
    found = []
    for face in shape.faces():
        surface = BRepAdaptor_Surface(face.wrapped)
        if surface.GetType() != GeomAbs_Cylinder:
            continue
        cylinder = surface.Cylinder()
        axis = cylinder.Axis()
        found.append(
            {
                "radius_mm": round(cylinder.Radius(), 6),
                "diameter_mm": round(cylinder.Radius() * 2.0, 6),
                "axis_direction": [
                    round(axis.Direction().X(), 6),
                    round(axis.Direction().Y(), 6),
                    round(axis.Direction().Z(), 6),
                ],
                "area_mm2": round(face.area, 6),
            }
        )
    return found


def _bbox(shape) -> dict:
    box = shape.bounding_box()
    return {
        "min_mm": [round(box.min.X, 6), round(box.min.Y, 6), round(box.min.Z, 6)],
        "max_mm": [round(box.max.X, 6), round(box.max.Y, 6), round(box.max.Z, 6)],
        "size_mm": [
            round(box.size.X, 6),
            round(box.size.Y, 6),
            round(box.size.Z, 6),
        ],
    }


def _measure(shape) -> dict:
    return {
        "valid": _is_valid(shape),
        "volume_mm3": round(_solid_volume(shape), 6),
        "surface_area_mm2": round(shape.area, 6),
        "solid_count": len(list(shape.solids())),
        "face_count": len(list(shape.faces())),
        "edge_count": len(list(shape.edges())),
        "bounding_box": _bbox(shape),
        "cylindrical_faces": _cylinders(shape),
    }


def op_health(params: dict) -> dict:
    _need_engine()
    cube = bd.Solid.make_box(10, 10, 10)
    volume = _solid_volume(cube)
    if abs(volume - 1000.0) > 1e-6:
        raise WorkerError("health_failed", f"10 mm cube volume is {volume}, expected 1000")
    return {
        "engine": "build123d",
        "version": TOOL["version"],
        "kernel": "OCCT",
        "probe": "10 mm cube",
        "volume_mm3": round(volume, 6),
        "valid": _is_valid(cube),
        "native_libs": NATIVE,
    }


def op_make_part(params: dict) -> dict:
    _need_engine()
    project_id = require(params, "project_id", str)
    length = float(require(params, "length", (int, float)))
    width = float(require(params, "width", (int, float)))
    height = float(require(params, "height", (int, float)))
    hole_diameter = float(require(params, "hole_diameter", (int, float)))
    fillet_radius = float(require(params, "fillet_radius", (int, float)))
    stem = require(params, "name", str, default="part")

    if min(length, width, height, hole_diameter, fillet_radius) <= 0:
        raise WorkerError("bad_param", "all dimensions must be positive")
    if hole_diameter >= min(length, width):
        raise WorkerError("bad_param", "hole_diameter must be smaller than length and width")
    if fillet_radius >= min(length, width, height) / 2:
        raise WorkerError("bad_param", "fillet_radius is too large for the box")

    with bd.BuildPart() as part:
        bd.Box(length, width, height)
        bd.Cylinder(
            radius=hole_diameter / 2.0,
            height=height * 2.0,
            mode=bd.Mode.SUBTRACT,
        )
        bd.fillet(part.edges().filter_by(bd.Axis.Z), radius=fillet_radius)

    solid = part.part
    in_memory = _measure(solid)

    step_path = project_path(project_id, f"exports/{stem}.step")
    stl_path = project_path(project_id, f"exports/{stem}.stl")
    step_path.parent.mkdir(parents=True, exist_ok=True)
    bd.export_step(solid, str(step_path))
    bd.export_stl(solid, str(stl_path), tolerance=0.01, angular_tolerance=0.1)
    if bool(params.get("deterministic_step", False)):
        # The OCCT writer stamps the current time into FILE_NAME. Replace only
        # that timestamp so a repeat build gives byte-identical STEP files.
        import re

        text = step_path.read_text(encoding="utf-8", errors="replace")
        text = re.sub(
            r"(FILE_NAME\('[^']*',')[^']*'",
            r"\g<1>1970-01-01T00:00:00'",
            text,
            count=1,
        )
        step_path.write_text(text, encoding="utf-8")

    # Measure again FROM the exported files, not from the numbers passed in.
    reimported = bd.import_step(str(step_path))
    from_step = _measure(reimported)

    import trimesh

    mesh = trimesh.load(str(stl_path), force="mesh")
    from_stl = {
        "volume_mm3": round(float(mesh.volume), 6),
        "watertight": bool(mesh.is_watertight),
        "body_count": int(mesh.body_count),
        "triangle_count": int(len(mesh.faces)),
        "bounding_box_size_mm": [round(float(v), 6) for v in mesh.extents],
    }

    holes = [c for c in from_step["cylindrical_faces"] if c["axis_direction"][2] != 0.0]
    measured_hole = max((c["diameter_mm"] for c in holes), default=None)
    if measured_hole is None:
        raise WorkerError("measure_failed", "no cylindrical face found in the re-read STEP")

    checks = {
        "step_valid": from_step["valid"],
        "step_volume_matches_model": abs(from_step["volume_mm3"] - in_memory["volume_mm3"])
        < 1e-3,
        "hole_diameter_matches_request": abs(measured_hole - hole_diameter) < 1e-3,
        "stl_watertight": from_stl["watertight"],
        "stl_volume_within_1pct": abs(from_stl["volume_mm3"] - from_step["volume_mm3"])
        <= max(0.01 * from_step["volume_mm3"], 1.0),
    }
    failed = [name for name, ok in checks.items() if not ok]
    if failed:
        raise WorkerError("check_failed", "failed checks: " + ", ".join(failed))

    report = {
        "parameters": {
            "length": length,
            "width": width,
            "height": height,
            "hole_diameter": hole_diameter,
            "fillet_radius": fillet_radius,
            "deterministic_step": bool(params.get("deterministic_step", False)),
        },
        "measured_from_step": from_step,
        "measured_from_stl": from_stl,
        "measured_hole_diameter_mm": measured_hole,
        "checks": checks,
        "files": [file_record(step_path), file_record(stl_path)],
    }
    report_path = project_path(project_id, f"measurements/{stem}-cad.json")
    write_json(report_path, report)
    report["report_path"] = str(report_path.relative_to(project_path(project_id, ".")))
    return report


def op_measure_step(params: dict) -> dict:
    _need_engine()
    project_id = require(params, "project_id", str)
    relative = require(params, "path", str)
    path = project_path(project_id, relative, must_exist=True)
    shape = bd.import_step(str(path))
    return {"path": relative, "measured": _measure(shape)}


OPERATIONS = {
    "health": op_health,
    "make_part": op_make_part,
    "measure_step": op_measure_step,
}

if __name__ == "__main__":
    raise SystemExit(serve("cad", TOOL, OPERATIONS))
