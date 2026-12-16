#!/usr/bin/env python3
"""D17 strict hash chain. Uses only D17 shell + stored loops.json.
No fallback to older files. Beads are built from stored loop indices."""
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
EV = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d17")
SHELL = os.path.join(EV, "shell", "vest-whole-grid-d17.stl")
LOOPS = os.path.join(EV, "shell", "loops.json")
CHAIN = os.path.join(EV, "chain")


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for b in iter(lambda: fh.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def need(path, label):
    if not os.path.exists(path):
        raise SystemExit(f"ERROR: missing {label}: {path}")
    return path


def main():
    os.makedirs(CHAIN, exist_ok=True)
    shell = need(SHELL, "D17 shell (no fallback)")
    loops_path = need(LOOPS, "D17 loops.json (no fallback)")
    shell_sha = sha(shell)
    loops_sha = sha(loops_path)
    print(f"shell: {shell} sha256={shell_sha}")
    print(f"loops: {loops_path} sha256={loops_sha}")
    loops = json.load(open(loops_path))
    names = [l.get("name") for l in loops.get("loops", [])]
    print(f"loops count={len(names)} names={names}")
    required = {
        "back openings": 14, "front bays": 18, "shoulder holes": 10, "outline": 1,
    }
    if len(names) != 43:
        raise SystemExit(
            "ERROR: D17 loops.json has %d loops; 43 bead loops are required "
            "(14 back openings, 18 front bays, 10 shoulder holes, 1 outline). "
            "Missing loop definitions must be saved by the shell stage; no fallback." % len(names)
        )
    # Bead construction from stored loop vertex indices belongs here; it is
    # blocked while loops.json lacks the 29 non-opening loops.
    raise SystemExit("ERROR: bead stage blocked by incomplete loops.json")


if __name__ == "__main__":
    main()
