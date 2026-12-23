"""H1.58 B2 round 16: the vest's front panel IS the cleaned mask.

    the mask is the plan shape; every white pixel is gel, every black bay is an
    opening. Bays appear by construction, at the sheet's own size and position.

`mask_panel(mesh, surf)` places the mask on the torso: column i -> arc position s
on the body's surface, row j -> height y, both at the sheet's scale of
0.765 mm per mask pixel. The gel stands 12 mm off the torso on the front face
and thins to 5 mm at a bay's rim; a back face at 0.5 mm closes the solid.

Smooth: the mask's edge is a pixel stair, so the gel field is blurred by a
Gaussian of 1.3 px (about 1 mm) twice before it is sampled.
"""
import json
import os

import numpy as np
from PIL import Image, ImageFilter

import ref_mask as R

HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, "..", "reference")
SHEET = os.path.join(REF, "lelu-vest-sheet.png")
HAND = os.path.join(REF, "lelu-vest-mask.png")

PX_MM = 0.765          # 1 mask px in mm: 631.2 mm over 825 px
STEP = 2               # grid step in mask px
Y_TOP = 240.0          # the shoulder line, mm
Y_HEM = 20.0           # the panel's hem on the torso, mm
TORSO_ROWS = 0.70      # mask rows 0..70 % are the torso; 70..100 % are the drips
S_CENTRE = 245.0       # the front panel's centre in s
T_FRONT = 12.0         # gel thickness off the torso at the front face
T_RIM = 5.0            # ... thinning to this at a bay's rim
T_BACK = 0.5
SMOOTH_RADIUS = 1.3    # px, about 1 mm
SMOOTH_PASSES = 2

MASK_PANEL_STATS = {}


def cleaned_mask():
    """Gel colour intersected with the hand cut: the vest alone, cropped to its box."""
    x0, y0, x1, y1 = R.BOX
    img = np.asarray(Image.open(SHEET).convert("RGB"), float) / 255.0
    hand = np.asarray(Image.open(HAND).convert("L")) > 127
    gel = R.green(img)[y0:y1, x0:x1] & hand
    ys, xs = np.nonzero(gel)
    return gel[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def smooth_field(gel, passes=SMOOTH_PASSES):
    """Blur the pixel stair to about 1 mm, twice, and return 0..1."""
    f = (gel * 255).astype(np.uint8)
    im = Image.fromarray(f)
    for _ in range(passes):
        im = im.filter(ImageFilter.GaussianBlur(SMOOTH_RADIUS))
    return np.asarray(im, float) / 255.0


def grid_of(field, step=STEP):
    """Sample the smoothed field on the build grid: True = gel."""
    return field[::step, ::step] >= 0.5


def torso_arc(y):
    """Arc width of the torso's front at a height, mm, from the body's own shape."""
    import build_vest as BV
    kx, kz = BV.shape(y)
    k0 = 1.0
    return 490.0 * ((BV.A * kx + BV.B * kz) / (BV.A * k0 + BV.B * k0))


def map_to_body(mask_shape, ni, nj, step=STEP):
    """Row -> height, column -> arc position on the torso; drips continue below the hem."""
    h_px, w_px = mask_shape
    jj = np.arange(nj, dtype=float)
    y = Y_TOP - (jj * step) * (Y_TOP - Y_HEM) / (TORSO_ROWS * h_px)
    arc = torso_arc(np.clip(y, Y_HEM, Y_TOP))
    ii = np.arange(ni, dtype=float) * step
    s = S_CENTRE + (ii[None, :] - w_px / 2.0) * (arc[:, None] / w_px)
    Y = np.repeat(y[:, None], ni, axis=1)
    return s, Y


def _dist_to_edge(S):
    """Grid-step distance from each solid sample to the nearest non-solid one."""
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


def mask_panel(mesh, surf, name="V-01 front panel", mat_front=None, mat_edge=None):
    """Build the gel front from the cleaned mask and return its stats."""
    import build_vest as BV
    mat_front = mat_front or BV.MAT["gel_neon"]
    mat_edge = mat_edge or BV.MAT["gel_deep"]

    mask = cleaned_mask()
    field = smooth_field(mask)
    S = grid_of(field)
    nj, ni = S.shape
    dist = _dist_to_edge(S)
    # thickness: 5 mm at the rim, 12 mm from 3 grid steps (about 9 mm) in
    t = T_RIM + (T_FRONT - T_RIM) * np.clip(dist / 3.0, 0.0, 1.0)

    ss, yy = map_to_body(mask.shape, ni, nj)
    Nrm = surf.normal(ss, yy)
    Nrm /= np.linalg.norm(Nrm, axis=-1, keepdims=True) + 1e-12
    Pf = surf.point(ss, yy, t)
    Pb = surf.point(ss, yy, T_BACK)

    cell = S[:-1, :-1] & S[:-1, 1:] & S[1:, :-1] & S[1:, 1:]
    cj, ci = np.nonzero(cell)
    Qf, Nf, Qb, Nb, Qw, Nw = [], [], [], [], [], []
    for j, i in zip(cj, ci):
        Qf.append([Pf[j, i], Pf[j, i + 1], Pf[j + 1, i + 1], Pf[j + 1, i]])
        Nf.append([Nrm[j, i], Nrm[j, i + 1], Nrm[j + 1, i + 1], Nrm[j + 1, i]])
        Qb.append([Pb[j + 1, i], Pb[j + 1, i + 1], Pb[j, i + 1], Pb[j, i]])
        Nb.append([-Nrm[j + 1, i], -Nrm[j + 1, i + 1], -Nrm[j, i + 1], -Nrm[j, i]])

    def solid_cell(j, i):
        return 0 <= j < cell.shape[0] and 0 <= i < cell.shape[1] and cell[j, i]

    for j, i in zip(cj, ci):
        if not solid_cell(j - 1, i):   # top wall
            Qw.append([Pf[j, i], Pf[j, i + 1], Pb[j, i + 1], Pb[j, i]])
            Nw.append([Nrm[j, i], Nrm[j, i + 1], Nrm[j, i + 1], Nrm[j, i]])
        if not solid_cell(j + 1, i):   # bottom wall
            Qw.append([Pf[j + 1, i + 1], Pf[j + 1, i], Pb[j + 1, i], Pb[j + 1, i + 1]])
            Nw.append([Nrm[j + 1, i + 1], Nrm[j + 1, i], Nrm[j + 1, i], Nrm[j + 1, i + 1]])
        if not solid_cell(j, i - 1):   # left wall
            Qw.append([Pf[j + 1, i], Pf[j, i], Pb[j, i], Pb[j + 1, i]])
            Nw.append([Nrm[j + 1, i], Nrm[j, i], Nrm[j, i], Nrm[j + 1, i]])
        if not solid_cell(j, i + 1):   # right wall
            Qw.append([Pf[j, i + 1], Pf[j + 1, i + 1], Pb[j + 1, i + 1], Pb[j, i + 1]])
            Nw.append([Nrm[j, i + 1], Nrm[j + 1, i + 1], Nrm[j + 1, i + 1], Nrm[j, i + 1]])

    Qf, Nf = np.array(Qf), np.array(Nf)
    Qb, Nb = np.array(Qb), np.array(Nb)
    mesh.add_quads(name + " mask front", Qf, Nf, mat_front)
    mesh.add_quads(name + " mask back", Qb, Nb, mat_edge)
    if Qw:
        mesh.add_quads(name + " mask wall", np.array(Qw), np.array(Nw), mat_edge)

    # watertight: count every edge of the closed surface; each must appear twice
    edges = {}
    allq = [Qf, Qb] + ([np.array(Qw)] if Qw else [])
    for Q in allq:
        for q in Q:
            for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
                k = tuple(sorted((tuple(np.round(q[a], 4)), tuple(np.round(q[b], 4)))))
                edges[k] = edges.get(k, 0) + 1
    open_edges = sum(1 for v in edges.values() if v != 2)

    # every bay of the cleaned mask must be an opening in the built mesh
    bays = bay_map(mask)
    opened = 0
    for bx, by, _area in bays:
        ii, jj = int(round(bx / STEP)), int(round(by / STEP))
        if 0 <= jj < nj and 0 <= ii < ni and not S[jj, ii]:
            opened += 1
    MASK_PANEL_STATS.clear()
    MASK_PANEL_STATS.update(
        grid=[int(ni), int(nj)], solid_cells=int(S.sum()),
        quads_front=int(len(Qf)), quads_back=int(len(Qb)), quads_wall=int(len(Qw)),
        vertices=int(len(Qf) * 4 + len(Qb) * 4 + len(Qw) * 4),
        open_edges=int(open_edges),
        bays=len(bays), bays_open_in_mesh=int(opened),
        thickness=[T_RIM, T_FRONT, T_BACK],
        torso_h_mm=Y_TOP - Y_HEM, torso_rows=TORSO_ROWS,
        radius_mm=[round(float((__import__("build_vest").A * __import__("build_vest").shape(yy_)[0])), 1) for yy_ in (Y_TOP, 120.0, Y_HEM)],
        grid_step_px=STEP, smooth_passes=SMOOTH_PASSES, smooth_radius_px=SMOOTH_RADIUS,
    )
    return S, bays


def bay_map(mask):
    """Bay centres of the cleaned mask, in mask pixels (the round-15 rule)."""
    im = Image.fromarray((mask * 255).astype(np.uint8))
    closed = np.asarray(im.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))) > 127
    filled = R.fill_holes(closed, step=1)
    v = filled & ~closed
    out, todo = [], v.copy()
    h, w = v.shape
    while todo.any():
        ys, xs = np.nonzero(todo)
        y0, x0 = int(ys[0]), int(xs[0])
        st, c, sx, sy = [(y0, x0)], 0, 0, 0
        while st:
            y, x = st.pop()
            if not (0 <= y < h and 0 <= x < w) or not todo[y, x]:
                continue
            todo[y, x] = False
            c += 1
            sx += x
            sy += y
            st += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
        if c >= 150:
            out.append((sx / c, sy / c, c))
    out.sort(key=lambda t: -t[2])
    return out
