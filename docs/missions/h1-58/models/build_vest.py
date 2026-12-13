"""H1.58 LÉLU Slime Vest: assembled low-detail model, from docs/missions/h1-38.

Every dimension names its row in SLIME-VEST-SPEC.md:
  d-v-101 chest circumference 980 mm     proposed
  d-v-102 centre-front length 330 mm     proposed
  d-v-103 side seam height 250 mm        proposed
  d-v-104 shoulder strap width 55 mm     proposed
  d-v-105 armhole depth 240 mm           proposed  (see the flag below)
  d-v-106 neckline width 170 mm          proposed
  d-v-107 strand width 16 mm             proposed
  d-v-109 gel skin thickness 3.5 mm      proposed
  d-v-111 node diameter 34 mm            proposed
  d-v-112 node height 11 mm, proud 4     proposed
  d-v-113 node pitch, front 92 mm        proposed
  d-v-114/5/6 core module 25 x 45 x 14   proposed
  d-v-123/4 electrode dome 9 mm, 0.8 out proposed
  d-v-138 lap 12 mm                      derived
  d-v-139/140 segment 281 x 177 mm       derived
  panel 538 x 330 mm, four segments      derived (2 x 2 grid)

Flag: d-v-105 armhole depth 240 mm cannot hold with d-v-103 seam height 250 mm
on a 330 mm long vest. The model uses the seam-governed armhole, cut from
250 mm up to the shoulder, and PROGRESS.md records the conflict.

Run:  python3 build_vest.py --width 1600 --height 2000
"""

import math
import sys

import numpy as np

from lelu_geometry import box, cylinder, fan_normal, torus, write_glb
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
DOME_D = 9.0        # d-v-123
DOME_OUT = 0.8      # d-v-124
PANEL_W = 538.0     # finished 490 + one 48 mm side-seam lap (d-v-seam-width)
PANEL_H = 330.0
SEAM_W = 48.0       # d-v-seam-width
SEG_W, SEG_H, LAP = 281.0, 177.0, 12.0   # d-v-139, d-v-140, d-v-138

# torso section, derived from the 980 mm circumference with a proposed 0.5
# depth-to-width ratio (no chest depth row exists in H1.38: unresolved)
DEPTH_RATIO = 0.5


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
_U = _CUM - _CUM[len(_TH) // 2]          # arc length measured from the front centre


def taper(y):
    """Shoulder taper above the 250 mm side seam (proposed: no H1.38 row states it).

    A garment that hangs to the shoulder narrows there; without this the vest is a
    barrel. The 0.22 figure is a modelling choice and is flagged in PROGRESS.md.
    """
    y = np.asarray(y, float)
    return 1.0 - 0.22 * smooth((y - SEAM_H) / 80.0)


class Surface:
    """Maps flat panel coordinates (s along the width, y up) onto the torso."""

    def __init__(self, u0):
        self.u0 = u0

    def theta(self, s):
        u = self.u0 + (np.asarray(s, float) - SEAM_W)
        u = (u + CIRC / 2) % CIRC - CIRC / 2      # wrap into (-490, 490]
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


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def seam_distance(s):
    """Distance from the nearer side seam, in mm of flat panel width."""
    s = np.asarray(s, float)
    return np.clip(np.minimum(s - SEAM_W, PANEL_W - s), 0.0, None)


def top_edge(s, neck_y):
    """Top edge of a panel, stated from the side seam inward.

    d 0-45     armhole scoop, from the 250 mm seam top to the shoulder line
    d 45-100   55 mm shoulder strap (d-v-104)
    d 100-150  shoulder to neckline
    d > 150    neckline (d-v-106 is 170 mm of opening across the centre)
    """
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


def ribbon(mesh, name, pts, nrms, half_w, half_t, mat):
    """A strip following a 3D path on the torso: width in the surface, thickness out."""
    pts = np.asarray(pts, float)
    nrms = np.asarray(nrms, float)
    t = np.gradient(pts, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    m = np.cross(nrms, t)
    m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-12
    quads = []
    for i in range(len(pts) - 1):
        for k in range(4):
            a = [pts[i] - m[i] * half_w, pts[i] + m[i] * half_w,
                 pts[i] + nrms[i] * half_t, pts[i] - nrms[i] * half_t]
            b = [pts[i + 1] - m[i + 1] * half_w, pts[i + 1] + m[i + 1] * half_w,
                 pts[i + 1] + nrms[i + 1] * half_t, pts[i + 1] - nrms[i + 1] * half_t]
            quads.append([a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]])
    mesh.add_flat_quads(name, np.array(quads), mat)


def panel(mesh, surf, topf, side_name, seg_offset):
    """One gel panel: border binder plus four cast segments of interior web."""
    # --- boundary path, inset by half the strand so the outer edge is the silhouette
    hem = np.linspace(0, PANEL_W, 90)
    right = np.linspace(0, float(topf(PANEL_W)), 40)
    top = np.linspace(PANEL_W, 0, 160)
    left = np.linspace(float(topf(0)), 0, 30)
    path_s = np.concatenate([hem, np.full_like(right, PANEL_W), top,
                             np.full_like(left, 0.0)])
    path_y = np.concatenate([np.zeros_like(hem), right, topf(top), left])
    inner = 0.0
    ps, py = path_s, path_y
    P = surf.point(ps, py, 0.0)
    N = surf.normal(ps)
    # pull the strip inside the panel so its outer edge sits on the boundary
    m = np.cross(N, np.gradient(P, axis=0) / (np.linalg.norm(np.gradient(P, axis=0), axis=1,
                                                              keepdims=True) + 1e-12))
    m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-12
    centre = P + m * (STRAND / 2) + N * GEL_T / 2
    ribbon(mesh, f"{side_name} binder", centre, N, STRAND / 2, GEL_T / 2, MAT["gel_mint"])

    # --- four cast segments, each 281 x 177 with a 12 mm lap
    cols = [(-6.0, 275.0), (263.0, 544.0)]
    rows = [(-6.0, 171.0), (159.0, 336.0)]
    strands_s = [61.0, 153.0, 245.0, 337.0, 429.0]
    strands_y = [30.0, 90.0, 165.0, 240.0]
    for ci, (s0, s1) in enumerate(cols):
        for ri, (y0, y1) in enumerate(rows):
            s0c, s1c = max(s0, 0.0), min(s1, PANEL_W)
            y0c, y1c = max(y0, 0.0), min(y1, PANEL_H)
            off = GEL_T * 0.5 + (0.4 if ci else 0.0) + (0.4 if ri else 0.0)
            name = f"V-0{1 + ci * 2 + ri} cast segment {ci}{ri}"
            # vertical strands
            for s_c in strands_s:
                if not (s0c - 1e-6 <= s_c <= s1c + 1e-6):
                    continue
                ys = np.linspace(y0c + STRAND / 2, y1c - STRAND / 2, 26)
                ys = ys[ys < topf(s_c) - STRAND / 2]
                if len(ys) < 3:
                    continue
                ss = np.full_like(ys, s_c)
                ribbon(mesh, name + f" web v{s_c:.0f}", surf.point(ss, ys, off), surf.normal(ss),
                       STRAND / 2, GEL_T / 2, MAT["gel_lime"])
            # horizontal strands
            for y_c in strands_y:
                if not (y0c + STRAND <= y_c <= y1c - STRAND):
                    continue
                ss = np.linspace(s0c + STRAND / 2, s1c - STRAND / 2, 30)
                ss = ss[(topf(ss) > y_c + STRAND / 2)]
                if len(ss) < 3:
                    continue
                ys = np.full_like(ss, y_c)
                ribbon(mesh, name + f" web h{y_c:.0f}", surf.point(ss, ys, off), surf.normal(ss),
                       STRAND / 2, GEL_T / 2, MAT["gel_lime"])

    # --- six nodes on the front: 3 columns at the 92 mm pitch, two rows
    for s_c in (153.0, 245.0, 337.0):
        for y_c in (90.0, 165.0):
            node(mesh, surf, s_c, y_c, side_name)


def node(mesh, surf, s_c, y_c, side_name):
    off = GEL_T / 2
    p = surf.point(s_c, y_c, off)
    n = surf.normal(s_c)
    n /= np.linalg.norm(n)
    # bezel ring and body: 34 mm across, 11 mm tall, 4 mm proud
    cylinder(mesh, f"{side_name} node {s_c:.0f},{y_c:.0f}",
             p - n * (NODE_H - NODE_PROUD), p + n * NODE_PROUD, NODE_D / 2, MAT["charcoal"],
             seg=30, caps=True)
    # two electrode domes, one per polarity (d-v-123)
    e1 = np.cross(n, [0, 1.0, 0])
    e1 /= np.linalg.norm(e1) + 1e-12
    for k in (-1, 1):
        c = p + n * NODE_PROUD + e1 * (k * NODE_D * 0.22)
        cylinder(mesh, f"{side_name} electrode {s_c:.0f},{y_c:.0f}",
                 c, c + n * DOME_OUT, DOME_D / 2, MAT["steel"], seg=18, dome=0.6)


def band(mesh, name, P, N, ht, mat):
    """A solid strip through a sampled surface: two faces and four rims."""
    Po = P + N * ht
    Pi = P - N * ht
    mesh.add_grid(name, Po, N, mat)
    mesh.add_grid(name + "_in", Pi, -N, mat)

    def strip(A, B):
        return np.stack([A[:-1], A[1:], B[1:], B[:-1]], 1)

    mesh.add_flat_quads(name + "_r0", strip(Po[:, 0], Pi[:, 0]), mat)
    mesh.add_flat_quads(name + "_r1", strip(Po[:, -1], Pi[:, -1]), mat)
    mesh.add_flat_quads(name + "_r2", strip(Po[0, :], Pi[0, :]), mat)
    mesh.add_flat_quads(name + "_r3", strip(Po[-1, :], Pi[-1, :]), mat)


def theta_of_u(u):
    u = (np.asarray(u, float) + CIRC / 2) % CIRC - CIRC / 2
    return np.interp(u, _U, _TH)


def point_u(u, y, off=0.0):
    th = theta_of_u(u)
    k = taper(y)
    return np.stack([(A * k + off) * np.sin(th), np.broadcast_to(y, np.shape(th)),
                     (B * k + off) * np.cos(th)], -1)


def shoulder_bridge(mesh, seam_front_u, seam_back_u, name):
    """The 55 mm shoulder strap that joins the front panel to the back panel."""
    d = np.linspace(45.0, 100.0, 12)
    t = np.linspace(0.0, 1.0, 16)
    arch = 18.0
    rows = []
    for dd in d:
        front = point_u(seam_front_u + dd, LEN)
        back = point_u(seam_back_u - dd, LEN)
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


def core(mesh, surf):
    """The electronics mass: 25 x 45 x 14 mm module on its dock at the sternum."""
    s_c, y_c = 245.0, 205.0
    off = GEL_T / 2
    p = surf.point(s_c, y_c, off)
    n = surf.normal(s_c)
    n = n / np.linalg.norm(n)
    up = np.array([0.0, 1.0, 0.0])
    right = np.cross(up, n)
    right /= np.linalg.norm(right)
    box(mesh, "V-20 core module", p + n * (CORE[2] / 2), CORE, MAT["black_soft"],
        axes=np.stack([right, up, n], 1))
    box(mesh, "V-20 dock pocket", p + n * 1.0, (CORE[0] + 3, CORE[1] + 3, 2.0),
        MAT["charcoal"], axes=np.stack([right, up, n], 1))
    # narrow strap over the shoulder (d-v-018 strap width over core width)
    ss = np.linspace(y_c - CORE[1] / 2, 305.0, 16)
    ss = ss[ss < float(top_front(np.array([s_c]))[0])]
    yy = ss
    xx = np.full_like(yy, s_c)
    ribbon(mesh, "V-20 core strap", surf.point(xx, yy, off + 0.6), surf.normal(xx),
           12.5, 1.0, MAT["charcoal"])


def torso_form(mesh):
    """A neutral display form, 6 mm inside the gel. Not a product part.

    It carries no H1.38 dimension and is excluded from vest.glb. It exists only so
    the render shows a garment rather than an open cage.
    """
    ys = np.linspace(-45.0, 316.0, 46)
    th = np.linspace(0, 2 * math.pi, 96)
    rows = []
    for y in ys:
        k = taper(y) * (1.0 - 0.55 * smooth((y - 296.0) / 40.0))
        if y < 0:
            k *= 1.0 - 0.30 * smooth((-y) / 45.0)
        rows.append(np.stack([(A * k - 6.0) * np.sin(th), np.full_like(th, y),
                              (B * k - 6.0) * np.cos(th)], -1))
    P = np.array(rows)
    N = np.stack([P[:, :, 0], np.zeros_like(P[:, :, 1]), P[:, :, 2]], -1)
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    mesh.add_grid("display form (not a product part)", P, N, MAT["form_grey"])
    fan_normal(mesh, "display form top", P[-1], [0, 1, 0], MAT["form_grey"])
    fan_normal(mesh, "display form bottom", P[0], [0, -1, 0], MAT["form_grey"])


def build(with_form=False):
    m = Mesh()
    panel(m, Surface(u0=-245.0), top_front, "V-01 front panel", None)
    panel(m, Surface(u0=245.0), top_back, "V-02 back panel", None)
    # seam A is u = -245, seam B is u = +245; each panel is 245 mm from both
    shoulder_bridge(m, -245.0, 735.0, "V-01/V-02 shoulder strap A")
    shoulder_bridge(m, 245.0, 245.0, "V-01/V-02 shoulder strap B")
    core(m, Surface(u0=-245.0))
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
    m = build(with_form=True).build()   # the form is display only; vest.glb has none
    print(f"  torso section {2 * A:.1f} x {2 * B:.1f} mm, circumference "
          f"{ellipse_perimeter(A, B):.1f} mm")
    img = render(m, camera(W, Hh), W, Hh, ss=ss, label="vest")
    save_png(img, out)
    return m


if __name__ == "__main__":
    main(sys.argv[1:])
