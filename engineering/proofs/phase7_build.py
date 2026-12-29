#!/usr/bin/env python3
"""Deterministic Phase 7 build for the session persistence kill/resume proof."""
from __future__ import annotations
import argparse, json, os, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BIN = ROOT / "engineering" / "bin" / "lelu-eng"
RUNTIME = ROOT / ".lelu-engineering/phase7-persistence"


def cli(args: list[str], payload, env: dict) -> dict:
    proc = subprocess.run([str(BIN)] + args + ["--in", "-"], input=json.dumps(payload),
                          capture_output=True, text=True, cwd=str(ROOT), env=env)
    try:
        parsed = json.loads(proc.stdout)
    except json.JSONDecodeError:
        parsed = {"_stdout": proc.stdout, "_stderr": proc.stderr}
    if proc.returncode != 0:
        raise SystemExit(f"step failed {args}: exit {proc.returncode} {parsed.get('error')}")
    return parsed


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--project", default="killbuild")
    ap.add_argument("--runtime", default=str(RUNTIME))
    ap.add_argument("--out", required=True)
    ap.add_argument("--resume-start", action="store_true")
    args = ap.parse_args()
    env = os.environ.copy()
    env["LELU_ENG_RUNTIME_ROOT"] = str(Path(args.runtime).resolve())
    out = {"project": args.project, "runtime": args.runtime, "steps": []}

    if not args.resume_start:
        meta = {"name": "Phase 7 Persistence Build", "mission": "H1.59 Phase 7", "discipline": "mechanical",
                "created_utc": "2026-12-17T00:00:00.000+00:00"}
        created = cli(["project", "create", "--project", args.project], meta, env)
        out["steps"].append({"step": "project_create", "ok": created["ok"]})
    else:
        resumed = cli(["resume", "--project", args.project, "--name", "start"], {}, env)
        out["steps"].append({"step": "resume_start", "ok": resumed["ok"], "result": resumed["result"]})
        if not resumed["result"]["matches_manifest"]:
            raise SystemExit("resume start did not match manifest")
    if not args.resume_start:
        cp = cli(["checkpoint", "--project", args.project, "--name", "start"], {}, env)
        out["start_checkpoint"] = cp["result"]
        out["steps"].append({"step": "checkpoint_start", "ok": cp["ok"], "state_hash": cp["result"]["state_hash"]})

    # Stage 1: CAD (deterministic STEP timestamp). Printed marker is the kill point.
    print("BUILD_STEP:CadStart", flush=True)
    cad = cli(["cad", "make_part", "--project", args.project],
              {"length": 120, "width": 60, "height": 16, "hole_diameter": 14, "fillet_radius": 5,
               "name": "bracket", "deterministic_step": True}, env)
    out["steps"].append({"step": "cad_make_part", "ok": cad["ok"]})
    # Stage 2: gate pass
    gate = cli(["mesh", "export_gate", "--project", args.project],
               {"path": "exports/bracket.stl", "dest": "exports/bracket-gated.stl", "expect_components": 1,
                "teeth": {"views": ["front", "right"], "boundaries": ["top", "bottom"],
                          "spans": [[0.0, 0.25], [0.25, 0.5], [0.5, 0.75], [0.75, 1.0]],
                          "mm_per_px": 0.25, "tolerance_mm": 0.15, "max_reversals": 0}}, env)
    out["steps"].append({"step": "gate_pass", "ok": gate["ok"], "verdict": gate["result"]["verdict"]})
    # Stage 3: front render
    rnd = cli(["render", "mesh_png", "--project", args.project],
              {"path": "exports/bracket.stl", "axis": "front", "mm_per_px": 0.25,
               "name": "persist-front", "title": "PHASE 7 - PERSISTENCE FRONT"}, env)
    out["steps"].append({"step": "render_front", "ok": rnd["ok"]})
    # Stage 4: schematic (non-3D) + PNG render
    components = [
        {"ref": "J1", "value": "5V INPUT", "footprint": "CONN-2", "pins": ["1", "2"]},
        {"ref": "R1", "value": "220R", "footprint": "RES-0805", "pins": ["1", "2"]},
        {"ref": "D1", "value": "LED RED", "footprint": "LED-0805", "pins": ["A", "K"]},
        {"ref": "C1", "value": "100nF", "footprint": "CAP-0603", "pins": ["1", "2"]},
        {"ref": "R2", "value": "10k", "footprint": "RES-0603", "pins": ["1", "2"]},
        {"ref": "C2", "value": "10uF", "footprint": "CAP-0805", "pins": ["1", "2"]},
    ]
    nets = [
        {"name": "+5V", "pins": [["J1", "1"], ["R1", "1"], ["C1", "1"], ["R2", "1"]]},
        {"name": "GND", "pins": [["J1", "2"], ["D1", "K"], ["C1", "2"], ["C2", "2"]]},
        {"name": "LED_A", "pins": [["R1", "2"], ["D1", "A"]]},
        {"name": "N_RC", "pins": [["R2", "2"], ["C2", "1"]]},
    ]
    sch = cli(["draw", "schematic", "--project", args.project],
              {"name": "led-indicator", "title": "PHASE 7 - LED INDICATOR BOARD SCHEMATIC",
               "components": components, "nets": nets}, env)
    out["steps"].append({"step": "schematic", "ok": sch["ok"]})
    spng = cli(["render", "svg_png", "--project", args.project],
               {"path": "schematics/led-indicator.svg", "mm_per_px": 0.30, "name": "persist-schematic",
                "title": "PHASE 7 - PERSISTENCE SCHEMATIC"}, env)
    out["steps"].append({"step": "render_schematic", "ok": spng["ok"]})

    done = cli(["checkpoint", "--project", args.project, "--name", "done"], {}, env)
    out["done_checkpoint"] = done["result"]
    out["steps"].append({"step": "checkpoint_done", "ok": done["ok"], "state_hash": done["result"]["state_hash"]})
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(out, indent=2) + "\n")
    print("BUILD_DONE state_hash=" + done["result"]["state_hash"], flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
