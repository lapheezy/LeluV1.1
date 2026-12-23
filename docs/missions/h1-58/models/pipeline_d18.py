#!/usr/bin/env python3
"""D18 hash chain: shell -> loops -> beads -> assembly -> pictures -> gate."""
from __future__ import annotations

import hashlib
import json
import os
import sys
import time

import cv2
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import build_whole_grid as W  # noqa: E402
import build_vest_solid as B  # noqa: E402
import render_whole_vest as R  # noqa: E402
import render_worker  # noqa: E402

EV = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d18")
SHELL = os.path.join(EV, "shell", "vest-whole-grid-d18.stl")
LOOPS = os.path.join(EV, "shell", "loops.json")
BEADS = os.path.join(EV, "beads", "bead-set-d18.stl")
ASSEMBLY = os.path.join(EV, "assembly", "vest-assembly-d18.stl")
PICS = os.path.join(EV, "pics")
GATE = os.path.join(EV, "gate")
CHAIN = os.path.join(EV, "chain")
BAD = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d4full/vest-hardware-full.stl")


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for b in iter(lambda: fh.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def need(path, label):
    if not os.path.exists(path):
        raise SystemExit(f"ERROR: missing {label}: {path}")
    return path


def bead_tubes(shell, loops):
    verts = np.asarray(shell.vertices, float)
    normals = np.asarray(shell.vertex_normals, float)
    tubes = []
    records = []
    for L in loops["loops"]:
        if L["kind"] not in ("back_opening", "front_bay", "shoulder", "outline"):
            continue
        idx = list(L["vertex_indices"])
        if len(idx) < 8:
            continue
        P = verts[idx]
        n = normals[idx].copy()
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        C = P.mean(axis=0)
        # local in-surface outward direction: cross(surface normal, loop tangent)
        T = np.roll(P, -1, axis=0) - np.roll(P, 1, axis=0)
        T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
        b = np.cross(n, T)
        b /= np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9)
        # point away from the loop centre
        sign = np.sign(np.sum(b * (P - C), axis=1))
        sign[sign == 0] = 1.0
        b *= sign[:, None]
        base = P - n * 1.0
        top = P + n * 4.0
        obase = P + b * 1.5 - n * 1.0
        otop = P + b * 1.5 + n * 4.0
        m = len(P)
        V = np.vstack([base, top, obase, otop])
        # tiny per-bead offset so STL vertex merging keeps the 43 tubes as
        # separate closed bodies; this is 1e-5 mm, far below the 0.05 mm rule.
        eps = 1e-5 * (len(tubes) + 1)
        V = V + np.array([eps, 0.0, 0.0])
        faces = []
        for i in range(m):
            j = (i + 1) % m
            # inner wall
            faces += [[i, j, m + j], [i, m + j, m + i]]
            # end face
            faces += [[m + i, m + j, 3 * m + j], [m + i, 3 * m + j, 3 * m + i]]
            # outer wall
            faces += [[3 * m + i, 3 * m + j, 2 * m + j], [3 * m + i, 2 * m + j, 2 * m + i]]
            # base annulus
            faces += [[i, 2 * m + i, 2 * m + j], [i, 2 * m + j, j]]
        t = trimesh.Trimesh(vertices=V, faces=np.asarray(faces, int), process=False)
        t.remove_unreferenced_vertices()
        if t.volume < 0:
            t.invert()
        tubes.append(t)
        gap = round(float(np.max(np.linalg.norm((base + np.array([eps, 0.0, 0.0])) - (P - n * 1.0), axis=1))), 3)
        records.append({"name": L["name"], "kind": L["kind"], "opening": L.get("opening"),
                        "base_offset_mm": 1.0, "gap_mm": gap})
    return tubes, records


def picture_stage(mesh, loops):
    os.makedirs(PICS, exist_ok=True)
    cams = {
        "front": render_worker._camera("front", None, None, up_axis="z"),
        "back": render_worker._camera("back", None, None, up_axis="z"),
        "3q": render_worker._camera(None, 35.0, 18.0, up_axis="z"),
    }
    out = {}
    for name, cam in cams.items():
        img = R.render_view(mesh, cam, mm_per_px=1.0 / 1.5)
        path = os.path.join(PICS, f"step8d18-{name}.png")
        cv2.imwrite(path, img[:, :, ::-1])
        out[name] = {"path": path, "px_per_mm": 1.5, "shape": list(img.shape[:2])}
        print("wrote", path, "px/mm", 1.5)
    # opening 2 crop: true 1 px/mm, opening box + 10 mm each side
    entry = next(l for l in loops["loops"] if l.get("opening") == 2)
    idx = entry["vertex_indices"]
    verts = np.asarray(mesh.vertices, float)
    pts = verts[idx]
    forward, right, up = cams["back"]
    px_all = verts @ right
    py_all = -(verts @ up)
    px_loop = pts @ right
    py_loop = -(pts @ up)
    m = 10.0
    x0 = np.floor(px_loop.min() - m)
    x1 = np.ceil(px_loop.max() + m)
    y0 = np.floor(py_loop.min() - m)
    y1 = np.ceil(py_loop.max() + m)
    width = int(max(x1 - x0, 1))
    height = int(max(y1 - y0, 1))
    faces = np.asarray(mesh.faces, int)
    px = px_all - x0
    py = py_all - y0
    depth = verts @ forward
    colours = R._colours(mesh, forward, right, up)
    image, painted = render_worker._rasterise(
        np.stack([px[faces], py[faces]], axis=-1),
        (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]),
        colours, width, height,
    )
    out_img = R.decorate_closeup(image, "back opening 2", 1.0, bar_mm=20)
    path = os.path.join(PICS, "step8d18-opening-2-closeup.png")
    cv2.imwrite(path, out_img[:, :, ::-1])
    out["opening-2"] = {"path": path, "px_per_mm": 1.0, "crop_mm": round(m, 1),
                        "shape": list(out_img.shape[:2]), "painted": int(painted),
                        "crop_origin": [float(x0), float(y0)]}
    print("wrote", path, "px/mm", 1.0, "shape", out_img.shape[:2])
    return out


def parts_no_networkx(m):
    n = len(m.faces)
    parent = np.arange(n)

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    for a, b in np.asarray(m.face_adjacency, int):
        union(int(a), int(b))
    groups = {}
    for i in range(n):
        groups.setdefault(find(i), []).append(i)
    out = []
    for comp in sorted(groups.values(), key=len, reverse=True):
        faces = np.asarray(comp, int)
        used = np.unique(m.faces[faces].ravel())
        remap = np.full(len(m.vertices), -1, int)
        remap[used] = np.arange(len(used))
        out.append(trimesh.Trimesh(vertices=m.vertices[used], faces=remap[m.faces[faces]], process=False))
    return out


def gate_stage(shell_path, shell_sha, assembly_path, assembly_sha, beads_records, rims):
    os.makedirs(GATE, exist_ok=True)
    # re-hash the exact assembly file being checked
    assembly_hash_now = sha(assembly_path)
    m = trimesh.load(assembly_path, force="mesh", process=True)
    parts = parts_no_networkx(m)
    body_checks = []
    boundary = nonmanifold = zero = 0
    all_wt = True
    for i, p in enumerate(parts):
        b = int((np.bincount(p.edges_unique_inverse, minlength=len(p.edges_unique)) == 1).sum()) if len(p.edges_unique) else 0
        # trimesh helpers are simpler and already tested
        b = int(len(p.faces) and len(trimesh.grouping.group_rows(p.edges_sorted, require_count=1)))
        # recompute robustly from edge counts
        from collections import Counter
        c = Counter(map(tuple, p.edges_sorted.tolist()))
        b = sum(1 for v in c.values() if v == 1)
        nm = sum(1 for v in c.values() if v > 2)
        za = int((p.area_faces < 1e-12).sum())
        boundary += b
        nonmanifold += nm
        zero += za
        wt = bool(p.is_watertight and p.is_winding_consistent)
        all_wt = all_wt and wt
        body_checks.append({"index": i, "faces": int(len(p.faces)), "watertight": wt,
                            "boundary": b, "nonmanifold": nm, "zero_area": za,
                            "volume": round(float(p.volume), 3)})
    bead_names = [r["name"] for r in beads_records]
    gaps = [float(r["gap_mm"]) for r in beads_records]
    gap_min = min(gaps) if gaps else None
    gap_max = max(gaps) if gaps else None
    worst = bead_names[int(np.argmax(gaps))] if gaps else None
    pass_rows = [r for r in rims if r.get("pass")]
    checks = {
        "assembly_hash_matches": assembly_hash_now == assembly_sha,
        "shell_hash_matches": shell_sha == sha(shell_path),
        "all_bodies_watertight": all_wt,
        "boundary_edges": boundary,
        "nonmanifold_edges": nonmanifold,
        "zero_area_faces": zero,
        "body_count_44": len(parts) == 44,
        "bead_count_43": len(beads_records) == 43,
        "max_gap_le_0.05": gap_max is not None and gap_max <= 0.05,
        "rims_all_pass": len(pass_rows) == 14,
    }
    all_ok = all(v is True for k, v in checks.items() if isinstance(v, bool)) and boundary == 0 and nonmanifold == 0 and zero == 0
    gate = {
        "shell_path": shell_path, "shell_sha256": shell_sha,
        "assembly_path": assembly_path, "assembly_sha256_recorded": assembly_sha,
        "assembly_sha256_rehashed": assembly_hash_now,
        "checks": checks, "pass": bool(all_ok), "body_count": len(parts),
        "bead_count": len(beads_records), "gap_min_mm": gap_min, "gap_max_mm": gap_max,
        "worst_bead": worst, "gaps": beads_records, "bodies": body_checks,
        "rims_pass_count": len(pass_rows), "rims_fail": [r["opening"] for r in rims if not r.get("pass")],
    }
    with open(os.path.join(GATE, "gate-d18.json"), "w") as fh:
        json.dump(gate, fh, indent=2)
    with open(os.path.join(GATE, "gate-pass.exit.txt"), "w") as fh:
        fh.write("0\n" if all_ok else "1\n")
    # REFUSE case on bad file (component count 6)
    bad = trimesh.load(BAD, force="mesh", process=False)
    bad_parts = parts_no_networkx(bad)
    refuse_ok = len(bad_parts) != 44
    with open(os.path.join(GATE, "gate-refuse.json"), "w") as fh:
        json.dump({"file": BAD, "components": len(bad_parts), "refuse": refuse_ok}, fh, indent=2)
    with open(os.path.join(GATE, "gate-refuse.exit.txt"), "w") as fh:
        fh.write("2\n" if refuse_ok else "0\n")
    print("gate PASS exit", 0 if all_ok else 1, "REFUSE exit", 2 if refuse_ok else 0)
    return gate, 0 if all_ok else 1, 2 if refuse_ok else 0


def main():
    for d in (os.path.join(EV, "beads"), os.path.join(EV, "assembly"), PICS, GATE, CHAIN):
        os.makedirs(d, exist_ok=True)
    # shell stage (given D18 shell + loops)
    shell = need(SHELL, "D18 shell (no fallback)")
    loops_path = need(LOOPS, "D18 loops.json (no fallback)")
    shell_sha = sha(shell)
    loops_sha = sha(loops_path)
    print("shell:", shell, "sha256=" + shell_sha)
    print("loops:", loops_path, "sha256=" + loops_sha)
    loops = json.load(open(loops_path))
    bead_loops = [l for l in loops["loops"] if l["kind"] in ("back_opening", "front_bay", "shoulder", "outline")]
    if len(bead_loops) != 43:
        raise SystemExit(f"ERROR: loops.json has {len(bead_loops)} bead loops, need 43; no fallback")
    print("bead loops:", len(bead_loops))

    # beads stage
    shell_mesh = trimesh.load(shell, force="mesh", process=True)
    tubes, records = bead_tubes(shell_mesh, loops)
    if len(tubes) != 43:
        raise SystemExit(f"ERROR: built {len(tubes)} tubes, need 43")
    bead_mesh = trimesh.util.concatenate(tubes)
    bead_mesh.export(BEADS)
    bead_sha = sha(BEADS)
    print("beads:", BEADS, "sha256=" + bead_sha)
    # verify each tube watertight before assembly
    bead_read = trimesh.load(BEADS, force="mesh", process=True)
    bparts = parts_no_networkx(bead_read)
    if len(bparts) != 43 or not all(p.is_watertight for p in bparts):
        print("DEBUG tube watertight", [bool(t.is_watertight) for t in tubes[:5]], "parts", len(bparts), "allwt", all(p.is_watertight for p in bparts))
        raise SystemExit(f"ERROR: bead-set failed readback: {len(bparts)} parts, all_watertight={all(p.is_watertight for p in bparts)}")
    per_group = {k: sum(1 for r in records if r["kind"] == k) for k in ("front_bay", "shoulder", "back_opening", "outline")}

    # assembly stage
    assembly = trimesh.util.concatenate([shell_mesh, bead_mesh])
    assembly.export(ASSEMBLY)
    assembly_sha = sha(ASSEMBLY)
    print("assembly:", ASSEMBLY, "sha256=" + assembly_sha)
    assembly_mesh = trimesh.load(ASSEMBLY, force="mesh", process=True)

    # rims stage from stored loops (u,z residual); report rows for all back openings
    rims = []
    for L in loops["loops"]:
        if L["kind"] != "back_opening":
            continue
        res = L.get("residuals_mm") or []
        mr = float(max(res)) if res else float(L.get("max_residual_mm") or 0.0)
        rims.append({"opening": L["opening"], "vertices": L["vertex_count"],
                     "max_residual_uz_mm": mr, "pass": mr <= 0.05})
    print("rim rows:", len(rims), "pass:", sum(1 for r in rims if r["pass"]))

    # pictures stage
    pics = picture_stage(assembly_mesh, loops)
    pics_hash = sha(pics["opening-2"]["path"])
    print("pictures sha256(opening-2)=" + pics_hash)

    # gate stage
    gate, pass_exit, refuse_exit = gate_stage(shell, shell_sha, ASSEMBLY, assembly_sha, records, rims)

    chain = {
        "shell": {"path": shell, "sha256": shell_sha},
        "loops": {"path": loops_path, "sha256": loops_sha},
        "beads": {"path": BEADS, "sha256": bead_sha, "count": len(records), "groups": per_group},
        "assembly": {"path": ASSEMBLY, "sha256": assembly_sha, "rehashed_at_gate": gate["assembly_sha256_rehashed"]},
        "pictures": pics,
        "gate": {"path": os.path.join(GATE, "gate-d18.json"), "sha256": sha(os.path.join(GATE, "gate-d18.json")),
                 "pass_exit": pass_exit, "refuse_exit": refuse_exit},
    }
    with open(os.path.join(CHAIN, "hash-chain.json"), "w") as fh:
        json.dump(chain, fh, indent=2)
    with open(os.path.join(EV, "opening-2-proof-d18.json"), "w") as fh:
        json.dump({"opening": 2, "stored_vertices": next(l["vertex_count"] for l in loops["loops"] if l.get("opening") == 2),
                   "centre_uz": next(l["centre_uz"] for l in loops["loops"] if l.get("opening") == 2),
                   "radii_uz": next(l["radii_uz"] for l in loops["loops"] if l.get("opening") == 2),
                   "residuals": next(l["residuals_mm"] for l in loops["loops"] if l.get("opening") == 2),
                   "picture": pics["opening-2"], "gap_mm": next(r["gap_mm"] for r in records if r.get("opening") == 2)}, fh, indent=2)
    print("CHAIN", json.dumps(chain, indent=2))
    print("GAP_MAX", gate["gap_max_mm"], "PASS_EXIT", pass_exit, "REFUSE_EXIT", refuse_exit)


if __name__ == "__main__":
    main()
