#!/usr/bin/env python3
"""Repeatable, idempotent install of the H1.59 engineering runtime.

No root. No apt. No GPU. No display.

What it does
  1. Creates a Python virtual environment under ``.lelu-engineering/shared/venv``.
  2. Installs the pinned, hashed wheels from ``requirements-engineering.txt``
     with ``--require-hashes``, so a changed wheel is refused.
  3. Unpacks the system libraries that the OCCT wheel links against
     (libGL, libX11 and their small dependencies) into
     ``.lelu-engineering/shared/sysroot``. The container has no root and no
     package lists, so the .deb files are fetched from the Ubuntu archive and
     extracted without installing them.
  4. Runs the health probe of every worker and fails if one is not healthy.

Run from anywhere:
    python3 engineering/runtime/bootstrap.py
    python3 engineering/runtime/bootstrap.py --check     # verify only
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
RUNTIME = REPO_ROOT / ".lelu-engineering" / "shared"
VENV = RUNTIME / "venv"
SYSROOT = RUNTIME / "sysroot"
REQUIREMENTS = REPO_ROOT / "engineering" / "runtime" / "requirements-engineering.txt"
WORKERS = ["cad", "mesh", "vision", "draw"]

ARCHIVE = "http://archive.ubuntu.com/ubuntu/pool/main"

# Ubuntu 24.04 (noble) amd64. The OCCT wheel needs libGL.so.1 and libX11.so.6;
# the rest are their small dependencies. Sizes are the compressed .deb size.
SYSROOT_PACKAGES = [
    ("libb/libbsd/libbsd0_0.12.1-1build1_amd64.deb",
     "8e97b7d541416512a81e7845c5f21910344c9c5c610893cf265d3298e0caad6b"),
    ("libg/libglvnd/libglvnd0_1.7.0-1build1_amd64.deb",
     "33f5e07c74f73c2bfb44086ae0f9e6da52acd6c104d30ffe8fd768d8253d5e82"),
    ("libg/libglvnd/libgl1_1.7.0-1build1_amd64.deb",
     "e2b2fadeb883f073b566ad1d7874f6702397514d258473e96152a89d4d502a09"),
    ("libg/libglvnd/libglx0_1.7.0-1build1_amd64.deb",
     "aa4953182f30abde90cb5b072e83d7286b557b325769b8686196a7bd396d8795"),
    ("libg/libglvnd/libegl1_1.7.0-1build1_amd64.deb",
     "e549f7776216f7bd3b1c216729fb40a97a562e2eb7c563cde632b4931f9a4e57"),
    ("libm/libmd/libmd0_1.1.0-2build1_amd64.deb",
     "77f8cdbf03a43656bbf6604e18bd16834fc8bf2c949d4fbdf24ac297869b667a"),
    ("libx/libx11/libx11-6_1.8.7-1build1_amd64.deb",
     "397f84347476a3c5786b39f3ff6f0f82866eb3d8be6d2ad3efeadf019efe5b80"),
    ("libx/libxau/libxau6_1.0.9-1build6_amd64.deb",
     "e40d29f1d1a62393bacaedebe0da3d9006084152a9f7e5e029293f08ce1c5c80"),
    ("libx/libxcb/libxcb1_1.15-1ubuntu2_amd64.deb",
     "e1c6611d11ad7398326f1bf028afc34c3b14c51d917a3426b966ed4b9687fa58"),
    ("libx/libxdmcp/libxdmcp6_1.1.3-0ubuntu6_amd64.deb",
     "bcd336fce11ce2a45f34d0f95e6980af22529f22147e8f98c156e5cee8ee42bb"),
]


def log(message: str) -> None:
    print(f"[bootstrap] {message}", flush=True)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def venv_python() -> Path:
    return VENV / "bin" / "python"


def ensure_venv() -> None:
    if venv_python().exists():
        log(f"venv present: {venv_python()}")
        return
    log("creating venv")
    subprocess.run([sys.executable, "-m", "venv", str(VENV)], check=True)


def ensure_wheels() -> None:
    marker = VENV / ".requirements.sha256"
    wanted = sha256(REQUIREMENTS)
    if marker.exists() and marker.read_text().strip() == wanted:
        log("wheels already installed for this requirements file")
        return
    log("installing pinned wheels with --require-hashes")
    subprocess.run(
        [
            str(venv_python()),
            "-m",
            "pip",
            "install",
            "--disable-pip-version-check",
            "--require-hashes",
            "--only-binary=:all:",
            "-r",
            str(REQUIREMENTS),
        ],
        check=True,
    )
    marker.write_text(wanted + "\n")


def ensure_sysroot() -> None:
    libdir = SYSROOT / "usr" / "lib" / "x86_64-linux-gnu"
    needed = ["libGL.so.1", "libX11.so.6", "libxcb.so.1", "libGLX.so.0"]
    if all((libdir / name).exists() for name in needed):
        log(f"system libraries present: {libdir}")
        return
    debs = SYSROOT / "debs"
    debs.mkdir(parents=True, exist_ok=True)
    for relative, expected in SYSROOT_PACKAGES:
        name = Path(relative).name
        target = debs / name
        if not target.exists() or sha256(target) != expected:
            url = f"{ARCHIVE}/{relative}"
            log(f"fetching {name}")
            urllib.request.urlretrieve(url, target)
            if sha256(target) != expected:
                raise SystemExit(f"hash mismatch for {name}")
        subprocess.run(["dpkg-deb", "-x", str(target), str(SYSROOT)], check=True)
    missing = [name for name in needed if not (libdir / name).exists()]
    if missing:
        raise SystemExit(f"sysroot is incomplete, missing: {missing}")
    log(f"system libraries unpacked: {libdir}")


def health() -> dict:
    results = {}
    for worker in WORKERS:
        script = REPO_ROOT / "engineering" / "workers" / f"{worker}_worker.py"
        proc = subprocess.run(
            [str(venv_python()), str(script), "--health"],
            capture_output=True,
            text=True,
            cwd=str(REPO_ROOT),
        )
        try:
            payload = json.loads(proc.stdout)
        except json.JSONDecodeError:
            payload = {"ok": False, "error": {"message": proc.stderr[-400:]}}
        results[worker] = payload
        state = "ok" if payload.get("ok") else "FAILED"
        log(f"health {worker}: {state}")
    return results


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify only, install nothing")
    args = parser.parse_args()

    started = time.time()
    if not args.check:
        ensure_venv()
        ensure_wheels()
        ensure_sysroot()
    results = health()
    bad = [name for name, payload in results.items() if not payload.get("ok")]
    size = subprocess.run(
        ["du", "-sh", str(VENV), str(SYSROOT)], capture_output=True, text=True
    ).stdout.strip()
    log(f"elapsed {time.time() - started:.1f} s")
    log("sizes:\n" + size)
    if bad:
        log(f"unhealthy workers: {bad}")
        for name in bad:
            log(json.dumps(results[name].get("error"), indent=2))
        return 1
    log("all workers healthy")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
