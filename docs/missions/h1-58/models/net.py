"""H1.58 B2 round 14: the vest is a net of strands, so read its strands.

    python3 net.py

Round 13 showed the openings run out to the silhouette edge: the gel is not a
panel with holes punched in it, it is a network of strands joined at the
shoulders and the hem with open bays between them. So the shape to build from is
the network, not the panel.

This segments the worn view by the gel colour, takes the centre line of the gel
(acuity-preserving Zhang-Suen thinning of the distance transform's ridge), and
reads:

  * strands - the skeleton's edges, with their mean width in mm;
  * junctions - the skeleton's points where three or more strands meet;
  * bays - the regions the skeleton closes off, with area as a fraction of the
    vest's box.

It writes `reference/lelu-vest-net.json` and draws the skeleton over the
painting as `reference/lelu-vest-net-skeleton.png`, so the trace can be looked
at and checked against the picture.

No scipy and no skimage in this workspace, so the distance transform and the
thinning are written out here.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

import ref_mask as R

HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, "..", "reference")
SHEET = os.path.join(REF, "lelu-vest-sheet.png")
VEST_HEIGHT_MM = 631.2      # round 11's fixed height, shoulder to longest drip


def gel_mask(path):
    img = np.asarray(Image.open(path).convert("RGB"), float) / 255.0
    return R.green(img)


def distance(m):
    """Distance to the edge of the gel, in pixels, by repeated erosion (numpy only)."""
    d = np.zeros(m.shape, float)
    cur = m.copy()
    r = 0
    while cur.any() and r < 60:
        r += 1
        p = np.pad(cur, 1, constant_values=False)
        cur = (p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
               & p[:-2, :-2] & p[:-2, 2:] & p[2:, :-2] & p[2:, 2:])
        d[cur] = r
    # give the pixels the erosion removed their own nearest value
    for _ in range(60):
        filled = d > 0
        if filled.all():
            break
        p = np.pad(d, 1, constant_values=0)
        near = np.maximum.reduce([p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
        d = np.where(filled, d, np.maximum(d, near - 1))
    return d


def thin(m):
    """Zhang-Suen thinning: a one-pixel centre line of a binary shape."""
    img = m.astype(np.uint8).copy()
    for _ in range(80):
        changed = False
        for step in (0, 1):
            p = np.pad(img, 1)
            P2, P3, P4 = p[:-2, 1:-1], p[:-2, 2:], p[1:-1, 2:]
            P5, P6, P7 = p[2:, 2:], p[2:, 1:-1], p[2:, :-2]
            P8, P9 = p[1:-1, :-2], p[:-2, :-2]
            B = P2 + P3 + P4 + P5 + P6 + P7 + P8 + P9
            seq = [P2, P3, P4, P5, P6, P7, P8, P9, P2]
            A = sum(((seq[i] == 0) & (seq[i + 1] == 1)).astype(np.uint8) for i in range(8))
            if step == 0:
                cond = (P2 * P4 * P6 == 0) & (P4 * P6 * P8 == 0)
            else:
                cond = (P2 * P4 * P8 == 0) & (P2 * P6 * P8 == 0)
            drop = (img == 1) & (B >= 2) & (B <= 6) & (A == 1) & cond
            if drop.any():
                img[drop] = 0
                changed = True
        if not changed:
            break
    return img.astype(bool)


def degree(sk):
    p = np.pad(sk, 1).astype(np.uint8)
    n = (p[:-2, :-2] + p[:-2, 1:-1] + p[:-2, 2:] + p[1:-1, :-2] + p[1:-1, 2:]
         + p[2:, :-2] + p[2:, 1:-1] + p[2:, 2:])
    return n * sk


def clusters(pts, gap=6):
    """Group skeleton points that are near each other into one node."""
    out = []
    for y, x in pts:
        for c in out:
            if abs(c[0] - y) <= gap and abs(c[1] - x) <= gap:
                c[2] += 1
                break
        else:
            out.append([int(y), int(x), 1])
    return out


def bays(sk, m, shape):
    """The regions the skeleton closes off: flood the outside, the rest is bay."""
    wall = sk | ~m
    seen = np.zeros(shape, bool)
    stack = [(0, 0)]
    while stack:
        y, x = stack.pop()
        if not (0 <= y < shape[0] and 0 <= x < shape[1]) or seen[y, x] or wall[y, x]:
            continue
        seen[y, x] = True
        stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    inside = ~seen & ~wall
    out, todo = [], inside.copy()
    while todo.any():
        ys, xs = np.nonzero(todo)
        y0, x0 = int(ys[0]), int(xs[0])
        stack, cnt, sx, sy = [(y0, x0)], 0, 0, 0
        while stack:
            y, x = stack.pop()
            if not (0 <= y < shape[0] and 0 <= x < shape[1]) or not todo[y, x]:
                continue
            todo[y, x] = False
            cnt += 1
            sx += x
            sy += y
            stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
        if cnt >= 150:
            out.append({"area_px": cnt, "centre": [int(sx / cnt), int(sy / cnt)]})
    out.sort(key=lambda b: -b["area_px"])
    return out


def main():
    # the worn view only: the whole sheet holds nine gel pictures and green text,
    # and a colour key over all of it counts text as strands
    whole = gel_mask(SHEET)
    x0, y0, x1, y1 = R.BOX
    m = whole[y0:y1, x0:x1]
    ys, xs = np.nonzero(m)
    m = m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    h, w = m.shape
    mm = VEST_HEIGHT_MM / h
    print(f"gel region {w} x {h} px, 1 px = {mm:.3f} mm")

    d = distance(m)
    ridge = (d >= np.maximum.reduce([
        np.roll(d, 1, 0), np.roll(d, -1, 0), np.roll(d, 1, 1), np.roll(d, -1, 1),
        np.roll(np.roll(d, 1, 0), 1, 1), np.roll(np.roll(d, 1, 0), -1, 1),
        np.roll(np.roll(d, -1, 0), 1, 1), np.roll(np.roll(d, -1, 0), -1, 1)])) & m
    sk = thin(ridge | (d >= d.max() * 0.98))

    # prune the thinning's short spurs: they are one-pixel hairs, not strands
    for _ in range(2):
        g = degree(sk)
        sk = sk & ~(g == 1)
    deg = degree(sk)
    ends = np.argwhere(sk & (deg == 1))
    jmask = sk & (deg >= 3)
    nodes = clusters([tuple(p) for p in np.argwhere(jmask)])
    print(f"skeleton points after spur pruning {int(sk.sum())}")
    print(f"free ends {len(ends)}, junctions {len(nodes)}")

    # a strand is a piece of skeleton between two junctions or ends
    body = sk & ~jmask
    seen = np.zeros_like(body)
    strands = []
    for y0, x0 in np.argwhere(body):
        if seen[y0, x0] or not body[y0, x0]:
            continue
        stack, pts = [(int(y0), int(x0))], []
        while stack:
            y, x = stack.pop()
            if seen[y, x] or not body[y, x]:
                continue
            seen[y, x] = True
            pts.append((y, x))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < h and 0 <= xx < w and body[yy, xx] and not seen[yy, xx]:
                        stack.append((yy, xx))
        if len(pts) >= 12:
            ww = float(np.mean([d[y, x] for y, x in pts]) * 2 * mm)
            strands.append({"len_px": len(pts), "width_mm": round(ww, 1),
                            "centre": [int(np.mean([p[1] for p in pts])),
                                       int(np.mean([p[0] for p in pts]))]})
    strands.sort(key=lambda s: -s["len_px"])
    ww = np.array([s["width_mm"] for s in strands])
    print(f"strands {len(strands)}: width mean {ww.mean():.1f} mm, "
          f"median {np.median(ww):.1f}, range {ww.min():.1f}-{ww.max():.1f} mm")
    print("longest 8 strands (centre px, length px, width mm):")
    for s in strands[:8]:
        print(f"   {s['centre'][0]:4d},{s['centre'][1]:4d}   {s['len_px']:4d} px   "
              f"{s['width_mm']:5.1f} mm")

    # close the bays: the skeleton as a wall, thickened so no bay leaks out
    wall = sk.copy()
    for _ in range(3):
        p = np.pad(wall, 1)
        wall = (p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:] | wall)
    bl = bays(wall, m, (h, w))
    box = float(h * w)
    print(f"\nbays the walled net closes off: {len(bl)} (area >= 150 px)")
    print("   #  centre px       area px   area / vest box")
    for i, b in enumerate(bl, 1):
        print(f"  {i:2d}  {b['centre'][0]:4d},{b['centre'][1]:4d}   "
              f"{b['area_px']:7d}   {b['area_px'] / box:.4f}")

    im = Image.open(SHEET).convert("RGB").crop((x0, y0, x1, y1))
    ys2, xs2 = np.nonzero(whole[y0:y1, x0:x1])
    im = im.crop((int(xs2.min()), int(ys2.min()),
                  int(xs2.max()) + 1, int(ys2.max()) + 1))
    d_ = ImageDraw.Draw(im)
    yy, xx = np.nonzero(sk)
    for y, x in zip(yy[::1], xx[::1]):
        d_.point((int(x), int(y)), fill=(255, 0, 255))
    for c in nodes:
        d_.ellipse([c[1] - 7, c[0] - 7, c[1] + 7, c[0] + 7], outline=(255, 255, 0), width=2)
    for b in bl:
        cx, cy = b["centre"]
        d_.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=(0, 200, 255))
    im.save(os.path.join(REF, "lelu-vest-net-skeleton.png"))

    with open(os.path.join(REF, "lelu-vest-net.json"), "w") as f:
        json.dump({"source": "reference/lelu-vest-sheet.png",
                   "gel_rule": "ref_mask.green", "box_px": [int(w), int(h)],
                   "px_mm": round(mm, 4), "height_mm": VEST_HEIGHT_MM,
                   "skeleton_px": int(sk.sum()),
                   "free_ends": int(len(ends)), "junctions": len(nodes),
                   "junction_px": [[int(c[1]), int(c[0])] for c in nodes],
                   "strand_count": len(strands),
                   "strands": strands,
                   "bays": bl}, f, indent=1)
    print("\nwrote reference/lelu-vest-net.json")
    print("wrote reference/lelu-vest-net-skeleton.png")


if __name__ == "__main__":
    main()
