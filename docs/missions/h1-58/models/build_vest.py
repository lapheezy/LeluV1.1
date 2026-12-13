"""H1.58 LÉLU Slime Vest: assembled model, from docs/missions/h1-38.

Every dimension names its row in SLIME-VEST-SPEC.md:
  d-v-101 chest circumference 980 mm     proposed
  d-v-102 centre-front length 330 mm     proposed
  d-v-103 side seam height 250 mm        proposed
  d-v-104 shoulder strap width 55 mm     proposed
  d-v-105 armhole depth 240 mm           proposed  (conflict, see PROGRESS.md)
  d-v-106 neckline width 170 mm          proposed
  d-v-107 strand width 16 mm             proposed
  d-v-109 gel skin thickness 3.5 mm      proposed
  d-v-111 node diameter 34 mm            proposed
  d-v-112 node height 11 mm, proud 4     proposed
  d-v-113 node pitch, front 92 mm        proposed
  d-v-114/5/6 core module 25 x 45 x 14   proposed
  d-v-118/119 buckle 38 mm, webbing 20   proposed
  d-v-123/4 electrode dome 9 mm, 0.8 out proposed
  d-v-136/137 webbing 1.4, slot 1.8      proposed
  d-v-138 lap 12 mm                      derived
  d-v-139/140 segment 281 x 177 mm       derived
  d-v-seam-width side seam 48 mm         computed
  panel 538 x 330 mm, four segments      derived (2 x 2 grid)

The gel is a skin with holes (phase 5 decision 2), not a lattice: one continuous
cast sheet per panel, 3.5 mm thick, perforated with 22 mm holes on a 46 mm pitch,
and the 16 mm strands are raised ribs on its surface. The four cast segments with
their lapped steps are gone.

Run:  python3 build_vest.py --width 1600 --height 2000
"""

import math
import sys

import numpy as np

from lelu_geometry import box, cylinder, fan_normal, torus, tube_along
from lelu_geometry import ribbon as geom_ribbon
from lelu_render import MAT, Camera, Mesh, render, save_png

CIRC = 980.0        # d-v-101
LEN = 330.0         # d-v-102
SEAM_H = 250.0      # d-v-103
STRAP_W = 55.0      # d-v-104
NECK_W = 170.0      # d-v-106
STRAND = 16.0       # d-v-107
GEL_T = 3.5         # d-v-109
NODE_D = 34.0       # d-v-111
NODE_H = 11.0       # d-v-112
NODE_PROUD = 4.0    # d-v-112
NODE_PITCH = 92.0   # d-v-113
CORE = (25.0, 45.0, 14.0)   # d-v-114/115/116
BUCKLE_W = 38.0     # d-v-118
WEBBING_W = 20.0    # d-v-119
WEBBING_T = 1.4     # d-v-136
DOME_D = 9.0        # d-v-123
DOME_OUT = 0.8      # d-v-124
PANEL_W = 538.0     # finished 490 + one 48 mm side-seam lap
PANEL_H = 330.0
SEAM_W = 48.0       # d-v-seam-width
SEG_W, SEG_H, LAP = 281.0, 177.0, 12.0   # d-v-139, d-v-140, d-v-138
DEPTH_RATIO = 0.5   # proposed: no chest depth row exists
HALF = STRAND / 2
PERF_D = 22.0       # d-v-141 perforation diameter, decided in phase 5
PERF_PITCH = 46.0   # d-v-142 perforation pitch, decided in phase 5 (21% open)
HOLE_COUNTS = {}    # phase 7: perforations placed per panel, printed by build()
PATCH_COUNTS = {}   # phase 7: patches that skipped the hole test, per panel
RIB_H = 1.6         # d-v-143 raised rib height, decided in phase 5
RIB_BURY = 0.45     # phase 11c: the rib's edges start this far under the skin
SHOULDER_Y = 268.0  # d-v-144 gel top edge at the shoulder: the strap covers
#                     300..326 over the shoulder gap, so the strap is visible
SHOULDER_D0 = 95.0  # shoulder starts 95 mm in from the side seam
SHOULDER_D1 = 160.0  # and ends 160 mm in, where the neckline scoop starts

# strand centres: five verticals on the 92 mm pitch, four horizontals
STRANDS_S = [61.0, 153.0, 245.0, 337.0, 429.0]
STRANDS_Y = [30.0, 90.0, 165.0, 240.0]

# phase 11: the two shoulder straps sit 145 mm from each seam, so their 40 mm
# bands clear the 18.1 mm node bezel at s 153/337 by 2 mm. A horizontal rib that
# runs under a strap is cut there: at 3.2 mm the strap's inner face is below the
# 3.35 mm rib crown, so an uncut rib printed through the webbing as a light step.
STRAP_RUN = 145.0
STRAP_GAPS = ((172.0, 214.0), (372.0, 414.0))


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


# Phase 11, proposed: the torso was one ellipse extruded from hem to shoulder,
# so every view read as a barrel. The section keeps the 980 mm chest row and
# changes with height instead: 10 % narrower and 14 % shallower at the waist,
# an A-line to the hem, and the lower 30 mm rolls 4 % under so the rim is a
# soft hem and not a drum edge. No H1.38 row states a waist or a hem roll.
KNOTS_W = [(-40.0, 0.930), (-6.0, 0.930), (26.0, 0.968), (120.0, 0.900),
           (215.0, 1.000), (250.0, 1.000)]
KNOTS_D = [(-40.0, 0.905), (-6.0, 0.905), (26.0, 0.952), (120.0, 0.860),
           (215.0, 1.000), (250.0, 1.000)]


def taper(y):
    """Shoulder taper above the 250 mm seam (proposed; no H1.38 row states it)."""
    y = np.asarray(y, float)
    return 1.0 - 0.22 * smooth((y - SEAM_H) / 80.0)


def shape(y):
    """Section multipliers (width, depth) at a height, chest = (1, 1)."""
    k = taper(y)
    return _curve(y, KNOTS_W) * k, _curve(y, KNOTS_D) * k


class Surface:
    def __init__(self, u0, base=0.0):
        # phase 11b: `base` sinks a whole panel under its neighbour. The two
        # panels both ran at one radius, so their 12 mm laps were two sheets in
        # the same place: one panel now sits 1 mm lower, the lap passes under
        # the outer skin, and the seam is one surface and not two plates.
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


def strip(mesh, name, pts, nrms, half_w, half_t, mat):
    """A moulded strip on the torso surface: width across the path, thickness out."""
    pts = np.asarray(pts, float)
    nrms = np.asarray(nrms, float)
    t = np.gradient(pts, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    m = np.cross(nrms, t)
    m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-12
    geom_ribbon(mesh, name, pts, m, half_w, nrms, half_t, mat)


def seam_distance(s):
    s = np.asarray(s, float)
    return np.clip(np.minimum(s - SEAM_W, PANEL_W - s), 0.0, None)


def top_edge(s, neck_y, span=110.0):
    """One smooth shoulder: up from the seam, then a long single neckline scoop.

    Phase 5: the old edge climbed 80 mm in 45 mm, stayed flat for 55 mm and then
    fell 62 mm in 50 mm, which made two pointed horns. Rising to 326 mm over
    70 mm and scooping to the neck over 170 mm removes the points.
    """
    d = seam_distance(s)
    y = np.empty_like(d)
    m = d < SHOULDER_D0
    y[m] = SEAM_H + 6.0 + (SHOULDER_Y - SEAM_H - 6.0) * smooth(d[m] / SHOULDER_D0)
    m = (d >= SHOULDER_D0) & (d < SHOULDER_D1)
    y[m] = SHOULDER_Y
    m = d >= SHOULDER_D1
    y[m] = SHOULDER_Y - (SHOULDER_Y - neck_y) * smooth((d[m] - SHOULDER_D1) / span)
    return y


def top_front(s):
    # phase 11: the front neckline fell 2 mm over 85 mm, so the front read as a
    # flat drum top with no shoulder line. It scoops 34 mm below the 268 mm
    # crowns now, over the 170 mm neckline width the spec row d-v-106 states
    # (85 mm either side of the front centre at s = 293).
    return top_edge(s, 234.0, span=38.0)


def top_back(s):
    # phase 8: a real neckline scoop. The 292 clamp that phase 6 left made a
    # centre point on the back neck, and it read as a peak in the rear, the
    # three-quarter and the 1:1 views. The edge now falls to 258 mm at the
    # centre, 10 mm below the 268 mm shoulder crowns, so the back neck is a
    # curve from seam to seam and never rises between the shoulders.
    # a 70 mm span, not 110: the back panel is 490 mm wide and the shoulder band
    # takes 160 mm of it each side, so a 110 mm span only reached 3 mm of drop at
    # the centre and the neck still read as flat.
    # phase 11: 22 mm deep over the same 170 mm width, so the shoulder line
    # slopes from the crown to the neck on both panels.
    return top_edge(s, 246.0, span=38.0)


# ---------------------------------------------------------------------------
# the gel net
# ---------------------------------------------------------------------------


def strand(mesh, name, surf, ss, yy, off, mat, half_t=None):
    """One gel rib as a ridge that grows out of the sheet (phase 11b).

    It was a 16 x 3.2 mm tube laid on the skin with closed ends. At every edge
    the tube met the sheet with a vertical tangent, so each rib drew a hard
    silhouette and a dark slot behind it, and the rib grid read as raised
    plates. The rib is a cosine arch now: full height at the crest, zero height
    and zero slope at both edges, and the last 5 samples at each end fade to
    nothing, so the ridge is one surface with the skin it sits on.
    """
    ht = RIB_H if half_t is None else half_t
    ss = np.asarray(ss, float)
    yy = np.asarray(yy, float)
    n = len(ss)
    t = np.gradient(np.stack([ss, yy], 1), axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    across = np.stack([t[:, 1], -t[:, 0]], 1)
    U = np.linspace(-1.0, 1.0, 17)
    edge = np.minimum(np.arange(n), np.arange(n)[::-1]) / 5.0
    fade = np.clip(edge, 0.0, 1.0)
    fade = fade * fade * (3.0 - 2.0 * fade)
    S = ss[:, None] + across[:, 0][:, None] * (HALF * U)[None, :]
    Y = yy[:, None] + across[:, 1][:, None] * (HALF * U)[None, :]
    # phase 11c: a tangent edge sits exactly ON the skin, so the rib's own
    # surface z-fought the sheet along both edges and drew as pale cloudy wisps.
    # The arch starts 0.45 mm under the skin now and crosses it, so the rib
    # emerges from the skin instead of lying on it.
    prof = np.cos(U * np.pi / 2.0) ** 1.5
    s_ = prof[None, :] * fade[:, None]
    h = ht * s_ - RIB_BURY * (1.0 - s_)
    nrm = surf.normal(S, Y)
    P = surf.point(S, Y, off) + h[..., None] * nrm
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    flip = (N * nrm).sum(2) < 0.0
    N[flip] *= -1.0
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    mesh.add_grid(name, P, N, mat)


def _patch_boundary(a, b, c, d, n=13):
    """Points around the rect (a..b, c..d), corners shared with neighbours.

    Phase 11: 10 points per edge, so this loop and a plain patch's 10 x 10 grid
    share every boundary vertex. The old 4-point edge left a T-junction at every
    patch border, and those T-junctions are the dark grid the close-up showed.
    Phase 11b: 12 per edge (48 points), so the hole rim can be a 48-gon while
    still sharing every boundary vertex with its neighbour.
    """
    t = np.linspace(0.0, 1.0, n)
    pts = [(a + (b - a) * u, c) for u in t[:-1]]
    pts += [(b, c + (d - c) * u) for u in t[:-1]]
    pts += [(b + (a - b) * u, d) for u in t[:-1]]
    pts += [(a, d + (c - d) * u) for u in t[:-1]]
    return np.array(pts, float)


def gel_sheet(mesh, surf, topf, s0, s1, y0, y1, off, name):
    """One continuous cast gel sheet per panel, with round 22 mm perforations.

    Phase 5 decision 2: the gel is a skin, not a lattice. The sheet is a lattice
    of patches, all sampled on the same 5-point boundary, so neighbours share
    every vertex and the sheet has no cracks. A patch that owns one perforation
    carries an annulus from its boundary to a 20-gon of the hole radius, with a
    closed wall; a patch without one is a 5 x 5 grid. Points above the panel's
    own top edge are clamped to it, and the binder covers that cut.
    """
    ns, ny = 12, 8
    se = np.linspace(s0 + 2.0, s1 - 2.0, ns + 1)
    ye = np.linspace(y0 + 2.0, y1 - 2.0, ny + 1)
    oo, io = off + GEL_T / 2, off - GEL_T / 2
    r = PERF_D / 2

    def lift(sa, ya, o):
        """Surface points at an offset, clamped under the panel's top edge."""
        sa = np.asarray(sa, float)
        ya = np.minimum(np.asarray(ya, float),
                        np.asarray(topf(sa), float).reshape(-1) - 2.0)
        return surf.point(sa, ya, o), ya

    qo, qi, qr = [], [], []
    no, ni, nw = [], [], []
    for i in range(ns):
        for j in range(ny):
            a, b, c, d = se[i], se[i + 1], ye[j], ye[j + 1]
            ms, my = (a + b) * 0.5, (c + d) * 0.5
            top_m = float(np.asarray(topf(np.array([ms])), float).reshape(-1)[0])
            if my - r > top_m - 4.0:
                continue                       # this patch is above the neckline
            PATCH_COUNTS[name] = PATCH_COUNTS.get(name, 0) + 1
            # phase 7: the hole must fit inside its own patch (2 mm of land) and
            # stay 4 mm under the panel's top edge. The old test measured against
            # the patch's top edge with a 10 mm margin, which no patch could pass:
            # the patch is 41.25 mm tall and the hole 22 mm, so it placed 0 holes
            # on BOTH panels (counted: front 0, back 0) and the sheet was solid.
            if (my - r > c + 2.0 and my + r < d - 2.0
                    and my + r < top_m - 12.0 and 0 < j < ny - 1):
                HOLE_COUNTS[name] = HOLE_COUNTS.get(name, 0) + 1
                # phase 11b: 48 boundary points (12 per edge) against a 48-gon
                # rim drawn at even angles, paired to the boundary by angle
                # rank so the annulus does not twist. The face ring carries the
                # surface normal only: the phase 11 face kept the rim's lip
                # normal on two of its four corners, and the smooth blend pulled
                # the skin down around every hole, so the panel read as foam.
                bd = _patch_boundary(a, b, c, d)
                outer_f, yb = lift(bd[:, 0], bd[:, 1], oo)
                outer_b, _ = lift(bd[:, 0], bd[:, 1], io)
                nf = surf.normal(bd[:, 0], yb)
                # phase 11c: the rim was drawn at even angles and paired to the
                # boundary by angle rank. On a square patch those two orders do
                # not agree, so a quad crossed the hole and showed as a hard dark
                # speck at its centre. The rim sits at each boundary point's own
                # angle again (48 points, 12 per edge), so every quad stays radial.
                ang = np.arctan2(bd[:, 1] - my, bd[:, 0] - ms)
                hs, hy = ms + r * np.cos(ang), my + r * np.sin(ang)
                in_f, _ = lift(hs, hy, oo)
                in_b, _ = lift(hs, hy, io)
                nin = surf.normal(hs, hy)
                # in-plane radial direction at every rim point, so the lip can
                # turn from the face into the hole wall
                ctr, _ = lift(np.full_like(hs, ms), np.full_like(hy, my), oo)
                dvec = in_f - ctr
                dvec /= np.linalg.norm(dvec, axis=1, keepdims=True) + 1e-12
                er = dvec - (dvec * nin).sum(1, keepdims=True) * nin
                er /= np.linalg.norm(er, axis=1, keepdims=True) + 1e-12
                lip_b = -nin + 0.9 * er
                lip_b /= np.linalg.norm(lip_b, axis=1, keepdims=True) + 1e-12
                n = len(bd)
                for k in range(n):
                    k2 = (k + 1) % n
                    qo.append([in_f[k], in_f[k2], outer_f[k2], outer_f[k]])
                    no.append([nf[k], nf[k2], nf[k2], nf[k]])
                    qi.append([outer_b[k], outer_b[k2], in_b[k2], in_b[k]])
                    ni.append([-nf[k], -nf[k2], lip_b[k2], lip_b[k]])
                    qr.append([in_f[k], in_b[k], in_b[k2], in_f[k2]])
                    nw.append([-er[k], -er[k], -er[k2], -er[k2]])
            else:
                # phase 11: 10 x 10 points per patch, sampled on the analytic
                # surface normal, so each face shades as a smooth surface. The
                # 5-point boundary was one flat quad per patch, and that is the
                # flat shading the close-up showed.
                gs = np.linspace(a, b, 13)
                gy = np.linspace(c, d, 13)
                Sg, Yg = np.meshgrid(gs, gy)
                Pf, yc = lift(Sg.ravel(), Yg.ravel(), oo)
                Pb, _ = lift(Sg.ravel(), Yg.ravel(), io)
                Pf = Pf.reshape(Sg.shape + (3,))
                Pb = Pb.reshape(Sg.shape + (3,))
                Np = surf.normal(Sg.ravel(), yc).reshape(Sg.shape + (3,))
                for u in range(12):
                    for v in range(12):
                        qo.append([Pf[v, u], Pf[v, u + 1], Pf[v + 1, u + 1], Pf[v + 1, u]])
                        no.append([Np[v, u], Np[v, u + 1], Np[v + 1, u + 1], Np[v + 1, u]])
                        qi.append([Pb[v, u], Pb[v + 1, u], Pb[v + 1, u + 1], Pb[v, u + 1]])
                        ni.append([-Np[v, u], -Np[v + 1, u], -Np[v + 1, u + 1], -Np[v, u + 1]])
    if not qo:
        return
    mesh.add_quads(name + " sheet", np.array(qo), np.array(no), MAT["gel_lime"])
    mesh.add_quads(name + " sheet back", np.array(qi), np.array(ni), MAT["gel_mint"])
    if qr:
        mesh.add_quads(name + " sheet hole wall", np.array(qr), np.array(nw),
                       MAT["gel_mint"])


def sheet_edge(mesh, surf, topf, s0, s1, y0, y1, off, name):
    """A 3.5 mm cut edge all round the sheet (phase 11b).

    The sheet was two faces with nothing between them at the cut, so each panel
    edge drew as a paper-thin blade with a dark 3.5 mm slot inside it. The edge
    is a wall now, and the panel ends in a skin.
    """
    oo, io = off + GEL_T / 2, off - GEL_T / 2
    a, b, c, d = s0 + 2.0, s1 - 2.0, y0 + 2.0, y1 - 2.0
    t = np.linspace(0.0, 1.0, 61)
    ss = np.concatenate([a + (b - a) * t, np.full_like(t, b),
                         b + (a - b) * t, np.full_like(t, a)])
    yy = np.concatenate([np.full_like(t, c), c + (d - c) * t,
                         np.full_like(t, d), d + (c - d) * t])
    yy = np.minimum(yy, np.asarray(topf(ss), float).reshape(-1) - 2.0)
    Pf = surf.point(ss, yy, oo)
    Pb = surf.point(ss, yy, io)
    ctr = surf.point(np.array([(a + b) * 0.5]), np.array([(c + d) * 0.5]), off)[0]
    quads, norms = [], []
    n = len(ss)
    for k in range(n):
        k2 = (k + 1) % n
        out = 0.5 * ((Pf[k] + Pf[k2]) - ctr)
        out /= np.linalg.norm(out) + 1e-12
        quads.append([Pf[k], Pb[k], Pb[k2], Pf[k2]])
        norms.append([out, out, out, out])
    mesh.add_quads(name, np.array(quads), np.array(norms), MAT["gel_mint"])


def gel_ribs(mesh, surf, topf, s0, s1, name):
    """The 16 mm strands as raised ribs on the sheet, clear of the binder."""
    off = GEL_T / 2
    margin = 10.0
    yy = np.linspace(20.0, PANEL_H - 20.0, 30)
    for c in STRANDS_S:
        if not (s0 + margin + HALF < c < s1 - margin - HALF):
            continue
        keep = yy <= (np.asarray(topf(np.full_like(yy, c)), float) - RIB_H - 18.0)
        if keep.sum() < 2:
            continue
        strand(mesh, f"{name} rib s{c:.0f}", surf, np.full_like(yy[keep], c), yy[keep],
               off, MAT["gel_lime"], half_t=RIB_H)
    ss = np.linspace(s0 + margin, s1 - margin, 40)
    for c in STRANDS_Y:
        keep = (ss >= s0 + margin + HALF) & (ss <= s1 - margin - HALF)
        if keep.sum() < 2:
            continue
        ok = c <= (np.asarray(topf(ss[keep]), float) - RIB_H - 18.0)
        if ok.sum() < 2:
            continue
        run = ss[keep][ok]
        # split the rib where a strap lies over it, so the rib ends under the
        # webbing instead of printing through it
        runs, cur = [], []
        for sv in run:
            if any(a <= sv <= b for a, b in STRAP_GAPS):
                if len(cur) > 1:
                    runs.append(np.array(cur))
                cur = []
            else:
                cur.append(sv)
        if len(cur) > 1:
            runs.append(np.array(cur))
        for k, r in enumerate(runs):
            strand(mesh, f"{name} rib y{c:.0f}" + (f" p{k}" if k else ""), surf, r,
                   np.full_like(r, c), off, MAT["gel_lime"], half_t=RIB_H)


LINER_PITCH = 13.0
WEAVE_H = 0.62


def liner_sheet(mesh, surf, topf, name):
    """The woven skin-contact liner (proposed in H1.38), 1.2 mm inside the gel.

    Phase 11: the liner was one smooth grey shell at every zoom, so it carries
    a 13 mm basket weave now. The weave is modelled into the liner surface — a
    two-way ripple of 0.62 mm on a 13 mm cell, with the vertex normals tilted
    by the ripple's own slope — instead of separate thread parts, so the weave
    can never stand off the skin and read as a row of rods. Pitch and depth are
    proposed; no H1.38 row gives a weave.
    """
    off = -(GEL_T / 2 + 1.2)
    S = np.linspace(10.0, PANEL_W - 10.0, 150)
    H = np.maximum(topf(S) - 8.0, 12.0)
    V = np.linspace(0.0, 1.0, 76)
    rows = []
    for i, s in enumerate(S):
        rows.append(surf.point(np.full_like(V, s), V * H[i], off))
    P = np.stack(rows)
    w = 2.0 * np.pi / LINER_PITCH
    SS = np.repeat(S[:, None], len(V), axis=1)
    YY = V[None, :] * H[:, None]
    n0 = surf.normal(SS, YY)
    P = P + (WEAVE_H * (np.sin(w * SS) + np.sin(w * YY)))[..., None] * n0
    ds = np.gradient(P, axis=0)
    ds /= np.linalg.norm(ds, axis=2, keepdims=True) + 1e-12
    dy = np.gradient(P, axis=1)
    dy /= np.linalg.norm(dy, axis=2, keepdims=True) + 1e-12
    gs = WEAVE_H * w * np.cos(w * SS)
    gy = WEAVE_H * w * np.cos(w * YY)
    Nr = n0 - gs[..., None] * ds - gy[..., None] * dy
    mesh.add_grid(name, P, Nr, MAT["liner"])


def binder(mesh, surf, topf, side_name, sides=True):
    # phase 11: the hem run is gone. It was a 16 mm flat strip whose square
    # lower edge made the drum rim; a rolled bead (hem_bead) finishes the hem.
    # phase 11c: the runs sat at the panel's s=0/538, which is 40 mm past one
    # seam and on the other, so at one seam the two panels' bands landed on the
    # same line 1 mm apart and their 3.5 mm sections cut through each other as
    # pale shards. The runs sit on the sheet's own edges now (8 mm either side of
    # a seam), and the back panel builds only its neck run, so each seam has one
    # band and no second band to fight with.
    r0, r1 = SEAM_W - 8.0, PANEL_W + 8.0
    right = np.linspace(r0, float(topf(r1)), 40)
    top = np.linspace(r1, r0, 220)
    left = np.linspace(float(topf(r0)), r0, 30)
    if sides:
        path_s = np.concatenate([np.full_like(right, r1), top, np.full_like(left, r0)])
        path_y = np.concatenate([right, topf(top), left])
    else:
        path_s, path_y = top, topf(top)
    P = surf.point(path_s, path_y, 0.0)
    N = surf.normal(path_s, path_y)
    t = np.gradient(P, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    m = np.cross(N, t)
    m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-12
    # phase 11b: the band sat 1.75 mm proud of the skin, so every edge showed a
    # raised lip with a dark slot behind it. It is 0.25 mm proud now: flush
    # enough to read as one surface, proud enough not to z-fight the sheet.
    centre = P + m * (STRAND / 2) + N * 0.25
    strip(mesh, f"{side_name} binder", centre, N, STRAND / 2, GEL_T / 2, MAT["gel_mint"])


def hem_bead(mesh, surf, side_name):
    """An 8 mm rolled hem along the bottom edge (phase 11, proposed).

    A bead R 4 mm at y -3 wraps the sheet's cut edge at -6, so the rim is a
    rolled edge and not a hard drum. The bead runs 6 mm past each side edge, so
    its open ends sit under the side binder and are not visible.
    """
    hem = np.linspace(SEAM_W - 8.0, PANEL_W + 8.0, 200)
    P = surf.point(hem, np.full_like(hem, -3.0), 0.0)
    tube_along(mesh, f"{side_name} hem bead", P, 4.0, MAT["gel_mint"], seg=14)


def node(mesh, surf, s_c, y_c, side_name, glow=True):
    off = GEL_T / 2
    p = surf.point(s_c, y_c, off)
    n = surf.normal(s_c)
    n = n / np.linalg.norm(n)
    cylinder(mesh, f"{side_name} node {s_c:.0f},{y_c:.0f}",
             p - n * (NODE_H - NODE_PROUD), p + n * NODE_PROUD, NODE_D / 2, MAT["charcoal"],
             seg=34, caps=True)
    # the bezel is a flat ring around the puck: both ring axes lie in the gel
    e1 = np.cross(n, [0, 1.0, 0])
    e1 /= np.linalg.norm(e1) + 1e-12
    e2 = np.cross(n, e1)
    e2 /= np.linalg.norm(e2) + 1e-12
    torus(mesh, f"{side_name} node bezel {s_c:.0f},{y_c:.0f}", p + n * (NODE_PROUD + 0.5),
          e1, e2, NODE_D / 2 + 1.1, NODE_D / 2 + 1.1, 1.1, MAT["charcoal"],
          nu=34, nv=8)
    for k in (-1, 1):
        c = p + n * NODE_PROUD + e1 * (k * NODE_D * 0.22)
        cylinder(mesh, f"{side_name} electrode {s_c:.0f},{y_c:.0f}",
                 c, c + n * DOME_OUT, DOME_D / 2, MAT["steel"], seg=20, dome=0.6)
    if glow:
        # the state glow is cast into the strand, one zone per node (proposed)
        torus(mesh, f"{side_name} led ring {s_c:.0f},{y_c:.0f}", p + n * 0.15,
              e1, e2, NODE_D / 2 + 2.2, NODE_D / 2 + 2.2,
              1.0, MAT["led_glow"], nu=34, nv=6)


def closure(mesh, seam_u, name, y_mid=140.0):
    """Webbing, a barrel hinge and a real four-bar buckle (d-v-118/119/136/137).

    Every bar is a round wire of R 1.8 mm, so the buckle reads as hardware and not
    as a plate: two end bars, two side bars, a centre bar, a tongue and a keeper.
    """
    ys = np.linspace(24.0, 238.0, 26)
    base = np.array([point_u(seam_u, y) for y in ys])
    th = theta_of_u(np.array([seam_u]))[0]
    out = np.array([math.sin(th) / A, 0.0, math.cos(th) / B])
    out /= np.linalg.norm(out)
    up = np.array([0.0, 1.0, 0.0])
    across = np.cross(up, out)
    across /= np.linalg.norm(across)
    nrms = np.repeat(out[None, :], len(ys), axis=0)
    pts = base + out * (GEL_T / 2 + 0.9)
    strip(mesh, name + " webbing", pts, nrms, WEBBING_W / 2, WEBBING_T / 2, MAT["webbing"])

    # stitch rows, 1.0 mm inside each edge of the webbing
    for sg in (-1, 1):
        sp = pts + across * (sg * (WEBBING_W / 2 - 2.2))
        strip(mesh, name + " stitch", sp, nrms, 0.35, 0.12, MAT["gasket"])

    # barrel hinge: a plate riveted to the panel, two knuckles and a pin
    hc = point_u(seam_u, 238.0) + out * (GEL_T / 2 + 0.9)
    box(mesh, name + " hinge plate", hc - out * 0.3, (24.0, 20.0, 1.2), MAT["charcoal"],
        axes=np.stack([across, up, out], 1))
    for sg in (-1, 1):
        k = hc + across * (sg * 8.0) + out * 1.6
        cylinder(mesh, name + " hinge knuckle", k - across * 3.0, k + across * 3.0, 2.4,
                 MAT["charcoal"], seg=18)
    cylinder(mesh, name + " hinge pin", hc + across * -14.0 + out * 1.6,
             hc + across * 14.0 + out * 1.6, 0.9, MAT["steel"], seg=14)

    # four-bar buckle: end bars, side bars, centre bar and a tongue
    cb = point_u(seam_u, y_mid) + out * (GEL_T / 2 + 3.6)
    w, h, wire = BUCKLE_W / 2, 15.0, 1.8
    for sy in (-1, 1):
        c0 = cb + up * (sy * h) - across * w
        c1 = cb + up * (sy * h) + across * w
        cylinder(mesh, name + " buckle end bar", c0, c1, wire, MAT["charcoal"], seg=16)
    for sx in (-1, 1):
        c0 = cb - up * h + across * (sx * w)
        c1 = cb + up * h + across * (sx * w)
        cylinder(mesh, name + " buckle side bar", c0, c1, wire, MAT["charcoal"], seg=16)
    cylinder(mesh, name + " buckle centre bar", cb - across * w, cb + across * w, wire,
             MAT["charcoal"], seg=16)
    box(mesh, name + " buckle tongue", cb + up * 2.0, (3.6, 26.0, 1.6), MAT["charcoal"],
        axes=np.stack([across, up, out], 1))
    # keeper loop under the buckle, and the tail folded back through it
    kc = point_u(seam_u, y_mid - 26.0) + out * (GEL_T / 2 + 2.6)
    for sy in (-1, 1):
        c0 = kc + up * (sy * 13.0) - across * 11.0
        c1 = kc + up * (sy * 13.0) + across * 11.0
        cylinder(mesh, name + " keeper bar", c0, c1, 1.3, MAT["charcoal"], seg=14)
    tail = np.linspace(y_mid - 6.0, y_mid - 58.0, 14)
    tpts = np.array([point_u(seam_u, y) for y in tail]) + out * (GEL_T / 2 + 2.9)
    strip(mesh, name + " tail", tpts, np.repeat(out[None, :], len(tail), axis=0),
          WEBBING_W / 2 - 1.0, WEBBING_T / 2, MAT["webbing"])


def core(mesh, surf):
    """The electronics mass: 25 x 45 x 14 mm module at the sternum, with its bus."""
    s_c, y_c = 245.0, 205.0
    off = GEL_T / 2
    p = surf.point(s_c, y_c, off)
    n = surf.normal(s_c)
    n = n / np.linalg.norm(n)
    up = np.array([0.0, 1.0, 0.0])
    right = np.cross(up, n)
    right /= np.linalg.norm(right)
    axes = np.stack([right, up, n], 1)
    # phase 6: a hollow module, not one solid. Rear shell, front cover, a gasket
    # between them, a board with parts, two connectors and a pouch cell with a can
    # and a tab, the same level of detail the pendant carries inside.
    box(mesh, "V-20 dock pocket", p + n * 1.0, (CORE[0] + 3, CORE[1] + 3, 2.0), MAT["charcoal"],
        axes=axes)
    box(mesh, "V-20 shell", p + n * 1.8, (CORE[0], CORE[1], 1.2), MAT["black_soft"], axes=axes)
    box(mesh, "V-20 gasket", p + n * 2.6, (CORE[0] - 1.0, CORE[1] - 1.0, 0.8),
        MAT["gasket"], axes=axes)
    for sx in (-1, 1):
        box(mesh, "V-20 wall", p + n * 7.4 + right * (sx * (CORE[0] / 2 - 1.0)),
            (2.0, CORE[1] - 2.0, 8.4), MAT["black_soft"], axes=axes)
    for sy in (-1, 1):
        box(mesh, "V-20 wall end", p + n * 7.4 + up * (sy * (CORE[1] / 2 - 1.0)),
            (CORE[0] - 2.0, 2.0, 8.4), MAT["black_soft"], axes=axes)
    box(mesh, "V-20 board", p + n * 5.6, (16.0, 26.0, 0.9), MAT["pcb"], axes=axes)
    for (bu, bv, bw, bh, bz) in ((-4.0, 8.0, 4.0, 3.0, 1.4), (3.2, 8.6, 3.0, 2.0, 1.0),
                                 (-3.0, -6.0, 5.0, 2.4, 1.2), (4.0, -5.0, 3.2, 4.0, 1.6)):
        box(mesh, "V-20 board part", p + n * (6.4 + bz / 2) + right * bu + up * bv,
            (bw, bh, bz), MAT["charcoal"], axes=axes)
    for su in (-1, 1):
        box(mesh, "V-20 connector", p + n * 6.4 + right * (su * 6.0) + up * (-11.0),
            (4.0, 5.0, 2.2), MAT["black_soft"], axes=axes)
        for k in range(1, 4):
            box(mesh, "V-20 connector pin",
                p + n * 7.6 + right * (su * 6.0 - 1.2 + 0.8 * k) + up * (-11.0),
                (0.4, 1.6, 0.4), MAT["gold"], axes=axes)
    box(mesh, "V-20 cell", p + n * 4.2, (14.0, 22.0, 3.2), MAT["battery"], axes=axes)
    box(mesh, "V-20 cell seam", p + n * 4.2, (15.0, 23.0, 0.5), MAT["steel"], axes=axes)
    box(mesh, "V-20 cell tab", p + n * 4.2 + up * 13.2, (4.6, 2.6, 0.4), MAT["gold"], axes=axes)
    box(mesh, "V-20 cover", p + n * (CORE[2] - 0.6), (CORE[0], CORE[1], 1.2),
        MAT["black_soft"], axes=axes)
    # state light on the module face (observed: one black module at the sternum)
    box(mesh, "V-20 module light", p + n * (CORE[2] + 0.2) + up * 14.0,
        (7.0, 3.0, 0.6), MAT["led_glow"], axes=axes)
    # short tether above the module (d-v-018), 26 mm, so it does not run to the
    # neckline and make one unbroken dark line with the bus
    # phase 7: a straight 12.5 mm webbing run closed by a buckle. strip() makes a
    # moulded ribbon that tapers to a point at both ends, and on a 26 mm run the
    # two tapers met: the tether read as a bow-tie. A webbing band is flat.
    y_t0 = y_c + CORE[1] / 2 - 1.0
    y_t1 = y_t0 + 40.0
    ys_t = np.linspace(y_t0, y_t1, 6)
    s_l, s_r = s_c - 6.25, s_c + 6.25
    Pw = np.stack([surf.point(np.full_like(ys_t, s_l), ys_t, off + 0.85),
                   surf.point(np.full_like(ys_t, s_r), ys_t, off + 0.85)], 1)
    Nw = np.stack([surf.normal(np.full_like(ys_t, s_l)),
                   surf.normal(np.full_like(ys_t, s_r))], 1)
    band(mesh, "V-20 core webbing", Pw, Nw, 0.85, MAT["charcoal"])
    # the buckle: a 12.8 x 12 mm frame with a centre prong, 2.4 mm thick
    bt = surf.point(np.array([s_c]), np.array([y_t1 - 5.0]), off + 0.85)[0]
    bn = surf.normal(np.array([s_c]))[0]
    bn = bn / np.linalg.norm(bn)
    br = np.cross(up, bn)
    br /= np.linalg.norm(br)
    bax = np.stack([br, up, bn], 1)
    for sgn in (-1, 1):
        box(mesh, "V-20 webbing buckle", bt + br * (sgn * 5.6), (1.6, 12.0, 2.4),
            MAT["black_soft"], axes=bax)
        box(mesh, "V-20 webbing buckle", bt + up * (sgn * 4.2), (12.8, 1.6, 2.4),
            MAT["black_soft"], axes=bax)
    box(mesh, "V-20 webbing buckle prong", bt, (1.6, 6.0, 2.6), MAT["steel"], axes=bax)
    # phase 5: the bus runs down the rib to the side of the module, not through
    # its centre, so the bus, the tether and the module are three breaks, not one
    # dark strip down the front of the vest
    s_bus = s_c - 13.0
    ys = np.linspace(70.0, y_c - CORE[1] / 2 - 4.0, 30)
    strip(mesh, "V-20 bus down", surf.point(np.full_like(ys, s_bus), ys, off + 0.45),
           surf.normal(np.full_like(ys, s_bus)), 3.0, 0.28, MAT["flex_bus"])
    jog = np.linspace(s_bus, s_c - CORE[0] / 2, 8)
    strip(mesh, "V-20 bus jog", surf.point(jog, np.full_like(jog, y_c - CORE[1] / 2 - 4.0),
                                          off + 0.45),
           surf.normal(jog), 2.6, 0.26, MAT["flex_bus"])
    for s_end in (153.0, 337.0):
        xs = np.linspace(s_c, s_end, 14)
        ys2 = np.full_like(xs, 90.0)
        strip(mesh, f"V-20 bus branch {s_end:.0f}", surf.point(xs, ys2, off + 0.45),
               surf.normal(xs), 2.4, 0.22, MAT["flex_bus"])

    # the harness under the gel: a spine, one branch per node row, and a stub from
    # each puck, so every node has a conductor to the bus
    inner = -(GEL_T / 2 + 0.35)
    ysp = np.linspace(66.0, y_c, 26)
    strip(mesh, "V-20 harness spine", surf.point(np.full_like(ysp, s_c), ysp, inner),
          surf.normal(np.full_like(ysp, s_c)), 1.6, 0.22, MAT["flex_bus"])
    for yb in (90.0, 165.0):
        xb = np.linspace(145.0, 345.0, 26)
        strip(mesh, f"V-20 harness row {yb:.0f}", surf.point(xb, np.full_like(xb, yb), inner),
              surf.normal(xb), 1.4, 0.20, MAT["flex_bus"])
    for s_n in (153.0, 245.0, 337.0):
        for y_n in (90.0, 165.0):
            stub = np.linspace(y_n - 12.0, y_n + 12.0, 8)
            strip(mesh, f"V-20 harness stub {s_n:.0f},{y_n:.0f}",
                  surf.point(np.full_like(stub, s_n), stub, inner),
                  surf.normal(np.full_like(stub, s_n)), 1.2, 0.18, MAT["flex_bus"])
            # phase 6: the stub ends in a connector at the puck, not bare copper
            cp = surf.point(np.array([s_n]), np.array([y_n]), inner)[0]
            cn = surf.normal(np.array([s_n]))[0]
            cn = cn / np.linalg.norm(cn)
            cu = np.array([0.0, 1.0, 0.0])
            cr = np.cross(cu, cn)
            cr /= np.linalg.norm(cr)
            box(mesh, f"V-20 node connector {s_n:.0f},{y_n:.0f}", cp + cn * 0.45,
                (5.0, 6.0, 1.8), MAT["charcoal"], axes=np.stack([cr, cu, cn], 1))


def back_harness(mesh):
    """Phase 5 decision 3: one module, on the front only.

    The back panel carries a spine bus, one branch per node row, a stub at every
    puck, and one seam bridge connector at each shoulder. Each connector sits on
    its own panel; the pair across a shoulder is what joins the front bus to the
    back spine when the garment is closed. There is no second module.
    """
    front, back = Surface(u0=-245.0), Surface(u0=245.0)
    inner = -(GEL_T / 2 + 0.35)
    ys = np.linspace(66.0, 250.0, 26)
    strip(mesh, "V-20 back spine bus", back.point(np.full_like(ys, 245.0), ys, inner),
          back.normal(np.full_like(ys, 245.0)), 1.6, 0.22, MAT["flex_bus"])
    for yb in (90.0, 165.0):
        xb = np.linspace(145.0, 345.0, 26)
        strip(mesh, f"V-20 back row {yb:.0f}", back.point(xb, np.full_like(xb, yb), inner),
              back.normal(xb), 1.4, 0.20, MAT["flex_bus"])
    for s_n in (153.0, 245.0, 337.0):
        for y_n in (90.0, 165.0):
            stub = np.linspace(y_n - 12.0, y_n + 12.0, 8)
            strip(mesh, f"V-20 back stub {s_n:.0f},{y_n:.0f}",
                  back.point(np.full_like(stub, s_n), stub, inner),
                  back.normal(np.full_like(stub, s_n)), 1.2, 0.18, MAT["flex_bus"])

    for surf, topf, tag in ((front, top_front, "front"), (back, top_back, "back")):
        for s_c in (62.0, 476.0):
            ss = np.linspace(245.0, s_c, 26)
            yy = np.asarray(topf(ss), float).reshape(-1) - 14.0
            strip(mesh, f"V-20 {tag} shoulder bus {s_c:.0f}",
                  surf.point(ss, yy, inner), surf.normal(ss), 1.4, 0.20, MAT["flex_bus"])
            p = surf.point(np.array([s_c]), np.array([yy[-1]]), inner)[0]
            n = surf.normal(np.array([s_c]))[0]
            n = n / np.linalg.norm(n)
            up = np.array([0.0, 1.0, 0.0])
            right = np.cross(up, n)
            right /= np.linalg.norm(right)
            box(mesh, f"V-20 {tag} bridge connector {s_c:.0f}", p + n * 1.0,
                (4.0, 9.0, 2.2), MAT["charcoal"],
                axes=np.stack([right, up, n], 1))


def theta_of_u(u):
    u = (np.asarray(u, float) + CIRC / 2) % CIRC - CIRC / 2
    return np.interp(u, _U, _TH)


def point_u(u, y, off=0.0):
    th = theta_of_u(u)
    kx, kz = shape(y)
    return np.stack([(A * kx + off) * np.sin(th), np.broadcast_to(y, np.shape(th)),
                     (B * kz + off) * np.cos(th)], -1)


def band(mesh, name, P, N, ht, mat):
    Po = P + N * ht
    Pi = P - N * ht
    mesh.add_grid(name, Po, N, mat)
    mesh.add_grid(name + "_in", Pi, -N, mat)

    def strip(A_, B_):
        return np.stack([A_[:-1], A_[1:], B_[1:], B_[:-1]], 1)

    mesh.add_flat_quads(name + "_r0", strip(Po[:, 0], Pi[:, 0]), mat)
    mesh.add_flat_quads(name + "_r1", strip(Po[:, -1], Pi[:, -1]), mat)
    mesh.add_flat_quads(name + "_r2", strip(Po[0, :], Pi[0, :]), mat)
    mesh.add_flat_quads(name + "_r3", strip(Po[-1, :], Pi[-1, :]), mat)


def normal_at_u(u, y=None):
    """Outward surface normal at a u value, with the body's height taper."""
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


def _strap_frame(u_c, y_c):
    """Across, run and normal at a point of the strap's centre line."""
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


def strap_tip(mesh, name, u_c, y_c, R, off, ht=0.85, bevel=0.45):
    """A rounded, bevelled end for the 40 mm webbing (phase 11).

    A half-disc R 20 mm in the strap's own plane closes each cut end, with a
    0.45 mm bevel on both faces, so the end is a sewn round tip and no raw slab
    edge shows. The band's flat end face at the same line is inside this cap.
    """
    e1, e2, N = _strap_frame(u_c, y_c)
    ph = np.linspace(0.0, math.pi, 13)
    rings = [(off + ht, R - bevel), (off + ht - bevel, R),
             (off - ht + bevel, R), (off - ht, R - bevel)]
    R3 = [np.array(point_u(u_c + rr * np.cos(ph), y_c - rr * np.sin(ph), o))
          for (o, rr) in rings]
    er = np.cos(ph)[:, None] * e1 - np.sin(ph)[:, None] * e2
    er /= np.linalg.norm(er, axis=1, keepdims=True)
    c_out = np.array(point_u(np.array([u_c]), np.array([y_c]), off + ht))[0]
    c_in = np.array(point_u(np.array([u_c]), np.array([y_c]), off - ht))[0]
    mat = MAT["webbing"]
    n = len(ph)
    V = np.array([[c_out, R3[0][k], R3[0][k + 1]] for k in range(n - 1)]).reshape(-1, 3)
    mesh.add_raw(name + " face", V, np.tile(N, (len(V), 1)),
                 np.arange(len(V)).reshape(-1, 3), mat)
    V = np.array([[c_in, R3[3][k + 1], R3[3][k]] for k in range(n - 1)]).reshape(-1, 3)
    mesh.add_raw(name + " face in", V, np.tile(-N, (len(V), 1)),
                 np.arange(len(V)).reshape(-1, 3), mat)
    kn = [np.tile(N, (n, 1)), (N + er) / math.sqrt(2.0), er,
          (-N + er) / math.sqrt(2.0)]
    for k in range(1, 4):
        Aq, Bq = R3[k - 1], R3[k]
        quads = np.stack([Aq[:-1], Aq[1:], Bq[1:], Bq[:-1]], 1)
        norms = np.stack([kn[k - 1][:-1], kn[k - 1][1:], kn[k][1:], kn[k][:-1]], 1)
        mesh.add_quads(name + f" bevel{k}", quads, norms, mat)


def stitches(mesh, name, u_c, y_c, off):
    """One row of six thread stitches across the webbing (phase 11)."""
    e1, e2, N = _strap_frame(u_c, y_c)
    axes = np.stack([e2, e1, N], 1)
    for k in range(-2, 3):
        c = np.array(point_u(np.array([u_c + k * 6.0]), np.array([y_c]),
                             off + 0.85 + 0.15))[0]
        box(mesh, name + " stitch", c, (2.4, 0.9, 0.30), MAT["liner"], axes=axes)


def shoulder_bridge(mesh, sf0, sf_dir, sb0, sb_dir, name):
    """The 55 mm shoulder strap as flat webbing lying over the shoulder.

    Phase 5: the strap used to be a straight chord with a 2 mm arch, which read
    as a handle. It now runs 6 mm down each panel's own top edge (so the join has
    no step) and follows the shoulder over the top, 1.8 mm thick and 55 mm wide.
    The panel coordinates are passed with their direction, because the front
    panel's s runs left to right and the back panel's right to left; an earlier
    version used u values as s values, and two straps crossed the neckline.
    """
    # a 55 mm band of flat webbing lying on the shoulder: across the shoulder it
    # runs in u (55 mm), fore-aft it runs from 6 mm below the panel's own top edge
    # up over the crown at 326 mm, so it caps the shoulder instead of bridging it
    u_c = -118.0 if sf_dir > 0 else 118.0
    # phase 6: the strap goes up the front edge, across the shoulder crown and
    # down the back edge, so the front and three-quarter views show the turn and
    # not a cut end. Width 55 mm stays in u; the edges get a round rail, so the
    # webbing has thickness instead of a knife edge.
    # phase 10: the strap was a straight rise to a fixed 326 mm crown, 58 mm above
    # the gel, so it stood in the air as a dark hook in every front and rear view.
    # It is a flat 40 mm band now: it starts 120 mm down the front panel, follows
    # that panel's own top edge up to the shoulder, crosses at 6 mm above the
    # local edge — which is the only place it is above the gel — and comes down
    # the back to 120 mm below the edge. The crown curve is the shoulder line, so
    # it falls away on both sides instead of arching over the neck.
    # phase 10: a constant-height arc from the front edge to the back edge goes
    # round the side of the torso, not over the shoulder — that was the hook. The
    # run is three parts now: up the front face to its own top edge, a straight
    # 5.2 mm bridge across the opening (its outer face stays 6 mm above the edge) to the back panel's edge at the same x, and
    # down the back face. 40 mm wide, 1.7 mm thick, 120 mm of run on each panel.
    d = np.linspace(-20.0, 20.0, 9)
    drop = 120.0
    rows, acc = [], []
    s_f = sf0 + sf_dir * STRAP_RUN
    s_b = sb0 + sb_dir * STRAP_RUN
    for du in d:
        u_f = -293.0 + s_f + du
        u_b = 197.0 + s_b + du
        u_b = ((u_b - u_f + 490.0) % 980.0) - 490.0 + u_f
        y_f = float(np.asarray(top_front(s_f)).reshape(-1)[0])
        y_b = float(np.asarray(top_back(s_b)).reshape(-1)[0])
        # phase 11: the band stops 20 mm above the 120 mm mark; a rounded tip
        # cap (strap_tip) fills the last 20 mm, so the end is still 120 mm below
        # the crown and is a sewn round end instead of a straight cut.
        ys_f = np.linspace(y_f - drop + 20.0, y_f, 14)
        ys_b = np.linspace(y_b - drop + 20.0, y_b, 14)
        # 3.2 mm off the surface: the panel carries 3 mm ribs and a 1.7 mm band
        # buried under a rib is invisible, which is why the run never read
        P_f = np.array([point_u(u_f, y, 3.2) for y in ys_f])
        P_b = np.array([point_u(u_b, y, 3.2) for y in ys_b])
        a, b = P_f[-1], P_b[-1]
        tt = np.linspace(0.0, 1.0, 14)[1:-1]
        P_m = np.array([a + (b - a) * t + np.array([0.0, 5.2 * math.sin(math.pi * t), 0.0])
                        for t in tt])
        P = np.vstack([P_f, P_m, P_b[::-1]])
        acc = np.concatenate([np.full(14, u_f), np.full(len(tt), 0.5 * (u_f + u_b)),
                              np.full(14, u_b)])
        rows.append(P)
        acc_rows = acc
        # normals: the panel normal on the runs, straight up on the bridge
        th = theta_of_u(np.array(acc_rows))
        Nr = np.stack([np.sin(th) / A, np.zeros_like(th), np.cos(th) / B], -1)
        Nr /= np.linalg.norm(Nr, axis=-1, keepdims=True) + 1e-12
        Nr[14:14 + len(tt)] = np.array([0.0, 1.0, 0.0])
        rows_N = Nr
        if du == d[0]:
            Nall = [rows_N]
        else:
            Nall.append(rows_N)
    P = np.array(rows)
    N = np.array(Nall)
    band(mesh, name, P, N, 0.85, MAT["webbing"])
    for k in (0, -1):
        rail_pts = P[k]
        rail_n = N[k]
        t = np.gradient(rail_pts, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
        across = np.cross(rail_n, t)
        across /= np.linalg.norm(across, axis=1, keepdims=True) + 1e-12
        geom_ribbon(mesh, name + " edge", rail_pts, across, 0.70, rail_n, 0.70,
                    MAT["webbing"], seg=10)
    # phase 11: sewn ends. A 20 mm half-round cap with a 0.45 mm bevel closes
    # each run, and a row of six stitches sits 10 mm above each tip.
    u_f0 = -293.0 + s_f
    u_b0 = 197.0 + s_b
    u_b0 = ((u_b0 - u_f0 + 490.0) % 980.0) - 490.0 + u_f0
    for u_c, y_c, tag in ((u_f0, y_f - drop + 20.0, " front"), (u_b0, y_b - drop + 20.0, " back")):
        strap_tip(mesh, name + tag + " tip", u_c, y_c, 20.0, 3.2)
        stitches(mesh, name + tag, u_c, y_c + 10.0, 3.2)


def torso_form(mesh):
    """A neutral display form, 6 mm inside the gel. Not a product part."""
    ys = np.linspace(-45.0, 334.0, 52)
    th = np.linspace(0, 2 * math.pi, 96)
    rows = []
    for y in ys:
        kx, kz = shape(y)
        k = 1.0 - 0.52 * smooth((y - 292.0) / 42.0)
        kx, kz = kx * k, kz * k
        if y < 0:
            f = 1.0 - 0.30 * smooth((-y) / 45.0)
            kx, kz = kx * f, kz * f
        rows.append(np.stack([(A * kx - 6.0) * np.sin(th), np.full_like(th, y),
                              (B * kz - 6.0) * np.cos(th)], -1))
    P = np.array(rows)
    N = np.stack([P[:, :, 0], np.zeros_like(P[:, :, 1]), P[:, :, 2]], -1)
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    mesh.add_grid("display form (not a product part)", P, N, MAT["form_grey"])
    # a neck stub, so the form reads as a torso and not as an egg
    cylinder(mesh, "display form neck", (0.0, 318.0, 0.0), (0.0, 336.0, 0.0), 56.0,
             MAT["form_grey"], seg=48, caps=True, dome=26.0)
    fan_normal(mesh, "display form bottom", P[0], [0, -1, 0], MAT["form_grey"])


def panel(mesh, surf, topf, side_name, sides=True):
    binder(mesh, surf, topf, side_name, sides)
    hem_bead(mesh, surf, side_name)
    liner_sheet(mesh, surf, topf, side_name + " liner")
    # phase 5 decision 2: one continuous cast sheet per panel, not four segments.
    # The 0.4 mm segment steps that printed a ridge at the lap are gone with it.
    # phase 11b: the sheet stopped 48 mm past the seam, so its cut edge wrapped
    # around the body and stood outside the silhouette as a pale fin down both
    # side edges. It stops 8 mm past the seam now, under the 16 mm binder, and
    # the two panels overlap 8 mm each side of every seam, back panel 1 mm down.
    gel_sheet(mesh, surf, topf, SEAM_W - 8.0, PANEL_W + 8.0, -6.0, PANEL_H + 6.0,
              0.0, side_name + " gel")
    sheet_edge(mesh, surf, topf, SEAM_W - 8.0, PANEL_W + 8.0, -6.0, PANEL_H + 6.0,
               0.0, side_name + " gel edge")
    gel_ribs(mesh, surf, topf, SEAM_W - 8.0, PANEL_W + 8.0, side_name)
    for s_c in (153.0, 245.0, 337.0):
        for y_c in (90.0, 165.0):
            node(mesh, surf, s_c, y_c, side_name)


def build(with_form=False):
    HOLE_COUNTS.clear()
    PATCH_COUNTS.clear()
    m = Mesh()
    panel(m, Surface(u0=-245.0), top_front, "V-01 front panel")
    # phase 11b: the back panel sits 1 mm under the front one, so the 12 mm laps
    # at both seams pass under the outer skin instead of sharing its radius.
    panel(m, Surface(u0=245.0, base=-1.0), top_back, "V-02 back panel", sides=False)
    # each strap spans the 45..100 mm shoulder slope on both panels: the front's
    # s grows away from the left seam, the back's s grows away from the right one
    shoulder_bridge(m, 48.0, 1.0, 538.0, -1.0, "V-01/V-02 shoulder strap A")
    shoulder_bridge(m, 538.0, -1.0, 48.0, 1.0, "V-01/V-02 shoulder strap B")
    core(m, Surface(u0=-245.0))
    back_harness(m)
    closure(m, -245.0, "V-03 closure left")
    closure(m, 245.0, "V-04 closure right")
    if with_form:
        torso_form(m)
    # phase 7: the two numbers that say whether both panels are perforated
    for nm in sorted(PATCH_COUNTS):
        print(f"  perforations on {nm}: {HOLE_COUNTS.get(nm, 0)} "
              f"of {PATCH_COUNTS[nm]} patches")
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
    print(f"  torso section {2 * A:.1f} x {2 * B:.1f} mm, circumference "
          f"{ellipse_perimeter(A, B):.1f} mm, {len(m.t):,} tris")
    for y in (120.0, 230.0):
        kx, kz = shape(y)
        print(f"  section at y {y:.0f}: {2 * A * kx:.1f} wide x {2 * B * kz:.1f} deep, "
              f"perimeter {ellipse_perimeter(A * kx, B * kz):.1f} mm")
    img = render(m, camera(W, Hh), W, Hh, ss=ss, label="vest")
    save_png(img, out)
    return m


if __name__ == "__main__":
    main(sys.argv[1:])
