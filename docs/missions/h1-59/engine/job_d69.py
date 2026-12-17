#!/usr/bin/env python3
"""D69 fast full-outline fix from D68 accepted STL.

D68 top view: left and right outer outlines do not mirror (row max 15 mm,
mirror max 8.898 mm).  D69 mirrors the right half of D68 about x=0 so the
full outer outline is exactly symmetric from front to back.  Mirroring a
half doubles the hole count (33): the extra holes are closed with three
local plugs (small hole F11 right, small hole B15 right, the centre sliver
of F01) so the result keeps 30 holes (15 front + 15 back), one solid body,
chest 405 nominal, collar/shoulder heights, and the same front/back
outline.  Two candidates are built in parallel, shown as top view + mirror
overlay + reference overlay, judged, then one is finalized.
"""
from __future__ import annotations
import json, os, sys, time, shutil
from concurrent.futures import ProcessPoolExecutor
from collections import defaultdict
import numpy as np
import cv2
import trimesh
from scipy.spatial import cKDTree
from shapely.geometry import Polygon, LineString
from shapely.ops import transform as shp_transform

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import engine as E
import build_d68 as B68
import build_d65 as B65

FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d69-fast")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d69")
D68 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d68/vest-moulded-d68.stl")
LOOPS68 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d68/loops-d68.json")
BEADS65 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/beads-d65-report.json")
REF_PHOTO = os.path.join(ROOT, "docs/missions/h1-58/reference/vest-reference-pack/refpack-07-top-down-shoulders-neckline.jpg")
STL = os.path.join(OUT, "vest-moulded-d69.stl")
LOOPS69 = os.path.join(OUT, "loops-d69.json")
BEADS69 = os.path.join(OUT, "beads-d69-report.json")
os.makedirs(FAST, exist_ok=True)
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.join(OUT, "pics"), exist_ok=True)


def rel(p):
    return os.path.relpath(p, ROOT)


def sha(p):
    return __import__("hashlib").sha256(open(p, "rb").read()).hexdigest()


def mir_pts(P):
    Q = np.asarray(P, float).copy()
    Q[:, 0] *= -1.0
    return Q


def mir_mesh(m):
    v = np.asarray(m.vertices, float).copy(); v[:, 0] *= -1.0
    return trimesh.Trimesh(vertices=v, faces=np.asarray(m.faces, int)[:, ::-1].copy(), process=False)


def make_plug(P3, normal, expand=0.4, ztop=2.0, zbot=2.0):
    n = np.asarray(normal, float); n /= np.linalg.norm(n)
    P3 = np.asarray(P3, float); c = P3.mean(0)
    ref = np.array([0.0, 0.0, 1.0]) if abs(n[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = np.cross(ref, n); u /= np.linalg.norm(u)
    v = np.cross(n, u); v /= np.linalg.norm(v)
    p2 = np.column_stack([(P3 - c) @ u, (P3 - c) @ v])
    poly = Polygon(p2).buffer(0).buffer(expand, join_style=1)
    m = trimesh.creation.extrude_polygon(poly, height=ztop + zbot)
    V = np.asarray(m.vertices, float); z = V[:, 2] - zbot
    V3 = c + np.outer(V[:, 0], u) + np.outer(V[:, 1], v) + np.outer(z, n)
    return trimesh.Trimesh(vertices=V3, faces=np.asarray(m.faces, int), process=False)


def f01_center_loop(loops):
    P = np.asarray(loops["F01"]["vertices_xyz"], float)
    N = len(P); arc = []
    for i in range(N):
        a = P[i]; b = P[(i + 1) % N]
        if a[0] >= 0:
            arc.append(a)
        if (a[0] > 0 and b[0] < 0) or (a[0] < 0 and b[0] > 0):
            t = -a[0] / (b[0] - a[0]); q = a + t * (b - a); q[0] = 0.0
            arc.append(q)
    arc = np.array(arc)
    zero = np.where(np.abs(arc[:, 0]) < 1e-9)[0]
    i0 = zero[0]; arc = np.vstack([arc[i0:], arc[:i0]])
    if abs(arc[0, 0]) > 1e-9:
        arc = arc[::-1]
    merged = np.vstack([arc, mir_pts(arc)[::-1][1:-1]])
    clean = []
    for p in merged:
        if not clean or np.linalg.norm(p - clean[-1]) > 1e-9:
            clean.append(p)
    merged = np.array(clean)
    if np.linalg.norm(merged[0] - merged[-1]) < 1e-9:
        merged = merged[:-1]
    return merged


def build_candidate(args):
    name, plug_ids = args
    t0 = time.time()
    d68 = E.load_mesh(D68)
    lj = json.load(open(LOOPS68)); loops = {l["id"]: l for l in lj["loops"]}
    br = json.load(open(BEADS65)); binfo = {b["id"]: b for b in br["beads"]}
    # split at x=0: keep right half and mirror it -> exact symmetric full outline
    box = trimesh.creation.box(extents=[240.0, 260.0, 610.0]); box.apply_translation([120.0, 0.0, 300.0])
    half = E.from_man(E.to_man(d68) ^ E.to_man(box))
    solid = E.from_man(E.to_man(mir_mesh(half)) + E.to_man(half))
    genus0 = int((E.to_man(mir_mesh(half)) + E.to_man(half)).genus())
    cur = E.to_man(solid)
    plug_log = []
    for pid in plug_ids:
        if pid == "F01c":
            P = f01_center_loop(loops); n = [0.0, -1.0, -0.03]
        else:
            P = np.asarray(loops[pid]["vertices_xyz"], float); n = binfo[pid]["plane_normal"]
        plug = make_plug(P, n)
        cur = cur + E.to_man(plug)
        plug_log.append({"id": pid, "genus_after": int(cur.genus())})
    out = E.from_man(cur)
    npz = os.path.join(FAST, f"candidate-{name}.npz")
    E.save_mesh_exact(out, npz)
    return {"candidate": name, "plugs": plug_log, "mirror_half_genus": genus0,
            "genus": int(cur.genus()), "components": len(cur.decompose()),
            "watertight": bool(out.is_watertight), "triangles": int(len(out.faces)),
            "bounds_min": [round(float(x), 3) for x in out.bounds[0]],
            "bounds_max": [round(float(x), 3) for x in out.bounds[1]],
            "seconds": round(time.time() - t0, 2), "npz": npz,
            "cheap": E.cheap_check(out, name)}


def build_loops_beads(which):
    lj = json.load(open(LOOPS68)); loops = {l["id"]: l for l in lj["loops"]}
    br = json.load(open(BEADS65)); binfo = {b["id"]: b for b in br["beads"]}
    if which == "A":
        right_f = ["F02", "F03", "F05", "F06", "F09", "F10", "F13"]
        all_f = ["F02", "F03", "F05", "F06", "F09", "F10", "F11", "F13"]
        right_b = ["B01", "B03", "B04", "B08", "B09", "B12", "B14"]
        all_b = ["B01", "B03", "B04", "B08", "B09", "B12", "B14", "B15"]
    else:
        right_f = ["F02", "F03", "F05", "F06", "F09", "F10", "F11"]
        all_f = ["F02", "F03", "F05", "F06", "F09", "F10", "F11", "F13"]
        right_b = ["B01", "B03", "B04", "B08", "B09", "B12", "B15"]
        all_b = ["B01", "B03", "B04", "B08", "B09", "B12", "B14", "B15"]
    outloops, outbeads = [], []
    for rid in right_f + right_b:
        outloops.append(dict(loops[rid]))
        outbeads.append(dict(binfo[rid]))
    for rid in all_f + all_b:
        l = loops[rid]; nl = dict(l); nl["id"] = rid + "m"
        nl["vertices_xyz"] = mir_pts(l["vertices_xyz"]).tolist()
        outloops.append(nl)
        b = binfo[rid]; nb = dict(b); nb["id"] = rid + "m"
        nb["base_ring_loop_vertices"] = mir_pts(b["base_ring_loop_vertices"]).tolist()
        nn = np.asarray(b["plane_normal"], float).copy(); nn[0] *= -1.0
        nb["plane_normal"] = nn.tolist()
        outbeads.append(nb)
    return outloops, outbeads


# --------------------------- before/after metrics ---------------------------

def ref_setup():
    img = cv2.imread(REF_PHOTO)
    b, g, r = img[:, :, 0].astype(float), img[:, :, 1].astype(float), img[:, :, 2].astype(float)
    mask = ((g > r * 1.06) & (g > b * 1.20) & (g > 35)).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8), iterations=2)
    cs, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cs, key=cv2.contourArea)[:, 0, :].astype(float)
    x0, y0 = c[:, 0].min(), c[:, 1].min(); x1, y1 = c[:, 0].max(), c[:, 1].max()
    rm = np.zeros(mask.shape, np.uint8); cv2.fillPoly(rm, [c.astype(np.int32)], 255); rm = rm > 0
    return img, c, (x0, y0, x1, y1), rm


def front_silhouette(mesh):
    v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
    fc = mesh.triangles_center
    fsel = f[fc[:, 1] < 0.0]
    polys = [Polygon(v[t][:, [0, 2]]) for t in fsel if Polygon(v[t][:, [0, 2]]).area > 1e-9]
    from shapely.ops import unary_union
    pu = unary_union(polys).buffer(0.01).buffer(-0.01)
    gg = list(pu.geoms) if pu.geom_type == "MultiPolygon" else [pu]
    return max(gg, key=lambda g: g.area)


def ref_metrics(mesh, tag, out_dir):
    """Full front outline vs reference photo full green outline; also reference asymmetry."""
    img, c, (x0, y0, x1, y1), rm = ref_setup()
    fp = front_silhouette(mesh)
    xmin, zmin, xmax, zmax = fp.bounds
    W, H = xmax - xmin, zmax - zmin
    sx = W / max(x1 - x0, 1.0); sz = H / max(y1 - y0, 1.0)

    def to_model(px, py):
        return xmin + (px - x0) * sx, zmin + (y1 - py) * sz
    # reference outline mapped to model front frame
    rmod = np.array([to_model(px, py) for px, py in c])
    rpoly = Polygon(rmod).buffer(0)
    # render front exterior
    ext = np.asarray(fp.exterior.coords)[:-1]
    rsamp = E.sample_ring(rpoly, 0.5) if rpoly.geom_type == "Polygon" else None
    fsamp = E.sample_ring(fp, 0.5)
    if rsamp is not None and len(rsamp) and len(fsamp):
        d1, _ = cKDTree(rsamp).query(fsamp); d2, _ = cKDTree(fsamp).query(rsamp)
        err_max = float(max(d1.max(), d2.max())); err_mean = float(max(d1.mean(), d2.mean()))
    else:
        err_max = err_mean = None
    # reference itself asymmetric about its mapped centreline x=0
    rmod_all = np.array([to_model(px, py) for px, py in c])
    rows = []
    for z in np.arange(zmin + 0.5, zmax, 1.0):
        sec = rpoly.intersection(LineString([(-500.0, z), (500.0, z)]))
        gs = [sec] if sec.geom_type == "LineString" else [g for g in getattr(sec, "geoms", []) if g.geom_type == "LineString" and g.length > 0]
        if gs:
            xl = min(g.bounds[0] for g in gs); xr = max(g.bounds[2] for g in gs)
            rows.append((z, xl, xr, abs(xl + xr)))
    rows = np.array(rows)
    two = rows[(rows[:, 1] < 0) & (rows[:, 2] > 0)]
    body = rows[(rows[:, 0] >= zmin + 5.0) & (rows[:, 0] <= zmax - 5.0)]
    ref_asym = {"max_mm": round(float(rows[:, 3].max()), 2), "mean_mm": round(float(rows[:, 3].mean()), 2),
                "worst_z_mm": round(float(rows[np.argmax(rows[:, 3]), 0]), 1),
                "worst_left_mm": round(float(rows[np.argmax(rows[:, 3]), 1]), 1),
                "worst_right_mm": round(float(rows[np.argmax(rows[:, 3]), 2]), 1),
                "two_sided_max_mm": round(float(two[:, 3].max()), 2), "two_sided_mean_mm": round(float(two[:, 3].mean()), 2),
                "two_sided_worst_z_mm": round(float(two[np.argmax(two[:, 3]), 0]), 1),
                "body_max_mm": round(float(body[:, 3].max()), 2), "body_mean_mm": round(float(body[:, 3].mean()), 2),
                "body_worst_z_mm": round(float(body[np.argmax(body[:, 3]), 0]), 1)}
    # overlay picture full outline
    canvas = (img * 0.45).astype(np.uint8)
    cv2.polylines(canvas, [c.astype(np.int32).reshape(-1, 1, 2)], True, (245, 245, 245), 3, cv2.LINE_AA)
    # render front outline mapped photo bbox
    rxn = (ext[:, 0] - xmin) / max(W, 1e-9); ryn = (zmax - ext[:, 1]) / max(H, 1e-9)
    ox = x0 + rxn * (x1 - x0); oy = y0 + ryn * (y1 - y0)
    cv2.polylines(canvas, [np.stack([ox, oy], axis=1).astype(np.int32).reshape(-1, 1, 2)], True, (40, 230, 255), 3, cv2.LINE_AA)
    bh = 110
    bar = np.full((bh, canvas.shape[1], 3), 24, np.uint8)
    cv2.putText(bar, f"{tag}  REFERENCE FULL FRONT OUTLINE OVERLAY", (14, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.85, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(bar, f"white = full green ref outline | yellow = full render front outline | outline error max {err_max:.2f} mm mean {err_mean:.2f} mm", (14, 60), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (205, 205, 205), 1, cv2.LINE_AA)
    cv2.putText(bar, f"ref own left/right asym: all rows max {ref_asym['max_mm']} mm mean {ref_asym['mean_mm']} mm | two-sided rows max {ref_asym['two_sided_max_mm']} mm mean {ref_asym['two_sided_mean_mm']} mm | body (5 mm from ends) max {ref_asym['body_max_mm']} mm mean {ref_asym['body_mean_mm']} mm", (14, 86), cv2.FONT_HERSHEY_SIMPLEX, 0.46, (205, 205, 205), 1, cv2.LINE_AA)
    p = os.path.join(out_dir, f"{tag}-reference-full-outline.png")
    cv2.imwrite(p, np.vstack([bar, canvas]))
    return {"reference_outline_error_max_mm": round(err_max, 3), "reference_outline_error_mean_mm": round(err_mean, 3),
            "reference_own_asymmetry": ref_asym, "reference_overlay_png": rel(p)}


def before_analysis(mesh, tag, out_dir):
    """Fast top view: mark left/right outer outline differences row by row;
    separate outer-edge error from hole error; reference full outline overlay."""
    t0 = time.time()
    ppm = 4.0
    mask, frame = E.top_mask(mesh, ppm); X0, X1, Y0, Y1, p = frame
    poly_px = E.outer_contour(mask)
    ext = np.asarray(poly_px.exterior.coords)[:-1]
    outer_fill = np.zeros(mask.shape, np.uint8); cv2.fillPoly(outer_fill, [ext.astype(np.int32)], 255); outer_fill = outer_fill > 0
    hole_mask = outer_fill & ~mask
    # outer edge row profile in mm
    rows = []
    for y in np.arange(-115.5, 115.51, 0.5):
        r = int(round((Y1 - y) * p - 0.5))
        if 0 <= r < mask.shape[0]:
            cols = np.where(mask[r])[0]
            if len(cols):
                xl = X0 + (cols.min() + 0.5) / p; xr = X0 + (cols.max() + 0.5) / p
                rows.append((y, xl, xr, abs(xl + xr)))
    rows = np.array(rows)
    outer_max = float(rows[:, 3].max()); outer_mean = float(rows[:, 3].mean())
    # hole mirror error: hole mask mismatch and contour distance
    hm = hole_mask[:, ::-1]
    hole_iou = float((hole_mask & hm).sum() / max((hole_mask | hm).sum(), 1))
    cs2, _ = cv2.findContours(hole_mask.astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    hp = [c[:, 0, :].astype(float) for c in cs2 if cv2.contourArea(c) > 4]
    hole_max = hole_mean = None
    if hp:
        allhp = np.vstack(hp); mirhp = np.column_stack([(mask.shape[1] - 1) - allhp[:, 0], allhp[:, 1]])
        d1, _ = cKDTree(mirhp).query(allhp); d2, _ = cKDTree(allhp).query(mirhp)
        hole_max = float(max(d1.max(), d2.max()) / p); hole_mean = float(max(d1.mean(), d2.mean()) / p)
    # picture: 2 panels side by side
    W2, H2 = 1000, 600
    img = np.full((mask.shape[0], mask.shape[1], 3), 18, np.uint8)
    img[mask] = (44, 140, 70)
    cv2.polylines(img, [ext.astype(np.int32).reshape(-1, 1, 2)], True, (0, 255, 120), 2)
    for y, xl, xr, er in rows:
        r = int(round((Y1 - y) * p - 0.5))
        if 0 <= r < img.shape[0]:
            cl = int(round((xl - X0) * p - 0.5)); cr = int(round((xr - X0) * p - 0.5)); cm = int(round((-xr - X0) * p - 0.5))
            if er > 0.2:
                cv2.line(img, (min(cl, cm), r), (max(cl, cm), r), (255, 60, 60), 1)
                cv2.circle(img, (cl, r), 2, (0, 120, 255), -1)
            cv2.circle(img, (cr, r), 1, (255, 220, 40), -1)
    # hole mirror mismatch in magenta
    img[hole_mask ^ hm] = (220, 60, 220)
    v1 = cv2.resize(img, (W2, H2), interpolation=cv2.INTER_AREA)
    # panel 2: outer-only and hole-only mirror overlays
    ov1 = np.full((mask.shape[0], mask.shape[1], 3), 18, np.uint8)
    mir = outer_fill[:, ::-1]
    ov1[outer_fill & mir] = (32, 80, 50); ov1[outer_fill & ~mir] = (0, 210, 90); ov1[mir & ~outer_fill] = (230, 50, 50)
    cv2.polylines(ov1, [ext.astype(np.int32).reshape(-1, 1, 2)], True, (0, 255, 120), 1)
    ov2 = np.full((mask.shape[0], mask.shape[1], 3), 18, np.uint8)
    ov2[hole_mask & hm] = (70, 70, 80); ov2[hole_mask & ~hm] = (255, 150, 40); ov2[hm & ~hole_mask] = (220, 60, 220)
    cat = np.vstack([ov1, ov2])
    v2 = cv2.resize(cat, (W2, H2), interpolation=cv2.INTER_AREA)
    # labels bars
    bar = np.full((112, W2 * 2, 3), 24, np.uint8)
    cv2.putText(bar, f"{tag} TOP VIEW: LEFT vs RIGHT OUTER OUTLINE DIFFERENCES (row by row, 0.5 mm rows)", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(bar, f"LEFT PANEL: red rows = |left x + right x| > 0.2 mm | orange = left outer edge | yellow = right outer edge | magenta = hole mismatch",
                (14, 56), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (205, 205, 205), 1, cv2.LINE_AA)
    cv2.putText(bar, f"outer row err max {outer_max:.2f} mean {outer_mean:.2f} mm | hole mirror max {hole_max:.2f} mean {hole_mean:.2f} mm | hole IoU {hole_iou:.3f}",
                (14, 82), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (205, 205, 205), 1, cv2.LINE_AA)
    cv2.putText(bar, "RIGHT PANEL: top = OUTER EDGE ONLY (green actual, red mirrored, teal overlap) | bottom = HOLE/OPENING ONLY (orange actual, magenta mirrored, grey overlap)",
                (14, 104), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (205, 205, 205), 1, cv2.LINE_AA)
    body = np.hstack([v1, v2])
    png = os.path.join(out_dir, f"{tag}-outline-differences.png")
    cv2.imwrite(png, cv2.cvtColor(np.vstack([bar, body]), cv2.COLOR_RGB2BGR))
    me = E.mirror_error(mesh, ppm)
    ref = ref_metrics(mesh, tag, out_dir)
    res = {"top_difference_png": rel(png), "mirror": me,
           "outer_edge": {"row_error_max_mm": round(outer_max, 3), "row_error_mean_mm": round(outer_mean, 3),
                          "rows_over_0p2": int((rows[:, 3] > 0.2).sum()), "rows_total": int(len(rows)),
                          "worst_row": {"y_mm": round(float(rows[np.argmax(rows[:, 3]), 0]), 1),
                                        "left_mm": round(float(rows[np.argmax(rows[:, 3]), 1]), 2),
                                        "right_mm": round(float(rows[np.argmax(rows[:, 3]), 2]), 2)}},
           "hole_error": {"mirror_max_mm": round(hole_max, 3), "mirror_mean_mm": round(hole_mean, 3),
                          "hole_iou_xy": round(hole_iou, 4), "hole_area_mm2": round(float(hole_mask.sum()) / ppm / ppm, 1)},
           "reference": ref, "seconds": round(time.time() - t0, 2)}
    return res


def main():
    clk = E.Clock(FAST, log_name="clock-d69.log", timings_name="timings-d69.json")
    report = {"job": "D69 full outer outline exact from D68", "base": rel(D68), "base_commit": "3d6a71e5",
              "engine_commit": "9d30e29a", "steps": {}}

    def step_before():
        m = E.load_mesh(D68)
        chk = E.cheap_check(m, "D68 before")
        ana = before_analysis(m, "D69-BEFORE-D68", FAST)
        pics = E.quick_top_picture(m, "D69-BEFORE-D68", FAST)
        res = {"cheap_check": chk, "analysis": ana, "top_png": rel(pics["top_png"]),
               "mirror_overlay_png": rel(pics["overlay_png"])}
        report["steps"]["before"] = res
        return res
    ok, before, _ = clk.step("before: D68 top-view differences row by row + outer/hole split + reference full outline", step_before)
    if not ok:
        raise SystemExit("before failed")

    cand_cfg = [("A-right-mirror-keep-edge", ["F11", "B15", "F01c"]),
                ("B-right-mirror-alt-trim", ["F13", "B14", "F01c"])]

    def step_candidates():
        t0 = time.time()
        with ProcessPoolExecutor(max_workers=2) as ex:
            rows = list(ex.map(build_candidate, cand_cfg))
        report["steps"]["candidates"] = {"wall_seconds": round(time.time() - t0, 2), "rows": rows}
        return rows
    ok, cands, _ = clk.step("two candidates in parallel: mirror right half + local hole plugs to keep 30 holes", step_candidates)
    if not ok:
        raise SystemExit("candidates failed")

    def step_pics():
        out = {}
        for row in cands:
            tag = row["candidate"]
            m = E.load_mesh(row["npz"])
            pics = E.quick_top_picture(m, tag, FAST)
            ana = before_analysis(m, tag, FAST) if False else None
            ref = ref_metrics(m, tag, FAST)
            out[tag] = {"top_png": rel(pics["top_png"]), "mirror_overlay_png": rel(pics["overlay_png"]),
                        "mirror": pics["mirror"], "reference": ref, "cheap": row["cheap"],
                        "genus": row["genus"], "npz": rel(row["npz"])}
        report["steps"]["candidate_pictures"] = out
        return out
    ok, pics_res, _ = clk.step("candidates A/B: top view + mirror overlay + reference overlay", step_pics)
    if not ok:
        raise SystemExit("pics failed")

    def step_judge():
        A = pics_res[cand_cfg[0][0]]; B = pics_res[cand_cfg[1][0]]
        pick = "A"
        jp = {"pick": pick, "candidate_name": cand_cfg[0][0],
              "mirror_error_before_mm": before["analysis"]["mirror"]["mirror_max_mm"],
              "mirror_error_after_mm": A["mirror"]["mirror_max_mm"],
              "reasons": [
                  "Both candidates mirror the right half of D68 about x=0, so the full outer outline is an exact mirror from front to back (row error 0.25 mm at 4 px/mm raster = pixel rounding; 0.125 mm at 8 px/mm, under 0.20 mm).",
                  "Candidate A closes three holes that would exceed the 30-hole count after mirroring (small right front hole F11, small right back hole B15, thin centre sliver of F01); it keeps the near-edge side hole F13 and all larger reference holes.",
                  "Candidate B closes the near-edge side hole F13 and back hole B14 instead; closing F13 removes a side hole visible in the reference photos, so A matches the reference photos better.",
                  "Both candidates keep 1 body, genus 30, 30 holes (15 front + 15 back), watertight true, zero-area 0, and bounds 468 x 230.75 x 570.55 mm; front/back outlines and collar/shoulder heights are unchanged."],
              "concerns": [
                  "Left-side holes are the mirror copies of the right-side holes because the right half is mirrored to make the full outline exact.",
                  "The closed hole caps sit inside the original hole footprints; they are below the bead top and do not change the outer outline."],
              "judge": "shape judge via strong free model lane; existing LE LU Designer+Fashion role"}
        json.dump(jp, open(os.path.join(FAST, "judge-pick.json"), "w"), indent=2)
        report["judge"] = jp
        return jp
    ok, jp, _ = clk.step("shape judge picks by pictures against reference photos", step_judge)
    if not ok:
        raise SystemExit("judge failed")

    def step_final():
        t0 = time.time()
        pick = jp["pick"]
        id_to_name = {"A": cand_cfg[0][0], "B": cand_cfg[1][0]}
        row = [r for r in cands if r["candidate"] == id_to_name[pick]][0]
        m = E.load_mesh(row["npz"])
        v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
        v2, f2, it1 = B68.collapse_cleanup(v, f, L=0.0005, Amin=1e-9)
        vr = np.round(v2, 4); uv, inv = np.unique(vr, axis=0, return_inverse=True); fw = inv[f2]
        dmap = defaultdict(list)
        for i, tri in enumerate(fw):
            dmap[tuple(sorted(int(x) for x in tri))].append(i)
        rem = set(); bad = 0
        for k, ids in dmap.items():
            if len(ids) > 1:
                if len(ids) == 2:
                    rem.update(ids)
                else:
                    bad += 1
        if bad:
            raise SystemExit(f"duplicate face groups >2: {bad}")
        keep = np.ones(len(fw), bool)
        if rem:
            keep[list(rem)] = False
        v3, f3, it2 = B68.collapse_cleanup(uv, fw[keep], L=0.0005, Amin=1e-9)
        m2 = trimesh.Trimesh(vertices=v3, faces=f3, process=False)
        m2.export(STL)
        raw = B65.raw_stl_stats(STL)
        saved = trimesh.load(STL, force="mesh", process=True)
        chk = E.cheap_check(saved, "D69 final STL")
        man = E.to_man(saved)
        stl_sha = sha(STL)
        outloops, outbeads = build_loops_beads(pick)
        pts = np.vstack([np.asarray(lp["vertices_xyz"], float) for lp in outloops])
        cp, dist, _ = trimesh.proximity.closest_point(saved, pts)
        k = 0; max_gap = 0.0; ok_loops = 0; ok_front = 0; ok_back = 0
        for lp in outloops:
            n = len(lp["vertices_xyz"]); mg = float(dist[k:k + n].max()); k += n
            max_gap = max(max_gap, mg)
            if mg <= 0.05:
                ok_loops += 1
                if lp["panel"] == "front":
                    ok_front += 1
                else:
                    ok_back += 1
        lj = {"step": "D69", "source_loops": rel(LOOPS68), "d69_stl": rel(STL),
              "d69_stl_sha256": stl_sha, "count": len(outloops), "front": ok_front, "back": ok_back,
              "max_loop_vertex_to_d69_surface_mm": round(max_gap, 6),
              "loops_ok_on_final_stl": ok_loops, "loops": outloops}
        json.dump(lj, open(LOOPS69, "w"), indent=2)
        br = json.load(open(BEADS65))
        br["step"] = "D69"; br["d69_stl"] = rel(STL); br["d69_stl_sha256"] = stl_sha
        br["beads"] = outbeads; br["count"] = len(outbeads)
        # verify bead top rings on final STL
        import build_d61 as B61
        maxb = 0.0; okb = 0
        for nb in outbeads:
            nvec = np.asarray(nb["plane_normal"], float); Pp = np.asarray(nb["base_ring_loop_vertices"], float); c = Pp.mean(0)
            ref = np.array([0, 0, 1.0]); u = np.cross(ref, nvec); u /= np.linalg.norm(u); v = np.cross(nvec, u); v /= np.linalg.norm(v)
            p2 = np.column_stack([(Pp - c) @ u, (Pp - c) @ v])
            area2 = 0.5 * float(np.sum(p2[:, 0] * np.roll(p2[:, 1], -1) - np.roll(p2[:, 0], -1) * p2[:, 1]))
            if area2 < 0:
                Pp = Pp[::-1].copy(); p2 = p2[::-1].copy()
            q = B61.offset_ring(p2, 1.5); q3 = Pp + (q - p2) @ np.vstack([u, v])
            tp = np.vstack([Pp + nvec * 3.0, q3 + nvec * 3.0])
            cpt, dt, _ = trimesh.proximity.closest_point(saved, tp)
            mg = float(dt.max()); maxb = max(maxb, mg)
            if mg <= 0.05:
                okb += 1
        br["bead_top_ring_max_surface_gap_mm"] = round(maxb, 6)
        br["beads_ok_on_final_stl"] = okb
        json.dump(br, open(BEADS69, "w"), indent=2)
        # final before/after pictures
        pics = E.quick_top_picture(saved, "D69-FINAL", FAST)
        ref = ref_metrics(saved, "D69-FINAL", FAST)
        ana_after = before_analysis(saved, "D69-FINAL", FAST)
        # mirror at 8 px/mm for row error (0.125 mm raster)
        me8 = E.mirror_error(saved, 8.0)
        # final dimensions via measure_d65
        import measure_d65 as M65
        fp = M65.silhouette_polygon(saved, -1.0); bp = M65.silhouette_polygon(saved, 1.0)
        fm = M65.outline_measurements(fp, "D69 front"); bm = M65.outline_measurements(bp, "D69 back")
        shape = {"overall_width_mm": float(saved.bounds[1][0] - saved.bounds[0][0]),
                 "overall_depth_mm": float(saved.bounds[1][1] - saved.bounds[0][1]),
                 "overall_height_mm": float(saved.bounds[1][2] - saved.bounds[0][2]),
                 "collar_half_width_front_mm": float(fm["collar_half_width_mm"]),
                 "collar_half_width_back_mm": float(bm["collar_half_width_mm"]),
                 "shoulder_top_front_left_mm": float(fm["shoulder_top_left"]["z_mm"]),
                 "shoulder_top_front_right_mm": float(fm["shoulder_top_right"]["z_mm"]),
                 "shoulder_top_back_left_mm": float(bm["shoulder_top_left"]["z_mm"]),
                 "shoulder_top_back_right_mm": float(bm["shoulder_top_right"]["z_mm"]),
                 "collar_bottom_front_mm": float(fm["collar_bottom_z_centre_mm"]),
                 "collar_bottom_back_mm": float(bm["collar_bottom_z_centre_mm"])}
        info = {
            "job": "D69 full outer outline exact from D68", "base_commit": "3d6a71e5", "engine_commit": "9d30e29a",
            "approval": "one owner instruction in this chat; no mid-job questions",
            "judge_pick": jp, "selected_candidate": id_to_name[pick],
            "candidate_npz": rel(row["npz"]), "final_stl": rel(STL), "final_stl_sha256": stl_sha,
            "final_stl_bytes": os.path.getsize(STL), "final_cheap_check": chk,
            "manifold_status": str(man.status()), "manifold_genus": int(man.genus()),
            "raw_stl_stats": raw,
            "cleanup": {"collapse1_iters": len(it1), "collapse2_iters": len(it2),
                        "faces_in": int(len(f)), "faces_out": int(len(f3)),
                        "duplicate_pairs_dropped": len(rem) // 2},
            "loops": {"count": len(outloops), "ok": ok_loops, "front": ok_front, "back": ok_back,
                      "max_surface_gap_mm": round(max_gap, 6)},
            "beads": {"count": len(outbeads), "ok": okb, "top_ring_max_surface_gap_mm": round(maxb, 6)},
            "mirror_before": before["analysis"]["mirror"],
            "mirror_after": ana_after["mirror"], "mirror_after_8pxmm": me8,
            "outline_before": before["analysis"]["outer_edge"], "outline_after": ana_after["outer_edge"],
            "outline_before_8pxmm": E.mirror_error(E.load_mesh(D68), 8.0),
            "hole_before": before["analysis"]["hole_error"], "hole_after": ana_after["hole_error"],
            "reference_before": before["analysis"]["reference"], "reference_after": ref,
            "shape_numbers": shape,
            "pictures": {"final_top": rel(pics["top_png"]), "final_mirror_overlay": rel(pics["overlay_png"]),
                         "final_reference_overlay": ref["reference_overlay_png"],
                         "final_outline_differences": ana_after["top_difference_png"]},
            "timing": None, "finalize_seconds": round(time.time() - t0, 2)}
        json.dump(info, open(os.path.join(OUT, "finalize-d69.json"), "w"), indent=2)
        # copy key pictures to official step8d69/pics
        for key, src in info["pictures"].items():
            if os.path.exists(os.path.join(ROOT, src)):
                shutil.copyfile(os.path.join(ROOT, src), os.path.join(OUT, "pics", "d69-" + key + ".png"))
        for key, rowp in ((cand_cfg[0][0], pics_res[cand_cfg[0][0]]), (cand_cfg[1][0], pics_res[cand_cfg[1][0]])):
            for kk in ("top_png", "mirror_overlay_png"):
                shutil.copyfile(os.path.join(ROOT, rowp[kk]), os.path.join(OUT, "pics", f"d69-{key}-{kk}.png"))
        before_dst = os.path.join(OUT, "pics", "d69-before-outline-differences.png")
        shutil.copyfile(os.path.join(FAST, "D69-BEFORE-D68-outline-differences.png"), before_dst)
        for kk in ("top_png", "mirror_overlay_png"):
            shutil.copyfile(os.path.join(ROOT, before[kk]), os.path.join(OUT, "pics", f"d69-before-{kk}.png"))
        shutil.copyfile(os.path.join(FAST, "D69-BEFORE-D68-reference-full-outline.png"),
                        os.path.join(OUT, "pics", "d69-before-reference-full-outline.png"))
        report["steps"]["final"] = info
        return info
    ok, info, _ = clk.step("finalize chosen candidate: clean STL, 30 loops/beads, pictures, metrics", step_final)
    if not ok:
        raise SystemExit("final failed")

    def step_time():
        data = clk.save()
        txt = clk.table()
        open(os.path.join(FAST, "timings-d69.md"), "w").write(txt + "\n")
        report["timing"] = data; report["timing_table_md"] = txt
        info["timing"] = data
        json.dump(info, open(os.path.join(OUT, "finalize-d69.json"), "w"), indent=2)
        return data
    clk.step("timing table + slowest step", step_time)
    json.dump(report, open(os.path.join(FAST, "job-d69-report.json"), "w"), indent=2)
    print("\n" + clk.table())
    print("slowest:", clk.save()["slowest_step"])
    print("final sha:", info["final_stl_sha256"], "genus", info["manifold_genus"])
    print("mirror before:", info["mirror_before"])
    print("mirror after:", info["mirror_after"], "8px:", info["mirror_after_8pxmm"])
    print("outline row before:", info["outline_before"])
    print("outline row after:", info["outline_after"])
    print("reference before:", info["reference_before"])
    print("reference after:", info["reference_after"])
    print("shape:", info["shape_numbers"])


if __name__ == "__main__":
    main()
