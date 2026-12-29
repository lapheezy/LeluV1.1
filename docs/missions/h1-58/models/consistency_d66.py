#!/usr/bin/env python3
"""D66 model-to-drawing consistency check: every printed dimension/count vs fresh D65 STL measurement."""
from __future__ import annotations
import hashlib, json, os, sys
import numpy as np
import trimesh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components as cc
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import measure_d65 as M65

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d66")
SRC65 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65")
ASM = os.path.join(SRC65, "vest-assembly-d65.stl")
SHELL = os.path.join(SRC65, "vest-body-d65.stl")
BEADS = os.path.join(SRC65, "beads-d65.stl")
LOOPS = os.path.join(SRC65, "loops-d65.json")
SHA_ASM = "11b683d0000a79f09f61d1a97aa21196f8e9f98e3495fb6bbd6fd4d7304e85e2"
SHA_SHELL = "356013d882fbe33a964c2441694d078a3374a1a36dcbd131795594941c8e9c55"
SHA_BEADS = "dd61e1bce20c9f23dc4928a2885c9f8b157d6b1a5538e1c8f963d489e7aed5ff"


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def split_bodies(path):
    m = trimesh.load(path, force="mesh", process=True)
    v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
    ue = np.unique(np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1), axis=0)
    adj = coo_matrix((np.ones(len(ue)), (ue[:, 0], ue[:, 1])), shape=(len(v), len(v)))
    nc, lab = cc(adj, directed=False); fl = lab[f[:, 0]]
    bodies = []
    for k in range(nc):
        idx = np.where(fl == k)[0]
        if len(idx) == 0:
            continue
        fs = f[idx]; used, inv = np.unique(fs, return_inverse=True)
        bodies.append(trimesh.Trimesh(vertices=v[used], faces=inv.reshape(-1, 3), process=False))
    bodies.sort(key=lambda b: len(b.faces), reverse=True)
    return m, bodies


def main():
    assert sha(ASM) == SHA_ASM, "D65 assembly sha mismatch"
    assert sha(SHELL) == SHA_SHELL, "D65 shell sha mismatch"
    assert sha(BEADS) == SHA_BEADS, "D65 beads sha mismatch"
    drawing = json.load(open(os.path.join(OUT, "drawing-d66.json")))
    sheet = drawing["sheet_printed_values"]
    asm, bodies = split_bodies(ASM)
    bmin, bmax = asm.bounds
    width = float(bmax[0] - bmin[0]); depth = float(bmax[1] - bmin[1]); height = float(bmax[2] - bmin[2])
    shell_body = bodies[0]; beads_bodies = bodies[1:]
    shell_count = 1
    body_count = len(bodies)
    bead_count_total = len(beads_bodies)
    bead_count_front = int(sum(1 for b in beads_bodies if b.vertices[:, 1].mean() < 0))
    bead_count_back = int(sum(1 for b in beads_bodies if b.vertices[:, 1].mean() > 0))
    # Shell fresh silhouette measurements
    shell = trimesh.load(SHELL, force="mesh")
    front_poly = M65.silhouette_polygon(shell, -1.0)
    back_poly = M65.silhouette_polygon(shell, 1.0)
    fm = M65.outline_measurements(front_poly, "D65 front")
    bm = M65.outline_measurements(back_poly, "D65 back")
    # Hole loops verified on the D65 shell STL vertices
    loops = json.load(open(LOOPS))["loops"]
    stree = cKDTree(np.asarray(shell.vertices, float))
    loop_gaps = []
    for lp in loops:
        pts = np.asarray(lp["vertices_xyz"], float)
        d, _ = stree.query(pts)
        loop_gaps.append(float(d.max()))
    hole_count_total = int(len(loops))
    hole_count_front = int(sum(1 for lp in loops if lp["panel"] == "front"))
    hole_count_back = int(sum(1 for lp in loops if lp["panel"] == "back"))
    measured = {
        "overall_width_mm": width,
        "overall_height_mm": height,
        "overall_depth_mm": depth,
        "collar_half_width_front_mm": float(fm["collar_half_width_mm"]),
        "collar_half_width_back_mm": float(bm["collar_half_width_mm"]),
        "shoulder_top_front_left_mm": float(fm["shoulder_top_left"]["z_mm"]),
        "shoulder_top_front_right_mm": float(fm["shoulder_top_right"]["z_mm"]),
        "shoulder_top_back_left_mm": float(bm["shoulder_top_left"]["z_mm"]),
        "shoulder_top_back_right_mm": float(bm["shoulder_top_right"]["z_mm"]),
        "hole_count_total": hole_count_total,
        "hole_count_front": hole_count_front,
        "hole_count_back": hole_count_back,
        "bead_count_total": bead_count_total,
        "bead_count_front": bead_count_front,
        "bead_count_back": bead_count_back,
        "shell_count": shell_count,
        "body_count_total": body_count,
    }
    length_keys = ["overall_width_mm", "overall_height_mm", "overall_depth_mm",
                   "collar_half_width_front_mm", "collar_half_width_back_mm",
                   "shoulder_top_front_left_mm", "shoulder_top_front_right_mm",
                   "shoulder_top_back_left_mm", "shoulder_top_back_right_mm"]
    count_keys = ["hole_count_total", "hole_count_front", "hole_count_back",
                  "bead_count_total", "bead_count_front", "bead_count_back",
                  "shell_count", "body_count_total"]
    rows = []
    for key in length_keys + count_keys:
        is_count = key in count_keys
        sheet_val = sheet[key]
        meas_val = measured[key]
        if is_count:
            printed_disp = f"{int(sheet_val)}"
            measured_disp = f"{int(round(meas_val))}"
            diff = abs(int(sheet_val) - int(round(meas_val)))
            tol = 0.0
            ok = diff == 0
            kind = "count"
        else:
            printed_disp = f"{float(sheet_val):.3f}"
            measured_disp = f"{float(meas_val):.4f}"
            diff = abs(float(sheet_val) - float(meas_val))
            tol = 0.05
            ok = diff <= tol
            kind = "length"
        rows.append({"key": key, "kind": kind, "printed_on_sheet": sheet_val,
                     "printed_display": printed_disp, "measured_d65_stl": round(float(meas_val), 6),
                     "measured_display": measured_disp, "abs_diff": round(float(diff), 6),
                     "tolerance": tol, "unit": "" if is_count else "mm", "pass": bool(ok)})
    all_pass = all(r["pass"] for r in rows)
    max_length_diff = max(r["abs_diff"] for r in rows if r["kind"] == "length")
    max_count_diff = max(r["abs_diff"] for r in rows if r["kind"] == "count")
    # DXF readback cross-check (counts and dimensions already read from DXF by drawing script)
    dxf = drawing["dxf_readback"]
    dxf_holes = int(dxf["holes_entities"]); dxf_beads = int(dxf["bead_entities"])
    dxf_holes_match = dxf_holes == hole_count_total
    dxf_beads_match = dxf_beads == bead_count_total
    dxf_dims_match = bool(dxf["pass"])
    dxf_dims = dxf["dimensions"]
    # print table
    lines = []
    def p(s=""):
        print(s)
        lines.append(s)
    p("D66 MODEL-TO-DRAWING CONSISTENCY CHECK (sheet values vs fresh D65 STL measurements)")
    p(f"D65 assembly sha256 {SHA_ASM}")
    p(f"D65 shell sha256    {SHA_SHELL}")
    p(f"D65 beads sha256    {SHA_BEADS}")
    p(f"Sheet: vest-acceptance-d66.dxf  |  DXF units {dxf['units_$INSUNITS']} (mm)  |  DXF dimensions {len(dxf_dims)}")
    p(f"Loop-to-shell vertex max gap: {max(loop_gaps):.6f} mm over {len(loops)} loops")
    p("")
    hdr = f"{'ITEM':28s} {'KIND':6s} {'PRINTED':>12s} {'MEASURED':>12s} {'DIFF':>9s} {'TOL':>8s} {'PASS':>5s}"
    p(hdr); p("-" * len(hdr))
    for r in rows:
        unit = "" if r["kind"] == "count" else "mm"
        p(f"{r['key']:28s} {r['kind']:6s} {r['printed_display']:>12s} {r['measured_display']:>12s} {r['abs_diff']:>9.4f} {r['tolerance']:>8.2f} {str(r['pass']):>5s}")
    p("-" * len(hdr))
    p(f"max count diff = {max_count_diff:.6f} (need 0)  |  max length diff = {max_length_diff:.4f} mm (need <= 0.05 mm)")
    p(f"DXF entity readback: HOLES {dxf_holes} (== {hole_count_total} {dxf_holes_match}), BEADS {dxf_beads} (== {bead_count_total} {dxf_beads_match}), dimensions pass {dxf_dims_match}")
    p(f"ALL CHECKS PASS: {all_pass and dxf_holes_match and dxf_beads_match and dxf_dims_match}")
    result = {
        "step": "D66",
        "source": {"assembly_sha256": SHA_ASM, "shell_sha256": SHA_SHELL, "beads_sha256": SHA_BEADS},
        "sheet": "drawing-d66.json sheet_printed_values (from vest-acceptance-d66.dxf)",
        "rows": rows,
        "max_count_diff": max_count_diff,
        "max_length_diff_mm": round(max_length_diff, 6),
        "count_tolerance": 0,
        "length_tolerance_mm": 0.05,
        "loop_count": len(loops),
        "loop_to_shell_max_gap_mm": round(max(loop_gaps), 6),
        "dxf_readback": {"holes_entities": dxf_holes, "beads_entities": dxf_beads,
                         "holes_match": dxf_holes_match, "beads_match": dxf_beads_match,
                         "dimensions_pass": dxf_dims_match, "dimensions": dxf_dims},
        "pass": bool(all_pass and dxf_holes_match and dxf_beads_match and dxf_dims_match),
    }
    json.dump(result, open(os.path.join(OUT, "consistency-d66.json"), "w"), indent=2)
    open(os.path.join(OUT, "consistency-d66.txt"), "w").write("\n".join(lines) + "\n")
    sys.exit(0 if result["pass"] else 2)


if __name__ == "__main__":
    main()
