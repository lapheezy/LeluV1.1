#!/usr/bin/env python3
"""D10: 43 bead tubes on rings from the whole-grid model."""
from __future__ import annotations

import json
import os
import sys

import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_vest_solid as B  # noqa: E402
import build_whole_grid as G  # noqa: E402
import build_back_panel as P  # noqa: E402

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d10/beads")
BEAD_R = B.BEAD_RADIUS_MM
SIDES = 8


def wrapped_depth(points_xz, profile, sign):
    pts = np.asarray(points_xz, float)
    xc, rx, rz = B.wrap_section(profile, pts[:, 1])
    s = np.clip((pts[:, 0] - xc) / np.maximum(rx, 1e-6), -1.0, 1.0)
    return sign * rz * np.sqrt(np.clip(1.0 - s * s, 0.0, 1.0))


def tube3d(points, radius=BEAD_R, sides=SIDES):
    p = np.asarray(points, float)
    n = len(p)
    tang = np.roll(p, -1, axis=0) - np.roll(p, 1, axis=0)
    tang /= np.maximum(np.linalg.norm(tang, axis=1)[:, None], 1e-9)
    ref = np.tile([0.0, 0.0, 1.0], (n, 1))
    bad = np.abs((tang * ref).sum(axis=1)) > 0.9
    ref[bad] = [1.0, 0.0, 0.0]
    u = np.cross(tang, ref)
    u /= np.maximum(np.linalg.norm(u, axis=1)[:, None], 1e-9)
    v = np.cross(tang, u)
    ang = np.linspace(0.0, 2.0 * np.pi, sides, endpoint=False)
    verts = []
    for i in range(n):
        ring = p[i] + radius * (np.cos(ang)[:, None] * u[i] + np.sin(ang)[:, None] * v[i])
        verts.append(ring)
    verts = np.vstack(verts)
    faces = []
    for i in range(n):
        j = (i + 1) % n
        for k in range(sides):
            a = i * sides + k
            b = i * sides + (k + 1) % sides
            c = j * sides + k
            d = j * sides + (k + 1) % sides
            faces.append([a, c, b])
            faces.append([b, c, d])
    m = trimesh.Trimesh(vertices=verts, faces=np.asarray(faces), process=False)
    m.fix_normals()
    return m


def build_beads():
    profile = B.wrap_profile()
    arc_tab, th_tab = B._wrap_arc_table()
    outline = B.outline_mm(B.M_POLY)
    B.CUT_POLYS["front"].clear()
    B.CUT_POLYS["shoulder"].clear()
    B.bay_cutters(120.0)
    B.shoulder_holes(120.0, outline)
    k = B.HEIGHT_MM / B.ROUND33_H_TOTAL
    beads = []
    groups = {}

    # outline
    ring = B.smooth_ring(outline, 1.5)
    beads.append(B.tube_mesh(ring, 0.0))
    groups["outline"] = 1

    # front bays
    front = []
    for coords in B.CUT_POLYS["front"]:
        p = B.smooth_ring(coords, 1.0)
        front.append(B.tube_mesh(p, wrapped_depth(p, profile, -1.0)))
    beads.extend(front)
    groups["front_bays"] = len(front)

    # shoulder holes: both skins
    shoulders = []
    for pts in B.CUT_POLYS["shoulder"]:
        p = B.smooth_ring(pts, 1.0)
        for sign in (-1.0, 1.0):
            shoulders.append(B.tube_mesh(p, wrapped_depth(p, profile, sign)))
    beads.extend(shoulders)
    groups["shoulder_holes"] = len(shoulders)

    # back openings on panel ellipse mapped through the whole grid
    back = []
    for idx, (sc, yc, rr, ry_c, ang) in enumerate(B.ROUND33_BACK_CELLS, 1):
        u0 = sc - B.ROUND33_SEAM_W
        zc = (yc + (B.ROUND33_H_TOTAL - B.ROUND33_TOP_Y)) * k
        s = {4: 0.2, 8: 0.3766, 12: 0.3697, 13: 0.2}.get(idx, 1.0)
        uz = P.ellipse_uz(u0, zc, rr * s, ry_c * k * s, ang, n=192)
        xyz = G.map_full(uz, profile, arc_tab, th_tab)
        back.append(tube3d(xyz))
    beads.extend(back)
    groups["back_openings"] = len(back)
    groups["total"] = len(beads)
    return beads, groups


def main():
    os.makedirs(OUT, exist_ok=True)
    beads, groups = build_beads()
    good = [b for b in beads if b.is_watertight and len(b.faces) > 0]
    all_beads = trimesh.util.concatenate(good)
    all_beads.export(os.path.join(OUT, "beads-whole.stl"))
    report = {
        "groups": groups,
        "built_beads": len(beads),
        "watertight_beads": len(good),
        "faces": int(len(all_beads.faces)),
        "note": "tubes only; not yet joined to the gel" if not os.path.exists(
            os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d10/vest-whole-grid-d10.stl")
        ) else "base exists; join still required",
    }
    with open(os.path.join(OUT, "beads-whole-report.json"), "w") as fh:
        json.dump(report, fh, indent=2)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
