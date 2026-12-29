#!/usr/bin/env python3
"""D68 fast incremental shoulder fix from D67 accepted STL.

Cut only the faulty shoulder/side-wing region from D67 (z <= 430 or 440),
replace it with the saved symmetric shoulder part, check both candidates in
parallel, render top views and overlays first, and report timings.
"""
from __future__ import annotations
import json, os, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import engine as E
import parts as P

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d68-fast")
os.makedirs(OUT, exist_ok=True)
D67 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d67/vest-moulded-d67.stl")


def box_man(zmax):
    lo = np.array([-240.0, -130.0, 0.0]); hi = np.array([240.0, 130.0, float(zmax)])
    b = trimesh.creation.box(extents=hi - lo); b.apply_translation((lo + hi) / 2)
    return E.to_man(b)


def build_one(args):
    mode, zmax, out_npz = args
    t0 = time.time()
    d67 = E.to_man(E.load_mesh(D67))
    part = E.to_man(P.build_symmetric_shoulder_part())
    box = box_man(zmax)
    # Edit the part, not the whole model: keep D67 outside region, replace inside region.
    res = (d67 - box) + (part ^ box)
    m = E.from_man(res)
    E.save_mesh_exact(m, out_npz)
    return {"candidate": mode, "region_z_max_mm": zmax, "out_npz": out_npz,
            "seconds": round(time.time() - t0, 2), "triangles": int(len(m.faces)),
            "manifold_status": str(res.status()), "genus_manifold": int(res.genus()),
            "cheap": E.cheap_check(m, mode)}


def blocky_region_picture(mesh, tag, out_dir):
    """D67 top view with the blocky left region box + measured plan outline highlighted."""
    import cv2
    pics = E.quick_top_picture(mesh, tag, out_dir)
    img = cv2.imread(pics["top_png"])
    # top image has 64 px header; frame x [-250,250], y [-150,150] at 2 px/mm
    ppm = E.PPM; X0, X1 = E.PARAMS["views"]["top_frame_x"]; Y0, Y1 = E.PARAMS["views"]["top_frame_y"]
    H_bar = 64
    def px(x, y):
        return int(round((x - X0) * ppm - 0.5)), H_bar + int(round((Y1 - y) * ppm - 0.5))
    # measured block plan bounds from measure_d68.py: x -211.38..-149.12, y 1.62..87.12
    x0, y0 = px(-211.38, 87.12); x1, y1 = px(-149.12, 1.62)
    cv2.rectangle(img, (x0, y0), (x1, y1), (40, 40, 255), 3)
    cv2.putText(img, "BLOCKY LEFT REGION", (10, y0 - 12), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (40, 40, 255), 2, cv2.LINE_AA)
    cv2.putText(img, "x -211..-149, y 1.6..87, mostly z300-400", (10, y1 + 24), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (40, 40, 255), 1, cv2.LINE_AA)
    out_png = os.path.join(out_dir, f"{tag}-blocky-region.png")
    cv2.imwrite(out_png, img)
    return {"blocky_region_png": out_png, "block_box_plan_mm": [-211.38, 1.62, -149.12, 87.12]}


def main():
    clk = E.Clock(OUT, log_name="clock-d68.log", timings_name="timings-d68.json")
    report = {"job": "D68 incremental shoulder fix", "base": os.path.relpath(D67, ROOT),
              "base_commit": "57595861", "steps": {}}

    def step_before():
        m = E.load_mesh(D67)
        chk = E.cheap_check(m, "D67 before")
        pics = E.quick_top_picture(m, "D68-BEFORE-D67", OUT)
        ref = E.reference_photo_overlay(m, "D68-BEFORE-D67", OUT)
        blk = blocky_region_picture(m, "D68-BEFORE-D67", OUT)
        res = {"cheap_check": chk, "top_png": pics["top_png"], "overlay_png": pics["overlay_png"],
               "reference_overlay": ref, "mirror": pics["mirror"], "blocky": blk}
        report["steps"]["before"] = res
        return res
    ok, before, _ = clk.step("before: D67 top view + mirror overlay + blocky region", step_before)
    if not ok:
        raise SystemExit("before failed")

    def step_candidates():
        tasks = [("A-small-patch-z430", 430, os.path.join(OUT, "candidate-A-z430.npz")),
                 ("B-full-patch-z440", 440, os.path.join(OUT, "candidate-B-z440.npz"))]
        t0 = time.time()
        with ProcessPoolExecutor(max_workers=2) as ex:
            rows = list(ex.map(build_one, tasks))
        report["steps"]["candidates"] = {"wall_seconds": round(time.time() - t0, 2), "rows": rows}
        return rows
    ok, cands, _ = clk.step("two candidates in parallel: cut D67 region + insert saved shoulder part", step_candidates)
    if not ok:
        raise SystemExit("candidates failed")

    def step_pics():
        out = {}
        for row in cands:
            tag = row["candidate"]
            m = E.load_mesh(row["out_npz"])
            pics = E.quick_top_picture(m, tag, OUT)
            ref = E.reference_photo_overlay(m, tag, OUT)
            out[tag] = {"top_png": pics["top_png"], "overlay_png": pics["overlay_png"],
                        "mirror": pics["mirror"], "reference_overlay": ref,
                        "cheap_check": row["cheap"], "npz": row["out_npz"]}
        report["steps"]["candidate_pictures"] = out
        return out
    ok, pics_res, _ = clk.step("candidates A/B: top views + mirror overlays + reference overlays", step_pics)
    if not ok:
        raise SystemExit("pics failed")

    def step_time():
        data = clk.save()
        txt = clk.table()
        open(os.path.join(OUT, "timings-d68.md"), "w").write(txt + "\n")
        report["timing"] = data
        report["timing_table_md"] = txt
        return data
    ok, _, _ = clk.step("timing table + slowest step", step_time)
    json.dump(report, open(os.path.join(OUT, "job-d68-report.json"), "w"), indent=2)
    print("\n" + clk.table())
    print("slowest:", clk.save()["slowest_step"])
    print("before mirror:", before["mirror"])
    for k, v in report["steps"]["candidate_pictures"].items():
        print(k, "mirror:", v["mirror"], "cheap:", {q: v["cheap_check"][q] for q in
              ("watertight", "components", "genus_euler", "zero_area_triangles", "bounds_min", "bounds_max")})


if __name__ == "__main__":
    main()
