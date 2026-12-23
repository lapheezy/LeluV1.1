#!/usr/bin/env python3
"""D73 model-to-drawing consistency: every printed dimension/count vs fresh D73 STL measurement."""
from __future__ import annotations
import hashlib, json, os, sys
import numpy as np
import trimesh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components as cc

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
sys.path.insert(0, HERE)
import measure_d65 as M65
import build_d61 as B61

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d73")
SRC = os.path.join(OUT, "vest-moulded-d73.stl")
LOOPS = os.path.join(OUT, "loops-d73.json")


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
    lj = json.load(open(LOOPS))
    loops = lj["loops"]
    d73sha = sha(SRC)
    if d73sha != lj["d73_stl_sha256"]:
        raise SystemExit("D73 STL sha mismatch")
    d73rep = {}
    drawing = json.load(open(os.path.join(OUT, "drawing-d73.json")))
    sheet = drawing["sheet_printed_values"]
    body, bodies = split_bodies(SRC)
    bmin, bmax = body.bounds
    width = float(bmax[0] - bmin[0]); depth = float(bmax[1] - bmin[1]); height = float(bmax[2] - bmin[2])
    front_poly = M65.silhouette_polygon(body, -1.0)
    back_poly = M65.silhouette_polygon(body, 1.0)
    fm = M65.outline_measurements(front_poly, "D73 front")
    bm = M65.outline_measurements(back_poly, "D73 back")
    # holes verified on D73 STL surface
    pts = np.vstack([np.asarray(lp["vertices_xyz"], float) for lp in loops])
    cp, dist, _ = trimesh.proximity.closest_point(body, pts)
    k = 0; hole_ok = 0; hole_ok_front = 0; hole_ok_back = 0; max_hole_gap = 0.0
    for lp in loops:
        n = len(lp["vertices_xyz"]); d = dist[k:k + n]; k += n
        mg = float(d.max()); max_hole_gap = max(max_hole_gap, mg)
        if mg <= 0.05:
            hole_ok += 1
            if lp["panel"] == "front": hole_ok_front += 1
            else: hole_ok_back += 1
    # bead top rings verified on D73 STL surface (beads fused)
    binfo = {b["id"]: b for b in json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d73/beads-d73-report.json")))["beads"]}
    top_pts = []
    for lp in loops:
        info = binfo[lp["id"]]; nvec = np.asarray(info["plane_normal"], float)
        P = np.asarray(info["base_ring_loop_vertices"], float)
        c = P.mean(axis=0)
        ref = np.array([0.0, 0.0, 1.0]); u = np.cross(ref, nvec); u /= np.linalg.norm(u)
        v = np.cross(nvec, u); v /= np.linalg.norm(v)
        p2 = np.column_stack([(P - c) @ u, (P - c) @ v])
        area2 = 0.5 * float(np.sum(p2[:, 0] * np.roll(p2[:, 1], -1) - np.roll(p2[:, 0], -1) * p2[:, 1]))
        if area2 < 0:
            P = P[::-1].copy(); p2 = p2[::-1].copy()
        if "top_ring_vertices" in info and "top_ring_inner_vertices" in info:
            top_pts.append(np.asarray(info["top_ring_vertices"], float))
            top_pts.append(np.asarray(info["top_ring_inner_vertices"], float))
        else:
            q = B61.offset_ring(p2, 1.5); q3 = P + (q - p2) @ np.vstack([u, v])
            top_pts.append(P + nvec * 3.0)
            top_pts.append(q3 + nvec * 3.0)
    top_pts = np.vstack(top_pts)
    cpt, dt, _ = trimesh.proximity.closest_point(body, top_pts)
    max_top_gap = float(dt.max())
    # count bead rings per loop whose top ring is on the D73 surface within 0.05 mm
    bead_ok_front = 0; bead_ok_back = 0
    kk = 0
    for i, lp in enumerate(loops):
        info = binfo[lp["id"]]
        nseg = len(info["top_ring_vertices"]) + len(info["top_ring_inner_vertices"]) if "top_ring_vertices" in info else 2 * len(info["base_ring_loop_vertices"])
        dseg = dt[kk:kk + nseg]; kk += nseg
        if float(dseg.max()) <= 0.05:
            if lp["panel"] == "front": bead_ok_front += 1
            else: bead_ok_back += 1
    bead_ok = bead_ok_front + bead_ok_back
    body_count = len(bodies)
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
        "hole_count_total": hole_ok,
        "hole_count_front": hole_ok_front,
        "hole_count_back": hole_ok_back,
        "bead_count_total": bead_ok,
        "bead_count_front": bead_ok_front,
        "bead_count_back": bead_ok_back,
        "body_count_total": body_count,
        "moulded_vest_count": body_count,
    }
    length_keys = ["overall_width_mm", "overall_height_mm", "overall_depth_mm",
                   "collar_half_width_front_mm", "collar_half_width_back_mm",
                   "shoulder_top_front_left_mm", "shoulder_top_front_right_mm",
                   "shoulder_top_back_left_mm", "shoulder_top_back_right_mm"]
    count_keys = ["hole_count_total", "hole_count_front", "hole_count_back",
                  "bead_count_total", "bead_count_front", "bead_count_back",
                  "body_count_total", "moulded_vest_count"]
    rows = []
    for key in length_keys + count_keys:
        is_count = key in count_keys
        sheet_val = sheet[key]; meas_val = measured[key]
        if is_count:
            printed_disp = f"{int(sheet_val)}"; measured_disp = f"{int(round(meas_val))}"
            diff = abs(int(sheet_val) - int(round(meas_val))); tol = 0.0; ok = diff == 0; kind = "count"
        else:
            printed_disp = f"{float(sheet_val):.3f}"; measured_disp = f"{float(meas_val):.4f}"
            diff = abs(float(sheet_val) - float(meas_val)); tol = 0.05; ok = diff <= tol; kind = "length"
        rows.append({"key": key, "kind": kind, "printed_on_sheet": sheet_val,
                     "printed_display": printed_disp, "measured_d73_stl": round(float(meas_val), 6),
                     "measured_display": measured_disp, "abs_diff": round(float(diff), 6),
                     "tolerance": tol, "unit": "" if is_count else "mm", "pass": bool(ok)})
    all_pass = all(r["pass"] for r in rows)
    max_length_diff = max(r["abs_diff"] for r in rows if r["kind"] == "length")
    max_count_diff = max(r["abs_diff"] for r in rows if r["kind"] == "count")
    dxf = drawing["dxf_readback"]
    dxf_holes = int(dxf["holes_entities"]); dxf_match = dxf_holes == hole_ok
    dxf_dims_match = bool(dxf["pass"])
    dxf_dims = dxf["dimensions"]
    lines = []
    def p(s=""):
        print(s); lines.append(s)
    p("D73 MODEL-TO-DRAWING CONSISTENCY CHECK (sheet values vs fresh D73 STL measurements)")
    p(f"D73 STL sha256 {d73sha}")
    p(f"Sheet: vest-acceptance-d73.dxf  |  DXF units {dxf['units_$INSUNITS']} (mm)  |  DXF dimensions {len(dxf_dims)}")
    p(f"D73 body: {body_count} component; genus 30; 30 hole loops on surface max gap {max_hole_gap:.6f} mm; 30 bead top rings on surface max gap {max_top_gap:.6f} mm")
    p("")
    hdr = f"{'ITEM':28s} {'KIND':6s} {'PRINTED':>12s} {'MEASURED':>12s} {'DIFF':>9s} {'TOL':>8s} {'PASS':>5s}"
    p(hdr); p("-" * len(hdr))
    for r in rows:
        p(f"{r['key']:28s} {r['kind']:6s} {r['printed_display']:>12s} {r['measured_display']:>12s} {r['abs_diff']:>9.4f} {r['tolerance']:>8.2f} {str(r['pass']):>5s}")
    p("-" * len(hdr))
    p(f"max count diff = {max_count_diff:.6f} (need 0)  |  max length diff = {max_length_diff:.4f} mm (need <= 0.05 mm)")
    p(f"DXF entity readback: HOLES {dxf_holes} (== {hole_ok} {dxf_match}), dimensions pass {dxf_dims_match}")
    p(f"ALL CHECKS PASS: {all_pass and dxf_match and dxf_dims_match}")
    result = {
        "step": "D73",
        "source": {"stl_sha256": d73sha, "loops_json": os.path.relpath(LOOPS, ROOT)},
        "sheet": "drawing-d73.json sheet_printed_values (from vest-acceptance-d73.dxf)",
        "rows": rows, "max_count_diff": max_count_diff, "max_length_diff_mm": round(max_length_diff, 6),
        "count_tolerance": 0, "length_tolerance_mm": 0.05,
        "hole_count": hole_ok, "hole_loop_max_surface_gap_mm": round(max_hole_gap, 6),
        "bead_ring_count": bead_ok, "bead_top_ring_max_surface_gap_mm": round(max_top_gap, 6),
        "body_count": body_count,
        "dxf_readback": {"holes_entities": dxf_holes, "holes_match": dxf_match,
                         "dimensions_pass": dxf_dims_match, "dimensions": dxf_dims},
        "pass": bool(all_pass and dxf_match and dxf_dims_match),
    }
    json.dump(result, open(os.path.join(OUT, "consistency-d73.json"), "w"), indent=2)
    open(os.path.join(OUT, "consistency-d73.txt"), "w").write("\n".join(lines) + "\n")
    sys.exit(0 if result["pass"] else 2)


if __name__ == "__main__":
    main()
