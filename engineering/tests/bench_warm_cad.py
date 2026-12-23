#!/usr/bin/env python3
"""Measure the cold CAD call against the warm CAD supervisor.

Writes docs/missions/h1-59/evidence/phase-3/warm-cad.json and a text table.

Run:
    .lelu-engineering/shared/venv/bin/python engineering/tests/bench_warm_cad.py
"""

from __future__ import annotations

import json
import subprocess
import sys
import time
from pathlib import Path

import psutil

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "engineering" / "service"))

from supervisor import is_running, pid_path, request, socket_path, stop  # noqa: E402

EVIDENCE = REPO_ROOT / "docs" / "missions" / "h1-59" / "evidence" / "phase-3"
PROJECT = "h1-59-phase3-warm"
PARAMS = {
    "project_id": PROJECT,
    "name": "warm-bracket",
    "length": 60,
    "width": 40,
    "height": 20,
    "hole_diameter": 16,
    "fillet_radius": 4,
}


def peak_rss(pid: int) -> float:
    try:
        return round(psutil.Process(pid).memory_info().rss / (1024 * 1024), 1)
    except psutil.Error:
        return 0.0


def main() -> int:
    results: dict = {}

    stop()

    # Cold: a fresh worker process for one call.
    started = time.perf_counter()
    proc = subprocess.run(
        [
            sys.executable,
            str(REPO_ROOT / "engineering" / "workers" / "cad_worker.py"),
            "--request",
            json.dumps({"operation": "make_part", "params": PARAMS}),
        ],
        capture_output=True,
        text=True,
        cwd=str(REPO_ROOT),
    )
    cold_wall = time.perf_counter() - started
    cold_payload = json.loads(proc.stdout)
    results["cold"] = {
        "wall_s": round(cold_wall, 3),
        "ok": cold_payload["ok"],
        "worker_elapsed_ms": cold_payload["elapsed_ms"],
        "note": "fresh process: interpreter + OCCT import + make_part",
    }

    stop()

    # Warm: the first call starts the supervisor; the next calls reuse it.
    calls = []
    for index in range(3):
        started = time.perf_counter()
        response = request({"operation": "make_part", "params": PARAMS})
        wall = time.perf_counter() - started
        pid = int(pid_path().read_text().strip()) if pid_path().exists() else 0
        calls.append(
            {
                "call": index + 1,
                "wall_s": round(wall, 3),
                "server_elapsed_ms": response.get("elapsed_ms"),
                "ok": response["ok"],
                "pid": pid,
                "peak_rss_mb": peak_rss(pid),
            }
        )
    results["warm"] = {
        "first_call_s": calls[0]["wall_s"],
        "second_call_s": calls[1]["wall_s"],
        "third_call_s": calls[2]["wall_s"],
        "same_pid": len({row["pid"] for row in calls}) == 1,
        "peak_rss_mb": max(row["peak_rss_mb"] for row in calls),
        "calls": calls,
        "note": "first call starts the supervisor; the 2nd and 3rd reuse the same process",
    }

    # Idle timeout: start with a 2 s idle limit, wait, check the process left,
    # then call again and check that a fresh process answers.
    stop()
    idle_limit = 2.0
    first = request({"operation": "health"}, idle=idle_limit)
    pid_before = int(pid_path().read_text().strip()) if pid_path().exists() else 0
    exited_after = None
    for _ in range(80):
        time.sleep(0.1)
        if not socket_path().exists() and not pid_path().exists():
            exited_after = 0.1 * (_ + 1)
            break
    time.sleep(0.2)
    restarted_at = time.perf_counter()
    again = request({"operation": "health"}, idle=idle_limit)
    restart_s = time.perf_counter() - restarted_at
    pid_after = int(pid_path().read_text().strip()) if pid_path().exists() else 0
    results["idle"] = {
        "idle_timeout_s": idle_limit,
        "first_ok": first["ok"],
        "exited_after_s": round(exited_after, 2) if exited_after is not None else None,
        "socket_gone": not socket_path().exists() or pid_before != pid_after,
        "restart_ok": again["ok"],
        "restart_wall_s": round(restart_s, 3),
        "new_pid": pid_before != pid_after,
        "pid_before": pid_before,
        "pid_after": pid_after,
    }
    stop()

    EVIDENCE.mkdir(parents=True, exist_ok=True)
    (EVIDENCE / "warm-cad.json").write_text(json.dumps(results, indent=2) + "\n")

    lines = [
        "H1.59 Phase 3 — warm CAD supervisor against cold start",
        "",
        f"cold call (fresh process)        : {results['cold']['wall_s']:.3f} s",
        f"warm call 1 (starts the process) : {results['warm']['first_call_s']:.3f} s",
        f"warm call 2                      : {results['warm']['second_call_s']:.3f} s",
        f"warm call 3                      : {results['warm']['third_call_s']:.3f} s",
        f"same process for all warm calls  : {results['warm']['same_pid']}",
        f"warm process peak RSS            : {results['warm']['peak_rss_mb']:.1f} MB",
        f"warm speed-up on call 2 vs cold  : {results['cold']['wall_s'] / results['warm']['second_call_s']:.1f}x",
        f"idle timeout                     : {results['idle']['exited_after_s']} s after last call (limit {idle_limit:.0f} s)",
        f"clean restart after idle timeout : {results['idle']['restart_ok']} in {results['idle']['restart_wall_s']:.3f} s, new pid {results['idle']['new_pid']}",
    ]
    text = "\n".join(lines) + "\n"
    (EVIDENCE / "warm-cad.txt").write_text(text)
    print(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
