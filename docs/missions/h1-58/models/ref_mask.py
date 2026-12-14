"""H1.58 B2 round 4: cut the sheet's worn vest into one clean mask.

    python3 ref_mask.py

The mask is the vest only: no background, no shadow, no model, no other panel
of the sheet. The cut is made in two steps, both checked by eye:

  KEY    the gel's colour, on the whole sheet, so skin, cloth, shadow and
         lettering never enter
  PICK   the one gel component that is the worn front view (its box is written
         below, from looking at the sheet)

Then its enclosed openings are filled, so what remains is the vest's outline
and nothing inside it. That outline is what round 4 is measured against.

Writes:
  ../reference/lelu-vest-mask.png          white vest on black, the mask itself
  ../reference/lelu-vest-mask-overlay.png  the sheet crop with the outline drawn
"""
import json
import os

import numpy as np
from PIL import Image, ImageDraw

import fidelity as F

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "reference")
SHEET = os.path.join(OUT, "lelu-vest-sheet.png")

# the worn front view on the sheet, read off the picture by eye
BOX = (618, 1296, 1242, 2121)


def green(rgb):
    """The gel's colour: green dominant over red, well clear of blue."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    return (g > 1.10 * r) & (g > 1.35 * b) & (g > 0.32)


def fill_holes(m, step=2):
    """Fill every enclosed void, so only the outer outline remains."""
    h, w = m.shape
    small = np.pad(m, 2, constant_values=False)[::step, ::step]
    free = ~small
    seen = np.zeros_like(free)
    stack = ([(y, x) for y in (0, small.shape[0] - 1) for x in range(small.shape[1])
              if free[y, x]]
             + [(y, x) for x in (0, small.shape[1] - 1)
                for y in range(small.shape[0]) if free[y, x]])
    while stack:
        y, x = stack.pop()
        if seen[y, x] or not free[y, x]:
            continue
        seen[y, x] = True
        if y > 0:
            stack.append((y - 1, x))
        if y + 1 < small.shape[0]:
            stack.append((y + 1, x))
        if x > 0:
            stack.append((y, x - 1))
        if x + 1 < small.shape[1]:
            stack.append((y, x + 1))
    holes = free & ~seen          # free pixels the border flood never reached
    big = np.repeat(np.repeat(holes, step, 0), step, 1)
    # small[0] is the pad, i.e. original pixel 0 - 2, so shift by the pad
    solid = m | big[2:2 + h, 2:2 + w]
    return solid


def vest_component(whole, box):
    """The gel component that fills the worn front view, at full resolution."""
    lab, _ = F._components(green(whole), 3)
    cx = (box[0] + box[2]) // 2 // 3
    cy = (box[1] + box[3]) // 2 // 3
    k = int(lab[cy, cx])
    if k < 0:                      # the middle of the box fell in an opening
        ys, xs = np.nonzero(lab >= 0)
        k = int(lab[ys[len(ys) // 2], xs[len(xs) // 2]])
    return np.repeat(np.repeat(lab == k, 3, 0), 3, 1)[:whole.shape[0], :whole.shape[1]]


def widths(m, steps=20):
    """Width of the outline at every 5 % of the height, in px and as a fraction."""
    ys, xs = np.nonzero(m)
    y0, y1 = int(ys.min()), int(ys.max())
    H = max(y1 - y0, 1)
    out = []
    for i in range(steps + 1):
        y = min(int(round(y0 + H * i / steps)), y1)
        row = np.nonzero(m[y])[0]
        out.append((i * 100 // steps,
                    int(row.max() - row.min() + 1) if row.size else 0,
                    int(row.min()) if row.size else -1,
                    int(row.max()) if row.size else -1))
    return out, H


def main():
    im = Image.open(SHEET).convert("RGB")
    whole = np.asarray(im, np.float64) / 255.0
    vest = vest_component(whole, BOX)
    body = vest[BOX[1]:BOX[3], BOX[0]:BOX[2]]
    solid = fill_holes(body)
    H, W = solid.shape

    ys, xs = np.nonzero(solid)
    x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())
    Image.fromarray((solid[y0:y1 + 1, x0:x1 + 1] * 255).astype(np.uint8)).save(
        os.path.join(OUT, "lelu-vest-mask.png"))

    crop = im.crop(BOX)
    ov = crop.copy()
    d = ImageDraw.Draw(ov)
    for y in range(y0, y1 + 1):
        row = np.nonzero(solid[y])[0]
        if row.size:
            for xx in (int(row.min()), int(row.min()) + 1,
                       int(row.max()) - 1, int(row.max())):
                d.point((xx, y), fill=(0, 255, 255))
    for i in range(21):
        y = int(round(y0 + (y1 - y0) * i / 20))
        d.line([(0, y), (10, y)], fill=(255, 0, 255))
        d.text((13, max(0, y - 4)), f"{i * 5}", fill=(255, 0, 255))
    ov.save(os.path.join(OUT, "lelu-vest-mask-overlay.png"))

    print(f"vest box on the sheet {BOX}  {BOX[2] - BOX[0]} x {BOX[3] - BOX[1]} px")
    print(f"invest box        x{x0}..{x1} y{y0}..{y1}   gel {int(body.sum())} px, "
          f"filled {int(solid.sum())} px")
    rows, H = widths(solid)
    # the table the model is built and judged against, so the numbers in the
    # build are the measured ones and not a copy typed by hand
    json_out = os.path.join(OUT, "lelu-vest-profile.json")
    with open(json_out, "w") as f:
        json.dump({"source": "reference/lelu-vest-sheet.png", "box": list(BOX),
                   "height_px": H,
                   "widths": [{"height_pct": pc, "width_px": w,
                               "width_over_height": round(w / H, 4)}
                              for pc, w, _, _ in rows]}, f, indent=1)
    print(f"wrote {json_out}")
    # round 10: the same measurement at every 1 %, which is the table the front
    # panel is lofted through
    rows1, _ = widths(solid, 100)
    j1 = os.path.join(OUT, "lelu-vest-profile-1pct.json")
    with open(j1, "w") as f:
        json.dump({"source": "reference/lelu-vest-sheet.png", "box": list(BOX),
                   "height_px": H,
                   "widths": [{"height_pct": pc, "width_px": w,
                               "width_over_height": round(w / H, 4)}
                              for pc, w, _, _ in rows1]}, f, indent=1)
    print(f"wrote {j1}")
    print(f"\nheight {H} px (shoulder line to the end of the drips)")
    print("\n  height%   width px   width/H")
    for pc, w, a, b in rows:
        print(f"   {pc:3d}      {w:5d}      {w / H:.3f}")


if __name__ == "__main__":
    main()
