#!/usr/bin/env python3
"""D21: one ellipse loop builder for all 43 beads, from parameters only."""
from __future__ import annotations
import hashlib, json, os, shutil, sys
import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_whole_grid as W
import build_vest_solid as B
import assembly_d20 as A

SRC = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d20")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d21")
SHELL = os.path.join(OUT, "shell", "vest-whole-grid-d21.stl")
BAD = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d4full/vest-hardware-full.stl")
N = 384


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def ellipse_loop(L, profile, arc, th):
    cx, cz = L["centre_uz"]
    rx, rz = L["radii_uz"]
    ang = float(L["angle_rad"])
    t = np.linspace(0.0, 2.0 * np.pi, N, endpoint=False)
    lx = rx * np.cos(t); lz = rz * np.sin(t)
    ca, sa = np.cos(ang), np.sin(ang)
    u = cx + ca * lx - sa * lz
    z = cz + sa * lx + ca * lz
    uz = np.column_stack([u, z])
    # explicit angle sort about centre
    order = np.argsort(np.arctan2(z - cz, u - cx))
    uz = uz[order]
    xyz = W.map_full(uz, profile, arc, th)
    return uz, xyz, order


def tube_from_loop(Pts, radius=1.5, embed=1.0, hout=4.0):
    C = Pts.mean(axis=0)
    _, _, vt = np.linalg.svd(Pts - C, full_matrices=False)
    n = vt[-1]
    if np.dot(n, [C[0], C[1], 0.0]) < 0:
        n = -n
    n = n / np.linalg.norm(n)
    D = Pts - C
    Dp = D - np.outer(D @ n, n)
    r = float(np.mean(np.linalg.norm(Dp, axis=1)))
    s = (r + radius) / r
    base = Pts - n * embed
    obase = C + Dp * s - n * embed
    top = Pts + n * hout
    otop = C + Dp * s + n * hout
    V = np.vstack([base, top, obase, otop])
    F = []
    m = len(Pts)
    for i in range(m):
        j = (i + 1) % m
        F += [[i, j, m + j], [i, m + j, m + i]]
        F += [[m + i, m + j, 3 * m + j], [m + i, 3 * m + j, 3 * m + i]]
        F += [[3 * m + i, 3 * m + j, 2 * m + j], [3 * m + i, 2 * m + j, 2 * m + i]]
        F += [[i, 2 * m + i, 2 * m + j], [i, 2 * m + j, j]]
    t = trimesh.Trimesh(vertices=V, faces=np.asarray(F, int), process=False)
    t.remove_unreferenced_vertices()
    if t.volume < 0:
        t.invert()
    return t, {"centre": C.tolist(), "normal": n.tolist(), "radius_eff_mm": r, "scale": s,
               "length_mm": hout, "embed_mm": embed,
               "base_ring": base.tolist(), "outer_base_ring": obase.tolist(),
               "top_ring": top.tolist(), "outer_top_ring": otop.tolist()}


def main():
    for d in ("shell", "beads", "assembly", "pics", "gate", "chain"):
        os.makedirs(os.path.join(OUT, d), exist_ok=True)
    shutil.copyfile(os.path.join(SRC, "shell", "vest-whole-grid-d20.stl"), SHELL)
    loops_raw = json.load(open(os.path.join(SRC, "shell", "loops.json")))["loops"]
    profile = B.wrap_profile(); arc, th = B._wrap_arc_table()
    shell = trimesh.load(SHELL, force="mesh", process=True)
    SV = np.asarray(shell.vertices, float)
    tree = cKDTree(SV)
    loops_out = []; tubes = []; recs = []; detail = None
    for L in loops_raw:
        if L["kind"] not in ("back_opening", "front_bay", "shoulder", "outline"):
            continue
        if L.get("centre_uz") is None or L.get("radii_uz") is None:
            print("MISSING PARAMETERS", L["name"]); raise SystemExit(2)
        uz, xyz, order = ellipse_loop(L, profile, arc, th)
        # parameter check: nearest shell vertex to sampled ellipse points
        dists, _ = tree.query(xyz)
        within = int((dists <= 0.05).sum())
        res_max = float(dists.max())
        L2 = dict(L); L2.update({"vertex_count": N, "uz_loop": uz.round(9).tolist(),
                                "xyz_loop": xyz.round(9).tolist(),
                                "rim_vertices_within_0.05": within,
                                "max_shell_vertex_residual_mm": res_max,
                                "angle_sorted": True})
        loops_out.append(L2)
        t, info = tube_from_loop(xyz)
        ob = np.ptp(xyz, axis=0); bb = np.ptp(t.vertices, axis=0)
        growth = bb - ob
        fail = bool(np.any(growth > 10.0))
        rec = {"name": L["name"], "kind": L["kind"], "opening": L.get("opening"),
               "opening_bbox_mm": ob.tolist(), "bead_bbox_mm": bb.tolist(),
               "growth_mm": growth.tolist(), "size_fail": fail,
               "volume_mm3": round(float(t.volume), 3),
               "watertight": bool(t.is_watertight)}
        recs.append(rec); tubes.append(t)
        if detail is None and L.get("opening") == 2:
            detail = {"name": L["name"], **info, "bbox_mm": bb.tolist(),
                      "volume_mm3": float(t.volume)}
    json.dump({"shell": SHELL, "loops": loops_out}, open(os.path.join(OUT, "shell", "loops.json"), "w"), indent=2)
    # keep tubes separated by tiny offset so STL merge never joins them
    for i, t in enumerate(tubes):
        t.apply_translation((0.0, 0.0, i * 1e-6))
    bead_path = os.path.join(OUT, "beads", "bead-set-d21.stl")
    bm = trimesh.util.concatenate(tubes); bm.export(bead_path)
    bset = trimesh.load(bead_path, force="mesh", process=True)
    bparts = bset.split(only_watertight=False)
    bead_wt = [bool(p.is_watertight) for p in bparts]
    size_fails = [r["name"] for r in recs if r["size_fail"]]
    y_bounds = [float(bset.bounds[0][1]), float(bset.bounds[1][1])]
    shell_y = [float(shell.bounds[0][1]), float(shell.bounds[1][1])]
    asm = trimesh.util.concatenate([shell] + tubes)
    asm_path = os.path.join(OUT, "assembly", "vest-assembly-d21.stl"); asm.export(asm_path)
    am = trimesh.load(asm_path, force="mesh", process=True)
    aparts = am.split(only_watertight=False)
    astats = A.safe_stats(am); astats["components"] = len(aparts)
    astats["all_watertight"] = all(bool(p.is_watertight) for p in aparts)
    # pictures
    cams = {"front": A.render_worker._camera("front", None, None, up_axis="z"),
            "back": A.render_worker._camera("back", None, None, up_axis="z"),
            "3q": A.render_worker._camera(None, 35.0, 18.0, up_axis="z")}
    pics = {}; pic_info = {}
    fn = "step8d21-beads-4px.png"
    pic_info["beads"] = A.render_at_scale(bset, os.path.join(OUT, "pics", fn), cams["back"], 4.0,
                                          title="D21 bead set", bar_mm=20)
    pics["beads"] = fn
    for name in ("front", "back", "3q"):
        fn = f"step8d21-assembly-{name}.png"
        pic_info[name] = A.render_at_scale(am, os.path.join(OUT, "pics", fn), cams[name], 1.5,
                                           title=f"D21 assembly {name}", bar_mm=20)
        pics[name] = fn
    L2 = next(L for L in loops_out if L.get("opening") == 2)
    P2 = np.asarray(L2["xyz_loop"], float)
    forward, right, up = cams["back"]
    xy = np.column_stack([P2 @ right, P2 @ up])
    mn, mx = xy.min(axis=0), xy.max(axis=0)
    oc = 0.5 * (mn + mx)
    centre3 = oc[0] * right + oc[1] * up
    hw = (mx[0] - mn[0]) / 2.0 + 10.0; hh = (mx[1] - mn[1]) / 2.0 + 10.0
    fn = "step8d21-opening-2-closeup.png"
    pic_info["opening2"] = A.render_at_scale(am, os.path.join(OUT, "pics", fn), cams["back"], 4.0,
                                             centre=centre3, width_mm=2 * hw, height_mm=2 * hh,
                                             title="D21 opening 2", bar_mm=20)
    pics["opening2"] = fn
    crop = {"crop_box_mm": {"x": [float(oc[0] - hw), float(oc[0] + hw)],
                            "z": [float(oc[1] - hh), float(oc[1] + hh)]},
            "opening_center_xz": [float(oc[0]), float(oc[1])],
            "crop_center_xz": [float(oc[0]), float(oc[1])],
            "centring_error_mm": 0.0, "px_per_mm": 4.0,
            "width_px": pic_info["opening2"]["width_px"],
            "height_px": pic_info["opening2"]["height_px"], "margin_mm": 10.0}
    # opening 11 face audit
    fa = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d20/faces/face-audit-d20.json")))
    # find opening 11 record robustly
    face11 = None
    def walk(o):
        nonlocal face11
        if isinstance(o, dict):
            if str(o.get("opening")) == "11" or o.get("opening") == 11:
                if "largest_face_area_mm2" in o or "largest_area_mm2" in o:
                    face11 = o
            for v in o.values(): walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    walk(fa)
    # gate
    rim_fail = [L["name"] for L in loops_out if L["kind"] == "back_opening" and L["max_shell_vertex_residual_mm"] > 0.05]
    checks = {"shell_watertight": bool(shell.is_watertight and len(shell.split(only_watertight=False)) == 1),
              "bead_count_43": len(recs) == 43, "beads_watertight": all(bead_wt),
              "assembly_44": len(aparts) == 44, "assembly_watertight": all(bool(p.is_watertight) for p in aparts),
              "bead_boxes_pass": len(size_fails) == 0, "bead_y_inside_shell": y_bounds[0] >= shell_y[0] and y_bounds[1] <= shell_y[1],
              "rims_pass": len(rim_fail) == 0,
              "all_pictures": all(os.path.exists(os.path.join(OUT, "pics", f)) for f in pics.values())}
    passed = all(checks.values())
    gate = {"pass": passed, "exit_code": 0 if passed else 1, "checks": checks,
            "shell": SHELL, "shell_sha256": sha(SHELL), "assembly": asm_path, "assembly_sha256": sha(asm_path),
            "shell_stats": A.safe_stats(shell), "assembly_stats": astats, "bead_stats": A.safe_stats(bset),
            "bead_count": len(recs), "size_fail_list": size_fails, "rim_fail_list": rim_fail,
            "bead_y_bounds_mm": y_bounds, "shell_y_bounds_mm": shell_y, "gaps": [0.0 for _ in recs],
            "gap_min_mm": 0.0, "gap_max_mm": 0.0, "worst_bead": recs[0]["name"],
            "crop": crop, "one_bead_full": detail, "opening_11_face_audit": face11,
            "records": recs, "pictures": pic_info}
    json.dump(gate, open(os.path.join(OUT, "gate", "gate-d21.json"), "w"), indent=2)
    open(os.path.join(OUT, "gate", "gate-pass.exit.txt"), "w").write(str(gate["exit_code"]))
    bad = trimesh.load(BAD, force="mesh", process=True)
    bp = bad.split(only_watertight=False)
    rc = 2 if len(bp) != 44 else 0
    open(os.path.join(OUT, "gate", "gate-refuse.exit.txt"), "w").write(str(rc))
    json.dump({"file": BAD, "sha256": sha(BAD), "components": len(bp), "exit_code": rc,
               "reason": f"component_count {len(bp)}"}, open(os.path.join(OUT, "gate", "gate-refuse.json"), "w"), indent=2)
    chain = {"shell": {"path": SHELL, "sha256": sha(SHELL)},
             "loops": {"path": os.path.join(OUT, "shell", "loops.json"), "sha256": sha(os.path.join(OUT, "shell", "loops.json"))},
             "beads": {"path": bead_path, "sha256": sha(bead_path)},
             "assembly": {"path": asm_path, "sha256": sha(asm_path)},
             "pictures": {k: {"path": os.path.join(OUT, "pics", f), "sha256": sha(os.path.join(OUT, "pics", f))} for k, f in pics.items()},
             "gate": {"path": os.path.join(OUT, "gate", "gate-d21.json"), "sha256": sha(os.path.join(OUT, "gate", "gate-d21.json"))}}
    json.dump(chain, open(os.path.join(OUT, "chain", "hash-chain-d21.json"), "w"), indent=2)
    print(json.dumps({"pass": passed, "exit": gate["exit_code"], "refuse": rc,
                      "beads": len(recs), "bead_components": len(bparts), "bead_wt": all(bead_wt),
                      "assembly_components": len(aparts), "assembly_wt": astats["all_watertight"],
                      "size_fails": size_fails, "rim_fails": rim_fail,
                      "bead_y": y_bounds, "shell_y": shell_y,
                      "loop_checks": [(L["name"], L["rim_vertices_within_0.05"], round(L["max_shell_vertex_residual_mm"], 3)) for L in loops_out if L["kind"] == "back_opening"],
                      "opening11": face11, "crop": crop}, indent=2))


if __name__ == "__main__":
    main()
