#!/usr/bin/env python3
"""D43 blockout pictures: reference and render side by side, outlines marked."""
from __future__ import annotations

import json
import os
import sys

import cv2
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import render_worker

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d43")
PPM = 2.0
PANEL_W, PANEL_H = 1360, 1340
HEADER_H = 74
CENTER_Z = 292.5
TOP_Z = 571.37
BODY_BASE = np.array([118.0, 82.0, 58.0])
GEL_BASE = np.array([142.0, 205.0, 28.0])
BG = np.array([16, 16, 16], dtype=np.uint8)


def body_mesh(prof):
    zs = np.arange(-45.0, 640.01, 2.5)
    xc = np.interp(zs, prof["zs"], prof["xc"])
    rx = np.interp(zs, prof["zs"], prof["rx"]) - 7.0
    rx = np.maximum(rx, 78.0)
    # Shoulder and neck transition above the panel top.
    for i, z in enumerate(zs):
        if z > 520.0:
            t = np.clip((z - 520.0) / 80.0, 0.0, 1.0)
            rx[i] = rx[i] * (1.0 - t) + 64.0 * t
    rz = 0.50 * rx
    n = 64
    th = np.linspace(0.0, 2.0 * np.pi, n, endpoint=False)
    verts = []
    for xci, rxi, rzi, z in zip(xc, rx, rz, zs):
        verts.append(np.column_stack([xci + rxi * np.cos(th), rzi * np.sin(th), np.full(n, z)]))
    verts = np.vstack(verts)
    faces = []
    for k in range(len(zs) - 1):
        for i in range(n):
            j = (i + 1) % n
            a = k * n + i
            b = k * n + j
            c = (k + 1) * n + j
            d = (k + 1) * n + i
            faces.append([a, b, c])
            faces.append([a, c, d])
    # bottom and top caps
    b0 = len(verts)
    t0 = len(verts) + 1
    verts = np.vstack([verts, [xc[0], 0.0, zs[0]], [xc[-1], 0.0, zs[-1]]])
    for i in range(n):
        j = (i + 1) % n
        faces.append([b0, j, i])
        faces.append([t0, (len(zs) - 1) * n + i, (len(zs) - 1) * n + j])
    torso = trimesh.Trimesh(vertices=verts, faces=np.asarray(faces), process=False)
    # Neck.
    neck = trimesh.creation.cylinder(radius=61.0, height=130.0, sections=48)
    neck.apply_translation([float(np.interp(540.0, prof["zs"], prof["xc"])), 0.0, 635.0])
    # Upper arms hanging at the sides.
    arms = []
    for sgn in (-1.0, 1.0):
        arm = trimesh.creation.cylinder(radius=46.0, height=430.0, sections=40)
        arm.apply_translation([sgn * 248.0, 2.0, 335.0])
        arms.append(arm)
    allm = trimesh.util.concatenate([torso, neck] + arms)
    return allm


def shade(mesh, forward, right, up, base):
    fn = np.asarray(mesh.face_normals, float)
    l1 = -forward + 0.45 * up + 0.55 * right
    l2 = -forward - 0.20 * up - 0.55 * right
    l1 = l1 / np.linalg.norm(l1)
    l2 = l2 / np.linalg.norm(l2)
    a = np.abs(fn @ l1)
    b = np.abs(fn @ l2)
    inten = 0.34 + 0.44 * a + 0.28 * b
    return np.clip(inten[:, None] * base[None, :], 0, 255).astype(np.uint8)


def render_scene(meshes_colours, cam):
    all_v, all_f, all_c, off = [], [], [], 0
    for mesh, colour in meshes_colours:
        v = np.asarray(mesh.vertices, float)
        f = np.asarray(mesh.faces, int)
        all_v.append(v)
        all_f.append(f + off)
        all_c.append(colour)
        off += len(v)
    verts = np.vstack(all_v)
    faces = np.vstack(all_f)
    colours = np.vstack(all_c)
    forward, right, up = cam
    centre = np.array([0.0, 0.0, CENTER_Z])
    local = verts - centre
    sx = (local @ right) * PPM + PANEL_W / 2.0
    sy = PANEL_H / 2.0 - (local @ up) * PPM
    depth = local @ forward
    img, painted = render_worker._rasterise(
        np.stack([sx[faces], sy[faces]], axis=-1),
        (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]),
        colours,
        PANEL_W,
        PANEL_H,
    )
    return img, painted


def mesh_mask(mesh, cam):
    forward, right, up = cam
    verts = np.asarray(mesh.vertices, float)
    faces = np.asarray(mesh.faces, int)
    centre = np.array([0.0, 0.0, CENTER_Z])
    local = verts - centre
    sx = (local @ right) * PPM + PANEL_W / 2.0
    sy = PANEL_H / 2.0 - (local @ up) * PPM
    depth = local @ forward
    cols = np.full((len(faces), 3), 255, dtype=np.uint8)
    img, _ = render_worker._rasterise(
        np.stack([sx[faces], sy[faces]], axis=-1),
        (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]),
        cols,
        PANEL_W,
        PANEL_H,
    )
    return (img[:, :, 0] > 200).astype(np.uint8) * 255


def green_mask(img):
    r = img[:, :, 0].astype(float)
    g = img[:, :, 1].astype(float)
    b = img[:, :, 2].astype(float)
    mask = ((g > r * 1.03) & (g > b * 1.22) & (g > 45.0)).astype(np.uint8) * 255
    kernel = np.ones((9, 9), np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel, iterations=2)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    if n <= 1:
        return mask, None
    k = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    out = (labels == k).astype(np.uint8) * 255
    # fill small holes of the component so bbox is the outer silhouette
    cnts, _ = cv2.findContours(out, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    filled = np.zeros_like(out)
    cv2.drawContours(filled, cnts, -1, 255, -1)
    x, y, w, h = stats[k, cv2.CC_STAT_LEFT], stats[k, cv2.CC_STAT_TOP], stats[k, cv2.CC_STAT_WIDTH], stats[k, cv2.CC_STAT_HEIGHT]
    return out, (int(x), int(y), int(w), int(h))


def ref_panel(path, out_name):
    img = cv2.cvtColor(cv2.imread(path), cv2.COLOR_BGR2RGB)
    mask, bbox = green_mask(img)
    x, y, w, h = bbox
    margin = int(0.18 * max(w, h))
    x0, y0 = max(0, x - margin), max(0, y - margin)
    x1, y1 = min(img.shape[1], x + w + margin), min(img.shape[0], y + h + margin)
    crop = img[y0:y1, x0:x1].copy()
    crop_mask = mask[y0:y1, x0:x1].copy()
    target_h = int(round((TOP_Z - (-0.16)) * PPM))
    scale = target_h / float(h)
    nw = int(round(crop.shape[1] * scale))
    nh = int(round(crop.shape[0] * scale))
    crop = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_CUBIC)
    crop_mask = cv2.resize(crop_mask, (nw, nh), interpolation=cv2.INTER_NEAREST)
    # Paste so the vest top aligns with model top and the vest bbox centres on x=0.
    bbox_cx_scaled = int(round((x - x0 + w / 2.0) * scale))
    bbox_top_scaled = int(round((y - y0) * scale))
    canvas = np.empty((PANEL_H, PANEL_W, 3), dtype=np.uint8)
    canvas[:, :] = BG
    tx = int(round(PANEL_W / 2.0 - bbox_cx_scaled))
    ty = int(round(PANEL_H / 2.0 - (TOP_Z - CENTER_Z) * PPM - bbox_top_scaled))
    # Clip paste rectangle.
    sx0, sy0 = max(0, -tx), max(0, -ty)
    dx0, dy0 = max(0, tx), max(0, ty)
    px = min(nw - sx0, PANEL_W - dx0)
    py = min(nh - sy0, PANEL_H - dy0)
    if px > 0 and py > 0:
        canvas[dy0:dy0 + py, dx0:dx0 + px] = crop[sy0:sy0 + py, sx0:sx0 + px]
        cm = np.zeros((PANEL_H, PANEL_W), np.uint8)
        cm[dy0:dy0 + py, dx0:dx0 + px] = crop_mask[sy0:sy0 + py, sx0:sx0 + px]
    else:
        cm = np.zeros((PANEL_H, PANEL_W), np.uint8)
    # Mark the reference outline: thick outer contour, thin hole contours.
    cnts, hier = cv2.findContours(cm, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    if hier is not None:
        for i, c in enumerate(cnts):
            if len(c) < 8:
                continue
            if hier[0][i][3] < 0:
                cv2.drawContours(canvas, [c], -1, (255, 178, 0), 5, cv2.LINE_AA)
            else:
                cv2.drawContours(canvas, [c], -1, (255, 214, 120), 2, cv2.LINE_AA)
    return canvas


def render_panel(block, body, cam):
    body_col = shade(body, *cam, BODY_BASE)
    gel_col = shade(block, *cam, GEL_BASE)
    img, painted = render_scene([(body, body_col), (block, gel_col)], cam)
    mask = mesh_mask(block, cam)
    cnts, hier = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    if hier is not None:
        for i, c in enumerate(cnts):
            if len(c) < 8:
                continue
            if hier[0][i][3] < 0:
                cv2.drawContours(img, [c], -1, (255, 178, 0), 5, cv2.LINE_AA)
            else:
                cv2.drawContours(img, [c], -1, (255, 214, 120), 2, cv2.LINE_AA)
    return img, painted


def label_panel(img, title, sub):
    bar = np.full((HEADER_H, img.shape[1], 3), 24, dtype=np.uint8)
    cv2.putText(bar, title, (16, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.85, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(bar, sub, (16, 58), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (200, 200, 200), 1, cv2.LINE_AA)
    # 100 mm scale bar bottom left
    bar_px = int(round(100.0 * PPM))
    y0 = img.shape[0] - 26
    cv2.line(img, (20, y0), (20 + bar_px, y0), (255, 255, 255), 3)
    for k in range(0, 101, 20):
        xx = 20 + int(round(k * PPM))
        cv2.line(img, (xx, y0 - 7), (xx, y0 + 5), (255, 255, 255), 1)
    cv2.putText(img, "100 mm", (20 + bar_px + 12, y0 + 5), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (235, 235, 235), 1, cv2.LINE_AA)
    return np.vstack([bar, img])


def main():
    rep = json.load(open(os.path.join(OUT, "blockout-d43.json")))
    prof = {k: np.asarray(v, float) for k, v in rep["profile"].items()}
    block = trimesh.load(os.path.join(OUT, "vest-blockout-d43.stl"), force="mesh")
    body = body_mesh(prof)
    refs = {
        "front": ref_panel(os.path.join(OUT, "ref", "front-crop.png"), "front"),
        "back": ref_panel(os.path.join(OUT, "ref", "back-crop.png"), "back"),
    }
    outs = []
    info = {"px_per_mm": PPM, "panel_px": [PANEL_W, PANEL_H], "outline_mark": "orange, reference and model",
            "pictures": []}
    for side, axis in (("front", "front"), ("back", "back")):
        cam = render_worker._camera(axis, None, None, up_axis="z")
        model_img, painted = render_panel(block, body, cam)
        left = label_panel(refs[side], "REFERENCE  " + side, "green gel outline marked orange")
        right = label_panel(model_img, "D43 BLOCKOUT  " + side, "outline marked orange  |  same scale 2.0 px/mm")
        sep = np.full((left.shape[0], 10, 3), 255, dtype=np.uint8)
        both = np.hstack([left, sep, right])
        top = np.full((48, both.shape[1], 3), 28, dtype=np.uint8)
        cv2.putText(top, "D43 blockout  |  reference vs model  |  front/back  |  2.0 px = 1 mm  |  orange = gel outline",
                    (16, 31), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (245, 245, 245), 2, cv2.LINE_AA)
        both = np.vstack([top, both])
        path = os.path.join(OUT, "pics", f"step8d43-compare-{side}.png")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        cv2.imwrite(path, cv2.cvtColor(both, cv2.COLOR_RGB2BGR))
        print("wrote", path, both.shape, "painted", painted)
        info["pictures"].append(os.path.relpath(path, ROOT))
    json.dump(info, open(os.path.join(OUT, "render-d43.json"), "w"), indent=2)


if __name__ == "__main__":
    main()
