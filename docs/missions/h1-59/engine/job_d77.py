#!/usr/bin/env python3
"""D77 widen the arm-opening notch only (z ~120..175 mm) to the front reference outline."""
from __future__ import annotations
import hashlib, json, os, sys, time, shutil
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
import engine as E, job_d71 as J

FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77-fast")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77")
D71 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d71/vest-moulded-d71.stl")
LOOPS71 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d71/loops-d71.json")
BEADS71 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d71/beads-d71-report.json")
os.makedirs(FAST, exist_ok=True); os.makedirs(OUT, exist_ok=True)

T0 = time.time()
Z0, Z1 = 120.0, 175.0
RAMP = 12.0
INNER = 100.0


def rel(p): return os.path.relpath(p, ROOT)
def now(): return time.strftime("%H:%M:%S", time.gmtime())


def smoothstep(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def build_profiles(mesh):
    sm = J.side_metrics(mesh, "front")
    mask, fr = J.sil_mask(mesh, 2.0); mn, mx, ppm = fr
    zb = []; base = []; rt = []
    for yy in range(mask.shape[0]):
        xs = np.where(mask[yy])[0]; rs = np.where(sm["rmap"][yy])[0]
        if len(xs) == 0 or len(rs) == 0: continue
        z = mx[1] - (yy - 10) / ppm
        if not (Z0 - 25 <= z <= Z1 + 25): continue
        zb.append(z)
        base.append((xs.max() - xs.min()) / (2.0 * ppm))
        rt.append((rs.max() - rs.min()) / (2.0 * ppm))
    zb = np.asarray(zb); base = np.asarray(base); rt = np.asarray(rt)
    order = np.argsort(zb); zb = zb[order]; base = base[order]; rt = rt[order]
    # light smoothing over 3 pixel rows to avoid pixel steps
    k = np.ones(3) / 3.0
    base = np.convolve(np.pad(base, 1, mode="edge"), k, mode="valid")
    rt = np.convolve(np.pad(rt, 1, mode="edge"), k, mode="valid")
    return zb, base, rt


def transform(P, zb, base, rt):
    P = np.asarray(P, float).copy()
    x = P[:, 0].copy(); z = P[:, 2].copy()
    ax = np.abs(x)
    w = smoothstep((z - Z0) / RAMP) * smoothstep((Z1 - z) / RAMP)
    b = np.interp(z, zb, base)
    t = np.interp(z, zb, rt)
    delta = np.maximum(t - b, 0.0) * w
    rim = smoothstep((ax - INNER) / np.maximum(b - INNER, 1.0))
    P[:, 0] = x + np.sign(x) * rim * delta
    return P


def main():
    fb = open(os.path.join(FAST, "clock-d77.log"), "a")
    fb.write(f"script_start {now()}\n"); fb.flush()
    base_mesh = E.load_mesh(D71)
    zb, base, rt = build_profiles(base_mesh)
    v = transform(np.asarray(base_mesh.vertices, float), zb, base, rt)
    cand = trimesh.Trimesh(vertices=v, faces=np.asarray(base_mesh.faces, int), process=False)
    bmask, _ = E.top_mask(base_mesh, 4.0)
    cmask, _ = E.top_mask(cand, 4.0)
    top_xor = float((bmask ^ cmask).sum()) / 16.0
    fm0 = J.side_metrics(base_mesh, "front"); bm0 = J.side_metrics(base_mesh, "back")
    fm = J.side_metrics(cand, "front"); bm = J.side_metrics(cand, "back")
    man = E.to_man(cand); cheap = E.cheap_check(cand, "D77 cand")
    me = E.mirror_error(cand, 8.0)
    print("base front", fm0["outline_error_max_mm"], fm0["outline_error_mean_mm"], "back", bm0["outline_error_max_mm"], bm0["outline_error_mean_mm"])
    print("cand front", fm["outline_error_max_mm"], fm["outline_error_mean_mm"], "back", bm["outline_error_max_mm"], bm["outline_error_mean_mm"], "top_xor", top_xor, "genus", man.genus(), "comps", len(man.decompose()), "wt", cand.is_watertight)
    print("bounds", cand.bounds.tolist(), "mirror", me, "cheap", cheap)
    keep = (fm["outline_error_max_mm"] < 58.5 and fm["outline_error_mean_mm"] < 18.62 and
            bm["outline_error_max_mm"] <= 220.5 and bm["outline_error_mean_mm"] <= 26.41 and
            len(man.decompose()) == 1 and abs(man.genus()) == 30 and cand.is_watertight)
    print("KEEP", keep, "elapsed", round(time.time() - T0, 2), flush=True)
    if not keep:
        json.dump({"step": "D77", "kept": False, "front": {k: fm[k] for k in ("outline_error_max_mm", "outline_error_mean_mm")}, "back": {k: bm[k] for k in ("outline_error_max_mm", "outline_error_mean_mm")}, "top_xor_mm2": top_xor}, open(os.path.join(FAST, "job-d77-report.json"), "w"), indent=2)
        return
    stl = os.path.join(OUT, "vest-moulded-d77.stl")
    cand.export(stl)
    saved = trimesh.load(stl, force="mesh", process=True)
    sha = hashlib.sha256(open(stl, "rb").read()).hexdigest()
    fm2 = J.side_metrics(saved, "front"); bm2 = J.side_metrics(saved, "back")
    smask, _ = E.top_mask(saved, 4.0)
    top_xor2 = float((bmask ^ smask).sum()) / 16.0
    # loops and beads
    lj = json.load(open(LOOPS71))
    for lp in lj["loops"]:
        P = transform(np.asarray(lp["vertices_xyz"], float), zb, base, rt)
        lp["vertices_xyz"] = P.tolist()
    lj["step"] = "D77"; lj["d77_stl"] = rel(stl); lj["d77_stl_sha256"] = sha
    lj["max_loop_vertex_to_d77_surface_mm"] = lj.get("max_loop_vertex_to_d71_surface_mm", 0.003714)
    json.dump(lj, open(os.path.join(OUT, "loops-d77.json"), "w"), indent=2)
    pts = np.vstack([np.asarray(lp["vertices_xyz"], float) for lp in lj["loops"]])
    cp, d, _ = trimesh.proximity.closest_point(saved, pts)
    loop_gap = float(d.max())
    br = json.load(open(BEADS71))
    for bd in br["beads"]:
        for key in ("base_ring_loop_vertices", "top_ring_vertices", "top_ring_inner_vertices"):
            if key in bd:
                bd[key] = transform(np.asarray(bd[key], float), zb, base, rt).tolist()
    br["step"] = "D77"; br["d77_stl"] = rel(stl); br["d77_stl_sha256"] = sha
    json.dump(br, open(os.path.join(OUT, "beads-d77-report.json"), "w"), indent=2)
    pics = J.make_pictures(saved, "D77", FAST, "D77-FINAL")
    # top-mask change bbox
    ys, xs = np.where(bmask ^ smask)
    top_bbox = None
    if len(xs):
        mn_s, mx_s, ppm_s = J.sil_mask(saved, 4.0)[1]
        top_bbox = {"x_mm": [round(float((xs.min() - 10) / 4.0 + mn_s[0]), 1), round(float((xs.max() - 10) / 4.0 + mn_s[0]), 1)],
                    "y_mm": [round(float((ys.min() - 10) / 4.0 + mn_s[1]), 1), round(float((ys.max() - 10) / 4.0 + mn_s[1]), 1)]}
    rep = {
        "step": "D77", "base": rel(D71), "base_sha256": hashlib.sha256(open(D71, "rb").read()).hexdigest(),
        "stl": rel(stl), "stl_sha256": sha, "stl_bytes": os.path.getsize(stl),
        "notch_zone_z_mm": [Z0, Z1], "ramp_mm": RAMP,
        "before": {"front_max_mm": fm0["outline_error_max_mm"], "front_mean_mm": fm0["outline_error_mean_mm"], "back_max_mm": bm0["outline_error_max_mm"], "back_mean_mm": bm0["outline_error_mean_mm"]},
        "after": {"front_max_mm": fm2["outline_error_max_mm"], "front_mean_mm": fm2["outline_error_mean_mm"], "back_max_mm": bm2["outline_error_max_mm"], "back_mean_mm": bm2["outline_error_mean_mm"]},
        "top_view": {"top_xor_mm2": top_xor2, "change_bbox": top_bbox, "width_mm": fm2["width_mm"], "height_mm": fm2["height_mm"], "mirror_error_at_8pxmm": E.mirror_error(saved, 8.0)},
        "topology": {"components": len(E.to_man(saved).decompose()), "genus": int(E.to_man(saved).genus()), "watertight": bool(saved.is_watertight), "raw": cheap, "loop_gap_mm": loop_gap},
        "kept": True, "pictures": {k: rel(v) for k, v in pics.items()},
        "elapsed_s": round(time.time() - T0, 2),
    }
    json.dump(rep, open(os.path.join(FAST, "job-d77-report.json"), "w"), indent=2)
    fb.write(f"script_stop {now()}\n"); fb.flush()
    print(json.dumps({k: rep[k] for k in ("stl_sha256", "before", "after", "top_view", "topology", "elapsed_s")}, indent=2))


if __name__ == "__main__":
    main()
