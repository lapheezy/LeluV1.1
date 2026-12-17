#!/usr/bin/env python3
"""Permanent H1-59 parts library: save good shapes once, reuse by build function."""
from __future__ import annotations
import json, os
import numpy as np
import trimesh
from shapely.geometry import Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
PARTS = os.path.join(HERE, "parts")


def params():
    return json.load(open(os.path.join(HERE, "params.json")))


def _load(name):
    return json.load(open(os.path.join(PARTS, name)))


def build_six_rings():
    """Build the six accepted hardware ring solids from the saved contact table."""
    data = _load("six_rings.json")
    out = []
    for r in data["rings"]:
        m = trimesh.creation.torus(major_radius=r["major_radius_mm"], minor_radius=r["minor_radius_mm"],
                                   major_segments=96, minor_segments=24)
        n = np.asarray(r["surface_normal"], float)
        t = trimesh.geometry.align_vectors([0.0, 0.0, 1.0], n)
        m.apply_transform(t)
        m.apply_translation(np.asarray(r["ring_center_mm"], float))
        out.append({"name": r["name"], "mesh": m, "major_radius_mm": r["major_radius_mm"],
                    "minor_radius_mm": r["minor_radius_mm"], "center_mm": r["ring_center_mm"],
                    "properties": {"watertight": bool(m.is_watertight), "faces": int(len(m.faces))}})
    return out


def build_shoulder_outline(side="top"):
    """Return the saved accepted D67 shoulder/upper outline polygon (mm)."""
    data = _load("shoulder_d67.json")
    pts = np.asarray(data["outlines_mm"][side], float)
    return Polygon(pts).buffer(0)


def build_collar():
    """Return the saved accepted collar gap and heights (front and back)."""
    return _load("collar_d67.json")


def build_symmetric_shoulder_part():
    """Return the saved good symmetric shoulder/side-wing part (D68 shape) for reuse."""
    import numpy as np, trimesh
    d = np.load(os.path.join(PARTS, "symmetric_shoulder_d68.npz"))
    return trimesh.Trimesh(vertices=d["vertices"], faces=d["faces"], process=False)


def save_parts_from_sources():
    """Create the parts JSON once from accepted evidence (run only when sources change)."""
    os.makedirs(PARTS, exist_ok=True)
    root = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
    ring = json.load(open(os.path.join(root, "docs/missions/h1-59/evidence/step8c/step8c-ring-contact.json")))
    rings = [{k: r[k] for k in ("name", "contact_point_mm", "surface_normal", "ring_center_mm",
                                 "major_radius_mm", "minor_radius_mm", "min_gap_to_gel_mm")} for r in ring["rings"]]
    json.dump({"source": "docs/missions/h1-59/evidence/step8c/step8c-ring-contact.json", "rings": rings,
               "count": len(rings)}, open(os.path.join(PARTS, "six_rings.json"), "w"), indent=1)
    # shoulder and collar good shapes from accepted D67 report and STL top silhouette
    rep = json.load(open(os.path.join(root, "docs/missions/h1-59/evidence/step8d67/moulded-d67-report.json")))
    sn = rep["shape_numbers"]
    collar = {
        "source": "docs/missions/h1-59/evidence/step8d67/moulded-d67-report.json",
        "accepted_commit": "57595861",
        "collar_half_width_front_mm": sn["collar_half_width_front_mm"]["d67"],
        "collar_half_width_back_mm": sn["collar_half_width_back_mm"]["d67"],
        "shoulder_top_front_left_mm": sn["shoulder_top_front_left_mm"]["d67"],
        "shoulder_top_front_right_mm": sn["shoulder_top_front_right_mm"]["d67"],
        "shoulder_top_back_left_mm": sn["shoulder_top_back_left_mm"]["d67"],
        "shoulder_top_back_right_mm": sn["shoulder_top_back_right_mm"]["d67"],
        "collar_bottom_front_mm": rep["measured_d67"]["collar_bottom_front_mm"],
        "collar_bottom_back_mm": rep["measured_d67"]["collar_bottom_back_mm"],
        "wall_mm": 1.5
    }
    json.dump(collar, open(os.path.join(PARTS, "collar_d67.json"), "w"), indent=1)
    # top-view silhouette outline of D67 STL (outer contour, 180 sampled points)
    stl = os.path.join(root, "docs/missions/h1-59/evidence/step8d67/vest-moulded-d67.stl")
    m = trimesh.load(stl, force="mesh", process=True)
    v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
    # quick convex-ish outer outline per quadrant: max radius point cloud sample
    tri = v[f][:, :, :2]
    pts = tri.reshape(-1, 2)
    ang = np.arctan2(pts[:, 1], pts[:, 0])
    rad = np.linspace(0, 2 * np.pi, 180, endpoint=False)
    ring_pts = []
    for a in rad:
        d = np.abs(np.angle(np.exp(1j * (ang - a))))
        sel = pts[d < (2 * np.pi / 180)]
        if len(sel):
            ring_pts.append(sel[np.argmax(np.linalg.norm(sel, axis=1))].tolist())
    # shoulder part is the accepted upper outline: keep points with plan radius + z-extent note
    json.dump({"source": "docs/missions/h1-59/evidence/step8d67/vest-moulded-d67.stl",
               "accepted_commit": "57595861",
               "outlines_mm": {"top": ring_pts},
               "shoulder_top_z_mm": [sn["shoulder_top_front_left_mm"]["d67"],
                                     sn["shoulder_top_back_left_mm"]["d67"]]},
              open(os.path.join(PARTS, "shoulder_d67.json"), "w"), indent=1)
    return {"rings": len(rings), "shoulder_points": len(ring_pts), "collar": True}


if __name__ == "__main__":
    print(json.dumps(save_parts_from_sources(), indent=1))
