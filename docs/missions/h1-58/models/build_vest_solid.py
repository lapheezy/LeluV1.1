"""H1.59 Phase 5B: the vest as one solid, built from the clean mask at 405 mm.

Authority: Heru decided the vest is 405.0 mm wide at the chest. The clean mask
outline is the shape, scaled uniformly so the widest chest row is 405.0 mm.

Scale
    widest solid row of the clean mask = 585 px
    SCALE = 405.0 / 585.0 = 0.6923076923 mm/px
    height = 825 px * SCALE = 571.154 mm

This file is new and sits beside the old builders, which are untouched:

    old callable                              replaced by
    mask_outline.outer_contour() polygon      build_vest_solid.outline_points()
    mask_outline.front_outline_panel()        build_vest_solid.build_shell()
    build_vest.build() (patch lattice)        build_vest_solid.build()

STATUS: prototype only, NOT accepted. Step 1 (outline) FAILS: the periodic
spline through the smoothed 80-point contour loses shape (bbox 393.7 x 490.3 mm,
IoU 0.776 against the scaled mask). A dense spline through the raw pixel
contour self-loops in OCCT interpolation; the best smooth candidate measured
(N=320, sigma=1.5 px) reached IoU 0.945. See docs/missions/h1-59/PHASE-5B-SOLID.md.

What the prototype does show: build123d (OCCT) builds a valid loft / offset /
difference shell from the spline face in 3.4 s (outer valid, inner valid,
shell valid, 1 solid, 3.12 L of material). The method works; the outline does
not pass yet.

The solid is built with build123d (OCCT): one smooth closed spline for the
outline, a loft for the body, a lofted inner cavity offset 3.5 mm inward, and
one boolean difference. Later steps add the through-holes and the shoulder
union.

Run:
    .lelu-engineering/shared/venv/bin/python docs/missions/h1-58/models/build_vest_solid.py
"""

from __future__ import annotations

import json
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "..", "..", "..", "engineering", "workers"))
import common  # noqa: E402

common.prepare_native_libs()
import build123d as bd  # noqa: E402

import mask_outline as MO  # noqa: E402

CHEST_WIDTH_MM = 405.0
MASK_W, MASK_H = 624, 825
CONTOUR_POINTS = 80
SMOOTH_SIGMA_PX = 2.0
DEPTH_MM = 202.5          # 0.5 x chest width, the proposed depth ratio
TAPER = 0.80              # front and back faces shrink to 0.80 at z = +-DEPTH/2
THICKNESS_MM = 3.5        # gel skin
STL_TOLERANCE = 0.02      # mm chord
STL_ANGULAR = 0.12        # rad
SOLID_STATS: dict = {}


def scale_mm_per_px(gel: np.ndarray | None = None) -> tuple[float, int]:
    """mm per pixel from the widest solid row, and that row index."""
    if gel is None:
        gel = MO.cleaned_gel()
    widths = []
    for r in range(gel.shape[0]):
        cols = np.nonzero(gel[r])[0]
        if len(cols):
            widths.append((int(cols.max() - cols.min() + 1), r))
    width_px, row = max(widths)
    return CHEST_WIDTH_MM / float(width_px), row


def _smooth_cyclic(a: np.ndarray, sigma: float) -> np.ndarray:
    r = int(3 * sigma)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    ext = np.concatenate([a[-r:], a, a[:r]])
    return np.convolve(ext, k, mode="valid")


def outline_points_px() -> np.ndarray:
    """The clean mask's outer contour, uniformly resampled and softly smoothed."""
    q, _raw_n, _eps = MO.outer_contour()
    closed = np.vstack([q, q[0]])
    seg = np.linalg.norm(np.diff(closed, axis=0), axis=1)
    cum = np.concatenate([[0.0], np.cumsum(seg)])
    u = np.linspace(0.0, cum[-1], CONTOUR_POINTS, endpoint=False)
    rx = _smooth_cyclic(np.interp(u, cum, closed[:, 0]), SMOOTH_SIGMA_PX)
    ry = _smooth_cyclic(np.interp(u, cum, closed[:, 1]), SMOOTH_SIGMA_PX)
    return np.stack([rx, ry], axis=1)


def outline_points_mm(gel: np.ndarray | None = None) -> tuple[np.ndarray, float]:
    """Outline in millimetres: x centred on the mask, y from the hem row up."""
    scale, _row = scale_mm_per_px(gel)
    px = outline_points_px()
    x = (px[:, 0] - 0.5 * (MASK_W - 1)) * scale
    y = (MASK_H - px[:, 1]) * scale
    return np.stack([x, y], axis=1), scale


def outline_face(gel: np.ndarray | None = None):
    pts, scale = outline_points_mm(gel)
    spline = bd.Spline(*[(float(x), float(y), 0.0) for x, y in pts], periodic=True)
    face = bd.make_face([spline])
    return face, pts, scale


def _section(face, scale_factor: float, z: float, height: float):
    about = (0.0, height / 2.0, 0.0)
    section = face.scale(scale_factor, about=about) if scale_factor != 1.0 else face
    return section.moved(bd.Location((0.0, 0.0, z)))


def build_shell(stl_path: str | None = None) -> dict:
    """One closed gel shell: outer loft, inner offset loft, boolean difference."""
    started = time.time()
    face, pts, scale = outline_face()
    height = MASK_H * scale
    half = DEPTH_MM / 2.0

    outer = bd.loft([
        _section(face, TAPER, -half, height),
        _section(face, 1.0, 0.0, height),
        _section(face, TAPER, half, height),
    ])
    inner_face = bd.offset(face, amount=-THICKNESS_MM)
    inner_half = half - THICKNESS_MM
    inner = bd.loft([
        _section(inner_face, TAPER, -inner_half, height),
        _section(inner_face, 1.0, 0.0, height),
        _section(inner_face, TAPER, inner_half, height),
    ])
    shell = outer - inner

    stats = {
        "scale_mm_per_px": round(scale, 10),
        "chest_width_mm": CHEST_WIDTH_MM,
        "widest_row_px": int(round(CHEST_WIDTH_MM / scale)),
        "height_mm": round(height, 3),
        "depth_mm": DEPTH_MM,
        "thickness_mm": THICKNESS_MM,
        "taper": TAPER,
        "outline_points": int(len(pts)),
        "outline_area_mm2": round(float(face.area), 1),
        "outer_valid": bool(outer.is_valid),
        "inner_valid": bool(inner.is_valid),
        "shell_valid": bool(shell.is_valid),
        "outer_volume_mm3": round(float(outer.volume), 1),
        "inner_volume_mm3": round(float(inner.volume), 1),
        "shell_volume_mm3": round(float(shell.volume), 1),
        "solids": len(shell.solids()),
        "bounds": [round(float(v), 3) for v in (shell.bounding_box().min.X, shell.bounding_box().min.Y, shell.bounding_box().min.Z, shell.bounding_box().max.X, shell.bounding_box().max.Y, shell.bounding_box().max.Z)],
        "seconds": round(time.time() - started, 1),
    }
    if stl_path:
        bd.export_stl(shell, stl_path, tolerance=STL_TOLERANCE, angular_tolerance=STL_ANGULAR)
        stats["stl"] = stl_path
    SOLID_STATS.clear()
    SOLID_STATS.update(stats)
    return stats


def build(stl_path: str | None = None) -> dict:
    return build_shell(stl_path)


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    out = argv[0] if argv else os.path.join(HERE, "vest_solid.stl")
    stats = build(out)
    print(json.dumps(stats, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
