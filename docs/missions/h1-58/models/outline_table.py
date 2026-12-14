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


def body_top(m, frac=0.35):
    """The vest body's top row: the first row whose width reaches 35 % of the vest's widest.

    B2 round 8: the frame used to start at the highest gel pixel. On the sheet
    that is a strap tip 15 px wide; on the render it can be a strap standing a
    little above the shoulder, and then the same vest measures from two different
    tops. The rule below finds the shoulder line on both: the highest row where
    the vest is already a body and not a tab.
    """
    w = np.zeros(m.shape[0])
    for y in range(m.shape[0]):
        row = np.nonzero(m[y])[0]
        if row.size:
            w[y] = row.max() - row.min() + 1
    wmax = w.max()
    rows = np.nonzero(m.any(1))[0]
    for y in rows:
        if w[y] >= frac * wmax:
            return int(y)
    return int(rows.min())


def profile(m):
    """Widths from the body's top down, so every band is measured from the shoulder."""
    t = body_top(m)
    rows, H = R.widths(m[t:], STEPS)
    return {pc: w / H for pc, w, _, _ in rows}, H


def scaled_iou(a, b, band=None):
    """IoU of two outlines after the model is scaled to the sheet's height.

    `band` is (lo, hi) as a fraction of the sheet's height, so the number can be
    read per zone: round 5 is judged on 80-90 % and 90-100 %, the drip zone.
    """
    ya, xa = np.nonzero(a)
    yb, xb = np.nonzero(b)
    ha = ya.max() - ya.min() + 1
    hb = yb.max() - yb.min() + 1
    s = ha / hb
    # crop the model to its own box first: resizing the whole frame leaves the
    # vest 224 rows down and every band then misses it
    b_img = Image.fromarray((b * 255).astype(np.uint8)).crop(
        (int(xb.min()), int(yb.min()), int(xb.max()) + 1, int(yb.max()) + 1))
    b_img = b_img.resize((int(round(b_img.width * s)), ha), Image.NEAREST)
    b2 = np.asarray(b_img) > 127
    # the model's top edge sits on the sheet's top edge and its centre on the
    # sheet's centre: a garment is compared shoulder to shoulder, and a centroid
    # match slid the drip zone off the sheet's own rows.
    out = np.zeros_like(a)
    cy = int(ya.min()) - int(np.nonzero(b2)[0].min())
    cx = int(round((xa.min() + xa.max()) / 2.0)) - int(round(b2.shape[1] / 2.0))
    h, w = b2.shape
    ys0, xs0 = max(0, cy), max(0, cx)
    ys1, xs1 = min(a.shape[0], cy + h), min(a.shape[1], cx + w)
    if ys1 > ys0 and xs1 > xs0:
        out[ys0:ys1, xs0:xs1] = b2[ys0 - cy:ys1 - cy, xs0 - cx:xs1 - cx]
    t = body_top(a)
    a = a[t:]
    out = out[t:]
    ya = np.nonzero(a.any(1))[0]
    if band is not None:
        ya = np.nonzero(a.any(1))[0]
        t, btm = int(ya.min()), int(ya.max())
        h = btm - t + 1
        y0 = t + int(round(h * band[0]))
        y1 = t + int(round(h * band[1]))
        a = a[y0:y1]
        out = out[y0:y1]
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
    print("\nIoU by band of the height")
    for lo, hi in ((0.0, 0.80), (0.80, 0.90), (0.90, 1.0)):
        print(f"   {int(lo * 100):3d}-{int(hi * 100):3d} %   {scaled_iou(a, b, (lo, hi)):.4f}")


if __name__ == "__main__":
    main()
