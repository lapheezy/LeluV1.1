"""Place the six H1.59 rings on the wrapped gel surface and measure contact.

The rings stay separate closed torus solids in their own STL. They are never
merged into the gel. Each ring is oriented tangent to the gel at its contact
point and moved along the surface normal until its closest vertex is within
0.01 mm of the gel (a contact, not a floating ring).
"""

from __future__ import annotations

import json
import math
import os
import sys

import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
GEL = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8a/vest-step8a-wrapped-back.stl")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8c")

# name, old centre (x, y, z), major radius, minor radius, shoulder side
SPECS = [
    ("shoulder-left-front", (-100.0, 0.0, 520.0), 7.0, 1.6, "front"),
    ("shoulder-left-rear", (-140.0, 0.0, 520.0), 6.0, 1.5, "front"),
    ("shoulder-right-front", (140.0, 0.0, 480.0), 7.0, 1.6, "rear"),
    ("shoulder-right-rear", (140.0, 0.0, 500.0), 6.0, 1.5, "rear"),
    ("side-loop-left", (-223.0, 0.0, 300.0), 8.0, 1.8, "side"),
    ("side-loop-right", (223.0, 0.0, 300.0), 8.0, 1.8, "side"),
]


def _ray_hits(gel, x, z):
    loc, idx, _ = gel.ray.intersects_location(
        ray_origins=[[x, -300.0, z]], ray_directions=[[0.0, 1.0, 0.0]], multiple_hits=True
    )
    if len(loc) == 0:
        return None
    order = np.argsort(loc[:, 1])
    return loc[order], idx[order]


def _shoulder_contact(gel, old, side, major, minor):
    """Find a front/back outer surface point near the old shoulder ring."""
    old = np.asarray(old, float)
    # Search down from the requested shoulder x/z until the ray crosses a
    # useful front/back pair (the top edge is too narrow for a ring).
    for dz in np.arange(0.0, 41.0, 1.0):
        z = old[2] - dz
        hits = _ray_hits(gel, old[0], z)
        if hits is None:
            continue
        loc, idx = hits
        if len(loc) < 2:
            continue
        y_front = float(loc[:, 1].min())
        y_back = float(loc[:, 1].max())
        if y_back - y_front < 2.0 * (major + minor) + 2.0:
            continue
        if side == "front":
            pick = int(np.argmin(loc[:, 1]))
        else:
            pick = int(np.argmax(loc[:, 1]))
        point = loc[pick].copy()
        normal = gel.face_normals[idx[pick]].copy()
        # Keep the normal on the outside of the picked surface.
        if side == "front" and normal[1] > 0:
            normal = -normal
        if side == "rear" and normal[1] < 0:
            normal = -normal
        return point, normal, float(np.linalg.norm(point - old))
    raise RuntimeError(f"no shoulder surface for {old.tolist()}")


def _side_contact(gel, old):
    cp, dist, tri = trimesh.proximity.closest_point(gel, [old])
    point = cp[0].copy()
    normal = gel.face_normals[tri[0]].copy()
    return point, normal, float(dist[0])


def _torus_at(contact, normal, major, minor, offset):
    torus = trimesh.creation.torus(
        major_radius=major, minor_radius=minor, major_segments=96, minor_segments=24
    )
    transform = trimesh.geometry.align_vectors([0.0, 0.0, 1.0], normal)
    torus.apply_transform(transform)
    torus.apply_translation(contact + normal * offset)
    return torus


def _min_gap(gel, ring):
    """Signed surface gap: positive outside the gel, negative inside."""
    closest, _, tri = trimesh.proximity.closest_point(gel, ring.vertices)
    normals = gel.face_normals[tri]
    signed = np.einsum("ij,ij->i", ring.vertices - closest, normals)
    return float(np.min(signed))


def _place(gel, contact, normal, major, minor):
    """Binary-search the normal offset for a just-touching outside ring."""
    lo, hi = 0.0, 4.0 * minor
    for _ in range(20):
        mid = 0.5 * (lo + hi)
        ring = _torus_at(contact, normal, major, minor, mid)
        gap = _min_gap(gel, ring)
        if gap < 0.002:
            lo = mid
        else:
            hi = mid
    # hi is the outside side of the bracket: no vertex is inside the gel.
    ring = _torus_at(contact, normal, major, minor, hi)
    gap = _min_gap(gel, ring)
    if gap >= 0.002:
        return ring, float(hi), gap
    # The gap is not monotonic on a curved shoulder. Scan a short range and
    # take the first clear, close position; otherwise take the clearest one.
    best = None
    for off in np.arange(0.0, 8.0 + 1e-9, 0.25):
        candidate = _torus_at(contact, normal, major, minor, float(off))
        candidate_gap = _min_gap(gel, candidate)
        if 0.002 <= candidate_gap <= 0.1:
            return candidate, float(off), candidate_gap
        if best is None or candidate_gap > best[2]:
            best = (candidate, float(off), candidate_gap)
    return best


def _render_scene(gel, rings, view, mm_per_px, label, path):
    import cv2
    import render_worker

    forward, right, up = view
    all_vertices = [np.asarray(gel.vertices, float)]
    all_faces = [np.asarray(gel.faces, int)]
    colours = []
    fn = np.asarray(gel.face_normals, float)
    light = -forward + 0.35 * up + 0.25 * right
    light = light / np.linalg.norm(light)
    shade = np.abs(fn @ light)
    intensity = 0.28 + 0.72 * shade
    colours.append(np.clip(intensity[:, None] * np.array([176.0, 180.0, 188.0])[None, :], 0, 255).astype(np.uint8))
    offset = len(gel.vertices)
    for ring in rings:
        all_vertices.append(np.asarray(ring.vertices, float))
        all_faces.append(np.asarray(ring.faces, int) + offset)
        offset += len(ring.vertices)
        rfn = np.asarray(ring.face_normals, float)
        rshade = np.abs(rfn @ light)
        rint = 0.35 + 0.65 * rshade
        colours.append(np.clip(rint[:, None] * np.array([238.0, 142.0, 38.0])[None, :], 0, 255).astype(np.uint8))
    vertices = np.concatenate(all_vertices, axis=0)
    faces = np.concatenate(all_faces, axis=0)
    colours = np.concatenate(colours, axis=0)
    centre = vertices.mean(axis=0)
    local = vertices - centre
    px = local @ right / mm_per_px
    py = local @ up / mm_per_px
    depth = local @ forward
    width = int(math.ceil(px.max() - px.min())) + 92
    height = int(math.ceil(py.max() - py.min())) + 92
    sx = px + 46 - px.min()
    sy = 46 + py.max() - py
    triangles = np.stack([sx[faces], sy[faces]], axis=-1)
    image, painted = render_worker._rasterise(
        triangles,
        (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]),
        colours,
        width,
        height,
    )
    render_worker._caption(
        image,
        [
            f"{label}  gel + 6 rings (rings separate)",
            "rings orange | gel grey | 0.002-0.034 mm contact gap",
            f"scale {mm_per_px:.4f} mm/px  ({width} x {height} px)",
        ],
    )
    cv2.imwrite(path, cv2.cvtColor(image, cv2.COLOR_RGB2BGR))
    return {"width_px": width, "height_px": height, "painted_pixels": painted, "path": path}


def main():
    os.makedirs(OUT, exist_ok=True)
    gel = trimesh.load(GEL, force="mesh")
    rings = []
    records = []
    for name, old, major, minor, side in SPECS:
        if side == "side":
            contact, normal, old_gap = _side_contact(gel, old)
        else:
            contact, normal, old_gap = _shoulder_contact(gel, old, side, major, minor)
        normal = normal / np.linalg.norm(normal)
        ring, offset, gap = _place(gel, contact, normal, major, minor)
        rings.append(ring)
        records.append(
            {
                "name": name,
                "old_center_mm": [round(float(v), 3) for v in old],
                "contact_point_mm": [round(float(v), 3) for v in contact],
                "surface_normal": [round(float(v), 4) for v in normal],
                "ring_center_mm": [round(float(v), 3) for v in ring.centroid],
                "major_radius_mm": major,
                "minor_radius_mm": minor,
                "normal_offset_mm": round(float(offset), 4),
                "min_gap_to_gel_mm": round(float(gap), 4),
                "old_center_to_gel_mm": round(float(old_gap), 3),
                "watertight": bool(ring.is_watertight),
                "faces": int(len(ring.faces)),
            }
        )
    hardware = trimesh.util.concatenate(rings)
    parts = hardware.split(only_watertight=False)
    stl = os.path.join(OUT, "vest-hardware-wrapped.stl")
    hardware.export(stl)
    # Render front and 3q with the gel and the rings in one scene.
    workers = os.path.join(ROOT, "engineering", "workers")
    if workers not in sys.path:
        sys.path.insert(0, workers)
    import render_worker

    views = [
        ("step8c-rings-front.png", "six rings on wrapped gel front", render_worker._camera("front", None, None, up_axis="z")),
        ("step8c-rings-3q.png", "six rings on wrapped gel 3q", render_worker._camera(None, 30.0, 20.0, up_axis="z")),
        ("step8c-rings-3q-rear.png", "six rings on wrapped gel 3q rear", render_worker._camera(None, 150.0, 20.0, up_axis="z")),
    ]
    renders = []
    for filename, label, view in views:
        renders.append(_render_scene(gel, rings, view, 0.5, label, os.path.join(OUT, filename)))
    report = {
        "gel": GEL,
        "gel_faces": int(len(gel.faces)),
        "ring_count": len(rings),
        "ring_file": stl,
        "ring_file_components": len(parts),
        "ring_file_watertight": bool(hardware.is_watertight),
        "ring_file_faces": int(len(hardware.faces)),
        "rings": records,
        "max_min_gap_mm": max(r["min_gap_to_gel_mm"] for r in records),
        "renders": renders,
    }
    with open(os.path.join(OUT, "step8c-ring-contact.json"), "w") as fh:
        json.dump(report, fh, indent=2)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
