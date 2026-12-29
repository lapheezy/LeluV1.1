#!/usr/bin/env python3
"""One proof run of the H1-59 fast CAD loop on D67 STL.

Shows: visible clock, quick low-res top view, mirror overlay, reference-photo
outline overlay, mirror error number, two candidates built in parallel,
cheap geometry checks before pictures, and the timing table.
"""
from __future__ import annotations
import json, os, sys, time
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import trimesh
import engine as E
import parts as P

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/engine-proof")
os.makedirs(OUT, exist_ok=True)


def _candidate_worker(args):
    base, mode, out = args
    return E.build_candidate(base, mode, out)


def main():
    clk = E.Clock(OUT)
    base_stl = os.path.join(ROOT, E.PARAMS["inputs"]["last_accepted_stl"])
    report = {"proof": "H1-59 fast loop", "base_stl": os.path.relpath(base_stl, ROOT),
              "rules": E.PARAMS["rules"], "owners": E.PARAMS["owners"], "steps": {}}

    # 1. parameters + parts library (shoulder, collar, six rings)
    def step_params():
        parts_dir = os.path.join(HERE, "parts")
        if not all(os.path.exists(os.path.join(parts_dir, n)) for n in
                   ("six_rings.json", "shoulder_d67.json", "collar_d67.json")):
            P.save_parts_from_sources()
        rings = P.build_six_rings()
        sh = P.build_shoulder_outline("top")
        co = P.build_collar()
        res = {"ring_count": len(rings), "rings_watertight": all(r["properties"]["watertight"] for r in rings),
               "shoulder_outline_points": len(sh.exterior.coords) - 1,
               "collar_half_width_front_mm": co["collar_half_width_front_mm"],
               "collar_half_width_back_mm": co["collar_half_width_back_mm"]}
        report["steps"]["parts"] = res
        return res
    ok, _, _ = clk.step("parameters + parts library", step_params)
    if not ok:
        raise SystemExit("parts step failed")

    # 2. quick top view + mirror overlay + photo overlay + mirror error on D67 BEFORE
    def step_before():
        m = trimesh.load(base_stl, force="mesh", process=True)
        chk = E.cheap_check(m, "D67 before")
        pics = E.quick_top_picture(m, "before-D67", OUT)
        ref = E.reference_photo_overlay(m, "before-D67", OUT)
        res = {"cheap_check": chk, "top_png": os.path.relpath(pics["top_png"], ROOT),
               "overlay_png": os.path.relpath(pics["overlay_png"], ROOT),
               "mirror": pics["mirror"], "reference_overlay": ref}
        report["steps"]["before_top"] = res
        return res
    ok, before, _ = clk.step("before: top view + mirror overlay + photo overlay + cheap check", step_before)
    if not ok:
        raise SystemExit("before step failed")

    # 3. two candidates in parallel: incremental region patch of D67
    def step_candidates():
        tasks = [(base_stl, "trim", os.path.join(OUT, "candidate-A-trim.npz")),
                 (base_stl, "envelope", os.path.join(OUT, "candidate-B-envelope.npz"))]
        t0 = time.time()
        with ProcessPoolExecutor(max_workers=2) as ex:
            res = list(ex.map(_candidate_worker, tasks))
        for r in res:
            r["out_stl"] = os.path.relpath(r["out_stl"], ROOT)
            r["cheap_check"] = E.cheap_check(os.path.join(ROOT, r["out_stl"]), r["mode"])
        report["steps"]["candidates"] = {"wall_seconds": round(time.time() - t0, 2), "candidates": res}
        return res
    ok, cands, _ = clk.step("two candidates in parallel: cut region + replace patch", step_candidates)
    if not ok:
        raise SystemExit("candidate step failed")

    # 4. quick top view + overlay + photo overlay for both candidates
    def step_candidate_pics():
        out = {}
        for tag, row in (("A-trim", cands[0]), ("B-envelope", cands[1])):
            m = E.load_mesh(os.path.join(ROOT, row["out_stl"]))
            pics = E.quick_top_picture(m, f"candidate-{tag}", OUT)
            ref = E.reference_photo_overlay(m, f"candidate-{tag}", OUT)
            out[tag] = {"top_png": os.path.relpath(pics["top_png"], ROOT),
                        "overlay_png": os.path.relpath(pics["overlay_png"], ROOT),
                        "mirror": pics["mirror"], "reference_overlay": ref,
                        "cheap_check": E.cheap_check(m, tag)}
        report["steps"]["candidate_pictures"] = out
        return out
    ok, pics_res, _ = clk.step("candidate A/B: quick top views + overlays + cheap checks", step_candidate_pics)
    if not ok:
        raise SystemExit("candidate picture step failed")

    # 5. timing table
    def step_timing():
        data = clk.save()
        txt = clk.table()
        open(os.path.join(OUT, "timings.md"), "w").write(txt + "\n")
        report["timing"] = data
        report["timing_table_md"] = txt
        return data
    clk.step("timing table + slowest step report", step_timing)
    json.dump(report, open(os.path.join(OUT, "proof-report.json"), "w"), indent=2)
    print("\n" + clk.table())
    print("slowest:", clk.save()["slowest_step"])
    print("proof report:", os.path.join(OUT, "proof-report.json"))


if __name__ == "__main__":
    main()
