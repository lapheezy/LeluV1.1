#!/usr/bin/env python3
"""Render worker: see what the mesh and the drawing are, without a display.

Engines: trimesh 5.2.5, numpy 2.5.5, ezdxf 1.4.5, Pillow 13.0.0.

Operations
    health      project a 10 mm cube from the front and count lit pixels
    mesh_png    orthographic z-buffer render of an STL or GLB at a stated
                millimetres-per-pixel scale, shaded by face normal
    dxf_png     read a DXF back and plot its lines, arcs and text to a PNG
                at the same scale rule

Both renderers write a PNG with a caption that states the view and the scale.

Run:
    python engineering/workers/render_worker.py --health
    python engineering/workers/render_worker.py --request '{"operation":"mesh_png",
        "params":{"project_id":"demo","path":"exports/part.stl","axis":"front",
                  "mm_per_px":0.5,"name":"part-front"}}'
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import (  # noqa: E402
    WorkerError,
    file_record,
    project_path,
    require,
    safe_name,
    serve,
    write_json,
)

TOOL = {"name": "trimesh+ezdxf+numpy rasteriser", "version": "unknown"}

try:
    import cv2
    import numpy as np
    import trimesh

    TOOL["version"] = f"trimesh {trimesh.__version__}, opencv {cv2.__version__}"
    ENGINE_ERROR = None
except Exception as exc:  # noqa: BLE001
    trimesh = None
    ENGINE_ERROR = f"{type(exc).__name__}: {exc}"

try:
    import ezdxf

    TOOL["version"] += f", ezdxf {ezdxf.__version__}"
    DXF_ERROR = None
except Exception as exc:  # noqa: BLE001
    ezdxf = None
    DXF_ERROR = f"{type(exc).__name__}: {exc}"

try:
    import io

    import pypdfium2
    from reportlab.graphics import renderPDF
    from svglib.svglib import svg2rlg

    to_pdf_png = None
    PDF_ERROR = None
except Exception as exc:  # noqa: BLE001
    pypdfium2 = None
    PDF_ERROR = f"{type(exc).__name__}: {exc}"


def _need_engine() -> None:
    if trimesh is None:
        raise WorkerError(
            "engine_missing",
            f"the render engines did not import: {ENGINE_ERROR}",
            "run engineering/runtime/bootstrap.py",
        )


# ---------------------------------------------------------------- camera

def _camera(
    axis: str | None,
    azimuth: float | None,
    elevation: float | None,
    up_axis: str = "z",
):
    """Return (forward, right, up) unit vectors. forward points into the scene.

    ``up_axis`` is "z" for CAD files and "y" for glTF files. Front means the
    camera sits on the front side: -Y for a Z-up model, +Z for a Y-up model.
    """
    if up_axis == "y":
        up_vec = np.array([0.0, 1.0, 0.0])
        front_dir = np.array([0.0, 0.0, -1.0])  # looking direction of the front view
    else:
        up_vec = np.array([0.0, 0.0, 1.0])
        front_dir = np.array([0.0, 1.0, 0.0])
    right0 = np.cross(front_dir, up_vec)
    right0 = right0 / np.linalg.norm(right0)

    if azimuth is not None or elevation is not None:
        az = math.radians(float(azimuth or 0.0))
        el = math.radians(float(elevation or 0.0))
        toward_camera = (
            math.cos(el) * math.sin(az) * right0
            + math.cos(el) * math.cos(az) * (-front_dir)
            + math.sin(el) * up_vec
        )
        forward = -toward_camera / np.linalg.norm(toward_camera)
        up_hint = up_vec
    else:
        key = (axis or "front").lower()
        table = {
            "front": (front_dir, up_vec),
            "back": (-front_dir, up_vec),
            "right": (-right0, up_vec),
            "left": (right0, up_vec),
            "top": (-up_vec, front_dir),
            "bottom": (up_vec, front_dir),
        }
        if key not in table:
            raise WorkerError(
                "bad_param",
                f"axis {key!r} is not one of front, back, left, right, top, bottom",
            )
        forward, up_hint = table[key]
        forward = forward / np.linalg.norm(forward)

    right = np.cross(forward, up_hint)
    if np.linalg.norm(right) < 1e-9:
        raise WorkerError("bad_param", "the view is degenerate")
    right = right / np.linalg.norm(right)
    up = np.cross(right, forward)
    up = up / np.linalg.norm(up)
    return forward, right, up


# ---------------------------------------------------------------- raster

BACKGROUND = (28, 28, 30)


def _rasterise(triangles_px, depths, colours, width: int, height: int):
    """Flat z-buffer rasteriser: triangles are (n,3,2) float pixel coords."""
    image = np.empty((height, width, 3), dtype=np.uint8)
    image[:, :] = BACKGROUND
    zbuf = np.full((height, width), np.inf, dtype=np.float64)
    painted = 0
    depth_a, depth_b, depth_c = depths
    for index in range(len(triangles_px)):
        (x0, y0), (x1, y1), (x2, y2) = triangles_px[index]
        minx = max(int(math.floor(min(x0, x1, x2))), 0)
        maxx = min(int(math.ceil(max(x0, x1, x2))), width - 1)
        miny = max(int(math.floor(min(y0, y1, y2))), 0)
        maxy = min(int(math.ceil(max(y0, y1, y2))), height - 1)
        if minx > maxx or miny > maxy:
            continue
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-12:
            continue
        xs = np.arange(minx, maxx + 1, dtype=np.float64) + 0.5
        ys = np.arange(miny, maxy + 1, dtype=np.float64) + 0.5
        grid_x, grid_y = np.meshgrid(xs, ys)
        w0 = ((y1 - y2) * (grid_x - x2) + (x2 - x1) * (grid_y - y2)) / den
        w1 = ((y2 - y0) * (grid_x - x2) + (x0 - x2) * (grid_y - y2)) / den
        w2 = 1.0 - w0 - w1
        inside = (w0 >= 0.0) & (w1 >= 0.0) & (w2 >= 0.0)
        if not inside.any():
            continue
        z0, z1, z2 = float(depth_a[index]), float(depth_b[index]), float(depth_c[index])
        z = w0 * z0 + w1 * z1 + w2 * z2
        sub_z = zbuf[miny : maxy + 1, minx : maxx + 1]
        mask = inside & (z < sub_z)
        if not mask.any():
            continue
        sub_z[mask] = z[mask]
        image[miny : maxy + 1, minx : maxx + 1][mask] = colours[index]
        painted += int(mask.sum())
    return image, painted


def _caption(image, lines: list[str], margin: int = 8) -> None:
    y = margin + 12
    for line in lines:
        cv2.putText(
            image,
            line,
            (margin, y),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.42,
            (220, 220, 220),
            1,
            cv2.LINE_AA,
        )
        y += 15


def _render_mesh(
    mesh: "trimesh.Trimesh",
    view,
    mm_per_px: float,
    max_pixels: int = 1600,
    label: str | None = None,
) -> tuple[np.ndarray, dict]:
    forward, right, up = view
    vertices = np.asarray(mesh.vertices, dtype=np.float64)
    faces = np.asarray(mesh.faces, dtype=np.int64)
    if len(faces) == 0:
        raise WorkerError("empty_mesh", "the mesh has no triangles")

    centre = vertices.mean(axis=0)
    local = vertices - centre
    px = local @ right / mm_per_px
    py = local @ up / mm_per_px
    depth = local @ forward

    width = int(math.ceil(px.max() - px.min())) + 2 * 46
    height = int(math.ceil(py.max() - py.min())) + 2 * 46
    if width > max_pixels or height > max_pixels:
        raise WorkerError(
            "too_large",
            f"the image would be {width} x {height} px at {mm_per_px} mm/px",
            "use a larger mm_per_px value",
        )
    ox = 46 - px.min()
    oy = 46 + py.max()  # y flips: larger model y is lower pixel row
    screen_x = px + ox
    screen_y = oy - py

    normals = np.asarray(mesh.face_normals, dtype=np.float64)
    light = -forward + 0.35 * up + 0.25 * right
    light = light / np.linalg.norm(light)
    shade = np.abs(normals @ light)
    intensity = 0.28 + 0.72 * shade
    base = np.array([176.0, 180.0, 188.0])
    colours = np.clip(intensity[:, None] * base[None, :], 0, 255).astype(np.uint8)

    triangles = np.stack(
        [screen_x[faces], screen_y[faces]], axis=-1
    )  # (n, 3, 2)
    corner_depths = depth[faces]  # (n, 3)

    image, painted = _rasterise(
        triangles,
        (corner_depths[:, 0], corner_depths[:, 1], corner_depths[:, 2]),
        colours,
        width,
        height,
    )

    size = mesh.extents
    lines = [
        (f"{label}  " if label else "") + f"{len(faces)} tris",
        f"size {size[0]:.2f} x {size[1]:.2f} x {size[2]:.2f} mm",
        f"scale {mm_per_px:.4f} mm/px  ({width} x {height} px)",
    ]
    _caption(image, lines)
    info = {
        "width_px": width,
        "height_px": height,
        "mm_per_px": mm_per_px,
        "painted_pixels": painted,
        "triangles": int(len(faces)),
        "viewport_mm": {
            "width": round(width * mm_per_px, 3),
            "height": round(height * mm_per_px, 3),
        },
        "model_size_mm": [round(float(v), 3) for v in size],
    }
    return image, info


def op_health(params: dict) -> dict:
    _need_engine()
    cube = trimesh.creation.box(extents=[10.0, 10.0, 10.0])
    view = _camera("front", None, None)
    image, info = _render_mesh(cube, view, 0.5)
    if info["painted_pixels"] < 100:
        raise WorkerError("health_failed", f"the cube rendered almost nothing: {info}")
    return {
        "engine": "trimesh + numpy rasteriser",
        "version": TOOL["version"],
        "probe": "10 mm cube from the front at 0.5 mm/px",
        "painted_pixels": info["painted_pixels"],
        "image_size_px": [info["width_px"], info["height_px"]],
    }


def _title_bar(image, title: str):
    bar = np.full((46, image.shape[1], 3), (28, 28, 30), dtype=np.uint8)
    scale = 0.78
    thickness = 2
    while scale > 0.30:
        (tw, th), _ = cv2.getTextSize(title, cv2.FONT_HERSHEY_SIMPLEX, scale, thickness)
        if tw <= image.shape[1] - 20:
            break
        scale -= 0.04
    (_, th), _ = cv2.getTextSize(title, cv2.FONT_HERSHEY_SIMPLEX, scale, thickness)
    cv2.putText(bar, title, (10, 23 + th // 2), cv2.FONT_HERSHEY_SIMPLEX, scale, (240, 240, 240), thickness, cv2.LINE_AA)
    return np.vstack([bar, image])


def op_mesh_png(params: dict) -> dict:
    _need_engine()
    project_id = require(params, "project_id", str)
    relative =     require(params, "path", str)
    name = safe_name(require(params, "name", str, default="mesh"))
    title = params.get("title")
    mm_per_px = float(require(params, "mm_per_px", (int, float), default=0.5))
    axis = params.get("axis")
    azimuth = params.get("azimuth")
    elevation = params.get("elevation")
    if mm_per_px <= 0:
        raise WorkerError("bad_param", "mm_per_px must be positive")

    source = project_path(project_id, relative, must_exist=True)
    mesh = trimesh.load(str(source), force="mesh")
    if not isinstance(mesh, trimesh.Trimesh):
        raise WorkerError("unreadable_mesh", f"trimesh could not read {relative} as one mesh")
    mesh = mesh.copy()
    mesh.apply_translation(-mesh.bounds.mean(axis=0))

    up_axis = str(params.get("up") or ("y" if source.suffix.lower() in {".glb", ".gltf"} else "z")).lower()
    if up_axis not in {"y", "z"}:
        raise WorkerError("bad_param", "up must be 'y' or 'z'")
    view = _camera(axis, azimuth, elevation, up_axis=up_axis)
    view_name = (axis or f"az{azimuth or 0}-el{elevation or 0}").lower()
    image, info = _render_mesh(mesh, view, mm_per_px, label=str(title) if title else f"view {view_name}")

    image = cv2.cvtColor(image, cv2.COLOR_RGB2BGR)
    out = project_path(project_id, f"observations/{name}.png")
    out.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out), image)

    report = {
        "source": file_record(source),
        "view": {
            "axis": axis,
            "azimuth_deg": azimuth,
            "elevation_deg": elevation,
            "up_axis": up_axis,
            "title": title,
        },
        "render": info,
        "files": [file_record(out)],
    }
    write_json(project_path(project_id, f"measurements/{name}-render.json"), report)
    return report


# ---------------------------------------------------------------- DXF

def _dxf_primitives(doc):
    """Collect polylines (mm) and text items from the DXF modelspace."""
    polylines: list[tuple[np.ndarray, bool]] = []
    texts: list[tuple[str, float, float, float]] = []
    msp = doc.modelspace()

    def add_entity(entity, depth: int = 0):
        kind = entity.dxftype()
        if kind == "LINE":
            start = entity.dxf.start
            end = entity.dxf.end
            polylines.append((np.array([[start.x, start.y], [end.x, end.y]]), False))
        elif kind == "LWPOLYLINE":
            points = np.array([(p[0], p[1]) for p in entity.get_points("xy")], dtype=float)
            if len(points) >= 2:
                polylines.append((points, bool(entity.closed)))
        elif kind == "CIRCLE":
            centre = entity.dxf.center
            radius = float(entity.dxf.radius)
            angles = np.linspace(0.0, 2.0 * math.pi, 97)
            points = np.stack(
                [centre.x + radius * np.cos(angles), centre.y + radius * np.sin(angles)],
                axis=1,
            )
            polylines.append((points, True))
        elif kind == "ARC":
            centre = entity.dxf.center
            radius = float(entity.dxf.radius)
            start = math.radians(float(entity.dxf.start_angle))
            end = math.radians(float(entity.dxf.end_angle))
            if end <= start:
                end += 2.0 * math.pi
            angles = np.linspace(start, end, 65)
            points = np.stack(
                [centre.x + radius * np.cos(angles), centre.y + radius * np.sin(angles)],
                axis=1,
            )
            polylines.append((points, False))
        elif kind in ("TEXT", "MTEXT"):
            if kind == "TEXT":
                text = entity.dxf.text
                insert = entity.dxf.insert
                height = float(entity.dxf.height)
                rotation = float(entity.dxf.rotation)
            else:
                text = entity.plain_text()
                insert = entity.dxf.insert
                height = float(entity.dxf.char_height)
                rotation = float(entity.dxf.get("rotation", 0.0))
            texts.append((text, float(insert.x), float(insert.y), height, rotation))
        elif kind == "DIMENSION" and depth == 0:
            block = entity.get_geometry_block()
            if block is not None:
                for child in block:
                    add_entity(child, depth + 1)
        elif kind == "INSERT" and depth < 2:
            try:
                for child in entity.virtual_entities():
                    add_entity(child, depth + 1)
            except Exception:  # noqa: BLE001 - a broken block must not stop the plot
                pass

    for entity in msp:
        add_entity(entity)
    return polylines, texts


def _render_dxf(doc, mm_per_px: float | None, title: str | None = None) -> tuple[np.ndarray, dict]:
    polylines, texts = _dxf_primitives(doc)
    if not polylines:
        raise WorkerError("empty_drawing", "the DXF has no line, arc or circle to plot")

    all_points = np.concatenate([points for points, _ in polylines], axis=0)
    xmin, ymin = all_points.min(axis=0)
    xmax, ymax = all_points.max(axis=0)
    if mm_per_px is None:
        span = max(xmax - xmin, ymax - ymin)
        mm_per_px = max(span / 900.0, 0.01)

    margin = 60
    width = int(math.ceil((xmax - xmin) / mm_per_px)) + 2 * margin
    height = int(math.ceil((ymax - ymin) / mm_per_px)) + 2 * margin
    if width > 3000 or height > 3000:
        raise WorkerError(
            "too_large",
            f"the image would be {width} x {height} px at {mm_per_px} mm/px",
            "use a larger mm_per_px value",
        )

    image = np.empty((height, width, 3), dtype=np.uint8)
    image[:, :] = (255, 255, 255)

    def to_px(points: np.ndarray) -> np.ndarray:
        out = np.empty_like(points, dtype=np.float64)
        out[:, 0] = (points[:, 0] - xmin) / mm_per_px + margin
        out[:, 1] = (ymax - points[:, 1]) / mm_per_px + margin
        return out

    for points, closed in polylines:
        pixels = np.round(to_px(points)).astype(np.int32)
        if closed:
            pixels = np.vstack([pixels, pixels[:1]])
        cv2.polylines(image, [pixels], False, (20, 20, 20), 1, cv2.LINE_AA)

    for text, x, y, text_height, _rotation in texts:
        px = int(round((x - xmin) / mm_per_px + margin))
        py = int(round((ymax - y) / mm_per_px + margin))
        font_scale = max(0.35, min(1.2, (text_height / mm_per_px) / 28.0))
        cv2.putText(
            image,
            text.strip(),
            (px, py),
            cv2.FONT_HERSHEY_SIMPLEX,
            font_scale,
            (0, 0, 160),
            1,
            cv2.LINE_AA,
        )

    _caption(
        image,
        [
            str(title) if title else f"dxf plot  {len(polylines)} primitives  {len(texts)} texts",
            f"extent {xmax - xmin:.2f} x {ymax - ymin:.2f} mm  |  {len(polylines)} primitives  {len(texts)} texts",
            f"scale {mm_per_px:.4f} mm/px  ({width} x {height} px)",
        ],
        margin=10,
    )
    info = {
        "primitives": len(polylines),
        "texts": len(texts),
        "extent_mm": {"width": round(float(xmax - xmin), 3), "height": round(float(ymax - ymin), 3)},
        "width_px": width,
        "height_px": height,
        "mm_per_px": round(float(mm_per_px), 6),
    }
    return image, info


def op_dxf_png(params: dict) -> dict:
    _need_engine()
    if ezdxf is None:
        raise WorkerError("engine_missing", f"ezdxf did not import: {DXF_ERROR}")
    project_id = require(params, "project_id", str)
    relative =     require(params, "path", str)
    name = safe_name(require(params, "name", str, default="drawing"))
    mm_per_px = params.get("mm_per_px")
    if mm_per_px is not None:
        mm_per_px = float(mm_per_px)
        if mm_per_px <= 0:
            raise WorkerError("bad_param", "mm_per_px must be positive")

    source = project_path(project_id, relative, must_exist=True)
    doc = ezdxf.readfile(str(source))
    title = params.get("title")
    image, info = _render_dxf(doc, mm_per_px, title)

    out = project_path(project_id, f"observations/{name}.png")
    out.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out), image)

    report = {
        "source": file_record(source),
        "diagnostics": {
            "entities": len(list(doc.modelspace())),
            "errors": len(doc.audit().errors),
        },
        "render": info,
        "files": [file_record(out)],
    }
    write_json(project_path(project_id, f"measurements/{name}-render.json"), report)
    return report


def _page_to_png(page, mm_per_px: float | None) -> tuple[np.ndarray, dict]:
    """Rasterise one PDF page or SVG page at a stated millimetres-per-pixel scale."""
    width_pt, height_pt = page.get_size()
    width_mm = width_pt * 25.4 / 72.0
    height_mm = height_pt * 25.4 / 72.0
    if mm_per_px is None:
        mm_per_px = max(width_mm, height_mm) / 900.0
    px_per_pt = (25.4 / 72.0) / mm_per_px
    bitmap = page.render(scale=px_per_pt)
    image = bitmap.to_pil()
    array = np.array(image.convert("RGB"))
    array = cv2.cvtColor(array, cv2.COLOR_RGB2BGR)
    return array, {
        "width_px": int(array.shape[1]),
        "height_px": int(array.shape[0]),
        "page_mm": {"width": round(width_mm, 3), "height": round(height_mm, 3)},
        "mm_per_px": round(float(mm_per_px), 6),
    }


def op_pdf_png(params: dict) -> dict:
    _need_engine()
    if pypdfium2 is None:
        raise WorkerError("engine_missing", f"pypdfium2 did not import: {PDF_ERROR}")
    project_id = require(params, "project_id", str)
    relative = require(params, "path", str)
    name = safe_name(require(params, "name", str, default="document"))
    mm_per_px = params.get("mm_per_px")
    mm_per_px = float(mm_per_px) if mm_per_px is not None else None

    source = project_path(project_id, relative, must_exist=True)
    title = params.get("title")
    document = pypdfium2.PdfDocument(str(source))
    page = document[0]
    image, info = _page_to_png(page, mm_per_px)
    if title:
        image = _title_bar(image, str(title))
        info["width_px"] = int(image.shape[1])
        info["height_px"] = int(image.shape[0])
        info["title"] = str(title)
    out = project_path(project_id, f"observations/{name}.png")
    out.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out), image)
    report = {
        "source": file_record(source),
        "pages": len(document),
        "render": info,
        "files": [file_record(out)],
    }
    write_json(project_path(project_id, f"measurements/{name}-render.json"), report)
    return report


def op_svg_png(params: dict) -> dict:
    _need_engine()
    if pypdfium2 is None:
        raise WorkerError("engine_missing", f"svglib/pypdfium2 did not import: {PDF_ERROR}")
    project_id = require(params, "project_id", str)
    relative = require(params, "path", str)
    name = safe_name(require(params, "name", str, default="drawing"))
    mm_per_px = params.get("mm_per_px")
    mm_per_px = float(mm_per_px) if mm_per_px is not None else None

    source = project_path(project_id, relative, must_exist=True)
    title = params.get("title")
    try:
        drawing = svg2rlg(str(source))
        pdf_bytes = renderPDF.drawToString(drawing)
        document = pypdfium2.PdfDocument(io.BytesIO(pdf_bytes))
    except Exception as exc:  # noqa: BLE001
        raise WorkerError("unreadable_svg", f"svglib could not read {relative}: {exc}") from exc
    page = document[0]
    image, info = _page_to_png(page, mm_per_px)
    if title:
        image = _title_bar(image, str(title))
        info["width_px"] = int(image.shape[1])
        info["height_px"] = int(image.shape[0])
        info["title"] = str(title)
    out = project_path(project_id, f"observations/{name}.png")
    out.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out), image)
    report = {
        "source": file_record(source),
        "render": info,
        "files": [file_record(out)],
    }
    write_json(project_path(project_id, f"measurements/{name}-render.json"), report)
    return report


OPERATIONS = {
    "health": op_health,
    "mesh_png": op_mesh_png,
    "dxf_png": op_dxf_png,
    "pdf_png": op_pdf_png,
    "svg_png": op_svg_png,
}

if __name__ == "__main__":
    raise SystemExit(serve("render", TOOL, OPERATIONS))
