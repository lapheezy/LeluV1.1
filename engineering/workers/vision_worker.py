#!/usr/bin/env python3
"""Vision worker: contours, measurement in millimetres, overlays, image diff.

Engine: OpenCV headless 5.1.0.95 with numpy and Pillow. No display, no GUI.

Operations
    health      draw a circle of known radius, find it again, compare the area
    contour     threshold one image, take the largest contour, measure it in
                pixels and in millimetres with a stated scale, write an overlay
    difference  compare two images and report the changed area

Run:
    python engineering/workers/vision_worker.py --health
    python engineering/workers/vision_worker.py --request '{"operation":"contour",
        "params":{"project_id":"demo","image_path":"docs/missions/h1-58/reference/lelu-vest-mask-clean.png",
                  "mm_per_px":0.7651,"name":"vest"}}'
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import (  # noqa: E402
    WorkerError,
    file_record,
    project_path,
    repo_path,
    require,
    serve,
    write_json,
)

TOOL = {"name": "opencv-python-headless", "version": "unknown"}

try:
    import cv2
    import numpy as np

    TOOL["version"] = cv2.__version__
    ENGINE_ERROR = None
except Exception as exc:  # noqa: BLE001
    cv2 = None
    ENGINE_ERROR = f"{type(exc).__name__}: {exc}"


def _need_engine() -> None:
    if cv2 is None:
        raise WorkerError(
            "engine_missing",
            f"OpenCV did not import: {ENGINE_ERROR}",
            "run engineering/runtime/bootstrap.py",
        )


def _read_image(path: Path) -> "np.ndarray":
    image = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if image is None:
        raise WorkerError("unreadable_image", f"OpenCV could not read {path}")
    if image.ndim == 3 and image.shape[2] == 4:
        image = cv2.cvtColor(image, cv2.COLOR_BGRA2BGR)
    return image


def _largest_contour(image: "np.ndarray", threshold: int | None) -> tuple:
    if image.ndim == 3:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    else:
        gray = image
    if threshold is None:
        _, binary = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    else:
        _, binary = cv2.threshold(gray, int(threshold), 255, cv2.THRESH_BINARY)
    contours, _ = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not contours:
        raise WorkerError("no_contour", "the thresholded image has no contour")
    contour = max(contours, key=cv2.contourArea)
    return contour, binary


def _measure_contour(contour: "np.ndarray", mm_per_px: float) -> dict:
    area_px = float(cv2.contourArea(contour))
    perimeter_px = float(cv2.arcLength(contour, True))
    x, y, w, h = cv2.boundingRect(contour)
    (_, _), (rw, rh), angle = cv2.minAreaRect(contour)
    return {
        "area_px2": round(area_px, 3),
        "area_mm2": round(area_px * mm_per_px**2, 3),
        "perimeter_px": round(perimeter_px, 3),
        "perimeter_mm": round(perimeter_px * mm_per_px, 3),
        "bounding_box_px": {"x": int(x), "y": int(y), "width": int(w), "height": int(h)},
        "bounding_box_mm": {
            "width": round(w * mm_per_px, 3),
            "height": round(h * mm_per_px, 3),
        },
        "min_area_rect_mm": {
            "width": round(float(rw) * mm_per_px, 3),
            "height": round(float(rh) * mm_per_px, 3),
            "angle_deg": round(float(angle), 3),
        },
        "points": int(len(contour)),
    }


def op_health(params: dict) -> dict:
    _need_engine()
    canvas = np.zeros((240, 240), dtype=np.uint8)
    cv2.circle(canvas, (120, 120), 60, 255, thickness=-1)
    contour, _ = _largest_contour(canvas, threshold=127)
    measured = _measure_contour(contour, mm_per_px=1.0)
    expected = 3.141592653589793 * 60**2
    if abs(measured["area_px2"] - expected) > 0.02 * expected:
        raise WorkerError(
            "health_failed",
            f"circle area {measured['area_px2']} is not within 2% of {expected:.1f}",
        )
    return {
        "engine": "opencv-python-headless",
        "version": cv2.__version__,
        "probe": "filled circle r=60 px",
        "measured_area_px2": measured["area_px2"],
        "expected_area_px2": round(expected, 3),
    }


def op_contour(params: dict) -> dict:
    _need_engine()
    project_id = require(params, "project_id", str)
    image_path = require(params, "image_path", str)
    mm_per_px = float(require(params, "mm_per_px", (int, float)))
    name = require(params, "name", str, default="contour")
    threshold = params.get("threshold")
    if mm_per_px <= 0:
        raise WorkerError("bad_param", "mm_per_px must be positive")

    source = repo_path(image_path, must_exist=True)
    image = _read_image(source)
    contour, binary = _largest_contour(image, threshold)
    measured = _measure_contour(contour, mm_per_px)

    overlay = image.copy()
    if overlay.ndim == 2:
        overlay = cv2.cvtColor(overlay, cv2.COLOR_GRAY2BGR)
    cv2.drawContours(overlay, [contour], -1, (0, 255, 0), 2)
    x, y, w, h = cv2.boundingRect(contour)
    cv2.rectangle(overlay, (x, y), (x + w, y + h), (0, 0, 255), 1)
    label = f"{measured['bounding_box_mm']['width']:.1f} x {measured['bounding_box_mm']['height']:.1f} mm"
    cv2.putText(
        overlay,
        label,
        (max(x - 2, 2), max(y - 8, 14)),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.6,
        (255, 255, 0),
        2,
        cv2.LINE_AA,
    )
    overlay_path = project_path(project_id, f"observations/{name}-overlay.png")
    overlay_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(overlay_path), overlay)

    mask_path = project_path(project_id, f"observations/{name}-mask.png")
    cv2.imwrite(str(mask_path), binary)

    report = {
        "source": file_record(source),
        "image_size_px": {"width": int(image.shape[1]), "height": int(image.shape[0])},
        "scale": {"mm_per_px": mm_per_px, "stated_by": "caller"},
        "threshold": "otsu" if threshold is None else int(threshold),
        "measurement": measured,
        "files": [file_record(overlay_path), file_record(mask_path)],
    }
    report_path = project_path(project_id, f"measurements/{name}-vision.json")
    write_json(report_path, report)
    return report


def op_difference(params: dict) -> dict:
    _need_engine()
    project_id = require(params, "project_id", str)
    first = repo_path(require(params, "image_a", str), must_exist=True)
    second = repo_path(require(params, "image_b", str), must_exist=True)
    name = require(params, "name", str, default="diff")
    threshold = int(require(params, "threshold", int, default=16))

    a = _read_image(first)
    b = _read_image(second)
    if a.shape != b.shape:
        raise WorkerError(
            "size_mismatch",
            f"image sizes differ: {a.shape} against {b.shape}",
            "resize one image first, or compare images of the same size",
        )
    diff = cv2.absdiff(a, b)
    if diff.ndim == 3:
        diff_gray = cv2.cvtColor(diff, cv2.COLOR_BGR2GRAY)
    else:
        diff_gray = diff
    changed = diff_gray > threshold
    changed_px = int(changed.sum())
    total_px = int(changed.size)
    ys, xs = np.nonzero(changed)
    bbox = None
    if changed_px:
        bbox = {
            "x": int(xs.min()),
            "y": int(ys.min()),
            "width": int(xs.max() - xs.min() + 1),
            "height": int(ys.max() - ys.min() + 1),
        }
    heat = cv2.applyColorMap(cv2.normalize(diff_gray, None, 0, 255, cv2.NORM_MINMAX), cv2.COLORMAP_INFERNO)
    heat_path = project_path(project_id, f"observations/{name}-diff.png")
    heat_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(heat_path), heat)

    report = {
        "image_a": file_record(first),
        "image_b": file_record(second),
        "mean_abs_difference": round(float(diff_gray.mean()), 4),
        "max_abs_difference": int(diff_gray.max()),
        "threshold": threshold,
        "changed_pixels": changed_px,
        "changed_fraction": round(changed_px / total_px, 6),
        "changed_bounding_box_px": bbox,
        "files": [file_record(heat_path)],
    }
    write_json(project_path(project_id, f"measurements/{name}-diff.json"), report)
    return report


OPERATIONS = {"health": op_health, "contour": op_contour, "difference": op_difference}

if __name__ == "__main__":
    raise SystemExit(serve("vision", TOOL, OPERATIONS))
