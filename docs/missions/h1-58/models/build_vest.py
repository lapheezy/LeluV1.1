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
DEPTH_RATIO = 0.5   # proposed: no H1.38 row states chest depth
PANEL_W = 538.0     # finished 490 + one 48 mm side-seam lap, derived
SEAM_W = 48.0       # d-v-seam-width, computed
SHOULDER_Y = 268.0  # d-v-144, spec
SHOULDER_D0 = 95.0
SHOULDER_D1 = 160.0

# The hem: a lobe list per panel. Depth and width are estimated from the sheet,
# which shows thick drips, longest at centre front, each about a palm wide.
DRIPS_FRONT = [(245.0, 44.0, 66.0), (152.0, 41.0, 44.0), (338.0, 41.0, 46.0),
               (92.0, 32.0, 24.0), (400.0, 33.0, 26.0)]
DRIPS_BACK = [(245.0, 44.0, 30.0), (152.0, 38.0, 22.0), (348.0, 38.0, 24.0),
              (448.0, 30.0, 15.0)]

WEB_STATS = {}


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

def web_panel(mesh, surf, topf, name, seed, per_row, lobes, skip=None, scale=1.0,
              rs=(34.0, 58.0), ry=(0.40, 0.66), gap=10.0, ni=224, nj=84):
    """One panel of gel: the material between the seeded openings.

    The grid is body-fitted: each column runs from its own hem height (drips
    included) to its own top edge (armhole and neck scoop included). Coverage
    comes from vest_web; thickness is WEB_T at a strand crown, thickened along
    three vertical flow runs, and zero at an opening rim.
    """
    s0, s1 = SEAM_W - 8.0, PANEL_W + 8.0
    cells = VW.layout(seed, s0 + 6.0, s1 - 6.0, 26.0, 236.0, per_row,
                      skip=skip, scale=scale, rs=rs, ry=ry, min_gap=gap)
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
    CUT = 0.35
    taper = np.clip((cov - CUT) / 0.06, 0.0, 1.0)
    thick = WEB_T * cov * (1.0 + 0.55 * np.clip(flow, 0.0, 1.0)) * 0.5 * taper
    thick = np.maximum(thick, 0.75)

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
                tv, tnv = thin_v, thin_nv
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
                # Item 3: one gel material on the whole panel. A per-cell jade/
                # neon switch printed vertical bands and, near a rim, pale
                # teeth; thickness now reads through shading only.
                tv, tnv = thin_v, thin_nv
                for n in range(1, len(top) - 1):
                    tv += [top[0], top[n], top[n + 1]]
                    tnv += [nrm[0], nrm[n], nrm[n + 1]]
                    back_v += [bot[0], bot[n + 1], bot[n]]
                    back_nv += [-nrm[0], -nrm[n + 1], -nrm[n]]
                # the rim: a rounded bead, not a flat wall. Two strips meet on a
                # ridge set 0.5 mm outside the contour, so the edge reads as a
                # soft gel lip and no two faces are coplanar.
                cen = np.mean(top + bot, axis=0)
                m0 = 0.5 * (top[0] + bot[0])
                m1 = 0.5 * (top[-1] + bot[-1])
                d0 = m0 - cen
                d0 /= np.linalg.norm(d0) + 1e-12
                d1 = m1 - cen
                d1 /= np.linalg.norm(d1) + 1e-12
                m0 = m0 + 0.5 * d0
                m1 = m1 + 0.5 * d1
                dn = d0 + d1
                dn /= np.linalg.norm(dn) + 1e-12
                wall_q.append([top[0], top[-1], m1, m0])
                wall_n.append([dn, dn, dn, dn])
                wall_q.append([m0, m1, bot[-1], bot[0]])
                wall_n.append([dn, dn, dn, dn])
    def add_tris(name, V, N, mat):
        if not V:
            return
        V = np.array(V, float).reshape(-1, 3)
        N = np.array(N, float).reshape(-1, 3)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
        mesh.add_raw(name, V, N, np.arange(len(V)).reshape(-1, 3), mat)

    add_tris(name + " web thick", thick_v, thick_nv, MAT["gel_jade"])
    add_tris(name + " web thin", thin_v, thin_nv, MAT["gel_neon"])
    add_tris(name + " web back", back_v, back_nv, MAT["gel_jade"])
    if wall_q:
        mesh.add_quads(name + " web rim", np.array(wall_q), np.array(wall_n),
                       MAT["gel_jade"])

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
                           areas=[round(o["area"]) for o in ops],
                           min_t=round(float(2.0 * thick[solid].min()), 3))
    return cells


def panel(mesh, surf, topf, name, seed, per_row, lobes, skip=None, scale=1.0,
          rs=(34.0, 58.0), ry=(0.40, 0.66), gap=10.0):
    web_panel(mesh, surf, topf, name, seed, per_row, lobes, skip, scale, rs, ry, gap)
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
    """Black oval core pod at centre front on a two-arm bracket, green emblem."""
    s_c, y_c = 245.0, 165.0
    p, n, right, up = _frame_at(surf.u0 + s_c, y_c)
    axes = np.stack([right, up, n], 1)
    # two arms from the pod's top corners down to the web
    for sgn in (-1.0, 1.0):
        a = p + n * 2.0 + up * 24.0 + right * (sgn * 12.0)
        b = np.array(point_u(np.array([s_c + sgn * 50.0]), np.array([150.0]), 2.0))[0]
        strip(mesh, f"V-20 bracket arm {'L' if sgn < 0 else 'R'}",
              np.array([a, 0.5 * (a + b) + n * 3.0, b]),
              np.array([n, n, n]), 5.0, 2.2, MAT["pod_black"])
    ellipsoid(mesh, "V-20 pod", p + n * 9.0, 21.0, 30.0, 8.0, axes, MAT["pod_black"])
    # a recessed flat seat, then one small green emblem on it. The seat is wide
    # enough to swallow the emblem and low enough not to cut an arc across the
    # pod's face: at 12.5 mm and 16.6 mm proud the first version printed a dark
    # crescent under the emissive, and a second dot made the emblem a plus.
    cylinder(mesh, "V-20 pod face", p + n * 9.5, p + n * 16.9, 15.0, MAT["pod_black"],
             seg=32, caps=True)
    box(mesh, "V-20 emblem", p + n * 17.1, (13.0, 6.0, 1.4), MAT["emblem_green"],
        axes=axes)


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
    strip(mesh, name + " webbing", np.array(pts), np.array(nrms), 17.0, 0.8,
          MAT["webbing"])
    right = np.cross([0.0, 1.0, 0.0], out)
    right /= np.linalg.norm(right)
    for tag, y_b in ((" upper", 150.0), (" lower", 70.0)):
        c = np.array(point_u(np.array([seam_u]), np.array([y_b]), WEB_T * 0.5))[0]
        square_buckle(mesh, name + " buckle" + tag, c + out * 4.4, right,
                      np.array([0.0, 1.0, 0.0]), out)


def gel_strap(mesh, sf0, sf_dir, sb0, sb_dir, name):
    """Narrow gel strap over the shoulder, meeting the front in a Y."""
    u_c = -118.0 if sf_dir > 0 else 118.0
    d = np.linspace(-8.0, 8.0, 5)
    drop = 90.0
    rows, Nall = [], []
    s_f = sf0 + sf_dir * 120.0
    s_b = sb0 + sb_dir * 120.0
    for du in d:
        u_f = -293.0 + s_f + du
        u_b = 197.0 + s_b + du
        u_b = ((u_b - u_f + 490.0) % 980.0) - 490.0 + u_f
        y_f = float(np.asarray(top_front(s_f)).reshape(-1)[0])
        y_b = float(np.asarray(top_back(s_b)).reshape(-1)[0])
        ys_f = np.linspace(y_f - drop, y_f, 12)
        ys_b = np.linspace(y_b - drop, y_b, 12)
        P_f = np.array([point_u(u_f, y, WEB_T * 0.5 + 1.4) for y in ys_f])
        P_b = np.array([point_u(u_b, y, WEB_T * 0.5 + 1.4) for y in ys_b])
        a, b = P_f[-1], P_b[-1]
        tt = np.linspace(0.0, 1.0, 12)[1:-1]
        P_m = np.array([a + (b - a) * t + np.array([0.0, 6.0 * math.sin(math.pi * t), 0.0])
                        for t in tt])
        rows.append(np.vstack([P_f, P_m, P_b[::-1]]))
        th = theta_of_u(np.array([u_f, u_b]))
        Nr = np.stack([np.sin(th) / A, np.zeros_like(th), np.cos(th) / B], -1)
        Nr /= np.linalg.norm(Nr, axis=-1, keepdims=True) + 1e-12
        Nall.append(np.vstack([np.repeat(Nr[:1], 12, 0), np.repeat([[0.0, 1.0, 0.0]], 10, 0),
                               np.repeat(Nr[1:], 12, 0)]))
    band(mesh, name, np.array(rows), np.array(Nall), 1.9, MAT["gel_neon"])
    # the Y: two arms from the strap's lower end out to the web
    u_end = -293.0 + s_f
    p_end = np.array(point_u(np.array([u_end]), np.array([float(np.asarray(
        top_front(s_f)).reshape(-1)[0]) - drop]), WEB_T * 0.5 + 2.0))[0]
    for sgn in (-1.0, 1.0):
        q = np.array(point_u(np.array([u_end + sgn * 46.0]),
                             np.array([float(np.asarray(top_front(s_f)).reshape(-1)[0]) - drop - 34.0]),
                             WEB_T * 0.5 + 2.0))[0]
        mid = 0.5 * (p_end + q) + np.array([0.0, 4.0, 0.0])
        nn = np.array([normal_at_u(np.array([u_c + sgn * 20.0]),
                                   np.array([120.0]))[0]] * 3)
        strip(mesh, name + f" Y arm {'L' if sgn < 0 else 'R'}",
              np.array([p_end, mid, q]), nn, 5.0, 1.9, MAT["gel_neon"])


def body_form(mesh, inset=5.5):
    """A neutral grey torso. A display form, not a product part.

    Inset 5.5 mm (estimated): the inner face of the thickest strand is
    WEB_T * (1 + 0.55) / 2 = 5.4 mm under the surface, so the form touches the
    deepest strand and never pierces a thin one.
    """
    ys = np.linspace(-60.0, 300.0, 60)
    th = np.linspace(0, 2 * math.pi, 96)
    rows = []
    for y in ys:
        kx, kz = shape(y)
        # The shoulder shelf is at SHOULDER_Y (268, H1.38 d-v-144), so the crown
        # of the garment sits on the form instead of 68 mm under it.
        k = 1.0 - 0.52 * smooth((y - 252.0) / 46.0)
        kx, kz = kx * k, kz * k
        if y < 0:
            f = 1.0 - 0.28 * smooth((-y) / 60.0)
            kx, kz = kx * f, kz * f
        rows.append(np.stack([(A * kx - inset) * np.sin(th), np.full_like(th, y),
                              (B * kz - inset) * np.cos(th)], -1))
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
    panel(m, front, top_front, "V-01 front panel", VW.SEED, [5, 4, 4],
          DRIPS_FRONT, skip=pod_skip, rs=(30.0, 56.0), ry=(0.38, 0.62))
    # item 6: the rear carries the same web with larger openings. 58-78 mm radii
    # against the front's 30-56 mm, and a fourth drip so the hem runs on round
    # the back to the far seam.
    panel(m, back, top_back, "V-02 back panel", VW.SEED + 9, [3, 3],
          DRIPS_BACK, rs=(58.0, 80.0), ry=(0.46, 0.64), gap=15.0)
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
