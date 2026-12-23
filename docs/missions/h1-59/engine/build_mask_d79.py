#!/usr/bin/env python3
"""D79 corrected back reference mask: include the whole gel vest, both sides and all hem drips."""
import json, os, sys
import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
REF_BACK = os.path.join(ROOT, "docs/missions/h1-58/reference/vest-reference-pack/refpack-06-back-elevation.jpg")
FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d79-fast")
os.makedirs(FAST, exist_ok=True)


def build(path):
    img = cv2.imread(path)
    b, g, r = img[:, :, 0].astype(float), img[:, :, 1].astype(float), img[:, :, 2].astype(float)
    raw = ((g > r * 1.06) & (g > b * 1.20) & (g > 35)).astype(np.uint8) * 255
    # close small gaps inside the gel, then keep every gel component of useful size
    closed = cv2.morphologyEx(raw, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8), iterations=2)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(closed, 8)
    keep = np.zeros_like(closed)
    comps = []
    for i in range(1, n):
        area = int(stats[i, cv2.CC_STAT_AREA])
        if area >= 25:
            keep[lab == i] = 255
            comps.append({"label": i, "area_px": area, "bbox_xywh": [int(v) for v in stats[i, :4]]})
    # fill external contours of each kept component, also filling interior bead holes only
    # where they are not background shirt: keep the actual green holes open.
    # Outline mask uses green material only; fill small holes < 40 px to remove bead highlights.
    inv = 255 - keep
    n2, lab2, st2, _ = cv2.connectedComponentsWithStats(inv, 8)
    mask = keep.copy()
    for i in range(1, n2):
        x, y, w, h, area = st2[i]
        if area < 40 and x > 0 and y > 0 and x + w < mask.shape[1] and y + h < mask.shape[0]:
            mask[lab2 == i] = 255
    return img, raw, mask, comps


def main():
    img, raw, mask, comps = build(REF_BACK)
    # mask image (white gel on black)
    cv2.imwrite(os.path.join(FAST, "D79-back-corrected-mask.png"), mask)
    # overlay: green tint on gel mask plus yellow outline on the photo
    ov = img.copy()
    ov[mask > 0] = (0.45 * ov[mask > 0] + 0.55 * np.array([0, 230, 255])).astype(np.uint8)
    cs, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(ov, cs, -1, (0, 255, 255), 2)
    cv2.imwrite(os.path.join(FAST, "D79-back-mask-on-photo.png"), ov)
    ys, xs = np.where(mask > 0)
    print("image", img.shape, "raw_px", int((raw > 0).sum()), "mask_px", int((mask > 0).sum()), "components", len(comps))
    print("mask bbox px", int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max()))
    print("largest comps", sorted(comps, key=lambda c: -c["area_px"])[:8])
    # row spans of mask in raw pixel rows near bottom 20% (drip zone)
    H = mask.shape[0]
    for yy in range(int(H * 0.78), H, max(1, H // 70)):
        xx = np.where(mask[yy] > 0)[0]
        if len(xx):
            print("row", yy, "span", int(xx.min()), int(xx.max()), "n", len(xx), "segments", int(np.sum(np.diff(xx) > 1) + 1))
    json.dump({"image": img.shape, "components": comps, "mask_px": int((mask > 0).sum()), "mask_bbox_px": [int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())]},
              open(os.path.join(FAST, "back-mask-d79-report.json"), "w"), indent=2)


if __name__ == "__main__":
    main()
