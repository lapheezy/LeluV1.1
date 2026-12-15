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
OFF_FRONT = 2.5                  # mm off the torso surface
OFF_BACK = 1.0                   # mm off the torso surface
THICKNESS = 1.5                  # mm, OFF_FRONT - OFF_BACK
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


def recheck_after_build():
    """Re-check the stored panel points against the body after fit.

    The outline panel is not scaled by fit_to_sheet; the body form is scaled
    by its band factor. Check the unscaled panel points against the scaled
    body form surface (and z > 0).
    """
    import build_vest as BV
    global _LAST_PREFIT
    if _LAST_PREFIT is None or len(_LAST_PREFIT) == 0:
        return dict(points=0, behind_body=0, z_nonpos=0, min_z=0.0)
    pts = _LAST_PREFIT
    fac = BV.FIT_STATS.get("factor")
    behind = 0
    z_nonpos = int((pts[:, 2] <= 0.0).sum())
    for x, y, z in pts:
        if z <= 0.0 or y < -60.0 or y > 300.0:
            continue
        rx, rz = _body_radii(y)
        if fac is not None:
            bands = np.linspace(0.0, 1.0, len(fac))
            H = float(BV.FIT_STATS.get("height_mm", H_TOTAL))
            k = float(np.interp((293.5 - y) / H, bands, np.asarray(fac, float)))
            rx *= k
            rz *= k
        if rx <= 0 or abs(x) >= rx:
            continue
        zb = rz * np.sqrt(max(0.0, 1.0 - (x / rx) ** 2))
        if z <= zb + 1e-9:
            behind += 1
    chk = dict(points=int(len(pts)), behind_body=int(behind),
               z_nonpos=int(z_nonpos), min_z=round(float(pts[:, 2].min()), 3))
    MASK_OUTLINE_STATS.update(dict(
        panel_points=chk["points"], points_behind_body=chk["behind_body"],
        points_z_le_zero=chk["z_nonpos"], min_z_mm=chk["min_z"],
        checked_after_build=True))
    return chk


def trim_other_gel(mesh):
    """Trim other gel parts to the outer contour so they do not protrude.

    The clean-mask outline panel is the front edge. Back panel, straps and the
    separate drip capsules are trimmed to the same outer contour; the front
    panel, pendant and all other hardware are unchanged.
    """
    import build_vest as BV
    from lelu_render import Mesh
    # Trim to the sheet's own clean gel mask (outer contour minus every bay and
    # non-gel gap), so straps/back gel cannot fill a bay behind the outline
    # panel or stand outside the sheet's outer edge.
    poly = cleaned_gel()
    h, w = poly.shape
    scale = H_TOTAL / MASK_H
    gel_ids = np.array([i for i, mm in enumerate(BV.MATERIALS) if mm.get("gel")])
    m2 = Mesh()
    before = after = 0
    for idx, part in enumerate(mesh.parts):
        name, v0, nv, t0, nt = part
        V = mesh._v[idx]
        N = mesh._n[idx]
        T_global = mesh._t[idx]
        T = T_global - v0
        M = mesh._m[idx]
        A = mesh._a[idx]
        before += len(T)
        if "outline" in name or len(T) == 0:
            keep = np.ones(len(T), bool)
        else:
            c = V[T].mean(axis=1)
            px = np.round(MASK_CX + c[:, 0] / scale).astype(int)
            py = np.round((TOP_Y - c[:, 1]) / scale).astype(int)
            in_poly = ((px >= 0) & (px < w) & (py >= 0) & (py < h))
            inside = np.zeros(len(T), bool)
            inside[in_poly] = poly[np.clip(py[in_poly], 0, h - 1),
                                   np.clip(px[in_poly], 0, w - 1)]
            is_gel = np.isin(M, gel_ids)
            keep = (~is_gel) | inside
        if not keep.any():
            continue
        kt = T[keep]
        used = np.unique(kt)
        remap = np.full(nv, -1, int)
        remap[used] = np.arange(len(used))
        Vn = V[used]
        Nn = N[used]
        An = A[used] if len(A) == nv else None
        Mn = M[keep]
        m2.add_raw(name, Vn, Nn, remap[kt], Mn, attrs=An)
        after += len(kt)
    MASK_OUTLINE_STATS.update(dict(
        trimmed_tris_before=int(before), trimmed_tris_after=int(after),
        trimmed_tris_removed=int(before - after),
        clipped_parts="back panel, straps, drip capsules, node collars"))
    return m2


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
    for k in ids:
        solid &= ~bays[k - 1]["mask"][np.ix_(iy, ix)]

    PX, PY = np.meshgrid(xs, ys)
    scale = H_TOTAL / MASK_H
    Y = TOP_Y - PY * scale
    x_t = (PX - MASK_CX) * scale
    kx, kz = BV.shape(Y)
    sin_t = np.clip(x_t / (BV.A * kx + OFF_FRONT), -0.9995, 0.9995)
    th = np.arcsin(sin_t)
    u_arc = np.interp(th, BV._TH, BV._U)
    S = BV.SEAM_W + (u_arc - surf.u0)
    N = surf.normal(S, Y)
    Pf = surf.point(S, Y, OFF_FRONT)
    Pb = surf.point(S, Y, OFF_BACK)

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
    global _LAST_PREFIT
    pts_now = np.vstack([Qf.reshape(-1, 3), Qb.reshape(-1, 3)] +
                        ([np.array(wall_q).reshape(-1, 3)] if wall_q else []))
    pts_now = np.unique(np.round(pts_now, 4), axis=0)
    _LAST_PREFIT = pts_now
    chk = points_behind_body(pts_now)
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
        off_front_mm=OFF_FRONT, off_back_mm=OFF_BACK,
        bays=int(len(ids)), bays_open_in_grid=int(sum(f >= 0.5 for f in opened)),
        panel_points=chk["points"], points_behind_body=chk["behind_body"],
        points_z_le_zero=chk["z_nonpos"], min_z_mm=chk["min_z"],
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
