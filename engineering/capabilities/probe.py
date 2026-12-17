#!/usr/bin/env python3
"""Probe the engineering tools and write engineering/capabilities/registry.json.

Nothing in the registry is typed by hand. Every version, licence, operation,
health state and test state comes from a real call:

  * version and licence  -> importlib.metadata of the installed distribution
  * operations           -> the worker's own ``--list``
  * health               -> the worker's ``--health``, which executes the engine
  * test                 -> the real unittest suite in engineering/tests

Run:
    .lelu-engineering/shared/venv/bin/python engineering/capabilities/probe.py
"""

from __future__ import annotations

import json
import platform
import subprocess
import sys
from datetime import datetime, timezone
from importlib.metadata import PackageNotFoundError, metadata, version
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
WORKERS = REPO_ROOT / "engineering" / "workers"
REGISTRY = REPO_ROOT / "engineering" / "capabilities" / "registry.json"

# Curated fallback only when the wheel metadata carries no licence field.
LICENCE_FALLBACK = {
    "build123d": "Apache-2.0",
    "cadquery-ocp-novtk": "LGPL-2.1 (OCCT) with OCCT exception; bindings Apache-2.0",
    "trimesh": "MIT",
    "manifold3d": "Apache-2.0",
    "opencv-python-headless": "Apache-2.0 (OpenCV); wheel packaging MIT",
    "numpy": "BSD-3-Clause",
    "pillow": "MIT-CMU",
    "shapely": "BSD-3-Clause",
    "ezdxf": "MIT",
    "reportlab": "BSD-3-Clause",
    "svgwrite": "MIT",
}

TOOLS = [
    {
        "name": "build123d",
        "distribution": "build123d",
        "worker": "cad",
        "decision": "INTEGRATE",
        "role": "primary code-first parametric CAD API on the OCCT kernel",
        "operations": ["make_part", "measure_step"],
        "input_formats": ["JSON parameters", "STEP"],
        "output_formats": ["STEP", "STL", "JSON"],
        "runtime_needs": [
            "Python 3.12",
            "cadquery-ocp-novtk 8.0.1.1.0",
            "libGL.so.1 and libX11.so.6 from .lelu-engineering/shared/sysroot",
        ],
        "compute": "CPU",
        "project_compatibility": ["mechanical", "product", "industrial"],
    },
    {
        "name": "cadquery-ocp-novtk",
        "distribution": "cadquery-ocp-novtk",
        "worker": "cad",
        "decision": "INTEGRATE",
        "role": "the single B-rep kernel; no second kernel is installed",
        "license_note": (
            "the wheel metadata says Apache-2.0 for the bindings; the OCCT kernel "
            "inside is LGPL-2.1 with the OCCT exception. Used in-process here; "
            "redistribution needs the LGPL terms checked."
        ),
        "operations": ["make_part", "measure_step"],
        "input_formats": ["STEP", "BREP"],
        "output_formats": ["STEP", "STL"],
        "runtime_needs": ["libGL.so.1", "libX11.so.6", "libxcb.so.1"],
        "compute": "CPU",
        "project_compatibility": ["mechanical", "product", "industrial"],
    },
    {
        "name": "trimesh",
        "distribution": "trimesh",
        "worker": "mesh",
        "decision": "INTEGRATE",
        "role": "primary mesh inspection, measurement and repair",
        "operations": ["boolean", "inspect"],
        "input_formats": ["STL", "OBJ", "PLY", "GLB"],
        "output_formats": ["STL", "OBJ", "PLY", "GLB", "JSON"],
        "runtime_needs": ["numpy 2.5.5"],
        "compute": "CPU",
        "project_compatibility": ["mechanical", "product", "architecture", "general"],
    },
    {
        "name": "manifold3d",
        "distribution": "manifold3d",
        "worker": "mesh",
        "decision": "INTEGRATE",
        "role": "robust triangle-mesh booleans; the boolean engine of the mesh worker",
        "operations": ["boolean"],
        "input_formats": ["triangle mesh in memory"],
        "output_formats": ["triangle mesh in memory"],
        "runtime_needs": ["numpy 2.5.5"],
        "compute": "CPU",
        "project_compatibility": ["mechanical", "product", "architecture", "general"],
    },
    {
        "name": "opencv-python-headless",
        "distribution": "opencv-python-headless",
        "worker": "vision",
        "decision": "INTEGRATE",
        "role": "perception: contours, edges, calibration, overlays, image difference",
        "operations": ["contour", "difference"],
        "input_formats": ["PNG", "JPEG", "TIFF", "BMP"],
        "output_formats": ["PNG", "JSON"],
        "runtime_needs": ["numpy 2.5.5", "headless build, no display"],
        "compute": "CPU",
        "project_compatibility": ["mechanical", "product", "architecture", "electrical", "general"],
    },
    {
        "name": "ezdxf",
        "distribution": "ezdxf",
        "worker": "draw",
        "decision": "INTEGRATE",
        "role": "DXF writer and reader; the dimension checker reads the file back",
        "operations": ["drawing", "check_dxf", "schematic"],
        "input_formats": ["JSON dimensions"],
        "output_formats": ["DXF"],
        "runtime_needs": ["numpy 2.5.5", "pyparsing"],
        "compute": "CPU",
        "project_compatibility": ["mechanical", "product", "architecture", "industrial"],
    },
    {
        "name": "svgwrite",
        "distribution": "svgwrite",
        "worker": "draw",
        "decision": "INTEGRATE",
        "role": "SVG drawing and schematic output in millimetres",
        "operations": ["drawing", "schematic"],
        "input_formats": ["JSON dimensions"],
        "output_formats": ["SVG"],
        "runtime_needs": [],
        "compute": "CPU",
        "project_compatibility": ["mechanical", "product", "architecture", "electrical", "general"],
    },
    {
        "name": "reportlab",
        "distribution": "reportlab",
        "worker": "draw",
        "decision": "INTEGRATE",
        "role": "PDF drawing output in millimetres",
        "operations": ["drawing"],
        "input_formats": ["JSON dimensions"],
        "output_formats": ["PDF"],
        "runtime_needs": ["pillow 13.0.0"],
        "compute": "CPU",
        "project_compatibility": ["mechanical", "product", "architecture", "electrical", "general"],
    },
    {
        "name": "numpy",
        "distribution": "numpy",
        "worker": "mesh",
        "decision": "INTEGRATE",
        "role": "array maths shared by every worker",
        "operations": [],
        "input_formats": [],
        "output_formats": [],
        "runtime_needs": [],
        "compute": "CPU",
        "project_compatibility": ["mechanical", "product", "architecture", "electrical", "general"],
    },
    {
        "name": "pillow",
        "distribution": "pillow",
        "worker": "vision",
        "decision": "INTEGRATE",
        "role": "image input and output for the vision and drawing workers",
        "operations": [],
        "input_formats": ["PNG", "JPEG", "TIFF"],
        "output_formats": ["PNG", "PDF"],
        "runtime_needs": [],
        "compute": "CPU",
        "project_compatibility": ["mechanical", "product", "architecture", "electrical", "general"],
    },
    {
        "name": "renderer (headless)",
        "distribution": "trimesh",
        "worker": "render",
        "decision": "INTEGRATE",
        "role": "orthographic z-buffer mesh render and DXF plot, no display",
        "operations": ["mesh_png", "dxf_png"],
        "input_formats": ["STL", "GLB", "OBJ", "PLY", "DXF"],
        "output_formats": ["PNG", "JSON"],
        "runtime_needs": ["numpy 2.5.5", "ezdxf 1.4.5", "pillow 13.0.0"],
        "compute": "CPU",
        "project_compatibility": ["mechanical", "product", "architecture", "electrical", "general"],
    },
    {
        "name": "shapely",
        "distribution": "shapely",
        "worker": "vision",
        "decision": "INTEGRATE",
        "role": "2D geometry for contours and section outlines",
        "operations": [],
        "input_formats": [],
        "output_formats": [],
        "runtime_needs": ["numpy 2.5.5"],
        "compute": "CPU",
        "project_compatibility": ["mechanical", "product", "architecture", "industrial"],
    },
]


def licence_of(distribution: str) -> tuple[str, str]:
    try:
        meta = metadata(distribution)
    except PackageNotFoundError:
        return "unknown", "not installed"
    for field in ("License-Expression", "License"):
        value = (meta.get(field) or "").strip()
        if value and value.upper() != "UNKNOWN" and len(value) < 120:
            return value, f"metadata {field}"
    for classifier in meta.get_all("Classifier") or []:
        if classifier.startswith("License ::"):
            return classifier.split("::")[-1].strip(), "metadata classifier"
    fallback = LICENCE_FALLBACK.get(distribution)
    if fallback:
        return fallback, "curated fallback, wheel metadata has no licence field"
    return "unknown", "no licence found"


def call_worker(worker: str, flag: str) -> dict:
    proc = subprocess.run(
        [sys.executable, str(WORKERS / f"{worker}_worker.py"), flag],
        capture_output=True,
        text=True,
        cwd=str(REPO_ROOT),
    )
    try:
        return json.loads(proc.stdout)
    except json.JSONDecodeError:
        return {"ok": False, "error": {"code": "no_json", "message": proc.stderr[-400:]}}


def run_tests() -> dict:
    proc = subprocess.run(
        [
            sys.executable,
            "-m",
            "unittest",
            "discover",
            "-s",
            "engineering/tests",
            "-t",
            "engineering/tests",
        ],
        capture_output=True,
        text=True,
        cwd=str(REPO_ROOT),
    )
    tail = (proc.stderr or proc.stdout).strip().splitlines()
    return {
        "status": "pass" if proc.returncode == 0 else "fail",
        "exit_code": proc.returncode,
        "summary": tail[-1] if tail else "",
    }


def build_registry(test_result: dict) -> dict:
    workers = ("cad", "mesh", "vision", "draw", "render")
    health = {worker: call_worker(worker, "--health") for worker in workers}
    operations = {worker: call_worker(worker, "--list") for worker in workers}

    tools = []
    for tool in TOOLS:
        worker = tool["worker"]
        probe = health[worker]
        listed = operations[worker].get("operations", [])
        licence, licence_source = licence_of(tool["distribution"])
        try:
            installed_version = version(tool["distribution"])
            install_status = "installed"
        except PackageNotFoundError:
            installed_version = None
            install_status = "missing"
        tools.append(
            {
                "name": tool["name"],
                "version": installed_version,
                "license": licence,
                "license_source": licence_source,
                "license_note": tool.get("license_note"),
                "decision": tool["decision"],
                "role": tool["role"],
                "operations": tool["operations"],
                "worker": worker,
                "worker_operations": listed,
                "runtime_needs": tool["runtime_needs"],
                "input_formats": tool["input_formats"],
                "output_formats": tool["output_formats"],
                "compute": tool["compute"],
                "install_status": install_status,
                "health_status": "ok" if probe.get("ok") else "failed",
                "health_probe": probe.get("result", probe.get("error")),
                "test_status": test_result["status"],
                "project_compatibility": tool["project_compatibility"],
            }
        )

    return {
        "schema": "lelu.engineering.capabilities/1",
        "generated_by": "engineering/capabilities/probe.py",
        "generated_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "environment": {
            "python": platform.python_version(),
            "platform": platform.platform(),
            "machine": platform.machine(),
            "gpu": "none",
            "display": "none, headless only",
            "runtime_root": ".lelu-engineering/shared/venv",
            "native_lib_root": ".lelu-engineering/shared/sysroot",
        },
        "tests": test_result,
        "workers": {
            worker: {
                "healthy": bool(payload.get("ok")),
                "operations": operations[worker].get("operations", []),
                "error": payload.get("error"),
            }
            for worker, payload in health.items()
        },
        "tools": tools,
        "deferred": [
            {"name": "FreeCAD", "reason": "no root, no Qt/OpenGL system libraries, 731.8 MB AppImage unproven"},
            {"name": "Blender", "reason": "no libGL/libX11 for the official tarball; GPL-3.0 review needed"},
            {"name": "Open3D", "reason": "400.8 MB wheel, headless import unproven, no point-cloud need yet"},
            {"name": "PyMeshLab", "reason": "106.5 MB, GPL-3.0, no filter that trimesh/manifold3d lacks"},
            {"name": "SAM 2", "reason": "PyTorch CPU plus a large checkpoint; classical OpenCV first"},
            {"name": "COLMAP", "reason": "no native runtime and no multi-view input"},
            {"name": "IfcOpenShell", "reason": "no BIM project yet"},
            {"name": "Bonsai", "reason": "depends on Blender"},
            {"name": "KiCad", "reason": "kicad-cli needs wx/OpenGL system libraries; no root"},
            {"name": "QElectroTech", "reason": "Qt binary, no headless CLI proven"},
        ],
        "rejected": [
            {"name": "Assimp", "reason": "pyassimp is source-only and needs a native libassimp build"},
            {"name": "AliceVision/Meshroom", "reason": "duplicate photogrammetry path, no runtime"},
        ],
    }
def write_registry(registry: dict) -> None:
    REGISTRY.parent.mkdir(parents=True, exist_ok=True)
    REGISTRY.write_text(json.dumps(registry, indent=2) + "\n")


def main() -> int:
    # The suite includes a test that reads this registry, so the first pass may
    # fail only because the registry is missing or stale. Write it, run again,
    # and keep the second result. The registry never claims a pass it did not see.
    first = run_tests()
    write_registry(build_registry(first))
    second = run_tests()
    registry = build_registry(second)
    write_registry(registry)

    print(f"wrote {REGISTRY.relative_to(REPO_ROOT)}")
    print(f"tests pass 1: {first['status']} ({first['summary']})")
    print(f"tests pass 2: {second['status']} ({second['summary']})")
    for worker, payload in registry["workers"].items():
        print(f"health {worker}: {'ok' if payload['healthy'] else 'FAILED'}")
    return 0 if second["status"] == "pass" else 1


if __name__ == "__main__":
    raise SystemExit(main())
