"""H1.58 phase B: the organic strand web.

The phase A vest was a sheet with one circle per lattice cell. This module
builds the opposite: a seeded layout of irregular openings (ovals, teardrops
and leaf shapes at different sizes and angles), and the gel is the material
between them. A coverage field turns that layout into one surface: thickness
falls smoothly to zero at an opening rim, so each opening is a soft void and
each strand is part of the same skin. Where two openings sit close the strand
is thin; where they are far apart it is thick and rounded. Nothing repeats.

Every number here is `estimated` from the owner's reading of the product sheet
(the sheet carries no scale) or `proposed` by this phase. Nothing is measured.

Units are millimetres, in the panel's own (s, y) coordinates.
"""

import numpy as np

SEED = 20261213          # fixed: the same vest on every build
WEB_T = 7.0              # strand thickness at the crown, estimated
FEATHER = 2.6            # mm of soft edge at an opening rim, proposed
SHAPE = 0.20             # outline irregularity, proposed (0 = ellipse)


def rng(seed):
    return np.random.default_rng(int(seed))


def outline(cell, n=160):
    """One opening's exact contour in (s, y), sampled at `n` angles.

    This is the same level set that `coverage` scores against, so the curve is
    the boundary of the void to the last digit, not a grid approximation of it.
    The bead is swept along this curve.
    """
    sc, yc, rx, ry, ang, amp, ph = cell
    th = np.linspace(0.0, 2.0 * np.pi, int(n), endpoint=False)
    k = 1.0 + amp * np.sin(3.0 * th + ph)
    u, v = k * np.cos(th) * rx, k * np.sin(th) * ry
    ca, sa = np.cos(ang), np.sin(ang)
    return np.stack([sc + u * ca - v * sa, yc + u * sa + v * ca], 1)


def _gap_between(a, b, n=48):
    """Signed clearance between two openings in mm (negative if they overlap).

    Sampled on the two exact contours. The old test compared axis-aligned
    half-axes, which passes for two tilted petals that actually cross, and that
    is how the front merged into seven voids.
    """
    d = 1e9
    for cell, other in ((a, b), (b, a)):
        pts = outline(cell, n)
        sc, yc, rx, ry, ang, amp, ph = other
        ca, sa = np.cos(ang), np.sin(ang)
        dx, dy = pts[:, 0] - sc, pts[:, 1] - yc
        u = (dx * ca + dy * sa) / rx
        v = (-dx * sa + dy * ca) / ry
        rho = np.sqrt(u * u + v * v) / np.maximum(
            1.0 + amp * np.sin(3.0 * np.arctan2(v, u) + ph), 0.35)
        d = min(d, float(((rho - 1.0) * min(rx, ry)).min()))
    return d


def layout(seed, s0, s1, y0, y1, per_row, skip=None, scale=1.0,
           rs=(43.0, 53.0), ry=(0.42, 0.56), min_gap=12.0,
           tilt=(0.0, 0.0), elong=(0.30, 0.46), rs_rows=None, y_rows=None):
    """Openings on jittered rows, each with its own size, angle and outline.

    `per_row` is the count in each row, bottom first. `skip(s, y)` may veto an
    opening (the core pod needs a solid plate behind it). A candidate that would
    touch an accepted opening is dropped, so every strand between two openings
    is at least `min_gap` wide and no two voids merge into one.

    Every value comes from the seed: row height, column position, size, aspect,
    rotation and outline phase. The result is reproducible and is never a grid.

    `rs_rows` gives each row its own size range and `y_rows` its own band, so a
    couple of tall petals can run down the chest beside small ones. That is the
    variety the sheet shows, and it cannot come from one range for all rows.
    """
    r = rng(seed)
    rows = len(per_row)
    out = []
    for j, n in enumerate(per_row):
        if n <= 0:
            continue
        for i in range(n):
            if y_rows is not None:
                ya, yb = y_rows[j]
                yc0 = 0.5 * (ya + yb)
                yband = yb - ya
            else:
                yc0 = y0 + (j + 0.5) * (y1 - y0) / rows
                yband = (y1 - y0) / rows
            sc0 = s0 + (i + 0.5) * (s1 - s0) / n
            for _try in range(80):
                sc = sc0 + r.uniform(-0.38, 0.38) * (s1 - s0) / n
                yc = yc0 + r.uniform(-0.26, 0.26) * yband
                rr = scale * r.uniform(*(rs_rows[j] if rs_rows else rs))
                ry_c = rr * r.uniform(*ry)
                ang = r.uniform(*tilt) if tilt != (0.0, 0.0) else r.uniform(-0.42, 0.42)
                amp = r.uniform(0.06, 0.16)
                ph = r.uniform(0.0, 2.0 * np.pi)
                cell = (sc, yc, rr, ry_c, ang, amp, ph)
                # B2: a petal must fit inside the panel; one that crossed the
                # neck edge was clipped and counted as a 27 mm half-void.
                ol = outline(cell, 24)
                if (ol[:, 0].min() < s0 - 10 or ol[:, 0].max() > s1 + 10
                        or ol[:, 1].min() < y0 - 10 or ol[:, 1].max() > y1 + 10):
                    continue
                if skip is not None:
                    # B2: test the whole outline, not just the centre. A petal
                    # whose centre cleared the dock's plate but whose tip did
                    # not was cut in half by it and left a 23 x 7 mm sliver.
                    if skip(sc, yc, rr, ry_c) or any(
                            skip(s_, y_, rr, ry_c)
                            for (s_, y_) in ol):
                        continue
                if any(_gap_between(cell, o) < min_gap for o in out):
                    continue
                out.append(cell)
                break
    return np.array(out, float)


def coverage(S, Y, cells, feather=FEATHER):
    """Material coverage 0..1: 0 inside an opening, 1 on a strand crown.

    Each opening is a rotated ellipse whose radius is modulated by its own
    three-lobe outline, so the shape is a leaf or a teardrop rather than a
    circle. The nearest boundary wins, so openings never overlap and the strip
    of gel between two of them is a strand with a soft edge on both sides.
    """
    best = np.full(S.shape, 1e9)
    for (sc, yc, rs, ry, ang, amp, ph) in cells:
        ca, sa = np.cos(ang), np.sin(ang)
        dx, dy = S - sc, Y - yc
        u = (dx * ca + dy * sa) / rs
        v = (-dx * sa + dy * ca) / ry
        rho = np.sqrt(u * u + v * v)
        th = np.arctan2(v, u)
        rho = rho / (1.0 + amp * np.sin(3.0 * th + ph))
        best = np.minimum(best, (rho - 1.0) * min(rs, ry))
    c = np.clip(best / feather, 0.0, 1.0)
    return c * c * (3.0 - 2.0 * c)


def drips(s, lobes):
    """Hanging depth at a hem position: a sum of rounded lobes.

    `lobes` is a list of (centre_s, half_width, depth). The profile closes at
    both ends, so each drip is a lobe of the gel, not a blade pushed through the
    hem.
    """
    s = np.asarray(s, float)
    out = np.zeros_like(s)
    for c, r, dep in lobes:
        u = np.abs(s - c) / r
        # B2 round 3: a finger of gel. Parallel sides to 45 per cent of its
        # width, then a half-ellipse tip, so it reads as a hanging drop and not
        # as a wedge (a plain ellipse tip over a 1.6 mm grid is a needle).
        # B2 round 4: a half-circle tip. The 0.35 power left a needle at the
        # end, so a drip read as an icicle; square root ends in a round drop.
        inner = np.clip((u - 0.40) / 0.60, 0.0, 1.0)
        prof = np.clip(1.0 - inner * inner, 0.0, 1.0) ** 0.5
        out = out + np.where(u < 1.0, dep * prof, 0.0)
    return out


def clearance(S, Y, cells):
    """Distance in mm from each point to the nearest opening rim (0 on a rim).

    This is what rounds a ribbon's section: the gel is 3.9 mm thick at the edge
    of an opening and reaches its full 7 mm about 6 mm inside the strand, so the
    cross-section is a dome with a fillet, not a slab with a cut edge.
    """
    best = np.full(S.shape, 1e9)
    for (sc, yc, rx, ry, ang, amp, ph) in cells:
        ca, sa = np.cos(ang), np.sin(ang)
        dx, dy = S - sc, Y - yc
        u = (dx * ca + dy * sa) / rx
        v = (-dx * sa + dy * ca) / ry
        rho = np.sqrt(u * u + v * v) / np.maximum(
            1.0 + amp * np.sin(3.0 * np.arctan2(v, u) + ph), 0.35)
        best = np.minimum(best, (rho - 1.0) * min(rx, ry))
    return best


def clearance2(S, Y, cells):
    """The two nearest rim distances, in mm.

    d1 is the distance to the closest opening, d2 to the next closest. On a
    strand between two openings d1 + d2 is that strand's width, so the pair is
    what lets the section be a round tube across the whole ribbon instead of a
    plateau with a filleted edge.
    """
    best = np.full(S.shape, 1e9)
    second = np.full(S.shape, 1e9)
    for (sc, yc, rx, ry, ang, amp, ph) in cells:
        ca, sa = np.cos(ang), np.sin(ang)
        dx, dy = S - sc, Y - yc
        u = (dx * ca + dy * sa) / rx
        v = (-dx * sa + dy * ca) / ry
        rho = np.sqrt(u * u + v * v) / np.maximum(
            1.0 + amp * np.sin(3.0 * np.arctan2(v, u) + ph), 0.35)
        d = (rho - 1.0) * min(rx, ry)
        second = np.minimum(second, np.where(d < best, best, d))
        best = np.minimum(best, d)
    return best, second


def labels(mask):
    """4-connected components of a boolean grid, as a list of index arrays."""
    h, w = mask.shape
    seen = np.zeros_like(mask, bool)
    out = []
    for j in range(h):
        for i in range(w):
            if not mask[j, i] or seen[j, i]:
                continue
            stack = [(j, i)]
            seen[j, i] = True
            cells = []
            while stack:
                y, x = stack.pop()
                cells.append((y, x))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not seen[yy, xx]:
                        seen[yy, xx] = True
                        stack.append((yy, xx))
            out.append(np.array(cells, int))
    return out


def openings(cov, S, Y):
    """Every void inside the panel: area, centre and bounding size, in mm.

    A void that touches the grid border is not an opening (it is the outside of
    the panel), so it is dropped.
    """
    void = cov < 0.02
    h, w = void.shape
    res = []
    ds = abs(S[0, 1] - S[0, 0]) if w > 1 else 1.0
    dy = abs(Y[1, 0] - Y[0, 0]) if h > 1 else 1.0
    for cells in labels(void):
        ys, xs = cells[:, 0], cells[:, 1]
        if ys.min() == 0 or xs.min() == 0 or ys.max() == h - 1 or xs.max() == w - 1:
            continue
        if len(cells) < 6:
            continue
        res.append(dict(area=float(len(cells) * ds * dy),
                        s=float(S[ys, xs].mean()), y=float(Y[ys, xs].mean()),
                        w=float((xs.max() - xs.min() + 1) * ds),
                        h=float((ys.max() - ys.min() + 1) * dy)))
    return res
