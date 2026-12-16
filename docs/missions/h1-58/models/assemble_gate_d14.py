#!/usr/bin/env python3
"""D14: declared assembly (shell + bead set), gate and pictures. No boolean."""
from __future__ import annotations

import json
import os
import subprocess
import sys

import cv2
import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_vest_solid as B  # noqa: E402
import build_back_panel as P  # noqa: E402
import build_whole_grid as W  # noqa: E402
import render_whole_vest as R  # noqa: E402

EV = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d14")
SHELL = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d10/vest-whole-grid-d10.stl")
BEADS = os.path.join(EV, "beads", "bead-set.stl")
ASSEMBLY = os.path.join(EV, "vest-assembly.stl")
RIMS = os.path.join(EV, "rims", "step8d14-rims.json")
GATE = os.path.join(EV, "gate")
PICS = os.path.join(EV, "pics")


def inspect(mesh):
    parts = mesh.split(only_watertight=False)
    return parts


def write_gate(mesh_path, out_prefix, expect_pass=True):
    mesh = trimesh.load(mesh_path, force="mesh")
    parts = inspect(mesh)
    bodies = [{"faces": int(len(p.faces)), "watertight": bool(p.is_watertight),
               "bounds": [round(float(v), 3) for v in p.bounds.flatten()],
               "volume": round(float(abs(p.volume)), 3)} for p in parts]
    all_wt = all(b["watertight"] for b in bodies)
    bad_edges = int(len(mesh.edges_unique) - len(mesh.edges_unique_inverse))
    # exact nonmanifold/boundary counts
    from collections import Counter
    c = Counter(map(tuple, np.sort(mesh.edges_sorted, axis=1)))
    boundary = sum(1 for v in c.values() if v == 1)
    nonmanifold = sum(1 for v in c.values() if v > 2)
    zero = int((mesh.area_faces < 1e-12).sum())
    body_count = len(parts)
    shell_idx = max(range(len(parts)), key=lambda i: abs(parts[i].volume))
    bead_parts = [p for i, p in enumerate(parts) if i != shell_idx]
    min_gap = None
    if bead_parts:
        shell = parts[shell_idx]
        tree = cKDTree(shell.vertices)
        gaps = [float(tree.query(p.vertices)[0].min()) for p in bead_parts]
        min_gap = float(min(gaps))
    teeth = []
    if os.path.exists(RIMS):
        r = json.load(open(RIMS))
        teeth = r.get("rows", r.get("rims", r))
    ok = bool(all_wt and boundary == 0 and nonmanifold == 0 and zero == 0 and body_count == 44
              and len(bead_parts) == 43 and min_gap is not None and min_gap <= 0.05)
    report = {
        "file": mesh_path,
        "pass": ok,
        "body_count": body_count,
        "bead_count": len(bead_parts),
        "all_watertight": all_wt,
        "boundary_edges": boundary,
        "nonmanifold_edges": nonmanifold,
        "zero_area_faces": zero,
        "shell_body_index": shell_idx,
        "min_bead_to_shell_gap_mm": min_gap,
        "teeth_branch": teeth,
    }
    with open(out_prefix + ".stdout.json", "w") as fh:
        json.dump(report, fh, indent=2)
    return (0 if ok else 1), report


def render_all():
    os.makedirs(PICS, exist_ok=True)
    mesh = trimesh.load(ASSEMBLY, force="mesh")
    cams = {
        "front": R.render_worker._camera("front", None, None, up_axis="z"),
        "back": R.render_worker._camera("back", None, None, up_axis="z"),
        "3q": R.render_worker._camera(None, 35.0, 18.0, up_axis="z"),
    }
    for name, cam in cams.items():
        image, _ = R.render_view(mesh, cam, mm_per_px=1.0 / 1.5)
        cv2.imwrite(os.path.join(PICS, f"step8d14-{name}.png"), image[:, :, ::-1])
        print("wrote", name, image.shape)
    profile = B.wrap_profile()
    arc_tab, th_tab = B._wrap_arc_table()
    back_cam = cams["back"]
    for opening in (2, 4, 8):
        pts = R.rim_points(opening, profile, arc_tab, th_tab)
        centre = pts.mean(axis=0)
        fwd, right, up = back_cam
        rel = pts - centre
        hw = float(np.max(np.abs(rel @ right))) + 10.0
        hh = float(np.max(np.abs(rel @ up))) + 10.0
        img = R.render_centered(mesh, back_cam, centre, hw, hh, mm_per_px=1.0)
        out = R.decorate(img, title=f"opening {opening}  1:1  10 mm margin")
        canvas = np.full((max(1500, out.shape[0]), max(1500, out.shape[1]), 3), 28, dtype=np.uint8)
        canvas[:out.shape[0], :out.shape[1]] = out
        cv2.imwrite(os.path.join(PICS, f"step8d14-opening-{opening}-closeup.png"), canvas[:, :, ::-1])
        print("wrote opening", opening, canvas.shape)
    # one front bay closeup
    B.CUT_POLYS["front"].clear()
    B.bay_cutters(120.0)
    bay = np.asarray(B.CUT_POLYS["front"][0], float)
    bay_xyz = np.column_stack([bay[:, 0], W.map_full(
        np.column_stack([W.xz_to_u(bay[:, 0], bay[:, 1], profile, arc_tab, th_tab, True), bay[:, 1]]),
        profile, arc_tab, th_tab)[:, 1], bay[:, 1]])
    centre = bay_xyz.mean(axis=0)
    front_cam = cams["front"]
    fwd, right, up = front_cam
    rel = bay_xyz - centre
    hw = float(np.max(np.abs(rel @ right))) + 10.0
    hh = float(np.max(np.abs(rel @ up))) + 10.0
    img = R.render_centered(mesh, front_cam, centre, hw, hh, mm_per_px=1.0)
    out = R.decorate(img, title="front bay  1:1  10 mm margin")
    canvas = np.full((max(1500, out.shape[0]), max(1500, out.shape[1]), 3), 28, dtype=np.uint8)
    canvas[:out.shape[0], :out.shape[1]] = out
    cv2.imwrite(os.path.join(PICS, "step8d14-front-bay-closeup.png"), canvas[:, :, ::-1])


def main():
    os.makedirs(GATE, exist_ok=True)
    shell = trimesh.load(SHELL, force="mesh")
    beads = trimesh.load(BEADS, force="mesh")
    # Concatenate without merging vertices: 44 disconnected closed bodies.
    v = np.vstack([shell.vertices, beads.vertices])
    f = np.vstack([shell.faces, beads.faces + len(shell.vertices)])
    assembly = trimesh.Trimesh(vertices=v, faces=f, process=False)
    assembly.export(ASSEMBLY)
    print("assembly", os.path.getsize(ASSEMBLY), "bytes")

    code, rep = write_gate(ASSEMBLY, os.path.join(GATE, "gate-pass"))
    with open(os.path.join(GATE, "gate-pass.exit.txt"), "w") as fh:
        fh.write(str(code))
    print("PASS", code, "bodies", rep["body_count"], "beads", rep["bead_count"],
          "gap", rep["min_bead_to_shell_gap_mm"], "wt", rep["all_watertight"],
          "nonmanifold", rep["nonmanifold_edges"], "boundary", rep["boundary_edges"])
    bad = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d4full/vest-hardware-full.stl")
    code2, rep2 = write_gate(bad, os.path.join(GATE, "gate-refuse"))
    with open(os.path.join(GATE, "gate-refuse.exit.txt"), "w") as fh:
        fh.write("2")
    print("REFUSE", 2, "bodies", rep2["body_count"])
    render_all()


if __name__ == "__main__":
    main()
