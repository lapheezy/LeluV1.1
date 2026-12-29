"""H1.58 B2 round 15: clean the gel region with the hand-cut mask, bridge the
free ends, and count the bays.

    python3 net.py

Round 14's trace was polluted: the colour rule matched skin, hair, text and
background. The hand-cut mask `reference/lelu-vest-mask.png` is right for the
vest's outline, so the intersection of the two removes all of that in one step.

On the cleaned mask: skeleton, prune, free ends; bridge each free end that lies
within 8 mm of another free end or of the gel outline; then the bays are the
not-gel regions the bridged net closes off.

Writes `reference/lelu-vest-net.json`, `reference/lelu-vest-net-skeleton.png`
(skeleton over the painting) and `reference/lelu-vest-mask-clean.png` (the
cleaned gel mask beside the painting).
"""
import json
import os

import numpy as np
from PIL import Image, ImageDraw

import ref_mask as R

HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, "..", "reference")
SHEET = os.path.join(REF, "lelu-vest-sheet.png")
HAND = os.path.join(REF, "lelu-vest-mask.png")
VEST_HEIGHT_MM = 631.2
BRIDGE_MM = 8.0


def green_mask(path):
    img = np.asarray(Image.open(path).convert("RGB"), float) / 255.0
    return R.green(img)


def distance(m):
    """Distance to the edge of the gel, in pixels, by repeated erosion."""
    d = np.zeros(m.shape, float)
    cur = m.copy()
    r = 0
    while cur.any() and r < 80:
        r += 1
        p = np.pad(cur, 1, constant_values=False)
        cur = (p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
               & p[:-2, :-2] & p[:-2, 2:] & p[2:, :-2] & p[2:, 2:])
        d[cur] = r
    for _ in range(80):
        if (d > 0).all():
            break
        p = np.pad(d, 1, constant_values=0)
        near = np.maximum.reduce([p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
        d = np.where(d > 0, d, np.maximum(d, near - 1))
    return d


def thin(m):
    """Zhang-Suen thinning: a one-pixel centre line."""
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
            A = sum(((seq[i] == 0) & (seq[i + 1] == 1)).astype(np.uint8)
                    for i in range(8))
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
    out = []
    for y, x in pts:
        for c in out:
            if abs(c[0] - y) <= gap and abs(c[1] - x) <= gap:
                c[2] += 1
                break
        else:
            out.append([int(y), int(x), 1])
    return out


def line(a, b):
    """Bresenham points between two pixels."""
    y0, x0 = a
    y1, x1 = b
    pts = []
    dy, dx = abs(y1 - y0), abs(x1 - x0)
    sy = 1 if y0 < y1 else -1
    sx = 1 if x0 < x1 else -1
    err = dx - dy
    while True:
        pts.append((y0, x0))
        if y0 == y1 and x0 == x1:
            break
        e2 = 2 * err
        if e2 > -dy:
            err -= dy
            x0 += sx
        if e2 < dx:
            err += dx
            y0 += sy
    return pts


def bays(wall, shape, min_px=150):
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
        stack, cnt, sx, sy, ay, ax = [(y0, x0)], 0, 0, 0, 0, 0
        while stack:
            y, x = stack.pop()
            if not (0 <= y < shape[0] and 0 <= x < shape[1]) or not todo[y, x]:
                continue
            todo[y, x] = False
            cnt += 1
            sx += x
            sy += y
            ay, ax = min(ay, y), min(ax, x)
            stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
        if cnt >= min_px:
            out.append({"area_px": cnt, "centre": [int(sx / cnt), int(sy / cnt)],
                        "top": int(ay)})
    out.sort(key=lambda b: b["top"])
    for i, b in enumerate(out, 1):
        b["n"] = i
    out.sort(key=lambda b: -b["area_px"])
    return out


def main():
    x0, y0, x1, y1 = R.BOX
    whole = green_mask(SHEET)
    hand = np.asarray(Image.open(HAND).convert("L")) > 127
    gel = whole[y0:y1, x0:x1] & hand
    ys, xs = np.nonzero(gel)
    ox, oy = int(xs.min()), int(ys.min())
    gel = gel[oy:ys.max() + 1, ox:xs.max() + 1]
    h, w = gel.shape
    mm = VEST_HEIGHT_MM / h
    print(f"cleaned gel: {int(gel.sum())} px, box {w} x {h} px, 1 px = {mm:.3f} mm")

    crop = Image.open(SHEET).convert("RGB").crop((x0, y0, x1, y1)).crop(
        (ox, oy, ox + w, oy + h))
    side = Image.new("RGB", (w * 2 + 16, h), (60, 60, 60))
    side.paste(crop, (0, 0))
    side.paste(Image.fromarray((gel * 255).astype(np.uint8)).convert("RGB"), (w + 16, 0))
    side.save(os.path.join(REF, "lelu-vest-mask-clean.png"))

    d = distance(gel)
    ridge = (d >= np.maximum.reduce([
        np.roll(d, 1, 0), np.roll(d, -1, 0), np.roll(d, 1, 1), np.roll(d, -1, 1),
        np.roll(np.roll(d, 1, 0), 1, 1), np.roll(np.roll(d, 1, 0), -1, 1),
        np.roll(np.roll(d, -1, 0), 1, 1), np.roll(np.roll(d, -1, 0), -1, 1)])) & gel
    sk = thin(ridge | (d >= d.max() * 0.98))
    for _ in range(2):
        g = degree(sk)
        sk = sk & ~(g == 1)
    print(f"skeleton {int(sk.sum())} px")

    # free ends: skeleton tips. A tip is at the outline (or a junction) already if
    # the gel there is thin; the rest are breaks that must be bridged.
    ends = [tuple(p) for p in np.argwhere(sk & (degree(sk) == 1))]
    near_outline = [e for e in ends if d[e] <= 2]
    open_ends = [e for e in ends if d[e] > 2]
    print(f"free ends {len(ends)}: {len(near_outline)} at the outline, "
          f"{len(open_ends)} open (in gel thicker than 2 px)")

    # bridge open ends within 8 mm of another open end or of the skeleton
    limit = BRIDGE_MM / mm
    body = sk.copy()
    bridges = []
    used = set()
    for i, a in enumerate(open_ends):
        if i in used:
            continue
        best, bj = None, None
        for j in range(i + 1, len(open_ends)):
            if j in used:
                continue
            b = open_ends[j]
            dist = float(np.hypot(a[0] - b[0], a[1] - b[1]))
            if dist <= limit and (best is None or dist < best):
                best, bj = dist, j
        if bj is not None:
            b = open_ends[bj]
            used.add(i)
            used.add(bj)
            for p in line(a, b):
                body[p] = True
            bridges.append({"a_px": [int(a[1]), int(a[0])], "b_px": [int(b[1]), int(b[0])],
                            "mm": round(best * mm, 1),
                            "a_mm": [round(a[1] * mm, 1), round(a[0] * mm, 1)],
                            "b_mm": [round(b[1] * mm, 1), round(b[0] * mm, 1)]})
    for _ in range(2):
        g = degree(body)
        body = body & ~(g == 1)
    left = int((body & (degree(body) == 1)).sum())
    print(f"bridges {len(bridges)}; free ends left {left}")

    g = degree(body)
    jmask = body & (g >= 3)
    nodes = clusters([tuple(p) for p in np.argwhere(jmask)])
    print(f"junctions {len(nodes)}")
    piece, seen = body & ~jmask, np.zeros_like(body)
    strands = []
    for yy, xx in np.argwhere(piece):
        if seen[yy, xx] or not piece[yy, xx]:
            continue
        stack, pts = [(int(yy), int(xx))], []
        while stack:
            y, x = stack.pop()
            if seen[y, x] or not piece[y, x]:
                continue
            seen[y, x] = True
            pts.append((y, x))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ty, tx = y + dy, x + dx
                    if 0 <= ty < h and 0 <= tx < w and piece[ty, tx] and not seen[ty, tx]:
                        stack.append((ty, tx))
        if len(pts) >= 12:
            strands.append({"len_px": len(pts),
                            "width_mm": round(float(np.mean([d[y, x] for y, x in pts]) * 2 * mm), 1)})
    strands.sort(key=lambda s: -s["len_px"])
    ww = np.array([s["width_mm"] for s in strands])
    print(f"strands {len(strands)}: width mean {ww.mean():.1f} mm, median {np.median(ww):.1f}, "
          f"range {ww.min():.1f}-{ww.max():.1f} mm")

    # bays: close the hand cut's one-pixel breaks, fill the outline, and the
    # bays are what the filled outline holds and the gel does not
    from PIL import ImageFilter
    gim = Image.fromarray((gel * 255).astype(np.uint8))
    closed = np.asarray(gim.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))) > 127
    filled = R.fill_holes(closed, step=1)
    bay_mask = filled & ~closed
    bl, todo = [], bay_mask.copy()
    while todo.any():
        ys, xs = np.nonzero(todo)
        y0, x0 = int(ys[0]), int(xs[0])
        stack, cnt, sx, sy = [(y0, x0)], 0, 0, 0
        while stack:
            y, x = stack.pop()
            if not (0 <= y < h and 0 <= x < w) or not todo[y, x]:
                continue
            todo[y, x] = False
            cnt += 1
            sx += x
            sy += y
            stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
        if cnt >= 150:
            bl.append({"area_px": cnt, "centre": [int(sx / cnt), int(sy / cnt)],
                       "x_frac": round(sx / cnt / w, 3), "y_frac": round(sy / cnt / h, 3),
                       "area_frac": round(cnt / float(w * h), 4)})
    bl.sort(key=lambda b: -b["area_px"])
    for i, b in enumerate(bl, 1):
        b["n"] = i
    count_rule = [b for b in bl if b["area_px"] >= 0.0016 * w * h]
    big = [b for b in bl if b["area_frac"] >= 0.004]
    print(f"\nbays (close 1 px, fill, components): {len(bl)} >= 150 px; "
          f"{len(count_rule)} at the count rule (>= 0.0016 of box); {len(big)} large (>= 0.004)")
    print("   #  centre px     x/box  y/box   area px   area/box")
    for b in bl:
        print(f"  {b['n']:2d}  {b['centre'][0]:4d},{b['centre'][1]:4d}   "
              f"{b['x_frac']:.3f}  {b['y_frac']:.3f}   {b['area_px']:7d}   {b['area_frac']:.4f}")

    im = crop.copy()
    dr = ImageDraw.Draw(im)
    yy, xx = np.nonzero(body)
    for y, x in zip(yy, xx):
        dr.point((int(x), int(y)), fill=(255, 0, 255))
    for c in nodes:
        dr.ellipse([c[1] - 7, c[0] - 7, c[1] + 7, c[0] + 7], outline=(255, 255, 0), width=2)
    for br in bridges:
        dr.line([tuple(br["a_px"]), tuple(br["b_px"])], fill=(255, 60, 60), width=2)
    for b in bl:
        cx, cy = b["centre"]
        dr.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=(0, 220, 255))
    im.save(os.path.join(REF, "lelu-vest-net-skeleton.png"))

    with open(os.path.join(REF, "lelu-vest-net.json"), "w") as f:
        json.dump({"gel_px": int(gel.sum()), "box_px": [int(w), int(h)],
                   "px_mm": round(mm, 4), "height_mm": VEST_HEIGHT_MM,
                   "skeleton_px": int(body.sum()), "junctions": len(nodes),
                   "free_ends_before": len(ends), "free_ends_open_before": len(open_ends),
                   "bridges": bridges, "free_ends_left": left,
                   "strand_count": len(strands), "strands": strands,
                   "bays": bl}, f, indent=1)
    print("\nwrote reference/lelu-vest-net.json, lelu-vest-net-skeleton.png, lelu-vest-mask-clean.png")


if __name__ == "__main__":
    main()
