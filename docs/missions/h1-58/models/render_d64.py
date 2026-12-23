#!/usr/bin/env python3
"""D64 pictures: narrowed collar on symmetric shoulders, reference compares and body views."""
from __future__ import annotations

import json
import os
import sys

import cv2
import numpy as np
import trimesh
from shapely.affinity import scale
from shapely.geometry import Polygon, box

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import measure_d63 as M63
import render_d43 as R
import render_d44 as R44
import render_d60 as R60
import render_worker

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d64")
PPM4 = 4.0
W4, H4 = 2400, 3000
CZ4 = 327.5


def body_mesh(prof, shrink=0.0):
    return R60.body_mesh_d45(prof, shrink=shrink)


def label_body(img, title, sub):
    bar = np.full((84, img.shape[1], 3), 24, dtype=np.uint8)
    cv2.putText(bar, title, (20, 36), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(bar, sub, (20, 68), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (205, 205, 205), 1, cv2.LINE_AA)
    bar_px = int(round(100.0 * PPM4))
    y0 = img.shape[0] - 34
    cv2.line(img, (28, y0), (28 + bar_px, y0), (255, 255, 255), 4)
    for k in range(0, 101, 20):
        xx = 28 + int(round(k * PPM4))
        cv2.line(img, (xx, y0 - 9), (xx, y0 + 7), (255, 255, 255), 2)
    cv2.putText(img, "100 mm", (28 + bar_px + 16, y0 + 7),
                cv2.FONT_HERSHEY_SIMPLEX, 0.7, (235, 235, 235), 2, cv2.LINE_AA)
    return np.vstack([bar, img])


def draw_axis(img, x_axis, y0=0, y1=None, colour=(0, 220, 255)):
    if y1 is None:
        y1 = img.shape[0]
    for yy in range(y0, y1, 22):
        cv2.line(img, (x_axis, yy), (x_axis, min(yy + 12, y1)), colour, 3, cv2.LINE_AA)


def shoulder_closeup(block, body, cam, name, rep, info, cname):
    PPM8 = 8.0; W8, H8, CZ8 = 2720, 820, 525.0
    forward, right, up = cam
    body_col = R60.shade_smooth(body, *cam, R.BODY_BASE)
    gel_col = R60.shade_smooth(block, *cam, R.GEL_BASE)
    allv = []; allf = []; allc = []; off = 0
    for mesh, colour in [(body, body_col), (block, gel_col)]:
        v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
        allv.append(v); allf.append(f + off); allc.append(colour); off += len(v)
    verts = np.vstack(allv); faces = np.vstack(allf); colours = np.vstack(allc)
    centre = np.array([0.0, 0.0, CZ8]); local = verts - centre
    sx = (local @ right) * PPM8 + W8 / 2.0
    sy = H8 / 2.0 - (local @ up) * PPM8
    depth = local @ forward
    img, painted = render_worker._rasterise(
        np.stack([sx[faces], sy[faces]], axis=-1),
        (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]),
        colours, W8, H8)
    # mirror axis x = 0 projected into this camera
    x_axis = int(round(W8 / 2.0 + (np.array([0.0, 0.0, 0.0]) @ right) * PPM8))
    draw_axis(img, x_axis, 0, H8 - 1, (0, 235, 255))
    bar = np.full((84, img.shape[1], 3), 24, dtype=np.uint8)
    cv2.putText(bar, f"D64 SHOULDERS - {cname} - 8.0 px/mm", (20, 36), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(bar, "narrowed collar to reference half-width | yellow dashed vertical = x=0 mirror axis | 25 mm bands, 1.5 mm thick",
                (20, 68), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (205, 205, 205), 1, cv2.LINE_AA)
    img = np.vstack([bar, img])
    # marker label next to the axis (placed in the bar so it never hides gel)
    cv2.putText(img, "x=0", (min(x_axis + 10, img.shape[1] - 90), 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 235, 255), 2, cv2.LINE_AA)
    path = os.path.join(OUT, "pics", f"step8d64-{name}.png")
    cv2.imwrite(path, cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
    print("wrote", path, img.shape, "painted", painted, "axis_px", x_axis)
    info["pictures"].append(os.path.relpath(path, ROOT))
    info.setdefault("closeup_cameras", {})[name] = {
        "forward": [round(float(x), 3) for x in forward], "right": [round(float(x), 3) for x in right],
        "up": [round(float(x), 3) for x in up], "px_per_mm": PPM8, "center_z": CZ8,
        "panel_px": [W8, H8], "mirror_axis_px_x": x_axis}


def front_mirror_picture(block, rep, info):
    """Front outline of the saved STL with the right half mirrored onto the left half."""
    PPM = 4.0
    x0, z0, x1, z1 = -270.0, 350.0, 270.0, 590.0
    W = int(round((x1 - x0) * PPM)); H = int(round((z1 - z0) * PPM))
    img = np.full((H, W, 3), 16, dtype=np.uint8)

    def px(poly):
        c = np.asarray(poly.exterior.coords if hasattr(poly, "exterior") else poly, float)
        xs = np.round((c[:, 0] - x0) * PPM).astype(np.int32)
        ys = np.round((z1 - c[:, 1]) * PPM).astype(np.int32)
        return np.stack([xs, ys], axis=-1)

    poly = M63.silhouette_polygon(block, -1.0)
    right_half = poly.intersection(box(0.0, -100.0, 500.0, 800.0)).buffer(0)
    if right_half.geom_type != "Polygon":
        right_half = max(right_half.geoms, key=lambda g: g.area)
    mirrored = scale(right_half, xfact=-1.0, origin=(0.0, 0.0))
    # light checker-free background grid every 20 mm
    for gx in range(int(x0), int(x1) + 1, 20):
        col = (58, 58, 58) if gx != 0 else (0, 235, 255)
        xx = int(round((gx - x0) * PPM))
        cv2.line(img, (xx, 0), (xx, H - 1), col, 2 if gx == 0 else 1)
    for gz in range(int(z0), int(z1) + 1, 20):
        yy = int(round((z1 - gz) * PPM))
        cv2.line(img, (0, yy), (W - 1, yy), (46, 46, 46), 1)
        cv2.putText(img, f"{gz}", (6, yy - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (150, 150, 150), 1, cv2.LINE_AA)
    cv2.fillPoly(img, [px(mirrored)], (56, 88, 56))
    cv2.polylines(img, [px(poly)], True, (80, 235, 110), 5, cv2.LINE_AA)
    cv2.polylines(img, [px(mirrored)], True, (255, 90, 60), 3, cv2.LINE_AA)
    # highlight the axis
    cv2.line(img, (int(round((0.0 - x0) * PPM)), 0), (int(round((0.0 - x0) * PPM)), H - 1), (0, 235, 255), 2)
    # deviation numbers from saved STL
    m = rep["stl_outline_front"]["slices_440_to_top"]
    bar = np.full((96, W, 3), 24, dtype=np.uint8)
    cv2.putText(bar, "D64 FRONT OUTLINE - RIGHT HALF MIRRORED ONTO LEFT HALF ABOUT x=0", (18, 36),
                cv2.FONT_HERSHEY_SIMPLEX, 0.85, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(bar, f"green = saved STL front outline | red = right half (x>=0) mirrored x->-x | yellow = x=0 | "
                     f"max mirror asym {m['max_mirror_asymmetry_mm']} mm, mean {m['mean_mirror_asymmetry_mm']} mm (z 440..top)",
                (18, 72), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (205, 205, 205), 1, cv2.LINE_AA)
    out = np.vstack([bar, img])
    path = os.path.join(OUT, "pics", "step8d64-front-outline-mirror-half.png")
    cv2.imwrite(path, cv2.cvtColor(out, cv2.COLOR_RGB2BGR))
    print("wrote", path, out.shape)
    info["pictures"].append(os.path.relpath(path, ROOT))


def main():
    rep = json.load(open(os.path.join(OUT, "body-d64.json")))
    prof = {k: np.asarray(v, float) for k, v in rep["profile"].items()}
    block = trimesh.load(os.path.join(OUT, "vest-body-d64.stl"), force="mesh")
    body = body_mesh(prof, shrink=6.0)
    refs = {
        "front": R.ref_panel(os.path.join(OUT, "ref", "front-crop.png"), "front"),
        "back": R.ref_panel(os.path.join(OUT, "ref", "back-crop.png"), "back"),
    }
    info = {"px_per_mm_compare": R.PPM, "px_per_mm_body": PPM4, "body_panel_px": [W4, H4],
            "outline_mark": "orange, reference and model",
            "hole_mark": "cyan, traced reference holes with opening numbers",
            "pictures": []}
    # Front and back compares at 2 px/mm.
    for side in ("front", "back"):
        cam = render_worker._camera(side, None, None, up_axis="z")
        body_col = R.shade(body, *cam, R.BODY_BASE)
        gel_col = R.shade(block, *cam, R.GEL_BASE)
        model_img, painted = R.render_scene([(body, body_col), (block, gel_col)], cam)
        mmask, _mb = R.green_mask(model_img)
        mcnts, _mh = cv2.findContours(mmask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        for c in mcnts:
            if len(c) >= 8:
                cv2.drawContours(model_img, [c], -1, (255, 178, 0), 5, cv2.LINE_AA)
        ref_img = R44.draw_traced_holes(refs[side].copy(), rep["opening_table"], side)
        model_img = R44.draw_traced_holes(model_img, rep["opening_table"], side)
        left = R.label_panel(ref_img, "REFERENCE  " + side, "orange = gel outline  |  cyan = traced holes")
        right = R.label_panel(model_img, "D64 BODY  " + side,
                              "orange = outline  |  cyan = traced holes  |  2.0 px/mm")
        sep = np.full((left.shape[0], 10, 3), 255, dtype=np.uint8)
        both = np.hstack([left, sep, right])
        top = np.full((48, both.shape[1], 3), 28, dtype=np.uint8)
        cv2.putText(top, "D64 body  |  narrowed collar on symmetric full-length shoulders  |  reference vs model  |  front/back  |  2.0 px = 1 mm",
                    (16, 31), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (245, 245, 245), 2, cv2.LINE_AA)
        both = np.vstack([top, both])
        path = os.path.join(OUT, "pics", f"step8d64-compare-{side}.png")
        cv2.imwrite(path, cv2.cvtColor(both, cv2.COLOR_RGB2BGR))
        print("wrote", path, both.shape, "painted", painted)
        info["pictures"].append(os.path.relpath(path, ROOT))
    # Body views at 4 px/mm.
    views = [
        ("front", render_worker._camera("front", None, None, up_axis="z")),
        ("back", render_worker._camera("back", None, None, up_axis="z")),
        ("three-quarter", render_worker._camera(None, azimuth=35.0, elevation=10.0, up_axis="z")),
    ]
    for name, cam in views:
        body_col = R60.shade_smooth(body, *cam, R.BODY_BASE)
        gel_col = R60.shade_smooth(block, *cam, R.GEL_BASE)
        img, painted = R60.render_scene4([(body, body_col), (block, gel_col)], cam)
        img = label_body(img, f"D64 BODY - {name}",
                         "real gel body | narrowed collar, symmetric shoulders | 1.5 mm thick | 4.0 px/mm")
        path = os.path.join(OUT, "pics", f"step8d64-body-{name}.png")
        cv2.imwrite(path, cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        print("wrote", path, img.shape, "painted", painted)
        info["pictures"].append(os.path.relpath(path, ROOT))
    # Shoulder close-ups at 8 px/mm with x=0 drawn.
    for name, side in (("shoulders-front", "front"), ("shoulders-back", "back")):
        cam = render_worker._camera(side, None, None, up_axis="z")
        shoulder_closeup(block, body, cam, name, rep, info, name)
    front_mirror_picture(block, rep, info)
    json.dump(info, open(os.path.join(OUT, "render-d64.json"), "w"), indent=2)


if __name__ == "__main__":
    main()
