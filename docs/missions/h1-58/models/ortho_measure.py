"""H1.58 B2 round 22-small / round 25: straight-on orthographic front view.

    python3 ortho_measure.py ../views/out.png ../views/diff.png

`lelu_render.render` shades only through its perspective camera, so this is a
separate, minimal orthographic projection: azimuth 0, elevation 0, x to the
right, y up, no perspective. Every triangle of the built vest (the best tree)
is filled into a pixel grid at PX_MM mm per pixel, depth tested, and the gel
coverage is the front mask. It is written as bright gel green on black so the
settled mask rule (`ref_mask.green`) reads it exactly as it reads a render.

Round 25 scores three numbers on that mask:

  silhouette  the filled outline IoU (`outline_table.scaled_iou`): the old
              number, kept as a guard so the shape cannot stretch.
  web IoU     the same aligned mask with every hole kept, against the sheet's
              cleaned gel mask (sheet gel intersected with the hand cut,
              195,970 px at 624 x 825). An opening in the wrong place costs.
  bay agree   how many of the sheet's 18 cleaned-mask bays have a model hole
              whose area is within 15 % of the bay's area and whose centre is
              within 15 % of the bay's equivalent radius
              (sqrt(area / pi)). Out of 18.
"""
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

import build_vest as BV
import ref_mask as R

PX_MM = 0.5            # pixel scale: 1 px = 0.5 mm
PAD_MM = 20.0
HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, "..", "reference")


def ortho_mask(mesh, px_mm=PX_MM):
    """Straight-on orthographic front view WITH a depth test.

    A view sees the nearest surface: keep the largest z per pixel and its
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


# ------------------------------------------------------------------ scoring
def green_mask(path):
    rgb = np.asarray(Image.open(path).convert("RGB"))
    return (rgb[..., 1] > 100) & (rgb[..., 0] < 200)


def clean_gel():
    """The sheet's cleaned gel mask: sheet gel & hand cut, 624 x 825 box."""
    sheet = np.asarray(Image.open(os.path.join(REF, "lelu-vest-sheet.png"))
                       .convert("RGB"), float) / 255.0
    hand = np.asarray(Image.open(os.path.join(REF, "lelu-vest-mask.png"))
                      .convert("L")) > 127
    x0, y0, x1, y1 = R.BOX
    gel = R.green(sheet)[y0:y1, x0:x1] & hand
    ys, xs = np.nonzero(gel)
    return gel[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


_SHEET_BAYS = None


def sheet_bay_list():
    """The 18 bays of the cleaned mask, largest first, with masks and centres."""
    global _SHEET_BAYS
    if _SHEET_BAYS is not None:
        return _SHEET_BAYS
    gel = clean_gel()
    h, w = gel.shape
    gim = Image.fromarray((gel * 255).astype(np.uint8))
    closed = np.asarray(gim.filter(ImageFilter.MaxFilter(3))
                        .filter(ImageFilter.MinFilter(3))) > 127
    filled = R.fill_holes(closed, step=1)
    todo = filled & ~closed
    out = []
    while todo.any():
        ys, xs = np.nonzero(todo)
        y0_, x0_ = int(ys[0]), int(xs[0])
        st = [(y0_, x0_)]
        pts = []
        while st:
            y, x = st.pop()
            if not (0 <= y < h and 0 <= x < w) or not todo[y, x]:
                continue
            todo[y, x] = False
            pts.append((y, x))
            st += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
        if len(pts) >= 150:
            a = np.array(pts)
            m = np.zeros((h, w), bool)
            m[a[:, 0], a[:, 1]] = True
            out.append(dict(mask=m, area=len(pts),
                            cx=float(a[:, 1].mean()), cy=float(a[:, 0].mean())))
    out.sort(key=lambda b: -b["area"])
    _SHEET_BAYS = out
    return out


def _sheet_reference():
    """The sheet solid outline used by the silhouette guard."""
    import outline_table as OT
    return OT.sheet_solid()


def aligned_model_raw(path):
    """The model's raw gel mask (holes kept), aligned like scaled_iou.

    The model mask is cropped to its own box, scaled to the sheet's height,
    its top edge put on the sheet's top edge and its centre on the sheet's
    centre. Same frame as the silhouette guard.
    """
    a = _sheet_reference()
    m = green_mask(path)
    ys, xs = np.nonzero(m)
    crop = m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    ya, xa = np.nonzero(a)
    ha = ya.max() - ya.min() + 1
    hb = crop.shape[0]
    s = ha / hb
    img = Image.fromarray((crop * 255).astype(np.uint8)).resize(
        (int(round(crop.shape[1] * s)), ha), Image.NEAREST)
    b2 = np.asarray(img) > 127
    out = np.zeros_like(a)
    cy = int(ya.min()) - int(np.nonzero(b2)[0].min())
    cx = int(round((xa.min() + xa.max()) / 2.0)) - int(round(b2.shape[1] / 2.0))
    ys0, xs0 = max(0, cy), max(0, cx)
    ys1, xs1 = min(a.shape[0], cy + b2.shape[0]), min(a.shape[1], cx + b2.shape[1])
    if ys1 > ys0 and xs1 > xs0:
        out[ys0:ys1, xs0:xs1] = b2[ys0 - cy:ys1 - cy, xs0 - cx:xs1 - cx]
    return out


def web_iou(path):
    a = clean_gel()
    b = aligned_model_raw(path)
    inter = int((a & b).sum())
    union = int((a | b).sum())
    return (round(inter / union if union else 0.0, 4),
            dict(sheet_gel=int(a.sum()), model_gel=int(b.sum()),
                 inter=inter, union=union,
                 red=int((b & ~a).sum()), blue=int((a & ~b).sum())))


def _components(mask):
    """All 4-connected components of a boolean grid as dicts."""
    h, w = mask.shape
    todo = mask.copy()
    out = []
    while todo.any():
        ys, xs = np.nonzero(todo)
        y0, x0 = int(ys[0]), int(xs[0])
        st = [(y0, x0)]
        pts = []
        border = False
        while st:
            y, x = st.pop()
            if not (0 <= y < h and 0 <= x < w) or not todo[y, x]:
                continue
            todo[y, x] = False
            pts.append((y, x))
            if y == 0 or x == 0 or y == h - 1 or x == w - 1:
                border = True
            st += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
        a = np.array(pts)
        out.append(dict(mask_pts=a, area=len(pts), border=border,
                        cx=float(a[:, 1].mean()), cy=float(a[:, 0].mean())))
    return out


def bay_agreement(path):
    """Sheet bays (18) matched by area (15 %) and centre (15 % of own radius)."""
    b = aligned_model_raw(path)
    bays = sheet_bay_list()
    holes = ~b
    comps = [c for c in _components(holes) if not c["border"] and c["area"] >= 50]
    comp_masks = []
    for c in comps:
        cm = np.zeros(b.shape, bool)
        cm[c["mask_pts"][:, 0], c["mask_pts"][:, 1]] = True
        comp_masks.append(cm)
    ok = 0
    rows = []
    for i, bay in enumerate(bays, 1):
        best = None
        for j, cm in enumerate(comp_masks):
            ov = int((bay["mask"] & cm).sum())
            if best is None or ov > best[0]:
                best = (ov, j)
        agree = False
        model_area = 0
        centre_mm = None
        iou = 0.0
        why = "no hole"
        if best is not None and best[0] > 0:
            ov, j = best
            c = comps[j]
            model_area = int(c["area"])
            area_err = abs(c["area"] - bay["area"]) / bay["area"]
            dist = float(np.hypot(c["cx"] - bay["cx"], c["cy"] - bay["cy"]))
            centre_mm = round(dist * 0.765, 1)
            radius = (bay["area"] / np.pi) ** 0.5
            centre_err = dist / radius if radius > 0 else 9e9
            union = int((bay["mask"] | comp_masks[j]).sum())
            iou = round(float(ov) / union if union else 0.0, 3)
            agree = area_err <= 0.15 and centre_err <= 0.15
            why = f"area err {area_err:.2f}, centre err {centre_err:.2f}"
        if agree:
            ok += 1
        rows.append(dict(n=i, area=bay["area"], model_area=model_area,
                         ratio=round(model_area / bay["area"], 3) if bay["area"] else 0.0,
                         centre_mm=centre_mm, iou=iou, agree=agree, why=why))
    return ok, rows


def score_image(path):
    """(silhouette whole, three bands, web IoU, counts, bay agreement)."""
    import outline_table as OT
    a = OT.sheet_solid()
    b = OT.render_solid(path)
    sil = (round(OT.scaled_iou(a, b), 4),
           round(OT.scaled_iou(a, b, (0.0, 0.80)), 4),
           round(OT.scaled_iou(a, b, (0.80, 0.90)), 4),
           round(OT.scaled_iou(a, b, (0.90, 1.0)), 4))
    wi, counts = web_iou(path)
    ba, rows = bay_agreement(path)
    return sil, wi, counts, ba, rows


def write_diff(path, out):
    """Difference picture in the sheet's 624 x 825 box against the CLEAN mask.

    grey  gel in both
    red   model gel where the sheet has an opening or no gel
    blue  sheet gel where the model has a hole or no gel
    white neither
    """
    a = clean_gel()
    m = aligned_model_raw(path)
    both = a & m
    red = m & ~a
    blue = a & ~m
    out_img = np.full(a.shape + (3,), 240, np.uint8)
    out_img[both] = (170, 170, 170)
    out_img[red] = (220, 40, 40)
    out_img[blue] = (40, 80, 220)
    Image.fromarray(out_img).save(out)
    print(f"diff vs clean: red {int(red.sum())} px blue {int(blue.sum())} px grey {int(both.sum())} px")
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
    sil, wi, counts, ba, rows = score_image(out)
    print(f"silhouette whole {sil[0]:.4f}  bands {sil[1]:.4f} / {sil[2]:.4f} / {sil[3]:.4f}")
    print(f"web IoU {wi:.4f}  sheet gel {counts['sheet_gel']}  model gel {counts['model_gel']}  "
          f"inter {counts['inter']}  union {counts['union']}  red {counts['red']}  blue {counts['blue']}")
    print(f"bay agreement {ba}/18")
    for r in rows:
        cm = f"{r['centre_mm']:.1f}" if r['centre_mm'] is not None else "-"
        print(f"  bay {r['n']:2d} area {r['area']:5d} hole {r['model_area']:5d} "
              f"ratio {r['ratio']:.3f} centre {cm:>5s} mm iou {r['iou']:.3f} "
              f"{'YES' if r['agree'] else 'no ':3s} ({r['why']})")
    if diff:
        write_diff(out, diff)


if __name__ == "__main__":
    main()
