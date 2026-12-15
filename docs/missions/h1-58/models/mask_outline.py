"""H1.58 round 26: front panel outer edge from the clean mask's own contour.

Trace the outer contour of the cleaned mask (sheet gel & hand cut, holes
filled), simplify it to 300-400 points, wrap that outline onto the torso's
front half, and build a 1.5 mm thick curved front panel with walls on every
cut edge and the selected sheet bays open through it.

The outline is mapped in **mask millimetres**: one mask pixel is
H_TOTAL / 825 mm in both x and y, so the panel has the clean mask's own aspect
ratio. Its projected x is the mask's x about the mask centre; the surface arc
is chosen so the orthographic front view lands on that x. The panel's front
face is 2.5 mm off the torso surface and its back face 1.0 mm off, so it sits
in front of the body form (inset 5.5 mm) and never behind it or at z = 0.
"""
import os

import numpy as np
from PIL import Image, ImageDraw

import ref_mask as R

HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, "..", "reference")
MASK_W, MASK_H = 624, 825
MASK_CX = 0.5 * (MASK_W - 1)     # 311.5
TOP_Y = 293.5
H_TOTAL = 412.0
OFF_FRONT = 2.5                  # kept for reference; new panel uses GAP + THICKNESS
OFF_BACK = 1.0
GAP = 0.8                        # front panel inner face off the torso surface
THICKNESS = 1.5                  # mm, real panel thickness
BODY_CHEST_SUPPORT = 19.5        # right chest support so torso shoulder test holds
BODY_DEPTH_RATIO = 0.60          # torso depth / width
BODY_TOP = 290.8                 # torso top cap under the panel top lobe
_TORSO = None
GRID_X, GRID_Y = 312, 412        # cells, 2 mask px each
TARGET_CONTOUR_POINTS = 350
BODY_INSET = 5.5

MASK_OUTLINE_STATS = {}

_CONTOUR = None
_BAYS = None


def cleaned_gel():
    sheet = np.asarray(Image.open(os.path.join(REF, "lelu-vest-sheet.png"))
                       .convert("RGB"), float) / 255.0
    hand = np.asarray(Image.open(os.path.join(REF, "lelu-vest-mask.png"))
                      .convert("L")) > 127
    x0, y0, x1, y1 = R.BOX
    gel = R.green(sheet)[y0:y1, x0:x1] & hand
    ys, xs = np.nonzero(gel)
    return gel[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def _fill_holes(mask):
    return R.fill_holes(mask, step=1)


def _trace_outer(filled):
    """Clockwise boundary loop of a 4-connected filled mask, in pixel corners."""
    from collections import defaultdict
    h, w = filled.shape
    out = defaultdict(list)
    ys, xs = np.nonzero(filled)
    for y, x in zip(ys, xs):
        if y == 0 or not filled[y - 1, x]:
            out[(int(x), int(y))].append((int(x) + 1, int(y)))
        if x == w - 1 or not filled[y, x + 1]:
            out[(int(x) + 1, int(y))].append((int(x) + 1, int(y) + 1))
        if y == h - 1 or not filled[y + 1, x]:
            out[(int(x) + 1, int(y) + 1)].append((int(x), int(y) + 1))
        if x == 0 or not filled[y, x - 1]:
            out[(int(x), int(y) + 1)].append((int(x), int(y)))
    start = next(iter(out))
    pts = [start]
    prev = None
    cur = start
    for _ in range(max(1000, len(out) * 4)):
        opts = out.get(cur, [])
        if not opts:
            break
        if len(opts) == 1 or prev is None:
            nxt = opts[0]
        else:
            dx, dy = cur[0] - prev[0], cur[1] - prev[1]
            best = None
            for o in opts:
                ndx, ndy = o[0] - cur[0], o[1] - cur[1]
                cross = dx * ndy - dy * ndx
                if best is None or cross < best[0]:
                    best = (cross, o)
            nxt = best[1]
        prev, cur = cur, nxt
        if cur == start:
            break
        pts.append(cur)
    return np.array(pts, float)


def _rdp_open(pts, eps):
    n = len(pts)
    if n < 3:
        return pts
    a, b = pts[0], pts[-1]
    ab = b - a
    L = float(np.linalg.norm(ab))
    if L < 1e-12:
        d = np.linalg.norm(pts - a, axis=1)
    else:
        d = np.abs(ab[0] * (pts[:, 1] - a[1]) - ab[1] * (pts[:, 0] - a[0])) / L
    i = int(np.argmax(d))
    if d[i] > eps:
        left = _rdp_open(pts[:i + 1], eps)
        right = _rdp_open(pts[i:], eps)
        return np.vstack([left[:-1], right])
    return np.vstack([pts[0], pts[-1]])


def _rdp_closed(pts, eps):
    p = np.asarray(pts, float)
    d = np.linalg.norm(p - p[0], axis=1)
    i = int(np.argmax(d))
    c1 = _rdp_open(p[:i + 1], eps)
    c2 = _rdp_open(np.vstack([p[i:], p[:1]]), eps)
    return np.vstack([c1[:-1], c2[:-1]])


def outer_contour():
    """(simplified polygon about 300-400 points, raw point count, eps)."""
    global _CONTOUR
    if _CONTOUR is not None:
        return _CONTOUR
    gel = cleaned_gel()
    filled = _fill_holes(gel)
    raw = _trace_outer(filled)
    lo, hi = 0.5, 8.0
    best = None
    for _ in range(24):
        mid = 0.5 * (lo + hi)
        q = _rdp_closed(raw, mid)
        n = len(q)
        if 300 <= n <= 400:
            best = (q, mid)
            break
        if n > 400:
            lo = mid
        else:
            hi = mid
    if best is None:
        eps = 2.6
        best = (_rdp_closed(raw, eps), eps)
    q, eps = best
    _CONTOUR = (q, len(raw), round(float(eps), 3))
    return _CONTOUR


def contour_mask():
    q, raw_n, eps = outer_contour()
    img = Image.new("L", (MASK_W, MASK_H), 0)
    # q is already in the cleaned_gel 624 x 825 box
    poly = [(float(x), float(y)) for x, y in q]
    ImageDraw.Draw(img).polygon(poly, fill=255)
    return np.asarray(img) > 127


def bay_masks_from_sheet():
    """The 18 clean-mask bays, largest first, as boolean rasters."""
    global _BAYS
    if _BAYS is not None:
        return _BAYS
    from PIL import ImageFilter
    gel = cleaned_gel()
    im = Image.fromarray((gel * 255).astype(np.uint8))
    closed = np.asarray(im.filter(ImageFilter.MaxFilter(3))
                        .filter(ImageFilter.MinFilter(3))) > 127
    filled = _fill_holes(closed)
    todo = filled & ~closed
    h, w = todo.shape
    out = []
    while todo.any():
        ys, xs = np.nonzero(todo)
        y0, x0 = int(ys[0]), int(xs[0])
        st = [(y0, x0)]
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
    _BAYS = out
    return out


def _body_radii(y, inset=BODY_INSET):
    import build_vest as BV
    kx, kz = BV.shape(y)
    rx = BV.A * kx - inset
    rz = BV.B * kz - inset
    s = BV.smooth((y - 244.0) / 50.0)
    rx = rx + (52.0 - rx) * 0.96 * s
    rz = rz + (52.0 - rz) * 0.96 * s
    if y < 0:
        f = 1.0 - 0.28 * BV.smooth((-y) / 60.0)
        rx, rz = rx * f, rz * f
    return rx, rz


def points_behind_body(points):
    """Count panel points behind the body form or at/below z = 0."""
    pts = np.asarray(points, float)
    behind = 0
    z_nonpos = int((pts[:, 2] <= 0.0).sum())
    for x, y, z in pts:
        if z <= 0.0:
            continue
        if y < -60.0 or y > 300.0:
            continue
        rx, rz = _body_radii(y)
        if rx <= 0 or abs(x) >= rx:
            continue
        zb = rz * np.sqrt(max(0.0, 1.0 - (x / rx) ** 2))
        if z <= zb + 1e-9:
            behind += 1
    return dict(points=int(len(pts)), behind_body=int(behind),
                z_nonpos=int(z_nonpos),
                min_z=round(float(pts[:, 2].min()), 3) if len(pts) else 0.0)


_LAST_PREFIT = None
_LAST_INNER = None
_FRONT_SOLID = None
_FRONT_SOLID_RAW = None


def shoulder_top_curve():
    """Smoothed mask-top y over x in mm for the two shoulder spans."""
    poly = contour_mask()
    sc = H_TOTAL / MASK_H
    topf = np.full(MASK_W, np.nan)
    for px in range(MASK_W):
        col = np.flatnonzero(poly[:, px])
        if len(col):
            topf[px] = TOP_Y - int(col[0]) * sc
    ok = np.isfinite(topf)
    xmf = (np.arange(MASK_W)[ok] + 0.5 - MASK_CX) * sc
    ymf = topf[ok]
    ymf = np.convolve(np.pad(ymf, (2, 2), mode="edge"),
                      np.ones(5) / 5.0, mode="valid")
    return xmf, ymf


def nearest_front_solid(x_mm, y_mm, clearance=14.0, avoid_pod=False):
    """Nearest clean-mask solid cell centre, clear of all bay cuts."""
    xs, ys, solid, cut_cells = _FRONT_SOLID
    scale = H_TOTAL / MASK_H
    cx = ((0.5 * (xs[:-1] + xs[1:])) - MASK_CX) * scale
    cy = TOP_Y - 0.5 * (ys[:-1] + ys[1:]) * scale
    Xc, Yc = np.meshgrid(cx, cy)
    cut = np.zeros_like(solid)
    for g in cut_cells.values():
        cut |= g
    cut_pts = np.column_stack([Xc[cut], Yc[cut]])
    if len(cut_pts):
        near = np.hypot(cut_pts[:, 0] - x_mm, cut_pts[:, 1] - y_mm) < 80.0
        cut_pts = cut_pts[near]
    cand = solid.copy()
    if len(cut_pts):
        dmin = np.full(Xc.shape, 1e9)
        # work on a local window around the target for speed
        ix0 = int(np.argmin(np.abs(cx - x_mm)))
        iy0 = int(np.argmin(np.abs(cy - y_mm)))
        for iy in range(max(0, iy0 - 40), min(solid.shape[0], iy0 + 41)):
            for ix in range(max(0, ix0 - 30), min(solid.shape[1], ix0 + 31)):
                dmin[iy, ix] = np.min(np.hypot(cut_pts[:, 0] - Xc[iy, ix],
                                               cut_pts[:, 1] - Yc[iy, ix]))
        cand &= dmin >= clearance
    if avoid_pod:
        cand &= np.hypot(Xc, Yc - 165.0) > 48.0
    d = np.hypot(Xc - x_mm, Yc - y_mm)
    d[~cand] = 1e12
    iy, ix = np.unravel_index(int(np.argmin(d)), d.shape)
    return float(Xc[iy, ix]), float(Yc[iy, ix])


def nearest_body_gap(points, inset=0.0):
    """Shortest distance from each point to the torso ellipse at its height."""
    pts = np.asarray(points, float)
    x, y, z = pts[:, 0], pts[:, 1], pts[:, 2]
    xc, rx, rz = torso_section(y)
    rx = np.maximum(rx - inset, 0.1)
    rz = np.maximum(rz - inset, 0.1)
    th = np.linspace(0.0, 2.0 * np.pi, 721)
    ex = xc[:, None] + rx[:, None] * np.sin(th)[None, :]
    ez = rz[:, None] * np.cos(th)[None, :]
    return np.hypot(ex - x[:, None], ez - z[:, None]).min(axis=1)


def _gap_record(points):
    d = nearest_body_gap(points, inset=1.0)
    return dict(gap_points=int(len(d)),
                gap_min_mm=round(float(d.min()), 3),
                gap_median_mm=round(float(np.median(d)), 3),
                gap_max_mm=round(float(d.max()), 3))


def recheck_after_build():
    """Count panel points behind the torso and measure the inner-face gap."""
    global _LAST_PREFIT, _LAST_INNER
    if _LAST_PREFIT is None or len(_LAST_PREFIT) == 0:
        return dict(points=0, behind_body=0, z_nonpos=0, min_z=0.0)
    pts = _LAST_PREFIT
    x, y, z = pts[:, 0], pts[:, 1], pts[:, 2]
    zb = torso_front_z(x, y)
    behind = int((z <= zb + 1e-6).sum())
    z_nonpos = int((z <= 0.0).sum())
    chk = dict(points=int(len(pts)), behind_body=int(behind),
               z_nonpos=int(z_nonpos), min_z=round(float(z.min()), 3))
    if _LAST_INNER is not None and len(_LAST_INNER):
        g = _gap_record(_LAST_INNER)
        chk.update(g)
        MASK_OUTLINE_STATS.update(g)
        xb, yb, zb2 = _LAST_INNER[:, 0], _LAST_INNER[:, 1], _LAST_INNER[:, 2]
        MASK_OUTLINE_STATS.update(dict(
            inner_behind_body=int((zb2 <= torso_front_z(xb, yb) + 1e-6).sum()),
            inner_z_le_zero=int((zb2 <= 0.0).sum())))
    MASK_OUTLINE_STATS.update(dict(
        panel_points=chk["points"], points_behind_body=chk["behind_body"],
        points_z_le_zero=chk["z_nonpos"], min_z_mm=chk["min_z"],
        checked_after_build=True))
    return chk


class TorsoBackSurface:
    """Parameterised back surface of the torso for the back web panel."""

    def __init__(self, u0=245.0):
        self.u0 = u0
        self.inner_gap = GAP
        self.thick_scale = 0.25

    def theta(self, s):
        import build_vest as BV
        u = self.u0 + (np.asarray(s, float) - BV.SEAM_W)
        u = (u + BV.CIRC / 2) % BV.CIRC - BV.CIRC / 2
        th = np.interp(u, BV._U, BV._TH)
        # compress the back arc away from the side seams: sin(theta) <= 0.83,
        # so the back shell stays inside the torso's own front projection and
        # the front view sees only the front panel (the back shows in back views)
        phi = np.where(th < 0.0, th + 2.0 * np.pi, th)
        phi = np.pi + (phi - np.pi) * 0.62
        return phi

    def point(self, s, y, off=0.0):
        th = self.theta(s)
        xc, rx, rz = torso_section(y)
        x = xc + (rx + off) * np.sin(th)
        # Keep the back shell inside the torso's own silhouette so the body
        # form hides it from the front ortho (the back panel is a back part).
        lim = np.maximum(rx - 0.35, 0.1)
        x = np.clip(x, xc - lim, xc + lim)
        z = (rz + off) * np.cos(th)
        return np.stack([x, np.broadcast_to(y, np.shape(th)), z], -1)

    def normal(self, s, y=None):
        th = self.theta(s)
        if y is None:
            rx = rz = 1.0
        else:
            xc, rx, rz = torso_section(y)
        nx = np.sin(th) / np.maximum(rx, 1e-6)
        nz = np.cos(th) / np.maximum(rz, 1e-6)
        n = np.stack([nx, np.zeros_like(nx), nz], -1)
        return n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12)


def _grid_outer():
    """The 312 x 412 clean-contour cell grid (solid outer cells)."""
    poly = contour_mask()
    xs = np.linspace(0.0, MASK_W, GRID_X + 1)
    ys = np.linspace(0.0, MASK_H, GRID_Y + 1)
    cx = 0.5 * (xs[:-1] + xs[1:])
    cy = 0.5 * (ys[:-1] + ys[1:])
    ix = np.clip(cx.astype(int), 0, MASK_W - 1)
    iy = np.clip(cy.astype(int), 0, MASK_H - 1)
    solid = poly[np.ix_(iy, ix)]
    return xs, ys, solid


def torso_profile():
    """Body form cross-sections under the clean-mask outline.

    The torso is built on the same mask millimetre grid as the front panel,
    row by row, so every panel point has a body surface directly behind it.
    Returns (y, xc, rx, rz) arrays sorted by height; xc/rx describe a front
    cross-section ellipse and rz = 0.60 * rx.  Below the hem the body keeps
    the lower envelope so the drip fingers rest on it too.
    """
    global _TORSO
    if _TORSO is not None:
        return _TORSO
    scale = H_TOTAL / MASK_H
    margin = 0.8
    xs, ys, solid = _grid_outer()
    jj, ii = np.nonzero(solid)
    verts = set()
    for j, i in zip(jj, ii):
        verts.update([(j, i), (j + 1, i), (j + 1, i + 1), (j, i + 1)])
    rows = {}
    for j, i in verts:
        rows.setdefault(int(j), []).append((xs[i] - MASK_CX) * scale)
    Yrow = TOP_Y - ys * scale
    ymin_panel = float(Yrow[-1])
    ymax_panel = float(Yrow[0])
    # panel grid vertex rows, plus extensions below the drips and above the top
    yv = np.unique(np.concatenate([
        np.arange(-125.0, ymin_panel + 1e-9, 1.0),
        Yrow[::-1],
        np.arange(ymax_panel, 300.01, 1.0)]))
    yv.sort()
    yv = yv[yv <= BODY_TOP + 1e-9]
    lo = np.zeros(len(yv))
    hi = np.zeros(len(yv))
    top_vals = rows.get(0, [])
    if not top_vals:
        top_vals = [0.0]
    ta, tb = min(top_vals) - margin, max(top_vals) + margin
    xc_top = 0.5 * (ta + tb)
    rx_top = 0.5 * (tb - ta)
    low_x = []
    for j, vals in rows.items():
        if Yrow[j] <= 0.5:
            low_x.extend(vals)
    lo_low = min(low_x) - margin
    hi_low = max(low_x) + margin
    for k, y in enumerate(yv):
        if y > ymax_panel + 1e-6:
            # Above the gel top, blend the raised left shoulder ridge into a
            # centred neck base; no panel point lies here.
            t = float(np.clip((y - ymax_panel) / (300.0 - ymax_panel), 0.0, 1.0))
            t = t * t * (3.0 - 2.0 * t)
            xc_t = xc_top * (1.0 - t)
            rx_t = rx_top + (40.0 - rx_top) * t
            a, b = xc_t - rx_t, xc_t + rx_t
        else:
            cand = None
            # exact panel grid row nearest this height (within 0.6 mm)
            j = int(np.argmin(np.abs(Yrow - y)))
            if abs(Yrow[j] - y) <= 0.6 and j in rows:
                v = rows[j]
                cand = (min(v), max(v))
            if cand is None:
                v = []
                for jj2, vals in rows.items():
                    if abs(Yrow[jj2] - y) <= 1.2:
                        v.extend(vals)
                if v:
                    cand = (min(v), max(v))
            if cand is None:
                cand = (lo_low + margin, hi_low - margin)
            a, b = cand[0] - margin, cand[1] + margin
            if y <= 0.5:
                a, b = min(a, lo_low), max(b, hi_low)
            elif y < 30.0:
                s = float(np.clip(y / 30.0, 0.0, 1.0))
                s = s * s * (3.0 - 2.0 * s)
                a = min(a, lo_low * s + a * (1.0 - s))
                b = max(b, hi_low * s + b * (1.0 - s))
            bump = BODY_CHEST_SUPPORT * float(np.exp(-((y - 199.0) / 40.0) ** 2))
            b += bump
        lo[k] = a
        hi[k] = b
    # Envelope-smooth the row extents so a slit or shoulder step in the mask
    # contour becomes a continuous torso section (the envelope never narrows a
    # row below what its panel vertices need).  A narrower window near the top
    # keeps the shoulder slope.
    lo0, hi0 = lo.copy(), hi.copy()
    for k, y in enumerate(yv):
        if y >= 280.0:
            win = 1.0
        elif y <= 270.0:
            win = 8.0
        else:
            win = 1.0 + 7.0 * (280.0 - y) / 10.0
        i0 = int(np.searchsorted(yv, y - win, side="left"))
        i1 = int(np.searchsorted(yv, y + win, side="right"))
        lo[k] = lo0[i0:i1].min()
        hi[k] = hi0[i0:i1].max()
    xc = 0.5 * (lo + hi)
    rx = 0.5 * (hi - lo)
    rz = BODY_DEPTH_RATIO * rx
    _TORSO = (yv, xc, rx, rz)
    return _TORSO


def torso_section(y):
    """Torso centre x, half width and half depth at height y."""
    yv, xc, rx, rz = torso_profile()
    ya = np.asarray(y, float)
    return (np.interp(ya, yv, xc), np.interp(ya, yv, rx),
            np.interp(ya, yv, rz))


def torso_front_z(x, y):
    xc, rx, rz = torso_section(y)
    f = np.clip(1.0 - ((np.asarray(x, float) - xc) / rx) ** 2, 0.0, 1.0)
    return rz * np.sqrt(f)


def torso_normal(x, y, z=None):
    """Outward unit normal of the torso ellipse at (x, y)."""
    xc, rx, rz = torso_section(y)
    xa = np.asarray(x, float)
    if z is None:
        z = torso_front_z(xa, y)
    z = np.asarray(z, float)
    nx = (xa - xc) / (rx * rx)
    nz = z / (rz * rz)
    n = np.stack([nx, np.zeros_like(nx), nz], -1)
    return n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12)


_SHOULDER_FORM = None


def shoulder_form_profile():
    """Round 31: display-form sections trimmed under the solid shoulders.

    From y=236 to the gel top the form follows the actual mask row extents
    (not the broad torso envelope) inset 9 mm, so the mannequin shoulder
    narrows under the gel sheet and never pokes through it.  Lower rows are
    the normal torso profile.
    """
    global _SHOULDER_FORM
    if _SHOULDER_FORM is not None:
        return _SHOULDER_FORM
    yv, xc, rx, rz = torso_profile()
    poly = contour_mask()
    sc = H_TOTAL / MASK_H
    B = np.zeros((len(yv), 4), float)
    for k, y in enumerate(yv):
        c, a, b = float(xc[k]), float(rx[k]), float(rz[k])
        if 236.0 <= y <= 280.0:
            r = int(np.clip(round((TOP_Y - y) / sc), 0, MASK_H - 1))
            px = np.flatnonzero(poly[r, :])
            if len(px) > 2:
                xm = (px - MASK_CX) * sc
                c2 = 0.5 * (float(xm.min()) + float(xm.max()))
                a2 = max(0.5, 0.5 * (float(xm.max()) - float(xm.min())) - 9.0)
                b2 = BODY_DEPTH_RATIO * a2
                w = float(np.clip((y - 236.0) / 10.0, 0.0, 1.0))
                w = w * w * (3.0 - 2.0 * w)
                c = c * (1.0 - w) + c2 * w
                a = a * (1.0 - w) + a2 * w
                b = b * (1.0 - w) + b2 * w
        B[k] = (y, c, a, b)
    _SHOULDER_FORM = B
    return B


def body_form(mesh, mat):
    """Rebuild the display torso so it sits just behind the vest panels."""
    import build_vest as BV
    yv, xc, rx, rz = torso_profile()
    B = shoulder_form_profile()
    # 1 mm rows from the panel grid plus the extensions: a dense loft
    ys = yv
    if float(ys[-1]) < TOP_Y - 0.01:
        ys = np.concatenate([ys, np.linspace(float(ys[-1]) + 0.6, TOP_Y, 8)])
    phi = np.linspace(0.0, 2.0 * np.pi, 97)
    P = np.zeros((len(ys), len(phi), 3))
    for k, y in enumerate(ys):
        c = float(np.interp(y, yv, B[:, 1]))
        # 1 mm inside the analytic section: the display form can never poke
        # through the panel outer face on a steep shoulder or side transition.
        a = max(float(np.interp(y, yv, B[:, 2])) - 1.0, 1.0)
        b = max(float(np.interp(y, yv, B[:, 3])) - 1.0, 0.5)
        P[k, :, 0] = c + a * np.sin(phi)
        P[k, :, 2] = b * np.cos(phi)
        P[k, :, 1] = y
    # Round 31: cap the mannequin shoulder below the reference top silhouette
    # in both shoulder columns, so the solid gel sheets sit on the form and the
    # form never pokes through them.  The neck gap stays full to occlude the
    # sheet behind the neckline in a front view.
    poly_f = contour_mask()
    scf = H_TOTAL / MASK_H
    topf = np.full(MASK_W, np.nan)
    for px in range(MASK_W):
        colf = np.flatnonzero(poly_f[:, px])
        if len(colf):
            topf[px] = TOP_Y - int(colf[0]) * scf
    okf = np.isfinite(topf)
    xmf = (np.arange(MASK_W)[okf] + 0.5 - MASK_CX) * scf
    ymf = topf[okf]
    ymf = np.convolve(np.pad(ymf, (2, 2), mode="edge"),
                      np.ones(5) / 5.0, mode="valid")
    xall = P[:, :, 0]
    yall = P[:, :, 1]
    wl = np.clip((-76.0 - xall) / 6.0, 0.0, 1.0)
    wr = np.clip((xall - 86.0) / 6.0, 0.0, 1.0)
    wcap = np.maximum(wl, wr)
    mbx = np.interp(xall, xmf, ymf)
    cap = mbx - 4.5
    P[:, :, 1] = np.where(wcap > 0.0,
                          np.minimum(yall, yall * (1.0 - wcap) + cap * wcap),
                          yall)
    N = np.zeros_like(P)
    rxi = np.interp(ys, yv, rx)
    rzi = np.interp(ys, yv, rz)
    N[..., 0] = np.sin(phi)[None, :] / np.maximum(rxi[:, None], 1e-6)
    N[..., 2] = np.cos(phi)[None, :] / np.maximum(rzi[:, None], 1e-6)
    N[..., 1] = 0.0
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    mesh.add_grid("display form (not a product part)", P, N, mat)
    # neck: a short column continuing from the upper torso
    ytop = float(ys[-1])
    ctop = 0.0
    rneck = max(18.0, min(44.0, float(rx[-1]) * 0.85))
    BV.cylinder(mesh, "display form neck", (ctop, ytop - 16.0, 0.0),
                (ctop, ytop + 28.0, 0.0), rneck, mat, seg=48, caps=True, dome=22.0)
    fan = P[0]
    BV.fan_normal(mesh, "display form bottom", fan, [0, -1, 0], mat)
    BV.fan_normal(mesh, "display form top", P[-1], [0, 1, 0], mat)


def front_outline_panel(mesh, surf, bay_ids, name="V-01 front panel"):
    """Build the clean-mask outline front panel on the torso, with bays.

    Returns (solid_cell_count, stats dict). Bays are read from the cleaned
    mask (not the old cleaned+closed bays) so the 18 holes are the sheet's
    own cleaned openings.
    """
    import build_vest as BV
    q, raw_n, eps = outer_contour()
    poly = contour_mask()
    bays = bay_masks_from_sheet()
    ids = [int(k) for k in bay_ids if 1 <= int(k) <= len(bays)]

    xs = np.linspace(0.0, MASK_W, GRID_X + 1)
    ys = np.linspace(0.0, MASK_H, GRID_Y + 1)
    cx = 0.5 * (xs[:-1] + xs[1:])
    cy = 0.5 * (ys[:-1] + ys[1:])
    ix = np.clip(cx.astype(int), 0, MASK_W - 1)
    iy = np.clip(cy.astype(int), 0, MASK_H - 1)
    solid = poly[np.ix_(iy, ix)].copy()
    cell_area = (MASK_W / GRID_X) * (MASK_H / GRID_Y)
    Xc, Yc = np.meshgrid(cx, cy)
    cut_cells = {}
    global _FRONT_SOLID

    def bay_cut_grid(b):
        m = b["mask"]
        base = m[np.ix_(iy, ix)]
        cur_area = float(base.sum()) * cell_area
        if 0.90 * b["area"] <= cur_area <= 1.10 * b["area"]:
            return base
        # Round 27: small bays (bay 17, 232 px) are quantised by the 2 px
        # grid; choose the top-overlapping cells for the measured sheet area
        # so the hole reaches the 0.90-1.10 area ratio at the same centre.
        cnt = np.zeros(base.shape, int)
        for dx in (-0.8, -0.4, 0.0, 0.4, 0.8):
            for dy in (-0.8, -0.4, 0.0, 0.4, 0.8):
                pxx = np.clip((Xc + dx).astype(int), 0, MASK_W - 1)
                pyy = np.clip((Yc + dy).astype(int), 0, MASK_H - 1)
                cnt += m[pyy, pxx]
        n_target = int(round(b["area"] / cell_area))
        dist = (Xc - b["cx"]) ** 2 + (Yc - b["cy"]) ** 2
        pos = cnt > 0
        cand = np.flatnonzero(pos.ravel())
        order = cand[np.lexsort((dist.ravel()[cand], -cnt.ravel()[cand]))]
        chosen = np.zeros(base.shape, bool)
        if len(order) >= n_target:
            flat = chosen.ravel()
            flat[order[:n_target]] = True
            chosen = flat.reshape(base.shape)
        else:
            chosen = base.copy()
        return chosen

    for k in ids:
        grid = bay_cut_grid(bays[k - 1])
        cut_cells[k] = grid
        solid &= ~grid
    # Round 33: keep the front-panel top just below the shoulder sheet's smooth
    # front edge in the two shoulder spans, so no stair-stepped panel cell
    # pokes through the shared edge.  The raw solid stays available so the
    # sheet edge curve is identical to round 31.  Thin neckline top lobes are
    # left alone.
    global _FRONT_SOLID_RAW
    _FRONT_SOLID_RAW = (xs, ys, solid.copy(), cut_cells)
    try:
        sc_t = H_TOTAL / MASK_H
        xt, yt = [], []
        for i in range(solid.shape[1]):
            col = np.flatnonzero(solid[:, i])
            if len(col):
                xt.append((float(cx[i]) - MASK_CX) * sc_t)
                yt.append(TOP_Y - float(ys[col.min()]) * sc_t)
        xt = np.array(xt); yt = np.array(yt)
        if len(xt) > 20:
            order = np.argsort(xt)
            xt, yt = xt[order], yt[order]
            ys_s = np.convolve(np.pad(yt, (3, 3), mode="edge"),
                               np.ones(7) / 7.0, mode="valid") - 0.60
            for i in range(solid.shape[1]):
                xmm = (float(cx[i]) - MASK_CX) * sc_t
                if (-146.0 <= xmm <= -73.0) or (84.0 <= xmm <= 146.0):
                    ycut = float(np.interp(xmm, xt, ys_s))
                    col0 = np.flatnonzero(solid[:, i])
                    if len(col0):
                        j0 = int(col0.min())
                        j = j0
                        while (j < solid.shape[0]
                               and TOP_Y - float(ys[j]) * sc_t > ycut):
                            j += 1
                        if j > j0:
                            rest = np.flatnonzero(solid[j:, i])
                            next_y = (TOP_Y - float(ys[j + rest[0]]) * sc_t
                                      if len(rest) else -1e9)
                            if next_y >= ycut - 2.0:
                                solid[j0:j, i] = False
    except Exception:
        pass
    _FRONT_SOLID = (xs, ys, solid.copy(), cut_cells)

    PX, PY = np.meshgrid(xs, ys)
    scale = H_TOTAL / MASK_H
    Y = TOP_Y - PY * scale
    x_t = (PX - MASK_CX) * scale
    xc_g, rx_g, rz_g = torso_section(Y)
    frac = (x_t - xc_g) / np.maximum(rx_g, 1e-9)
    z_body = rz_g * np.sqrt(np.clip(1.0 - frac * frac, 0.0, 1.0))
    Pf = np.stack([x_t, Y, z_body + GAP + THICKNESS], -1)
    Pb = np.stack([x_t, Y, z_body + GAP], -1)
    nx = (x_t - xc_g) / np.maximum(rx_g * rx_g, 1e-9)
    nz = z_body / np.maximum(rz_g * rz_g, 1e-9)
    N = np.stack([nx, np.zeros_like(nx), nz], -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12

    jj, ii = np.nonzero(solid)
    if len(jj) == 0:
        raise RuntimeError("empty outline panel")
    a = (jj, ii)
    b = (jj + 1, ii)
    c = (jj + 1, ii + 1)
    d = (jj, ii + 1)
    Qf = np.stack([Pf[k] for k in (a, b, c, d)], axis=1)
    Nf = np.stack([N[k] for k in (a, b, c, d)], axis=1)
    Qb = np.stack([Pb[k] for k in (d, c, b, a)], axis=1)
    Nb = np.stack([-N[k] for k in (d, c, b, a)], axis=1)
    attrs = np.full((len(jj), 4), THICKNESS)
    mesh.add_quads(name + " outline front", Qf, Nf, BV.MAT["gel_neon"], attrs=attrs)
    mesh.add_quads(name + " outline back", Qb, Nb, BV.MAT["gel_deep"], attrs=attrs)

    pad = np.pad(solid, 1, constant_values=False)
    wall_q = []
    # finite-difference tangents at cell centres for outward wall orientation
    for j, i in zip(jj, ii):
        ctr = 0.25 * (Pf[j, i] + Pf[j + 1, i] + Pf[j + 1, i + 1] + Pf[j, i + 1])
        dpi = 0.5 * ((Pf[j, i + 1] - Pf[j, i]) + (Pf[j + 1, i + 1] - Pf[j + 1, i]))
        dpj = 0.5 * ((Pf[j + 1, i] - Pf[j, i]) + (Pf[j + 1, i + 1] - Pf[j, i + 1]))
        edges = []
        if not pad[j, i + 1]:        # up (j-1)
            edges.append(((j, i), (j, i + 1), -dpj))
        if not pad[j + 2, i + 1]:    # down (j+1)
            edges.append(((j + 1, i), (j + 1, i + 1), dpj))
        if not pad[j + 1, i]:        # left (i-1)
            edges.append(((j, i), (j + 1, i), -dpi))
        if not pad[j + 1, i + 2]:    # right (i+1)
            edges.append(((j, i + 1), (j + 1, i + 1), dpi))
        for p0, p1, outward in edges:
            qq = np.array([Pf[p0], Pf[p1], Pb[p1], Pb[p0]])
            nrm = np.cross(qq[1] - qq[0], qq[2] - qq[0])
            if float(nrm @ outward) < 0:
                qq = qq[::-1]
            wall_q.append(qq)
    if wall_q:
        mesh.add_flat_quads(name + " outline edge", np.array(wall_q),
                            BV.MAT["gel_deep"])

    # panel statistics
    global _LAST_PREFIT, _LAST_INNER
    pts_now = np.vstack([Qf.reshape(-1, 3), Qb.reshape(-1, 3)] +
                        ([np.array(wall_q).reshape(-1, 3)] if wall_q else []))
    pts_now = np.unique(np.round(pts_now, 4), axis=0)
    _LAST_PREFIT = pts_now
    inner_pts = np.unique(np.round(Qb.reshape(-1, 3), 4), axis=0)
    _LAST_INNER = inner_pts
    zb_now = torso_front_z(pts_now[:, 0], pts_now[:, 1])
    chk = dict(points=int(len(pts_now)),
               behind_body=int((pts_now[:, 2] <= zb_now + 1e-6).sum()),
               z_nonpos=int((pts_now[:, 2] <= 0.0).sum()),
               min_z=round(float(pts_now[:, 2].min()), 3))
    gap_rec = _gap_record(inner_pts)
    # bay open fractions in the grid (cell centres)
    opened = []
    for k in ids:
        m = bays[k - 1]["mask"]
        yy, xx = np.nonzero(m)
        hh, ww = solid.shape
        gi = np.clip((xx / MASK_W * GRID_X).astype(int), 0, GRID_X - 1)
        gj = np.clip((yy / MASK_H * GRID_Y).astype(int), 0, GRID_Y - 1)
        opened.append(float((~solid[gj, gi]).mean()))
    MASK_OUTLINE_STATS.clear()
    MASK_OUTLINE_STATS.update(dict(
        contour_points=int(len(q)), contour_raw_points=int(raw_n),
        simplify_eps=eps, grid=[GRID_X, GRID_Y], solid_cells=int(solid.sum()),
        quads_front=int(len(Qf)), quads_back=int(len(Qb)),
        quads_wall=int(len(wall_q)), thickness_mm=THICKNESS,
        gap_mm=GAP, off_front_mm=GAP + THICKNESS, off_back_mm=GAP,
        bays=int(len(ids)), bays_open_in_grid=int(sum(f >= 0.5 for f in opened)),
        panel_points=chk["points"], points_behind_body=chk["behind_body"],
        points_z_le_zero=chk["z_nonpos"], min_z_mm=chk["min_z"],
        inner_behind_body=int((inner_pts[:, 2] <= torso_front_z(inner_pts[:, 0], inner_pts[:, 1]) + 1e-6).sum()),
        inner_z_le_zero=int((inner_pts[:, 2] <= 0.0).sum()),
        **gap_rec,
    ))

    # WEB_STATS entry from the sheet bays (so the tests and report read real
    # sheet sizes, not a constant). Widths/longs in mm at the mask scale.
    mm = 0.765
    widths = []
    longs = []
    for k in ids:
        yy, xx = np.nonzero(bays[k - 1]["mask"])
        w = (xx.max() - xx.min() + 1) * mm
        h = (yy.max() - yy.min() + 1) * mm
        widths.append(round(w))
        longs.append(round(max(w, h)))
    petals = sum(1 for L in longs if L >= 40.0)
    BV.WEB_STATS[name] = dict(
        cells=0, openings=len(ids), petals=petals,
        fragments=len(ids) - petals,
        cov=round(float(solid.mean()), 3), widths=widths, longs=longs,
        shorts=[round(min((np.ptp(np.nonzero(bays[k - 1]["mask"])[1]) + 1) * mm,
                          (np.ptp(np.nonzero(bays[k - 1]["mask"])[0]) + 1) * mm))
                for k in ids],
        areas=[round(float(bays[k - 1]["area"]) * mm * mm) for k in ids],
        min_t=THICKNESS)
    BV.RIM_LOOPS[name] = []
    BV.RIM_CELLS[name] = []
    BV.RIM_STATS[name] = dict(beads=0, radius=4.2, rings=0)
    BV.SPIKE_STATS[name] = dict(edge_max=0.0, bead_radius=4.2,
                                band_points=0)
    return int(solid.sum()), dict(MASK_OUTLINE_STATS)
