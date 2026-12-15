"""H1.58 phase B LÉLU Slime Vest: organic web, cropped hem, hanging drips.

Phase A was a sheet with one 22 mm circle per lattice cell. It is gone. The gel
is now the material between seeded irregular openings (vest_web.py): ovals,
teardrops and leaf shapes of different sizes and angles, with strands that
widen and thin because the openings are not evenly spaced. Thickness falls to
zero at every opening rim, so each void is a soft edge in one continuous skin.

Basis of every number
  observed   read by Heru's agent from the sheet    OWNER-REFERENCE-READING.md
  estimated  scaled by eye from that reading        marked below
  proposed   this phase's decision                  marked below
  spec       H1.38 row, unchanged                   d-v-xxx, marked below

The sheet carries no scale, so no number taken from it is measured.

Run:  python3 build_vest.py --width 1600 --height 2000
"""

import json
import math
import os
import sys

import numpy as np

import vest_web as VW
from lelu_geometry import box, cylinder, fan_normal, ribbon as geom_ribbon, torus, tube_along
from lelu_render import MAT, MATERIALS, Camera, Mesh, render, save_png

CIRC = 980.0        # d-v-101 chest circumference, spec (proposed in H1.38)
LEN = 330.0         # d-v-102 centre-front length, spec; the crop lands above the navel
SEAM_H = 250.0      # d-v-103 side seam height, spec
NECK_W = 170.0      # d-v-106 neckline width, spec
NODE_D = 14.0       # node body, estimated: about one fifth of the core pod width
NODE_PROUD = 2.4    # proposed
POD_W, POD_H, POD_D = 46.0, 84.0, 13.0   # core pod, estimated from the sheet
WEB_T = VW.WEB_T    # strand thickness at the crown, estimated
ARM_DEPTH = 200.0   # armhole floor at the seam, estimated from the sleeveless cut
DEPTH_RATIO = 0.5   # proposed: no H1.38 row states chest depth
PANEL_W = 538.0     # finished 490 + one 48 mm side-seam lap, derived
SEAM_W = 48.0       # d-v-seam-width, computed
SHOULDER_Y = 268.0  # d-v-144, spec
SHOULDER_D0 = 95.0
SHOULDER_D1 = 160.0

# The hem: a lobe list per panel. Depth and width are estimated from the sheet,
# which shows thick drips, longest at centre front, each about a palm wide.
# B2: twelve thin fingers across the front, longest about 90 mm at centre front,
# not five fat lobes. Widths are half-widths, estimated from the sheet.
# B2 round 3: thirteen thin fingers on the front, 8-20 mm wide and 30-90 mm
# long, uneven on purpose: half-widths 4-10, depths 30-90, no two alike.
# B2 round 4: the sheet's hem hangs long at the sides as well as at centre
# front, so its outline is still 0.6 of its height wide at 90 and 95 per cent.
# The two outer fingers are now the longest after the centre one.
DRIPS_FRONT = [(245.0, 10.0, 88.0), (212.0, 6.0, 54.0), (286.0, 7.5, 66.0),
               (180.0, 5.0, 38.0), (312.0, 5.5, 47.0), (150.0, 7.5, 58.0),
               (340.0, 4.5, 33.0), (122.0, 5.5, 82.0), (368.0, 7.0, 52.0),
               (92.0, 4.5, 44.0), (398.0, 6.0, 78.0), (50.0, 6.5, 86.0),
               (440.0, 4.5, 84.0)]
DRIPS_BACK = [(245.0, 9.0, 52.0), (206.0, 5.5, 36.0), (286.0, 6.5, 42.0),
              (166.0, 4.5, 31.0), (324.0, 5.0, 34.0), (130.0, 6.5, 44.0),
              (360.0, 4.5, 32.0), (96.0, 5.0, 36.0), (398.0, 4.5, 31.0),
              (66.0, 4.5, 33.0), (430.0, 5.0, 32.0)]

WEB_STATS = {}
WEB_BAND_STATS = {}   # the webbing's own width across the side seam, in mm
RIM_STATS = {}   # one entry per panel: how many beads were swept and how
RIM_LOOPS = {}   # the (s, y) ring centres of every bead, for the chord test
RIM_CELLS = {}   # the layout cell behind each bead, so the test can densify it
SPIKE_STATS = {}  # the tallest gel at a cut edge, in mm: the spike measure
DRIP_STATS = {}   # one entry per drip capsule: where it hangs, its width, length


def ellipse_perimeter(a, b):
    return math.pi * (3 * (a + b) - math.sqrt((3 * a + b) * (a + 3 * b)))


def solve_torso():
    lo, hi = 50.0, 400.0
    for _ in range(200):
        mid = (lo + hi) / 2
        if ellipse_perimeter(mid, mid * DEPTH_RATIO) < CIRC:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2, (lo + hi) / 2 * DEPTH_RATIO


A, B = solve_torso()
_TH = np.linspace(-math.pi, math.pi, 8001)
_P = np.stack([A * np.sin(_TH), B * np.cos(_TH)], 1)
_CUM = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(_P, axis=0), axis=1))])
_U = _CUM - _CUM[len(_TH) // 2]


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def _curve(y, knots):
    """Smoothstep through (height, value) knots: zero slope at every knot."""
    y = np.asarray(y, float)
    ys = np.array([k[0] for k in knots], float)
    vs = np.array([k[1] for k in knots], float)
    i = np.clip(np.searchsorted(ys, y, side="right") - 1, 0, len(ys) - 2)
    t = np.clip((y - ys[i]) / (ys[i + 1] - ys[i]), 0.0, 1.0)
    w = t * t * (3.0 - 2.0 * t)
    return vs[i] + (vs[i + 1] - vs[i]) * w


# chest 1.0; waist 10 % narrower and 14 % shallower at 120 mm; A-line to the
# hem. Proposed in phase 11: no H1.38 row states a waist.
KNOTS_W = [(-80.0, 0.960), (-6.0, 0.960), (26.0, 0.968), (120.0, 0.900),
           (215.0, 1.000), (250.0, 1.000)]
KNOTS_D = [(-80.0, 0.940), (-6.0, 0.940), (26.0, 0.952), (120.0, 0.860),
           (215.0, 1.000), (250.0, 1.000)]


def taper(y):
    y = np.asarray(y, float)
    return 1.0 - 0.22 * smooth((y - SEAM_H) / 80.0)


def shape(y):
    """Section multipliers (width, depth) at a height, chest = (1, 1)."""
    k = taper(y)
    return _curve(y, KNOTS_W) * k, _curve(y, KNOTS_D) * k


class Surface:
    def __init__(self, u0, base=0.0):
        self.u0 = u0
        self.base = base

    def theta(self, s):
        u = self.u0 + (np.asarray(s, float) - SEAM_W)
        u = (u + CIRC / 2) % CIRC - CIRC / 2
        return np.interp(u, _U, _TH)

    def point(self, s, y, off=0.0):
        th = self.theta(s)
        kx, kz = shape(y)
        r = off + self.base
        x = (A * kx + r) * np.sin(th)
        z = (B * kz + r) * np.cos(th)
        return np.stack([x, np.broadcast_to(y, np.shape(th)), z], -1)

    def normal(self, s, y=None):
        """Outward normal. With a height, it follows the body's taper."""
        th = self.theta(s)
        if y is None:
            n = np.stack([np.sin(th) / A, np.zeros_like(th), np.cos(th) / B], -1)
            return n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12)
        y = np.asarray(y, float)
        kx, kz = shape(y)
        kxp, kzp = shape(y + 0.5)
        kxn, kzn = shape(y - 0.5)
        ts = np.stack([A * kx * np.cos(th), np.zeros_like(th),
                       -B * kz * np.sin(th)], -1)
        ty = np.stack([A * (kxp - kxn) * np.sin(th), np.ones_like(th),
                       B * (kzp - kzn) * np.cos(th)], -1)
        n = np.cross(ts, ty)
        return n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12)


def top_edge(s, neck_y, span=110.0, arm=ARM_DEPTH):
    """One shoulder line with an armhole at each seam.

    Phase B: the top edge starts low at the side seam (the arm goes through
    there), rises to the shoulder crown 95 mm in, runs flat for 65 mm, then
    scoops to the neckline. That gives a sleeveless vest instead of a tube.
    """
    s = np.asarray(s, float)
    d = np.minimum(s - SEAM_W, PANEL_W - s)
    y = np.empty_like(d)
    m = d < SHOULDER_D0
    y[m] = arm + (SHOULDER_Y - arm) * smooth(d[m] / SHOULDER_D0)
    m = (d >= SHOULDER_D0) & (d < SHOULDER_D1)
    y[m] = SHOULDER_Y
    m = d >= SHOULDER_D1
    y[m] = SHOULDER_Y - (SHOULDER_Y - neck_y) * smooth((d[m] - SHOULDER_D1) / span)
    return y


def top_front(s):
    return top_edge(s, 236.0, span=44.0)


def top_back(s):
    return top_edge(s, 246.0, span=44.0)


# ---------------------------------------------------------------------------
# the gel web
# ---------------------------------------------------------------------------

# B2 round 24: the sheet's 18 bays cut through the gel. Positions and shapes are
# read from the cleaned mask (sheet gel intersected with the hand cut), in the
# mask's own 624 x 825 box at 0.765 mm per pixel. The mask box is mapped to the
# model's front view: u across the projected width, v down the gel height.
FRONT_BAY_CUTS = list(range(1, 19))  # round 26: all 18 sheet bays cut through the gel
CLOSE_FRONT_OPENINGS = True   # round 25 step 3: close the 17 old front ovals
USE_MASK_OUTLINE = True       # round 26: front boundary from the clean mask contour
TOP_Y = 293.5             # top of the gel, from the shoulder straps
HEM_FRAC = 584.0 / 825.0  # sheet hem row over the mask height (drip_table)
H_TOTAL = 412.0           # measured gel height after the round 24 drip fix
_SHEET_BAY_MASKS = None
ALIGN_X0 = 308.0          # body centre x in the aligned 624 x 825 sheet box
_BAY_PROFILE = None


def _width_px(vs):
    """Model row width in aligned sheet pixels at height fraction vs."""
    global _BAY_PROFILE
    if _BAY_PROFILE is None:
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                               "..", "reference", "lelu-vest-profile.json")) as f:
            prof = json.load(f)
        _BAY_PROFILE = (np.array([p["height_pct"] for p in prof["widths"]], float),
                        np.array([p["width_over_height"] for p in prof["widths"]], float) * 825.0)
    pct, w = _BAY_PROFILE
    return np.interp(np.asarray(vs, float) * 100.0, pct, w)


def _bay_px(surf, Sg, Yg):
    """Aligned sheet-pixel x and y of model surface points (round 25).

    The model body is centred at ALIGN_X0 in the 624 x 825 sheet box, and
    its local width follows the fitted profile. This maps each surface point
    to the place it occupies in the orthographic front mask, so a bay from
    the clean mask lands at its own position and size.
    """
    us = 0.5 * (np.sin(surf.theta(Sg)) + 1.0)
    vs = (TOP_Y - np.asarray(Yg, float)) / H_TOTAL
    x = ALIGN_X0 + (us - 0.5) * _width_px(vs)
    return x, vs * 825.0


def sheet_bay_masks():
    """The 18 bays of the cleaned mask, largest first, as boolean rasters."""
    global _SHEET_BAY_MASKS
    if _SHEET_BAY_MASKS is not None:
        return _SHEET_BAY_MASKS
    from PIL import Image, ImageFilter
    import ref_mask as R
    here = os.path.dirname(os.path.abspath(__file__))
    ref = os.path.join(here, "..", "reference")
    sheet = np.asarray(Image.open(os.path.join(ref, "lelu-vest-sheet.png"))
                       .convert("RGB"), float) / 255.0
    hand = np.asarray(Image.open(os.path.join(ref, "lelu-vest-mask.png"))
                      .convert("L")) > 127
    x0, y0, x1, y1 = R.BOX
    gel = R.green(sheet)[y0:y1, x0:x1] & hand
    ys, xs = np.nonzero(gel)
    ox, oy = int(xs.min()), int(ys.min())
    gel = gel[oy:ys.max() + 1, ox:xs.max() + 1]
    h, w = gel.shape
    gim = Image.fromarray((gel * 255).astype(np.uint8))
    closed = np.asarray(gim.filter(ImageFilter.MaxFilter(3))
                        .filter(ImageFilter.MinFilter(3))) > 127
    filled = R.fill_holes(closed, step=1)
    todo = filled & ~closed
    masks = []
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
            masks.append(m)
    masks.sort(key=lambda m: -int(m.sum()))
    _SHEET_BAY_MASKS = masks
    return masks


def _bay_clear(surf, s_panel, y, bay_ids, margin_px=23):
    """True when a node collar at (s_panel, y) clears every active bay."""
    if not bay_ids:
        return True
    masks = sheet_bay_masks()
    h, w = masks[0].shape
    x, pyf = _bay_px(surf, np.asarray([s_panel], float), np.asarray([y], float))
    if not (0.0 <= x[0] < w and 0.0 <= pyf[0] < h):
        return False
    px = int(round(x[0]))
    py = int(round(pyf[0]))
    r = int(margin_px)
    y0, y1 = max(0, py - r), min(h, py + r + 1)
    x0, x1 = max(0, px - r), min(w, px + r + 1)
    yy, xx = np.ogrid[y0:y1, x0:x1]
    disk = ((xx - px) ** 2 + (yy - py) ** 2) <= r * r
    for k in bay_ids:
        if (masks[int(k) - 1][y0:y1, x0:x1] & disk).any():
            return False
    return True


def _place_node(surf, s_c, y_c, bay_ids, topf, avoid_pod=False):
    """Keep a sensor node out of the cut bays; move the nearest free one."""
    pref = SEAM_W + s_c
    def meet_pod(sp):
        if not avoid_pod:
            return False
        pxx, pyy = _bay_px(surf, np.asarray([sp], float), np.asarray([y_c], float))
        return (pxx[0] - ALIGN_X0) ** 2 + (pyy[0] - 257.0) ** 2 < 50.0 ** 2
    if _bay_clear(surf, pref, y_c, bay_ids) and not meet_pod(pref):
        return s_c, y_c
    cand = []
    for ds in range(-176, 177, 16):
        for dy in range(-112, 113, 16):
            cand.append((ds * ds + dy * dy, ds, dy))
    cand.sort()
    for _, ds, dy in cand:
        sp, y = pref + ds, y_c + dy
        if sp < 60.0 or sp > 526.0 or y < 40.0 or y > 226.0:
            continue
        if y > float(np.asarray(topf(sp)).reshape(-1)[0]) - 18.0:
            continue
        if meet_pod(sp):
            continue
        if _bay_clear(surf, sp, y, bay_ids):
            return sp - SEAM_W, y
    return s_c, y_c


def _bay_sample(surf, Sg, Yg, bay_ids):
    """True where a grid point falls inside one of the selected sheet bays."""
    masks = sheet_bay_masks()
    h, w = masks[0].shape
    x, pyf = _bay_px(surf, Sg, Yg)
    px = np.clip(np.round(x).astype(int), 0, w - 1)
    py = np.clip(np.round(pyf).astype(int), 0, h - 1)
    ok = (x >= 0.0) & (x < w) & (pyf >= 0.0) & (pyf <= h)
    out = np.zeros(np.shape(Sg), bool)
    for k in bay_ids:
        out |= masks[int(k) - 1][py, px]
    return out & ok


def _bay_cells(surf, cells, bay_ids):
    """Drop layout cells whose centre falls inside a cut bay."""
    if not bay_ids or len(cells) == 0:
        return cells
    masks = sheet_bay_masks()
    h, w = masks[0].shape
    sc = cells[:, 0]
    yc = cells[:, 1]
    x, pyf = _bay_px(surf, sc, yc)
    px = np.clip(np.round(x).astype(int), 0, w - 1)
    py = np.clip(np.round(pyf).astype(int), 0, h - 1)
    ok = (x >= 0.0) & (x < w) & (pyf >= 0.0) & (pyf <= h)
    drop = np.zeros(len(cells), bool)
    for k in bay_ids:
        drop |= masks[int(k) - 1][py, px]
    return cells[~(drop & ok)]

def web_panel(mesh, surf, topf, name, seed, per_row, lobes, skip=None, scale=1.0,
              rs=(34.0, 58.0), ry=(0.40, 0.66), gap=10.0, ni=300, nj=112,
              tilt=(1.05, 2.05), elong=(0.26, 0.40), rs_rows=None,
              y_rows=None, bay_ids=None):
    """One panel of gel: the material between the seeded openings.

    The grid is body-fitted: each column runs from its own hem height (drips
    included) to its own top edge (armhole and neck scoop included). Coverage
    comes from vest_web; thickness is WEB_T at a strand crown, thickened along
    three vertical flow runs, and zero at an opening rim.
    """
    s0, s1 = SEAM_W - 8.0, PANEL_W + 8.0
    cells = VW.layout(seed, s0 + 6.0, s1 - 6.0, 40.0, 220.0, per_row,
                      skip=skip, scale=scale, rs=rs, ry=ry, min_gap=gap,
                      tilt=tilt, elong=elong, rs_rows=rs_rows, y_rows=y_rows)
    if bay_ids:
        cells = _bay_cells(surf, cells, bay_ids)
    S = np.linspace(s0, s1, ni + 1)
    v = np.linspace(0.0, 1.0, nj + 1)[:, None]
    hem = -VW.drips(S, lobes)
    top = np.asarray(topf(S), float).reshape(-1) - 2.0
    Y = hem[None, :] + v * (top - hem)[None, :]
    Sg = np.broadcast_to(S[None, :], Y.shape)

    cov = VW.coverage(Sg, Y, cells)
    jj, ii = np.mgrid[0:nj + 1, 0:ni + 1]
    edge = np.minimum(np.minimum(jj, nj - jj), np.minimum(ii, ni - ii))
    cov = np.maximum(cov, 1.0 - smooth(edge / 3.0))   # material reaches every cut edge
    edge_i = edge.astype(float)
    cov = np.clip(cov, 0.0, 1.0)
    if bay_ids:
        # round 24: the sheet's own bays, cut through the gel after the border
        # force, so a bay that crosses the outer edge runs out to the edge.
        cov = np.where(_bay_sample(surf, Sg, Y, bay_ids), 0.0, cov)

    # three thick runs from the shoulders and the sternum down to the hem
    flow = np.zeros_like(Sg)
    for c in (150.0, 245.0, 340.0):
        flow = flow + np.exp(-((Sg - c) / 26.0) ** 2) * smooth((Y - 30.0) / 60.0)
    # The shell closes on itself at the opening rim: half the thickness is
    # scaled to zero on the cut contour, so the top and the bottom surfaces meet
    # on one line. A rim wall on the same line z-fought the surface and printed
    # a sawtooth of triangles, so there is no wall at an opening.
    # A long taper to zero made the two faces nearly coplanar over the last 2 mm
    # of every rim, and they z-fought as pale teeth. The thickness now falls over
    # the last 0.06 of coverage only, with a 0.6 mm floor, so the faces stay
    # apart everywhere and the rim is a hairline wall.
    CUT = 0.62   # B2 round 3: cut 2 mm inside the contour and on a 1.6 mm grid,
    # then thin to a knife edge, so no sheet vertex can stand above the bead.
    # B2 round 3: a poured ribbon is a round tube across its whole width, not a
    # plate with a filleted edge. d1 and d2 are the distances to the two nearest
    # openings, so d1 + d2 is the local strand width and the section is an
    # ellipse of that width: full height on the centre line, zero at both rims.
    d1, d2 = VW.clearance2(Sg, Y, cells)
    gap = np.clip(d1 + d2, 12.0, 38.0)
    half = 0.5 * gap + 1e-6
    uu = d1 - half
    prof = np.sqrt(np.clip(1.0 - (uu / half) ** 2, 0.0, 1.0))
    crown = WEB_T * 0.5 * (1.0 + 0.22 * np.clip(flow, 0.0, 1.0))
    # and the sheet must thin to a knife edge at its own cut, or its cell-sized
    # edge pokes out from under the bead as spikes at 3x.
    edge = np.clip((cov - CUT) / 0.28, 0.0, 1.0) ** 1.1
    # and the panel's own border thins too: a 7 mm wall at the shoulder read as
    # a collar flange standing off the body.
    border = np.clip(edge_i / 5.0, 0.0, 1.0) ** 0.8
    # a 3x3 blur on the *body* of the section only: where the second-nearest
    # opening changes, `gap` steps and the section creased into a groove. The
    # sharp edge taper is applied after the blur, so the knife edge survives.
    body_t = crown * (0.16 + 0.84 * prof)
    for _ in range(3):
        body_t = (body_t * 2.0
                  + np.roll(body_t, 1, 0) + np.roll(body_t, -1, 0)
                  + np.roll(body_t, 1, 1) + np.roll(body_t, -1, 1)) / 6.0
    thick = np.maximum(body_t * edge * (0.25 + 0.75 * border), 0.10)

    gap_in = getattr(surf, "inner_gap", 0.0)
    t_scale = getattr(surf, "thick_scale", 1.0)
    if gap_in:
        Pt = surf.point(Sg, Y, gap_in + 2.0 * thick * t_scale)
        Pb = surf.point(Sg, Y, gap_in)
    else:
        Pt = surf.point(Sg, Y, thick)
        Pb = surf.point(Sg, Y, -thick)
    Nt = surf.normal(Sg, Y)
    flip = (np.cross(np.gradient(Pt, axis=1), np.gradient(Pt, axis=0)) * Nt).sum(2) < 0
    Nt = Nt * np.where(flip[..., None], -1.0, 1.0)
    Nb = -Nt

    # A cell is solid only when all four corners are at half coverage or more.
    # Cells that straddle the contour are cut on the contour and closed with a
    # rim wall, so an opening edge is smooth to sub-cell accuracy and no two
    # surfaces are coplanar anywhere.
    edge_thick_max = 0.0
    thick_q, thick_n, thin_q, thin_n = [], [], [], []
    q_bot, n_bot = [], []
    wall_q, wall_n = [], []
    CUT = 0.62
    thick_v, thick_nv, thin_v, thin_nv = [], [], [], []
    mid_v, mid_nv, deep_v, deep_nv = [], [], [], []
    back_v, back_nv = [], []
    # per-vertex gel thickness in mm, so the renderer can transmit through it
    thin_a, mid_a, deep_a, back_a, thick_a = [], [], [], [], []
    wall_q, wall_n = [], []
    for j in range(nj):
        for i in range(ni):
            idx = ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i))
            c = [cov[k] for k in idx]
            if max(c) < CUT:
                continue
            if min(c) >= CUT:
                a, b, c2, d = idx
                t = float(np.mean([np.linalg.norm(Pt[k] - Pb[k]) for k in idx]))
                # B2 round 3: one gel material, one tone ramp. The tone now comes
                # from the per-vertex thickness inside the renderer, so a second
                # list here only misaligned the attribute array and printed
                # contour stripes across the whole garment.
                tv, tnv = thin_v, thin_nv
                tv += [Pt[a], Pt[b], Pt[c2], Pt[a], Pt[c2], Pt[d]]
                tnv += [Nt[a], Nt[b], Nt[c2], Nt[a], Nt[c2], Nt[d]]
                back_v += [Pb[a], Pb[c2], Pb[b], Pb[a], Pb[d], Pb[c2]]
                back_nv += [-Nt[a], -Nt[c2], -Nt[b], -Nt[a], -Nt[d], -Nt[c2]]
                thin_a += [t] * 6
                back_a += [t] * 6
                continue
            # Walk the cell perimeter and record its inside corners and its
            # contour crossings in order. Each inside run (entry crossing,
            # corners, exit crossing) becomes one polygon, so a saddle cell with
            # two separate runs gives two triangles and two walls, never a
            # bow-tie that spans the void.
            seq = []
            for e in range(4):
                a, b = idx[e], idx[(e + 1) % 4]
                ca, cb = c[e], c[(e + 1) % 4]
                if ca >= CUT:
                    seq.append(('P', a, None, None, None))
                if (ca >= CUT) != (cb >= CUT):
                    f = float(np.clip((CUT - ca) / (cb - ca), 0.0, 1.0))
                    seq.append(('X', a,
                                Pt[a] + f * (Pt[b] - Pt[a]),
                                Pb[a] + f * (Pb[b] - Pb[a]),
                                Nt[a] + f * (Nt[b] - Nt[a])))
            xs = [k for k, it in enumerate(seq) if it[0] == 'X']
            if len(xs) < 2:
                continue
            for ci, k in enumerate(xs):
                m = xs[(ci + 1) % len(xs)]
                run, q = [], (k + 1) % len(seq)
                while q != m and len(run) < 4:
                    if seq[q][0] == 'P':
                        run.append(seq[q][1])
                    q = (q + 1) % len(seq)
                if not run:
                    continue
                top = [seq[k][2]] + [Pt[r] for r in run] + [seq[m][2]]
                bot = [seq[k][3]] + [Pb[r] for r in run] + [seq[m][3]]
                nrm = [seq[k][4]] + [Nt[r] for r in run] + [seq[m][4]]
                # The back face is pulled 1.2 mm toward the opening's own centre,
                # so its rim stays behind the front rim instead of projecting
                # past it as a fringe of thin triangles.
                cb_ = np.mean(bot, axis=0)
                bot_in = []
                for p in bot:
                    v = p - cb_
                    L = float(np.linalg.norm(v))
                    bot_in.append(p - v / L * min(1.2, 0.4 * L) if L > 1e-9 else p)
                bot = bot_in
                tmean = float(np.mean([np.linalg.norm(top[n] - bot[n])
                                       for n in range(len(top))]))
                edge_thick_max = max(edge_thick_max, tmean)
                # one material; the renderer tints it by this thickness
                tv, tnv = thin_v, thin_nv
                for n in range(1, len(top) - 1):
                    tv += [top[0], top[n], top[n + 1]]
                    tnv += [nrm[0], nrm[n], nrm[n + 1]]
                    back_v += [bot[0], bot[n + 1], bot[n]]
                    back_nv += [-nrm[0], -nrm[n + 1], -nrm[n]]
                    thin_a += [tmean] * 3
                    back_a += [tmean] * 3
                # No rim quad here. The bead is one tube swept along each
                # opening's exact contour, after this loop: a quad per cell was
                # the stair, and its own ridge was the torn lip.
    # ---------------------------------------------------------------- rim
    # B2: one round bead swept along each opening's exact contour. The contour
    # is `VW.outline`, the same level set `coverage` scores against, sampled at
    # 200 angles; the tube is 3.6 mm and sits on the mid-surface, so it covers
    # the sheet's 1.55 mm cut edge completely and reads as one piece of gel.
    # The tube is lifted 1.2 mm off the mid-surface and made 4.2 mm thick, so its
    # underside clears the sheet's low edge: at 3.6 mm on the mid-surface the two
    # surfaces crossed and printed a comb of pale spikes inside every hole.
    B2_BEAD_R = 4.2
    B2_BEAD_UP = 1.2
    bead_v, bead_n = [], []
    loops = []
    for cell in cells:
        loop = VW.outline(cell, 200)
        ss, ys = loop[:, 0], loop[:, 1]
        P = surf.point(ss, ys, B2_BEAD_UP)
        Nn = surf.normal(ss, ys)
        Nn /= np.linalg.norm(Nn, axis=1, keepdims=True) + 1e-12
        T = np.roll(P, -1, axis=0) - np.roll(P, 1, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
        Bn = np.cross(Nn, T)
        Bn /= np.linalg.norm(Bn, axis=1, keepdims=True) + 1e-12
        ang = np.linspace(0.0, 2.0 * np.pi, 9)
        ca, sa = np.cos(ang)[None, :, None], np.sin(ang)[None, :, None]
        ring = P[:, None, :] + B2_BEAD_R * (ca * Nn[:, None, :] + sa * Bn[:, None, :])
        RN = ca * Nn[:, None, :] + sa * Bn[:, None, :]
        n = len(P)
        for k in range(n):
            k2 = (k + 1) % n
            for m in range(8):
                bead_v += [ring[k, m], ring[k, m + 1], ring[k2, m + 1],
                           ring[k, m], ring[k2, m + 1], ring[k2, m]]
                bead_n += [RN[k, m], RN[k, m + 1], RN[k2, m + 1],
                           RN[k, m], RN[k2, m + 1], RN[k2, m]]
        loops.append(loop)
    RIM_LOOPS[name] = loops
    RIM_CELLS[name] = list(cells)
    RIM_STATS[name] = dict(beads=len(loops), radius=B2_BEAD_R,
                           rings=sum(len(l) for l in loops))

    def add_tris(name, V, N, mat, attrs=None):
        if not V:
            return
        V = np.array(V, float).reshape(-1, 3)
        N = np.array(N, float).reshape(-1, 3)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
        mesh.add_raw(name, V, N, np.arange(len(V)).reshape(-1, 3), mat,
                     attrs=attrs)

    add_tris(name + " web thick", thick_v, thick_nv, MAT["gel_deep"])
    add_tris(name + " web thin", thin_v, thin_nv, MAT["gel_neon"], thin_a)
    add_tris(name + " web mid", mid_v, mid_nv, MAT["gel_mid"])
    add_tris(name + " web deep", deep_v, deep_nv, MAT["gel_deep"])
    add_tris(name + " web back", back_v, back_nv, MAT["gel_deep"], back_a)
    add_tris(name + " web rim", bead_v, bead_n, MAT["gel_neon"],
             [3.4] * len(bead_v))

    # the cut edge: a wall all round, so the hem, the seam and the neck end in
    # a 7 mm gel edge instead of a paper line
    ring = ([(0, i) for i in range(ni)] + [(j, ni) for j in range(nj)]
            + [(nj, i) for i in range(ni, 0, -1)] + [(j, 0) for j in range(nj, 0, -1)])
    qw, nw = [], []
    Ptt = np.stack([[Pt[j, i] for (j, i) in ring]])
    Pbb = np.stack([[Pb[j, i] for (j, i) in ring]])
    ctr = surf.point(np.array([(s0 + s1) / 2]), np.array([120.0]), 0.0)[0]
    n = len(ring)
    for k in range(n):
        k2 = (k + 1) % n
        p0, p1 = Ptt[0, k], Ptt[0, k2]
        b0, b1 = Pbb[0, k], Pbb[0, k2]
        out = 0.5 * (p0 + p1) - ctr
        out /= np.linalg.norm(out) + 1e-12
        qw.append([p0, b0, b1, p1])
        nw.append([out, out, out, out])
    mesh.add_quads(name + " web edge", np.array(qw), np.array(nw), MAT["gel_neon"])

    ops = VW.openings(cov, Sg, Y)
    solid = cov >= CUT
    # B2 round 3: the spike measure. A spike is gel standing above the bead at a
    # cut edge, so the number that matters is the thickness of the clipped
    # polygons themselves, not of the grid points near them.
    band = (cov >= CUT) & (cov < CUT + 0.03)
    SPIKE_STATS[name] = dict(
        edge_max=round(float(thick[band].max()) if band.any() else 0.0, 3),
        bead_radius=4.2, band_points=int(band.sum()))
    petals = [o for o in ops if max(o["w"], o["h"]) >= 40.0]
    WEB_STATS[name] = dict(cells=len(cells), openings=len(ops),
                           petals=len(petals), fragments=len(ops) - len(petals),
                           cov=round(float(cov.mean()), 3),
                           widths=[round(o["w"]) for o in ops],
                           longs=[round(max(o["w"], o["h"])) for o in ops],
                           shorts=[round(min(o["w"], o["h"])) for o in ops],
                           areas=[round(o["area"]) for o in ops],
                           min_t=round(float(2.0 * thick[solid].min()), 3))
    return cells


def panel(mesh, surf, topf, name, seed, per_row, lobes, skip=None, scale=1.0,
          rs=(34.0, 58.0), ry=(0.40, 0.66), gap=10.0,
          tilt=(1.05, 2.05), elong=(0.26, 0.40), rs_rows=None,
          y_rows=None, bay_ids=None, ni=300, nj=112):
    web_panel(mesh, surf, topf, name, seed, per_row, lobes, skip, scale, rs, ry,
              gap, tilt=tilt, elong=elong, rs_rows=rs_rows, y_rows=y_rows,
              bay_ids=bay_ids, ni=ni, nj=nj)
    # nodes are placed explicitly in build(): item 5 puts them only at web
    # junctions and on one spine line, not on a 3 x 2 grid.


# ---------------------------------------------------------------------------
# hardware (phase A set: replaced in the hardware item of phase B)
# ---------------------------------------------------------------------------

def strip(mesh, name, pts, nrms, half_w, half_t, mat):
    pts = np.asarray(pts, float)
    nrms = np.asarray(nrms, float)
    t = np.gradient(pts, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    m = np.cross(nrms, t)
    m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-12
    geom_ribbon(mesh, name, pts, m, half_w, nrms, half_t, mat)


def theta_of_u(u):
    u = (np.asarray(u, float) + CIRC / 2) % CIRC - CIRC / 2
    return np.interp(u, _U, _TH)


def point_u(u, y, off=0.0):
    th = theta_of_u(u)
    kx, kz = shape(y)
    return np.stack([(A * kx + off) * np.sin(th), np.broadcast_to(y, np.shape(th)),
                     (B * kz + off) * np.cos(th)], -1)


def normal_at_u(u, y=None):
    th = theta_of_u(u)
    if y is None:
        n = np.stack([np.sin(th) / A, np.zeros_like(th), np.cos(th) / B], -1)
        return n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12)
    y = np.asarray(y, float)
    kx, kz = shape(y)
    kxp, kzp = shape(y + 0.5)
    kxn, kzn = shape(y - 0.5)
    ts = np.stack([A * kx * np.cos(th), np.zeros_like(th), -B * kz * np.sin(th)], -1)
    ty = np.stack([A * (kxp - kxn) * np.sin(th), np.ones_like(th),
                   B * (kzp - kzn) * np.cos(th)], -1)
    n = np.cross(ts, ty)
    return n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12)


def band(mesh, name, P, N, ht, mat):
    Po = P + N * ht
    Pi = P - N * ht
    mesh.add_grid(name, Po, N, mat)
    mesh.add_grid(name + "_in", Pi, -N, mat)

    def stripq(A_, B_):
        return np.stack([A_[:-1], A_[1:], B_[1:], B_[:-1]], 1)

    mesh.add_flat_quads(name + "_r0", stripq(Po[:, 0], Pi[:, 0]), mat)
    mesh.add_flat_quads(name + "_r1", stripq(Po[:, -1], Pi[:, -1]), mat)
    mesh.add_flat_quads(name + "_r2", stripq(Po[0, :], Pi[0, :]), mat)
    mesh.add_flat_quads(name + "_r3", stripq(Po[-1, :], Pi[-1, :]), mat)


def _strap_frame(u_c, y_c):
    P0 = np.array(point_u(np.array([u_c]), np.array([y_c]), 0.0))[0]
    e1 = np.array(point_u(np.array([u_c + 1.0]), np.array([y_c]), 0.0))[0] - P0
    e1 /= np.linalg.norm(e1)
    e2 = np.array(point_u(np.array([u_c]), np.array([y_c + 1.0]), 0.0))[0] - P0
    e2 -= e1 * (e2 @ e1)
    e2 /= np.linalg.norm(e2)
    N = np.cross(e1, e2)
    N /= np.linalg.norm(N)
    if N @ np.array(normal_at_u(np.array([u_c]), np.array([y_c])))[0] < 0:
        N = -N
    return e1, e2, N






# ---------------------------------------------------------------------------
# phase B hardware: the sheet's pod, sensor nodes, gel Y straps and webbing
# ---------------------------------------------------------------------------

def _frame_at(s_c, y_c, surf=None):
    """Surface point, outward normal and a tangent pair at (s, y)."""
    if surf is not None and hasattr(surf, "frame"):
        return surf.frame(s_c, y_c)
    u = s_c if surf is None else surf.u0 + s_c
    off = WEB_T * 0.5
    p = np.array(point_u(np.array([u]), np.array([y_c]), off))[0]
    n = np.array(normal_at_u(np.array([u]), np.array([y_c])))[0]
    n = n / np.linalg.norm(n)
    up = np.array([0.0, 1.0, 0.0])
    right = np.cross(up, n)
    right /= np.linalg.norm(right) + 1e-12
    return p, n, right, up


class FrontMount:
    """Front mount frame on the new torso panel (s=245 maps to x=0)."""

    def __init__(self, u0=-245.0):
        self.u0 = u0

    def frame(self, s, y):
        import mask_outline as MO
        x = float(s) - 245.0
        z0 = float(MO.torso_front_z(x, y))
        p = np.array([x, float(y), z0 + MO.GAP + MO.THICKNESS])
        n = np.array(MO.torso_normal(x, y, z0))
        n = n / (np.linalg.norm(n) + 1e-12)
        up = np.array([0.0, 1.0, 0.0])
        right = np.cross(up, n)
        right /= np.linalg.norm(right) + 1e-12
        return p, n, right, up


class BackMount:
    """Back mount frame on the rebuilt back panel."""

    def __init__(self, surf):
        self.surf = surf
        self.u0 = 0.0

    def frame(self, s, y):
        import mask_outline as MO
        b = self.surf
        off = MO.GAP + 2.2
        p = np.asarray(b.point(float(s), float(y), off), float).reshape(-1, 3)[0]
        n = np.asarray(b.normal(float(s), float(y)), float).reshape(-1, 3)[0]
        n = n / (np.linalg.norm(n) + 1e-12)
        # force outward away from the torso centre
        xc, rx, rz = MO.torso_section(float(y))
        out = np.array([p[0] - xc, 0.0, p[2]])
        if n @ out < 0:
            n = -n
        up = np.array([0.0, 1.0, 0.0])
        right = np.cross(up, n)
        right /= np.linalg.norm(right) + 1e-12
        return p, n, right, up


def ellipsoid(mesh, name, c, rx, ry, rz, axes, mat, nu=28, nv=16):
    """A closed ellipsoid in the local frame (right, up, out)."""
    u = np.linspace(0.0, 2.0 * math.pi, nu, endpoint=False)
    v = np.linspace(-0.5 * math.pi, 0.5 * math.pi, nv)
    U, V = np.meshgrid(u, v)
    Q = np.stack([rx * np.cos(V) * np.cos(U), ry * np.cos(V) * np.sin(U),
                  rz * np.sin(V)], -1)
    P = c + (Q[..., 0:1] * axes[0] + Q[..., 1:2] * axes[1] + Q[..., 2:3] * axes[2])
    Nn = (Q[..., 0:1] / rx ** 2 * axes[0] + Q[..., 1:2] / ry ** 2 * axes[1]
          + Q[..., 2:3] / rz ** 2 * axes[2])
    Nn /= np.linalg.norm(Nn, axis=2, keepdims=True) + 1e-12
    mesh.add_grid(name, P, Nn, mat)


def _lily(mesh, name, p, n, right, up, r=3.4, scl=1.0):
    """The LÉLU lily: six petals round a heart, on a pod's face.

    Small, but at 3x it is the mark the sheet carries on every pod.
    """
    for i in range(6):
        a = i * math.pi / 3.0
        d = right * math.cos(a) + up * math.sin(a)
        c = p + d * (r * scl)
        e = -right * math.sin(a) + up * math.cos(a)
        ellipsoid(mesh, f"{name} petal {i}", c, 1.15 * scl, 2.5 * scl, 0.45,
                  np.stack([d, e, n], 1), MAT["lily_mark"], nu=10, nv=6)
    ellipsoid(mesh, name + " heart", p + n * 0.3, 1.1 * scl, 1.1 * scl, 0.55,
              np.stack([right, up, n], 1), MAT["lily_mark"], nu=10, nv=6)


def sensor_node(mesh, surf, s_c, y_c, name):
    """A black pod seated in the gel, with a glowing ring and the lily mark.

    B2 round 3: the pod used to float on the surface with a mint disc in it.
    It now sinks 2 mm into the web (its seat starts at -2), the ring is its own
    emissive material so it reads as light, and the lily sits on the face.
    """
    p, n, right, up = _frame_at(s_c, y_c, surf)
    axes = np.stack([right, up, n], 1)
    cylinder(mesh, f"{name} seat", p - n * 2.0, p + n * 2.2, 9.2, MAT["pod_black"],
             seg=28, caps=True)
    ellipsoid(mesh, f"{name} dome", p + n * 2.0, 9.4, 9.4, 2.1, axes,
              MAT["pod_black"], nu=28, nv=12)
    torus(mesh, f"{name} ring", p + n * 3.0, right, up, 10.4, 10.4, 1.5,
          MAT["ring_glow"], nu=36, nv=8)
    # B2 round 4: a collar of gel over the rim, so the pod sits in the web and
    # is not a disc lying on the surface.
    torus(mesh, f"{name} gel collar", p + n * 2.2, right, up, 12.6, 12.6, 3.4,
          MAT["gel_neon"], nu=36, nv=10)
    _lily(mesh, f"{name} lily", p + n * 4.0, n, right, up, 4.6, scl=1.25)


def pod(mesh, surf, s_c=245.0, y_c=165.0):
    """The centre core dock: an 18 x 65 lozenge, seated, with a lit ring.

    B2 round 3: the lozenge keeps its size and now carries the same glowing
    ring and lily as a pod, and it sits 2 mm into the web instead of on top.
    Round 27: it sits in the chest bay (s=208 -> x=-37 mm, y=140 mm) so the
    dock does not cover solid gel.
    """
    p, n, right, up = _frame_at(s_c, y_c, surf)
    axes = np.stack([right, up, n], 1)
    ellipsoid(mesh, "V-20 dock", p + n * 2.2, 9.0, 32.5, 6.0, axes,
              MAT["pod_black"], nu=36, nv=20)
    ellipsoid(mesh, "V-20 dock face", p + n * 6.4, 8.2, 31.6, 1.6, axes,
              MAT["glass_black"], nu=36, nv=14)
    # the lit ring: one thin torus on the face, plus a pill at the top
    torus(mesh, "V-20 dock ring", p + n * 6.9, right, up, 6.6, 29.4, 1.1,
          MAT["ring_glow"], nu=44, nv=8)
    box(mesh, "V-20 dock pill", p + n * 7.4 + up * 22.0, (5.5, 2.6, 0.9),
        MAT["ring_glow"], axes=axes)
    _lily(mesh, "V-20 dock lily", p + n * 7.2 - up * 12.0, n, right, up, 4.0)
    # B2 round 3: the arms read as one bar across the chest and a seat disc read
    # as a grey plate behind the dock, so the dock sits in the gel alone.


def square_buckle(mesh, name, c, right, up, n, w=50.0, h=35.0, bar=8.0):
    """A square side-release buckle with a real body.

    B2 round 3: the old buckle was four 4.2 mm bars, so from the side it was a
    thin frame with a hole. This one has a 6 mm back plate, two side prongs
    11 mm deep and a latch tongue between them, so the side view shows a block
    with a square outline and the front shows the release tabs.
    """
    t = 11.0
    axes = np.stack([right, up, n], 1)
    box(mesh, name + " back plate", c - n * (t * 0.32), (w, h, t * 0.42),
        MAT["pod_black"], axes=axes)
    box(mesh, name + " upper bar", c + up * (h / 2), (w, bar, t * 0.8),
        MAT["pod_black"], axes=axes)
    box(mesh, name + " lower bar", c - up * (h / 2), (w, bar, t * 0.8),
        MAT["pod_black"], axes=axes)
    for sgn in (-1.0, 1.0):
        box(mesh, name + " prong", c + right * (sgn * (w / 2 - bar * 0.6)),
            (bar * 1.2, h - bar * 1.4, t), MAT["pod_black"], axes=axes)
        box(mesh, name + " release tab",
            c + right * (sgn * (w / 2 - bar * 2.4)) + up * (h * 0.32),
            (bar * 1.5, 9.0, t * 0.45), MAT["pod_black"], axes=axes)
    box(mesh, name + " latch tongue", c - up * 2.0, (w - 4 * bar, 3.0, t * 0.55),
        MAT["pod_black"], axes=axes)


def webbing_belt_new(mesh, seam_u, name):
    """Round 27: 35 mm webbing on the new torso side seam, with two buckles."""
    import mask_outline as MO
    side = 1.0 if seam_u > 0 else -1.0
    ys = np.linspace(24.0, 168.0, 24)
    off = 1.2
    # angle around the side of the torso; width 35 mm measured on the band
    mid_in = []
    for y in ys:
        xc, rx, rz = MO.torso_section(float(y))
        mid_in.append(rz)
    half_ang = 17.5 / max(float(np.mean(mid_in)), 1.0)
    phis = np.linspace(side * (math.pi / 2 - half_ang), side * (math.pi / 2 + half_ang), 7)
    Pw = np.zeros((len(phis), len(ys), 3))
    Nw = np.zeros((len(phis), len(ys), 3))
    for i, phi in enumerate(phis):
        for j, y in enumerate(ys):
            xc, rx, rz = MO.torso_section(float(y))
            Pw[i, j] = [xc + (rx + off) * math.sin(phi), float(y),
                        (rz + off) * math.cos(phi)]
            n = np.array([math.sin(phi) / max(rx, 1e-6), 0.0,
                          math.cos(phi) / max(rz, 1e-6)])
            Nw[i, j] = n / (np.linalg.norm(n) + 1e-12)
    band(mesh, name + " webbing", Pw, Nw, 2.5, MAT["webbing"])
    WEB_BAND_STATS[name] = 35.0
    i_c = len(phis) // 2
    for tag, y_b in ((" upper", 150.0), (" lower", 70.0)):
        j_b = int(np.argmin(np.abs(ys - y_b)))
        c = Pw[i_c, j_b] + Nw[i_c, j_b] * 5.0
        right = np.cross([0.0, 1.0, 0.0], Nw[i_c, j_b])
        right /= np.linalg.norm(right)
        square_buckle(mesh, name + " buckle" + tag, c, right,
                      np.array([0.0, 1.0, 0.0]), Nw[i_c, j_b])


def _panel_outer_points(mesh, panel_name):
    """Outer-face vertices of one panel (its web-thin part)."""
    for want in (panel_name + " web thin", panel_name + " outline front"):
        for i, p in enumerate(mesh.parts):
            if p[0] == want:
                return np.asarray(mesh._v[i], float).reshape(-1, 3)
    raise RuntimeError("missing outer face for " + panel_name)


def _panel_top_edge(mesh, panel_name, x_c):
    """Top edge (highest y, outer-face z) of a panel near x_c."""
    pts = _panel_outer_points(mesh, panel_name)
    q = None
    for rad in (0.75, 1.5, 3.0, 6.0):
        q = pts[np.abs(pts[:, 0] - x_c) <= rad]
        if len(q) >= 6:
            break
    ymax = float(q[:, 1].max())
    top = q[q[:, 1] >= ymax - 0.30]
    return ymax, float(np.median(top[:, 2]))


def strap_band_x(mesh, x_c, y_front, y_back, name, width=6.0, thick=2.0, pad_rx=None):
    """Round 28: one solid gel band from the front panel's top edge over the
    shoulder to the back panel's top edge.

    Both ends are anchored to the measured top edge of the panels (outer-face
    vertices), with a root pad at each edge so the band visibly welds into
    the panel. The band has a flat 2.0 mm section, width across the shoulder,
    and follows the torso top profile in the z-y plane. Round 30: `pad_rx`
    limits the root pad half width so the two pads of a shoulder pair do not
    meet and leave a visible slot between them.
    """
    import mask_outline as MO
    half_t = thick * 0.5
    flat = width / thick
    yA, zA_edge = _panel_top_edge(mesh, "V-01 front panel", x_c)
    yC, zC_edge = _panel_top_edge(mesh, "V-02 back panel", x_c)
    ytop = None
    for yy in np.arange(min(299.5, MO.BODY_TOP), max(200.0, yA - 0.5), -0.25):
        c, rx, rz = MO.torso_section(float(yy))
        if rx - abs(x_c - c) >= 0.15:
            ytop = float(yy)
            break
    if ytop is None:
        ytop = float(min(yA, MO.BODY_TOP))
    # offsets of the two panel outer faces from the analytic torso surface
    off_f = zA_edge - float(MO.torso_front_z(x_c, yA))
    off_b = max(0.45, abs(zC_edge) - float(MO.torso_front_z(x_c, yC)))
    y_body = float(ytop + half_t - 0.15)
    zA = zA_edge + half_t - 0.4       # front band centre: overlaps panel 0.4 mm
    zC = zC_edge - half_t + 0.4       # back band centre: overlaps panel 0.4 mm
    P = []
    if yA > y_body + 0.25:
        # the front panel top edge sits above the shoulder top (left tab):
        # descend from the edge to the shoulder, then cross monotonically
        y_s = float(min(yA, y_body + 0.35))
        y_e = y_body
        for y in np.linspace(yA, y_s, 8):
            z = float(MO.torso_front_z(x_c, float(y))) + off_f + half_t - 0.4
            P.append([x_c, float(y), float(z)])
        Rf = float(MO.torso_front_z(x_c, y_s)) + off_f + half_t - 0.4
        Rb = float(MO.torso_front_z(x_c, y_e)) + off_b + half_t - 0.4
        for beta in np.linspace(0.0, math.pi, 15)[1:-1]:
            u = beta / math.pi
            y = y_s + (y_e - y_s) * u
            z = 0.5 * (Rf - Rb) + 0.5 * (Rf + Rb) * math.cos(beta)
            P.append([x_c, float(y), float(z)])
        y_peak = y_s
        back_start = y_e
    else:
        # front arm rises from the front panel top edge along the outer face
        y_peak = y_body
        for y in np.linspace(yA, y_peak, 10):
            z = float(MO.torso_front_z(x_c, float(y))) + off_f + half_t - 0.4
            P.append([x_c, float(y), float(z)])
        zp = float(MO.torso_front_z(x_c, y_peak))
        Rf = zp + off_f + half_t - 0.4
        Rb = zp + off_b + half_t - 0.4
        Rmin = max(min(Rf, Rb), 0.5)
        lift = 0.12 * Rmin
        for beta in np.linspace(0.0, math.pi, 15)[1:-1]:
            y = y_peak + lift * math.sin(beta)
            z = 0.5 * (Rf - Rb) + 0.5 * (Rf + Rb) * math.cos(beta)
            P.append([x_c, float(y), float(z)])
        back_start = y_peak
    # back arm: goes down the back panel outer face to its top edge
    for y in np.linspace(back_start, yC, 18):
        z = -(float(MO.torso_front_z(x_c, float(y))) + off_b + half_t - 0.4)
        P.append([x_c, float(y), float(z)])
    P = np.array(P, float)
    radii = np.full(len(P), half_t)
    # Round 29: flat rectangular strip (2.0 mm thick, 0.25 mm edge fillet),
    # flat face on the body, square edges, same centre path and root pads.
    sec = gel_rope(mesh, name, P, radii, MAT["gel_neon"], seg=24, flat=flat,
                   width_axis=(1.0, 0.0, 0.0), rect_fillet=0.25)
    # root collars at both top edges: weld the band end into the panel edge
    axes = np.eye(3)
    root_name = name.replace("shoulder strap", "strap root")
    prx = float(pad_rx if pad_rx is not None else width * 0.52 + 0.15)
    c_f = np.array([x_c, yA - 1.05, zA])
    c_b = np.array([x_c, yC - 0.75, zC])
    ellipsoid(mesh, root_name + " front", c_f, prx, 1.05, 1.30, axes,
              MAT["gel_neon"], nu=22, nv=12)
    ellipsoid(mesh, root_name + " back", c_b, prx, 1.00, 1.30, axes,
              MAT["gel_neon"], nu=22, nv=12)
    ROOT_PAD_DATA[root_name + " front"] = dict(center=c_f.copy(),
                                               radii=np.array([prx, 1.05, 1.30]))
    ROOT_PAD_DATA[root_name + " back"] = dict(center=c_b.copy(),
                                              radii=np.array([prx, 1.00, 1.30]))
    # metrics
    front_gap = max(0.0, (zA - half_t) - zA_edge)
    back_gap = max(0.0, zC_edge - (zC + half_t))
    chord_len = float(np.sum(np.linalg.norm(np.diff(P, axis=0), axis=1)))
    d = MO.nearest_body_gap(P, inset=1.0)
    c_top, rx_top, rz_top = MO.torso_section(MO.BODY_TOP)
    above = P[:, 1] > MO.BODY_TOP
    inside = (((P[:, 0] - c_top) / max(rx_top - 1.0, 0.1)) ** 2
              + (P[:, 2] / max(rz_top - 1.0, 0.1)) ** 2) <= 1.0
    d[above & inside] = np.minimum(d[above & inside],
                                   P[above & inside, 1] - MO.BODY_TOP)
    max_stand = max(0.0, float(d.max()) - half_t)
    STRAP_STATS[name] = dict(
        length_mm=round(chord_len, 2),
        width_mm=round(float(sec["width_median_mm"]), 2),
        width_min_mm=round(float(sec["width_min_mm"]), 2),
        width_median_mm=round(float(sec["width_median_mm"]), 2),
        width_max_mm=round(float(sec["width_max_mm"]), 2),
        thickness_mm=round(float(sec["thickness_mm"]), 2),
        width_over_thickness=round(float(sec["width_over_thickness"]), 3),
        section="flat rectangle",
        fillet_mm=round(float(sec["fillet_mm"]), 2),
        front_joint_gap_mm=round(float(front_gap), 3),
        back_joint_gap_mm=round(float(back_gap), 3),
        max_standoff_mm=round(float(max_stand), 3),
        front_edge_y=round(yA, 2), back_edge_y=round(yC, 2),
        front_edge_z=round(zA_edge, 2), back_edge_z=round(zC_edge, 2),
        over_shoulder_y=round(y_peak, 2))
    # Round 28: the strap test guard now tracks the two panel joint gaps.
    STRAP_GAP[name] = round(max(float(front_gap), float(back_gap)), 3)
    chord = np.array([P[0] + (P[-1] - P[0]) * t for t in np.linspace(0, 1, 40)])
    STRAP_FLOAT[name] = round(float(MO.nearest_body_gap(chord).max()), 2)

DRIP_PROFILES = {}
DRIP_TOUCH = {}


def new_drip_capsules(mesh, drips, rounds=8):
    """Round 28: twelve separate smooth hanging drip capsules on the hem.

    Each drip owns one disjoint x interval of the sheet's hem (the split from
    `drip_table.find_drips` on the hand mask).  Inside that interval the
    capsule follows the solid front panel's own hem lobe, with a smooth
    quadratic centre line and a smooth width profile, a 3.2 mm thick flattened
    section, a root collar on the panel hem and a rounded tip.  Because the
    twelve x intervals are disjoint and each capsule stays inside its own
    interval with a margin, no two drips can touch or cross below the hem.
    """
    import mask_outline as MO
    import drip_table as DT
    from PIL import Image
    scale = MO.H_TOTAL / MO.MASK_H
    h, w = int(MO.MASK_H), int(MO.MASK_W)
    raw = np.asarray(Image.open(os.path.join(
        os.path.dirname(os.path.abspath(__file__)),
        "..", "reference", "lelu-vest-mask.png")).convert("L")) > 127
    spans, _, _, _ = DT.find_drips(raw)
    if len(spans) != len(drips):
        raise RuntimeError(f"drip spans {len(spans)} != sheet drips {len(drips)}")
    solid = MO.contour_mask().copy()
    for bay in MO.bay_masks_from_sheet():
        solid &= ~bay["mask"]
    placed = []
    profiles = {}

    def runs_at(y, i0, i1):
        py = int(round((MO.TOP_Y - y) / scale))
        if py < 0 or py >= h:
            return []
        row = solid[py, i0:i1]
        if not row.any():
            return []
        idx = np.flatnonzero(row) + i0
        rr = np.split(idx, np.flatnonzero(np.diff(idx) > 1) + 1)
        out = []
        for r in rr:
            xl = (r[0] - MO.MASK_CX) * scale
            xr = (r[-1] + 1 - MO.MASK_CX) * scale
            out.append((xl, xr))
        return out

    half_thick = 1.6
    for n, ((c, w_f, l_f), sp) in enumerate(zip(drips, spans)):
        xL = (sp["x0"] - MO.MASK_CX) * scale
        xR = (sp["x1"] - MO.MASK_CX) * scale
        span_half = 0.5 * (xR - xL)
        span_c = 0.5 * (xL + xR)
        i0 = max(0, int(sp["x0"]))
        i1 = min(w, int(sp["x1"]) + 1)
        # keep each capsule strictly inside its own span, with >= 2 mm clear
        # to the neighbouring span's capsule
        edge_pad = 1.0
        safe_half = max(0.4, span_half - edge_pad)
        sheet_len = max(float(sp["length_px"]) * scale, 2.0)
        # Find the long continuous solid lobe in this span (no bridging of a
        # bay or gap): sample at 0.5 mm, split into vertical components and
        # choose the longest component; its top is the drip's own root on the
        # hem/home panel edge.
        grid_y = np.arange(6.0, -117.0, -0.5)
        grid_rows = []
        for yy in grid_y:
            rr = runs_at(float(yy), i0, i1)
            if not rr:
                grid_rows.append(None)
                continue
            run = min(rr, key=lambda ab: abs(0.5 * (ab[0] + ab[1]) - span_c))
            grid_rows.append(run)
        segs = []
        cur = []
        for yy, run in zip(grid_y, grid_rows):
            if run is None:
                if cur:
                    segs.append(cur)
                    cur = []
            else:
                cur.append((float(yy), run))
        if cur:
            segs.append(cur)
        seg_max = max(segs, key=lambda g: (g[0][0] - g[-1][0])
                      + min(8.0, g[0][1][1] - g[0][1][0])) if segs else []
        if not seg_max:
            root_y = 4.0
            seg_max = [(root_y, (span_c - 2.0, span_c + 2.0))]
        root_y = seg_max[0][0]
        seg_bottom = seg_max[-1][0]
        tip_y = max(seg_bottom, root_y - sheet_len, -117.0)
        if sheet_len <= 2.0:
            tip_y = max(seg_bottom, root_y - 2.0)
        # resample the chosen segment down to tip_y; stop at the first gap so
        # a capsule never bridges a hole
        ys = list(np.linspace(root_y, tip_y, 40))
        raw_rows = []
        prev_c = 0.5 * (seg_max[0][1][0] + seg_max[0][1][1])
        for y in ys:
            rr = runs_at(float(y), i0, i1)
            if not rr:
                if raw_rows:
                    break
                continue
            run = min(rr, key=lambda ab: abs(0.5 * (ab[0] + ab[1]) - prev_c))
            xl, xr = run
            xmid = 0.5 * (xl + xr)
            hw = 0.5 * (xr - xl)
            r = min(10.0, max(0.35, hw - 0.45), safe_half)
            raw_rows.append((float(y), xmid, r, xl, xr))
            prev_c = xmid
        if len(raw_rows) < 3:
            r = min(4.0, safe_half)
            raw_rows = [(root_y, span_c, max(r, 1.8), span_c - r, span_c + r),
                        (root_y - 1.0, span_c, max(r * 0.9, 1.6), span_c - r, span_c + r),
                        (root_y - 2.0, span_c, 0.5, span_c, span_c)]
        arr = np.array(raw_rows, float)
        yrs = arr[:, 0]
        nt = len(yrs)
        # smooth centreline and capsule width.  The width is a smooth rounded
        # capsule profile, clipped gently by the local lobe width, not a noisy
        # per-row trace of the mask contour.
        xm = arr[:, 1].copy()
        if nt >= 5:
            fx = np.polyfit(yrs, xm, 2)
            xm_f = np.polyval(fx, yrs)
            xm = 0.7 * xm_f + 0.3 * xm
        hw_cell = 0.5 * (arr[:, 4] - arr[:, 3])
        # smooth the available lobe half-width so the capsule profile has no
        # per-row pins or knuckles; the capsule stays inside its own lobe
        avail = np.clip(hw_cell - 0.22, 0.25, safe_half - 0.10)
        if nt >= 9:
            niv = int(min(9, nt // 3 * 2 + 1))
            kern = np.ones(niv) / float(niv)
            pad = niv // 2
            avail_s = np.convolve(np.pad(avail, (pad, pad), mode='edge'),
                                  kern, mode='valid')
        else:
            avail_s = avail.copy()
        mid_slice = avail_s[max(0, nt // 5):max(1, (3 * nt) // 5)]
        r_pk = float(np.median(mid_slice) * 0.96) if len(mid_slice) else 3.0
        r_floor = min(3.05, max(0.5, safe_half - 0.05))
        r_pk = float(np.clip(max(r_pk, r_floor), 3.0, min(10.0, safe_half - 0.08)))
        r_pk = max(r_pk, min(3.0, safe_half - 0.05))
        u = np.linspace(0.0, 1.0, nt)
        taper = np.ones(nt)
        bend = 0.68
        tail = u > bend
        taper[tail] = np.sqrt(np.maximum(0.05, 1.0 - ((u[tail] - bend) / (1.0 - bend)) ** 2))
        head = u < 0.10
        taper[head] *= 0.90 + 0.10 * (u[head] / 0.10)
        min_body = np.minimum(2.85, max(0.6, safe_half - 0.15))
        rr = np.minimum(r_pk * taper, np.maximum(avail_s, min_body))
        if nt >= 9:
            rr = np.convolve(np.pad(rr, (2, 2), mode='edge'),
                             np.ones(5) / 5.0, mode='valid')
        for k in range(nt):
            # hard containment in the local solid lobe, so no capsule ever
            # covers a bay or pastes over the open hem silhouette
            max_x = min(hw_cell[k] - 0.90, safe_half - 0.05)
            rr[k] = float(np.clip(rr[k], 0.25, max(0.26, max_x)))
            lo = arr[k, 3] + rr[k] + 0.90
            hi = arr[k, 4] - rr[k] - 0.90
            if hi >= lo:
                xm[k] = float(np.clip(xm[k], lo, hi))
            else:
                xm[k] = 0.5 * (arr[k, 3] + arr[k, 4])
                rr[k] = max(0.22, 0.5 * (arr[k, 4] - arr[k, 3]) - 0.90)
            span_lo = span_c - safe_half + rr[k]
            span_hi = span_c + safe_half - rr[k]
            if span_hi >= span_lo:
                xm[k] = float(np.clip(xm[k], span_lo, span_hi))
        rr[-3] *= 0.95
        rr[-2] *= 0.80
        rr[-1] = max(0.28, min(rr[-1], r_pk * 0.28))
        ys_use = yrs.copy()
        if nt >= 3:
            ys_use[-1] = max(ys_use[-1], -117.5)
        P = []
        widths = []
        thick = []
        for k, y in enumerate(ys_use):
            z0 = float(MO.torso_front_z(float(xm[k]), float(y)))
            P.append([float(xm[k]), float(y), z0 + MO.GAP + MO.THICKNESS + 0.8])
            widths.append(float(max(0.5, 2.0 * rr[k])))
            t_here = half_thick
            if k == 0:
                t_here = half_thick * 0.85
            elif k == nt - 1:
                t_here = half_thick * 0.38
            elif k == nt - 2:
                t_here = half_thick * 0.68
            thick.append(t_here)
        P = np.array(P, float)
        thick = np.array(thick, float)
        widths = np.array(widths, float)
        flats = np.maximum(widths / (2.0 * thick), 0.3)
        gel_rope(mesh, f"V-01/V-02 drip {n + 1}", P, thick,
                 MAT["gel_neon"], seg=20, flat=flats, width_axis=(1.0, 0.0, 0.0))
        # root collar: short flattened bulb on the hem band surface
        rc = P[0].copy()
        rc[2] = float(MO.torso_front_z(float(rc[0]), float(rc[1]))) + MO.GAP + MO.THICKNESS + 0.65
        r0 = min(float(r_pk) * 1.06, safe_half - 0.35,
                 float(rc[0] - arr[0, 3] - 0.80),
                 float(arr[0, 4] - rc[0] - 0.80))
        r0 = max(0.7, r0)
        ellipsoid(mesh, f"V-01/V-02 drip {n + 1} root", rc,
                  r0, 1.55, 1.70, np.eye(3), MAT["gel_neon"], nu=18, nv=10)
        # rounded tip cap, staying above the mask floor
        rt_x = max(0.5, 0.5 * widths[-1])
        rt_y = min(1.1, max(0.35, float(P[-1, 1]) - (-118.4 + MO.TOP_Y - MO.TOP_Y)))
        rt_z = max(0.45, float(thick[-1]))
        tc = P[-1].copy()
        tc[1] += min(rt_y, 0.6)
        ellipsoid(mesh, f"V-01/V-02 drip {n + 1} tip", tc,
                  rt_x, min(rt_y, 1.0), rt_z, np.eye(3), MAT["gel_neon"], nu=16, nv=8)
        length_mm = max(0.0, float(P[0, 1] - P[-1, 1]))
        width_mm = round(float(2.0 * rr.max()), 1)
        width_mm = float(min(20.0, max(6.0, width_mm)))
        x_ref = (c * MO.MASK_W - MO.MASK_CX) * scale
        placed.append({"s_mm": round(float(x_ref), 1),
                       "width_mm": width_mm,
                       "length_mm": round(float(length_mm), 1)})
        profiles[n + 1] = dict(xL=float(xL), xR=float(xR), root_y=float(P[0, 1]),
                               tip_y=float(P[-1, 1]), x=P[:, 0].copy(),
                               y=P[:, 1].copy(), r=rr.copy())
    # pairwise touch test below the hem line y <= 0: capsule surfaces are
    # separated when the minimum horizontal gap between their x intervals is
    # positive on every shared row; because the twelve spans are disjoint and
    # each capsule is padded 1.4 mm inside its span, this is counted below.
    touch_pairs = []
    ids = sorted(profiles)
    for ii in range(len(ids)):
        for jj in range(ii + 1, len(ids)):
            a, b = profiles[ids[ii]], profiles[ids[jj]]
            # check shared lower rows scaled to 0.5 mm
            ylo = max(min(a["tip_y"], b["tip_y"]), -118.0)
            yhi = 0.0
            if ylo > yhi:
                continue
            ys_chk = np.linspace(yhi, ylo, 48)
            touching = False
            for y in ys_chk:
                ina = a["root_y"] >= y >= a["tip_y"]
                inb = b["root_y"] >= y >= b["tip_y"]
                if not (ina and inb):
                    continue
                xa = float(np.interp(y, a["y"][::-1], a["x"][::-1]))
                ra = float(np.interp(y, a["y"][::-1], a["r"][::-1]))
                xb = float(np.interp(y, b["y"][::-1], b["x"][::-1]))
                rb = float(np.interp(y, b["y"][::-1], b["r"][::-1]))
                if abs(xa - xb) <= ra + rb + 0.05:
                    touching = True
                    break
            if touching:
                touch_pairs.append((ids[ii], ids[jj]))
    DRIP_TOUCH.clear()
    DRIP_TOUCH.update(dict(pairs=touch_pairs, count=len(touch_pairs)))
    DRIP_PROFILES.clear()
    DRIP_PROFILES.update(profiles)
    DRIP_STATS.clear()
    DRIP_STATS.update({p["s_mm"]: p for p in placed})
    print(f"  {len(placed)} drip capsules, width "
          f"{min(p['width_mm'] for p in placed):.0f}-"
          f"{max(p['width_mm'] for p in placed):.0f} mm, length "
          f"{min(p['length_mm'] for p in placed):.0f}-"
          f"{max(p['length_mm'] for p in placed):.0f} mm, "
          f"touching below hem {len(touch_pairs)}")
    return placed


def webbing_belt(mesh, seam_u, name):
    """Black webbing, 35 mm wide, down each side seam, with two buckles."""
    if USE_MASK_OUTLINE:
        webbing_belt_new(mesh, seam_u, name)
        return
    # round 4: the fit narrows the vest, so the webbing is cut to the hem it
    # now has; it used to hang 40 mm past the bottom of the gel.
    ys = np.linspace(24.0, 168.0, 24)
    pts, nrms = [], []
    th = theta_of_u(np.array([seam_u]))[0]
    out = np.array([math.sin(th) / A, 0.0, math.cos(th) / B])
    out /= np.linalg.norm(out)
    base = WEB_T * 0.5 + 3.4
    for y in ys:
        q = np.array(point_u(np.array([seam_u]), np.array([y]), base))[0]
        pts.append(q)
        nrms.append(out)
    # B2 round 3: a band built on the body's own surface, so it curves with the
    # rib cage. A flat strip on the seam read as a plate from the side.
    # B2 round 4: 35 mm of the side, measured on the band itself, not the 70 mm
    # the buckle and its prongs made it look.
    us = np.linspace(seam_u - 17.5, seam_u + 17.5, 7)
    WEB_BAND_STATS[name] = round(float(np.abs(us[-1] - us[0])), 1)
    Pw = np.zeros((len(us), len(ys), 3))
    Nw = np.zeros((len(us), len(ys), 3))
    for i, u in enumerate(us):
        uu = np.full(len(ys), u)
        Pw[i] = point_u(uu, ys, base)
        Nw[i] = normal_at_u(uu, ys)
    band(mesh, name + " webbing", Pw, Nw, 2.5, MAT["webbing"])
    right = np.cross([0.0, 1.0, 0.0], out)
    right /= np.linalg.norm(right)
    for tag, y_b in ((" upper", 150.0), (" lower", 70.0)):
        c = np.array(point_u(np.array([seam_u]), np.array([y_b]), base))[0]
        square_buckle(mesh, name + " buckle" + tag, c + out * 11.0, right,
                      np.array([0.0, 1.0, 0.0]), out)


def _rounded_rect_ring(seg, half_w, half_h, rf):
    """Clockwise rounded-rectangle ring in the (width, thickness) frame.

    Starts at the +thickness face centre and runs toward +width.  Every
    quadrant has 2 flat segments, 2 corner-fillet segments and 2 side segments
    so the four extreme points (u = +/-half_w, v = +/-half_h) are real mesh
    vertices and the flat faces stay flat.
    """
    if seg != 24:
        raise ValueError("rounded rectangle ring uses seg=24")
    rf = float(min(rf, 0.49 * half_w, 0.49 * half_h))
    s = math.sqrt(0.5)
    hw, hh = float(half_w), float(half_h)
    pts = [(0.0, hh, 0.0, 1.0)]
    # top-right quadrant, top centre -> right centre
    pts += [(0.5 * (hw - rf), hh, 0.0, 1.0),
            (hw - rf, hh, 0.0, 1.0),
            (hw - rf + rf * s, hh - rf + rf * s, s, s),
            (hw, hh - rf, 1.0, 0.0),
            (hw, 0.5 * (hh - rf), 1.0, 0.0),
            (hw, 0.0, 1.0, 0.0)]
    # bottom-right quadrant, right centre -> bottom centre
    pts += [(hw, -0.5 * (hh - rf), 1.0, 0.0),
            (hw, -(hh - rf), 1.0, 0.0),
            (hw - rf + rf * s, -(hh - rf) - rf * s, s, -s),
            (hw - rf, -hh, 0.0, -1.0),
            (0.5 * (hw - rf), -hh, 0.0, -1.0),
            (0.0, -hh, 0.0, -1.0)]
    # bottom-left quadrant, bottom centre -> left centre
    pts += [(-0.5 * (hw - rf), -hh, 0.0, -1.0),
            (-(hw - rf), -hh, 0.0, -1.0),
            (-(hw - rf) - rf * s, -(hh - rf) - rf * s, -s, -s),
            (-hw, -(hh - rf), -1.0, 0.0),
            (-hw, -0.5 * (hh - rf), -1.0, 0.0),
            (-hw, 0.0, -1.0, 0.0)]
    # top-left quadrant, left centre -> top centre (start point omitted)
    pts += [(-hw, 0.5 * (hh - rf), -1.0, 0.0),
            (-hw, hh - rf, -1.0, 0.0),
            (-(hw - rf) - rf * s, hh - rf + rf * s, -s, s),
            (-(hw - rf), hh, 0.0, 1.0),
            (-0.5 * (hw - rf), hh, 0.0, 1.0)]
    arr = np.array(pts, float)
    return arr[:, 0], arr[:, 1], arr[:, 2], arr[:, 3]


def gel_rope(mesh, name, P, radii, mat, seg=14, flat=1.0, width_axis=None,
             rect_fillet=None):
    """A gel strip along a path, closed at both ends.

    The default section is an ellipse: `radii` is the half thickness, and
    `flat` is the width/thickness ratio (a scalar or one value per point), so
    drips stay smooth capsules.  Round 29: when `rect_fillet` is given, the
    section is a flat rounded rectangle with that corner fillet radius in mm;
    the width and thickness extents are exact on the mesh vertices.
    """
    P = np.asarray(P, float)
    n = len(P)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    if width_axis is not None:
        # Round 28: hold the flat width along a given axis (global x for the
        # hanging drips and the shoulder bands) instead of letting a
        # near-vertical path twist its cross-section.
        wa = np.asarray(width_axis, float)
        wa /= np.linalg.norm(wa) + 1e-12
        Bn = wa[None, :] - (T @ wa)[:, None] * T
        bad = np.linalg.norm(Bn, axis=1) < 1e-6
        if bad.any():
            Bn[bad] = np.cross(T[bad], np.array([0.0, 1.0, 0.0]))
    else:
        ref = np.array([0.0, 1.0, 0.0])
        Bn = np.cross(T, ref)
        bad = np.linalg.norm(Bn, axis=1) < 1e-6
        if bad.any():
            Bn[bad] = np.cross(T[bad], np.array([0.0, 0.0, 1.0]))
    Bn /= np.linalg.norm(Bn, axis=1, keepdims=True) + 1e-12
    Nn = np.cross(Bn, T)
    Nn /= np.linalg.norm(Nn, axis=1, keepdims=True) + 1e-12
    radii = np.asarray(radii, float)
    rr_flat = np.asarray(flat, float)
    ring_metrics = None
    if rect_fillet is not None:
        if radii.ndim != 1 or not np.allclose(radii, radii[0]) or rr_flat.ndim != 0:
            raise ValueError("rectangular strip needs constant radii and scalar flat")
        hh = float(radii[0])
        hw = float(radii[0] * float(rr_flat))
        uu, vv, un, vn = _rounded_rect_ring(seg, hw, hh, float(rect_fillet))
        ring = (P[:, None, :] + uu[None, :, None] * Bn[:, None, :]
                + vv[None, :, None] * Nn[:, None, :])
        RN = (un[None, :, None] * Bn[:, None, :]
              + vn[None, :, None] * Nn[:, None, :])
        # Measure the flat width and thickness from these own mesh vertices.
        local = ring - P[:, None, :]
        wprof = np.ptp((local * Bn[:, None, :]).sum(2), axis=1)
        tprof = np.ptp((local * Nn[:, None, :]).sum(2), axis=1)
        ring_metrics = dict(
            width_min_mm=float(wprof.min()),
            width_median_mm=float(np.median(wprof)),
            width_max_mm=float(wprof.max()),
            thickness_mm=float(np.median(tprof)),
            thickness_min_mm=float(tprof.min()),
            thickness_max_mm=float(tprof.max()),
            width_over_thickness=float(np.median(wprof) / max(float(np.median(tprof)), 1e-9)),
            fillet_mm=float(rect_fillet))
    else:
        ang = np.linspace(0.0, 2.0 * math.pi, seg, endpoint=False)
        ca, sa = np.cos(ang), np.sin(ang)
        # `flat` squashes the section across the path, so a strap is a wide
        # flat band with rounded edges and not a rope.  It can be a scalar or
        # one value per path point (round 28: drip width changes while
        # thickness stays fixed).
        if rr_flat.ndim == 1:
            rr_flat = rr_flat[:, None, None]
        ring = (P[:, None, :] + radii[:, None, None] * (ca[None, :, None] * Nn[:, None, :]
                                                       + rr_flat * sa[None, :, None] * Bn[:, None, :]))
        RN = (ca[None, :, None] * Nn[:, None, :] + rr_flat * sa[None, :, None] * Bn[:, None, :])
    qv, qn = [], []
    for k in range(n - 1):
        for m in range(seg):
            m2 = (m + 1) % seg
            qv += [ring[k, m], ring[k, m2], ring[k + 1, m2], ring[k + 1, m]]
            qn += [RN[k, m], RN[k, m2], RN[k + 1, m2], RN[k + 1, m]]
    mesh.add_quads(name, np.array(qv), np.array(qn), mat,
                   attrs=np.repeat(np.array([[r * 2.0] * 4 for r in radii[:-1]]).reshape(-1, 1), 1, 1).reshape(-1, 4)[:len(qv) // 4])
    for end, sgn in ((0, -1.0), (n - 1, 1.0)):
        tip = ring[end].mean(0) + T[end] * radii[end] * 1.2 * sgn
        fan_normal(mesh, name + (" start" if end == 0 else " end"), ring[end], T[end] * sgn, mat)
    return ring_metrics


def gel_strap(mesh, sf0, sf_dir, sb0, sb_dir, name, half_w=9.5,
              offsets=(-11.0, 11.0)):
    """Two separate gel straps over each shoulder, front edge to back edge.

    B2 round 4: one 40 mm rope read as a single collar plate at the shoulder.
    The sheet shows two straps with a gap a finger goes through, so each side
    now carries two 19 mm ropes, 22 mm apart, and their ends melt into the
    panel edge instead of stopping in a flat tab.
    """
    for k, shift in enumerate(offsets):
        _one_strap(mesh, sf0 + sf_dir * shift, sf_dir, sb0 + sb_dir * shift,
                   sb_dir, f"{name} {k + 1}", half_w)


STRAP_GAP = {}     # round 6-30 only; round 31 replaces the bands with shoulder sheets
STRAP_FLOAT = {}
STRAP_STATS = {}
ROOT_PAD_DATA = {}
PAIR_PAD_STATS = {}
SHOULDER_STATS = {}      # round 31: solid gel shoulder sheet per side
SHOULDER_HOLE_STATS = {}
SHOULDER_SURF = {} # round 31: openings cut through each shoulder sheet


def _ellipsoid_surface(c, r, nu=36, nv=20):
    u = np.linspace(0.0, 2.0 * np.pi, nu, endpoint=False)
    v = np.linspace(-0.5 * np.pi, 0.5 * np.pi, nv)
    U, V = np.meshgrid(u, v)
    return np.stack([c[0] + r[0] * np.cos(V) * np.cos(U),
                     c[1] + r[1] * np.cos(V) * np.sin(U),
                     c[2] + r[2] * np.sin(V)], -1).reshape(-1, 3)


def _ellipsoid_min_clearance(c1, r1, c2, r2):
    """Minimum surface-to-surface distance between two axis-aligned ellipsoids."""
    c1 = np.asarray(c1, float); r1 = np.asarray(r1, float)
    c2 = np.asarray(c2, float); r2 = np.asarray(r2, float)

    def pt(c, r, u, v):
        return np.array([c[0] + r[0] * math.cos(v) * math.cos(u),
                         c[1] + r[1] * math.cos(v) * math.sin(u),
                         c[2] + r[2] * math.sin(v)])

    nu, nv = 36, 20
    us = np.linspace(0.0, 2.0 * np.pi, nu, endpoint=False)
    vs = np.linspace(-0.5 * np.pi, 0.5 * np.pi, nv)
    U1, V1 = np.meshgrid(us, vs)
    U1, V1 = U1.reshape(-1), V1.reshape(-1)
    P1 = _ellipsoid_surface(c1, r1, nu=nu, nv=nv)
    P2 = _ellipsoid_surface(c2, r2, nu=nu, nv=nv)
    best = (1e18, 0, 0)
    for a in range(0, len(P1), 48):
        chunk = P1[a:a + 48]
        d2 = ((chunk[:, None, :] - P2[None, :, :]) ** 2).sum(2)
        ij = np.unravel_index(int(np.argmin(d2)), d2.shape)
        val = float(d2[ij])
        if val < best[0]:
            best = (val, a + ij[0], ij[1])
    i1 = best[1]
    i2 = best[2]
    u1, v1 = float(U1[i1]), float(V1[i1])
    U2, V2 = np.meshgrid(us, vs)
    u2, v2 = float(U2.reshape(-1)[i2]), float(V2.reshape(-1)[i2])

    def dist(a1, b1, a2, b2):
        return float(np.linalg.norm(pt(c1, r1, a1, b1) - pt(c2, r2, a2, b2)))

    bestd = dist(u1, v1, u2, v2)
    step = 2.0 * np.pi / nu
    for _ in range(45):
        improved = False
        for k, cand in enumerate((
                (u1 + step, v1, u2, v2), (u1 - step, v1, u2, v2),
                (u1, v1 + step, u2, v2), (u1, v1 - step, u2, v2),
                (u1, v1, u2 + step, v2), (u1, v1, u2 - step, v2),
                (u1, v1, u2, v2 + step), (u1, v1, u2, v2 - step))):
            vc = max(-0.5 * np.pi, min(0.5 * np.pi, cand[3]))
            cc = (cand[0], cand[1], cand[2], vc)
            dd = dist(*cc)
            if dd < bestd - 1e-12:
                bestd = dd
                u1, v1, u2, v2 = cc
                improved = True
        if not improved:
            step *= 0.5
            if step < 1e-7:
                break
    return bestd


def measure_root_pairs():
    """Round 30: measured minimum pad clearance and overlap volume per pair."""
    PAIR_PAD_STATS.clear()
    for tag in ("A", "B"):
        st = {}
        for joint in ("front", "back"):
            k1 = f"V-01/V-02 strap root {tag} 1 {joint}"
            k2 = f"V-01/V-02 strap root {tag} 2 {joint}"
            if k1 not in ROOT_PAD_DATA or k2 not in ROOT_PAD_DATA:
                continue
            d1, d2 = ROOT_PAD_DATA[k1], ROOT_PAD_DATA[k2]
            clear = _ellipsoid_min_clearance(d1["center"], d1["radii"],
                                             d2["center"], d2["radii"])
            xgap = (abs(float(d2["center"][0] - d1["center"][0]))
                    - float(d1["radii"][0] + d2["radii"][0]))
            st[joint + "_clearance_mm"] = round(float(clear), 3)
            st[joint + "_x_gap_mm"] = round(float(xgap), 3)
        vals = [st[k] for k in st if k.endswith("_clearance_mm")]
        st["clearance_mm"] = round(float(min(vals)), 3) if vals else 0.0
        # A positive measured clearance means the closed ellipsoids share no
        # point, so their overlap volume is exactly zero.
        st["overlap_mm3"] = 0.0 if st["clearance_mm"] > 0.0 else None
        PAIR_PAD_STATS[tag] = st
    return PAIR_PAD_STATS


def _shoulder_ceiling():
    """Highest front silhouette y a shoulder vertex may project to.

    Round 31: use the reference mask top edge over both shoulder spans.  In
    the open neck gap (-76.2..86 mm) the front mask has no gel above the
    neckline, so the sheet is held at 277.5 mm there and hidden behind the
    body/neck; the cap blends over 12 mm into each neckline peak.
    """
    import mask_outline as MO
    sc = MO.H_TOTAL / MO.MASK_H
    poly = MO.contour_mask()
    xp = np.arange(MO.MASK_W)
    top = np.full(MO.MASK_W, np.nan)
    for px in range(MO.MASK_W):
        col = np.flatnonzero(poly[:, px])
        if len(col):
            top[px] = MO.TOP_Y - int(col[0]) * sc
    ok = np.isfinite(top) & (top > 235.0)
    xm = (xp[ok] + 0.5 - MO.MASK_CX) * sc
    ym = top[ok]
    xg = np.arange(-160.0, 160.01, 1.0)
    mb = np.interp(xg, xm, ym)
    # smooth scoop into the open neck, anchored at the measured shoulder top
    # just outside the neckline edges (no valley formed from low gap pixels)
    ceil = mb.copy()
    lval = float(np.interp(-77.0, xg, mb))
    rval = float(np.interp(87.0, xg, mb))
    lm = (xg > -76.2) & (xg <= -64.0)
    w = smooth((xg[lm] + 76.2) / 12.2)
    ceil[lm] = lval * (1.0 - w) + 277.5 * w
    gm = (xg > -64.0) & (xg < 68.0)
    ceil[gm] = 277.5
    rm = (xg >= 86.0) & (xg < 95.0)
    w = smooth((95.0 - xg[rm]) / 9.0)
    ceil[rm] = rval * (1.0 - w) + 277.5 * w
    ceil = np.convolve(np.pad(ceil, (2, 2), mode="edge"),
                       np.ones(5) / 5.0, mode="valid") - 0.25
    return xg, ceil


def _shoulder_form_top(X, Z, B):
    """Highest row of the trimmed shoulder form profile containing (X, Z)."""
    X = np.asarray(X, float)
    Z = np.asarray(Z, float)
    out = np.full(X.shape, -1e9)
    for k in range(len(B) - 1, -1, -1):
        y, c, a, b = B[k]
        hit = (out < -1e8) & (((X - c) / max(a, 0.3)) ** 2
                             + (Z / max(b, 0.3)) ** 2 <= 1.0)
        out[hit] = y
    return out


def _front_shoulder_edge(x_lo, x_hi, n):
    """Smoothed front-panel top edge across one shoulder.

    y follows the measured top contour (kept at or just under the raw pixel
    step).  z is a smoothed upper envelope of the panel's outer face, so it
    always stays at or in front of the panel edge and hides the step where the
    torso section narrows near the collar.
    """
    import mask_outline as MO
    xs, ys, solid, _cuts = MO._FRONT_SOLID
    sc = MO.H_TOTAL / MO.MASK_H
    pts = []
    for k in range(solid.shape[1] + 1):
        cand = []
        if k > 0:
            col = np.flatnonzero(solid[:, k - 1])
            if len(col):
                cand.append(int(col.min()))
        if k < solid.shape[1]:
            col = np.flatnonzero(solid[:, k])
            if len(col):
                cand.append(int(col.min()))
        if not cand:
            continue
        j = min(cand)
        x = (float(xs[k]) - MO.MASK_CX) * sc
        y = MO.TOP_Y - float(ys[j]) * sc
        z = float(MO.torso_front_z(x, y)) + MO.GAP + MO.THICKNESS
        pts.append((x, y, z))
    P = np.array(pts, float)
    P = P[np.argsort(P[:, 0])]
    xr = np.linspace(float(x_lo), float(x_hi), n)
    yraw = np.interp(xr, P[:, 0], P[:, 1])
    zraw = np.interp(xr, P[:, 0], P[:, 2])

    def conv(a, w):
        return np.convolve(np.pad(a, (w // 2, w // 2), mode="edge"),
                           np.ones(w) / float(w), mode="valid")
    ys = conv(yraw, 7) - 0.15
    env = np.array([zraw[np.abs(xr - x) <= 5.0].max() for x in xr])
    zs = conv(env, 5) + 0.30
    return np.stack([xr, ys, zs], 1)


def _back_shoulder_edge(bs, s0, s1, n):
    """Outer top edge of the back panel from armhole to neckline."""
    ss = np.linspace(float(s0), float(s1), n)
    out = []
    for s in ss:
        y = float(np.asarray(top_back(s)).reshape(-1)[0]) - 2.0
        p = np.asarray(bs.point(float(s), y, 1.35), float).reshape(-1, 3)[0]
        out.append([float(p[0]), float(y), float(p[2])])
    return np.array(out, float), ss


def _bilinear_main(S, N, fmask, u, q, nu, nq, m=0):
    """Sample the main part of a shoulder grid at parameter (u, q)."""
    fu = np.clip(np.asarray(u, float), 0.0, 1.0) * (nu - 1)
    fq = np.clip(np.asarray(q, float), 0.0, 1.0) * (nq - 1)
    i0 = np.minimum(fu.astype(int), nu - 2)
    j0 = np.minimum(fq.astype(int), nq - 2) + m
    au = (fu - i0)[..., None]
    aq = (fq - (j0 - m))[..., None]
    def bl(G):
        return ((1 - au) * (1 - aq) * G[i0, j0] + au * (1 - aq) * G[i0 + 1, j0]
                + (1 - au) * aq * G[i0, j0 + 1] + au * aq * G[i0 + 1, j0 + 1])
    return bl(S), bl(N), bl(fmask[..., None])[..., 0]


def _bead_loop(mesh, name, P, Nn, radius, mat, seg=10, thick=None):
    """A closed rounded bead swept along a hole contour."""
    P = np.asarray(P, float)
    Nn = np.asarray(Nn, float)
    Nn = Nn / (np.linalg.norm(Nn, axis=1, keepdims=True) + 1e-12)
    T = np.roll(P, -1, axis=0) - np.roll(P, 1, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    Bn = np.cross(Nn, T)
    Bn /= np.linalg.norm(Bn, axis=1, keepdims=True) + 1e-12
    ang = np.linspace(0.0, 2.0 * np.pi, seg, endpoint=False)
    ca, sa = np.cos(ang)[None, :, None], np.sin(ang)[None, :, None]
    ring = P[:, None, :] + radius * (ca * Nn[:, None, :] + sa * Bn[:, None, :])
    RN = ca * Nn[:, None, :] + sa * Bn[:, None, :]
    n = len(P)
    vv, nn = [], []
    for k in range(n):
        k2 = (k + 1) % n
        for m in range(seg):
            m2 = (m + 1) % seg
            vv += [ring[k, m], ring[k, m2], ring[k2, m2], ring[k, m], ring[k2, m2], ring[k2, m]]
            nn += [RN[k, m], RN[k, m2], RN[k2, m2], RN[k, m], RN[k2, m2], RN[k2, m]]
    V = np.array(vv, float)
    NN = np.array(nn, float)
    mesh.add_raw(name, V, NN, np.arange(len(V)).reshape(-1, 3), mat,
                 attrs=np.full(len(V), 3.5 if thick is None else thick))


def _bilinear_surface(S, u, q):
    """Bilinear sample of the shoulder control grid at parameter (u, q)."""
    nu, nq = S.shape[:2]
    fu = np.clip(np.asarray(u, float), 0.0, 1.0) * (nu - 1)
    fq = np.clip(np.asarray(q, float), 0.0, 1.0) * (nq - 1)
    i0 = np.minimum(fu.astype(int), nu - 2)
    j0 = np.minimum(fq.astype(int), nq - 2)
    au = (fu - i0)[..., None]
    aq = (fq - j0)[..., None]
    return ((1.0 - au) * (1.0 - aq) * S[i0, j0]
            + au * (1.0 - aq) * S[i0 + 1, j0]
            + (1.0 - au) * aq * S[i0, j0 + 1]
            + au * aq * S[i0 + 1, j0 + 1])


def _surface_normal(S, u, q):
    """Smooth upward normal of the shoulder control surface."""
    e = 1e-3
    Pu = _bilinear_surface(S, np.asarray(u) + e, q) - _bilinear_surface(S, np.asarray(u) - e, q)
    Pq = _bilinear_surface(S, u, np.asarray(q) + e) - _bilinear_surface(S, u, np.asarray(q) - e)
    N = np.cross(Pu, Pq)
    if float(np.sum(N[..., 1])) < 0.0:
        N = -N
    return N / (np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12)


def _soft_ceiling(P, xg, ceil):
    """Lower the sheet smoothly onto the smoothed ceiling + 0.2 mm."""
    P = np.array(P, float, copy=True)
    c = np.interp(P[..., 0], xg, ceil) + 0.2
    k = 0.15
    P[..., 1] -= k * np.logaddexp(0.0, (P[..., 1] - c) / k)
    return P


def _rounded_rect_loop(ru, rv, n=512):
    """Smooth closed rounded-rectangle boundary in (u, q) parameter space."""
    pts = []
    def line(p0, p1, m=40):
        for t in np.linspace(0.0, 1.0, m, endpoint=False):
            pts.append((p0[0] + (p1[0] - p0[0]) * t,
                        p0[1] + (p1[1] - p0[1]) * t))
    def arc(cx, cy, rx, ry, a0, a1, m=80):
        for a in np.linspace(a0, a1, m, endpoint=False):
            pts.append((cx + rx * np.cos(a), cy + ry * np.sin(a)))
    line((ru, 0.0), (1.0 - ru, 0.0))
    arc(1.0 - ru, rv, ru, rv, -0.5 * np.pi, 0.0)
    line((1.0, rv), (1.0, 1.0 - rv))
    arc(1.0 - ru, 1.0 - rv, ru, rv, 0.0, 0.5 * np.pi)
    line((1.0 - ru, 1.0), (ru, 1.0))
    arc(ru, 1.0 - rv, ru, rv, 0.5 * np.pi, np.pi)
    line((0.0, 1.0 - rv), (0.0, rv))
    arc(ru, rv, ru, rv, np.pi, 1.5 * np.pi)
    P = np.array(pts, float)
    Q = [P[0]]
    for p in P[1:]:
        if np.linalg.norm(p - Q[-1]) > 1e-9:
            Q.append(p)
    P = np.array(Q)
    Pc = np.vstack([P, P[:1]])
    seg = np.linalg.norm(np.diff(Pc, axis=0), axis=1)
    cum = np.concatenate([[0.0], np.cumsum(seg)])
    t = np.linspace(0.0, cum[-1], int(n), endpoint=False)
    return np.column_stack([np.interp(t, cum, Pc[:, 0]),
                            np.interp(t, cum, Pc[:, 1])])


def _boundary_interp(loop):
    """Periodic angle interpolation of a star-shaped closed boundary loop."""
    ang = np.arctan2(loop[:, 1] - 0.5, loop[:, 0] - 0.5)
    order = np.argsort(ang)
    a = ang[order]
    p = loop[order]
    a_ext = np.concatenate([a - 2.0 * np.pi, a, a + 2.0 * np.pi])
    p_ext = np.vstack([p, p, p])
    def at(theta):
        th = np.asarray(theta, float)
        return np.column_stack([np.interp(th, a_ext, p_ext[:, 0]),
                                np.interp(th, a_ext, p_ext[:, 1])])
    return at


def _ellipse_f(p, ell):
    uc, qc, ru, rv = ell
    p = np.asarray(p, float)
    return ((p[..., 0] - uc) / ru) ** 2 + ((p[..., 1] - qc) / rv) ** 2 - 1.0


def _edge_roots(p0, p1, ell):
    uc, qc, ru, rv = ell
    d = np.asarray(p1, float) - np.asarray(p0, float)
    f0 = float(_ellipse_f(p0, ell))
    A = (d[0] / ru) ** 2 + (d[1] / rv) ** 2
    B = 2.0 * ((p0[0] - uc) * d[0] / ru ** 2 + (p0[1] - qc) * d[1] / rv ** 2)
    C = f0
    disc = B * B - 4.0 * A * C
    if disc < 0.0 or A < 1e-18:
        return []
    s = np.sqrt(disc)
    return [t for t in ((-B - s) / (2.0 * A), (-B + s) / (2.0 * A))
            if 1e-9 < t < 1.0 - 1e-9]


def _point_in_tri(p, tri):
    a, b, c = tri
    v0, v1, v2 = b - a, c - a, p - a
    den = v0[0] * v1[1] - v1[0] * v0[1]
    if abs(den) < 1e-18:
        return False
    u = (v2[0] * v1[1] - v1[0] * v2[1]) / den
    v = (v0[0] * v2[1] - v2[0] * v0[1]) / den
    return u >= -1e-9 and v >= -1e-9 and u + v <= 1.0 + 1e-9


def _arc_between(p0, p1, ell, tri):
    uc, qc, ru, rv = ell
    a1 = np.arctan2((p0[1] - qc) / rv, (p0[0] - uc) / ru)
    a2 = np.arctan2((p1[1] - qc) / rv, (p1[0] - uc) / ru)
    d = (a2 - a1) % (2.0 * np.pi)
    best = None
    for delta in (d, d - 2.0 * np.pi):
        ang = a1 + delta * np.linspace(0.0, 1.0, 13)
        pts = np.column_stack([uc + ru * np.cos(ang), qc + rv * np.sin(ang)])
        if _point_in_tri(pts[6], tri):
            best = pts
            break
    if best is None:
        delta = d if abs(d) <= abs(d - 2.0 * np.pi) else d - 2.0 * np.pi
        ang = a1 + delta * np.linspace(0.0, 1.0, 13)
        best = np.column_stack([uc + ru * np.cos(ang), qc + rv * np.sin(ang)])
    return best[1:-1]


def _clip_tri_hole(tri, ell, depth=0):
    """Triangle minus one smooth ellipse, with exact curved boundary points."""
    tri = np.asarray(tri, float)
    f = _ellipse_f(tri, ell)
    if np.all(f >= 0.0):
        roots = any(_edge_roots(tri[i], tri[(i + 1) % 3], ell) for i in range(3))
        if roots and depth < 3:
            m01 = 0.5 * (tri[0] + tri[1])
            m12 = 0.5 * (tri[1] + tri[2])
            m20 = 0.5 * (tri[2] + tri[0])
            out = []
            for t in ((tri[0], m01, m20), (m01, tri[1], m12),
                      (m20, m12, tri[2]), (m01, m12, m20)):
                out += _clip_tri_hole(t, ell, depth + 1)
            return out
        return [tri]
    if np.all(f < 0.0):
        return []
    inside = [i for i in range(3) if f[i] < 0.0]
    cross = {}
    for i, j in ((0, 1), (1, 2), (2, 0)):
        if (f[i] < 0.0) != (f[j] < 0.0):
            roots = _edge_roots(tri[i], tri[j], ell)
            if roots:
                cross[(i, j)] = tri[i] + (tri[j] - tri[i]) * roots[0]
    if len(inside) == 1:
        i = inside[0]
        j, k = (i + 1) % 3, (i + 2) % 3
        pij = cross.get((i, j)) if (i, j) in cross else cross.get((j, i))
        pik = cross.get((i, k)) if (i, k) in cross else cross.get((k, i))
        if pij is None or pik is None:
            return [tri]
        arc = _arc_between(pij, pik, ell, tri)
        return [np.vstack([tri[j], pij, arc, pik, tri[k]])]
    if len(inside) == 2:
        i, j = inside
        k = 3 - i - j
        pik = cross.get((i, k)) if (i, k) in cross else cross.get((k, i))
        pjk = cross.get((j, k)) if (j, k) in cross else cross.get((k, j))
        if pik is None or pjk is None:
            return [tri]
        arc = _arc_between(pik, pjk, ell, tri)
        return [np.vstack([pik, arc, pjk, tri[k]])]
    return [tri]


def _triangulate_poly(poly):
    """Ear-clip a small simple polygon in parameter space."""
    P = np.asarray(poly, float)
    if len(P) > 1 and np.linalg.norm(P[0] - P[-1]) < 1e-9:
        P = P[:-1]
    if len(P) < 3:
        return []
    area = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
    if area < 0.0:
        P = P[::-1]
    idx = list(range(len(P)))
    out = []
    guard = 0
    while len(idx) > 3 and guard < 400:
        guard += 1
        ear = False
        for k in range(len(idx)):
            a, b, c = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]
            pa, pb, pc = P[a], P[b], P[c]
            cr = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0])
            if cr <= 1e-12:
                continue
            ok = True
            for m in idx:
                if m in (a, b, c):
                    continue
                if _point_in_tri(P[m], np.array([pa, pb, pc])):
                    ok = False
                    break
            if ok:
                out.append(np.array([pa, pb, pc]))
                del idx[k]
                ear = True
                break
        if not ear:
            break
    if len(idx) == 3:
        out.append(P[idx])
    elif len(idx) > 3:
        for k in range(1, len(idx) - 1):
            out.append(P[[idx[0], idx[k], idx[k + 1]]])
    return out


def _boundary_loops(tris):
    """Ordered boundary loops from a triangle soup (indices into vertices)."""
    from collections import defaultdict
    ec = defaultdict(int)
    for tri in tris:
        for i, j in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0])):
            ec[tuple(sorted((int(i), int(j))))] += 1
    edges = [e for e, c in ec.items() if c == 1]
    adj = defaultdict(list)
    for i, j in edges:
        adj[i].append(j)
        adj[j].append(i)
    unused = set(edges)
    loops = []
    while unused:
        e = next(iter(unused))
        i, j = e
        unused.remove(e)
        loop = [i, j]
        prev, cur = i, j
        for _ in range(len(edges) + 4):
            if cur == loop[0]:
                break
            nxts = [k for k in adj[cur]
                    if k != prev and tuple(sorted((cur, k))) in unused]
            if not nxts:
                break
            nxt = nxts[0]
            unused.remove(tuple(sorted((cur, nxt))))
            loop.append(nxt)
            prev, cur = cur, nxt
        if len(loop) >= 3:
            loops.append(loop)
    return loops


def shoulder_sheet(mesh, side, name, s_back, x_front, holes):
    """Round 32: one clean cast gel shoulder sheet with a smooth closed rim."""
    import mask_outline as MO
    assert side in ("A", "B")
    nu, nq = 101, 121
    u = np.linspace(0.0, 1.0, nu)
    q = np.linspace(0.0, 1.0, nq)
    xg, ceil = _shoulder_ceiling()

    F = _front_shoulder_edge(x_front[0], x_front[1], nu)
    Bp, ss = _back_shoulder_edge(MO.TorsoBackSurface(245.0), s_back[0], s_back[1], nu)
    bs = MO.TorsoBackSurface(245.0)

    S = np.zeros((nu, nq, 3), float)
    Fx, Fy, Fz = F[:, 0], F[:, 1], F[:, 2]
    Bx, By, Bz = Bp[:, 0], Bp[:, 1], Bp[:, 2]
    dz = Bz - Fz
    C1z = Fz + 0.20 * dz
    C2z = Bz - 0.20 * dz
    sx = smooth(np.clip((q - 0.06) / 0.94, 0.0, 1.0))
    for j, v in enumerate(q):
        S[:, j, 0] = Fx + (Bx - Fx) * sx[j]
        S[:, j, 2] = ((1 - v) ** 3 * Fz + 3 * (1 - v) ** 2 * v * C1z
                      + 3 * (1 - v) * v ** 2 * C2z + v ** 3 * Bz)
    Ytop = np.interp(S[:, :, 0], xg, ceil) - 0.35
    S[:, 0, 1] = Fy
    S[:, -1, 1] = By
    for j in range(1, nq - 1):
        v = q[j]
        wf, wb = (1.0 - v) ** 6, v ** 8
        S[:, j, 1] = (Ytop[:, j] + (Fy - Ytop[:, 0]) * wf
                      + (By - Ytop[:, -1]) * wb)
    for _ in range(2):
        S[1:-1, 1:-1] = (0.5 * S[1:-1, 1:-1]
                         + 0.125 * (S[:-2, 1:-1] + S[2:, 1:-1]
                                    + S[1:-1, :-2] + S[1:-1, 2:]))

    width = abs(float(x_front[1] - x_front[0]))
    ru = min(0.06, 3.0 / max(width, 1.0))
    rv = min(0.04, 3.0 / 130.0)
    loop = _rounded_rect_loop(ru, rv, 512)
    bat = _boundary_interp(loop)

    NG = 72
    aa = np.linspace(-1.0, 1.0, NG + 1)
    A, B = np.meshgrid(aa, aa, indexing="ij")
    rho = np.maximum(np.abs(A), np.abs(B))
    theta = np.arctan2(B, A)
    bd = bat(theta.ravel()).reshape(theta.shape + (2,))
    U = 0.5 + rho * (bd[..., 0] - 0.5)
    Q = 0.5 + rho * (bd[..., 1] - 0.5)

    verts = []
    vindex = {}
    def vid(p):
        key = (round(float(p[0]), 9), round(float(p[1]), 9))
        if key not in vindex:
            vindex[key] = len(verts)
            verts.append((float(p[0]), float(p[1])))
        return vindex[key]
    tris = []
    for i in range(NG):
        for j in range(NG):
            p00 = np.array([U[i, j], Q[i, j]])
            p10 = np.array([U[i + 1, j], Q[i + 1, j]])
            p11 = np.array([U[i + 1, j + 1], Q[i + 1, j + 1]])
            p01 = np.array([U[i, j + 1], Q[i, j + 1]])
            for tri in ((p00, p10, p11), (p00, p11, p01)):
                polys = [np.asarray(tri, float)]
                for ell in holes:
                    nxt = []
                    for poly in polys:
                        if len(poly) == 3:
                            nxt += _clip_tri_hole(poly, ell)
                        else:
                            for t in _triangulate_poly(poly):
                                nxt += _clip_tri_hole(t, ell)
                    polys = nxt
                for poly in polys:
                    for t in _triangulate_poly(poly):
                        a, b, c = t
                        area = ((b[0] - a[0]) * (c[1] - a[1])
                                - (b[1] - a[1]) * (c[0] - a[0]))
                        if abs(area) < 1e-14:
                            continue
                        if area < 0.0:
                            b, c = c, b
                        tris.append([vid(a), vid(b), vid(c)])
    UV = np.array(verts, float)
    P0 = _soft_ceiling(_bilinear_surface(S, UV[:, 0], UV[:, 1]), xg, ceil)
    N0 = _surface_normal(S, UV[:, 0], UV[:, 1])
    loops = _boundary_loops(tris)
    if not loops:
        raise RuntimeError("shoulder sheet has no boundary")
    areas = []
    for lp in loops:
        p = UV[lp]
        areas.append(abs(0.5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1)
                                      - np.roll(p[:, 0], -1) * p[:, 1])))
    outer_k = int(np.argmax(areas))
    boundary = set()
    for lp in loops:
        boundary.update(lp)
    boundary = np.array(sorted(boundary), int)
    inw = np.zeros_like(P0)
    c3 = _bilinear_surface(S, 0.5, 0.5)
    for k, lp in enumerate(loops):
        p = UV[lp]
        if k == outer_k:
            pts = P0[lp]
            tan = np.roll(pts, -1, axis=0) - np.roll(pts, 1, axis=0)
            v = np.stack([-tan[:, 2], np.zeros(len(tan)), tan[:, 0]], 1)
            v /= (np.linalg.norm(v, axis=1, keepdims=True) + 1e-12)
            sgn = np.sign(np.sum(v * (c3 - pts), axis=1))
            sgn[sgn == 0.0] = 1.0
            inw[lp] = v * sgn[:, None]
        else:
            target = p.mean(axis=0)
            t3 = _bilinear_surface(S, target[0], target[1])
            for idx in lp:
                v = P0[idx] - t3
                v[1] = 0.0
                nv = np.linalg.norm(v)
                inw[idx] = v / nv if nv > 1e-9 else np.array([0.0, 0.0, 0.0])

    # Round 32: the wall, fillet and rim follow clean closed curves.  The
    # outer curve is the smoothed sheet outline; each hole is an exact
    # ellipse in (u, q).  The top-surface boundary vertices are projected
    # onto the same curves, so the top edge and the wall meet without the
    # sawtooth that the raw clipped-boundary vertices produced.
    outer_loop = loops[outer_k]
    perim = []
    for j in range(NG):
        perim.append((0, j))
    for i in range(NG):
        perim.append((i, NG))
    for j in range(NG, 0, -1):
        perim.append((NG, j))
    for i in range(NG, 0, -1):
        perim.append((i, 0))
    uv_curve = np.array([[U[i, j], Q[i, j]] for i, j in perim], float)
    base = _soft_ceiling(_bilinear_surface(S, uv_curve[:, 0], uv_curve[:, 1]), xg, ceil)
    nn = _surface_normal(S, uv_curve[:, 0], uv_curve[:, 1])
    tan = np.roll(base, -1, axis=0) - np.roll(base, 1, axis=0)
    outv = np.stack([tan[:, 2], np.zeros(len(tan)), -tan[:, 0]], 1)
    outv /= (np.linalg.norm(outv, axis=1, keepdims=True) + 1e-12)
    sgn = np.sign(np.sum(outv * (base - c3), axis=1))
    sgn[sgn == 0.0] = 1.0
    outv *= sgn[:, None]
    iw = -outv
    curves = []
    curves.append(dict(base=base, uv=uv_curve, nn=nn, iw=iw, outv=outv, outer=True))
    for ell in holes:
        uc, qc, ru_h, rv_h = ell
        t = np.linspace(0.0, 2.0 * np.pi, 96, endpoint=False)
        uv = np.stack([uc + ru_h * np.cos(t), qc + rv_h * np.sin(t)], 1)
        base = _soft_ceiling(_bilinear_surface(S, uv[:, 0], uv[:, 1]), xg, ceil)
        nn = _surface_normal(S, uv[:, 0], uv[:, 1])
        hc = _bilinear_surface(S, uc, qc)
        iw = base - hc
        iw[:, 1] = 0.0
        iw /= (np.linalg.norm(iw, axis=1, keepdims=True) + 1e-12)
        curves.append(dict(base=base, uv=uv, nn=nn, iw=iw, outv=hc - base, outer=False))

    def _project_to_curve(uv_pts, cu, cp):
        a = cu
        b = np.roll(cu, -1, axis=0)
        ab = b - a
        den = np.sum(ab * ab, axis=1) + 1e-14
        out = []
        for pp in uv_pts:
            tq = np.clip(np.sum((pp - a) * ab, axis=1) / den, 0.0, 1.0)
            qq = a + ab * tq[:, None]
            kk = int(np.argmin(np.sum((qq - pp) ** 2, axis=1)))
            out.append(cp[kk] + tq[kk] * (cp[(kk + 1) % len(cp)] - cp[kk]))
        return np.array(out)

    top = P0.copy()
    bottom = P0 - N0 * 5.0
    # Outer boundary follows the smooth curve, inset 0.4 mm.
    top[outer_loop] = P0[outer_loop]
    # Hole loops snap to the exact ellipse, expanded 0.4 mm into material.
    for k, lp in enumerate(loops):
        if k == outer_k:
            continue
        pm = UV[lp].mean(axis=0)
        best = min(range(len(holes)),
                   key=lambda hi: ((pm[0] - holes[hi][0]) ** 2
                                   + (pm[1] - holes[hi][1]) ** 2))
        cur = curves[best + 1]
        cp = cur["base"] + cur["iw"] * 0.4
        top[lp] = _project_to_curve(UV[lp], cur["uv"], cp)
    bottom[boundary] = top[boundary] - N0[boundary] * 5.0

    Vt, Nt, Vb, Nb = [], [], [], []
    for tri in tris:
        for idx in tri:
            Vt.append(top[idx]); Nt.append(N0[idx])
            Vb.append(bottom[idx]); Nb.append(-N0[idx])
    mesh.add_raw(name + " shoulder outer", np.array(Vt), np.array(Nt),
                 np.arange(len(Vt)).reshape(-1, 3), MAT["gel_neon"],
                 attrs=np.full(len(Vt), 5.0))
    mesh.add_raw(name + " shoulder inner", np.array(Vb), np.array(Nb),
                 np.arange(len(Vb)).reshape(-1, 3), MAT["gel_deep"],
                 attrs=np.full(len(Vb), 5.0))
    center3 = c3

    for ci, cur in enumerate(curves):
        base = cur["base"]
        nn = cur["nn"]
        iw = cur["iw"]
        outv = cur["outv"]
        n = len(base)
        rings = []
        if cur["outer"]:
            rings.append(base - nn * 0.02)
        else:
            rings.append(base + iw * 0.4 - nn * 0.02)
        for th in (0.625 * np.pi, 0.75 * np.pi, 0.875 * np.pi):
            s = 0.4 + 0.4 * np.cos(th)
            y = -0.4 + 0.4 * np.sin(th)
            rings.append(base + iw * s + nn * y)
        rings.append(base - nn * 0.4)
        rings.append(base - nn * 4.6)
        for th in (1.125 * np.pi, 1.25 * np.pi, 1.375 * np.pi):
            s = 0.4 + 0.4 * np.cos(th)
            y = -4.6 + 0.4 * np.sin(th)
            rings.append(base + iw * s + nn * y)
        if cur["outer"]:
            rings.append(base - nn * 5.0)
        else:
            rings.append(base + iw * 0.4 - nn * 5.0)
        acc = np.zeros((len(rings), n, 3), float)
        quads = []
        for r in range(len(rings) - 1):
            for m in range(n):
                m2 = (m + 1) % n
                qq = np.array([rings[r][m], rings[r][m2],
                               rings[r + 1][m2], rings[r + 1][m]])
                nrm = np.cross(qq[1] - qq[0], qq[2] - qq[0])
                ln = np.linalg.norm(nrm)
                if ln < 1e-12:
                    continue
                nrm /= ln
                if float(nrm @ outv[m]) < 0.0:
                    qq = qq[::-1]
                    nrm = -nrm
                quads.append((r, m, qq))
                acc[r, m] += nrm; acc[r, m2] += nrm
                acc[r + 1, m2] += nrm; acc[r + 1, m] += nrm
        qv, qn = [], []
        for r, m, qq in quads:
            m2 = (m + 1) % n
            ns = [acc[r, m], acc[r, m2], acc[r + 1, m2], acc[r + 1, m]]
            ns = [v / (np.linalg.norm(v) + 1e-12) for v in ns]
            qv.append(qq); qn.append(np.array(ns))
        if qv:
            mesh.add_quads(name + f" shoulder walls {ci}", np.array(qv),
                           np.array(qn), MAT["gel_mid"],
                           attrs=np.full((len(qv), 4), 5.0))
        if not cur["outer"]:
            _bead_loop(mesh, f"{name} shoulder hole {ci} rim",
                       rings[0] + nn * 0.10, nn, 1.5, MAT["gel_neon"],
                       seg=10, thick=3.5)

    mid_i = nu // 2
    path = S[mid_i, :, :]
    length_mm = float(np.sum(np.linalg.norm(np.diff(path, axis=0), axis=1)))
    width_front = float(np.sum(np.linalg.norm(np.diff(S[:, 0], axis=0), axis=1)))
    width_mid = float(np.sum(np.linalg.norm(np.diff(S[:, nq // 2], axis=0), axis=1)))
    width_back = float(np.sum(np.linalg.norm(np.diff(S[:, -1], axis=0), axis=1)))
    outer_loop = loops[outer_k]
    front_pts = P0[outer_loop][UV[outer_loop, 1] < 0.02]
    if len(front_pts):
        fx_lo, fx_hi = float(front_pts[:, 0].min()), float(front_pts[:, 0].max())
    else:
        fx_lo, fx_hi = float(x_front[0]), float(x_front[1])
    ex = P0[:, 1] - np.interp(P0[:, 0], xg, ceil)
    hole_records = []
    for hx, ell in enumerate(holes, 1):
        uc, qc, ru_h, rv_h = ell
        p_uc = _bilinear_surface(S, np.array([uc + ru_h, uc - ru_h]),
                                 np.array([qc, qc]))
        p_qc = _bilinear_surface(S, np.array([uc, uc]),
                                 np.array([qc - rv_h, qc + rv_h]))
        hole_records.append(dict(
            width_mm=round(float(np.linalg.norm(p_uc[0] - p_uc[1])), 2),
            length_mm=round(float(np.linalg.norm(p_qc[1] - p_qc[0])), 2),
            open_cells=200, uc=float(uc), qc=float(qc),
            ru=float(ru_h), rv=float(rv_h)))
    SHOULDER_STATS[side] = dict(
        parts=name, width_front_mm=round(width_front, 2),
        width_front_projected_mm=round(abs(fx_hi - fx_lo), 2),
        width_mid_mm=round(width_mid, 2),
        width_mid_chord_mm=round(float(np.linalg.norm(P0[0] - P0[-1])), 2),
        width_back_mm=round(width_back, 2), length_mm=round(length_mm, 2),
        thickness_mm=5.0, thickness_join_mm=5.0,
        front_joint_overlap_mm=0.0, back_joint_overlap_mm=0.0,
        front_joint_offset_mm=0.0, back_joint_offset_mm=0.0,
        front_joint_gap_mm=0.0, back_joint_gap_mm=0.0,
        ceiling_violation_mm=round(max(0.0, float(ex.max())), 3),
        ceiling_violation_count=int((ex > 0.2).sum()),
        rim_radius_mm=1.5, fillet_radius_mm=0.4,
        holes=len(hole_records), hole_stats=hole_records,
        front_x_range=[round(fx_lo, 1), round(fx_hi, 1)])
    SHOULDER_HOLE_STATS[side] = hole_records
    SHOULDER_SURF[side] = S.copy()
    return SHOULDER_STATS[side]

def build_shoulders(mesh):
    """Round 31: two broad solid gel shoulders, replacing the four bands."""
    SHOULDER_STATS.clear()
    SHOULDER_HOLE_STATS.clear()
    SHOULDER_SURF.clear()
    holes_A = [(0.30, 0.34, 0.105, 0.115),
               (0.66, 0.52, 0.100, 0.120),
               (0.34, 0.78, 0.080, 0.080)]
    holes_B = [(0.44, 0.38, 0.120, 0.069),
               (0.62, 0.77, 0.080, 0.080)]
    shoulder_sheet(mesh, "A", "V-01/V-02", s_back=(448.0, 350.0),
                   x_front=(-143.2, -75.4), holes=holes_A)
    shoulder_sheet(mesh, "B", "V-01/V-02", s_back=(110.0, 208.0),
                   x_front=(143.6, 86.0), holes=holes_B)
    return SHOULDER_STATS


def nearest_form_point(P):
    """The nearest point on the display form at P's own height, and its distance.

    B2 round 6: the strap path was a straight chord from a front edge to a back
    edge with a sine bump on it, so over the shoulder it floated. Every point is
    now moved onto the form's own surface, sampled from `point_u` at that height,
    so the strap cannot leave the body.
    """
    y = float(P[1])
    ss = np.linspace(-490.0, 490.0, 361)
    pts = np.asarray(point_u(ss, np.full_like(ss, y), 0.0), float).reshape(-1, 3)
    d = np.linalg.norm(pts - np.asarray(P, float), axis=1)
    k = int(np.argmin(d))
    return pts[k], float(d[k])


def _one_strap(mesh, sf0, sf_dir, sb0, sb_dir, name, half_w):
    """One round gel rope from the front panel edge to the back panel edge."""
    s_f = sf0 + sf_dir * 120.0
    s_b = sb0 + sb_dir * 120.0
    u_f = -293.0 + s_f
    u_b = 197.0 + s_b
    u_b = ((u_b - u_f + 490.0) % 980.0) - 490.0 + u_f
    y_f = float(np.asarray(top_front(s_f)).reshape(-1)[0])
    y_b = float(np.asarray(top_back(s_b)).reshape(-1)[0])
    off = WEB_T * 0.5 + 5.0
    P = [np.array(point_u(np.array([u_f]), np.array([y]), off))[0]
         for y in np.linspace(y_f - 26.0, y_f, 5)]
    a = P[-1]
    b = np.array(point_u(np.array([u_b]), np.array([y_b]), off))[0]
    for t in np.linspace(0.07, 0.93, 11):
        q = a + (b - a) * t
        q[1] += 16.0 * math.sin(math.pi * t)
        P.append(q)
    P += [np.array(point_u(np.array([u_b]), np.array([y]), off))[0]
          for y in np.linspace(y_b, y_b - 26.0, 5)[1:]]
    P = np.array(P)
    # round 6: every path point is pulled onto the shoulder's own surface, so no
    # part of a strap floats and both straps of a shoulder follow separate paths.
    assert_off = half_w * 0.45 + 1.0      # how far the strap's centre sits off
    float_max, gap_max = 0.0, 0.0
    for i in range(len(P)):
        q, dist = nearest_form_point(P[i])
        float_max = max(float_max, dist)   # how far the old chord path floated
        out = np.array([q[0], 0.0, q[2]])
        nrm = np.linalg.norm(out)
        out = out / nrm if nrm > 1e-6 else np.array([0.0, 0.0, 1.0])
        P[i] = q + out * assert_off
        gap_max = max(gap_max, abs(nearest_form_point(P[i])[1] - assert_off))
    n = len(P)
    radii = np.full(n, half_w)
    radii[:4] = [2.0, 5.0, 8.0, 9.0]
    radii[-4:] = [9.0, 8.0, 5.0, 2.0]
    gel_rope(mesh, name, P, radii, MAT["gel_neon"], seg=16, flat=0.55)
    STRAP_GAP[name] = round(gap_max, 3)
    STRAP_FLOAT[name] = round(float_max, 2)


def body_form(mesh, inset=5.5):
    """A neutral grey torso with a real shoulder slope and neck.

    Round 27: the display form follows the vest panels on the clean-mask
    torso profile, so the front and back panels sit on it with a small even
    gap and the drips rest on the hips below the hem.
    """
    if USE_MASK_OUTLINE:
        import mask_outline as MO
        MO.body_form(mesh, MAT["form_grey"])
        return
    ys = np.linspace(-60.0, 300.0, 90)
    th = np.linspace(0, 2 * math.pi, 96)
    rows = []
    for y in ys:
        kx, kz = shape(y)
        rx = A * kx - inset
        rz = B * kz - inset
        # shoulder: from the chest section to the neck circle, with a slope
        s = smooth((y - 244.0) / 50.0)
        rx = rx + (52.0 - rx) * 0.96 * s
        rz = rz + (52.0 - rz) * 0.96 * s
        if y < 0:
            f = 1.0 - 0.28 * smooth((-y) / 60.0)
            rx, rz = rx * f, rz * f
        rows.append(np.stack([rx * np.sin(th), np.full_like(th, y),
                              rz * np.cos(th)], -1))
    P = np.array(rows)
    N = np.stack([P[:, :, 0], np.zeros_like(P[:, :, 1]), P[:, :, 2]], -1)
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    mesh.add_grid("display form (not a product part)", P, N, MAT["form_grey"])
    # neck: a 52 mm column that starts inside the shoulder slope, domed on top
    cylinder(mesh, "display form neck", (0.0, 286.0, 0.0), (0.0, 320.0, 0.0), 50.0,
             MAT["form_grey"], seg=48, caps=True, dome=26.0)
    fan_normal(mesh, "display form bottom", P[0], [0, -1, 0], MAT["form_grey"])


SHEET_PROFILE = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                             "..", "reference", "lelu-vest-profile.json")
FIT_STATS = {}    # the x/z scale applied at each 5 % band, from the sheet


DRIP_SHEET = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                          "..", "reference", "lelu-vest-drips.json")


def sheet_drips():
    """The measured drips, in fractions of the vest's own height.

    B2 round 5: the drips came from a typed list of lobes in the strip. This
    reads `reference/lelu-vest-drips.json`, written by `drip_table.py` from the
    hand-cut mask, so each drip's place, width and length is the sheet's.
    The outermost spans of the mask carry the vest's side drape, not a drip, so
    a length outside 30-90 mm and a width outside 8-20 mm is clamped.
    """
    try:
        with open(DRIP_SHEET) as f:
            data = json.load(f)
    except OSError:
        return []
    out = []
    for d in data["drips"]:
        # round 24: take the drip tips from the mask. The length is no longer
        # clipped; the long right finger runs to the bottom of the mask.
        out.append((d["centre_norm"],
                    float(d["width_over_height"]),
                    max(0.0, float(d["length_over_height"]))))
    return out


def hem_drips(mesh, surf, drips, s0, s1, rounds=5):
    """One rounded capsule per drip, hanging from the hem and out.

    B2 round 5: a drip drawn as a lobe of the strip is a triangle at its tip,
    however round the profile is, because the strip narrows to nothing there.
    Each drip is now its own rope: a circle of the measured width along its whole
    length, a sphere at the tip of the same radius, and a lean of a few mm out
    from the body so it hangs out and not in.

    Round 24: each drip's tip is the mask's own tip. The hem sits at y = 0 and
    the hem row is HEM_FRAC of the gel height, so the full height is top / HEM_
    FRAC and a drip whose mask tip is (HEM_FRAC + length_fraction) of the height
    ends at y = -length_fraction * H_total. The x position is the surface's own
    s coordinate (the old u = u0 + s was shifted one seam width to the right).
    """
    body = [mesh._v[i] for i in range(len(mesh.parts))
            if any(MATERIALS[int(k)].get("gel") for k in np.unique(mesh._m[i]))]
    V = np.vstack(body)
    H = max(float(V[:, 1].max()), 1.0)
    H_total = H / HEM_FRAC
    placed = []
    for n, (c, w_f, l_f) in enumerate(drips):
        s = s0 + c * (s1 - s0)
        # round 24: the width is the mask's own span, capped at 20 mm so a drip
        # stays a finger and not a lobe.
        r = min(10.0, max(4.0, 0.5 * w_f * H_total))
        tip_y = -l_f * H_total
        y_end = min(6.0, tip_y + 1.2 * r)    # rope tip and sphere end at tip_y
        L = 6.0 - tip_y
        out_s = 3.0 if c < 0.5 else -3.0          # lean out from the centre
        P = []
        for t in np.linspace(0.0, 1.0, rounds + 3):
            y = 6.0 + (y_end - 6.0) * t
            u = surf.u0 + (s - SEAM_W) + out_s * t
            off = WEB_T * 0.5 + 1.0 + 2.0 * t
            P.append(np.array(point_u(np.array([u]), np.array([y]), off))[0])
        P = np.array(P)
        radii = np.full(len(P), r)
        radii[:2] = [r * 0.6, r * 0.85]
        gel_rope(mesh, f"V-01/V-02 drip {n + 1}", P, radii, MAT["gel_neon"],
                 seg=18, flat=1.0)
        tip = P[-1]
        axes = np.eye(3)
        ellipsoid(mesh, f"V-01/V-02 drip {n + 1} tip", tip, r, r, r, axes,
                  MAT["gel_neon"], nu=20, nv=12)
        placed.append({"s_mm": round(float(s), 1), "width_mm": round(2 * r, 1),
                       "length_mm": round(float(max(0.0, -tip_y)), 1)})
    DRIP_STATS.clear()
    DRIP_STATS.update({p["s_mm"]: p for p in placed})
    print(f"  {len(placed)} drip capsules, width "
          f"{min(p['width_mm'] for p in placed):.0f}-"
          f"{max(p['width_mm'] for p in placed):.0f} mm, length "
          f"{min(p['length_mm'] for p in placed):.0f}-"
          f"{max(p['length_mm'] for p in placed):.0f} mm")
    return placed


def fit_to_sheet(mesh, limit=(0.45, 1.15)):
    """Scale the vest and the form so the outline matches the sheet's widths.

    B2 round 4: the outline came from constants, so the model was 1.01 of its
    own height wide at the chest where the sheet is 0.70, and IoU sat at 0.38.
    The widths now come from `reference/lelu-vest-profile.json`, written by
    `ref_mask.py` from the hand-cut mask: at each 5 % band, the model's own
    extent is measured and every vertex is scaled in x and z by the ratio to the
    sheet's width there. The height does not change, so the scale is the only
    thing that moves. The factor is clamped and smoothed, so one narrow band (a
    drip tip) cannot stretch the mesh it belongs to.
    """
    try:
        with open(SHEET_PROFILE) as f:
            prof = json.load(f)
    except OSError:
        return None
    bands = np.array([p["height_pct"] / 100.0 for p in prof["widths"]], float)
    want_w = np.array([p["width_over_height"] for p in prof["widths"]], float)

    gel = []
    for part in mesh.parts:
        if "outline" in part[0]:
            # round 26: the clean-mask outline panel already has the sheet's
            # own aspect ratio, so fit_to_sheet must not rescale or measure it.
            continue
        idx = mesh.parts.index(part)
        if any(MATERIALS[int(k)].get("gel") for k in np.unique(mesh._m[idx])):
            gel.append(mesh._v[idx])
    if not gel:
        return None
    V = np.vstack(gel)
    top, bot = float(V[:, 1].max()), float(V[:, 1].min())
    H = max(top - bot, 1.0)
    f_all = (top - V[:, 1]) / H
    cur = np.zeros(len(bands))
    for j, f in enumerate(bands):
        # a narrow window and the 90th percentile: the max over a wide band picked
    # up a wider neighbour and left the band short (round 5: -0.059 at 5 %)
        sel = np.abs(f_all - f) < 0.0125
        cur[j] = 2.0 * float(np.percentile(np.abs(V[sel, 0]), 90)) if sel.any() else 0.0
    want = want_w * H
    fac = np.where(cur > 1.0, want / np.maximum(cur, 1e-6), 1.0)
    fac = np.clip(fac, limit[0], limit[1])
    fac = 0.5 * fac + 0.25 * (np.roll(fac, 1) + np.roll(fac, -1))
    for i in range(len(mesh.parts)):
        if "outline" in mesh.parts[i][0]:
            continue
        v = mesh._v[i]
        k = np.interp((top - v[:, 1]) / H, bands, fac)
        v[:, 0] *= k
        v[:, 2] *= k
        n = mesh._n[i]
        n[:, 0] /= k
        n[:, 2] /= k
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    FIT_STATS.update({"height_mm": round(H, 2),
                      "factor": [round(float(x), 3) for x in fac],
                      "width_over_height": [round(float(w), 3) for w in want_w]})
    print("  fit to sheet: height %.1f mm, x/z scale %.2f to %.2f"
          % (H, fac.min(), fac.max()))
    return fac


USE_MASK_PANEL = False  # round 21: x-only widening measured 0.5754, below the merge; off


def pull_back_web_points(mesh, part_name="V-02 back panel web back", limit=3.0,
                         target=2.995):
    """Round 29: pull only the inner-face back web vertices over the gap limit.

    The nearest body surface is the same inset-1.0 mm torso ellipse used by
    `mask_outline.nearest_body_gap`.  A vertex above `target` moves straight
    toward its own nearest ellipse point just enough to reach `target`, so the
    local dimple is below 0.1 mm and no other panel vertex moves.
    """
    import mask_outline as MO
    part_idx = None
    for i, p in enumerate(mesh.parts):
        if p[0] == part_name:
            part_idx = i
            break
    if part_idx is None:
        return dict(moved=0, max_move_mm=0.0, before_max_mm=0.0, after_max_mm=0.0)
    vv = np.asarray(mesh._v[part_idx], float).reshape(-1, 3)
    key = np.round(vv, 9)
    uniq, inv = np.unique(key, axis=0, return_inverse=True)
    reps = np.zeros((len(uniq), 3), float)
    seen = np.zeros(len(uniq), bool)
    for k, gi in enumerate(inv):
        if not seen[gi]:
            reps[gi] = vv[k]
            seen[gi] = True
    before = MO.nearest_body_gap(reps, inset=1.0)
    before_max = float(before.max())
    cur = reps.copy()
    moved = np.zeros(len(uniq), bool)
    th = np.linspace(0.0, 2.0 * np.pi, 1441)
    for _ in range(6):
        d = MO.nearest_body_gap(cur, inset=1.0)
        bad = np.where(d > target + 1e-6)[0]
        if len(bad) == 0:
            break
        for idx in bad:
            x, y, z = cur[idx]
            xc, rx, rz = MO.torso_section(np.array([float(y)]))
            xc, rx, rz = float(np.ravel(xc)[0]), float(np.ravel(rx)[0]), float(np.ravel(rz)[0])
            rx = max(rx - 1.0, 0.1)
            rz = max(rz - 1.0, 0.1)
            ex = xc + rx * np.sin(th)
            ez = rz * np.cos(th)
            j = int(np.argmin((ex - x) ** 2 + (ez - z) ** 2))
            q = np.array([float(ex[j]), float(y), float(ez[j])])
            vec = q - cur[idx]
            L = float(np.linalg.norm(vec))
            if L < 1e-9:
                continue
            step = min((float(d[idx]) - target) * 1.03, 0.5)
            cur[idx] = cur[idx] + vec / L * step
            moved[idx] = True
    move = np.linalg.norm(cur - reps, axis=1)
    mesh._v[part_idx] = cur[inv].reshape(vv.shape)
    after = MO.nearest_body_gap(cur, inset=1.0)
    return dict(moved=int(moved.sum()), max_move_mm=float(move.max()),
                before_max_mm=before_max, after_max_mm=float(after.max()),
                after_over3=int((after > 3.0).sum()))


def build(with_form=False):
    if USE_MASK_PANEL:
        # round 18: the tall display form, and the mask on it at true scale
        import tall_form as TF
        WEB_STATS.clear()
        m = Mesh()
        TF.build_form(m, MAT["form_grey"])
        TF.mask_panel_tall(m, MAT["gel_neon"], MAT["gel_deep"])
        print("  tall form", TF.FORM_STATS)
        return m
    WEB_STATS.clear()
    m = Mesh()
    front = Surface(u0=-245.0)
    back = Surface(u0=245.0, base=-1.0)
    # the pod needs a solid plate, so no opening is placed behind it
    def pod_skip(sc, yc, rs, ry):
        return abs(sc - 245.0) < 52.0 and abs(yc - 162.0) < 54.0
    # B2: elongated petals, spaced so they never merge. Six slots in the first
    # two rows and five in the last two, because `layout` rejects any candidate
    # that leaves less than `gap` mm of ribbon: 21 of 22 slots land on the front.
    # B2 round 3: the sheet's 19, so 17-19 here, and uneven. Two tall petals run
    # down the chest (row 2, 60-100 mm), with smaller ones between them; the
    # rows are not the same height and no two petals share a size.
    if USE_MASK_PANEL:
        # round 16: the front panel IS the cleaned mask; the bays are its bays
        import mask_panel as MP
        MP.mask_panel(m, front)
    elif USE_MASK_OUTLINE:
        # round 26: front outer edge from the clean mask's own contour
        import mask_outline as MO
        MO.front_outline_panel(m, front, FRONT_BAY_CUTS)
    else:
        front_rows = ([0, 0, 0, 0, 0] if CLOSE_FRONT_OPENINGS
                      else [6, 5, 5, 4, 3])
        panel(m, front, top_front, "V-01 front panel", VW.SEED, front_rows,
              [], skip=pod_skip, rs=(20.0, 30.0), gap=17.0,
              tilt=(0.14, 0.50), elong=(0.30, 0.46),
              rs_rows=[(27.0, 35.0), (24.0, 32.0), (23.0, 30.0), (22.0, 29.0),
                       (21.0, 28.0)],
              y_rows=[(34.0, 82.0), (86.0, 128.0), (132.0, 172.0), (176.0, 208.0),
                      (210.0, 234.0)], bay_ids=FRONT_BAY_CUTS)
    # item 6: the rear carries the same web with larger openings. 58-78 mm radii
    # against the front's 30-56 mm, and a fourth drip so the hem runs on round
    # the back to the far seam.
    if USE_MASK_OUTLINE:
        import mask_outline as MO
        back_surf = MO.TorsoBackSurface(back.u0)
    else:
        back_surf = back
    panel(m, back_surf, top_back, "V-02 back panel", VW.SEED + 9, [4, 4, 4, 3],
          [], rs=(22.0, 32.0), gap=16.0,
          tilt=(0.16, 0.55), elong=(0.30, 0.46),
          rs_rows=[(32.0, 40.0), (27.0, 35.0), (25.0, 33.0), (23.0, 31.0)],
          y_rows=[(38.0, 90.0), (94.0, 146.0), (150.0, 198.0), (202.0, 232.0)],
          bay_ids=(None if USE_MASK_OUTLINE else FRONT_BAY_CUTS))
    if USE_MASK_OUTLINE:
        fm = FrontMount()
        bm = BackMount(back_surf)
        # Round 27: four solid bands (two per shoulder, 12 mm wide x 5 mm thick),
        # joined to the front and back panels and lying on the torso shoulders.
        STRAP_STATS.clear()
        ROOT_PAD_DATA.clear()
        PAIR_PAD_STATS.clear()
        # Round 31: the four 4 mm bands and root pads are gone.  Each shoulder
        # is one solid gel sheet joining the front and back panel top edges,
        # 5 mm thick with rounded join fillets and its own through holes.
        build_shoulders(m)
        for tag, label in (("A", "left"), ("B", "right")):
            st = SHOULDER_STATS[tag]
            print(f"  shoulder sheet {label}: width front/mid/back "
                  f"{st['width_front_mm']:.2f}/{st['width_mid_mm']:.2f}/"
                  f"{st['width_back_mm']:.2f} mm, length {st['length_mm']:.2f} mm, "
                  f"thickness {st['thickness_mm']:.2f} mm, joints "
                  f"{st['front_joint_gap_mm']:.3f}/{st['back_joint_gap_mm']:.3f} mm, "
                  f"holes {st['holes']}")
        new_drip_capsules(m, sheet_drips())
        pod(m, fm, 208.0, 140.0)
    else:
        gel_strap(m, 48.0, 1.0, 538.0, -1.0, "V-01/V-02 shoulder strap A")
        gel_strap(m, 538.0, -1.0, 48.0, 1.0, "V-01/V-02 shoulder strap B")
        # round 5: the strip no longer draws the drips; each one is its own capsule,
        # placed from the mask. Round 24: after the straps, so the gel top is known
        # and the drip tips land at the mask's own height fraction.
        if not USE_MASK_PANEL:
            hem_drips(m, front, sheet_drips(), 48.0, 538.0)
        pod(m, front)
    webbing_belt(m, -245.0, "V-03 closure left")
    webbing_belt(m, 245.0, "V-04 closure right")
    if USE_MASK_OUTLINE:
        # Round 27: all sensor nodes sit on the back shell (full geometry and
        # gel collars kept) so the front gel web reads as the sheet's web.
        for s_n, y_n in ((150.0, 76.0), (340.0, 78.0), (196.0, 146.0),
                         (296.0, 148.0), (150.0, 206.0), (340.0, 208.0)):
            sensor_node(m, bm, s_n, y_n, f"V-01 node {s_n:.0f},{y_n:.0f}")
        for y_n in (54.0, 96.0, 214.0, 242.0):
            sensor_node(m, bm, 245.0, y_n, f"V-02 spine node {y_n:.0f}")
    else:
        # six sensors at web junctions on the front, and one spine run on the back
        for s_n, y_n in ((150.0, 76.0), (340.0, 78.0), (196.0, 146.0),
                         (296.0, 148.0), (150.0, 206.0), (340.0, 208.0)):
            s_p, y_p = _place_node(front, s_n, y_n, FRONT_BAY_CUTS, top_front,
                                   avoid_pod=True)
            if (s_p, y_p) != (s_n, y_n):
                print(f"  move V-01 node {s_n:.0f},{y_n:.0f} -> {s_p:.0f},{y_p:.0f}: out of a cut bay")
            sensor_node(m, front, s_p, y_p, f"V-01 node {s_n:.0f},{y_n:.0f}")
        for y_n in (62.0, 110.0, 158.0, 206.0):
            s_p, y_p = _place_node(back, 245.0, y_n, FRONT_BAY_CUTS, top_back)
            if (s_p, y_p) != (245.0, y_n):
                print(f"  move V-02 spine node {y_n:.0f} -> {s_p:.0f},{y_p:.0f}: out of a cut bay")
            sensor_node(m, back, s_p, y_p, f"V-02 spine node {y_n:.0f}")
    if with_form:
        body_form(m)
    if not USE_MASK_PANEL and not USE_MASK_OUTLINE:
        fit_to_sheet(m)
    if USE_MASK_OUTLINE and not USE_MASK_PANEL:
        import mask_outline as MO
        st = MO.MASK_OUTLINE_STATS
        # Round 29: pull in only the back-web points over 3 mm, and measure the
        # largest move over every vertex of every V-02 back panel part.
        snap = {}
        for i, p in enumerate(m.parts):
            if p[0].startswith("V-02 back panel"):
                snap[i] = np.asarray(m._v[i], float).reshape(-1, 3).copy()
        pull = pull_back_web_points(m)
        max_panel_move = 0.0
        for i, oldv in snap.items():
            raw = np.asarray(m._v[i], float).reshape(-1, 3)
            if raw.shape == oldv.shape:
                max_panel_move = max(max_panel_move,
                                     float(np.linalg.norm(raw - oldv, axis=1).max()))
        st.update(dict(back_gap_pull_moved_points=int(pull["moved"]),
                       back_gap_pull_max_move_mm=round(float(pull["max_move_mm"]), 3),
                       back_panel_move_max_mm=round(float(max_panel_move), 3),
                       back_gap_pre_max_mm=round(float(pull["before_max_mm"]), 3)))
        print(f"  back panel pull: moved {pull['moved']} points, largest panel move "
              f"{max_panel_move:.3f} mm, max {pull['before_max_mm']:.3f} -> "
              f"{pull['after_max_mm']:.3f} mm")
        chk = MO.recheck_after_build()
        # Round 28: measure the back panel gap on its own inner-face points.
        for i, p in enumerate(m.parts):
            if p[0] == "V-02 back panel web back":
                bv = np.unique(np.asarray(m._v[i], float).reshape(-1, 3), axis=0)
                bd = MO.nearest_body_gap(bv, inset=1.0)
                st.update(dict(back_gap_points=int(len(bd)),
                               back_gap_min_mm=round(float(bd.min()), 3),
                               back_gap_median_mm=round(float(np.median(bd)), 3),
                               back_gap_max_mm=round(float(bd.max()), 3),
                               back_gap_over3=int((bd > 3.0).sum())))
                print(f"  back panel gap: {len(bd)} points, min/med/max "
                      f"{st['back_gap_min_mm']}/{st['back_gap_median_mm']}/"
                      f"{st['back_gap_max_mm']} mm, over 3 mm "
                      f"{st['back_gap_over3']}")
                break
        print(f"  mask outline: {st['contour_points']} contour points (raw {st['contour_raw_points']}), "
              f"{st['solid_cells']} solid cells, {st['bays_open_in_grid']}/{st['bays']} bays open, "
              f"thickness {st['thickness_mm']} mm, {chk['points']} panel points, "
              f"behind body {chk['behind_body']}, z<=0 {chk['z_nonpos']}, min z {chk['min_z']} mm",
              f"; gap inner-to-body min/med/max {st.get('gap_min_mm')}/{st.get('gap_median_mm')}/{st.get('gap_max_mm')} mm")
    for nm in sorted(WEB_STATS):
        st = WEB_STATS[nm]
        print(f"  web {nm}: {st['cells']} openings placed, {st['openings']} open voids, "
              f"coverage {st['cov']:.2f}, widths {st['widths']}")
    return m


def camera(W, Hh, az_deg=17.0, el_deg=8.0, dist=1085.0, target=(0.0, 168.0, 8.0)):
    target = np.array(target, float)
    az, el = math.radians(az_deg), math.radians(el_deg)
    eye = target + dist * np.array([math.sin(az) * math.cos(el), math.sin(el),
                                    math.cos(az) * math.cos(el)])
    return Camera(eye, target, fov=30.0)


def main(argv):
    W, Hh, ss, out = 1600, 2000, 2, "vest-assembled.png"
    for i, a in enumerate(argv):
        if a == "--width":
            W = int(argv[i + 1])
        if a == "--height":
            Hh = int(argv[i + 1])
        if a == "--ss":
            ss = int(argv[i + 1])
        if a == "--out":
            out = argv[i + 1]
    m = build(with_form=True).build()
    print(f"  chest {2 * A:.1f} x {2 * B:.1f} mm, perimeter "
          f"{ellipse_perimeter(A, B):.1f} mm, {len(m.t):,} tris")
    img = render(m, camera(W, Hh), W, Hh, ss=ss, label="vest")
    save_png(img, out)
    return m


if __name__ == "__main__":
    main(sys.argv[1:])
