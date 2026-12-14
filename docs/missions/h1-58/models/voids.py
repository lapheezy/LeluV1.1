"""H1.58 B2 round 13: the sheet's own openings, taken from the mask.

    python3 voids.py

The web was cut from ovals placed by a seeded layout: 17 small ovals where the
sheet has large torn shapes. This reads every void that is fully enclosed by
gel in `reference/lelu-vest-mask.png`, and keeps each one as its own raster plus
its box, its area, its centre and a traced outline, in fractions of the vest's
box. The build then cuts exactly those shapes through the web, so the openings
are the sheet's openings and not an approximation of them.

Writes `reference/lelu-vest-voids.json` and draws them on the mask for checking.
"""
import json
import os

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "reference")
MASK = os.path.join(OUT, "lelu-vest-mask.png")


def find_voids(m, step=2, min_px=60):
    """Every dark region enclosed by gel: the vest's openings, at the count's scale.

    `fidelity.count_holes` counts at step 2, and on the full-resolution mask the
    openings are not closed: the hand cut leaves 1-pixel breaks in the thin
    strands, and a flood from the border reaches into every opening. At step 2
    the same breaks close and the count is 17 on the sheet and 18 on the model,
    so the shapes are read here at that scale and scaled back afterwards. Each
    void keeps its box, its area, its centre and a traced outline, in fractions
    of the vest's box, and its own raster for the cut.
    """
    import ref_mask as R
    h, w = m.shape
    solid = R.fill_holes(m, step=step)
    voids = solid & ~m          # what the filled outline holds and the gel does not
    hs, ws = voids.shape
    out = []
    todo = voids.copy()
    while todo.any():
        ys, xs = np.nonzero(todo)
        y0, x0 = int(ys[0]), int(xs[0])
        a, b, c, d = x0, y0, x0, y0
        stack = [(y0, x0)]
        blob = np.zeros_like(todo)
        while stack:
            y, x = stack.pop()
            if not todo[y, x]:
                continue
            todo[y, x] = False
            blob[y, x] = True
            a, b, c, d = min(a, x), min(b, y), max(c, x), max(d, y)
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                yy, xx = y + dy, x + dx
                if 0 <= yy < hs and 0 <= xx < ws and todo[yy, xx]:
                    stack.append((yy, xx))
        area = int(blob.sum())
        if area < min_px // (step * step):
            continue
        sub = blob[b:d + 1, a:c + 1]
        left = np.argmax(sub, axis=1)
        right = sub.shape[1] - 1 - np.argmax(sub[:, ::-1], axis=1)
        poly = ([(int(left[i]), i) for i in range(sub.shape[0])]
                + [(int(right[i]), i) for i in range(sub.shape[0] - 1, -1, -1)])
        rows = np.nonzero(sub.any(1))[0]
        out.append({"x0": int(a * step), "y0": int(b * step),
                    "x1": int((c + 1) * step), "y1": int((d + 1) * step),
                    "area_px": area * step * step,
                    "centre_norm": [round((a + c + 1) * step / 2.0 / w, 4),
                                    round((b + d + 1) * step / 2.0 / h, 4)],
                    "size_norm": [round((c - a + 1) * step / w, 4),
                                  round((d - b + 1) * step / h, 4)],
                    "poly": [[int(px * step), int(py * step)] for px, py in poly],
                    "raster": sub.astype(np.uint8).tolist()})
    out.sort(key=lambda v: (v["y0"], v["x0"]))
    return out, w, h


def main():
    m = np.asarray(Image.open(MASK).convert("L")) > 127
    voids, w, h = find_voids(m)
    print(f"mask {w} x {h}: {len(voids)} voids fully enclosed by gel")
    print("\n  #  centre (x%, y%)      size (w%, h%)     area px   box px")
    for i, v in enumerate(voids, 1):
        cx, cy = v["centre_norm"]
        sw, sh = v["size_norm"]
        print(f"  {i:2d}  {cx:.3f}, {cy:.3f}    {sw:.3f}, {sh:.3f}    "
              f"{v['area_px']:6d}   ({v['x0']},{v['y0']})-({v['x1']},{v['y1']})")

    im = Image.open(MASK).convert("RGB")
    d = ImageDraw.Draw(im)
    for v in voids:
        d.rectangle([v["x0"], v["y0"], v["x1"], v["y1"]], outline=(255, 0, 0))
        pts = [(x + v["x0"], y + v["y0"]) for x, y in v["poly"]]
        d.line(pts + [pts[0]], fill=(0, 255, 255))
    im.save(os.path.join(OUT, "lelu-vest-voids-marked.png"))
    with open(os.path.join(OUT, "lelu-vest-voids.json"), "w") as f:
        json.dump({"mask": "reference/lelu-vest-mask.png", "width_px": w,
                   "height_px": h, "count": len(voids), "voids": voids}, f)
    print(f"\nwrote {os.path.join(OUT, 'lelu-vest-voids.json')}")
    print(f"wrote {os.path.join(OUT, 'lelu-vest-voids-marked.png')}")


if __name__ == "__main__":
    main()
