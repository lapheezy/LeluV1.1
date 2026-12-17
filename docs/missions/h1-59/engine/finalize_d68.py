#!/usr/bin/env python3
"""Finalize D68: clean the judge-picked incremental candidate to STL and verify it."""
from __future__ import annotations
import hashlib, json, os, sys, time
from collections import defaultdict
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "docs/missions/h1-58/models"))
import engine as E
import build_d68 as B68
import build_d65 as B65

FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d68-fast")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d68")
STL = os.path.join(OUT, "vest-moulded-d68.stl")
LOOPS = os.path.join(OUT, "loops-d68.json")


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def main():
    t0 = time.time()
    jp = json.load(open(os.path.join(FAST, "judge-pick.json")))
    rep = json.load(open(os.path.join(FAST, "job-d68-report.json")))
    pick = jp["pick"]
    tag = "A-small-patch-z430" if pick == "A" else "B-full-patch-z440"
    npz = os.path.join(FAST, f"candidate-{pick}-{'z430' if pick == 'A' else 'z440'}.npz")
    m = E.load_mesh(npz)
    v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
    v2, f2, it1 = B68.collapse_cleanup(v, f, L=0.0005, Amin=1e-9)
    vr = np.round(v2, 4); uv, inv = np.unique(vr, axis=0, return_inverse=True); fw = inv[f2]
    dmap = defaultdict(list)
    for i, tri in enumerate(fw):
        dmap[tuple(sorted(int(x) for x in tri))].append(i)
    rem = set(); bad = 0
    for k, ids in dmap.items():
        if len(ids) > 1:
            if len(ids) == 2: rem.update(ids)
            else: bad += 1
    if bad:
        raise SystemExit(f"duplicate face groups >2: {bad}")
    keep = np.ones(len(fw), bool)
    if rem: keep[list(rem)] = False
    v3, f3, it2 = B68.collapse_cleanup(uv, fw[keep], L=0.0005, Amin=1e-9)
    m2 = trimesh.Trimesh(vertices=v3, faces=f3, process=False)
    m2.export(STL)
    raw = B65.raw_stl_stats(STL)
    saved = trimesh.load(STL, force="mesh", process=True)
    chk = E.cheap_check(saved, "D68 final STL")
    man = E.to_man(saved)
    stl_sha = sha(STL)
    # 30 accepted loops verified on final STL surface
    lj = json.load(open(LOOPS))
    loops = lj["loops"]
    pts = np.vstack([np.asarray(lp["vertices_xyz"], float) for lp in loops])
    cp, dist, _ = trimesh.proximity.closest_point(saved, pts)
    k = 0; max_gap = 0.0; ok_loops = 0; ok_front = 0; ok_back = 0
    for lp in loops:
        n = len(lp["vertices_xyz"]); mg = float(dist[k:k + n].max()); k += n
        max_gap = max(max_gap, mg)
        if mg <= 0.05:
            ok_loops += 1
            if lp["panel"] == "front": ok_front += 1
            else: ok_back += 1
    lj["d68_stl"] = os.path.relpath(STL, ROOT)
    lj["d68_stl_sha256"] = stl_sha
    lj["loops_unchanged_from"] = "docs/missions/h1-59/evidence/step8d65/loops-d65.json"
    lj["loops_max_gap_on_d68_final_stl_mm"] = round(max_gap, 6)
    lj["holes_ok_on_final_stl"] = ok_loops
    lj["holes_ok_front"] = ok_front
    lj["holes_ok_back"] = ok_back
    json.dump(lj, open(LOOPS, "w"), indent=2)
    before = rep["steps"]["before"]["mirror"]
    after = rep["steps"]["candidate_pictures"][tag]["mirror"]
    info = {
        "job": "D68 incremental shoulder fix from D67", "base_commit": "57595861",
        "engine_commit": "9d30e29a", "approval": "one owner instruction in this chat; no mid-job questions",
        "judge_pick": jp, "selected_candidate": tag, "candidate_npz": os.path.relpath(npz, ROOT),
        "final_stl": os.path.relpath(STL, ROOT), "final_stl_sha256": stl_sha,
        "final_stl_bytes": os.path.getsize(STL),
        "final_cheap_check": chk, "manifold_status": str(man.status()),
        "manifold_genus": int(man.genus()), "raw_stl_stats": raw,
        "cleanup": {"collapse1_iters": len(it1), "collapse2_iters": len(it2),
                    "faces_in": int(len(f)), "faces_out": int(len(f3)),
                    "duplicate_pairs_dropped": len(rem) // 2},
        "loops": {"count": len(loops), "ok": ok_loops, "front": ok_front, "back": ok_back,
                  "max_surface_gap_mm": round(max_gap, 6)},
        "mirror_before": before, "mirror_after": after,
        "top_view_first_pictures": {
            "before_top": rep["steps"]["before"]["top_png"],
            "before_mirror": rep["steps"]["before"]["overlay_png"],
            "before_blocky": rep["steps"]["before"]["blocky"]["blocky_region_png"],
            "before_reference_overlay": rep["steps"]["before"]["reference_overlay"]["reference_overlay_png"],
            "candidate_A_top": rep["steps"]["candidate_pictures"]["A-small-patch-z430"]["top_png"],
            "candidate_B_top": rep["steps"]["candidate_pictures"]["B-full-patch-z440"]["top_png"],
            "chosen_reference_overlay": rep["steps"]["candidate_pictures"][tag]["reference_overlay"]["reference_overlay_png"],
        },
        "timing": rep["timing"], "finalize_seconds": None,
    }
    info["finalize_seconds"] = round(time.time() - t0, 2)
    json.dump(info, open(os.path.join(OUT, "finalize-d68.json"), "w"), indent=2)
    # copy top-view-first pictures into official step8d68/pics too
    import shutil
    os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)
    for key, src in info["top_view_first_pictures"].items():
        if src and os.path.exists(os.path.join(ROOT, src)):
            shutil.copyfile(os.path.join(ROOT, src), os.path.join(OUT, "pics", "d68-" + key + ".png"))
    print("selected", tag, "sha", stl_sha, "bytes", info["final_stl_bytes"])
    print("cheap", {k: chk[k] for k in ("watertight", "components", "triangles", "boundary_edges", "edges_gt2", "zero_area_triangles", "genus_euler")})
    print("raw", {k: raw[k] for k in raw if "raw" in k})
    print("loops", info["loops"], "finalize sec", info["finalize_seconds"])


if __name__ == "__main__":
    main()
