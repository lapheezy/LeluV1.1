#!/usr/bin/env python3
"""Create the two real project entries for Phase 3.

Project 1: h1-58-vest        — the H1.58 slime vest, model from the round 33 tree
Project 2: eeg-sensor-pendant — the EEG Sensor Pendant

Each project gets project.json, references, constraints and its model. Files are
copied from the repository or from the round 33 Git tree, with the source path
and the sha256 recorded.

Run:
    .lelu-engineering/shared/venv/bin/python engineering/service/seed_projects.py
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "engineering" / "service"))
sys.path.insert(0, str(REPO_ROOT))

from workspace import Workspace, sha256_file  # noqa: E402

VEST_TIP = "d92ec0c6b9cedf209b175d9b7c0549190faf9e92"
VEST_TIP_REF = "origin/vest-round33"


def copy_from_repo(workspace: Workspace, source: str, target: str) -> dict:
    src = REPO_ROOT / source
    if not src.exists():
        raise SystemExit(f"missing repository file: {source}")
    dest = workspace.path(target)
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dest)
    return {"path": target, "source": source, "sha256": sha256_file(dest)}


def copy_from_git(workspace: Workspace, ref: str, source: str, target: str) -> dict:
    blob = subprocess.run(
        ["git", "rev-parse", f"{ref}:{source}"],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        check=True,
    ).stdout.strip()
    dest = workspace.path(target)
    dest.parent.mkdir(parents=True, exist_ok=True)
    data = subprocess.run(
        ["git", "show", f"{ref}:{source}"],
        cwd=str(REPO_ROOT),
        capture_output=True,
        check=True,
    ).stdout
    dest.write_bytes(data)
    return {"path": target, "source": f"{ref}:{source}", "git_blob": blob, "sha256": sha256_file(dest)}


def seed_vest() -> dict:
    workspace = Workspace("h1-58-vest")
    workspace.ensure_layout()
    references = [
        copy_from_repo(workspace, "docs/missions/h1-58/reference/lelu-vest-mask-clean.png", "references/lelu-vest-mask-clean.png"),
        copy_from_repo(workspace, "docs/missions/h1-58/reference/lelu-vest-sheet.png", "references/lelu-vest-sheet.png"),
    ]
    constraints = [
        copy_from_repo(workspace, "docs/missions/h1-58/reference/lelu-vest-net.json", "constraints/lelu-vest-net.json"),
        copy_from_repo(workspace, "docs/missions/h1-58/reference/reference-reading.json", "constraints/reference-reading.json"),
    ]
    model = copy_from_git(workspace, VEST_TIP_REF, "docs/missions/h1-58/models/vest.glb", "models/vest.glb")
    meta = {
        "id": "h1-58-vest",
        "name": "H1.58 Slime Vest",
        "mission": "H1.58",
        "discipline": "product",
        "units": "mm",
        "created_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "references": references,
        "constraint_files": [c["path"] for c in constraints],
        "constraints": constraints,
        "model": {
            **model,
            "round": "33",
            "tip": VEST_TIP,
            "note": "the round 33 tree is the accepted vest tree; round 32 is rejected",
        },
        "scale": {"mm_per_px": 0.7651, "source": "docs/missions/h1-58/reference/lelu-vest-net.json"},
        "drawings": [],
        "measurements": [],
    }
    with workspace.exclusive("seed"):
        workspace.write_project(meta)
        workspace.append_history(
            {"utc": meta["created_utc"], "project": "h1-58-vest", "group": "workspace", "operation": "seed", "ok": True, "model_tip": VEST_TIP}
        )
    return workspace.read_project()


def seed_pendant() -> dict:
    workspace = Workspace("eeg-sensor-pendant")
    workspace.ensure_layout()
    references = [
        copy_from_repo(workspace, "docs/missions/h1-58/reference/lelu-pendant-front.png", "references/lelu-pendant-front.png"),
    ]
    constraints = [
        copy_from_repo(workspace, "docs/missions/h1-37/evidence/reference-reading-eeg-pendant.json", "constraints/reference-reading.json"),
        copy_from_repo(workspace, "docs/missions/h1-36/evidence/eeg-pendant/spec.json", "constraints/spec.json"),
    ]
    model = copy_from_repo(workspace, "docs/missions/h1-58/models/pendant.glb", "models/pendant.glb")
    meta = {
        "id": "eeg-sensor-pendant",
        "name": "EEG Sensor Pendant",
        "mission": "H1.58",
        "discipline": "product",
        "units": "mm",
        "created_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "references": references,
        "constraint_files": [c["path"] for c in constraints],
        "constraints": constraints,
        "model": {**model, "note": "pendant.glb from the H1.58 model set"},
        "drawings": [],
        "measurements": [],
    }
    with workspace.exclusive("seed"):
        workspace.write_project(meta)
        workspace.append_history(
            {"utc": meta["created_utc"], "project": "eeg-sensor-pendant", "group": "workspace", "operation": "seed", "ok": True}
        )
    return workspace.read_project()


if __name__ == "__main__":
    vest = seed_vest()
    pendant = seed_pendant()
    print(json.dumps({"h1-58-vest": {"root_files": len(vest["references"]), "model": vest["model"]}, "eeg-sensor-pendant": {"references": len(pendant["references"]), "model": pendant["model"]}}, indent=2))
