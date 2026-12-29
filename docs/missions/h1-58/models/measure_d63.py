#!/usr/bin/env python3
"""D63 measure first: D60 body and 2.0 px/mm reference collar/shoulder numbers.

Reuses the D60 projected-silhouette method and the D43 2.0 px/mm reference
panel mapping (front as-is; back mirrored about x=0, the frame of the D60 back
panel).  Writes the printed table to measure-d63.txt and measure-d63.json.
"""
from __future__ import annotations

import contextlib
import io
import json
import os
import sys

import cv2
import numpy as np
import trimesh
from shapely.affinity import scale
from shapely.geometry import LineString, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import blockout_d60 as D60
import render_d43 as R

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d63")
os.makedirs(OUT, exist_ok=True)
REF = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d60", "ref")


def silhouette_polygon(mesh, sgn):
    """Outer xz silhouette of one half of the final STL (same as D60)."""
    v = np.asarray(mesh.vertices, float)
    f = np.asarray(mesh.faces, int)
    fc = mesh.triangles_center
    fsel = f[fc[:, 1] * sgn > 0.0]
    pu = D60.shapely.union_all(
        [Polygon(v[t][:, [0, 2]]) for t in fsel if Polygon(v[t][:, [0, 2]]).area > 1e-9],
        grid_size=1e-4,
    ).buffer(0.01).buffer(-0.01)
    gg = list(pu.geoms) if pu.geom_type == "MultiPolygon" else [pu]
    return max(gg, key=lambda g: g.area)


def exterior(poly):
    """Outer ring only, so holes do not add slice intervals."""
    return Polygon(poly.exterior).buffer(0)


def ztop_at(poly, x):
    ext = exterior(poly)
    sec = ext.intersection(LineString([(float(x), -200.0), (float(x), 900.0)]))
    gs = [sec] if sec.geom_type == "LineString" else [
        g for g in getattr(sec, "geoms", []) if g.geom_type == "LineString" and g.length > 1e-9
    ]
    return max(float(g.bounds[3]) for g in gs) if gs else None


def slice_intervals(poly, z, merge_gap=0.0):
    ext = exterior(poly)
    sec = ext.intersection(LineString([(-500.0, float(z)), (500.0, float(z))]))
    gs = [sec] if sec.geom_type == "LineString" else [
        g for g in getattr(sec, "geoms", []) if g.geom_type == "LineString" and g.length > 1e-9
    ]
    ints = sorted([[float(g.bounds[0]), float(g.bounds[2])] for g in gs])
    if merge_gap > 0.0 and ints:
        merged = [ints[0]]
        for a, b in ints[1:]:
            if a - merged[-1][1] <= merge_gap:
                merged[-1][1] = max(merged[-1][1], b)
            else:
                merged.append([a, b])
        ints = merged
    return ints


def outline_measurements(poly, label):
    poly = exterior(poly)
    xmin, zmin, xmax, zmax = poly.bounds
    xs = np.arange(-260.0, 260.001, 0.5)
    zt = np.array([np.nan if ztop_at(poly, x) is None else ztop_at(poly, x) for x in xs])
    out = {"label": label, "bounds_mm": [round(float(v), 3) for v in poly.bounds]}

    # Shoulder tops, left (x<0) and right (x>0).
    for side, sel in (("left", xs < 0.0), ("right", xs > 0.0)):
        m = sel & ~np.isnan(zt)
        i = int(np.nanargmax(np.where(m, zt, -1e9)))
        near = xs[m & (zt >= zt[i] - 0.05)]
        out[f"shoulder_top_{side}"] = {
            "z_mm": round(float(zt[i]), 3),
            "x_at_max_mm": round(float(xs[i]), 2),
            "x_range_within_0p05mm": [round(float(near.min()), 2), round(float(near.max()), 2)],
            "x_mid_mm": round(float(0.5 * (near.min() + near.max())), 2),
        }

    zb = ztop_at(poly, 0.0)
    out["collar_bottom_z_centre_mm"] = round(float(zb), 3)

    # Shoulder line: 0.5 mm below the lower shoulder top so both shoulders are cut.
    z_l = out["shoulder_top_left"]["z_mm"]
    z_r = out["shoulder_top_right"]["z_mm"]
    z_s = min(z_l, z_r)
    z_line = z_s - 0.5
    ints = slice_intervals(poly, z_line, merge_gap=0.5)
    out["shoulder_line"] = {"z_mm": round(float(z_line), 2), "intervals_mm": [
        [round(a, 2), round(b, 2)] for a, b in ints
    ]}
    if len(ints) >= 2:
        left = ints[0]
        right = ints[-1]
        gap = right[0] - left[1]
        out["collar_half_width_mm"] = round(float(gap / 2.0), 2)
        out["collar_gap_centre_x_mm"] = round(float(0.5 * (left[1] + right[0])), 2)
        out["outer_shoulder_x_mm"] = {
            "left": round(float(left[0]), 2),
            "right": round(float(right[1]), 2),
        }
    else:
        out["collar_half_width_mm"] = None
        out["outer_shoulder_x_mm"] = {"left": round(float(ints[0][0]), 2) if ints else None,
                                      "right": round(float(ints[-1][1]), 2) if ints else None}

    # Widest shoulder-side x from the collar bottom up to the shoulder line.
    ring = np.asarray(poly.exterior.coords)[:-1]
    band = ring[(ring[:, 1] >= zb - 0.5) & (ring[:, 1] <= z_s + 0.5)]
    out["widest_shoulder_x_mm"] = {
        "left": round(float(band[:, 0].min()), 2) if len(band) else None,
        "right": round(float(band[:, 0].max()), 2) if len(band) else None,
    }

    # Horizontal outline slices every 2 mm from z=440 to the top.
    rows = []
    for z in np.arange(440.0, zmax + 0.01, 2.0):
        ints = slice_intervals(poly, float(z), merge_gap=0.0)
        if not ints:
            rows.append({"z_mm": round(float(z), 1), "left_x_mm": None, "right_x_mm": None,
                         "mirror_asymmetry_mm": None})
            continue
        xl = min(a for a, _b in ints)
        xr = max(b for _a, b in ints)
        rows.append({"z_mm": round(float(z), 1), "left_x_mm": round(float(xl), 2),
                     "right_x_mm": round(float(xr), 2),
                     "mirror_asymmetry_mm": round(float(abs(xl + xr)), 3)})
    vals = [r for r in rows if r["mirror_asymmetry_mm"] is not None]
    worst = max(vals, key=lambda r: r["mirror_asymmetry_mm"]) if vals else None
    out["slices_440_to_top"] = {
        "count": len(vals),
        "max_mirror_asymmetry_mm": worst["mirror_asymmetry_mm"] if worst else None,
        "max_at_z_mm": worst["z_mm"] if worst else None,
        "max_left_x_mm": worst["left_x_mm"] if worst else None,
        "max_right_x_mm": worst["right_x_mm"] if worst else None,
        "mean_mirror_asymmetry_mm": round(float(np.mean([r["mirror_asymmetry_mm"] for r in vals])), 3)
        if vals else None,
        "rows": rows,
    }
    return out


def ref_outline_2px(crop_path, mirror=False):
    """Reference gel outline in the 2.0 px/mm panel frame (D43 mapping)."""
    img = cv2.cvtColor(cv2.imread(crop_path), cv2.COLOR_BGR2RGB)
    mask, bbox = R.green_mask(img)
    x, y, w, h = bbox
    margin = int(0.18 * max(w, h))
    x0, y0 = max(0, x - margin), max(0, y - margin)
    x1, y1 = min(img.shape[1], x + w + margin), min(img.shape[0], y + h + margin)
    target_h = int(round((R.TOP_Z + 0.16) * R.PPM))
    s = target_h / float(h)
    nw = int(round((x1 - x0) * s))
    nh = int(round((y1 - y0) * s))
    cm = cv2.resize(mask[y0:y1, x0:x1].copy(), (nw, nh), interpolation=cv2.INTER_NEAREST)
    canvas = np.zeros((R.PANEL_H, R.PANEL_W), np.uint8)
    bcx = int(round((x - x0 + w / 2.0) * s))
    btop = int(round((y - y0) * s))
    tx = int(round(R.PANEL_W / 2.0 - bcx))
    ty = int(round(R.PANEL_H / 2.0 - (R.TOP_Z - R.CENTER_Z) * R.PPM - btop))
    sx0, sy0 = max(0, -tx), max(0, -ty)
    dx0, dy0 = max(0, tx), max(0, ty)
    px = min(nw - sx0, R.PANEL_W - dx0)
    py = min(nh - sy0, R.PANEL_H - dy0)
    canvas[dy0:dy0 + py, dx0:dx0 + px] = cm[sy0:sy0 + py, sx0:sx0 + px]
    cnts, _h = cv2.findContours(canvas, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cnts, key=cv2.contourArea)[:, 0, :]
    xw = (c[:, 0] - R.PANEL_W / 2.0) / R.PPM
    zw = R.CENTER_Z + (R.PANEL_H / 2.0 - c[:, 1]) / R.PPM
    p = Polygon(np.column_stack([xw, zw])).buffer(0)
    if mirror:
        p = scale(p, xfact=-1.0, origin=(0.0, 0.0))
    return p


def print_panel(m, lines):
    def p(s=""):
        print(s)
        lines.append(s)
    p(f"=== {m['label']} ===")
    p(f"bounds mm: {m['bounds_mm']}")
    for side in ("left", "right"):
        s = m[f"shoulder_top_{side}"]
        p(f"shoulder top {side}: z={s['z_mm']:.2f} mm, x={s['x_at_max_mm']:.2f} mm, "
          f"top x range {s['x_range_within_0p05mm']}, mid x {s['x_mid_mm']:.2f} mm")
    p(f"collar bottom z at centre x=0: {m['collar_bottom_z_centre_mm']:.2f} mm")
    p(f"shoulder line z={m['shoulder_line']['z_mm']} mm intervals: {m['shoulder_line']['intervals_mm']}")
    p(f"collar half-width at shoulder line: {m['collar_half_width_mm']} mm "
      f"(gap centre x {m.get('collar_gap_centre_x_mm')} mm)")
    p(f"outer shoulder x at shoulder line: {m['outer_shoulder_x_mm']}")
    p(f"widest shoulder x (collar bottom to shoulder top): {m['widest_shoulder_x_mm']}")
    sob = m["slices_440_to_top"]
    p(f"z=440..top 2 mm slices: n={sob['count']}, max mirror asymmetry="
      f"{sob['max_mirror_asymmetry_mm']} mm at z={sob['max_at_z_mm']} mm "
      f"(left x {sob['max_left_x_mm']}, right x {sob['max_right_x_mm']}), "
      f"mean={sob['mean_mirror_asymmetry_mm']} mm")
    p("z(mm)  left_x(mm)  right_x(mm)  mirror_asym(mm)")
    for r in sob["rows"]:
        if r["left_x_mm"] is None:
            p(f"{r['z_mm']:6.1f}  none")
        else:
            p(f"{r['z_mm']:6.1f}  {r['left_x_mm']:10.2f}  {r['right_x_mm']:11.2f}  {r['mirror_asymmetry_mm']:14.3f}")


def main():
    lines = []

    def p(s=""):
        print(s)
        lines.append(s)

    d60 = trimesh.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d60/vest-body-d60.stl"), force="mesh")
    d60_front = silhouette_polygon(d60, -1.0)
    d60_back = silhouette_polygon(d60, 1.0)
    ref_front = ref_outline_2px(os.path.join(REF, "front-crop.png"), mirror=False)
    ref_back = ref_outline_2px(os.path.join(REF, "back-crop.png"), mirror=True)

    p("D63 STEP 1 MEASURE FIRST (D60 body from saved vest-body-d60.stl, "
      "reference from the same 2.0 px/mm crop)")
    p("Reference mapping: green_mask bbox centre x=0, top z=571.37, 2.0 px/mm; "
      "back reference mirrored x -> -x to the D60 back-panel frame.")
    p("Mirror asymmetry at z = |left_x + right_x|.")
    p("Shoulder line = 0.5 mm below the lower shoulder top; collar half-width = half the gap "
      "between the inner ends of the two shoulders there; outer shoulder x = outer ends.")
    p("")
    panels = {
        "d60_front": outline_measurements(d60_front, "D60 body front (saved STL)"),
        "d60_back": outline_measurements(d60_back, "D60 body back (saved STL)"),
        "ref_front": outline_measurements(ref_front, "REFERENCE front 2.0 px/mm"),
        "ref_back": outline_measurements(ref_back, "REFERENCE back 2.0 px/mm (mirrored frame)"),
    }
    for key in ("d60_front", "d60_back", "ref_front", "ref_back"):
        print_panel(panels[key], lines)
        p("")

    json.dump({
        "step": "D63 step 1 measure first",
        "d60_stl_sha256": __import__("hashlib").sha256(open(os.path.join(
            ROOT, "docs/missions/h1-59/evidence/step8d60/vest-body-d60.stl"), "rb").read()).hexdigest(),
        "panels": panels,
    }, open(os.path.join(OUT, "measure-d63.json"), "w"), indent=2)
    open(os.path.join(OUT, "measure-d63.txt"), "w").write("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
