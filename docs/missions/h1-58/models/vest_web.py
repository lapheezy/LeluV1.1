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


def layout(seed, s0, s1, y0, y1, per_row, skip=None, scale=1.0,
           rs=(43.0, 53.0), ry=(0.42, 0.56), min_gap=12.0):
    """Openings on jittered rows, each with its own size, angle and outline.

    `per_row` is the count in each row, bottom first. `skip(s, y)` may veto an
    opening (the core pod needs a solid plate behind it). A candidate that would
    touch an accepted opening is dropped, so every strand between two openings
    is at least `min_gap` wide and no two voids merge into one.

    Every value comes from the seed: row height, column position, size, aspect,
    rotation and outline phase. The result is reproducible and is never a grid.
    """
    r = rng(seed)
    rows = len(per_row)
    out = []
    for j, n in enumerate(per_row):
        if n <= 0:
            continue
        yc = y0 + (j + 0.5) * (y1 - y0) / rows
        yc += r.uniform(-0.09, 0.09) * (y1 - y0) / rows
        for i in range(n):
            sc = s0 + (i + 0.5) * (s1 - s0) / n
            sc += r.uniform(-0.16, 0.16) * (s1 - s0) / n
            rr = scale * r.uniform(*rs)
            ry_c = rr * r.uniform(*ry)
            ang = r.uniform(-0.42, 0.42)
            amp = r.uniform(0.08, 0.26)
            ph = r.uniform(0.0, 2.0 * np.pi)
            if skip is not None and skip(sc, yc, rr, ry_c):
                continue
            clash = False
            for (oc, oy, orr, ory, *_rest) in out:
                dx = (sc - oc) / (rr + orr + min_gap)
                dy = (yc - oy) / (ry_c + ory + min_gap)
                if dx * dx + dy * dy < 1.0:
                    clash = True
                    break
            if clash:
                continue
            out.append((sc, yc, rr, ry_c, ang, amp, ph))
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
        # A gel drip is a fat lobe with a rounded tip, not a blade: the 0.80
        # power keeps the sides full and closes the tip in a tight curve.
        out = out + np.where(u < 1.0, dep * np.clip(1.0 - u ** 2.6, 0.0, 1.0) ** 0.80, 0.0)
    return out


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
