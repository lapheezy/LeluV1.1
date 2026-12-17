#!/usr/bin/env python3
"""Runnable playbook entry for the H1-59 fast CAD loop.

All settings, camera, parts and scripts live in docs/missions/h1-59/engine/.
"""
from __future__ import annotations
import os, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ENGINE = os.path.join(ROOT, "docs/missions/h1-59/engine")


def main() -> int:
    mode = sys.argv[1] if len(sys.argv) > 1 else "proof"
    if mode == "proof":
        script = os.path.join(ENGINE, "proof_run.py")
    elif mode == "d68":
        script = os.path.join(ENGINE, "job_d68.py")
    elif os.path.isfile(os.path.join(ENGINE, mode + ".py")):
        script = os.path.join(ENGINE, mode + ".py")
    else:
        print("modes: proof | d68 | <engine script name>")
        return 2
    return subprocess.call([sys.executable, script], cwd=ROOT)


if __name__ == "__main__":
    raise SystemExit(main())
