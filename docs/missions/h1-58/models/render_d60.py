#!/usr/bin/env python3
"""D45 pictures: front/back compares and 4 px/mm body views."""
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
import render_d43 as R
import render_d44 as R44
import render_worker

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d60")
PPM4 = 4.0
W4, H4 = 2400, 3000
CZ4 = 327.5


def body_mesh_d45(prof, shrink=0.0):
    """Torso mannequin using the same profile as the gel fit."""
    zs = np.arange(-45.0, 640.01, 2.5)
    xc = np.interp(zs, prof["zs"], prof["xc"])
    rx = np.interp(zs, prof["zs"], prof["rx"]) - shrink
    rx = np.maximum(rx, 78.0)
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
    b0 = len(verts)
    t0 = len(verts) + 1
    verts = np.vstack([verts, [xc[0], 0.0, zs[0]], [xc[-1], 0.0, zs[-1]]])
    for i in range(n):
        j = (i + 1) % n
        faces.append([b0, j, i])
        faces.append([t0, (len(zs) - 1) * n + i, (len(zs) - 1) * n + j])
    torso = trimesh.Trimesh(vertices=verts, faces=np.asarray(faces), process=False)
    neck = trimesh.creation.cylinder(radius=61.0, height=130.0, sections=48)
    neck.apply_translation([float(np.interp(540.0, prof["zs"], prof["xc"])), 0.0, 635.0])
    arms = []
    for sgn in (-1.0, 1.0):
        arm = trimesh.creation.cylinder(radius=46.0, height=430.0, sections=40)
        arm.apply_translation([sgn * 248.0, 2.0, 335.0])
        arms.append(arm)
    return trimesh.util.concatenate([torso, neck] + arms)


def render_scene4(meshes_colours, cam):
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
    centre = np.array([0.0, 0.0, CZ4])
    local = verts - centre
    sx = (local @ right) * PPM4 + W4 / 2.0
    sy = H4 / 2.0 - (local @ up) * PPM4
    depth = local @ forward
    img, painted = render_worker._rasterise(
        np.stack([sx[faces], sy[faces]], axis=-1),
        (depth[faces[:, 0]], depth[faces[:, 1]], depth[faces[:, 2]]),
        colours,
        W4,
        H4,
    )
    return img, painted


def shade_smooth(mesh, forward, right, up, base):
    """Vertex-averaged normals for the 4 px/mm views so small edge facets do not read as frills."""
    vn = np.asarray(mesh.vertex_normals, float)
    fa = np.asarray(mesh.faces, int)
    fn = vn[fa].mean(axis=1)
    ln = np.linalg.norm(fn, axis=1, keepdims=True)
    fn = fn / np.maximum(ln, 1e-12)
    l1 = -forward + 0.45 * up + 0.55 * right
    l2 = -forward - 0.20 * up - 0.55 * right
    l1 = l1 / np.linalg.norm(l1)
    l2 = l2 / np.linalg.norm(l2)
    a = np.abs(fn @ l1)
    b = np.abs(fn @ l2)
    inten = 0.76 + 0.16 * a + 0.08 * b
    return np.clip(inten[:, None] * base[None, :], 0, 255).astype(np.uint8)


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


def main():
    rep = json.load(open(os.path.join(OUT, "body-d60.json")))
    prof = {k: np.asarray(v, float) for k, v in rep["profile"].items()}
    block = trimesh.load(os.path.join(OUT, "vest-body-d60.stl"), force="mesh")
    body = body_mesh_d45(prof, shrink=6.0)
    refs = {
        "front": R.ref_panel(os.path.join(OUT, "ref", "front-crop.png"), "front"),
        "back": R.ref_panel(os.path.join(OUT, "ref", "back-crop.png"), "back"),
    }
    info = {"px_per_mm_compare": R.PPM, "px_per_mm_body": PPM4,
            "body_panel_px": [W4, H4],
            "outline_mark": "orange, reference and model",
            "hole_mark": "cyan, traced reference holes with opening numbers",
            "pictures": []}
    # Front and back compares at 2 px/mm.
    for side, axis in (("front", "front"), ("back", "back")):
        cam = render_worker._camera(axis, None, None, up_axis="z")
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
        left = R.label_panel(ref_img, "REFERENCE  " + side,
                             "orange = gel outline  |  cyan = traced holes")
        right = R.label_panel(model_img, "D60 BODY  " + side,
                              "orange = outline  |  cyan = traced holes  |  2.0 px/mm")
        sep = np.full((left.shape[0], 10, 3), 255, dtype=np.uint8)
        both = np.hstack([left, sep, right])
        top = np.full((48, both.shape[1], 3), 28, dtype=np.uint8)
        cv2.putText(top, "D60 body  |  reference vs model  |  front/back  |  2.0 px = 1 mm  |  orange = outline  |  cyan = traced holes",
                    (16, 31), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (245, 245, 245), 2, cv2.LINE_AA)
        both = np.vstack([top, both])
        path = os.path.join(OUT, "pics", f"step8d60-compare-{side}.png")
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
        body_col = shade_smooth(body, *cam, R.BODY_BASE)
        gel_col = shade_smooth(block, *cam, R.GEL_BASE)
        img, painted = render_scene4([(body, body_col), (block, gel_col)], cam)
        img = label_body(img, f"D60 BODY — {name}",
                         "real gel body  |  1.5 mm thick  |  4.0 px/mm  |  no beads, no gate")
        path = os.path.join(OUT, "pics", f"step8d60-body-{name}.png")
        cv2.imwrite(path, cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        print("wrote", path, img.shape, "painted", painted)
        info["pictures"].append(os.path.relpath(path, ROOT))

    # Two 8 px/mm shoulder close-ups, front and back; camera printed.
    PPM8 = 8.0; W8, H8, CZ8 = 2720, 820, 525.0
    for cname, axis in (("shoulders-front", "front"), ("shoulders-back", "back")):
        cam = render_worker._camera(axis, None, None, up_axis="z")
        print("closeup", cname, "camera", {"forward": [round(float(x), 3) for x in cam[0]], "right": [round(float(x), 3) for x in cam[1]], "up": [round(float(x), 3) for x in cam[2]], "px_per_mm": PPM8, "center_z": CZ8, "panel_px": [W8, H8]})
        body_col = shade_smooth(body, *cam, R.BODY_BASE)
        gel_col = shade_smooth(block, *cam, R.GEL_BASE)
        allv=[]; allf=[]; allc=[]; off=0
        for mesh, colour in [(body, body_col), (block, gel_col)]:
            v=np.asarray(mesh.vertices,float); f=np.asarray(mesh.faces,int)
            allv.append(v); allf.append(f+off); allc.append(colour); off+=len(v)
        verts=np.vstack(allv); faces=np.vstack(allf); colours=np.vstack(allc)
        forward,right,up=cam; centre=np.array([0.0,0.0,CZ8]); local=verts-centre
        sx=(local@right)*PPM8+W8/2.0; sy=H8/2.0-(local@up)*PPM8; depth=local@forward
        img,painted=render_worker._rasterise(np.stack([sx[faces],sy[faces]],axis=-1),(depth[faces[:,0]],depth[faces[:,1]],depth[faces[:,2]]),colours,W8,H8)
        bar=np.full((84,img.shape[1],3),24,dtype=np.uint8)
        cv2.putText(bar,f"D60 SHOULDERS - {cname} - 8.0 px/mm",(20,36),cv2.FONT_HERSHEY_SIMPLEX,1.0,(245,245,245),2,cv2.LINE_AA)
        cv2.putText(bar,"25 mm bands | 1.5 mm thick | camera printed in render-d60.json",(20,68),cv2.FONT_HERSHEY_SIMPLEX,0.65,(205,205,205),1,cv2.LINE_AA)
        img=np.vstack([bar,img])
        path=os.path.join(OUT,"pics",f"step8d60-{cname}.png")
        cv2.imwrite(path,cv2.cvtColor(img,cv2.COLOR_RGB2BGR)); print("wrote",path)
        info["pictures"].append(os.path.relpath(path,ROOT))
        info.setdefault("closeup_cameras",{})[cname]={"forward":[round(float(x),3) for x in forward],"right":[round(float(x),3) for x in right],"up":[round(float(x),3) for x in up],"px_per_mm":PPM8,"center_z":CZ8,"panel_px":[W8,H8]}
    json.dump(info, open(os.path.join(OUT, "render-d60.json"), "w"), indent=2)


if __name__ == "__main__":
    main()
