"""H1.58 B2 round 18: the tall display form, and the mask on it at true scale.

The old form was 220 mm from shoulder to hem; the sheet's vest is 631 mm tall at
a 418 mm chest, so the mask could only be squashed. This builds the form to the
sheet's own measure and puts the mask on it at 0.765 mm per pixel.

    shoulder y = 240   chest y = 206   waist y = -34   hem y = -391   (631 mm)

The mask's own box is 477 x 631 mm, so its rows run from the shoulder line to
the hem with nothing stretched: drips included, they reach the form's hem.
"""
import numpy as np
from PIL import Image, ImageFilter

import mask_panel as MP

Y_TOP = 240.0
Y_HEM = -391.0
PX = 0.765
S_CENTRE = 245.0
KNOTS_Y = [240.0, 206.0, 100.0, -34.0, -200.0, -300.0, -391.0]
KNOTS_W = [370.0, 418.0, 400.0, 360.0, 372.0, 380.0, 382.0]   # front width across x, mm

T_FRONT, T_RIM, T_BACK = 12.0, 5.0, 0.5
STEP = 2
SMOOTH_RADIUS = 2.0
SMOOTH_PASSES = 2
FORM_STATS = {}


_MASK_HALF = None


def _mask_extent(y):
    """Half width of the cleaned mask at a height, mm (true scale, 0.765 mm/px)."""
    global _MASK_HALF
    if _MASK_HALF is None:
        m = MP.cleaned_mask()
        h, w = m.shape
        xs = np.arange(w)[None, :]
        has = m.any(1)
        left = np.where(has, np.argmax(m, axis=1), w / 2.0)
        right = np.where(has, w - 1 - np.argmax(m[:, ::-1], axis=1), w / 2.0)
        half = np.maximum(right - w / 2.0, w / 2.0 - left) * PX
        ys = Y_TOP - np.arange(h) * PX
        half = half[::-1].copy()
        k = 25                      # rolling max over about +/- 38 mm, so the form keeps shoulders
        pad = np.pad(half, k, mode="edge")
        half = np.array([pad[i:i + 2 * k + 1].max() for i in range(len(half))])
        _MASK_HALF = (ys[::-1], half)
    return np.interp(y, _MASK_HALF[0], _MASK_HALF[1])


def width(y):
    y = np.asarray(y, float)
    # round 21: round 19's depth profile exactly; the extra width is added in x
    # only, by width_body(), so the drip bands come back
    prof = np.interp(-y, [-v for v in KNOTS_Y], KNOTS_W)
    return np.minimum(prof, 2.0 * _mask_extent(y) - 8.0)


def width_body(y):
    """The body's own front width: the mask's extent plus 40 mm, x only."""
    return np.maximum(2.0 * np.asarray(_mask_extent(y), float) + 40.0, width(y))


def depth(y):
    return 0.52 * width(y)


def tall_point(s, y, off=0.0):
    """x is the mask's own x at true scale; z is the body's depth at that (x, y).

    The front view is therefore exactly the mask's silhouette at every height,
    while the gel still wraps round the chest and waist in the side view.
    """
    y = np.asarray(y, float)
    x = np.asarray(s, float) - S_CENTRE
    wx, wz = width(y) / 2.0, depth(y) / 2.0
    q = np.clip(np.abs(x) / np.maximum(wx, 1.0), 0.0, 1.0)
    z = wz * np.sqrt(np.maximum(0.0, 1.0 - q * q))
    z = np.where(np.abs(x) > wx, 0.0, z)
    return np.stack([x, y, z + off], -1)


def tall_normal(s, y):
    y = np.asarray(y, float)
    x = np.asarray(s, float) - S_CENTRE
    wx, wz = width(y) / 2.0, depth(y) / 2.0
    q = np.clip(np.abs(x) / np.maximum(wx, 1.0), 0.0, 1.0)
    nx = np.where(np.abs(x) > wx, np.sign(x), q * np.sign(x) / np.maximum(wx, 1.0))
    nz = np.where(np.abs(x) > wx, 0.15, np.sqrt(np.maximum(0.0, 1.0 - q * q)) / np.maximum(wz, 1.0))
    n = np.stack([nx, np.zeros_like(x), nz], -1)
    return n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12)


def build_form(mesh, mat):
    """A plain grey display form, 631 mm from the shoulder line to the hem."""
    ys = np.linspace(Y_HEM, Y_TOP + 34.0, 260)
    th = np.linspace(0, 2 * np.pi, 96)
    rows = []
    for y in ys:
        yy = min(y, Y_TOP)
        slope = 1.0 - 0.55 * np.clip((y - 244.0) / 30.0, 0.0, 1.0)   # shoulder round-off
        rx = (width_body(yy) / 2.0 - 4.0) * slope
        rz = (depth(yy) / 2.0 - 4.0) * slope
        rows.append(np.stack([rx * np.sin(th), np.full_like(th, y),
                              rz * np.cos(th)], -1))
    P = np.array(rows)
    N = np.stack([P[:, :, 0], np.zeros_like(P[:, :, 1]), P[:, :, 2]], -1)
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    mesh.add_grid("display form (not a product part)", P, N, mat)
    FORM_STATS.update(height_mm=Y_TOP - Y_HEM,
                      knots={str(int(y)): float(width(y)) for y in (240, 206, -34, -391)},
                      arcs={str(int(y)): round(float(np.pi * width(y) / 4.0), 1)
                            for y in (240, 206, -34, -391)})
    return P


def _dist(S):
    d = np.zeros(S.shape, float)
    cur = S.copy()
    r = 0
    while cur.any() and r < 12:
        r += 1
        p = np.pad(cur, 1, constant_values=False)
        cur = (p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
               & p[:-2, :-2] & p[:-2, 2:] & p[2:, :-2] & p[2:, 2:])
        d[cur] = r
    return d


def mask_panel_tall(mesh, mat_front, mat_edge):
    mask = MP.cleaned_mask()
    h_px, w_px = mask.shape
    f = Image.fromarray((mask * 255).astype(np.uint8))
    for _ in range(SMOOTH_PASSES):
        f = f.filter(ImageFilter.GaussianBlur(SMOOTH_RADIUS))
    field = np.asarray(f, float) / 255.0
    S = field[::STEP, ::STEP] >= 0.5
    nj, ni = S.shape
    d = _dist(S)
    t = T_RIM + (T_FRONT - T_RIM) * np.clip(d / 4.0, 0.0, 1.0)

    jj, ii = np.meshgrid(np.arange(nj), np.arange(ni), indexing="ij")
    y = Y_TOP - (jj * STEP) * PX                      # true scale, no stretch
    s = S_CENTRE + (ii * STEP - w_px / 2.0) * PX
    Nrm = tall_normal(s, y)
    Pf = tall_point(s, y, t)
    Pb = tall_point(s, y, T_BACK)

    cell = S[:-1, :-1] & S[:-1, 1:] & S[1:, :-1] & S[1:, 1:]
    cj, ci = np.nonzero(cell)
    Qf, Nf, Qb, Nb, Qw, Nw = [], [], [], [], [], []
    for j, i in zip(cj, ci):
        Qf.append([Pf[j, i], Pf[j, i + 1], Pf[j + 1, i + 1], Pf[j + 1, i]])
        Nf.append([Nrm[j, i], Nrm[j, i + 1], Nrm[j + 1, i + 1], Nrm[j + 1, i]])
        Qb.append([Pb[j + 1, i], Pb[j + 1, i + 1], Pb[j, i + 1], Pb[j, i]])
        Nb.append([-Nrm[j + 1, i], -Nrm[j + 1, i + 1], -Nrm[j, i + 1], -Nrm[j, i]])

    def solid(j, i):
        return 0 <= j < cell.shape[0] and 0 <= i < cell.shape[1] and cell[j, i]

    for j, i in zip(cj, ci):
        if not solid(j - 1, i):
            Qw.append([Pf[j, i], Pf[j, i + 1], Pb[j, i + 1], Pb[j, i]])
            Nw.append([Nrm[j, i], Nrm[j, i + 1], Nrm[j, i + 1], Nrm[j, i]])
        if not solid(j + 1, i):
            Qw.append([Pf[j + 1, i + 1], Pf[j + 1, i], Pb[j + 1, i], Pb[j + 1, i + 1]])
            Nw.append([Nrm[j + 1, i + 1], Nrm[j + 1, i], Nrm[j + 1, i], Nrm[j + 1, i + 1]])
        if not solid(j, i - 1):
            Qw.append([Pf[j + 1, i], Pf[j, i], Pb[j, i], Pb[j + 1, i]])
            Nw.append([Nrm[j + 1, i], Nrm[j, i], Nrm[j, i], Nrm[j + 1, i]])
        if not solid(j, i + 1):
            Qw.append([Pf[j, i + 1], Pf[j + 1, i + 1], Pb[j + 1, i + 1], Pb[j, i + 1]])
            Nw.append([Nrm[j, i + 1], Nrm[j + 1, i + 1], Nrm[j + 1, i + 1], Nrm[j, i + 1]])

    Qf, Nf, Qb, Nb = np.array(Qf), np.array(Nf), np.array(Qb), np.array(Nb)
    mesh.add_quads("V-01 front panel mask front", Qf, Nf, mat_front)
    mesh.add_quads("V-01 front panel mask back", Qb, Nb, mat_edge)
    if Qw:
        mesh.add_quads("V-01 front panel mask wall", np.array(Qw), np.array(Nw), mat_edge)

    bays = MP.bay_map(mask)
    opened = sum(1 for bx, by, _a in bays
                 if 0 <= int(round(by / STEP)) < nj and 0 <= int(round(bx / STEP)) < ni
                 and not S[int(round(by / STEP)), int(round(bx / STEP))])
    FORM_STATS.update(quads_front=int(len(Qf)), quads_wall=int(len(Qw)),
                      vertices=int(len(Qf) * 4 + len(Qb) * 4 + len(Qw) * 4),
                      bays=len(bays), bays_open=opened,
                      grid=[int(ni), int(nj)], step_px=STEP,
                      smooth_passes=SMOOTH_PASSES, smooth_radius_px=SMOOTH_RADIUS)
    return S
