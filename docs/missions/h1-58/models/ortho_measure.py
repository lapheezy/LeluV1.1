"""H1.58 B2 round 22-small: a straight-on orthographic front view of the vest.

    python3 ortho_measure.py ../views/phaseb-35-01-front-ortho.png

`lelu_render.render` shades only through its perspective camera, so this is a
separate, minimal orthographic projection: azimuth 0, elevation 0, x to the
right, y up, no perspective. Every gel triangle of the built vest (the best
tree) is filled into a pixel grid at PX_MM mm per pixel and the coverage is the
front mask. It is written as bright gel green on black so the settled mask rule
(`ref_mask.green`) reads it exactly as it reads a render.
"""
import os
import sys

import numpy as np
from PIL import Image

import build_vest as BV
import ref_mask as R

PX_MM = 0.5            # pixel scale: 1 px = 0.5 mm
PAD_MM = 20.0


def ortho_mask(mesh, px_mm=PX_MM):
    """Straight-on orthographic front view WITH a depth test.

    The first pass took the union of every gel triangle, front and back, so the
    back panel filled the front panel's openings and the mask came out a solid
    slab. A view sees the nearest surface: keep the largest z per pixel and its
    material, then the mask is the pixels whose nearest surface is gel.
    """
    V = np.vstack(mesh._v if hasattr(mesh, "_v") else mesh.v)
    T = np.vstack(mesh._t if hasattr(mesh, "_t") else mesh.t)
    M = np.concatenate(mesh._m if hasattr(mesh, "_m") else mesh.m)
    gel_ids = np.array([i for i, mm in enumerate(BV.MATERIALS) if mm.get("gel")])
    is_gel = np.isin(M, gel_ids)
    lo = V[:, :2].min(0) - PAD_MM
    hi = V[:, :2].max(0) + PAD_MM
    W = int(np.ceil((hi[0] - lo[0]) / px_mm))
    H = int(np.ceil((hi[1] - lo[1]) / px_mm))
    zbuf = np.full((H, W), -1e18, np.float32)
    gbuf = np.zeros((H, W), bool)
    P = (V[:, :2] - lo) / px_mm
    Z = V[:, 2]
    for tri_i, (a, b, c) in enumerate(T):
        gel_flag = bool(is_gel[tri_i])
        x0, y0 = P[a]
        x1, y1 = P[b]
        x2, y2 = P[c]
        px0 = max(0, int(np.floor(min(x0, x1, x2))))
        px1 = min(W - 1, int(np.ceil(max(x0, x1, x2))))
        py0 = max(0, int(np.floor(min(y0, y1, y2))))
        py1 = min(H - 1, int(np.ceil(max(y0, y1, y2))))
        if px1 < px0 or py1 < py0:
            continue
        ys, xs = np.mgrid[py0:py1 + 1, px0:px1 + 1]
        gx = xs + 0.5
        gy = ys + 0.5
        area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(area) < 1e-12:
            continue
        w0 = ((x1 - gx) * (y2 - gy) - (x2 - gx) * (y1 - gy)) / area
        w1 = ((x2 - gx) * (y0 - gy) - (x0 - gx) * (y2 - gy)) / area
        w2 = 1.0 - w0 - w1
        inside = (w0 >= -1e-9) & (w1 >= -1e-9) & (w2 >= -1e-9)
        if not inside.any():
            continue
        zz = w0 * Z[a] + w1 * Z[b] + w2 * Z[c]
        sub = zbuf[py0:py1 + 1, px0:px1 + 1]
        win = inside & (zz > sub)
        if not win.any():
            continue
        sub[win] = zz[win]
        gbuf[py0:py1 + 1, px0:px1 + 1][win] = gel_flag
    return gbuf[::-1], px_mm, (float(lo[0]), float(lo[1]))


def score_image(path):
    """Whole and three-band IoU against the sheet's filled outline.

    The settled rule: `outline_table.scaled_iou` fills both silhouettes, scales
    the model to the sheet's height, aligns top edge and centre, and measures
    whole, 0-80 %, 80-90 % and 90-100 % of the height below the shoulder line.
    """
    import outline_table as OT
    a = OT.sheet_solid()
    b = OT.render_solid(path)
    return (round(OT.scaled_iou(a, b), 4),
            round(OT.scaled_iou(a, b, (0.0, 0.80)), 4),
            round(OT.scaled_iou(a, b, (0.80, 0.90)), 4),
            round(OT.scaled_iou(a, b, (0.90, 1.0)), 4))


def write_diff(path, out):
    """Difference picture in the sheet's 624 x 825 box.

    grey  gel in both
    red   model gel where the sheet has none
    blue  sheet gel where the model has none
    white neither
    """
    a = np.asarray(Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                          "..", "reference", "lelu-vest-mask.png"))
                   .convert("L")) > 127
    img = Image.open(path).convert("RGB")
    rgb = np.asarray(img)
    m = (rgb[..., 1] > 100) & (rgb[..., 0] < 200)
    mr = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize(
        (a.shape[1], a.shape[0]), Image.NEAREST)) > 127
    both = a & mr
    red = mr & ~a
    blue = a & ~mr
    out_img = np.full(a.shape + (3,), 240, np.uint8)
    out_img[both] = (170, 170, 170)
    out_img[red] = (220, 40, 40)
    out_img[blue] = (40, 80, 220)
    Image.fromarray(out_img).save(out)
    print(f"diff red {int(red.sum())} px blue {int(blue.sum())} px grey {int(both.sum())} px")
    print(f"wrote {out}")


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "../views/phaseb-35-01-front-ortho.png"
    diff = sys.argv[2] if len(sys.argv) > 2 else None
    mesh = BV.build(with_form=True).build()
    img, px_mm, lo = ortho_mask(mesh)
    ys, xs = np.nonzero(img)
    crop = img[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    rgb = np.zeros(crop.shape + (3,), np.uint8)
    rgb[crop] = (120, 235, 120)
    Image.fromarray(rgb).save(out)
    print(f"orthographic front: {crop.shape[1]} x {crop.shape[0]} px at {px_mm} mm/px, "
          f"gel {int(crop.sum())} px ({crop.sum() * px_mm * px_mm / 100.0:.1f} cm2)")
    print(f"wrote {out}")
    whole, b0, b1, b2 = score_image(out)
    print(f"score whole {whole:.4f}  bands {b0:.4f} / {b1:.4f} / {b2:.4f}")
    if diff:
        write_diff(out, diff)


if __name__ == "__main__":
    main()
