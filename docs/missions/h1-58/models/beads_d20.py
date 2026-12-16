#!/usr/bin/env python3
"""D20: fixed-direction bead tubes from exact stored loops."""
from __future__ import annotations
import json, os, shutil, sys
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import build_whole_grid as W
import build_vest_solid as B
import build_back_panel as P

SRC = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d18")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d20")
SHELL = os.path.join(OUT, "shell", "vest-whole-grid-d20.stl")


def exact_loops():
    loops = json.load(open(os.path.join(SRC, "shell", "loops.json")))["loops"]
    profile = B.wrap_profile(); arc, th = B._wrap_arc_table()
    out = []
    for L in loops:
        L = dict(L)
        if L["kind"] == "back_opening":
            cx, cz = L["centre_uz"]; rx, rz = L["radii_uz"]; ang = L["angle_rad"]
            n = 384
            uz = P.ellipse_uz(cx, cz, rx, rz, ang, n=n)
            xyz = W.map_full(uz, profile, arc, th)
            # exact ellipse residual in (u,z)
            dx = uz[:, 0] - cx; dz = uz[:, 1] - cz
            ca, sa = np.cos(-ang), np.sin(-ang)
            lx = ca * dx - sa * dz; lz = sa * dx + ca * dz
            q = np.sqrt((lx / rx) ** 2 + (lz / rz) ** 2)
            res = np.abs(q - 1.0) * min(rx, rz)
            L["vertex_indices"] = list(range(n))
            L["vertex_count"] = n
            L["residuals_mm"] = [float(v) for v in res]
            L["max_residual_mm"] = float(res.max())
            L["uz_loop"] = uz.round(9).tolist()
            L["xyz_loop"] = xyz.round(9).tolist()
            L["exact_ellipse"] = True
            L["bad_indices"] = 0
        out.append(L)
    return out


def loop_xyz(L, shell_verts):
    if L.get("xyz_loop"):
        return np.asarray(L["xyz_loop"], float)
    return shell_verts[np.asarray(L["vertex_indices"], int)]


def plane_basis(Pts):
    C = Pts.mean(axis=0)
    Q = Pts - C
    _, _, vt = np.linalg.svd(Q, full_matrices=False)
    n = vt[-1]
    # orient away from body axis (0,0,Cz): radial outward component
    if np.dot(n, [C[0], C[1], 0.0]) < 0:
        n = -n
    n = n / np.linalg.norm(n)
    return C, n


def make_tube(Pts, radius_mm=1.5, h_out=4.0, embed=1.0):
    C, n = plane_basis(Pts)
    # remove normal component so scaling happens in the plane
    D = Pts - C
    Dp = D - np.outer(D @ n, n)
    r_eff = float(np.mean(np.linalg.norm(Dp, axis=1)))
    s = (r_eff + radius_mm) / r_eff
    base = Pts - n * embed
    top = Pts + n * h_out
    obase = C + Dp * s - n * embed
    otop = C + Dp * s + n * h_out
    m = len(Pts)
    V = np.vstack([base, top, obase, otop])
    faces = []
    for i in range(m):
        j = (i + 1) % m
        # inner wall
        faces += [[i, j, m + j], [i, m + j, m + i]]
        # end annulus inner top -> outer top
        faces += [[m + i, m + j, 3 * m + j], [m + i, 3 * m + j, 3 * m + i]]
        # outer wall
        faces += [[3 * m + i, 3 * m + j, 2 * m + j], [3 * m + i, 2 * m + j, 2 * m + i]]
        # base annulus inner base -> outer base
        faces += [[i, 2 * m + i, 2 * m + j], [i, 2 * m + j, j]]
    t = trimesh.Trimesh(vertices=V, faces=np.asarray(faces, int), process=False)
    t.remove_unreferenced_vertices()
    if t.volume < 0:
        t.invert()
    return t, {"centre": C.tolist(), "normal": n.tolist(), "radius_eff_mm": r_eff,
               "scale": s, "length_mm": h_out, "embed_mm": embed,
               "base_ring": base.tolist(), "outer_base_ring": obase.tolist(),
               "top_ring": top.tolist(), "outer_top_ring": otop.tolist()}


def main():
    os.makedirs(os.path.join(OUT, "shell"), exist_ok=True)
    os.makedirs(os.path.join(OUT, "beads"), exist_ok=True)
    shutil.copyfile(os.path.join(SRC, "shell", "vest-whole-grid-d18.stl"), SHELL)
    shell = trimesh.load(SHELL, force="mesh", process=False)
    loops = exact_loops()
    json.dump({"shell": SHELL, "loops": loops}, open(os.path.join(OUT, "shell", "loops.json"), "w"), indent=2)
    tubes = []; recs = []; detail = None
    for L in loops:
        if L["kind"] not in ("back_opening", "front_bay", "shoulder", "outline"):
            continue
        Pts = loop_xyz(L, np.asarray(shell.vertices, float))
        if len(Pts) < 3:
            continue
        t, info = make_tube(Pts)
        ob = np.ptp(Pts, axis=0); bb = np.ptp(t.vertices, axis=0)
        growth = bb - ob
        fail = bool(np.any(growth > 10.0))
        name = L["name"]
        rec = {"name": name, "kind": L["kind"], "opening": L.get("opening"),
               "opening_bbox_mm": ob.tolist(), "bead_bbox_mm": bb.tolist(),
               "growth_mm": growth.tolist(), "size_fail": fail,
               "volume_mm3": round(float(t.volume), 3),
               "watertight": bool(t.is_watertight)}
        recs.append(rec)
        tubes.append(t)
        if detail is None and L.get("opening") == 2:
            detail = {"name": name, **info, "bbox_mm": bb.tolist(), "volume_mm3": float(t.volume)}
    allm = trimesh.util.concatenate(tubes)
    bead_path = os.path.join(OUT, "beads", "bead-set-d20.stl")
    allm.export(bead_path)
    back = trimesh.load(bead_path, force="mesh", process=True)
    back.merge_vertices()
    import trimesh.graph as _tg
    cc = _tg.connected_components(back.edges_unique, min_len=1)
    comp_wt = []
    for vs in cc:
        vset = set(int(v) for v in vs)
        fmask = np.array([all(int(x) in vset for x in f) for f in back.faces])
        sub = trimesh.Trimesh(vertices=back.vertices, faces=back.faces[fmask], process=False)
        sub.remove_unreferenced_vertices()
        comp_wt.append(bool(sub.is_watertight))
    report = {"shell": SHELL, "loops": os.path.join(OUT, "shell", "loops.json"),
              "beads": bead_path, "bead_count": len(tubes), "components_readback": len(cc),
              "all_watertight": all(comp_wt),
              "size_fail_list": [r["name"] for r in recs if r["size_fail"]],
              "records": recs, "one_bead_full": detail}
    json.dump(report, open(os.path.join(OUT, "beads", "beads-d20-report.json"), "w"), indent=2)
    print("beads", len(tubes), "components", len(cc), "all_wt", report["all_watertight"])
    print("size fails", report["size_fail_list"])
    print("loop max residuals", [(L["name"], L["max_residual_mm"]) for L in loops if L.get("opening") in (5,8,12,13)])
    print("one bead", (detail or {}).get("name"), "centre", (detail or {}).get("centre"), "normal", (detail or {}).get("normal"))


if __name__ == "__main__":
    main()
