"""H1.58 B2 round 4: the width table, sheet against model, one measurement code.

    python3 outline_table.py ../views/phaseb-16-01-front.png

Both pictures go through the same steps: key the gel, keep the largest gel
component, fill its enclosed openings, then read the width of the outline at
every 5 % of the height. The height is the vest's own: the highest gel at the
shoulder line to the lowest gel at the end of the drips. Widths are divided by
that height, so the model's scale and the photograph's scale cancel.

Also prints the filled-silhouette IoU: both outlines filled, the model scaled to
the sheet's height and centred on the sheet's centroid, because the sheet is a
photograph at an angle and the model is an orthographic front view.
"""
import os
import sys

import numpy as np
from PIL import Image

import fidelity as F
import ref_mask as R

HERE = os.path.dirname(os.path.abspath(__file__))
STEPS = 20


def sheet_solid():
    im = Image.open(R.SHEET).convert("RGB")
    whole = np.asarray(im, np.float64) / 255.0
    vest = R.vest_component(whole, R.BOX)
    return R.fill_holes(vest[R.BOX[1]:R.BOX[3], R.BOX[0]:R.BOX[2]])


def render_solid(path):
    img = np.asarray(Image.open(path).convert("RGB"), np.float64) / 255.0
    keyed = R.green(img)
    lab, sizes = F._components(keyed, 3)
    if not sizes:
        raise SystemExit("no gel in the render")
    k = int(np.argmax(sizes))
    vest = np.repeat(np.repeat(lab == k, 3, 0), 3, 1)[:keyed.shape[0], :keyed.shape[1]]
    return R.fill_holes(vest)


def profile(m):
    rows, H = R.widths(m, STEPS)
    return {pc: w / H for pc, w, _, _ in rows}, H


def scaled_iou(a, b):
    """IoU of two outlines after the model is scaled to the sheet's height."""
    ya, xa = np.nonzero(a)
    yb, xb = np.nonzero(b)
    ha = ya.max() - ya.min() + 1
    hb = yb.max() - yb.min() + 1
    s = ha / hb
    b_img = Image.fromarray((b * 255).astype(np.uint8))
    b_img = b_img.resize((int(round(b.shape[1] * s)), ha), Image.NEAREST)
    b2 = np.asarray(b_img) > 127
    # centre the model on the sheet's centroid
    out = np.zeros_like(a)
    cy = int(round(ya.mean())) - int(round(np.nonzero(b2)[0].mean()))
    cx = int(round(xa.mean())) - int(round(np.nonzero(b2)[1].mean()))
    h, w = b2.shape
    ys0, xs0 = max(0, cy), max(0, cx)
    ys1, xs1 = min(a.shape[0], cy + h), min(a.shape[1], cx + w)
    if ys1 > ys0 and xs1 > xs0:
        out[ys0:ys1, xs0:xs1] = b2[ys0 - cy:ys1 - cy, xs0 - cx:xs1 - cx]
    inter = float((a & out).sum())
    union = float((a | out).sum())
    return inter / union if union else 0.0


def main():
    render = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        HERE, "..", "views", "phaseb-15-01-front.png")
    a = sheet_solid()
    b = render_solid(render)
    pa, ha = profile(a)
    pb, hb = profile(b)
    print(f"sheet  height {ha} px   model height {hb} px   render {os.path.basename(render)}")
    print("\n  height%   sheet w/H   model w/H   delta")
    worst = (0.0, 0)
    for pc in sorted(pa):
        d = pb[pc] - pa[pc]
        if abs(d) > abs(worst[0]):
            worst = (d, pc)
        print(f"   {pc:3d}      {pa[pc]:.3f}      {pb[pc]:.3f}     {d:+.3f}")
    print(f"\nworst row {worst[1]} %: {worst[0]:+.3f} of the height")
    print(f"filled-silhouette IoU: {scaled_iou(a, b):.4f}")


if __name__ == "__main__":
    main()
