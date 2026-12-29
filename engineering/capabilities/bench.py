#!/usr/bin/env python3
"""Measure the engineering workers. Numbers only, no guesses.

For each operation: wall time, CPU time (user + system) and sampled peak RSS of
the worker process. The worker is a separate process, so the cold start includes
the Python interpreter and the engine import.

Output: docs/missions/h1-59/evidence/13-performance.json and a text table.

Run:
    .lelu-engineering/shared/venv/bin/python engineering/capabilities/bench.py
"""

from __future__ import annotations

import json
import resource
import subprocess
import sys
import time
from pathlib import Path

import psutil

REPO_ROOT = Path(__file__).resolve().parents[2]
WORKERS = REPO_ROOT / "engineering" / "workers"
EVIDENCE = REPO_ROOT / "docs" / "missions" / "h1-59" / "evidence"
PROJECT = "h1-59-bench"

# Fast enough to run at every edit in Phase 4?
BUDGET_MS = 2000


def _cpu_children() -> float:
    usage = resource.getrusage(resource.RUSAGE_CHILDREN)
    return usage.ru_utime + usage.ru_stime


def measure(worker: str, operation: str, params: dict | None = None) -> dict:
    request = json.dumps({"operation": operation, "params": params or {}})
    command = [sys.executable, str(WORKERS / f"{worker}_worker.py"), "--request", request]
    cpu_before = _cpu_children()
    started = time.perf_counter()
    proc = psutil.Popen(command, cwd=str(REPO_ROOT), stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    peak_rss = 0
    while proc.poll() is None:
        try:
            peak_rss = max(peak_rss, proc.memory_info().rss)
        except psutil.Error:
            pass
        time.sleep(0.004)
    stdout, stderr = proc.communicate()
    wall_ms = (time.perf_counter() - started) * 1000.0
    cpu_ms = (_cpu_children() - cpu_before) * 1000.0
    try:
        payload = json.loads(stdout)
    except json.JSONDecodeError:
        payload = {"ok": False, "error": {"message": stderr.decode()[-300:]}}
    return {
        "worker": worker,
        "operation": operation,
        "ok": bool(payload.get("ok")),
        "wall_ms": round(wall_ms, 1),
        "cpu_ms": round(cpu_ms, 1),
        "peak_rss_mb": round(peak_rss / (1024 * 1024), 1),
        "fast_enough_for_every_edit": wall_ms <= BUDGET_MS,
        "error": payload.get("error"),
    }


def find_image_pair() -> tuple[str, str] | None:
    import cv2

    views = REPO_ROOT / "docs" / "missions" / "h1-58" / "views"
    candidates = sorted(views.glob("*.png"))
    shapes = {}
    for path in candidates:
        image = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
        if image is None:
            continue
        shapes.setdefault(image.shape, []).append(path)
    by_name = {path.name: path for path in candidates}
    # Prefer the same view of the same model across two rounds, so the
    # difference means something.
    for view in ("front", "back", "3q", "dif"):
        a = by_name.get(f"round31-{view}.png")
        b = by_name.get(f"round32-{view}.png")
        if a is not None and b is not None:
            shape_a = cv2.imread(str(a), cv2.IMREAD_GRAYSCALE)
            shape_b = cv2.imread(str(b), cv2.IMREAD_GRAYSCALE)
            if shape_a is not None and shape_b is not None and shape_a.shape == shape_b.shape:
                return (str(a.relative_to(REPO_ROOT)), str(b.relative_to(REPO_ROOT)))
    for shape, paths in shapes.items():
        if len(paths) >= 2:
            return (
                str(paths[0].relative_to(REPO_ROOT)),
                str(paths[1].relative_to(REPO_ROOT)),
            )
    return None


def main() -> int:
    results = []

    for worker in ("cad", "mesh", "vision", "draw"):
        results.append(measure(worker, "health"))

    results.append(
        measure(
            "cad",
            "make_part",
            {
                "project_id": PROJECT,
                "name": "bench-bracket",
                "length": 60,
                "width": 40,
                "height": 20,
                "hole_diameter": 16,
                "fillet_radius": 4,
            },
        )
    )
    results.append(
        measure(
            "mesh",
            "boolean",
            {
                "project_id": PROJECT,
                "name": "bench-plate",
                "box_mm": [60, 40, 20],
                "hole_radius_mm": 8,
                "sections": 128,
            },
        )
    )

    pair = find_image_pair()
    if pair:
        results.append(
            measure(
                "vision",
                "difference",
                {
                    "project_id": PROJECT,
                    "image_a": pair[0],
                    "image_b": pair[1],
                    "name": "bench-diff",
                },
            )
        )
    results.append(
        measure(
            "draw",
            "drawing",
            {
                "project_id": PROJECT,
                "name": "bench-drawing",
                "length": 60,
                "height": 20,
                "hole_diameter": 16,
                "hole_center_x": 30,
                "scale": 1.0,
                "source": "bench",
            },
        )
    )

    payload = {
        "budget_ms_for_every_edit": BUDGET_MS,
        "note": "wall and CPU are measured per worker process; peak RSS is sampled every 4 ms",
        "image_pair": pair,
        "results": results,
    }
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    (EVIDENCE / "13-performance.json").write_text(json.dumps(payload, indent=2) + "\n")

    lines = [
        "H1.59 Phase 2 — measured worker performance",
        "",
        "Each row is one worker process. Cold start includes the Python interpreter",
        "and the engine import. Peak RSS is sampled every 4 ms.",
        "",
        f"{'worker':8} {'operation':12} {'ok':3} {'wall ms':>9} {'cpu ms':>9} {'peak MB':>8}  every edit?",
    ]
    for row in results:
        lines.append(
            f"{row['worker']:8} {row['operation']:12} {str(row['ok']):3} "
            f"{row['wall_ms']:9.1f} {row['cpu_ms']:9.1f} {row['peak_rss_mb']:8.1f}  "
            f"{'yes' if row['fast_enough_for_every_edit'] else 'no'}"
        )
    lines.append("")
    lines.append(f"Budget for every edit: {BUDGET_MS} ms wall.")
    if pair:
        lines.append(f"Image difference pair: {pair[0]} against {pair[1]}")
    text = "\n".join(lines) + "\n"
    (EVIDENCE / "13-performance.txt").write_text(text)
    print(text)
    return 0 if all(row["ok"] for row in results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
