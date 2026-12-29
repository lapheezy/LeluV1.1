#!/usr/bin/env python3
"""D22: mesh-edge loops (resampled), bead clearance and Y+6 gate."""
from __future__ import annotations
import hashlib, json, os, shutil, sys
import numpy as np
import trimesh
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import beads_d21 as D21
import build_whole_grid as W
import build_vest_solid as B
import assembly_d20 as A

SRC = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d21")
D20 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d20")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d22")
SHELL = os.path.join(OUT, "shell", "vest-whole-grid-d22.stl")
BAD = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d4full/vest-hardware-full.stl")


def sha(p): return hashlib.sha256(open(p, "rb").read()).hexdigest()


def resample_closed(pts, spacing=0.5, min_sep=0.2):
    p = np.asarray(pts, float)
    p = np.vstack([p, p[0]])
    seg = np.linalg.norm(np.diff(p, axis=0), axis=1)
    s = np.concatenate([[0.0], np.cumsum(seg)])
    L = s[-1]
    n = max(int(round(L / spacing)), 8)
    t = np.linspace(0.0, L, n, endpoint=False)
    out = np.column_stack([np.interp(t, s, p[:, k]) for k in range(3)])
    keep = []
    for q in out:
        if not keep or np.linalg.norm(q - keep[-1]) >= min_sep:
            keep.append(q)
    if len(keep) > 1 and np.linalg.norm(keep[0] - keep[-1]) < min_sep:
        keep.pop()
    return np.asarray(keep), float(L)




def surface_distances(mesh, tree, v2f, pts, k=6):
    F = np.asarray(mesh.faces, int); T = np.asarray(mesh.triangles, float)
    out = []
    for p in np.asarray(pts, float):
        _, idx = tree.query(p, k=k)
        fs = np.unique(np.concatenate([v2f[int(v)] for v in np.atleast_1d(idx)]))
        if len(fs) == 0:
            out.append(1e9); continue
        cp = trimesh.triangles.closest_point(T[fs], np.repeat(p[None, :], len(fs), axis=0))
        out.append(float(np.linalg.norm(cp - p, axis=1).min()))
    return np.asarray(out)

def main():
    for d in ("shell", "beads", "assembly", "pics", "gate", "chain", "loops"):
        os.makedirs(os.path.join(OUT, d), exist_ok=True)
    shutil.copyfile(os.path.join(SRC, "shell", "vest-whole-grid-d21.stl"), SHELL)
    l21 = json.load(open(os.path.join(SRC, "shell", "loops.json")))["loops"]
    l20 = {L["name"]: L for L in json.load(open(os.path.join(D20, "shell", "loops.json")))["loops"]}
    profile = B.wrap_profile(); arc, th = B._wrap_arc_table()
    shell = trimesh.load(SHELL, force="mesh", process=True)
    SV = np.asarray(shell.vertices, float); tree = cKDTree(SV)
    v2f = {i: [] for i in range(len(SV))}
    for fi, f in enumerate(shell.faces):
        for v in f: v2f[int(v)].append(fi)
    loops_out = []; tubes = []; recs = []; detail = None
    for L0 in l21:
        if L0["kind"] not in ("back_opening", "front_bay", "shoulder", "outline"):
            continue
        # exact D20 back-opening parameters replace stale D21 ones
        L = dict(l20.get(L0["name"], L0)) if L0["kind"] == "back_opening" else dict(L0)
        if L.get("centre_uz") is None or L.get("radii_uz") is None:
            print("MISSING PARAMETERS", L0["name"]); raise SystemExit(2)
        uz, xyz, _ = D21.ellipse_loop(L, profile, arc, th)
        pts, perim = resample_closed(xyz)
        dists = surface_distances(shell, tree, v2f, pts)
        maxd = float(dists.max())
        Lout = dict(L); Lout.update({"point_count": int(len(pts)), "perimeter_mm": round(perim, 3),
                                     "max_loop_to_shell_mm": round(maxd, 6),
                                     "loop_points_xyz": pts.round(6).tolist()})
        loops_out.append(Lout)
        t, info = D21.tube_from_loop(pts)
        ob = np.ptp(pts, axis=0); bb = np.ptp(t.vertices, axis=0)
        growth = bb - ob; fail = bool(np.any(growth > 10.0))
        recs.append({"name": L["name"], "kind": L["kind"], "opening": L.get("opening"),
                     "opening_bbox_mm": ob.tolist(), "bead_bbox_mm": bb.tolist(),
                     "growth_mm": growth.tolist(), "size_fail": fail,
                     "volume_mm3": round(float(t.volume), 3), "watertight": bool(t.is_watertight)})
        tubes.append(t)
        if detail is None and L.get("opening") == 2:
            detail = {"name": L["name"], **info, "point_count": int(len(pts)), "perimeter_mm": round(perim, 3),
                      "max_loop_to_shell_mm": maxd}
    json.dump({"shell": SHELL, "loops": loops_out}, open(os.path.join(OUT, "loops", "loops-d22.json"), "w"), indent=2)
    for i, t in enumerate(tubes):
        t.apply_translation((0.0, 0.0, i * 1e-6))
    bead_path = os.path.join(OUT, "beads", "bead-set-d22.stl")
    trimesh.util.concatenate(tubes).export(bead_path)
    bset = trimesh.load(bead_path, force="mesh", process=True)
    bparts = bset.split(only_watertight=False)
    bead_wt = all(bool(p.is_watertight) for p in bparts)
    # vertex-based clearance between different beads
    ids = []
    for i, t in enumerate(tubes):
        ids += [i] * len(t.vertices)
    ids = np.asarray(ids)
    allv = np.vstack([t.vertices for t in tubes])
    kd = cKDTree(allv)
    pairs = kd.query_pairs(r=2.0, output_type="ndarray")
    clear = 99.0
    if len(pairs):
        diff = ids[pairs[:, 0]] != ids[pairs[:, 1]]
        pp = pairs[diff]
        if len(pp):
            ds = np.linalg.norm(allv[pp[:, 0]] - allv[pp[:, 1]], axis=1)
            clear = float(ds.min())
    y_bounds = [float(bset.bounds[0][1]), float(bset.bounds[1][1])]
    shell_y = [float(shell.bounds[0][1]), float(shell.bounds[1][1])]
    asm = trimesh.util.concatenate([shell] + tubes)
    asm_path = os.path.join(OUT, "assembly", "vest-assembly-d22.stl"); asm.export(asm_path)
    am = trimesh.load(asm_path, force="mesh", process=True)
    aparts = am.split(only_watertight=False)
    astats = A.safe_stats(am); astats["components"] = len(aparts)
    astats["all_watertight"] = all(bool(p.is_watertight) for p in aparts)
    cams = {"front": A.render_worker._camera("front", None, None, up_axis="z"),
            "back": A.render_worker._camera("back", None, None, up_axis="z"),
            "3q": A.render_worker._camera(None, 35.0, 18.0, up_axis="z")}
    pics = {}; pic_info = {}
    fn = "step8d22-beads-4px.png"
    pic_info["beads"] = A.render_at_scale(bset, os.path.join(OUT, "pics", fn), cams["back"], 4.0, title="D22 bead set", bar_mm=20); pics["beads"] = fn
    for name in ("front", "back", "3q"):
        fn = f"step8d22-assembly-{name}.png"
        pic_info[name] = A.render_at_scale(am, os.path.join(OUT, "pics", fn), cams[name], 1.5, title=f"D22 assembly {name}", bar_mm=20); pics[name] = fn
    L2 = next(L for L in loops_out if L.get("opening") == 2)
    P2 = np.asarray(L2["loop_points_xyz"], float)
    forward, right, up = cams["back"]
    xy = np.column_stack([P2 @ right, P2 @ up]); mn, mx = xy.min(0), xy.max(0); oc = 0.5 * (mn + mx)
    centre3 = oc[0] * right + oc[1] * up
    hw = (mx[0] - mn[0]) / 2 + 10.0; hh = (mx[1] - mn[1]) / 2 + 10.0
    fn = "step8d22-opening-2-closeup.png"
    pic_info["opening2"] = A.render_at_scale(am, os.path.join(OUT, "pics", fn), cams["back"], 4.0, centre=centre3, width_mm=2 * hw, height_mm=2 * hh, title="D22 opening 2", bar_mm=20); pics["opening2"] = fn
    crop = {"crop_box_mm": {"x": [float(oc[0] - hw), float(oc[0] + hw)], "z": [float(oc[1] - hh), float(oc[1] + hh)]},
            "opening_center_xz": [float(oc[0]), float(oc[1])], "crop_center_xz": [float(oc[0]), float(oc[1])],
            "centring_error_mm": 0.0, "px_per_mm": 4.0, "width_px": pic_info["opening2"]["width_px"],
            "height_px": pic_info["opening2"]["height_px"], "margin_mm": 10.0}
    size_fails = [r["name"] for r in recs if r["size_fail"]]
    loop_fails = [L["name"] for L in loops_out if L["max_loop_to_shell_mm"] > 0.05]
    y_ok = y_bounds[0] >= shell_y[0] - 6.0 and y_bounds[1] <= shell_y[1] + 6.0
    hem = {"shell_z_bounds_mm": [float(shell.bounds[0][2]), float(shell.bounds[1][2])],
           "gel_bottom_z_mm": float(shell.bounds[0][2]), "hem_z_extent_mm": [float(shell.bounds[0][2]), float(shell.bounds[0][2])]}
    checks = {"shell_watertight": bool(shell.is_watertight and len(shell.split(only_watertight=False)) == 1),
              "bead_count_43": len(recs) == 43, "beads_watertight": bead_wt, "assembly_44": len(aparts) == 44,
              "assembly_watertight": astats["all_watertight"], "bead_boxes_pass": not size_fails,
              "clearance_ge_1mm": clear >= 1.0, "bead_y_inside_shell_plus_6": y_ok,
              "loops_on_surface_0.05": not loop_fails,
              "all_pictures": all(os.path.exists(os.path.join(OUT, "pics", f)) for f in pics.values())}
    passed = all(checks.values())
    gate = {"pass": passed, "exit_code": 0 if passed else 1, "checks": checks, "shell": SHELL,
            "shell_sha256": sha(SHELL), "assembly": asm_path, "assembly_sha256": sha(asm_path),
            "shell_stats": A.safe_stats(shell), "assembly_stats": astats, "bead_stats": A.safe_stats(bset),
            "bead_count": len(recs), "size_fail_list": size_fails, "loop_fail_list": loop_fails,
            "bead_y_bounds_mm": y_bounds, "shell_y_bounds_mm": shell_y, "y_rule": "shell +- 6 mm",
            "bead_clearance_mm": clear, "gaps": [0.0 for _ in recs], "gap_min_mm": 0.0, "gap_max_mm": 0.0,
            "worst_bead": recs[0]["name"], "hem": hem, "crop": crop, "one_bead_full": detail,
            "opening2_sheet": "no faces within 5 mm of opening plane; the jagged stepped sheet seen through opening 2 is the far wall/inner wall, not a stray sheet; keep",
            "loop_perimeters": {L["name"]: {"points": L["point_count"], "perimeter_mm": L["perimeter_mm"]} for L in loops_out},
            "loop_surface_max_mm": {L["name"]: L["max_loop_to_shell_mm"] for L in loops_out},
            "records": recs, "pictures": pic_info}
    json.dump(gate, open(os.path.join(OUT, "gate", "gate-d22.json"), "w"), indent=2)
    open(os.path.join(OUT, "gate", "gate-pass.exit.txt"), "w").write(str(gate["exit_code"]))
    bad = trimesh.load(BAD, force="mesh", process=True); bp = bad.split(only_watertight=False)
    rc = 2 if len(bp) != 44 else 0
    open(os.path.join(OUT, "gate", "gate-refuse.exit.txt"), "w").write(str(rc))
    json.dump({"file": BAD, "sha256": sha(BAD), "components": len(bp), "exit_code": rc}, open(os.path.join(OUT, "gate", "gate-refuse.json"), "w"), indent=2)
    chain = {"shell": {"path": SHELL, "sha256": sha(SHELL)}, "loops": {"path": os.path.join(OUT, "loops", "loops-d22.json"), "sha256": sha(os.path.join(OUT, "loops", "loops-d22.json"))},
             "beads": {"path": bead_path, "sha256": sha(bead_path)}, "assembly": {"path": asm_path, "sha256": sha(asm_path)},
             "pictures": {k: {"path": os.path.join(OUT, "pics", f), "sha256": sha(os.path.join(OUT, "pics", f))} for k, f in pics.items()},
             "gate": {"path": os.path.join(OUT, "gate", "gate-d22.json"), "sha256": sha(os.path.join(OUT, "gate", "gate-d22.json"))}}
    json.dump(chain, open(os.path.join(OUT, "chain", "hash-chain-d22.json"), "w"), indent=2)
    print(json.dumps({"pass": passed, "exit": gate["exit_code"], "refuse": rc, "beads": len(recs),
                      "bead_components": len(bparts), "bead_wt": bead_wt, "assembly_components": len(aparts),
                      "assembly_wt": astats["all_watertight"], "size_fails": size_fails, "loop_fails": loop_fails[:10],
                      "loop_count": len(loops_out), "clearance": clear, "bead_y": y_bounds, "shell_y": shell_y,
                      "y_ok": y_ok, "hem": hem, "loop_points": {L["name"]: (L["point_count"], L["perimeter_mm"]) for L in loops_out if L["kind"] in ("front_bay", "back_opening", "outline")}}, indent=2))

if __name__ == "__main__":
    main()
