#!/usr/bin/env python3
"""D10 picture renderer for the whole-body grid vest."""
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

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d10", "pics")
CANDIDATES = [
    os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d10", "vest-whole-grid-d10.stl"),
    os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d9", "vest-whole-grid-d9.stl"),
]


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
    fn = np.asarray(mesh.face_normals, float)
    light = -forward + 0.35 * up + 0.25 * right
    light = light / np.linalg.norm(light)
    shade = np.abs(fn @ light)
    intensity = 0.25 + 0.75 * shade
    colours = np.clip(intensity[:, None] * np.array([182.0, 186.0, 194.0])[None, :], 0, 255).astype(np.uint8)
    triangles = np.stack([sx[faces], sy[faces]], axis=-1)
    image, _painted = render_worker._rasterise(
        triangles, (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]),
        colours, width, height,
    )
    project = lambda p: (
        float((p - centre) @ right / mm_per_px + 46.0 - px.min()),
        float(46.0 + py.max() - float((p - centre) @ up / mm_per_px)),
    )
    return image, project


def render_centered(mesh, view, centre, half_w, half_h, mm_per_px=1.0):
    forward, right, up = view
    vertices = np.asarray(mesh.vertices, float)
    faces = np.asarray(mesh.faces, int)
    local = vertices - centre
    px = local @ right / mm_per_px
    py = local @ up / mm_per_px
    depth = local @ forward
    width = int(np.ceil(2 * half_w))
    height = int(np.ceil(2 * half_h))
    sx = px + width / 2.0
    sy = height / 2.0 - py
    fn = np.asarray(mesh.face_normals, float)
    light = -forward + 0.35 * up + 0.25 * right
    light = light / np.linalg.norm(light)
    intensity = 0.25 + 0.75 * np.abs(fn @ light)
    colours = np.clip(intensity[:, None] * np.array([182.0, 186.0, 194.0])[None, :], 0, 255).astype(np.uint8)
    image, _ = render_worker._rasterise(
        np.stack([sx[faces], sy[faces]], axis=-1),
        (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]),
        colours, width, height,
    )
    return image


def decorate(image, title="", bar_mm=20):
    crop = image
    h, w = crop.shape[:2]
    label = f"{bar_mm} mm  (1 px = 1 mm)"
    (tw, _), _ = cv2.getTextSize(title, cv2.FONT_HERSHEY_SIMPLEX, 0.55, 1)
    (bw, _), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.45, 1)
    canvas_w = max(w, tw + 24, bar_mm + bw + 50)
    banner = np.full((32, canvas_w, 3), 28, dtype=np.uint8)
    cv2.putText(banner, title, (8, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (235, 235, 235), 1, cv2.LINE_AA)
    body = np.full((h, canvas_w, 3), 28, dtype=np.uint8)
    body[:, :w] = crop
    bar = np.full((38, canvas_w, 3), 28, dtype=np.uint8)
    bx0, by0 = 14, 22
    cv2.line(bar, (bx0, by0), (bx0 + bar_mm, by0), (255, 255, 255), 2)
    for k in range(0, bar_mm + 1, max(bar_mm // 4, 1)):
        cv2.line(bar, (bx0 + k, by0 - 7), (bx0 + k, by0 + 4), (255, 255, 255), 1)
    cv2.putText(bar, label, (bx0 + bar_mm + 12, by0 + 3), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (235, 235, 235), 1, cv2.LINE_AA)
    return np.vstack([banner, body, bar])


def rim_points(opening, profile, arc_tab, th_tab):
    k = B.HEIGHT_MM / B.ROUND33_H_TOTAL
    sc, yc, rr, ry_c, ang = B.ROUND33_BACK_CELLS[opening - 1]
    u0 = sc - B.ROUND33_SEAM_W
    zc = (yc + (B.ROUND33_H_TOTAL - B.ROUND33_TOP_Y)) * k
    s = {4: 0.2, 8: 0.3766, 12: 0.3697, 13: 0.2}.get(opening, 1.0)
    uz = P.ellipse_uz(u0, zc, rr * s, ry_c * k * s, ang, n=192)
    return W.map_full(uz, profile, arc_tab, th_tab)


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
    rendered = {}
    for name, cam in cams.items():
        img, proj = render_view(mesh, cam, mm_per_px=1.0 / 1.5)
        rendered[name] = (img, proj, cam)
        path = os.path.join(OUT, f"step8d10-{name}.png")
        cv2.imwrite(path, img[:, :, ::-1])
        print("wrote", path, img.shape[1], "x", img.shape[0], "mm_per_px", 1.0 / 1.5)

    profile = B.wrap_profile()
    arc_tab, th_tab = B._wrap_arc_table()
    back_cam = cams["back"]
    for opening in (2, 4, 8):
        pts = rim_points(opening, profile, arc_tab, th_tab)
        centre = pts.mean(axis=0)
        fwd, right, up = back_cam
        rel = pts - centre
        half_w = float(np.max(np.abs(rel @ right))) + 10.0
        half_h = float(np.max(np.abs(rel @ up))) + 10.0
        img = render_centered(mesh, back_cam, centre, half_w, half_h, mm_per_px=1.0)
        title = f"back opening {opening}  1:1  10 mm margin"
        out = decorate(img, title=title)
        path = os.path.join(OUT, f"step8d10-opening-{opening}-closeup.png")
        cv2.imwrite(path, out[:, :, ::-1])
        print("wrote", path, out.shape[1], "x", out.shape[0])


if __name__ == "__main__":
    main()
