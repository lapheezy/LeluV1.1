"""H1.58 phase B: silhouette comparison, per facet, with no aggregate score.

The harness compares two masks in the same frame: a reference view and a model
render at the same camera. It measures four things — silhouette overlap,
boundary distance, area ratio and centroid offset — and each one passes or
fails on its own floor. There is no weighted total, and no single number can
pass a model.

It refuses to score against a product reference while no reference file exists.
When `reference/MANIFEST.json` says received = 0, the only legal comparison is a
negative control, and the report says so on its first line.
"""

import json
import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
MANIFEST = os.path.join(HERE, "..", "reference", "MANIFEST.json")

# floors, from the plan: a render and a reference at the same pose must agree
# closely, so a 3 % miss on overlap or a 2 % miss on the 95th-percentile edge
# distance is a failure, not noise.
FLOOR = {"iou": 0.97, "edge_mean": 0.008, "edge_p95": 0.020,
         "area": 0.03, "centroid": 0.015}


def received_references():
    try:
        man = json.load(open(MANIFEST))
    except (OSError, ValueError):
        return 0
    return int(man.get("counts", {}).get("received", 0))


def mask(path, tol=0.055, crop=None):
    """Binary mask of the object, by keying the flat backdrop.

    The backdrop is read from the image's top-left corner, so a studio grey and
    a white card both work. `crop` is (x0, y0, x1, y1) in pixels.
    """
    img = np.asarray(Image.open(path).convert("RGB"), np.float64) / 255.0
    if crop is not None:
        x0, y0, x1, y1 = crop
        img = img[y0:y1, x0:x1]
    bg = np.median(img[:8, :8].reshape(-1, 3), axis=0)
    return np.abs(img - bg).max(axis=2) > tol


def _edge(m):
    e = np.zeros_like(m, bool)
    e[1:-1, 1:-1] = (m[1:-1, 1:-1]
                     & ~(m[:-2, 1:-1] & m[2:, 1:-1] & m[1:-1, :-2] & m[1:-1, 2:]))
    return e


def _distance_to(edge, ds=4):
    """Chamfer distance from every pixel to the nearest edge, in downsampled px."""
    h, w = edge.shape
    small = edge[:h // ds * ds, :w // ds * ds].reshape(h // ds, ds, w // ds, ds).any((1, 3))
    d = np.where(small, 0.0, 1e6)
    for y in range(1, d.shape[0]):
        d[y] = np.minimum(d[y], d[y - 1] + 1)
    for y in range(d.shape[0] - 2, -1, -1):
        d[y] = np.minimum(d[y], d[y + 1] + 1)
    for y in range(d.shape[0]):
        row = d[y]
        for x in range(1, row.size):
            if row[x - 1] + 1 < row[x]:
                row[x] = row[x - 1] + 1
        for x in range(row.size - 2, -1, -1):
            if row[x + 1] + 1 < row[x]:
                row[x] = row[x + 1] + 1
    return d, small


def metrics(ref, mod):
    """Overlap, edge distance, area ratio and centroid offset, all normalised."""
    inter = float((ref & mod).sum())
    union = float((ref | mod).sum())
    iou = inter / union if union else 0.0

    ys, xs = np.nonzero(ref)
    height = max(float(ys.max() - ys.min()), 1.0)
    dref, small_ref = _distance_to(_edge(ref))
    ds = 4
    small_mod = mod[:mod.shape[0] // ds * ds, :mod.shape[1] // ds * ds].reshape(
        mod.shape[0] // ds, ds, mod.shape[1] // ds, ds).any((1, 3))
    # distance from every model edge pixel to the nearest reference edge
    eb = _edge(small_mod)
    vals = dref[eb]
    vals = vals[np.isfinite(vals)]
    edge_mean = float(vals.mean() * ds / height) if vals.size else 1.0
    edge_p95 = float(np.percentile(vals, 95) * ds / height) if vals.size else 1.0

    area = float(mod.sum()) / max(float(ref.sum()), 1.0)
    cy, cx = np.nonzero(mod)[0].mean(), np.nonzero(mod)[1].mean()
    ry, rx = ys.mean(), xs.mean()
    return dict(iou=round(iou, 4), edge_mean=round(edge_mean, 4),
                edge_p95=round(edge_p95, 4), area=round(area, 4),
                centroid=round(float(np.hypot(cx - rx, cy - ry) / height), 4))


def judge(ref, mod):
    """One verdict per facet, and a pass only when every facet passes."""
    m = metrics(ref, mod)
    facets = {
        "silhouette overlap": (m["iou"] >= FLOOR["iou"], f"IoU {m['iou']:.4f} floor {FLOOR['iou']}"),
        "edge distance mean": (m["edge_mean"] <= FLOOR["edge_mean"],
                               f"{m['edge_mean']:.4f} floor {FLOOR['edge_mean']}"),
        "edge distance p95": (m["edge_p95"] <= FLOOR["edge_p95"],
                              f"{m['edge_p95']:.4f} floor {FLOOR['edge_p95']}"),
        "area ratio": (abs(1.0 - m["area"]) <= FLOOR["area"],
                       f"{m['area']:.4f} floor ±{FLOOR['area']}"),
        "centroid offset": (m["centroid"] <= FLOOR["centroid"],
                            f"{m['centroid']:.4f} floor {FLOOR['centroid']}"),
    }
    passed = all(ok for ok, _ in facets.values())
    return m, facets, passed


def report(name, ref, mod, expect):
    """Print one comparison. `expect` is 'pass', 'fail', or 'control'."""
    m, facets, passed = judge(ref, mod)
    verdict = "PASS" if passed else "FAIL"
    agree = (verdict == "PASS") == (expect == "pass")
    print(f"\n{name}: {verdict}  (IoU {m['iou']:.4f}, edge mean {m['edge_mean']:.4f}, "
          f"p95 {m['edge_p95']:.4f}, area {m['area']:.4f}, centroid {m['centroid']:.4f})")
    for facet, (ok, why) in facets.items():
        print(f"   {'pass' if ok else 'FAIL'}  {facet:22s} {why}")
    print(f"   expectation {expect}: {'agrees' if agree else 'DISAGREES'}")
    return passed, m, agree


def header():
    n = received_references()
    print("H1.58 fidelity harness — silhouette comparison")
    print(f"reference files received: {n}")
    if n == 0:
        print("NO REFERENCE FILE: nothing here is scored against the product.")
        print("The numbers below compare renders with renders as negative controls.")
    print(f"floors: {FLOOR}")
    return n


# ---------------------------------------------------------------- B2: the sheet
# Phase B scored renders against renders. B2 scores the vest against the real
# product sheet at reference/lelu-vest-sheet.png: one silhouette IoU and one
# opening count per side, both measured on the same green key.

SHEET = os.path.join(HERE, "..", "reference", "lelu-vest-sheet.png")


def green(path, crop=None):
    """The gel's mask: green dominant over red, and well clear of blue."""
    img = np.asarray(Image.open(path).convert("RGB"), np.float64) / 255.0
    if crop is not None:
        x0, y0, x1, y1 = crop
        img = img[y0:y1, x0:x1]
    r, g, b = img[..., 0], img[..., 1], img[..., 2]
    return (g > 1.10 * r) & (g > 1.30 * b) & (g > 0.28)


def _components(m, step=4, want=None):
    """Label 4-connected components of a mask, at 1/step resolution.

    Returns (label image, list of pixel counts, list of component masks at full
    resolution). No scipy in this toolchain, so this is a plain flood fill.
    """
    small = m[::step, ::step]
    h, w = small.shape
    lab = -np.ones((h, w), int)
    sizes = []
    for y0 in range(h):
        row = small[y0]
        for x0 in range(w):
            if not row[x0] or lab[y0, x0] >= 0:
                continue
            n = len(sizes)
            stack = [(y0, x0)]
            lab[y0, x0] = n
            c = 0
            while stack:
                y, x = stack.pop()
                c += 1
                if y > 0 and small[y - 1, x] and lab[y - 1, x] < 0:
                    lab[y - 1, x] = n
                    stack.append((y - 1, x))
                if y + 1 < h and small[y + 1, x] and lab[y + 1, x] < 0:
                    lab[y + 1, x] = n
                    stack.append((y + 1, x))
                if x > 0 and small[y, x - 1] and lab[y, x - 1] < 0:
                    lab[y, x - 1] = n
                    stack.append((y, x - 1))
                if x + 1 < w and small[y, x + 1] and lab[y, x + 1] < 0:
                    lab[y, x + 1] = n
                    stack.append((y, x + 1))
            sizes.append(c)
    return lab, sizes


def largest(m, step=4):
    """The biggest green component: the worn vest on the sheet, the vest in a render."""
    lab, sizes = _components(m, step)
    if not sizes:
        return np.zeros_like(m, bool)
    k = int(np.argmax(sizes))
    full = np.repeat(np.repeat(lab == k, step, 0), step, 1)[:m.shape[0], :m.shape[1]]
    return full & m


def count_holes(m, step=2, min_frac=0.0016):
    """Count enclosed voids in a mask: the openings woven through the vest.

    B2 round 3: 0.0016 of the frame, so a pinhole between three strands (under
    about 15 mm) is not counted as an opening on either image. The sheet and the
    model are then counted by the same rule.
    """
    h, w = m.shape
    small = m[::step, ::step]
    free = ~small
    seen = np.zeros_like(free)
    stack = [(y, x) for y in (0, small.shape[0] - 1) for x in range(small.shape[1])
             if free[y, x]] + [(y, x) for x in (0, small.shape[1] - 1)
                               for y in range(small.shape[0]) if free[y, x]]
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
    holes = free & ~seen
    lab, sizes = _components(holes, 1)
    return sum(1 for s in sizes if s >= min_frac * (h // step) * (w // step))


def _bbox(m):
    ys, xs = np.nonzero(m)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def score_sheet(render_path, sheet=SHEET):
    """Silhouette IoU and opening count: model against the product sheet.

    Both masks are keyed by gel colour, cropped to their own bounding box and
    the model is scaled to the sheet's box, so this measures shape, not size or
    pose. The sheet is one photograph with the vest on a man and two flat
    panels; the largest green component is the worn vest.
    """
    ref = largest(green(sheet))
    mod = largest(green(render_path))
    if not ref.any() or not mod.any():
        return None
    x0, y0, x1, y1 = _bbox(ref)
    a = ref[y0:y1, x0:x1]
    bx0, by0, bx1, by1 = _bbox(mod)
    b = mod[by0:by1, bx0:bx1]
    b_img = Image.fromarray((b * 255).astype(np.uint8)).resize(
        (a.shape[1], a.shape[0]), Image.NEAREST)
    b = np.asarray(b_img) > 127
    inter = float((a & b).sum())
    union = float((a | b).sum())
    return dict(iou=round(inter / union if union else 0.0, 4),
                openings_sheet=count_holes(a),
                openings_model=count_holes(b),
                aspect_sheet=round(a.shape[1] / a.shape[0], 3),
                aspect_model=round(b.shape[1] / b.shape[0], 3))
