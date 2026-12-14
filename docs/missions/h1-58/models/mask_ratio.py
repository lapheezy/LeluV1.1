"""H1.58 B2 round 12: the render's mask, built by the sheet's own rule.

    python3 mask_ratio.py ../views/phaseb-27-01-front.png

The sheet was cut to the vest alone: the gel's colour, the largest connected
piece, its own box. The same three steps on a render give the same thing, and
that is worth stating because it was doubted for six rounds: the grey display
form, the black dock, the black webbing and the buckles are **not** gel-coloured,
so the colour key leaves them out. What the key keeps is the vest: one connected
web plus the drips that hang from it.

Prints, for the sheet and the render, the box, the body's top row (the shoulder
line, the same rule on both), the chest width at 20 % of the height, and the
ratio of the two. The ratio is the number the bands depend on.
"""
import os
import sys

import numpy as np
from PIL import Image

import fidelity as F
import outline_table as OT
import ref_mask as R

HERE = os.path.dirname(os.path.abspath(__file__))
SHEET_MASK = os.path.join(HERE, "..", "reference", "lelu-vest-mask.png")


def vest_mask(path):
    """The vest's own material only, cropped to its own box."""
    img = np.asarray(Image.open(path).convert("RGB"), float) / 255.0
    m = F.largest(R.green(img), 3)
    ys, xs = np.nonzero(m)
    return m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def ratio(m, pc=0.20):
    t = OT.body_top(m)
    H = m.shape[0] - t
    row = m[t + int(pc * H)]
    xs = np.nonzero(row)[0]
    W = int(xs.max() - xs.min() + 1) if xs.size else 0
    return W, H, (W / H if H else 0.0), t


def main():
    render = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        HERE, "..", "views", "phaseb-27-01-front.png")
    sheet = np.asarray(Image.open(SHEET_MASK).convert("L")) > 127
    rows = [("sheet (reference)", sheet), (os.path.basename(render), vest_mask(render))]
    print("mask                 box          body top   chest px  height px   chest/height")
    for name, m in rows:
        W, H, r, t = ratio(m)
        print(f"{name:20s} {m.shape[1]:4d}x{m.shape[0]:<4d}  {t:8d}   {W:7d}  {H:8d}   {r:.3f}")
    ws = ratio(rows[0][1])[2]
    wr = ratio(rows[1][1])[2]
    print(f"\nrender mask sits {abs(wr - ws):.3f} from the sheet's {ws:.3f}")
    print("(the display form, the dock, the webbing and the buckles are not gel")
    print(" coloured, so the colour key leaves them out of both masks)")


if __name__ == "__main__":
    main()
