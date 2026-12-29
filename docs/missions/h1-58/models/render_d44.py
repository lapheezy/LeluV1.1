#!/usr/bin/env python3
"""D44 blockout pictures: reference and render side by side, traced holes marked."""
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
import render_worker

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d44")


def render_panel_d44(block, body, cam):
    body_col = R.shade(body, *cam, R.BODY_BASE)
    gel_col = R.shade(block, *cam, R.GEL_BASE)
    img, painted = R.render_scene([(body, body_col), (block, gel_col)], cam)
    mask = R.mesh_mask(block, cam)
    cnts, hier = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    if hier is not None:
        for i, c in enumerate(cnts):
            if len(c) < 8:
                continue
            if hier[0][i][3] < 0:
                cv2.drawContours(img, [c], -1, (255, 178, 0), 5, cv2.LINE_AA)
    return img, painted


def draw_traced_holes(img, openings, panel):
    for o in openings:
        if o["panel"] != panel:
            continue
        pts = np.asarray(o["polygon_xz_mm"], float)
        sx = -1.0 if panel == "back" else 1.0
        px = R.PANEL_W / 2.0 + sx * pts[:, 0] * R.PPM
        py = R.PANEL_H / 2.0 - (pts[:, 1] - R.CENTER_Z) * R.PPM
        poly = np.round(np.column_stack([px, py])).astype(np.int32)
        cv2.polylines(img, [poly], True, (0, 255, 255), 2, cv2.LINE_AA)
        cx = R.PANEL_W / 2.0 + sx * o["centre_xz_mm"][0] * R.PPM
        cy = R.PANEL_H / 2.0 - (o["centre_xz_mm"][1] - R.CENTER_Z) * R.PPM
        cv2.putText(img, str(o["opening"]), (int(cx) - 8, int(cy) + 5),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 2, cv2.LINE_AA)
    return img


def main():
    rep = json.load(open(os.path.join(OUT, "blockout-d44.json")))
    prof = {k: np.asarray(v, float) for k, v in rep["profile"].items()}
    block = trimesh.load(os.path.join(OUT, "vest-blockout-d44.stl"), force="mesh")
    body = R.body_mesh(prof)
    refs = {
        "front": R.ref_panel(os.path.join(OUT, "ref", "front-crop.png"), "front"),
        "back": R.ref_panel(os.path.join(OUT, "ref", "back-crop.png"), "back"),
    }
    info = {"px_per_mm": R.PPM, "panel_px": [R.PANEL_W, R.PANEL_H],
            "outline_mark": "orange, reference and model",
            "hole_mark": "cyan, traced reference holes with opening numbers",
            "pictures": []}
    for side, axis in (("front", "front"), ("back", "back")):
        cam = render_worker._camera(axis, None, None, up_axis="z")
        model_img, painted = render_panel_d44(block, body, cam)
        ref_img = draw_traced_holes(refs[side].copy(), rep["opening_table"], side)
        model_img = draw_traced_holes(model_img, rep["opening_table"], side)
        left = R.label_panel(ref_img, "REFERENCE  " + side,
                             "orange = gel outline  |  cyan = traced holes")
        right = R.label_panel(model_img, "D44 BLOCKOUT  " + side,
                              "orange = outline  |  cyan = traced holes  |  2.0 px/mm")
        sep = np.full((left.shape[0], 10, 3), 255, dtype=np.uint8)
        both = np.hstack([left, sep, right])
        top = np.full((48, both.shape[1], 3), 28, dtype=np.uint8)
        cv2.putText(top, "D44 blockout  |  reference vs model  |  front/back  |  2.0 px = 1 mm  |  orange = outline  |  cyan = traced holes",
                    (16, 31), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (245, 245, 245), 2, cv2.LINE_AA)
        both = np.vstack([top, both])
        path = os.path.join(OUT, "pics", f"step8d44-compare-{side}.png")
        cv2.imwrite(path, cv2.cvtColor(both, cv2.COLOR_RGB2BGR))
        print("wrote", path, both.shape, "painted", painted)
        info["pictures"].append(os.path.relpath(path, ROOT))
    json.dump(info, open(os.path.join(OUT, "render-d44.json"), "w"), indent=2)


if __name__ == "__main__":
    main()
