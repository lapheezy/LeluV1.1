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

The gel is one connected net, not separate strands: the sheet is generated over
the whole panel and the holes are cut out of it, so the strands meet at every
crossing. The four cast segments are laid over each other at the 12 mm laps.

Run:  python3 build_vest.py --width 1600 --height 2000
"""

import math
import sys

import numpy as np

from lelu_geometry import box, cylinder, fan_normal, torus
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

# strand centres: five verticals on the 92 mm pitch, four horizontals
STRANDS_S = [61.0, 153.0, 245.0, 337.0, 429.0]
STRANDS_Y = [30.0, 90.0, 165.0, 240.0]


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


def taper(y):
    """Shoulder taper above the 250 mm seam (proposed; no H1.38 row states it)."""
    y = np.asarray(y, float)
    return 1.0 - 0.22 * smooth((y - SEAM_H) / 80.0)


class Surface:
    def __init__(self, u0):
        self.u0 = u0

    def theta(self, s):
        u = self.u0 + (np.asarray(s, float) - SEAM_W)
        u = (u + CIRC / 2) % CIRC - CIRC / 2
        return np.interp(u, _U, _TH)

    def point(self, s, y, off=0.0):
        th = self.theta(s)
        k = taper(y)
        x = (A * k + off) * np.sin(th)
        z = (B * k + off) * np.cos(th)
        return np.stack([x, np.broadcast_to(y, np.shape(th)), z], -1)

    def normal(self, s):
        th = self.theta(s)
        n = np.stack([np.sin(th) / A, np.zeros_like(th), np.cos(th) / B], -1)
        return n / np.linalg.norm(n, axis=-1, keepdims=True)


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


def top_edge(s, neck_y):
    d = seam_distance(s)
    y = np.full_like(d, SEAM_H)
    m = d < 45
    y[m] = SEAM_H + (LEN - SEAM_H) * smooth(d[m] / 45.0)
    m = (d >= 45) & (d < 100)
    y[m] = LEN
    m = (d >= 100) & (d < 150)
    y[m] = LEN - (LEN - neck_y) * smooth((d[m] - 100) / 50.0)
    m = d >= 150
    y[m] = neck_y - 8.0 * smooth((d[m] - 150) / 60.0) * (1 - smooth((d[m] - 260) / 40.0))
    return y


def top_front(s):
    return top_edge(s, 268.0)


def top_back(s):
    return top_edge(s, 300.0)


# ---------------------------------------------------------------------------
# the gel net
# ---------------------------------------------------------------------------


def _edges(centres, lo, hi):
    e = {lo, hi}
    for c in centres:
        for v in (c - HALF, c + HALF):
            if lo < v < hi:
                e.add(round(v, 6))
    return sorted(e)


def _is_strand(interval, centres):
    mid = (interval[0] + interval[1]) * 0.5
    return any(abs(mid - c) <= HALF for c in centres)


def _sub(a, b, step=12.0):
    n = max(1, int(math.ceil((b - a) / step)))
    return np.linspace(a, b, n + 1)


def strand(mesh, name, surf, ss, yy, off, mat):
    """One gel strand as a rounded tube on the surface, with both ends closed."""
    ss = np.asarray(ss, float)
    yy = np.asarray(yy, float)
    pts = surf.point(ss, yy, off)
    nrm = surf.normal(ss)
    nrm = nrm / np.linalg.norm(nrm, axis=1, keepdims=True)
    t = np.gradient(pts, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    across = np.cross(nrm, t)
    across /= np.linalg.norm(across, axis=1, keepdims=True) + 1e-12
    geom_ribbon(mesh, name, pts, across, HALF, nrm, GEL_T / 2, mat, seg=12)
    a = np.linspace(0, 2 * math.pi, 16, endpoint=False)
    for i, sgn in ((0, -1.0), (-1, 1.0)):
        sec = (pts[i] + across[i] * (HALF * np.cos(a))[:, None]
               + nrm[i] * (GEL_T / 2 * np.sin(a))[:, None])
        fan_normal(mesh, name + (" end0" if sgn < 0 else " end1"), sec,
                   t[i] * sgn, mat)


def net_sheet(mesh, surf, topf, s0, s1, y0, y1, off, name):
    """The gel as rounded strands: verticals and horizontals that share crossings."""
    net_strands(mesh, surf, topf, s0, s1, y0, y1, off, name)


def net_cells(mesh, surf, topf, s0, s1, y0, y1, off, name):
    """A connected perforated sheet: gel where a strand runs, hole elsewhere."""
    g0, g1 = s0 + STRAND / 2 + 2.0, s1 - STRAND / 2 - 2.0
    h0 = y0 + STRAND / 2 + 2.0
    s_edges = _edges(STRANDS_S, g0, g1)
    y_edges = _edges(STRANDS_Y, h0, y1)
    ds = list(zip(s_edges[:-1], s_edges[1:]))
    dy = list(zip(y_edges[:-1], y_edges[1:]))

    def is_gel(i, j):
        if not (0 <= i < len(ds)) or not (0 <= j < len(dy)):
            return False
        a, b = ds[i]
        c, d = dy[j]
        if not (_is_strand((a, b), STRANDS_S) or _is_strand((c, d), STRANDS_Y)):
            return False
        return float(topf((a + b) / 2.0)) > d + STRAND / 2 + 2.0

    out_off = off + GEL_T / 2
    in_off = off - GEL_T / 2

    def pt(sa, ya, o):
        return surf.point(sa, ya, o)

    for i, (a, b) in enumerate(ds):
        for j, (c, d) in enumerate(dy):
            if not is_gel(i, j):
                continue
            ss = _sub(a, b)
            yy = _sub(c, d)
            quads_out, quads_in = [], []
            for k in range(len(ss) - 1):
                for l in range(len(yy) - 1):
                    sa, sb, ya, yb = ss[k], ss[k + 1], yy[l], yy[l + 1]
                    quad_out = np.array([pt(sa, ya, out_off), pt(sb, ya, out_off),
                                         pt(sb, yb, out_off), pt(sa, yb, out_off)])
                    quad_in = np.array([pt(sa, ya, in_off), pt(sa, yb, in_off),
                                        pt(sb, yb, in_off), pt(sb, ya, in_off)])
                    quads_out.append(quad_out)
                    quads_in.append(quad_in)
            mesh.add_flat_quads(name + " net", np.array(quads_out), MAT["gel_lime"])
            mesh.add_flat_quads(name + " net back", np.array(quads_in), MAT["gel_mint"])

            # rims wherever the neighbour cell is a hole or outside
            for di, dj, side in ((-1, 0, "s0"), (1, 0, "s1"), (0, -1, "y0"), (0, 1, "y1")):
                if is_gel(i + di, j + dj):
                    continue
                if side == "s0":
                    pts = [(a, yy[m]) for m in range(len(yy) - 1)]
                    pairs = [(a, yy[m], a, yy[m + 1]) for m in range(len(yy) - 1)]
                elif side == "s1":
                    pairs = [(b, yy[m], b, yy[m + 1]) for m in range(len(yy) - 1)]
                elif side == "y0":
                    pairs = [(ss[m], c, ss[m + 1], c) for m in range(len(ss) - 1)]
                else:
                    pairs = [(ss[m], d, ss[m + 1], d) for m in range(len(ss) - 1)]
                rq = []
                for (sa, ya, sb, yb) in pairs:
                    rq.append([pt(sa, ya, out_off), pt(sb, yb, out_off),
                               pt(sb, yb, in_off), pt(sa, ya, in_off)])
                mesh.add_flat_quads(name + " net rim", np.array(rq), MAT["gel_lime"])


def net_strands(mesh, surf, topf, s0, s1, y0, y1, off, name):
    """Rounded strands over the whole cell: 5 verticals and 4 horizontals."""
    top = float(topf((s0 + s1) / 2.0)) if not np.isscalar(topf((s0 + s1) / 2.0)) else float(topf((s0 + s1) / 2.0))
    yy = np.linspace(max(y0, 0.0), min(y1, PANEL_H), 26)
    for c in STRANDS_S:
        if not (s0 - 1.0 <= c <= s1 + 1.0):
            continue
        keep = yy <= (topf(np.full_like(yy, c)) - 2.0)
        if keep.sum() < 2:
            continue
        strand(mesh, f"{name} strand s{c:.0f}", surf, np.full_like(yy[keep], c), yy[keep],
               off, MAT["gel_lime"])
    ss = np.linspace(max(s0, 0.0), min(s1, PANEL_W), 40)
    for c in STRANDS_Y:
        keep = (ss >= s0 + HALF) & (ss <= s1 - HALF)
        if keep.sum() < 2:
            continue
        ok = c <= (topf(ss[keep]) - 2.0)
        if ok.sum() < 2:
            continue
        strand(mesh, f"{name} strand y{c:.0f}", surf, ss[keep][ok], np.full_like(ss[keep][ok], c),
               off, MAT["gel_lime"])


def liner_sheet(mesh, surf, topf, name):
    """The woven skin-contact liner (proposed in H1.38), 1.2 mm inside the gel."""
    off = -(GEL_T / 2 + 1.2)
    S = np.linspace(10.0, PANEL_W - 10.0, 74)
    H = np.maximum(topf(S) - 8.0, 12.0)
    V = np.linspace(0, 1, 44)
    rows = []
    for i, s in enumerate(S):
        rows.append(surf.point(np.full_like(V, s), V * H[i], off))
    P = np.stack(rows)
    Nr = np.repeat(surf.normal(S)[:, None, :], len(V), axis=1)
    mesh.add_grid(name, P, Nr, MAT["liner"])


def binder(mesh, surf, topf, side_name):
    hem = np.linspace(0, PANEL_W, 120)
    right = np.linspace(0, float(topf(PANEL_W)), 40)
    top = np.linspace(PANEL_W, 0, 220)
    left = np.linspace(float(topf(0)), 0, 30)
    path_s = np.concatenate([hem, np.full_like(right, PANEL_W), top, np.full_like(left, 0.0)])
    path_y = np.concatenate([np.zeros_like(hem), right, topf(top), left])
    P = surf.point(path_s, path_y, 0.0)
    N = surf.normal(path_s)
    t = np.gradient(P, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    m = np.cross(N, t)
    m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-12
    centre = P + m * (STRAND / 2) + N * (GEL_T / 2)
    strip(mesh, f"{side_name} binder", centre, N, STRAND / 2, GEL_T / 2, MAT["gel_mint"])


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
    box(mesh, "V-20 dock pocket", p + n * 1.0, (CORE[0] + 3, CORE[1] + 3, 2.0), MAT["charcoal"],
        axes=axes)
    box(mesh, "V-20 core module", p + n * (CORE[2] / 2), CORE, MAT["black_soft"], axes=axes)
    # state light on the module face (observed: one black module at the sternum)
    box(mesh, "V-20 module light", p + n * (CORE[2] + 0.2) + up * 14.0,
        (7.0, 3.0, 0.6), MAT["led_glow"], axes=axes)
    # narrow strap over the shoulder (d-v-018)
    ss = np.linspace(y_c - CORE[1] / 2, 300.0, 18)
    ss = ss[ss < float(top_front(np.array([s_c]))[0])]
    strip(mesh, "V-20 core strap", surf.point(np.full_like(ss, s_c), ss, off + 0.8),
           surf.normal(np.full_like(ss, s_c)), 12.5, 1.0, MAT["charcoal"])
    # the bus runs down the sternum strand and branches to the node columns
    ys = np.linspace(70.0, y_c - CORE[1] / 2, 30)
    strip(mesh, "V-20 bus down", surf.point(np.full_like(ys, s_c), ys, off + 0.45),
           surf.normal(np.full_like(ys, s_c)), 3.0, 0.28, MAT["flex_bus"])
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


def theta_of_u(u):
    u = (np.asarray(u, float) + CIRC / 2) % CIRC - CIRC / 2
    return np.interp(u, _U, _TH)


def point_u(u, y, off=0.0):
    th = theta_of_u(u)
    k = taper(y)
    return np.stack([(A * k + off) * np.sin(th), np.broadcast_to(y, np.shape(th)),
                     (B * k + off) * np.cos(th)], -1)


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


def shoulder_bridge(mesh, seam_front_u, seam_back_u, name):
    """The 55 mm shoulder strap, lying on the shoulder edge of both panels.

    The strap starts and ends on each panel's own top edge, so it follows the
    shoulder slope instead of bridging over it like a handle.
    """
    d = np.linspace(45.0, 88.0, 12)
    t = np.linspace(0.0, 1.0, 20)
    arch = 2.0
    rows = []
    for dd in d:
        s_f = seam_front_u + dd
        s_b = seam_back_u - dd
        front = point_u(s_f, float(np.asarray(top_front(s_f)).reshape(-1)[0]))
        back = point_u(s_b, float(np.asarray(top_back(s_b)).reshape(-1)[0]))
        row = []
        for tt in t:
            p = front * (1 - tt) + back * tt
            p[1] += arch * math.sin(math.pi * tt)
            row.append(p)
        rows.append(row)
    P = np.array(rows)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    flip = (N @ np.array([0, 1.0, 0])) < 0
    N[flip] *= -1
    band(mesh, name, P, N, GEL_T / 2, MAT["gel_lime"])


def torso_form(mesh):
    """A neutral display form, 6 mm inside the gel. Not a product part."""
    ys = np.linspace(-45.0, 334.0, 52)
    th = np.linspace(0, 2 * math.pi, 96)
    rows = []
    for y in ys:
        k = taper(y) * (1.0 - 0.52 * smooth((y - 292.0) / 42.0))
        if y < 0:
            k *= 1.0 - 0.30 * smooth((-y) / 45.0)
        rows.append(np.stack([(A * k - 6.0) * np.sin(th), np.full_like(th, y),
                              (B * k - 6.0) * np.cos(th)], -1))
    P = np.array(rows)
    N = np.stack([P[:, :, 0], np.zeros_like(P[:, :, 1]), P[:, :, 2]], -1)
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    mesh.add_grid("display form (not a product part)", P, N, MAT["form_grey"])
    # a neck stub, so the form reads as a torso and not as an egg
    cylinder(mesh, "display form neck", (0.0, 318.0, 0.0), (0.0, 336.0, 0.0), 56.0,
             MAT["form_grey"], seg=48, caps=True, dome=26.0)
    fan_normal(mesh, "display form bottom", P[0], [0, -1, 0], MAT["form_grey"])


def panel(mesh, surf, topf, side_name):
    binder(mesh, surf, topf, side_name)
    liner_sheet(mesh, surf, topf, side_name + " liner")
    cols = [(-6.0, 275.0), (263.0, 544.0)]
    rows = [(-6.0, 171.0), (159.0, 336.0)]
    # the four cast segments are laid over each other at the 12 mm laps, so each
    # segment's strands run 6 mm past the segment edge and meet their neighbour
    for ci, (s0, s1) in enumerate(cols):
        for ri, (y0, y1) in enumerate(rows):
            off = (0.4 if ci else 0.0) + (0.4 if ri else 0.0)
            net_strands(mesh, surf, topf, max(s0 - LAP / 2, 0.0), min(s1 + LAP / 2, PANEL_W),
                        max(y0 - LAP / 2, 0.0), min(y1 + LAP / 2, PANEL_H), off,
                        f"{side_name} V-0{1 + ci * 2 + ri}-{ci}{ri}")
    for s_c in (153.0, 245.0, 337.0):
        for y_c in (90.0, 165.0):
            node(mesh, surf, s_c, y_c, side_name)


def build(with_form=False):
    m = Mesh()
    panel(m, Surface(u0=-245.0), top_front, "V-01 front panel")
    panel(m, Surface(u0=245.0), top_back, "V-02 back panel")
    shoulder_bridge(m, -245.0, 735.0, "V-01/V-02 shoulder strap A")
    shoulder_bridge(m, 245.0, 245.0, "V-01/V-02 shoulder strap B")
    core(m, Surface(u0=-245.0))
    closure(m, -245.0, "V-03 closure left")
    closure(m, 245.0, "V-04 closure right")
    if with_form:
        torso_form(m)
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
    img = render(m, camera(W, Hh), W, Hh, ss=ss, label="vest")
    save_png(img, out)
    return m


if __name__ == "__main__":
    main(sys.argv[1:])
