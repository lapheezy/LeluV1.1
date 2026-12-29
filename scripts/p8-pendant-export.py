#!/usr/bin/env python3
"""P8 local engineering exports for the LÉLU EEG pendant.

Runs inside the pinned `.lelu-engineering` runtime only. No network, no paid
API, no Meshy. Builds a real closed teardrop pendant shell from the P4 pendant
spec's chosen-default parameters (teardrop height/width, shell depth, wall
thickness, copper bezel default), exports STL and binary GLB, re-opens both
files with trimesh, and writes exports-summary.json.

The mesh is the copper frame/shell only (a closed solid with an open front
cavity). The glass inset, electronics, bail and chain are specified in the P4
product package but are not modelled in this single shell mesh. STEP B-rep
export is not available for the pendant in the local runtime; that limit is
recorded in the summary rather than hidden.

Run:
    P8_OUT_DIR=<dir> .lelu-engineering/shared/venv/bin/python scripts/p8-pendant-export.py
"""
from __future__ import annotations

import datetime
import hashlib
import json
import math
import os
import platform
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
import trimesh  # noqa: E402
import numpy as np  # noqa: E402
from shapely.geometry import MultiPoint  # noqa: E402
from shapely.geometry.polygon import orient  # noqa: E402

DEFAULT_SPEC = ROOT / "docs/missions/universal-creative-engineering-autonomy/evidence/p4/pendant-spec.json"
OUT = Path(os.environ.get("P8_OUT_DIR") or (ROOT / "docs/missions/universal-creative-engineering-autonomy/evidence/p8/pendant")).resolve()
SPEC_PATH = Path(os.environ.get("P8_PENDANT_SPEC") or DEFAULT_SPEC).resolve()
COPPER_DENSITY_G_PER_CM3 = 8.96
SEGMENTS = 96


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def mesh_health(mesh: trimesh.Trimesh, unit: str = "mm") -> dict:
    edges = mesh.edges_sorted
    _, counts = np.unique(edges, axis=0, return_counts=True)
    boundary = int((counts == 1).sum())
    nonmanifold = int((counts > 2).sum())
    euler = int(len(mesh.vertices) - len(mesh.edges_unique) + len(mesh.faces))
    genus = (2 - euler) / 2.0 if boundary == 0 and nonmanifold == 0 else None
    out = {
        "vertices": int(len(mesh.vertices)),
        "triangles": int(len(mesh.faces)),
        "watertight": bool(mesh.is_watertight),
        "winding_consistent": bool(mesh.is_winding_consistent),
        "is_volume": bool(mesh.is_volume),
        "euler_number": euler,
        "genus": genus,
        "boundary_edges": boundary,
        "nonmanifold_edges": nonmanifold,
        "manifold": bool(mesh.is_watertight and boundary == 0 and nonmanifold == 0),
        "units": unit,
    }
    if unit == "mm":
        out.update(
            {
                "volume_mm3": round(float(mesh.volume), 3),
                "area_mm2": round(float(mesh.area), 3),
                "bounds_mm": [round(float(x), 3) for x in mesh.bounds.flatten()],
                "extents_mm": [round(float(x), 3) for x in mesh.extents],
            }
        )
    else:
        out.update(
            {
                "volume_m3": round(float(mesh.volume), 9),
                "area_m2": round(float(mesh.area), 9),
                "bounds_m": [round(float(x), 6) for x in mesh.bounds.flatten()],
                "extents_m": [round(float(x), 6) for x in mesh.extents],
            }
        )
    return out


def read_parameters() -> tuple[dict, dict]:
    spec = json.loads(SPEC_PATH.read_text(encoding="utf-8"))
    values: dict[str, float] = {}
    fields: list[dict] = []
    for field in spec.get("fields", []):
        name = str(field.get("field", ""))
        if name.startswith("params.") and isinstance(field.get("value"), (int, float)):
            values[name.split(".", 1)[1]] = float(field["value"])
            fields.append({"field": name, "value": field["value"], "origin": field.get("origin"), "note": field.get("note")})
    ps = spec.get("productSpecification", {})
    bezel: float | None = None
    for dim in ps.get("dimensions", []):
        if dim.get("id") == "dim-bezel-width" and isinstance(dim.get("value"), (int, float)):
            bezel = float(dim["value"])
            fields.append({"field": "productSpecification.dimensions.dim-bezel-width", "value": dim["value"], "origin": dim.get("basis"), "note": dim.get("note")})
    required = ["teardropHeightMm", "teardropWidthMm", "shellDepthMm", "wallMm", "displayDiaMm", "bailBoreMm"]
    missing = [key for key in required if key not in values]
    if missing:
        raise ValueError(f"P4 pendant spec is missing chosen-default parameters: {missing}")
    if bezel is None:
        raise ValueError("P4 pendant spec has no dim-bezel-width chosen default")
    params = {
        "teardropHeightMm": values["teardropHeightMm"],
        "teardropWidthMm": values["teardropWidthMm"],
        "shellDepthMm": values["shellDepthMm"],
        "wallMm": values["wallMm"],
        "displayDiaMm": values["displayDiaMm"],
        "bailBoreMm": values["bailBoreMm"],
        "bezelWidthMm": bezel,
        "sensorCount": Values.safe_number(values.get("sensorCount"), 4),
        "chainLengthMm": Values.safe_number(values.get("chainLengthMm"), 550),
        "batteryMah": Values.safe_number(values.get("batteryMah"), 90),
        "ledCount": Values.safe_number(values.get("ledCount"), 6),
    }
    return params, {"specPath": str(SPEC_PATH), "specFamily": spec.get("family"), "flagshipId": (spec.get("flagship") or {}).get("id"), "fieldsUsed": fields}


class Values:
    @staticmethod
    def safe_number(value: float | None, default: float) -> float:
        return float(value) if isinstance(value, (int, float)) and math.isfinite(value) else default


def teardrop_polygon(width_mm: float, height_mm: float):
    """A rounded-top teardrop that reaches height_mm and width_mm exactly."""
    radius = width_mm / 2.0
    top = height_mm / 2.0
    centre_y = top - radius
    circle = [
        (radius * math.cos(2 * math.pi * i / SEGMENTS), centre_y + radius * math.sin(2 * math.pi * i / SEGMENTS))
        for i in range(SEGMENTS)
    ]
    point = (0.0, -height_mm / 2.0)
    hull = MultiPoint([*circle, point]).convex_hull
    return orient(hull, sign=1.0)


def build_shell(params: dict) -> tuple[trimesh.Trimesh, dict]:
    h = params["teardropHeightMm"]
    w = params["teardropWidthMm"]
    d = params["shellDepthMm"]
    wall = params["wallMm"]
    outer_poly = teardrop_polygon(w, h)
    cavity_poly = outer_poly.buffer(-wall, join_style=2)
    if cavity_poly.is_empty or cavity_poly.area <= 0:
        raise ValueError("pendant wall thickness leaves no cavity")
    outer = trimesh.creation.extrude_polygon(outer_poly, height=d)
    cavity = trimesh.creation.extrude_polygon(cavity_poly, height=max(0.1, d - wall) + 1.0)
    cavity.apply_translation((0.0, 0.0, wall))
    shell = trimesh.boolean.difference([outer, cavity], engine="manifold")
    if isinstance(shell, trimesh.Scene):
        shell = shell.to_mesh()
    shell.process(validate=True)
    info = {
        "outerPolygonAreaMm2": round(float(outer_poly.area), 3),
        "cavityPolygonAreaMm2": round(float(cavity_poly.area), 3),
        "backWallMm": wall,
        "sideWallMm": wall,
        "method": "shapely teardrop outline convex hull + trimesh extrusion + manifold3d boolean cavity",
    }
    return shell, info


def main() -> int:
    started = time.time()
    OUT.mkdir(parents=True, exist_ok=True)
    params, inputs = read_parameters()
    shell, build_info = build_shell(params)
    stl_path = OUT / "pendant-shell.stl"
    glb_path = OUT / "pendant-shell.glb"
    shell.export(stl_path)
    # STL is unitless (millimetres); glTF 2.0 requires metres, so export a
    # scaled copy for GLB and keep the STL in millimetres.
    glb_mesh = shell.copy()
    glb_mesh.apply_scale(0.001)
    glb_mesh.export(glb_path)

    stl_read = trimesh.load(stl_path, force="mesh")
    if isinstance(stl_read, trimesh.Scene):
        stl_read = stl_read.to_mesh()
    glb_scene = trimesh.load(glb_path, force="scene")
    glb_read = glb_scene.to_mesh() if isinstance(glb_scene, trimesh.Scene) else glb_scene
    stl_health = mesh_health(stl_read, "mm")
    glb_health = mesh_health(glb_read, "m")
    mass_g = round((stl_health["volume_mm3"] / 1000.0) * COPPER_DENSITY_G_PER_CM3, 2)
    extents = stl_health["extents_mm"]
    spec_ok = (
        abs(extents[0] - params["teardropWidthMm"]) <= 0.1
        and abs(extents[1] - params["teardropHeightMm"]) <= 0.1
        and abs(extents[2] - params["shellDepthMm"]) <= 0.1
        and abs(glb_health["extents_m"][0] - params["teardropWidthMm"] / 1000.0) <= 0.0001
        and abs(glb_health["extents_m"][1] - params["teardropHeightMm"] / 1000.0) <= 0.0001
        and abs(glb_health["extents_m"][2] - params["shellDepthMm"] / 1000.0) <= 0.0001
    )
    summary = {
        "kind": "p8-pendant-exports",
        "createdAt": datetime.datetime.utcnow().replace(microsecond=0).isoformat() + "Z",
        "durationMs": int((time.time() - started) * 1000),
        "runtime": {
            "python": platform.python_version(),
            "trimesh": getattr(trimesh, "__version__", "unknown"),
            "numpy": np.__version__,
            "executable": sys.executable,
        },
        "inputs": inputs,
        "parameters": params,
        "build": build_info,
        "stl": {
            "file": "pendant-shell.stl",
            "bytes": stl_path.stat().st_size,
            "sha256": sha256_file(stl_path),
            "health": stl_health,
        },
        "glb": {
            "file": "pendant-shell.glb",
            "bytes": glb_path.stat().st_size,
            "sha256": sha256_file(glb_path),
            "health": glb_health,
            "note": "Binary glTF 2.0, metres, Y-up, untextured single shell mesh.",
        },
        "massEstimateG": mass_g,
        "specExtentsMatch": spec_ok,
        "limitations": [
            "This mesh is the copper frame shell only (closed teardrop solid with an open front cavity). The glass inset, dome, electronics, bail and chain are in the P4 product package but are not part of this shell mesh.",
            "STL and GLB are exported and read back. There is no pendant STEP B-rep export in the local runtime; the vest STEP exporter is specific to the D58 vest model.",
            "The GLB is untextured; materials are not authored for the pendant shell.",
            "Mass is a mesh-derived copper-shell estimate at 8.96 g/cm3, not the P4 full BOM mass (58.59 g shipped / 46.59 g worn).",
            "Absolute millimetres are P4 chosen defaults because the single reference photograph has no scale; the reference mm values remain unknown.",
        ],
    }
    summary_path = OUT / "exports-summary.json"
    summary_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(f"STL: {stl_health['triangles']} triangles, watertight={stl_health['watertight']}, manifold={stl_health['manifold']}, {stl_path.stat().st_size} bytes")
    print(f"GLB: {glb_health['triangles']} triangles, watertight={glb_health['watertight']}, {glb_path.stat().st_size} bytes")
    print(f"extents: {extents} mm, spec match={spec_ok}, copper shell mass estimate {mass_g} g")
    print(f"summary: {summary_path}")
    failure = None
    if not (stl_health["watertight"] and stl_health["manifold"] and stl_health["is_volume"]):
        failure = "STL shell is not a closed manifold volume"
    elif not (glb_health["watertight"] and glb_health["triangles"] == stl_health["triangles"]):
        failure = "GLB read-back does not keep the closed mesh and triangle count"
    elif not spec_ok:
        failure = "mesh extents do not match the P4 chosen-default envelope"
    if failure:
        print(f"FAILED: {failure}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
