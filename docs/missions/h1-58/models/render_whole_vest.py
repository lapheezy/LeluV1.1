#!/usr/bin/env python3
"""D15 picture renderer for the whole-body grid vest.

Whole views: 1.5 px per mm. Close-ups: 1500 x 1500 minimum, opening
centred with a 10 mm margin, even light from both sides, scale bar.
"""
from __future__ import annotations

import os
import sys

import cv2
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import build_vest_solid as B  # noqa: E402
import build_back_panel as P  # noqa: E402
import build_whole_grid as W  # noqa: E402
import render_worker  # noqa: E402

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d15", "pics")
CANDIDATES = [
    os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d15", "vest-whole-grid-d15.stl"),
    os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d15", "vest-assembly.stl"),
    os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d14", "vest-assembly.stl"),
    os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d14", "vest-whole-grid-d14.stl"),
    os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d10", "vest-whole-grid-d10.stl"),
]


def _colours(mesh, forward, right, up, base=(182.0, 186.0, 194.0)):
    fn = np.asarray(mesh.face_normals, float)
    # Two lights, one from each side of the camera, so dark faces stay lit.
    l1 = -forward + 0.45 * up + 0.55 * right
    l2 = -forward - 0.20 * up - 0.55 * right
    l1 = l1 / np.linalg.norm(l1)
    l2 = l2 / np.linalg.norm(l2)
    a = np.abs(fn @ l1)
    b = np.abs(fn @ l2)
    intensity = 0.30 + 0.42 * a + 0.34 * b
    return np.clip(intensity[:, None] * np.array(base)[None, :], 0, 255).astype(np.uint8)


def render_view(mesh, view, mm_per_px=1.0):
    forward, right, up = view
    vertices = np.asarray(mesh.vertices, float)
    faces = np.asarray(mesh.faces, int)
    centre = vertices.mean(axis=0)
    local = vertices - centre
    px = local @ right / mm_per_px
    py = local @ up / mm_per_px
    depth = local @ forward
    width = int(np.ceil(px.max() - px.min())) + 92
    height = int(np.ceil(py.max() - py.min())) + 92
    sx = px + 46.0 - px.min()
    sy = 46.0 + py.max() - py
    colours = _colours(mesh, forward, right, up)
    triangles = np.stack([sx[faces], sy[faces]], axis=-1)
    image, _ = render_worker._rasterise(
        triangles, (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]),
        colours, width, height,
    )
    return image


def render_closeup(mesh, view, centre, half_w_mm, half_h_mm, min_px=1500):
    """Render a centred close-up with a 10 mm margin already in half_w/half_h.

    The image is at least min_px in both directions. The scale is chosen so
    the opening fills the frame; the scale bar and label give the mm size.
    """
    forward, right, up = view
    vertices = np.asarray(mesh.vertices, float)
    faces = np.asarray(mesh.faces, int)
    # Keep only faces near the opening so the python rasteriser stays quick.
    pad = 4.0
    rel_all = vertices - centre
    near = (
        (np.abs(rel_all @ right) <= half_w_mm + pad)
        & (np.abs(rel_all @ up) <= half_h_mm + pad)
    )
    face_keep = near[faces].any(axis=1)
    faces = faces[face_keep]
    triangles_mesh = trimesh.Trimesh(vertices=vertices, faces=faces, process=False)
    px_per_mm = max(min_px / (2.0 * half_w_mm), min_px / (2.0 * half_h_mm))
    width = max(min_px, int(np.ceil(2.0 * half_w_mm * px_per_mm)))
    height = max(min_px, int(np.ceil(2.0 * half_h_mm * px_per_mm)))
    local = vertices - centre
    sx = (local @ right) * px_per_mm + width / 2.0
    sy = height / 2.0 - (local @ up) * px_per_mm
    depth = local @ forward
    colours = _colours(triangles_mesh, forward, right, up)
    image, painted = render_worker._rasterise(
        np.stack([sx[faces], sy[faces]], axis=-1),
        (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]),
        colours, width, height,
    )
    return image, px_per_mm, painted


def decorate_closeup(image, title, px_per_mm, bar_mm=20):
    h, w = image.shape[:2]
    label = f"{bar_mm} mm bar   ({px_per_mm:.2f} px = 1 mm)"
    banner = np.full((38, w, 3), 28, dtype=np.uint8)
    cv2.putText(banner, title, (14, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (240, 240, 240), 1, cv2.LINE_AA)
    footer = np.full((52, w, 3), 28, dtype=np.uint8)
    x0, y0 = 18, 28
    bar_px = int(round(bar_mm * px_per_mm))
    cv2.line(footer, (x0, y0), (x0 + bar_px, y0), (255, 255, 255), 3)
    for k in range(0, bar_mm + 1, 5):
        xx = x0 + int(round(k * px_per_mm))
        cv2.line(footer, (xx, y0 - 9), (xx, y0 + 5), (255, 255, 255), 1)
    cv2.putText(footer, label, (x0 + bar_px + 16, y0 + 7), cv2.FONT_HERSHEY_SIMPLEX,
                0.6, (235, 235, 235), 1, cv2.LINE_AA)
    return np.vstack([banner, image, footer])


def rim_points(opening, profile, arc_tab, th_tab):
    k = B.HEIGHT_MM / B.ROUND33_H_TOTAL
    sc, yc, rr, ry_c, ang = B.ROUND33_BACK_CELLS[opening - 1]
    u0 = sc - B.ROUND33_SEAM_W
    zc = (yc + (B.ROUND33_H_TOTAL - B.ROUND33_TOP_Y)) * k
    s = {4: 0.2, 8: 0.3766, 12: 0.3697, 13: 0.2}.get(opening, 1.0)
    uz = P.ellipse_uz(u0, zc, rr * s, ry_c * k * s, ang, n=192)
    return W.map_full(uz, profile, arc_tab, th_tab)


def front_bay_points(profile, arc_tab, th_tab):
    B.CUT_POLYS["front"].clear()
    B.bay_cutters(120.0)
    bay = np.asarray(B.CUT_POLYS["front"][0], float)
    u = W.xz_to_u(bay[:, 0], bay[:, 1], profile, arc_tab, th_tab, True)
    mapped = W.map_full(np.column_stack([u, bay[:, 1]]), profile, arc_tab, th_tab)
    return mapped


def main():
    stl = next((p for p in CANDIDATES if os.path.exists(p)), None)
    if stl is None:
        raise SystemExit("no whole-grid STL found")
    os.makedirs(OUT, exist_ok=True)
    mesh = trimesh.load(stl, force="mesh")
    print("render", stl, len(mesh.faces), mesh.bounds.flatten().round(2).tolist())
    cams = {
        "front": render_worker._camera("front", None, None, up_axis="z"),
        "back": render_worker._camera("back", None, None, up_axis="z"),
        "3q": render_worker._camera(None, 35.0, 18.0, up_axis="z"),
    }
    for name, cam in cams.items():
        img = render_view(mesh, cam, mm_per_px=1.0 / 1.5)
        path = os.path.join(OUT, f"step8d15-{name}.png")
        cv2.imwrite(path, img[:, :, ::-1])
        print("wrote", path, img.shape[1], "x", img.shape[0], "mm_per_px", 1.0 / 1.5)

    profile = B.wrap_profile()
    arc_tab, th_tab = B._wrap_arc_table()
    back_cam = cams["back"]
    fwd, right, up = back_cam
    closeups = []
    for opening in (2, 4, 8):
        pts = rim_points(opening, profile, arc_tab, th_tab)
        centre = pts.mean(axis=0)
        rel = pts - centre
        half_w = float(np.max(np.abs(rel @ right))) + 10.0
        half_h = float(np.max(np.abs(rel @ up))) + 10.0
        img, ppm, painted = render_closeup(mesh, back_cam, centre, half_w, half_h, min_px=1500)
        out = decorate_closeup(img, f"back opening {opening}  centred  10 mm margin", ppm)
        path = os.path.join(OUT, f"step8d15-opening-{opening}-closeup.png")
        cv2.imwrite(path, out[:, :, ::-1])
        print("wrote", path, out.shape[1], "x", out.shape[0], "px_per_mm", round(ppm, 3), "painted", painted)
        closeups.append(path)

    # one front bay close-up
    front_cam = cams["front"]
    fwd_f, right_f, up_f = front_cam
    bay_xyz = front_bay_points(profile, arc_tab, th_tab)
    centre = bay_xyz.mean(axis=0)
    rel = bay_xyz - centre
    half_w = float(np.max(np.abs(rel @ right_f))) + 10.0
    half_h = float(np.max(np.abs(rel @ up_f))) + 10.0
    img, ppm, painted = render_closeup(mesh, front_cam, centre, half_w, half_h, min_px=1500)
    out = decorate_closeup(img, "front bay  centred  10 mm margin", ppm)
    path = os.path.join(OUT, "step8d15-front-bay-closeup.png")
    cv2.imwrite(path, out[:, :, ::-1])
    print("wrote", path, out.shape[1], "x", out.shape[0], "px_per_mm", round(ppm, 3), "painted", painted)
    closeups.append(path)

    # Report the central opening pixel brightness so a black frame is obvious.
    for path in closeups:
        image = cv2.imread(path)
        h, w = image.shape[:2]
        centre_patch = image[h // 2 - 200:h // 2 + 200, w // 2 - 200:w // 2 + 200]
        print("check", os.path.basename(path), image.shape[1], "x", image.shape[0],
              "centre_mean", round(float(centre_patch.mean()), 1))


if __name__ == "__main__":
    main()
