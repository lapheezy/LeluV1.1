#!/usr/bin/env python3
"""Produce the four H1.59 Phase 2 artifacts by calling the real workers.

Everything here goes through the worker entry points, as LÉLU does. Nothing is
typed by hand: the drawing dimensions come from the STEP file that the CAD
worker exported and then read back.

Output: docs/missions/h1-59/evidence/08-cad, 09-mesh, 10-vision, 11-drawing,
and 12-artifacts-summary.json.

Run:
    .lelu-engineering/shared/venv/bin/python engineering/tests/make_artifacts.py
"""

from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
WORKERS = REPO_ROOT / "engineering" / "workers"
PROJECT = "h1-59-evidence"
PROJECT_ROOT = REPO_ROOT / ".lelu-engineering" / "projects" / PROJECT
EVIDENCE = REPO_ROOT / "docs" / "missions" / "h1-59" / "evidence"

VEST_MASK = "docs/missions/h1-58/reference/lelu-vest-mask-clean.png"
MM_PER_PX = 0.7651  # stated by H1.58: reference/lelu-vest-net.json "px_mm"


def call(worker: str, operation: str, params: dict) -> dict:
    request = json.dumps({"operation": operation, "params": params})
    proc = subprocess.run(
        [sys.executable, str(WORKERS / f"{worker}_worker.py"), "--request", request],
        capture_output=True,
        text=True,
        cwd=str(REPO_ROOT),
    )
    payload = json.loads(proc.stdout)
    if not payload.get("ok"):
        raise SystemExit(f"{worker}.{operation} failed: {json.dumps(payload['error'], indent=2)}")
    return payload["result"]


def copy_out(relative: str, target_dir: Path) -> dict:
    source = PROJECT_ROOT / relative
    if not source.exists():
        raise SystemExit(f"worker did not write {source}")
    target_dir.mkdir(parents=True, exist_ok=True)
    target = target_dir / source.name
    shutil.copy2(source, target)
    return {
        "path": str(target.relative_to(REPO_ROOT)),
        "bytes": target.stat().st_size,
        "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
    }


def main() -> int:
    summary = {"project": PROJECT, "artifacts": {}}

    # 1. CAD: one solid with a hole and a fillet, exported and measured from file.
    cad = call(
        "cad",
        "make_part",
        {
            "project_id": PROJECT,
            "name": "bracket",
            "length": 60,
            "width": 40,
            "height": 20,
            "hole_diameter": 16,
            "fillet_radius": 4,
        },
    )
    cad_dir = EVIDENCE / "08-cad"
    cad_files = [copy_out("exports/bracket.step", cad_dir), copy_out("exports/bracket.stl", cad_dir)]
    (cad_dir / "cad-measurements.json").write_text(json.dumps(cad, indent=2) + "\n")
    summary["artifacts"]["cad"] = {
        "files": cad_files,
        "measured_from_step": cad["measured_from_step"],
        "measured_from_stl": cad["measured_from_stl"],
        "measured_hole_diameter_mm": cad["measured_hole_diameter_mm"],
        "checks": cad["checks"],
    }

    # 2. Mesh: one real watertight boolean.
    mesh = call(
        "mesh",
        "boolean",
        {
            "project_id": PROJECT,
            "name": "plate",
            "box_mm": [60, 40, 20],
            "hole_radius_mm": 8,
            "sections": 128,
        },
    )
    mesh_dir = EVIDENCE / "09-mesh"
    mesh_files = [copy_out("exports/plate.stl", mesh_dir)]
    (mesh_dir / "mesh-measurements.json").write_text(json.dumps(mesh, indent=2) + "\n")
    summary["artifacts"]["mesh"] = {
        "files": mesh_files,
        "before": mesh["inputs"],
        "after": mesh["result"],
        "expected_volume_mm3": mesh["expected_volume_mm3"],
        "volume_removed_mm3": mesh["volume_removed_mm3"],
        "checks": mesh["checks"],
        "reread_from_stl": mesh["reread_from_stl"],
    }

    # 3. Vision: one real image, contour, millimetres, overlay.
    vision = call(
        "vision",
        "contour",
        {
            "project_id": PROJECT,
            "image_path": VEST_MASK,
            "mm_per_px": MM_PER_PX,
            "name": "vest-mask",
        },
    )
    vision_dir = EVIDENCE / "10-vision"
    vision_files = [
        copy_out("observations/vest-mask-overlay.png", vision_dir),
        copy_out("observations/vest-mask-mask.png", vision_dir),
    ]
    (vision_dir / "vision-measurements.json").write_text(json.dumps(vision, indent=2) + "\n")
    summary["artifacts"]["vision"] = {
        "files": vision_files,
        "source": vision["source"],
        "image_size_px": vision["image_size_px"],
        "scale": vision["scale"],
        "measurement": vision["measurement"],
    }

    # 4. Drawing: DXF + SVG + PDF from the CAD solid's real dimensions.
    step_measured = cad["measured_from_step"]
    length = step_measured["bounding_box"]["size_mm"][0]
    height = step_measured["bounding_box"]["size_mm"][2]
    hole = cad["measured_hole_diameter_mm"]
    hole_x = (step_measured["bounding_box"]["min_mm"][0] + step_measured["bounding_box"]["max_mm"][0]) / 2.0
    drawing = call(
        "draw",
        "drawing",
        {
            "project_id": PROJECT,
            "name": "bracket",
            "length": length,
            "height": height,
            "hole_diameter": hole,
            "hole_center_x": hole_x,
            "scale": 1.0,
            "source": "cad_worker make_part, measured from exports/bracket.step",
        },
    )
    drawing_dir = EVIDENCE / "11-drawing"
    drawing_files = [
        copy_out("drawings/bracket.dxf", drawing_dir),
        copy_out("drawings/bracket.svg", drawing_dir),
        copy_out("drawings/bracket.pdf", drawing_dir),
    ]
    (drawing_dir / "drawing-check.json").write_text(json.dumps(drawing, indent=2) + "\n")
    summary["artifacts"]["drawing"] = {
        "files": drawing_files,
        "model_dimensions_mm": drawing["model_dimensions_mm"],
        "scale": drawing["scale"],
        "units": drawing["units"],
        "check": drawing["check"],
    }

    out = EVIDENCE / "12-artifacts-summary.json"
    out.write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
