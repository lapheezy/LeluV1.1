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

import math
import sys

import numpy as np

import vest_web as VW
from lelu_geometry import box, cylinder, fan_normal, ribbon as geom_ribbon, torus, tube_along
from lelu_render import MAT, Camera, Mesh, render, save_png

CIRC = 980.0        # d-v-101 chest circumference, spec (proposed in H1.38)
LEN = 330.0         # d-v-102 centre-front length, spec; the crop lands above the navel
SEAM_H = 250.0      # d-v-103 side seam height, spec
NECK_W = 170.0      # d-v-106 neckline width, spec
NODE_D = 14.0       # node body, estimated: about one fifth of the core pod width
NODE_PROUD = 2.4    # proposed
POD_W, POD_H, POD_D = 46.0, 84.0, 13.0   # core pod, estimated from the sheet
WEB_T = VW.WEB_T    # strand thickness at the crown, estimated
ARM_DEPTH = 200.0   # armhole floor at the seam, estimated from the sleeveless cut
PANEL_W = 538.0     # finished 490 + one 48 mm side-seam lap, derived
SEAM_W = 48.0       # d-v-seam-width, computed
SHOULDER_Y = 268.0  # d-v-144, spec
SHOULDER_D0 = 95.0
SHOULDER_D1 = 160.0

# The hem: a lobe list per panel. Depth and width are estimated from the sheet,
# which shows thick drips, longest at centre front, each about a palm wide.
# B2: twelve thin fingers across the front, longest about 90 mm at centre front,
# not five fat lobes. Widths are half-widths, estimated from the sheet.
DRIPS_FRONT = [(245.0, 40.0, 52.0), (205.0, 30.0, 38.0), (285.0, 30.0, 40.0),
               (168.0, 26.0, 30.0), (322.0, 26.0, 32.0), (132.0, 24.0, 26.0),
               (358.0, 24.0, 26.0), (100.0, 22.0, 20.0), (390.0, 22.0, 22.0),
               (70.0, 20.0, 16.0), (420.0, 20.0, 17.0), (52.0, 18.0, 12.0),
               (438.0, 18.0, 13.0)]
DRIPS_BACK = [(245.0, 34.0, 34.0), (198.0, 26.0, 24.0), (292.0, 26.0, 26.0),
              (155.0, 22.0, 18.0), (335.0, 22.0, 20.0), (115.0, 20.0, 14.0),
              (375.0, 20.0, 15.0)]

# Hardware pads under the gel. The dock and the six front nodes need a solid
# place to seat, so the gel rises over them: (s, y, spread mm, extra half
# thickness mm). Without these the sheet is the same 3 mm everywhere and a pod
# sits on a membrane, which is the plastic look again.
BOSSES = [(245.0, 165.0, 34.0, 1.90),
          (150.0, 76.0, 19.0, 1.45), (340.0, 78.0, 19.0, 1.45),
          (196.0, 146.0, 19.0, 1.45), (296.0, 148.0, 19.0, 1.45),
          (150.0, 206.0, 19.0, 1.45), (340.0, 208.0, 19.0, 1.45)]

WEB_STATS = {}
RIM_STATS = {}   # one entry per panel: how many beads were swept and how
RIM_LOOPS = {}   # the (s, y) ring centres of every bead, for the chord test
RIM_CELLS = {}   # the layout cell behind each bead, so the test can densify it


def ellipse_perimeter(a, b):
    return math.pi * (3 * (a + b) - math.sqrt((3 * a + b) * (a + 3 * b)))


# ---------------------------------------------------------------------------
# The torso section. One ellipse became a measured body.
#
# Chest circumference is d-v-101 (980 mm). Width and depth now come from that
# circumference and a real chest depth, not from the proposed 0.5 ratio: an
# ellipse of 980 mm with a 175 mm half width has a 135 mm half depth, so the
# chest is 350 x 270 mm. The waist and hip rows are the standard M block (840
# and 1000 mm). The lumbar inset is the concave small of the back, 16 mm deep at
# y = 120 mm. Every value below is in millimetres, with the y of the garment's
# own frame.
#
# basis: circumference d-v-101 spec; waist, hip and shoulder are the M block in
# the same document; the lumbar inset and the sternum bulge are proposed here
# and named as such, because no H1.38 row measures a back.
# ---------------------------------------------------------------------------

A, B = 175.0, 135.0        # chest half width and half depth (circumference 980)
_ROUND = 2.25              # superellipse exponent: flat chest and back, round sides

SECTION = [
    # y,     half width, half depth, lumbar inset, sternum bulge
    (-90.0,  182.0, 133.0,  0.0,  0.0),   # hip, 1000 mm block
    (-10.0,  173.0, 128.0,  2.0,  0.0),
    ( 60.0,  160.0, 114.0,  9.0, -1.0),
    (120.0,  142.0,  99.0, 16.0, -4.0),   # waist: 284 mm wide, 198 deep (was 304 x 230)
    (170.0,  164.0, 124.0,  9.0,  2.0),
    (205.0,  175.0, 135.0,  3.0,  6.0),   # chest, d-v-101
    (245.0,  202.0, 132.0,  0.0,  3.0),
    (262.0,  200.0, 126.0,  0.0,  0.0),   # shoulder crown, 400 mm across
    (278.0,  150.0, 108.0,  0.0,  0.0),   # trapezius slope
    (294.0,  110.0,  84.0,  0.0,  0.0),   # neck root
    (306.0,   86.0,  66.0,  0.0,  0.0),
]
_KW = [(r[0], r[1]) for r in SECTION]
_KD = [(r[0], r[2]) for r in SECTION]
_KB = [(r[0], r[3]) for r in SECTION]
_KF = [(r[0], r[4]) for r in SECTION]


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


def section(y):
    """(half width, half depth, lumbar inset, sternum bulge) at a height."""
    y = np.asarray(y, float)
    return _curve(y, _KW), _curve(y, _KD), _curve(y, _KB), _curve(y, _KF)


def _super(v):
    """Superellipse warp: a flatter face and back than a circle, round sides."""
    return np.sign(v) * np.abs(v) ** (2.0 / _ROUND)


def point_at(th, y, off=0.0, base=0.0):
    """One point of the body, on the section at height y.

    `off` is the gel's own offset from the skin; `base` is the vest's 1 mm
    stand-off from the body frame. Front (cos > 0) gets the sternum bulge, the
    back (cos < 0) gets the lumbar inset, which is what makes the back concave
    instead of round.
    """
    th = np.asarray(th, float)
    hw, hd, back, front = section(y)
    c, s = np.cos(th), np.sin(th)
    r = off + base
    x = (hw + r) * _super(s)
    z = ((hd + r) * _super(c)
         + front * np.clip(c, 0.0, 1.0)
         + back * np.clip(-c, 0.0, 1.0))
    return np.stack([x, np.broadcast_to(y, np.shape(th)), z], -1)


_TH = np.linspace(-math.pi, math.pi, 8001)
_P = point_at(_TH, 205.0)
_CUM = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(_P, axis=0), axis=1))])
_U = _CUM - _CUM[len(_TH) // 2]


def shape(y):
    """Section multipliers (width, depth) at a height, chest = (1, 1)."""
    hw, hd, _, _ = section(y)
    return hw / A, hd / B


class Surface:
    def __init__(self, u0, base=0.0):
        self.u0 = u0
        self.base = base

    def theta(self, s):
        u = self.u0 + (np.asarray(s, float) - SEAM_W)
        u = (u + CIRC / 2) % CIRC - CIRC / 2
        return np.interp(u, _U, _TH)

    def point(self, s, y, off=0.0):
        return point_at(self.theta(s), y, off, self.base)

    def normal(self, s, y=None):
        """Outward normal, from the real section's partial derivatives."""
        s = np.asarray(s, float)
        th = self.theta(s)
        yy = 205.0 if y is None else np.asarray(y, float)
        P0 = point_at(th, yy, 0.0, self.base)
        Ps = point_at(self.theta(s + 0.7), yy, 0.0, self.base) - P0
        Py = point_at(th, yy + 0.7, 0.0, self.base) - P0
        n = np.cross(Ps, Py)
        radial = np.stack([P0[..., 0], np.zeros_like(P0[..., 0]), P0[..., 2]], -1)
        flip = (n * radial).sum(-1) < 0
        n = n * np.where(flip[..., None], -1.0, 1.0)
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

def web_panel(mesh, surf, topf, name, seed, per_row, lobes, skip=None, scale=1.0,
              rs=(34.0, 58.0), ry=(0.40, 0.66), gap=10.0, ni=320, nj=120,
              tilt=(1.05, 2.05), elong=(0.26, 0.40)):
    """One panel of gel: the material between the seeded openings.

    The grid is body-fitted: each column runs from its own hem height (drips
    included) to its own top edge (armhole and neck scoop included). Coverage
    comes from vest_web; thickness is WEB_T at a strand crown, thickened along
    three vertical flow runs, and zero at an opening rim.
    """
    s0, s1 = SEAM_W - 8.0, PANEL_W + 8.0
    cells = VW.layout(seed, s0 + 6.0, s1 - 6.0, 40.0, 220.0, per_row,
                      skip=skip, scale=scale, rs=rs, ry=ry, min_gap=gap,
                      tilt=tilt, elong=elong)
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
    cov = np.clip(cov, 0.0, 1.0)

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
    CUT = 0.55   # B2: the sheet is cut 1.3 mm inside the contour, so the bead
    # covers its edge completely; at 0.35 the cell corners stuck out past the
    # bead and printed a torn lip inside some holes.
    # B2: round section. Half the thickness rises from 1.55 mm on a rim to the
    # 3.5 mm crown about 6 mm inside the strand, so a ribbon's cross-section is
    # a dome with a fillet into the bead, not a slab with a cut edge.
    # The clamp is gone. Half the thickness now runs from 0.32 mm on an opening
    # rim to 2.6 mm on a strand crown (0.6 mm to 5.2 mm through), and it rises
    # again over every piece of hardware: the dock and the six nodes carry a pad
    # 8.4 mm through. Thin near a hole, thick under a pod, is what a poured gel
    # does; a constant 3.5 mm sheet is what plastic does.
    clear = VW.clearance(Sg, Y, cells)
    # The rim floor is 0.85 mm half, not 0.32: a 0.6 mm wedge at the cut contour
    # put the front and back faces inside each other's normal and printed a comb
    # of pale slivers inside every hole. 1.7 mm still reads as a thin, near clear
    # rim beside the 5.2 mm crown, and it stays a surface.
    web = 0.85 + 1.75 * np.tanh(np.clip(clear, 0.0, 90.0) / 3.0)
    boss = np.zeros_like(Sg)
    for bs, by_, bw, amp in BOSSES:
        boss = boss + amp * np.exp(-(((Sg - bs) / bw) ** 2
                                     + ((Y - by_) / (bw * 1.20)) ** 2))
    thick = web * (1.0 + 0.30 * np.clip(flow, 0.0, 1.0)) + boss
    thick = np.clip(thick, 0.85, 4.60)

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
    thick_q, thick_n, thin_q, thin_n = [], [], [], []
    q_bot, n_bot = [], []
    wall_q, wall_n = [], []
    CUT = 0.35
    thick_v, thick_nv, thin_v, thin_nv = [], [], [], []
    mid_v, mid_nv, deep_v, deep_nv = [], [], [], []
    back_v, back_nv = [], []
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
                tv, tnv = ((deep_v, deep_nv) if t > 4.6 else
                           (mid_v, mid_nv) if t > 3.0 else (thin_v, thin_nv))
                tv += [Pt[a], Pt[b], Pt[c2], Pt[a], Pt[c2], Pt[d]]
                tnv += [Nt[a], Nt[b], Nt[c2], Nt[a], Nt[c2], Nt[d]]
                back_v += [Pb[a], Pb[c2], Pb[b], Pb[a], Pb[d], Pb[c2]]
                back_nv += [-Nt[a], -Nt[c2], -Nt[b], -Nt[a], -Nt[d], -Nt[c2]]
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
                # part 2: the back face is NOT pulled toward the opening centre.
                # That 1.2 mm pull crossed the front face wherever the sheet is
                # thin and printed a fringe of pale slivers inside every hole;
                # with the rim at 1.7 mm through, it has nothing to gain.
                tmean = float(np.mean([np.linalg.norm(top[n] - bot[n])
                                       for n in range(len(top))]))
                # B2 three-tone gel: bright where thin, olive mid, near-black
                # olive where thick, as the sheet's colours are.
                tv, tnv = ((deep_v, deep_nv) if tmean > 4.6 else
                           (mid_v, mid_nv) if tmean > 3.0 else (thin_v, thin_nv))
                for n in range(1, len(top) - 1):
                    tv += [top[0], top[n], top[n + 1]]
                    tnv += [nrm[0], nrm[n], nrm[n + 1]]
                    back_v += [bot[0], bot[n + 1], bot[n]]
                    back_nv += [-nrm[0], -nrm[n + 1], -nrm[n]]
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
    # part 2: the bead is gone. With the sheet's rim now 1.7 mm thick, a 3.4 mm
    # tube on the same contour was a second surface inside the first, and alpha
    # blending showed it as a comb of pale slivers in every hole. The rim is a
    # fillet of the sheet itself; the loops are still measured for the record.
    B2_BEAD_R = 0.0
    B2_BEAD_UP = 0.0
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
        loops.append(loop)
        if B2_BEAD_R <= 0.0:
            continue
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
    RIM_LOOPS[name] = loops
    RIM_CELLS[name] = list(cells)
    RIM_STATS[name] = dict(beads=len(loops), radius=B2_BEAD_R,
                           rings=sum(len(l) for l in loops))

    def add_tris(name, V, N, mat):
        if not V:
            return
        V = np.array(V, float).reshape(-1, 3)
        N = np.array(N, float).reshape(-1, 3)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
        mesh.add_raw(name, V, N, np.arange(len(V)).reshape(-1, 3), mat)

    add_tris(name + " web thick", thick_v, thick_nv, MAT["gel_deep"])
    add_tris(name + " web thin", thin_v, thin_nv, MAT["gel_neon"])
    add_tris(name + " web mid", mid_v, mid_nv, MAT["gel_mid"])
    add_tris(name + " web deep", deep_v, deep_nv, MAT["gel_deep"])
    add_tris(name + " web back", back_v, back_nv, MAT["gel_deep"])
    add_tris(name + " web rim", bead_v, bead_n, MAT["gel_neon"])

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
    WEB_STATS[name] = dict(cells=len(cells), openings=len(ops),
                           cov=round(float(cov.mean()), 3),
                           widths=[round(o["w"]) for o in ops],
                           longs=[round(max(o["w"], o["h"])) for o in ops],
                           shorts=[round(min(o["w"], o["h"])) for o in ops],
                           areas=[round(o["area"]) for o in ops],
                           min_t=round(float(2.0 * thick[solid].min()), 3),
                           thick_mm=dict(lo=round(float(2.0 * thick.min()), 2),
                                         p10=round(float(np.percentile(2.0 * thick, 10)), 2),
                                         p50=round(float(np.percentile(2.0 * thick, 50)), 2),
                                         p95=round(float(np.percentile(2.0 * thick, 95)), 2),
                                         hi=round(float(2.0 * thick.max()), 2)))
    return cells


def panel(mesh, surf, topf, name, seed, per_row, lobes, skip=None, scale=1.0,
          rs=(34.0, 58.0), ry=(0.40, 0.66), gap=10.0,
          tilt=(1.05, 2.05), elong=(0.26, 0.40)):
    web_panel(mesh, surf, topf, name, seed, per_row, lobes, skip, scale, rs, ry,
              gap, tilt=tilt, elong=elong)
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
    return point_at(theta_of_u(u), y, off, 0.0)


def normal_at_u(u, y=None):
    return Surface(u0=0.0).normal(np.asarray(u, float), y)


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

def _frame_at(s_c, y_c):
    """Surface point, outward normal and a tangent pair at (s, y)."""
    off = WEB_T * 0.5
    p = np.array(point_u(np.array([s_c]), np.array([y_c]), off))[0]
    n = np.array(normal_at_u(np.array([s_c]), np.array([y_c])))[0]
    n = n / np.linalg.norm(n)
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


def sensor_node(mesh, surf, s_c, y_c, name):
    """The sheet's node: a black ring with a green lit centre.

    `s_c` is measured in the panel's own s (0 at the seam), so it is shifted by
    the surface's u0 before it is placed: an unshifted s put every node 245 mm
    to the right, on the seam.
    """
    p, n, right, up = _frame_at(surf.u0 + s_c, y_c)
    cylinder(mesh, f"{name} body", p + n * 0.6, p + n * 3.4, 10.5, MAT["pod_black"],
             seg=28, caps=True)
    torus(mesh, f"{name} ring", p + n * 4.2, right, up, 10.5, 10.5, 1.9,
          MAT["pod_black"], nu=28, nv=8)
    cylinder(mesh, f"{name} centre", p + n * 3.0, p + n * 4.6, 7.0,
             MAT["emblem_green"], seg=24, caps=True)


def pod(mesh, surf):
    """The sheet's centre core dock: a slim black lozenge, 18 x 65 mm, seated.

    B2: the old centre piece was a 42 x 60 ellipsoid standing 9 mm proud with a
    green rectangle on it. The sheet shows an 18 x 65 lozenge that follows the
    chest, with a small screen and a green pill light at its top.
    """
    s_c, y_c = 245.0, 165.0
    p, n, right, up = _frame_at(surf.u0 + s_c, y_c)
    axes = np.stack([right, up, n], 1)
    # seated: the body is centred 3 mm proud, so half of it is in the web
    ellipsoid(mesh, "V-20 dock", p + n * 3.0, 9.0, 32.5, 6.0, axes,
              MAT["pod_black"], nu=36, nv=20)
    box(mesh, "V-20 dock screen", p + n * 8.4 - up * 5.0, (10.0, 24.0, 0.9),
        MAT["glass_black"], axes=axes)
    box(mesh, "V-20 dock pill", p + n * 8.4 + up * 21.0, (7.0, 3.0, 0.9),
        MAT["emblem_green"], axes=axes)
    # two slim arms that disappear into the ribbon above the dock
    for sgn in (-1.0, 1.0):
        a = p + n * 1.0 + up * 26.0 + right * (sgn * 6.0)
        b = np.array(point_u(np.array([surf.u0 + s_c + sgn * 40.0]),
                             np.array([198.0]), 1.5))[0]
        strip(mesh, f"V-20 dock arm {'L' if sgn < 0 else 'R'}",
              np.array([a, 0.5 * (a + b), b]), np.array([n, n, n]),
              3.5, 2.0, MAT["pod_black"])


def square_buckle(mesh, name, c, right, up, n, w=42.0, h=32.0, bar=6.0):
    """A wide flat square side-release buckle: outer bars plus the latch tongue."""
    t = 4.2
    axes = np.stack([right, up, n], 1)
    box(mesh, name + " upper bar", c + up * (h / 2), (w, bar, t), MAT["pod_black"], axes=axes)
    box(mesh, name + " lower bar", c - up * (h / 2), (w, bar, t), MAT["pod_black"], axes=axes)
    box(mesh, name + " left bar", c - right * (w / 2), (bar, h, t), MAT["pod_black"], axes=axes)
    box(mesh, name + " right bar", c + right * (w / 2), (bar, h, t), MAT["pod_black"], axes=axes)
    box(mesh, name + " latch tongue", c - up * 2.0, (w - 4 * bar, 2.6, t * 0.7),
        MAT["pod_black"], axes=axes)
    for sgn in (-1.0, 1.0):
        box(mesh, name + " latch tab", c + right * (sgn * (w / 2 - bar * 1.6)) + up * 4.0,
            (4.0, 10.0, 2.2), MAT["pod_black"], axes=axes)



def webbing_belt(mesh, seam_u, name):
    """Black flat webbing down the seam with two square side-release buckles."""
    # The webbing stops 10 mm under the armhole floor (200 mm). At 236 mm it
    # stood 36 mm proud of the armhole at the seam and read as a side rail.
    ys = np.linspace(6.0, 190.0, 28)
    pts, nrms = [], []
    th = theta_of_u(np.array([seam_u]))[0]
    out = np.array([math.sin(th) / A, 0.0, math.cos(th) / B])
    out /= np.linalg.norm(out)
    for y in ys:
        q = np.array(point_u(np.array([seam_u]), np.array([y]), WEB_T * 0.5))[0]
        pts.append(q + out * 1.1)
        nrms.append(out)
    # B2: a swept rounded section was tried here and printed a dark crosshatch
    # where its far wall showed through the near one, so the band stays a strip.
    strip(mesh, name + " webbing", np.array(pts), np.array(nrms), 17.0, 0.8,
          MAT["webbing"])
    right = np.cross([0.0, 1.0, 0.0], out)
    right /= np.linalg.norm(right)
    for tag, y_b in ((" upper", 150.0), (" lower", 70.0)):
        c = np.array(point_u(np.array([seam_u]), np.array([y_b]), WEB_T * 0.5))[0]
        square_buckle(mesh, name + " buckle" + tag, c + out * 4.4, right,
                      np.array([0.0, 1.0, 0.0]), out)


def gel_strap(mesh, sf0, sf_dir, sb0, sb_dir, name, half_w=20.0):
    """A 40 mm gel ribbon over the shoulder, front edge to back edge.

    B2: the old band went up the chest and then arced 6 mm across a 200 mm gap,
    which stood off the body as a loop. This one climbs the front to its top
    edge, crosses the shoulder shelf on a 26 mm arc with its crown facing up,
    and comes down the back edge. It is the sheet's 40 mm strap.
    """
    s_f = sf0 + sf_dir * 120.0
    s_b = sb0 + sb_dir * 120.0
    u_f = -293.0 + s_f
    u_b = 197.0 + s_b
    u_b = ((u_b - u_f + 490.0) % 980.0) - 490.0 + u_f
    y_f = float(np.asarray(top_front(s_f)).reshape(-1)[0])
    y_b = float(np.asarray(top_back(s_b)).reshape(-1)[0])
    off = WEB_T * 0.5 + 1.2
    P = [np.array(point_u(np.array([u_f]), np.array([y]), off))[0]
         for y in np.linspace(y_f - 55.0, y_f, 7)]
    a = P[-1]
    b = np.array(point_u(np.array([u_b]), np.array([y_b]), off))[0]
    for t in np.linspace(0.08, 0.92, 9):
        q = a + (b - a) * t
        q[1] += 10.0 * math.sin(math.pi * t)
        P.append(q)
    P += [np.array(point_u(np.array([u_b]), np.array([y]), off))[0]
          for y in np.linspace(y_b, y_b - 55.0, 7)[1:]]
    P = np.array(P)
    N = np.stack([P[:, 0], np.zeros(len(P)), P[:, 2]], 1)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    N[6:16] = np.array([0.0, 1.0, 0.0])
    strip(mesh, name, P, N, half_w, 2.6, MAT["gel_neon"])


def body_form(mesh, inset=6.0):
    """A neutral grey torso. A display form, not a product part.

    Inset 5.5 mm (estimated): the inner face of the thickest strand is
    WEB_T * (1 + 0.55) / 2 = 5.4 mm under the surface, so the form touches the
    deepest strand and never pierces a thin one.
    """
    ys = np.linspace(-60.0, 300.0, 60)
    th = np.linspace(0, 2 * math.pi, 96)
    # The section itself now carries the shoulder, the waist and the hollow back,
    # so the form is the same surface as the garment, 6 mm inside it.
    rows = [point_at(th, y, -inset) for y in ys]
    P = np.array(rows)
    N = np.stack([P[:, :, 0], np.zeros_like(P[:, :, 1]), P[:, :, 2]], -1)
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    mesh.add_grid("display form (not a product part)", P, N, MAT["form_grey"])
    cylinder(mesh, "display form neck", (0.0, 286.0, 0.0), (0.0, 318.0, 0.0), 52.0,
             MAT["form_grey"], seg=48, caps=True, dome=24.0)
    fan_normal(mesh, "display form bottom", P[0], [0, -1, 0], MAT["form_grey"])


def build(with_form=False):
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
    panel(m, front, top_front, "V-01 front panel", VW.SEED, [4, 4, 4, 3],
          DRIPS_FRONT, skip=pod_skip, rs=(46.0, 64.0), gap=3.0,
          tilt=(0.15, 3.00), elong=(0.30, 0.55))
    # item 6: the rear carries the same web with larger openings. 58-78 mm radii
    # against the front's 30-56 mm, and a fourth drip so the hem runs on round
    # the back to the far seam.
    panel(m, back, top_back, "V-02 back panel", VW.SEED + 9, [4, 3, 3],
          DRIPS_BACK, rs=(54.0, 76.0), gap=3.0,
          tilt=(0.10, 3.05), elong=(0.30, 0.55))
    gel_strap(m, 48.0, 1.0, 538.0, -1.0, "V-01/V-02 shoulder strap A")
    gel_strap(m, 538.0, -1.0, 48.0, 1.0, "V-01/V-02 shoulder strap B")
    pod(m, front)
    webbing_belt(m, -245.0, "V-03 closure left")
    webbing_belt(m, 245.0, "V-04 closure right")
    # six sensors at web junctions on the front, and one spine run on the back
    for s_n, y_n in ((150.0, 76.0), (340.0, 78.0), (196.0, 146.0),
                     (296.0, 148.0), (150.0, 206.0), (340.0, 208.0)):
        sensor_node(m, front, s_n, y_n, f"V-01 node {s_n:.0f},{y_n:.0f}")
    for y_n in (62.0, 110.0, 158.0, 206.0):
        sensor_node(m, back, 245.0, y_n, f"V-02 spine node {y_n:.0f}")
    if with_form:
        body_form(m)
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
