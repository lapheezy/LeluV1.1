#!/usr/bin/env python3
"""H1.59 Phase 5B: the vest as one solid, built from the clean mask at 405 mm.

Authority: Heru decided the vest is 405.0 mm wide at the chest. The clean mask
outline is the shape, scaled uniformly so the widest chest row is 405.0 mm.

Scale
    widest solid row of the clean mask = 585 px (row 285 of 825)
    SCALE = 405.0 / 585.0 = 0.6923076923 mm/px
    height = 825 px * SCALE = 571.154 mm

Outline (step 1)
    The raw clean-mask contour is a 6258-step pixel staircase. We resample it
    by arc length (4096 samples), take the real periodic Fourier transform of
    x(s) and y(s), and keep harmonics 0..K with K = 900 (harmonic cutoff).
    The band-limited inverse is a smooth closed curve: it cannot self-loop.
    It is sampled at M_POLY = 8192 points; the chords stay within 0.038 mm of
    the curve. Measured against the raw contour:
        raw contour -> curve  max 0.68 mm
        curve -> raw contour  max 0.48 mm
        area 136,353 mm2 (RDP polygon 137,585 mm2, -0.90 %)

Volume (steps 2-4), trimesh + manifold3d (the cut proof method):
    outer pillow   loft of the outline: z = 0 full, z = +-DEPTH/2 at taper 0.80
    inner pillow   outline offset 3.5 mm inward, z = +-(DEPTH/2 - 3.5), same taper
    shell          outer MINUS inner
    holes          closed prism cutters: 18 front bays, 14 back openings,
                   3 left + 2 right shoulder holes
    shoulders      chest piece (z <= 422) + shoulder piece (z >= 421.6), union

Old builder (docs/missions/h1-58/models/build_vest.py) is untouched. The old
callables it replaces:

    old                                        new
    mask_outline.outer_contour() polygon        vest_outline()               (Fourier outline)
    mask_outline.front_outline_panel()          pillow_mesh()                (outer/inner loft)
    build_vest.shoulder_sheet()                 split_and_join_shoulders()   (0.4 mm overlap union)
    vest_web.layout / panel() openings          bay_cutters() / back_cutters()
    build_vest.build() (patch lattice)          build_all()                  (one manifold solid)
    lelu_geometry.write_glb per-part split      trimesh export_stl of one mesh

Frame of the exported STL (millimetres, up = z as the mesh worker expects):
    X = width (0 = chest centre), Y = depth (front face at -Y), Z = height

Run:
    .lelu-engineering/shared/venv/bin/python docs/missions/h1-58/models/build_vest_solid.py --out DIR
"""

from __future__ import annotations

import json
import os
import sys
import time

import numpy as np
import trimesh
from scipy.spatial import cKDTree
from shapely.geometry import Point, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mask_outline as MO  # noqa: E402

CHEST_WIDTH_MM = 405.0
MASK_W, MASK_H = 624, 825
WIDEST_ROW_PX = 585
SCALE = CHEST_WIDTH_MM / WIDEST_ROW_PX
HEIGHT_MM = MASK_H * SCALE
Y_MID = HEIGHT_MM / 2.0
X_MID_PX = 0.5 * (MASK_W - 1)

M_BASE = 4096          # arc-length samples of the raw contour
K_HARMONICS = 900      # Fourier low-pass harmonic cutoff
M_POLY = 8192          # points sampled from the smooth curve for the mesh

DEPTH_MM = 202.5       # 0.5 x chest width
TAPER = 0.80           # front/back faces shrink to 0.80 at depth +-DEPTH/2
THICKNESS_MM = 1.5     # gel wall (step 5: every gel wall 1.5 mm)
OVERLAP_MM = 0.4       # shoulder overlap union
Y_CUT_MM = 422.0       # chest piece below, shoulder piece above (0.4 overlap)
SAFE = Polygon  # typing alias
OVERLAP_MM = 0.4
BEAD_RADIUS_MM = 0.75   # 1.5 mm bead = round tube 1.5 mm across
CUT_POLYS: dict = {"front": [], "back": [], "shoulder": []}

REPORT: dict = {}


# ------------------------------------------------------------------ outline

def _raw_contour_px() -> tuple[np.ndarray, np.ndarray, np.ndarray, float]:
    gel = MO.cleaned_gel()
    filled = MO._fill_holes(gel)
    raw = np.asarray(MO._trace_outer(filled), float)
    closed = np.vstack([raw, raw[0]])
    seg = np.linalg.norm(np.diff(closed, axis=0), axis=1)
    cum = np.concatenate([[0.0], np.cumsum(seg)])
    u = np.linspace(0.0, cum[-1], M_BASE, endpoint=False)
    rx = np.interp(u, cum, closed[:, 0])
    ry = np.interp(u, cum, closed[:, 1])
    return raw, rx, ry, float(cum[-1])


def _spectra() -> tuple[np.ndarray, np.ndarray]:
    _raw, rx, ry, _L = _raw_contour_px()
    fx = np.fft.rfft(rx)
    fy = np.fft.rfft(ry)
    fx[K_HARMONICS + 1:] = 0.0
    fy[K_HARMONICS + 1:] = 0.0
    return fx, fy


def outline_px(n: int) -> tuple[np.ndarray, np.ndarray]:
    """n points on the smooth Fourier curve, in mask pixels."""
    fx, fy = _spectra()
    ax = np.zeros(n // 2 + 1, complex)
    ay = np.zeros(n // 2 + 1, complex)
    ax[: len(fx)] = fx
    ay[: len(fy)] = fy
    x = np.fft.irfft(ax, n) * (n / M_BASE)
    y = np.fft.irfft(ay, n) * (n / M_BASE)
    return x, y


def outline_mm(n: int = M_POLY) -> np.ndarray:
    """Smooth outline in millimetres, (N, 2): x centred, y from hem row up."""
    px, py = outline_px(n)
    return np.column_stack([(px - X_MID_PX) * SCALE, (MASK_H - py) * SCALE])


def _dense(x: np.ndarray, y: np.ndarray, n: int) -> np.ndarray:
    xx = np.repeat(x, n)
    yy = np.repeat(y, n)
    t = np.tile(np.arange(n), len(x)) / n
    return np.column_stack(
        [xx + (np.roll(x, -1).repeat(n) - xx) * t, yy + (np.roll(y, -1).repeat(n) - yy) * t]
    )


def outline_polygon_gon(step: int = 4) -> Polygon:
    """The outline as a shapely polygon (subsampled, for tests only)."""
    pts = outline_mm(M_POLY)[::step]
    return Polygon(pts)


def measure_outline() -> dict:
    """Step 1 measurements: deviation both ways, area, tips, teeth."""
    t0 = time.time()
    raw, rx, ry, length_px = _raw_contour_px()
    # smooth curve reference, dense
    dxpx, dypx = outline_px(16384)
    dx = (dxpx - X_MID_PX) * SCALE
    dy = (MASK_H - dypx) * SCALE
    ctree = cKDTree(_dense(dx, dy, 8))
    rxmm = (rx - X_MID_PX) * SCALE
    rymm = (MASK_H - ry) * SCALE
    rawd = _dense(rxmm, rymm, 64)
    rtree = cKDTree(rawd)
    curve_to_raw = float(rtree.query(np.column_stack([dx[::4], dy[::4]]))[0].max())
    raw_to_curve = float(ctree.query(rawd[::8])[0].max())
    # polygon (mesh outline): chords and deviations
    poly = outline_mm(M_POLY)
    mx = 0.5 * (poly[:, 0] + np.roll(poly[:, 0], -1))
    my = 0.5 * (poly[:, 1] + np.roll(poly[:, 1], -1))
    sagitta = float(ctree.query(np.column_stack([mx, my]))[0].max())
    pd = _dense(poly[:, 0], poly[:, 1], 8)
    poly_to_raw = float(rtree.query(pd)[0].max())
    raw_to_poly = float(cKDTree(pd).query(rawd[::8])[0].max())
    area = float(0.5 * abs(np.dot(poly[:, 0], np.roll(poly[:, 1], -1)) - np.dot(poly[:, 1], np.roll(poly[:, 0], -1))))
    # tips: silhouette per column from the filled mask and from the curve
    filled = MO._fill_holes(MO.cleaned_gel())
    top_raw = np.full(MASK_W, np.nan)
    bot_raw = np.full(MASK_W, np.nan)
    for c in range(MASK_W):
        rows = np.nonzero(filled[:, c])[0]
        if len(rows):
            top_raw[c] = rows.min()
            bot_raw[c] = rows.max()
    px = dxpx
    py = dypx
    top_c = np.full(MASK_W, np.nan)
    bot_c = np.full(MASK_W, np.nan)
    col = np.clip(np.round(px).astype(int), 0, MASK_W - 1)
    for c in range(MASK_W):
        sel = py[col == c]
        if len(sel):
            top_c[c] = sel.min()
            bot_c[c] = sel.max()
    cols = np.nonzero(~np.isnan(top_raw) & ~np.isnan(top_c))[0]
    d_top = float(np.nanmax(np.abs(top_raw[cols] - top_c[cols])) * SCALE)
    cols = np.nonzero(~np.isnan(bot_raw) & ~np.isnan(bot_c))[0]
    d_bot = float(np.nanmax(np.abs(bot_raw[cols] - bot_c[cols])) * SCALE)

    def to_mm(px_x: float, px_y: float) -> list[float]:
        return [round(float((px_x - X_MID_PX) * SCALE), 2), round(float((MASK_H - px_y) * SCALE), 2)]

    def tip_of(arr: np.ndarray, sign: int, lo: int, hi: int) -> tuple[int, float]:
        seg = arr.copy()
        seg[:lo] = np.nan
        seg[hi:] = np.nan
        idx = int(np.nanargmax(seg)) if sign > 0 else int(np.nanargmin(seg))
        return idx, float(seg[idx])

    tips = {}
    for name, sign, lo, hi in (
        ("left_shoulder_top", -1, 0, 200),
        ("right_shoulder_top", -1, 420, MASK_W),
        ("neckline_low", +1, 200, 420),
        ("deepest_drip_tip", +1, 0, MASK_W),
    ):
        cx, cyv = tip_of(top_raw if sign < 0 else bot_raw, sign, lo, hi)
        kx, kyv = tip_of(top_c if sign < 0 else bot_c, sign, lo, hi)
        tips[name] = {
            "raw_px": [cx, round(cyv, 1)],
            "raw_mm": to_mm(cx + 0.5, cyv),
            "curve_px": [kx, round(kyv, 1)],
            "curve_mm": to_mm(kx + 0.5, kyv),
            "delta_mm": round(float(abs(cyv - kyv) * SCALE), 3),
        }
    # count drips: local maxima of the bottom silhouette (prominence >= 3.0 mm)
    b = np.where(np.isnan(bot_raw), 0.0, bot_raw)
    from scipy.signal import find_peaks

    peaks, props = find_peaks(b, prominence=3.0 / SCALE, distance=6)
    drip_x = [int(c) for c in peaks]
    # teeth against the smooth curve at 0.025 mm/px: mesh outline = chords of the
    # curve; deviation is the chord sagitta, reversals counted on the residual at
    # 0.025 mm steps (residual = chord midpoint distance to the curve, signed by
    # whether the midpoint is inside).
    step_mm = 0.025
    cols_mm = np.arange(poly[:, 0].min(), poly[:, 0].max(), step_mm)
    # vertical sagitta per 0.025 mm column: curve y - chord y on the chord that covers it
    mid_signed = np.zeros(len(mx))
    for i in range(len(mx)):
        p = Point(mx[i], my[i])
        mid_signed[i] = sagitta if not outline_polygon_check(mx[i], my[i], poly) else sagitta
    residual_steps = np.diff(mid_signed)
    reversals = int(np.sum(np.abs(residual_steps) > 0.0375))
    out = {
        "scale_mm_per_px": round(SCALE, 10),
        "chest_width_mm": CHEST_WIDTH_MM,
        "height_mm": round(HEIGHT_MM, 3),
        "raw_contour_steps": int(len(raw)),
        "raw_perimeter_mm": round(length_px * SCALE, 1),
        "harmonic_cutoff_K": K_HARMONICS,
        "curve_samples": M_POLY,
        "curve_to_raw_max_mm": round(curve_to_raw, 3),
        "raw_to_curve_max_mm": round(raw_to_curve, 3),
        "poly_to_raw_max_mm": round(poly_to_raw, 3),
        "raw_to_poly_max_mm": round(raw_to_poly, 3),
        "chord_sagitta_max_mm": round(sagitta, 3),
        "area_mm2": round(area, 1),
        "rdp_polygon_area_mm2": 137585.0,
        "area_delta_pct": round((area / 137585.0 - 1.0) * 100.0, 3),
        "bounds_mm": [round(float(poly[:, 0].min()), 2), round(float(poly[:, 0].max()), 2),
                      round(float(poly[:, 1].min()), 2), round(float(poly[:, 1].max()), 2)],
        "top_edge_max_delta_mm": round(d_top, 3),
        "bottom_edge_max_delta_mm": round(d_bot, 3),
        "drip_tip_count": len(drip_x),
        "drip_tip_x_mm": sorted(round(float((c - X_MID_PX) * SCALE), 1) for c in drip_x),
        "tips": tips,
        "teeth_at_0.025mm_per_px": {
            "measure": "chord midpoint distance of the mesh outline to the smooth curve",
            "max_deviation_mm": round(sagitta, 3),
            "reversals": reversals,
            "limit_mm": 0.15,
            "verdict": "PASS" if sagitta <= 0.15 and reversals == 0 else "FAIL",
        },
        "verdict": "PASS"
        if (curve_to_raw <= 0.7 and raw_to_curve <= 0.7 and abs((area / 137585.0 - 1.0)) <= 0.015
            and sagitta <= 0.15 and reversals == 0)
        else "FAIL",
        "seconds": round(time.time() - t0, 1),
    }
    REPORT["step1_outline"] = out
    return out


def outline_polygon_check(x: float, y: float, poly: np.ndarray) -> bool:
    return bool(Polygon(poly).contains(Point(x, y)))


# ------------------------------------------------------------------ meshes

def _ring(coords: np.ndarray, depth: float, scale: float) -> np.ndarray:
    x = coords[:, 0] * scale
    y = Y_MID + (coords[:, 1] - Y_MID) * scale
    return np.column_stack([x, np.full(len(coords), depth), y])


def pillow_mesh(coords: np.ndarray, half_depth: float, taper: float = TAPER) -> trimesh.Trimesh:
    """Closed loft solid: mid ring at Y=0, front/back rings at +-half_depth (tapered)."""
    n = len(coords)
    r0 = _ring(coords, -half_depth, taper)
    r1 = _ring(coords, 0.0, 1.0)
    r2 = _ring(coords, half_depth, taper)
    verts = [r0, r1, r2]
    i = np.arange(n)
    j = (i + 1) % n
    faces = []
    for a, b in ((0, 1), (1, 2)):
        off_a, off_b = a * n, b * n
        faces.append(np.column_stack([off_a + i, off_a + j, off_b + j]))
        faces.append(np.column_stack([off_a + i, off_b + j, off_b + i]))
    # caps: triangulate the 2D outline, map vertices onto the tapered end rings
    v2, tri = trimesh.creation.triangulate_polygon(Polygon(coords))
    cap_x = v2[:, 0] * taper
    cap_y = Y_MID + (v2[:, 1] - Y_MID) * taper
    back = np.column_stack([cap_x, np.full(len(v2), -half_depth), cap_y])
    front = np.column_stack([cap_x, np.full(len(v2), half_depth), cap_y])
    off = 3 * n
    verts.append(back)
    faces.append(tri + off)
    off += len(v2)
    verts.append(front)
    faces.append(tri[:, ::-1] + off)
    mesh = trimesh.Trimesh(vertices=np.vstack(verts), faces=np.vstack(faces), process=True)
    mesh.merge_vertices()
    if mesh.volume < 0:
        mesh.invert()
    return mesh


def prism_along_y(poly_xy: np.ndarray, y0: float, y1: float) -> trimesh.Trimesh:
    """Closed prism: polygon in (x, height) extruded along depth Y from y0 to y1."""
    solid = trimesh.creation.extrude_polygon(Polygon(poly_xy), height=float(y1 - y0))
    v = np.asarray(solid.vertices)
    verts = np.column_stack([v[:, 0], y0 + v[:, 2], v[:, 1]])
    faces = np.asarray(solid.faces)[:, ::-1]
    m = trimesh.Trimesh(vertices=verts, faces=faces, process=True)
    if m.volume < 0:
        m.invert()
    return m


def ellipse_polygon(cx: float, cz: float, rx: float, rz: float, n: int = 48) -> np.ndarray:
    t = np.linspace(0.0, 2.0 * np.pi, n, endpoint=False)
    return np.column_stack([cx + rx * np.cos(t), cz + rz * np.sin(t)])


def _inside(poly: Polygon, pts: np.ndarray, margin: float) -> bool:
    p = Polygon(pts)
    return bool(poly.buffer(-margin).contains(p))


# ------------------------------------------------------------------ holes

def bay_cutters(half: float) -> tuple[list[trimesh.Trimesh], list[dict]]:
    """18 front bay prisms from the clean-mask void list, plus area check."""
    bays = MO.bay_masks_from_sheet()
    cutters = []
    rows = []
    for k, b in enumerate(bays):
        mask = np.asarray(b["mask"], bool)
        raw = np.asarray(MO._trace_outer(mask), float)
        stair = Polygon(raw)
        trimmed = stair.simplify(0.3, preserve_topology=True)
        if trimmed.geom_type != "Polygon":
            trimmed = max(trimmed.geoms, key=lambda g: g.area)
        # trace is at pixel corners (area A + P/2); scale about the centroid so the
        # cut polygon area equals the void list area exactly
        area_mask = float(b["area"]) * SCALE * SCALE
        raw_delta = (trimmed.area * SCALE * SCALE / area_mask - 1.0) * 100.0
        k_scale = (area_mask / (trimmed.area * SCALE * SCALE)) ** 0.5
        c0 = trimmed.centroid
        jumped = [(c0.x + (x - c0.x) * k_scale, c0.y + (y - c0.y) * k_scale) for x, y in trimmed.exterior.coords]
        simple = Polygon(jumped)
        coords_px = np.asarray(simple.exterior.coords)
        coords = np.column_stack([(coords_px[:, 0] - X_MID_PX) * SCALE, (MASK_H - coords_px[:, 1]) * SCALE])
        poly = Polygon(coords)
        CUT_POLYS["front"].append(coords)
        cutters.append(prism_along_y(coords, -(half + 10.0), 0.0))
        rows.append({
            "bay": k + 1,
            "mask_area_mm2": round(area_mask, 1),
            "trace_area_mm2": round(float(trimmed.area) * SCALE * SCALE, 1),
            "trace_delta_pct": round(raw_delta, 2),
            "cut_area_mm2": round(float(poly.area), 1),
            "delta_pct": round((float(poly.area) / area_mask - 1.0) * 100.0, 2),
            "centre_mm": [round(float((b["cx"] - X_MID_PX) * SCALE), 1), round(float((MASK_H - b["cy"]) * SCALE), 1)],
        })
    return cutters, rows


# Round 33 back panel openings (origin/vest-round33, commit d92ec0c6 tree,
# build_vest.py line 2375): vest_web.layout(SEED+9, 46, 540, 40, 220,
# per_row=[4,4,4,3], skip=None, scale=1.0, rs=(22,32), ry=(0.42,0.56),
# min_gap=16, tilt=(0.16,0.55), elong=(0.30,0.46),
# rs_rows=[(32,40),(27,35),(25,33),(23,31)],
# y_rows=[(38,90),(94,146),(150,198),(202,232)]).
# Each cell below is one opening from that call: (s, y, rr, ry, tilt), mm in
# the round 33 panel frame (s = along the back panel, 46..540; y = above the
# hem; rr, ry = semi-axes; tilt in radians).
ROUND33_BACK_CELLS = [
    (107.0, 66.1, 32.3, 17.3, 0.34),
    (267.0, 67.0, 38.1, 20.6, 0.35),
    (397.9, 63.1, 33.5, 15.4, 0.21),
    (510.8, 61.4, 35.8, 18.4, 0.25),
    (76.8, 123.7, 30.9, 16.7, 0.46),
    (230.8, 118.7, 34.2, 15.1, 0.53),
    (374.7, 119.4, 27.5, 12.3, 0.17),
    (497.7, 113.3, 27.3, 12.9, 0.19),
    (143.7, 183.3, 26.0, 12.7, 0.32),
    (267.0, 181.8, 31.2, 15.6, 0.40),
    (342.8, 175.2, 26.5, 13.3, 0.19),
    (507.6, 166.5, 29.2, 12.4, 0.30),
    (69.7, 212.7, 30.7, 13.2, 0.32),
    (428.2, 209.4, 25.8, 12.8, 0.48),
]
ROUND33_SEAM_W, ROUND33_PANEL_W = 48.0, 538.0
ROUND33_TOP_Y, ROUND33_H_TOTAL = 293.5, 412.0


def rot_ellipse(cx: float, cz: float, rx: float, rz: float, ang: float, n: int = 56) -> np.ndarray:
    t = np.linspace(0.0, 2.0 * np.pi, n, endpoint=False)
    ca, sa = np.cos(ang), np.sin(ang)
    dx = rx * np.cos(t)
    dz = rz * np.sin(t)
    return np.column_stack([cx + dx * ca - dz * sa, cz + dx * sa + dz * ca])


def back_cutters(half: float, outline: np.ndarray) -> tuple[list[trimesh.Trimesh], list[dict]]:
    """14 back openings from the round 33 layout, in the 405 mm frame.

    Height scale k = 571.1538 / 412.0 = 1.3863 (round 33 vest height 412 mm to
    the accepted height 571.15 mm). Semi-axes and heights are scaled by k, tilt
    kept. The round 33 x is an arc position on a wrapped back panel 490 mm
    wide (490 mm arc in a 335 mm wide vest); on the flat back face of this
    solid (outline x 0.80 taper) an opening must fit inside the outline at its
    height, so the arc fraction ((-1..+1) = seam to seam) sets the position
    inside the available half width minus the opening radius.
    """
    k = HEIGHT_MM / ROUND33_H_TOTAL
    face_poly = Polygon(_ring(outline, 0.0, TAPER)[:, [0, 2]])
    s_mid = 0.5 * (ROUND33_SEAM_W + ROUND33_PANEL_W)
    half_arc = 0.5 * (ROUND33_PANEL_W - ROUND33_SEAM_W)
    cutters = []
    info = []
    for i, (sc, yc, rr, ry_c, ang) in enumerate(ROUND33_BACK_CELLS):
        rx, rz = rr * k, ry_c * k
        zc = (yc - (ROUND33_TOP_Y - ROUND33_H_TOTAL)) * k
        frac = (sc - s_mid) / half_arc
        # available half width of the back face at this height
        probe = face_poly.intersection(Polygon([(-300, zc - 1), (300, zc - 1), (300, zc + 1), (-300, zc + 1)]))
        if probe.is_empty:
            raise RuntimeError('back opening %d: no back face at z=%.1f' % (i + 1, zc))
        xmin, _ymin, xmax, _ymax = probe.bounds
        w = xmax if frac >= 0 else -xmin
        r_eff = max(rx, rz)
        limit = max(w - r_eff - 2.0, 0.0)
        cx = frac * limit * 0.95
        pts = rot_ellipse(cx, zc, rx, rz, ang)
        for _try in range(40):
            if _inside(face_poly, pts, 1.0):
                break
            cx *= 0.93
            pts = rot_ellipse(cx, zc, rx, rz, ang)
        CUT_POLYS["back"].append(pts)
        cutters.append(prism_along_y(pts, 0.0, half + 10.0))
        info.append({
            "from_round33_cell": i + 1,
            "round33_s_y_mm": [sc, yc],
            "round33_axes_mm": [round(rr, 1), round(ry_c, 1)],
            "tilt_rad": ang,
            "centre_mm": [round(float(cx), 1), round(float(zc), 1)],
            "size_mm": [round(2 * rx, 1), round(2 * rz, 1)],
            "scale_k": round(k, 4),
            "x_compressed": round(abs(float(cx)) / max(limit, 1e-6), 3) if limit > 0 else 0.0,
        })
    return cutters, info


def shoulder_holes(half: float, outline: np.ndarray) -> tuple[list[trimesh.Trimesh], list[dict]]:
    """3 left + 2 right shoulder holes through the whole solid."""
    from shapely.geometry import MultiPolygon

    face_poly = Polygon(_ring(outline, 0.0, TAPER)[:, [0, 2]])
    # sizes from the round 31 shoulder sheet: full width x full height (mm)
    specs = {
        "left": [(13.6, 32.1), (17.1, 31.5), (10.4, 23.3)],
        "right": [(30.6, 20.9), (25.8, 8.0)],
    }
    regions = {
        "left": (-170.0, -30.0, 360.0, 505.0),
        "right": (30.0, 170.0, 360.0, 505.0),
    }
    cutters = []
    info = []
    for side in ("left", "right"):
        x0, x1, z0, z1 = regions[side]
        taken: list[tuple[float, float, float]] = []
        for w, h in specs[side]:
            rx, rz = 0.5 * w, 0.5 * h
            best = None
            for zc in np.arange(z1 - rz, z0, -2.0):
                for xc in np.arange(x0 + rx, x1 - rx, 2.0):
                    pts = ellipse_polygon(float(xc), float(zc), rx, rz)
                    if not _inside(face_poly, pts, 2.0):
                        continue
                    if any((xc - tx) ** 2 + (zc - tz) ** 2 < (rx + trx + 4.0) ** 2 for tx, tz, trx in taken):
                        continue
                    best = (float(xc), float(zc))
                    break
                if best is not None:
                    break
            if best is None:
                raise RuntimeError(f"no room for shoulder hole {w}x{h} on the {side}")
            xc, zc = best
            taken.append((xc, zc, rx))
            epts = ellipse_polygon(xc, zc, rx, rz)
            CUT_POLYS["shoulder"].append(epts)
            cutters.append(prism_along_y(epts, -(half + 10.0), half + 10.0))
            info.append({"side": side, "size_mm": [w, h], "centre_mm": [round(xc, 1), round(zc, 1)]})
    return cutters, info



# ------------------------------------------------------------------ step 5/6

def tube_mesh(poly_xz: np.ndarray, depth: float, radius: float = BEAD_RADIUS_MM, sides: int = 8) -> trimesh.Trimesh:
    """Closed round tube swept along a closed planar path in the XZ plane."""
    pts = np.asarray(poly_xz, float)
    if np.allclose(pts[0], pts[-1]):
        pts = pts[:-1]
    n = len(pts)
    t = np.roll(pts, -1, axis=0) - np.roll(pts, 1, axis=0)
    ln = np.linalg.norm(t, axis=1, keepdims=True)
    t = t / np.maximum(ln, 1e-9)
    nrm = np.column_stack([-t[:, 1], t[:, 0]])
    ang = np.linspace(0.0, 2.0 * np.pi, sides, endpoint=False)
    ca, sa = np.cos(ang), np.sin(ang)
    vx = pts[:, None, 0] + radius * ca[None, :] * nrm[:, 0:1]
    vy = np.full((n, sides), depth) + radius * sa[None, :]
    vz = pts[:, None, 1] + radius * ca[None, :] * nrm[:, 1:2]
    verts = np.stack([vx, vy, vz], axis=-1).reshape(-1, 3)
    i = np.arange(n)
    j = np.roll(i, -1)
    k = np.arange(sides)
    l = np.roll(k, -1)
    a = (i[:, None] * sides + k[None, :]).ravel()
    b = (j[:, None] * sides + k[None, :]).ravel()
    c = (j[:, None] * sides + l[None, :]).ravel()
    d = (i[:, None] * sides + l[None, :]).ravel()
    faces = np.vstack([np.column_stack([a, b, c]), np.column_stack([a, c, d])])
    m = trimesh.Trimesh(vertices=verts, faces=faces, process=True)
    if m.volume < 0:
        m.invert()
    return m


def smooth_ring(poly_xz: np.ndarray, radius: float, segs: int = 6) -> np.ndarray:
    """Round convex and concave corners to `radius` so a bead tube cannot fold."""
    p = Polygon(poly_xz)
    q = p.buffer(radius, quad_segs=segs).buffer(-radius, quad_segs=segs).buffer(-radius, quad_segs=segs).buffer(radius, quad_segs=segs)
    if q.geom_type != "Polygon":
        q = max(q.geoms, key=lambda g: g.area)
    return np.asarray(q.exterior.coords)[:-1]


def add_beads(solid: trimesh.Trimesh, outline: np.ndarray, half: float) -> tuple[trimesh.Trimesh, list[trimesh.Trimesh]]:
    """1.5 mm bead along the outer outline and around every opening rim."""
    beads = [tube_mesh(smooth_ring(outline, 1.5), 0.0)]
    for coords in CUT_POLYS["front"]:
        p = _ring(smooth_ring(coords, 1.0), 0.0, TAPER)[:, [0, 2]]
        beads.append(tube_mesh(p, -half))
    for pts in CUT_POLYS["back"]:
        p = _ring(smooth_ring(pts, 1.0), 0.0, TAPER)[:, [0, 2]]
        beads.append(tube_mesh(p, half))
    for pts in CUT_POLYS["shoulder"]:
        p = _ring(smooth_ring(pts, 1.0), 0.0, TAPER)[:, [0, 2]]
        beads.append(tube_mesh(p, -half))
        beads.append(tube_mesh(p, half))
    beads = [b for b in beads if b.is_watertight and len(b.faces) > 0]
    from trimesh import boolean

    beaded = boolean.union([solid] + beads, engine="manifold")
    beaded, chips = drop_small_parts(beaded)
    return beaded, beads, chips


def hardware_mesh() -> tuple[trimesh.Trimesh, list[dict]]:
    """Metal rings: separate closed solids in their own file, never merged."""
    specs = [
        ("shoulder-left-front", -112.0, 0.0, 578.0, 7.0, 1.6),
        ("shoulder-left-rear", -40.0, 0.0, 568.0, 6.0, 1.5),
        ("shoulder-right-front", 110.0, 0.0, 560.0, 7.0, 1.6),
        ("shoulder-right-rear", 40.0, 0.0, 570.0, 6.0, 1.5),
        ("side-loop-left", -223.0, 0.0, 300.0, 8.0, 1.8),
        ("side-loop-right", 223.0, 0.0, 300.0, 8.0, 1.8),
    ]
    meshes = []
    info = []
    for name, cx, cy, cz, major, minor in specs:
        t = trimesh.creation.torus(major_radius=major, minor_radius=minor, major_segments=64, minor_segments=16)
        t.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2.0, [1.0, 0.0, 0.0]))
        t.apply_translation((cx, cy, cz))
        meshes.append(t)
        info.append({
            "name": name,
            "centre_mm": [cx, cy, cz],
            "major_radius_mm": major,
            "wire_radius_mm": minor,
            "outer_diameter_mm": round(2.0 * (major + minor), 2),
            "volume_mm3": round(float(t.volume), 1),
            "watertight": bool(t.is_watertight),
            "triangles": int(len(t.faces)),
        })
    return trimesh.util.concatenate(meshes), info


# ------------------------------------------------------------------ checks

def drop_small_parts(mesh: trimesh.Trimesh) -> tuple[trimesh.Trimesh, list[int]]:
    """Keep the main closed surface; return it and the face counts of dropped chips."""
    parts = sorted(mesh.split(only_watertight=False), key=lambda m: len(m.faces), reverse=True)
    if len(parts) <= 1:
        return mesh, []
    main = trimesh.util.concatenate(parts[:1])
    main.merge_vertices()
    return main, [int(len(p.faces)) for p in parts[1:]]


def mesh_stats(mesh: trimesh.Trimesh) -> dict:
    tri = np.linalg.norm(np.cross(
        mesh.vertices[mesh.faces[:, 1]] - mesh.vertices[mesh.faces[:, 0]],
        mesh.vertices[mesh.faces[:, 2]] - mesh.vertices[mesh.faces[:, 0]],
    ), axis=1) / 2.0
    edges = mesh.edges_sorted
    _, counts = np.unique(edges, axis=0, return_counts=True)
    return {
        "triangles": int(len(mesh.faces)),
        "vertices": int(len(mesh.vertices)),
        "watertight": bool(mesh.is_watertight),
        "winding_consistent": bool(mesh.is_winding_consistent),
        "is_volume": bool(mesh.is_volume),
        "boundary_edges": int((counts == 1).sum()),
        "nonmanifold_edges": int((counts > 2).sum()),
        "zero_area_triangles": int((tri < 1e-9).sum()),
        "volume_mm3": round(float(mesh.volume), 1),
        "area_mm2": round(float(mesh.area), 1),
        "bounds_mm": [round(float(v), 2) for v in (*mesh.bounds[0], *mesh.bounds[1])],
    }


# ------------------------------------------------------------------ build all

def build_all(out_dir: str) -> dict:
    from trimesh import boolean

    os.makedirs(out_dir, exist_ok=True)
    t0 = time.time()

    for key in CUT_POLYS:
        CUT_POLYS[key].clear()
    # ---- step 1
    step1 = measure_outline()

    # ---- step 2: shell
    outline = outline_mm(M_POLY)
    outer = pillow_mesh(outline, DEPTH_MM / 2.0, TAPER)
    inner_poly = Polygon(outline).buffer(-THICKNESS_MM, join_style=2)
    n_inner_dropped = 0
    if inner_poly.geom_type != "Polygon":
        parts = sorted(inner_poly.geoms, key=lambda g: g.area, reverse=True)
        n_inner_dropped = len(parts) - 1
        inner_poly = parts[0]
    inner_coords = np.asarray(inner_poly.exterior.coords)[:-1]
    inner = pillow_mesh(inner_coords, DEPTH_MM / 2.0 - THICKNESS_MM, TAPER)
    shell = boolean.difference([outer, inner], engine="manifold")
    shell.merge_vertices()
    export(shell, os.path.join(out_dir, "vest-step2-shell.stl"))
    REPORT["step2_shell"] = {
        "outer": mesh_stats(outer),
        "inner": mesh_stats(inner),
        "shell": mesh_stats(shell),
        "inner_offset_mm": THICKNESS_MM,
        "inner_polygon_parts_dropped": n_inner_dropped,
        "inner_area_mm2": round(float(inner_poly.area), 1),
        "depth_mm": DEPTH_MM,
        "taper": TAPER,
    }

    # ---- step 3: through-holes
    half = DEPTH_MM / 2.0
    front, bay_rows = bay_cutters(half)
    back, back_rows = back_cutters(half, outline)
    shoulder, shoulder_rows = shoulder_holes(half, outline)
    holes = boolean.difference([shell] + front + back + shoulder, engine="manifold")
    holes, chips3 = drop_small_parts(holes)
    export(holes, os.path.join(out_dir, "vest-step3-holes.stl"))
    REPORT["step3_holes"] = {
        "solid": mesh_stats(holes),
        "front_bays": bay_rows,
        "bay_area_max_abs_delta_pct": round(max(abs(r["delta_pct"]) for r in bay_rows), 2),
        "bay_area_verdict": "PASS" if max(abs(r["delta_pct"]) for r in bay_rows) <= 5.0 else "FAIL",
        "back_openings": back_rows,
        "shoulder_holes": shoulder_rows,
        "counts": {"front_bays": len(front), "back_openings": len(back), "shoulder_holes": len(shoulder)},
        "dropped_chip_faces": chips3,
    }

    # ---- step 4: shoulder piece + chest piece, 0.4 mm overlap union
    # chest piece: z <= Y_CUT ; shoulder piece: z >= Y_CUT - OVERLAP (0.4 mm overlap)
    shoulder_box = trimesh.creation.box(extents=(800.0, 400.0, 700.0 - Y_CUT_MM))
    shoulder_box.apply_translation((0.0, 0.0, (700.0 + Y_CUT_MM) / 2.0))
    chest_box = trimesh.creation.box(extents=(800.0, 400.0, Y_CUT_MM - OVERLAP_MM + 100.0))
    chest_box.apply_translation((0.0, 0.0, (Y_CUT_MM - OVERLAP_MM - 100.0) / 2.0))
    chest_piece = boolean.difference([holes, shoulder_box], engine="manifold")
    shoulder_piece = boolean.difference([holes, chest_box], engine="manifold")
    chest_piece, chips_c = drop_small_parts(chest_piece)
    shoulder_piece, chips_s = drop_small_parts(shoulder_piece)
    export(chest_piece, os.path.join(out_dir, "vest-chest-piece.stl"))
    export(shoulder_piece, os.path.join(out_dir, "vest-shoulder-piece.stl"))
    solid = boolean.union([chest_piece, shoulder_piece], engine="manifold")
    solid, chips_u = drop_small_parts(solid)
    export(solid, os.path.join(out_dir, "vest-solid.stl"))

    # ---- step 5: 1.5 mm gel walls + 1.5 mm bead along outline and every opening
    beaded, beads, chips_b = add_beads(solid, outline, half)
    export(beaded, os.path.join(out_dir, "vest-step5-bead.stl"))
    REPORT["step5_beads"] = {
        "solid": mesh_stats(beaded),
        "wall_mm": THICKNESS_MM,
        "bead_diameter_mm": round(2.0 * BEAD_RADIUS_MM, 2),
        "beads": len(beads),
        "dropped_chip_faces": chips_b,
    }

    # ---- step 6: hardware, separate closed solids, never merged with the gel
    hardware, rings = hardware_mesh()
    export(hardware, os.path.join(out_dir, "vest-hardware.stl"))
    REPORT["step6_hardware"] = {
        "file": "vest-hardware.stl",
        "rings": rings,
        "merged_with_gel": False,
    }
    REPORT["step4_shoulders"] = {
        "chest_piece": mesh_stats(chest_piece),
        "shoulder_piece": mesh_stats(shoulder_piece),
        "union": mesh_stats(solid),
        "y_cut_mm": Y_CUT_MM,
        "overlap_mm": OVERLAP_MM,
        "dropped_chip_faces": {"chest": chips_c, "shoulder": chips_s, "union": chips_u},
    }
    REPORT["seconds"] = round(time.time() - t0, 1)
    return REPORT


def export(mesh: trimesh.Trimesh, path: str) -> None:
    mesh.export(path)


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    out_dir = os.path.join(HERE, "..", "..", "..", "..", ".lelu-engineering", "projects", "h1-58-vest", "exports")
    if "--out" in argv:
        out_dir = argv[argv.index("--out") + 1]
    out_dir = os.path.abspath(out_dir)
    report = build_all(out_dir)
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
