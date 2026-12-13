"""Probe the pendant side view: which part and material owns each pixel.

Phase 7: the side view showed a green and grey slot at the window's lower front.
Before any geometry changes, this rasteriser records, for every pixel, the part
name, the material name and the hit distance, using the same camera and the same
z-buffer order as lelu_render.render. It then prints the parts that show inside
the body silhouette, so the slot can be named instead of guessed.

Run:  python3 probe_pendant_side.py
"""

import math
import sys

import numpy as np

import render_views as rv
from build_pendant import build
from lelu_render import MATERIALS, MAT

W, H = 800, 1000          # same 4:5 aspect as the 1600 x 2000 shots, half size


def part_buffer(mesh, cam, W, H):
    """Depth, part index and material index per pixel, nearest wins."""
    rel = mesh.v - cam.eye
    d = np.maximum(rel @ cam.f, 1e-4)
    xc, yc = rel @ cam.r, rel @ cam.u
    aspect = W / H
    sx = (xc / (d * cam.t * aspect) * 0.5 + 0.5) * W
    sy = (0.5 - yc / (d * cam.t) * 0.5) * H

    names = [p[0] for p in mesh.parts]
    tpart = np.zeros(len(mesh.t), np.int32)
    for pi, (name, v0, vc, t0, tc) in enumerate(mesh.parts):
        tpart[t0:t0 + tc] = pi
    tmat = mesh.m

    zbuf = np.full((H, W), np.inf, np.float32)
    pbuf = np.full((H, W), -1, np.int32)
    mbuf = np.full((H, W), -1, np.int32)

    tri = mesh.t
    order = np.argsort(d[tri].mean(1))
    inv_z = 1.0 / np.maximum(d, 1e-6)
    for ti in order:
        a, b, c = tri[ti]
        x0, x1, x2 = sx[a], sx[b], sx[c]
        y0, y1, y2 = sy[a], sy[b], sy[c]
        px0 = int(max(0, math.floor(min(x0, x1, x2))))
        px1 = int(min(W - 1, math.ceil(max(x0, x1, x2))))
        py0 = int(max(0, math.floor(min(y0, y1, y2))))
        py1 = int(min(H - 1, math.ceil(max(y0, y1, y2))))
        if px1 < px0 or py1 < py0:
            continue
        area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(area) < 1e-12:
            continue
        ys, xs = np.mgrid[py0:py1 + 1, px0:px1 + 1]
        gx, gy = xs + 0.5, ys + 0.5
        w0 = ((x1 - gx) * (y2 - gy) - (x2 - gx) * (y1 - gy)) / area
        w1 = ((x2 - gx) * (y0 - gy) - (x0 - gx) * (y2 - gy)) / area
        w2 = 1.0 - w0 - w1
        inside = (w0 >= -1e-9) & (w1 >= -1e-9) & (w2 >= -1e-9)
        if not inside.any():
            continue
        iz = w0 * inv_z[a] + w1 * inv_z[b] + w2 * inv_z[c]
        zz = 1.0 / np.maximum(iz, 1e-12)
        sub = zbuf[py0:py1 + 1, px0:px1 + 1]
        win = inside & (zz < sub)
        if not win.any():
            continue
        sub[win] = zz[win]
        pbuf[py0:py1 + 1, px0:px1 + 1][win] = tpart[ti]
        mbuf[py0:py1 + 1, px0:px1 + 1][win] = tmat[ti]
    return pbuf, mbuf, names


def main():
    mesh = build().build()
    cam = rv.cam(90, 0, 105, (0, 24, 0))
    pbuf, mbuf, names = part_buffer(mesh, cam, W, H)

    print(f"side camera: az 90 el 0 dist 105 target (0, 24, 0)  {W}x{H}")
    print(f"parts={len(names)} tris={len(mesh.t):,}")
    print()
    uniq, counts = np.unique(pbuf[pbuf >= 0], return_counts=True)
    order = np.argsort(-counts)
    print("pixels per part (top 22):")
    for k in order[:22]:
        pi = int(uniq[k])
        print(f"  {counts[k]:6d} px  {names[pi]}")
    print()

    # the body silhouette: every pixel the frame or the bezel face owns
    body = np.zeros_like(pbuf, bool)
    for pi, nm in enumerate(names):
        if nm.startswith("PN-01") or nm.startswith("PN-02") or nm.startswith("PN-04"):
            body |= (pbuf == pi)
    ys, xs = np.where(body)
    print(f"body silhouette bbox: x {xs.min()}..{xs.max()}  y {ys.min()}..{ys.max()}")
    print()

    # pixels inside the silhouette that the frame does NOT own are openings
    frame = np.zeros_like(pbuf, bool)
    for pi, nm in enumerate(names):
        if nm.startswith("PN-01"):
            frame |= (pbuf == pi)
    ys_, xs_ = np.where(frame)
    x0, x1 = xs_.min(), xs_.max()
    y0, y1 = ys_.min(), ys_.max()
    inner = np.zeros_like(pbuf, bool)
    inner[y0:y1, x0:x1] = True
    opening = inner & (pbuf >= 0) & ~frame
    uy, ux = np.where(opening)
    if len(uy):
        print(f"non-frame pixels inside the frame bbox: {len(uy)}")
        print(f"  bbox x {ux.min()}..{ux.max()}  y {uy.min()}..{uy.max()}")
        pairs = {}
        for pi in np.unique(pbuf[opening]):
            nm = names[int(pi)]
            m = int(mbuf[opening][pbuf[opening] == pi][0])
            pairs.setdefault((nm, MATERIALS[m]["name"]), 0)
        for pi in np.unique(pbuf[opening]):
            key = names[int(pi)]
            sel = opening & (pbuf == pi)
            m = int(mbuf[sel][0])
            print(f"  {int(sel.sum()):5d} px  part '{key}'  material '{MATERIALS[m]['name']}'")
    print()

    # an ASCII map of the lower half, one char per 8 x 8 pixels
    print("map of the lower front (each cell 8x8 px, y grows down):")
    legend = {}
    for pi, nm in enumerate(names):
        if (pbuf == pi).any():
            legend[pi] = nm.split()[0][:3] + nm.split()[1][0] if len(nm.split()) > 1 else nm[:4]
    rows = []
    for yy in range(y0, min(H, y1 + 1), 8):
        row = ""
        for xx in range(x0, min(W, x1 + 1), 8):
            pi = pbuf[yy, xx]
            row += "." if pi < 0 else legend.get(int(pi), "?")[0]
        rows.append(row)
    for i, r in enumerate(rows):
        print(f"{y0 + i * 8:5d} {r}")


if __name__ == "__main__":
    main()
