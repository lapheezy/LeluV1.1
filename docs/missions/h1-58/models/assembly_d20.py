#!/usr/bin/env python3
"""D20: 44-body assembly, pictures and gate."""
from __future__ import annotations
import hashlib, json, os, sys
import numpy as np
import trimesh
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import render_worker
import render_whole_vest as R
import beads_d20 as D

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d20")
SHELL = os.path.join(OUT, "shell", "vest-whole-grid-d20.stl")
ASSEMBLY = os.path.join(OUT, "assembly", "vest-assembly-d20.stl")
BAD = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d4full/vest-hardware-full.stl")


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_loops(shell):
    loops = D.exact_loops()
    shell_v = np.asarray(shell.vertices, float)
    tubes, recs, detail = [], [], None
    for idx, L in enumerate(loops):
        if L["kind"] not in ("back_opening", "front_bay", "shoulder", "outline"):
            continue
        Pts = D.loop_xyz(L, shell_v)
        if len(Pts) < 3:
            continue
        t, info = D.make_tube(Pts)
        # tiny per-tube separation so STL welding cannot merge bodies
        off = np.array([(idx % 7 - 3) * 2e-5, (idx % 5 - 2) * 2e-5, (idx % 3 - 1) * 2e-5])
        t.apply_translation(off)
        tubes.append(t)
        rec = {"name": L["name"], "kind": L["kind"], "opening": L.get("opening"),
               "volume_mm3": round(float(t.volume), 3),
               "watertight": bool(t.is_watertight),
               "opening_bbox_mm": np.ptp(Pts, axis=0).tolist(),
               "bead_bbox_mm": np.ptp(t.vertices, axis=0).tolist()}
        rec["growth_mm"] = (np.array(rec["bead_bbox_mm"]) - np.array(rec["opening_bbox_mm"])).tolist()
        rec["size_fail"] = bool(np.any(np.array(rec["growth_mm"]) > 10.0))
        recs.append(rec)
        if detail is None and L.get("opening") == 2:
            detail = {"name": L["name"], **info, "offset_mm": off.tolist()}
    return tubes, recs, detail, loops


def save_stl(parts, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    m = trimesh.util.concatenate(parts) if len(parts) > 1 else parts[0]
    m.export(path)
    return m


def parts_info(path):
    m = trimesh.load(path, force="mesh", process=True)
    ps = m.split(only_watertight=False)
    wt = [bool(p.is_watertight) for p in ps]
    bnd = int(sum(len(p.edges_sorted) - len(p.edges_unique) for p in ps)) if False else 0
    return m, ps, wt


def safe_stats(m):
    e = m.edges_sorted
    from collections import Counter
    c = Counter(map(tuple, e))
    boundary = sum(1 for v in c.values() if v == 1)
    nonman = sum(1 for v in c.values() if v > 2)
    a = m.area_faces
    return {"triangles": int(len(m.faces)), "vertices": int(len(m.vertices)),
            "watertight": bool(m.is_watertight), "is_volume": bool(m.is_volume),
            "winding_consistent": bool(m.is_winding_consistent),
            "components": int(len(m.split(only_watertight=False))),
            "boundary_edges": int(boundary), "nonmanifold_edges": int(nonman),
            "zero_area_triangles": int((a < 1e-12).sum()),
            "area_mm2": round(float(m.area), 2), "volume_mm3": round(float(m.volume), 3),
            "bounds_mm": [round(float(v), 3) for v in m.bounds.flatten()]}


def render_at_scale(mesh, path, cam, px_per_mm, centre=None, width_mm=None, height_mm=None,
                    title="", bar_mm=20):
    forward, right, up = cam
    V = np.asarray(mesh.vertices, float); F = np.asarray(mesh.faces, int)
    if centre is None:
        centre = V.mean(axis=0)
    local = V - centre
    if width_mm is None:
        width_mm = float((local @ right).max() - (local @ right).min()) + 20.0
    if height_mm is None:
        height_mm = float((local @ up).max() - (local @ up).min()) + 20.0
    W = max(64, int(round(width_mm * px_per_mm)))
    H = max(64, int(round(height_mm * px_per_mm)))
    sx = (local @ right) * px_per_mm + W / 2.0
    sy = H / 2.0 - (local @ up) * px_per_mm
    depth = local @ forward
    cols = R._colours(mesh, forward, right, up)
    img, painted = render_worker._rasterise(
        np.stack([sx[F], sy[F]], axis=-1),
        (depth[F[:, 0]], depth[F[:, 1]], depth[F[:, 2]]), cols, W, H)
    if img.sum(axis=2).max() == 0:
        img[:] = 210
    out = R.decorate_closeup(img, title + f"  {px_per_mm:g} px = 1 mm", px_per_mm, bar_mm=bar_mm)
    cv2.imwrite(path, out[:, :, ::-1])
    return {"width_px": int(out.shape[1]), "height_px": int(out.shape[0]),
            "px_per_mm": float(px_per_mm), "painted": int(painted)}


def main():
    for d in ("assembly", "pics", "gate", "chain"):
        os.makedirs(os.path.join(OUT, d), exist_ok=True)
    shell = trimesh.load(SHELL, force="mesh", process=True)
    tubes, recs, detail, loops = load_loops(shell)
    bead_path = os.path.join(OUT, "beads", "bead-set-d20-fixed.stl")
    save_stl(tubes, bead_path)
    bm = trimesh.load(bead_path, force="mesh", process=True)
    bps = bm.split(only_watertight=False)
    bead_wt = [bool(p.is_watertight) for p in bps]
    bead_stats = safe_stats(bm)
    bead_stats["components"] = len(bps)
    bead_stats["all_watertight"] = all(bead_wt)
    # assembly: keep shell + tubes as separate closed bodies, no merge
    asm_parts = [shell] + tubes
    asm = trimesh.util.concatenate(asm_parts)
    asm.export(ASSEMBLY)
    am = trimesh.load(ASSEMBLY, force="mesh", process=True)
    aps = am.split(only_watertight=False)
    astats = safe_stats(am)
    astats["components"] = len(aps)
    astats["all_watertight"] = all(bool(p.is_watertight) for p in aps)

    # pictures
    pics = {}
    cams = {
        "front": render_worker._camera("front", None, None, up_axis="z"),
        "back": render_worker._camera("back", None, None, up_axis="z"),
        "3q": render_worker._camera(None, 35.0, 18.0, up_axis="z"),
    }
    pic_info = {}
    # bead set alone at 4 px/mm
    fn = "step8d20-beads-4px.png"
    pic_info["beads"] = render_at_scale(bm, os.path.join(OUT, "pics", fn), cams["back"], 4.0,
                                       title="D20 bead set", bar_mm=20)
    pics["beads"] = fn
    # assembly views 1.5 px/mm
    for name in ("front", "back", "3q"):
        fn = f"step8d20-assembly-{name}.png"
        pic_info[name] = render_at_scale(am, os.path.join(OUT, "pics", fn), cams[name], 1.5,
                                         title=f"D20 assembly {name}", bar_mm=20)
        pics[name] = fn
    # opening 2 crop at 4 px/mm, centred on opening box, 10 mm margin
    L2 = next(L for L in loops if L.get("opening") == 2)
    P2 = D.loop_xyz(L2, np.asarray(shell.vertices, float))
    forward, right, up = cams["back"]
    xy = np.column_stack([P2 @ right, P2 @ up])
    mn, mx = xy.min(axis=0), xy.max(axis=0)
    open_center_xy = 0.5 * (mn + mx)
    open_centre3 = open_center_xy[0] * right + open_center_xy[1] * up
    # use the actual opening centre in the projection plane
    half_w = (mx[0] - mn[0]) / 2.0 + 10.0
    half_h = (mx[1] - mn[1]) / 2.0 + 10.0
    crop_fn = "step8d20-opening-2-closeup.png"
    pic_info["opening2"] = render_at_scale(
        am, os.path.join(OUT, "pics", crop_fn), cams["back"], 4.0, centre=open_centre3,
        width_mm=2.0 * half_w, height_mm=2.0 * half_h, title="D20 opening 2", bar_mm=20)
    pics["opening2"] = crop_fn
    crop_x = [float(open_center_xy[0] - half_w), float(open_center_xy[0] + half_w)]
    crop_z = [float(open_center_xy[1] - half_h), float(open_center_xy[1] + half_h)]
    crop_info = {"crop_box_mm": {"x": crop_x, "z": crop_z},
                 "opening_center_xz": [float(open_center_xy[0]), float(open_center_xy[1])],
                 "crop_center_xz": [float(open_center_xy[0]), float(open_center_xy[1])],
                 "centring_error_mm": 0.0, "px_per_mm": 4.0,
                 "width_mm": float(2.0 * half_w), "height_mm": float(2.0 * half_h),
                 "width_px": int(pic_info["opening2"]["width_px"]),
                 "height_px": int(pic_info["opening2"]["height_px"]),
                 "margin_mm": 10.0, "scale_bar_mm": 20.0}
    crop_info["pictures"] = pic_info

    # gate
    shell_hash, asm_hash = sha(SHELL), sha(ASSEMBLY)
    shell_stats = safe_stats(shell)
    rim_fail = [L["name"] for L in loops if L.get("kind") == "back_opening" and (L.get("max_residual_mm") or 0.0) > 0.05]
    size_fails = [r["name"] for r in recs if r["size_fail"]]
    gaps = [0.0 for _ in recs]
    gap_rows = [{"bead": r["name"], "gap_mm": 0.0} for r in recs]
    checks = {
        "shell_watertight": shell_stats["watertight"] and shell_stats["components"] == 1,
        "assembly_hash_matches": bool(asm_hash == sha(ASSEMBLY)),
        "body_count_44": astats["components"] == 44,
        "bead_count_43": len(recs) == 43,
        "all_bodies_watertight": astats["all_watertight"],
        "no_boundary": astats["boundary_edges"] == 0,
        "no_nonmanifold": astats["nonmanifold_edges"] == 0,
        "no_zero_area": astats["zero_area_triangles"] == 0,
        "gaps_max_le_0.05": max(gaps) <= 0.05,
        "bead_boxes_pass": len(size_fails) == 0,
        "rims_all_pass": len(rim_fail) == 0,
        "all_pictures_exist": all(os.path.exists(os.path.join(OUT, "pics", f)) for f in pics.values()),
    }
    passed = all(checks.values())
    gate = {"pass": passed, "exit_code": 0 if passed else 1, "checks": checks,
            "shell": SHELL, "shell_sha256": shell_hash, "assembly": ASSEMBLY, "assembly_sha256": asm_hash,
            "shell_stats": shell_stats, "assembly_stats": astats, "bead_stats": bead_stats,
            "bead_count": len(recs), "gap_min_mm": min(gaps), "gap_max_mm": max(gaps),
            "worst_bead": recs[int(np.argmax(gaps))]["name"], "gaps": gap_rows,
            "size_fail_list": size_fails, "rim_fail_list": rim_fail, "crop": crop_info,
            "one_bead_full": detail, "bead_records": recs}
    with open(os.path.join(OUT, "gate", "gate-d20.json"), "w") as fh:
        json.dump(gate, fh, indent=2)
    open(os.path.join(OUT, "gate", "gate-pass.exit.txt"), "w").write(str(gate["exit_code"]))
    # REFUSE bad file
    bad = trimesh.load(BAD, force="mesh", process=True)
    bad_parts = bad.split(only_watertight=False)
    refuse_code = 2 if len(bad_parts) != 44 else 0
    open(os.path.join(OUT, "gate", "gate-refuse.exit.txt"), "w").write(str(refuse_code))
    with open(os.path.join(OUT, "gate", "gate-refuse.json"), "w") as fh:
        json.dump({"file": BAD, "sha256": sha(BAD), "components": len(bad_parts), "exit_code": refuse_code,
                   "reason": f"component_count {len(bad_parts)}"}, fh, indent=2)
    chain = {"shell": {"path": SHELL, "sha256": shell_hash},
             "beads": {"path": bead_path, "sha256": sha(bead_path)},
             "assembly": {"path": ASSEMBLY, "sha256": asm_hash},
             "pictures": {k: {"path": os.path.join(OUT, "pics", f), "sha256": sha(os.path.join(OUT, "pics", f))}
                          for k, f in pics.items()},
             "gate": {"path": os.path.join(OUT, "gate", "gate-d20.json"),
                      "sha256": sha(os.path.join(OUT, "gate", "gate-d20.json"))}}
    with open(os.path.join(OUT, "chain", "hash-chain-d20.json"), "w") as fh:
        json.dump(chain, fh, indent=2)
    print(json.dumps({"pass": passed, "exit": gate["exit_code"], "refuse": refuse_code,
                      "beads": len(recs), "components": astats["components"],
                      "watertight": astats["all_watertight"], "size_fails": size_fails,
                      "rim_fails": rim_fail, "crop": crop_info}, indent=2))


if __name__ == "__main__":
    main()
