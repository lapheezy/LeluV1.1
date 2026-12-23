#!/usr/bin/env python3
"""Phase 5A proof: cut a flat panel along one smooth curve and weld a sheet to it.

The proof answers one question for the vest rebuild: can a panel be cut with a
closed boolean against a solid made from one smooth curve, and then be joined to
a shoulder sheet into one watertight piece?

Method
    panel   120 x 3 x 70 mm flat plate
    curve   z = 18 - 0.0018 x^2 (one smooth curve, x from -60 to +60)
    cutter  the solid above that curve, extruded across the panel thickness
    cut     panel MINUS cutter with manifold3d
    sheet   a 5 mm thick curved strip following the same curve, 20 mm wide,
            overlapping the cut face by 0.4 mm
    weld    cut panel UNION sheet with manifold3d

Pass limits
    watertight true, one component
    teeth detector: deviation under 0.15 mm, zero reversals
    cut edge follows the curve within 0.05 mm

Run:
    .lelu-engineering/shared/venv/bin/python engineering/proofs/cut_proof.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import trimesh
from shapely.geometry import Polygon

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "engineering" / "workers"))

PROJECT = "h1-59-cut-proof"
PROJECT_ROOT = REPO_ROOT / ".lelu-engineering" / "projects" / PROJECT
EXPORTS = PROJECT_ROOT / "exports"
EVIDENCE = REPO_ROOT / "docs" / "missions" / "h1-59" / "evidence" / "phase-5a"

PANEL_X, PANEL_Y, PANEL_Z = 60.0, 1.5, 35.0
SHEET_HALF_X = 40.0
SHEET_WIDE = 10.0
SHEET_THICK = 5.0
OVERLAP = 0.4


def curve(x):
    return 18.0 - 0.0018 * np.asarray(x, dtype=np.float64) ** 2


def curve_slope(x):
    return -0.0036 * np.asarray(x, dtype=np.float64)


def to_xz_plane(polygon_xy, half_width):
    """Extrude an (x, z) polygon along y from -half_width to +half_width."""
    solid = trimesh.creation.extrude_polygon(polygon_xy, height=2.0 * half_width)
    # extrude_polygon extrudes along +z from 0..h with the polygon in x-y.
    # Rotate +90 degrees about x, (x, y, z) -> (x, -z + half_width, y), so the
    # polygon plane becomes x-z and the extrusion becomes y. A rotation keeps
    # the winding, so the result is still a solid volume.
    old = np.asarray(solid.vertices, dtype=np.float64)
    vertices = old.copy()
    vertices[:, 1] = half_width - old[:, 2]
    vertices[:, 2] = old[:, 1]
    return trimesh.Trimesh(vertices=vertices, faces=np.asarray(solid.faces), process=True)


def main() -> int:
    EXPORTS.mkdir(parents=True, exist_ok=True)
    EVIDENCE.mkdir(parents=True, exist_ok=True)

    # --- panel and cutter -------------------------------------------------
    panel = trimesh.creation.box(extents=(2 * PANEL_X, 2 * PANEL_Y, 2 * PANEL_Z))
    xs = np.linspace(-70.0, 70.0, 561)
    cutter_poly = Polygon(
        [(float(x), float(curve(x))) for x in xs] + [(70.0, 60.0), (-70.0, 60.0)]
    )
    cutter = to_xz_plane(cutter_poly, 5.0)
    if not cutter.is_watertight:
        raise SystemExit("cutter is not watertight")

    cut = trimesh.boolean.difference([panel, cutter], engine="manifold")
    cut.export(str(EXPORTS / "panel-cut.stl"))

    # --- shoulder sheet ----------------------------------------------------
    xs_sheet = np.linspace(-SHEET_HALF_X, SHEET_HALF_X, 321)
    lower = [(float(x), float(curve(x) - OVERLAP)) for x in xs_sheet]
    upper = [(float(x), float(curve(x) + SHEET_THICK)) for x in xs_sheet[::-1]]
    sheet_poly = Polygon(lower + upper)
    sheet = to_xz_plane(sheet_poly, SHEET_WIDE)
    if not sheet.is_watertight:
        raise SystemExit("sheet is not watertight")
    sheet.export(str(EXPORTS / "shoulder-sheet.stl"))

    # --- weld --------------------------------------------------------------
    welded = trimesh.boolean.union([cut, sheet], engine="manifold")
    welded.export(str(EXPORTS / "panel-sheet-welded.stl"))

    # --- measurements ------------------------------------------------------
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components

    def component_count(mesh):
        edges = np.asarray(mesh.edges_unique, dtype=np.int64)
        n = len(mesh.vertices)
        graph = coo_matrix((np.ones(len(edges)), (edges[:, 0], edges[:, 1])), shape=(n, n))
        return int(connected_components(graph, directed=False)[0])

    # Cut edge against the analytic curve: every vertex of the cut face.
    cut_vertices = np.asarray(cut.vertices, dtype=np.float64)
    top_vertices = cut_vertices[cut_vertices[:, 2] > curve(PANEL_X) - 1.0]
    curve_error = np.abs(top_vertices[:, 2] - curve(top_vertices[:, 0]))
    # Signed perpendicular distance is smaller than the vertical error; report
    # the stricter vertical one.
    edge_deviation = float(curve_error.max())

    cut_health = {
        "watertight": bool(cut.is_watertight),
        "components": component_count(cut),
        "triangles": int(len(cut.faces)),
    }
    welded_health = {
        "watertight": bool(welded.is_watertight),
        "components": component_count(welded),
        "triangles": int(len(welded.faces)),
        "volume_mm3": round(float(welded.volume), 3),
    }

    # --- teeth detector on the cut panel alone -----------------------------
    import mesh_worker
    import render_worker

    teeth = mesh_worker.OPERATIONS["ragged_edge"](
        {
            "project_id": PROJECT,
            "path": "exports/panel-cut.stl",
            "view": "front",
            "boundary": "top",
            "span": [0.02, 0.98],
            # 0.025 mm/px: one pixel step (0.025 mm) is below the detector's
            # 0.0375 mm significance, so the measurement sees the curve and not
            # the pixel staircase.
            "mm_per_px": 0.025,
            "tolerance_mm": 0.15,
            "max_reversals": 0,
            "name": "cut-panel",
        }
    )

    # --- pictures ----------------------------------------------------------
    pictures = {}
    for name, relative, view in (
        ("cut-panel-front", "exports/panel-cut.stl", dict(axis="front", mm_per_px=0.5)),
        ("welded-front", "exports/panel-sheet-welded.stl", dict(axis="front", mm_per_px=0.5)),
        ("welded-3q", "exports/panel-sheet-welded.stl", dict(azimuth=30, elevation=15, mm_per_px=0.5)),
    ):
        rendered = render_worker.OPERATIONS["mesh_png"](
            {"project_id": PROJECT, "path": relative, "name": "proof-" + name, **view}
        )
        target = EVIDENCE / f"proof-{name}.png"
        target.write_bytes(Path(rendered["files"][0]["path"]).read_bytes())
        pictures[name] = target.name
    edge_source = Path(teeth["files"][0]["path"])
    (EVIDENCE / "proof-cut-panel-edge.png").write_bytes(edge_source.read_bytes())
    pictures["cut-panel-edge"] = "proof-cut-panel-edge.png"

    passed = (
        cut_health["watertight"]
        and cut_health["components"] == 1
        and welded_health["watertight"]
        and welded_health["components"] == 1
        and teeth["max_deviation_mm"] < 0.15
        and teeth["reversals"] == 0
        and edge_deviation <= 0.05
    )
    report = {
        "panel_mm": [2 * PANEL_X, 2 * PANEL_Y, 2 * PANEL_Z],
        "curve": "z = 18 - 0.0018 * x^2, x in [-60, 60]",
        "cutter": {"watertight": bool(cutter.is_watertight), "triangles": int(len(cutter.faces))},
        "sheet_mm": {"length": 2 * SHEET_HALF_X, "width": 2 * SHEET_WIDE, "thickness": SHEET_THICK, "overlap": OVERLAP},
        "cut_panel": cut_health,
        "welded": welded_health,
        "teeth": {
            "view": teeth["view"],
            "boundary": teeth["boundary"],
            "span": teeth["span"],
            "mm_per_px": teeth["mm_per_px"],
            "columns": teeth["columns"],
            "max_deviation_mm": teeth["max_deviation_mm"],
            "rms_deviation_mm": teeth["rms_deviation_mm"],
            "reversals": teeth["reversals"],
            "verdict": teeth["verdict"],
        },
        "cut_edge_vs_curve": {
            "limit_mm": 0.05,
            "max_deviation_mm": round(edge_deviation, 5),
            "vertices_checked": int(len(top_vertices)),
        },
        "limits": {"teeth_deviation_mm": 0.15, "teeth_reversals": 0, "edge_mm": 0.05},
        "pictures": pictures,
        "passed": bool(passed),
    }
    (EVIDENCE / "cut-proof.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
