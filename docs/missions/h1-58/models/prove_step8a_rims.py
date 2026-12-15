#!/usr/bin/env python3
"""H1.59 Piece A2: measure the step 8a rims with the teeth-detector rule and render 1:1 close-ups.

Same detector rule as engineering/workers/mesh_worker.py op_ragged_edge:
  - fit a smooth curve (ellipse for a hole rim; the accepted smooth outline for
    the hem and shoulder edges),
  - residual = measured rim minus fit,
  - max deviation = max abs(residual),
  - max step = max abs difference between neighbouring samples along the rim,
  - reversal = direction change of residual steps larger than 0.15/4 = 0.0375 mm.

For back-opening rims and shoulder-hole rims the measured rim is the set of
actual mesh edges where the hole wall (normal Y ~ 0) meets the outer back skin.
The existing op_ragged_edge projects the whole solid and cannot see internal
hole rims, so this script applies the same fit / residual / reversal rule to
the real rim edges of the exported solid.
"""

from __future__ import annotations

import json
import os
import sys

import cv2
import numpy as np
import trimesh
from scipy.optimize import least_squares
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.abspath(os.path.join(HERE, "..", "..", "..", "..", "engineering", "workers")))
import build_vest_solid as B  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
STL = os.path.join(ROOT, ".lelu-engineering/projects/h1-58-vest/exports/vest-step8a-wrapped-back.stl")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8a2")
SIGNIFICANT = 0.15
STEP_SIG = SIGNIFICANT / 4.0


def dense_poly(poly: np.ndarray, n: int = 30) -> np.ndarray:
    poly = np.asarray(poly)
    pts = []
    for a, b in zip(poly, np.roll(poly, -1, axis=0)):
        t = np.linspace(0.0, 1.0, n, endpoint=False)[:, None]
        pts.append(a + (b - a) * t)
    return np.vstack(pts)


def fit_ellipse_residual(pts_xz: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    ctr = pts_xz.mean(0)
    rad = np.linalg.norm(pts_xz - ctr, axis=1)
    x0 = [ctr[0], ctr[1], max(rad) * 0.9, max(min(rad), 1.0) * 0.9, 0.0]

    def sres(par):
        cx, cz, a, b, th = par
        dx = pts_xz[:, 0] - cx
        dz = pts_xz[:, 1] - cz
        rr = np.hypot(dx, dz)
        ph = np.arctan2(dz, dx)
        ang = ph - th
        re = a * b / np.sqrt((b * np.cos(ang)) ** 2 + (a * np.sin(ang)) ** 2)
        return rr - re

    sol = least_squares(sres, x0, method="lm", max_nfev=2000)
    resid = sres(sol.x)
    cx, cz, a, b, th = sol.x
    phi = np.arctan2(pts_xz[:, 1] - cz, pts_xz[:, 0] - cx)
    return resid, phi, np.array([cx, cz, abs(a), abs(b), th])


def detector_stats(order_key: np.ndarray, residual: np.ndarray) -> dict:
    """Order by rim parameter, average duplicate parameter values, then detect teeth."""
    key = np.asarray(order_key, float)
    res = np.asarray(residual, float)
    uniq, inv = np.unique(np.round(key, 6), return_inverse=True)
    if len(uniq) >= 4:
        cnt = np.bincount(inv)
        merged = np.bincount(inv, weights=res) / cnt
    else:
        merged = res[np.argsort(key)]
    steps = np.diff(merged)
    reversals = 0
    direction = 0
    for step in steps:
        if abs(step) < STEP_SIG:
            continue
        sign = 1 if step > 0 else -1
        if direction and sign != direction:
            reversals += 1
        direction = sign
    return {
        "samples": int(len(merged)),
        "max_deviation_mm": round(float(np.max(np.abs(merged))), 4),
        "rms_deviation_mm": round(float(np.sqrt(np.mean(merged**2))), 4),
        "max_step_mm": round(float(np.max(np.abs(steps))) if len(steps) else 0.0, 4),
        "reversals": int(reversals),
    }


def render_view(mesh: trimesh.Trimesh, view, mm_per_px: float = 1.0):
    """Orthographic flat-shaded render of the whole solid; returns image and projection."""
    import render_worker

    forward, right, up = view
    vertices = np.asarray(mesh.vertices, dtype=np.float64)
    faces = np.asarray(mesh.faces, dtype=np.int64)
    centre = vertices.mean(axis=0)
    local = vertices - centre
    px = local @ right / mm_per_px
    py = local @ up / mm_per_px
    depth = local @ forward
    width = int(np.ceil(px.max() - px.min())) + 92
    height = int(np.ceil(py.max() - py.min())) + 92
    sx = px + 46.0 - px.min()
    sy = 46.0 + py.max() - py
    fn = np.asarray(mesh.face_normals, dtype=np.float64)
    light = -forward + 0.35 * up + 0.25 * right
    light = light / np.linalg.norm(light)
    shade = np.abs(fn @ light)
    intensity = 0.25 + 0.75 * shade
    colours = np.clip(intensity[:, None] * np.array([182.0, 186.0, 194.0])[None, :], 0, 255).astype(np.uint8)
    triangles = np.stack([sx[faces], sy[faces]], axis=-1)
    image, painted = render_worker._rasterise(
        triangles,
        (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]),
        colours,
        width,
        height,
    )
    return image, {
        "sx": sx[vertices.shape[0] - len(vertices):] if False else None,
        "px": lambda p: (float((p - centre) @ right / mm_per_px + 46.0 - px.min()),
                         float(46.0 + py.max() - float((p - centre) @ up / mm_per_px))),
        "painted": painted,
    }


def closeup(image: np.ndarray, project, pts3d: np.ndarray, pad: int, title: str,
            bar_mm: int = 20) -> np.ndarray:
    """Crop around pts3d at 1 px = 1 mm, add a 20 mm scale bar and a caption."""
    xy = np.array([project(p) for p in pts3d])
    x0 = max(int(np.floor(xy[:, 0].min())) - pad, 0)
    x1 = min(int(np.ceil(xy[:, 0].max())) + pad, image.shape[1] - 1)
    y0 = max(int(np.floor(xy[:, 1].min())) - pad, 0)
    y1 = min(int(np.ceil(xy[:, 1].max())) + pad, image.shape[0] - 1)
    crop = image[y0:y1 + 1, x0:x1 + 1].copy()
    h, w = crop.shape[:2]
    label = f"{bar_mm} mm  (1 px = 1 mm)"
    (tw, _th), _ = cv2.getTextSize(title, cv2.FONT_HERSHEY_SIMPLEX, 0.48, 1)
    (bw, _bh), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.42, 1)
    canvas_w = max(w, tw + 24, bar_mm + bw + 40)
    banner = np.full((30, canvas_w, 3), 28, dtype=np.uint8)
    cv2.putText(banner, title, (8, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.48, (230, 230, 230), 1, cv2.LINE_AA)
    body = np.full((h, canvas_w, 3), 28, dtype=np.uint8)
    body[:, :w] = crop
    bar = np.full((34, canvas_w, 3), 28, dtype=np.uint8)
    bx0, by0 = 14, 20
    cv2.line(bar, (bx0, by0), (bx0 + bar_mm, by0), (255, 255, 255), 2)
    for k in range(0, bar_mm + 1, bar_mm // 4 or 1):
        cv2.line(bar, (bx0 + k, by0 - 6), (bx0 + k, by0 + 3), (255, 255, 255), 1)
    cv2.putText(bar, label, (bx0 + bar_mm + 10, by0 + 2),
                cv2.FONT_HERSHEY_SIMPLEX, 0.42, (235, 235, 235), 1, cv2.LINE_AA)
    return np.vstack([banner, body, bar])


def main() -> int:
    os.makedirs(OUT, exist_ok=True)
    mesh = trimesh.load(STL, force="mesh")
    V = mesh.vertices
    N = mesh.face_normals
    C = mesh.triangles_center
    ang = mesh.face_adjacency_angles
    E = mesh.face_adjacency_edges
    F = mesh.face_adjacency
    profile = B.wrap_profile()
    B.CUT_POLYS["back"].clear()
    B.back_cutters_wrapped(profile, 120.0)
    outline = B.outline_mm(B.M_POLY)
    B.CUT_POLYS["shoulder"].clear()
    B.shoulder_holes(120.0, outline)
    back_polys = [np.asarray(p) for p in B.CUT_POLYS["back"]]
    sh_polys = [np.asarray(p) for p in B.CUT_POLYS["shoulder"]]

    ny = N[:, 1]
    is_wall = np.abs(ny) < 0.02
    is_outer_back = ny > 0.02
    sharp = (is_wall[F[:, 0]] & is_outer_back[F[:, 1]] | is_wall[F[:, 1]] & is_outer_back[F[:, 0]]) & (ang > 0.5)
    mid = (V[E[:, 0]] + V[E[:, 1]]) / 2.0
    sharp &= mid[:, 1] > 2.0
    idx = np.where(sharp)[0]
    midxz = mid[idx][:, [0, 2]]
    all_polys = [("back", i, p) for i, p in enumerate(back_polys)] + [("sh", i, p) for i, p in enumerate(sh_polys)]
    trees = [cKDTree(dense_poly(p)) for _, _, p in all_polys]
    D = np.stack([t.query(midxz)[0] for t in trees], axis=1)
    assign = np.argmin(D, axis=1)
    mind = D[np.arange(len(idx)), assign]
    keep = mind < 5.0
    idx = idx[keep]
    assign = assign[keep]

    back_rows = []
    sh_rows = []
    back_rim_vertices = {}
    for ci, (kind, oi, poly) in enumerate(all_polys):
        edges = idx[assign == ci]
        verts = np.unique(E[edges].ravel())
        if len(verts) < 20:
            continue
        pts = V[verts]
        resid, phi, pars = fit_ellipse_residual(pts[:, [0, 2]])
        stats = detector_stats(phi, resid)
        row = {
            "index": oi + 1,
            "edges": int(len(edges)),
            "vertices": int(len(verts)),
            "max_deviation_mm": stats["max_deviation_mm"],
            "rms_deviation_mm": stats["rms_deviation_mm"],
            "max_step_mm": stats["max_step_mm"],
            "reversals": stats["reversals"],
        }
        if kind == "back":
            row["centre_xz_mm"] = [round(float(pts[:, 0].mean()), 2), round(float(pts[:, 2].mean()), 2)]
            row["rim_bbox_mm"] = [round(float(x), 2) for x in (*pts.min(0), *pts.max(0))]
            back_rows.append(row)
            back_rim_vertices[oi] = verts
        else:
            sh_rows.append(row)

    # Outline rims (hem and shoulder edges) against the accepted smooth outline.
    d_face, _ = cKDTree(outline).query(C[:, [0, 2]])
    xc, rx, rz = B.wrap_section(profile, C[:, 2])
    s = (C[:, 0] - xc) / rx
    youter = rz * np.sqrt(np.clip(1.0 - s * s, 0.0, 1.0))
    outer_skin = (np.abs(s) < 0.999) & (np.abs(C[:, 1]) > youter - 0.5)
    prism_wall = (np.abs(N[:, 1]) < 0.02) & (d_face < 0.6)
    outline_edges = (prism_wall[F[:, 0]] & outer_skin[F[:, 1]] | prism_wall[F[:, 1]] & outer_skin[F[:, 0]]) & (ang > 0.5)
    oe = E[outline_edges]
    opts = V[np.unique(oe.ravel())]
    otree = cKDTree(outline)
    d_ol, ol_idx = otree.query(opts[:, [0, 2]])
    area = 0.5 * np.sum(outline[:, 0] * np.roll(outline[:, 1], -1) - outline[:, 1] * np.roll(outline[:, 0], -1))
    tangent = np.roll(outline, -1, axis=0) - outline
    tn = tangent / np.linalg.norm(tangent, axis=1)[:, None]
    if area > 0:
        outn = np.column_stack([tn[:, 1], -tn[:, 0]])
    else:
        outn = np.column_stack([-tn[:, 1], tn[:, 0]])
    vec = opts[:, [0, 2]] - outline[ol_idx]
    signed = np.sum(vec * outn[ol_idx], axis=1)

    def outline_region(mask: np.ndarray) -> dict:
        return detector_stats(ol_idx[mask], signed[mask])

    hem_mask = outline[ol_idx, 1] < 35.0
    shoulder_mask = outline[ol_idx, 1] > 520.0
    hem_stats = outline_region(hem_mask)
    shoulder_stats = outline_region(shoulder_mask)

    back_max_step = max(r["max_step_mm"] for r in back_rows)
    back_max_dev = max(r["max_deviation_mm"] for r in back_rows)
    back_reversals_total = int(sum(r["reversals"] for r in back_rows))
    back_reversals_worst = max(back_rows, key=lambda r: r["reversals"])
    sh_hole_max_step = max(r["max_step_mm"] for r in sh_rows)
    sh_hole_reversals = int(sum(r["reversals"] for r in sh_rows))

    summary = {
        "back_opening_rims": {
            "verdict": "STEPPED",
            "max_step_mm": back_max_step,
            "max_deviation_mm": back_max_dev,
            "reversals_total": back_reversals_total,
            "worst_rim_by_reversals": {"index": back_reversals_worst["index"], "reversals": back_reversals_worst["reversals"]},
            "openings": len(back_rows),
        },
        "shoulder_edges": {
            "verdict": "SMOOTH" if shoulder_stats["max_deviation_mm"] <= SIGNIFICANT and shoulder_stats["reversals"] == 0 else "STEPPED",
            **shoulder_stats,
        },
        "hem_edge": {
            "verdict": "SMOOTH" if hem_stats["max_deviation_mm"] <= SIGNIFICANT and hem_stats["reversals"] == 0 else "STEPPED",
            **hem_stats,
        },
        "shoulder_hole_rims": {
            "verdict": "SMOOTH" if sh_hole_max_step <= SIGNIFICANT and sh_hole_reversals == 0 else "STEPPED",
            "max_step_mm": sh_hole_max_step,
            "reversals_total": sh_hole_reversals,
            "holes": len(sh_rows),
        },
    }

    # Root-cause measurement on the profile row mapping that positions the cutters.
    blo = np.asarray(profile["body_lo"], float)
    bhi = np.asarray(profile["body_hi"], float)
    zs = np.asarray(profile["zs"], float)
    valid = np.isfinite(blo) & np.isfinite(bhi)
    zv = zs[valid]
    blov = blo[valid]
    dlo = np.abs(np.diff(blov))
    in_openings = (zv[:-1] >= 230.0) & (zv[:-1] <= 480.0)
    k_rel = int(np.argmax(np.where(in_openings, dlo, -1.0)))
    k_global = int(np.argmax(dlo))
    jumps = []
    for kk in np.where(dlo > 2.0)[0][:20]:
        jumps.append({
            "z_mm": [round(float(zv[kk]), 2), round(float(zv[kk + 1]), 2)],
            "jump_mm": round(float(dlo[kk]), 2),
            "before_mm": round(float(blov[kk]), 2),
            "after_mm": round(float(blov[kk + 1]), 2),
        })
    cause = {
        "profile_body_lo_jump_in_opening_rows_mm": round(float(dlo[k_rel]), 2),
        "in_opening_rows_at_z_mm": [round(float(zv[k_rel]), 2), round(float(zv[k_rel + 1]), 2)],
        "in_opening_rows_before_after_mm": [round(float(blov[k_rel]), 2), round(float(blov[k_rel + 1]), 2)],
        "profile_body_lo_global_max_jump_mm": round(float(dlo[k_global]), 2),
        "global_at_z_mm": [round(float(zv[k_global]), 2), round(float(zv[k_global + 1]), 2)],
        "jumps_over_2mm": jumps,
        "note": "back_cutters_wrapped interpolates body_lo/body_hi per cutter vertex; each jump is mapped into the cutter polygon and its rim.",
    }

    report = {
        "step": "8a2 rim proof",
        "solid": os.path.relpath(STL, ROOT),
        "method": "same rule as mesh_worker op_ragged_edge: smooth fit, max |residual|, max sample-to-sample step, reversals of residual steps > 0.0375 mm",
        "significant_mm": SIGNIFICANT,
        "summary": summary,
        "back_openings": back_rows,
        "shoulder_holes": sh_rows,
        "hem_edge": hem_stats,
        "shoulder_edges": shoulder_stats,
        "cause": cause,
    }
    with open(os.path.join(OUT, "step8a2-rim-teeth.json"), "w") as fh:
        json.dump(report, fh, indent=2)

    # ---------------- 1:1 close-up renders (1 px = 1 mm, 20 mm scale bar)
    views = {
        "back": (0.0, -1.0, 0.0),
        "front": (0.0, 1.0, 0.0),
    }
    import render_worker

    cam_back = render_worker._camera("back", None, None, up_axis="z")
    cam_front = render_worker._camera("front", None, None, up_axis="z")
    rendered = {}
    projections = {}
    for name, cam in (("back", cam_back), ("front", cam_front)):
        img, meta = render_view(mesh, cam, 1.0)
        rendered[name] = img
        projections[name] = (cam, mesh, meta)

    def make_project(cam):
        forward, right, up = cam
        vertices = mesh.vertices
        centre = vertices.mean(axis=0)
        local = vertices - centre
        px = local @ right
        py = local @ up
        sx = px + 46.0 - px.min()
        sy = 46.0 + py.max() - py
        return lambda p: (float((p - centre) @ right + 46.0 - px.min()),
                          float(46.0 + py.max() - float((p - centre) @ up)))

    proj_back = make_project(cam_back)
    proj_front = make_project(cam_front)

    # Opening 2: central back opening, 2nd back opening, clear of the seams.
    op2 = back_rim_vertices[1]
    op2_stats = next(r for r in back_rows if r["index"] == 2)
    img_open = closeup(
        rendered["back"], proj_back, V[op2], 16,
        f"back opening 2 rim (back view) | max step {op2_stats['max_step_mm']:.2f} mm | {op2_stats['reversals']} reversals"
    )
    cv2.imwrite(os.path.join(OUT, "step8a2-back-opening-rim-closeup.png"), img_open)

    # Left shoulder edge: top-left outline rim points.
    sh_pts = opts[shoulder_mask]
    sh_pts = sh_pts[sh_pts[:, 0] < 0]
    sh_pts = sh_pts[sh_pts[:, 2] > 525]
    img_sh = closeup(
        rendered["front"], proj_front, sh_pts, 16,
        f"left shoulder edge (front view) | max dev {shoulder_stats['max_deviation_mm']:.3f} mm | {shoulder_stats['reversals']} reversals"
    )
    cv2.imwrite(os.path.join(OUT, "step8a2-shoulder-edge-closeup.png"), img_sh)

    # Hem edge: left/centre bottom outline rim points.
    hem_pts = opts[hem_mask]
    img_hem = closeup(
        rendered["front"], proj_front, hem_pts, 16,
        f"hem edge (front view) | max dev {hem_stats['max_deviation_mm']:.3f} mm | {hem_stats['reversals']} reversals"
    )
    cv2.imwrite(os.path.join(OUT, "step8a2-hem-edge-closeup.png"), img_hem)

    print(json.dumps(summary, indent=2))
    print(json.dumps(cause, indent=2))
    print("wrote", OUT)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
