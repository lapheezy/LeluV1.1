#!/usr/bin/env python3
"""Phase 7 main proof: bracket product, schematic, reuse/isolation, own checks, evidence copy."""
from __future__ import annotations
import hashlib, json, os, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BIN = ROOT / "engineering" / "bin" / "lelu-eng"
EV = ROOT / "docs/missions/h1-59/evidence/phase7"
PROJECT = "h1-59-phase7-bracket"
PY = sys.executable


def sha(path: Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def rec(path: Path) -> dict:
    return {"path": str(Path(path).relative_to(ROOT)) if Path(path).resolve().is_relative_to(ROOT) else str(path),
            "bytes": Path(path).stat().st_size, "sha256": sha(path)}


def run(args: list[str], payload=None, save_base: str | None = None, env_extra: dict | None = None) -> dict:
    env = os.environ.copy()
    if env_extra:
        env.update(env_extra)
    cmd = [str(BIN)] + args
    stdin = None
    if payload is not None:
        cmd += ["--in", "-"]
        stdin = json.dumps(payload)
    proc = subprocess.run(cmd, input=stdin, capture_output=True, text=True, cwd=str(ROOT), env=env)
    try:
        parsed = json.loads(proc.stdout)
    except json.JSONDecodeError:
        parsed = {"_raw_stdout": proc.stdout, "_raw_stderr": proc.stderr}
    out = {"cmd": cmd, "exit_code": proc.returncode, "response": parsed,
           "stderr_tail": proc.stderr[-1000:]}
    if save_base:
        base = EV / save_base
        base.parent.mkdir(parents=True, exist_ok=True)
        base.with_suffix(".json").write_text(json.dumps(out, indent=2) + "\n")
        base.with_suffix(".exit.txt").write_text(f"EXIT:{proc.returncode}\n")
    return out


def main() -> int:
    for d in ("product", "drawing", "schematic", "reuse", "isolation", "pictures", "persistence", "checks"):
        (EV / d).mkdir(parents=True, exist_ok=True)

    # 1. project creation through the shared service layer
    meta = {"name": "Phase 7 Bolted Mounting Bracket", "mission": "H1.59 Phase 7",
            "discipline": "mechanical", "created_utc": "2026-12-17T00:00:00.000+00:00",
            "notes": "Small bolted mounting bracket: 120 x 60 x 16 mm plate, 14 mm through bore, 5 mm vertical corner fillets."}
    (EV / "product/project-meta.json").write_text(json.dumps(meta, indent=2) + "\n")
    create = run(["project", "create", "--project", PROJECT], meta, "product/project-create")
    assert create["exit_code"] == 0, create

    # 2. CAD: real B-rep STEP + STL, read back and measured from the files
    cad_params = {"length": 120, "width": 60, "height": 16, "hole_diameter": 14,
                  "fillet_radius": 5, "name": "bracket"}
    (EV / "product/cad-input.json").write_text(json.dumps(cad_params, indent=2) + "\n")
    cad = run(["cad", "make_part", "--project", PROJECT, "--probe"], cad_params, "product/cad-make-part")
    assert cad["exit_code"] == 0, cad
    step_back = run(["cad", "measure_step", "--project", PROJECT], {"path": "exports/bracket.step"}, "product/cad-measure-step")
    assert step_back["exit_code"] == 0, step_back
    stl_inspect = run(["mesh", "inspect", "--project", PROJECT], {"path": "exports/bracket.stl"}, "product/mesh-inspect")
    assert stl_inspect["exit_code"] == 0, stl_inspect

    # 3. Export gate PASS
    gate_params = {"path": "exports/bracket.stl", "dest": "exports/bracket-gated.stl", "expect_components": 1,
                   "teeth": {"views": ["front", "right"], "boundaries": ["top", "bottom"],
                             "spans": [[0.0, 0.25], [0.25, 0.5], [0.5, 0.75], [0.75, 1.0]],
                             "mm_per_px": 0.25, "tolerance_mm": 0.15, "max_reversals": 0}}
    gate_pass = run(["mesh", "export_gate", "--project", PROJECT], gate_params, "product/gate-pass")
    assert gate_pass["exit_code"] == 0, gate_pass
    assert gate_pass["response"]["result"]["verdict"] == "PASS"

    # 4. deliberate bad export: remove one triangle from a copy, gate must REFUSE exit 2
    proj = ROOT / ".lelu-engineering/projects" / PROJECT
    import numpy as np
    import trimesh
    good = trimesh.load(str(proj / "exports/bracket.stl"), force="mesh")
    keep = np.ones(len(good.faces), dtype=bool)
    removed = len(good.faces) // 3
    keep[removed] = False
    bad = trimesh.Trimesh(vertices=np.asarray(good.vertices), faces=np.asarray(good.faces)[keep], process=False)
    bad_path = proj / "exports/bracket-bad.stl"
    bad.export(str(bad_path))
    bad_record = {"source": rec(proj / "exports/bracket.stl"), "bad": rec(bad_path),
                  "faces_before": int(len(good.faces)), "faces_after": int(len(bad.faces)),
                  "removed_face_index": int(removed), "removed_face": [int(v) for v in good.faces[removed]],
                  "watertight_before": bool(good.is_watertight), "watertight_after": bool(bad.is_watertight)}
    (EV / "product/bad-export-build.json").write_text(json.dumps(bad_record, indent=2) + "\n")
    gate_bad = run(["mesh", "export_gate", "--project", PROJECT],
                   {"path": "exports/bracket-bad.stl", "dest": "exports/bracket-bad-gated.stl", "expect_components": 1,
                    "teeth": {"views": ["front"], "boundaries": ["top", "bottom"], "spans": [[0.0, 1.0]]}},
                   "product/gate-refuse")
    assert gate_bad["exit_code"] == 2, gate_bad
    assert gate_bad["response"]["error"]["code"] == "export_refused"

    # 5. drawing sheet from real model dimensions (STEP readback numbers)
    measured = cad["response"]["result"]["measured_from_step"]
    bx = measured["bounding_box"]["size_mm"]
    hole = cad["response"]["result"]["measured_hole_diameter_mm"]
    draw_params = {"name": "bracket", "length": bx[0], "height": bx[1], "hole_diameter": hole,
                   "hole_center_x": bx[0] / 2.0, "scale": 1.0,
                   "source": "cad make_part measured_from_step exports/bracket.step"}
    (EV / "drawing/drawing-input.json").write_text(json.dumps(draw_params, indent=2) + "\n")
    drawing = run(["draw", "drawing", "--project", PROJECT], draw_params, "drawing/drawing")
    assert drawing["exit_code"] == 0, drawing
    dxf_check = run(["draw", "check_dxf", "--project", PROJECT],
                    {"path": "drawings/bracket.dxf", "length": bx[0], "height": bx[1],
                     "hole_diameter": hole, "hole_center_x": bx[0] / 2.0, "scale": 1.0},
                    "drawing/check-dxf")
    assert dxf_check["exit_code"] == 0, dxf_check

    # 6. pictures from the real STL and the PDF drawing page
    pic_specs = [
        ("pictures/phase7-bracket-front.png", ["render", "mesh_png", "--project", PROJECT],
         {"path": "exports/bracket.stl", "axis": "front", "mm_per_px": 0.25, "name": "phase7-bracket-front",
          "title": "PHASE 7 - BOLTED MOUNTING BRACKET - FRONT"}, "pictures/render-bracket-front"),
        ("pictures/phase7-bracket-three-quarter.png", ["render", "mesh_png", "--project", PROJECT],
         {"path": "exports/bracket.stl", "azimuth": 35.0, "elevation": 25.0, "mm_per_px": 0.25,
          "name": "phase7-bracket-three-quarter",
          "title": "PHASE 7 - BOLTED MOUNTING BRACKET - THREE-QUARTER"}, "pictures/render-bracket-three-quarter"),
        ("pictures/phase7-bracket-drawing-sheet.png", ["render", "pdf_png", "--project", PROJECT],
         {"path": "drawings/bracket.pdf", "mm_per_px": 0.25, "name": "phase7-bracket-drawing-sheet",
          "title": "PHASE 7 - BOLTED MOUNTING BRACKET - DRAWING SHEET (PDF PAGE)"}, "drawing/render-pdf"),
    ]
    pic_reports = []
    for target, args, params, save in pic_specs:
        res = run(args, params, save)
        assert res["exit_code"] == 0, res
        src = proj / res["response"]["result"]["files"][0]["path"].split("/projects/" + PROJECT + "/", 1)[-1]
        shutil.copy2(src, EV / target)
        pic_reports.append({"target": target, "record": rec(EV / target), "response": res["response"]["result"]})
    # copy drawing and product files
    for src_rel, dst in (("exports/bracket.step", "product/bracket.step"), ("exports/bracket.stl", "product/bracket.stl"),
                         ("exports/bracket-gated.stl", "product/bracket-gated.stl"), ("exports/bracket-bad.stl", "product/bracket-bad.stl"),
                         ("drawings/bracket.dxf", "drawing/bracket.dxf"), ("drawings/bracket.svg", "drawing/bracket.svg"),
                         ("drawings/bracket.pdf", "drawing/bracket.pdf")):
        shutil.copy2(proj / src_rel, EV / dst)
    (EV / "product/bad-export-build.json").write_text(json.dumps(bad_record, indent=2) + "\n")

    # 7. another discipline: electronics schematic from worker operation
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
    sch_input = {"name": "led-indicator", "title": "PHASE 7 - LED INDICATOR BOARD SCHEMATIC",
                 "components": components, "nets": nets}
    (EV / "schematic/schematic-input.json").write_text(json.dumps(sch_input, indent=2) + "\n")
    sch = run(["draw", "schematic", "--project", PROJECT], sch_input, "schematic/schematic")
    assert sch["exit_code"] == 0, sch
    sch_png = run(["render", "svg_png", "--project", PROJECT],
                  {"path": "schematics/led-indicator.svg", "mm_per_px": 0.30, "name": "phase7-led-schematic",
                   "title": "PHASE 7 - LED INDICATOR BOARD SCHEMATIC (SVG RENDER)"},
                  "schematic/render-svg")
    assert sch_png["exit_code"] == 0, sch_png
    for src_rel, dst in (("schematics/led-indicator.svg", "schematic/led-indicator.svg"),
                         ("schematics/led-indicator-netlist.json", "schematic/led-indicator-netlist.json")):
        shutil.copy2(proj / src_rel, EV / dst)
    src_png = proj / sch_png["response"]["result"]["files"][0]["path"].split("/projects/" + PROJECT + "/", 1)[-1]
    shutil.copy2(src_png, EV / "pictures/phase7-led-schematic.png")
    pic_reports.append({"target": "pictures/phase7-led-schematic.png", "record": rec(EV / "pictures/phase7-led-schematic.png"),
                        "response": sch_png["response"]["result"]})

    # 8. registry probe call with --probe + isolation checks
    probe_call = run(["mesh", "inspect", "--project", PROJECT, "--probe"], {"path": "exports/bracket.stl"}, "reuse/probe-call")
    assert probe_call["exit_code"] == 0, probe_call
    hist = [json.loads(line) for line in (proj / "history.jsonl").read_text().splitlines() if line.strip()]
    (EV / "reuse/history-bracket.jsonl").write_text((proj / "history.jsonl").read_text())
    escape = run(["mesh", "inspect", "--project", PROJECT], {"path": "../h1-58-vest/exports/vest-assembly-d61.stl"}, "isolation/path-escape")
    assert escape["exit_code"] == 2 and escape["response"]["error"]["code"] == "path_escape", escape
    bad_id = run(["project", "show", "--project", "../h1-58-vest"], None, "isolation/bad-project-id")
    assert bad_id["exit_code"] == 2, bad_id
    projects = run(["projects", "list"], None, "isolation/projects-list")
    show = run(["project", "show", "--project", PROJECT], None, "isolation/project-show")
    py_files = [str(p.relative_to(proj)) for p in proj.rglob("*.py")]
    isolation_info = {
        "project_root": str(proj.relative_to(ROOT)),
        "project_root_realpath": str(proj.resolve()),
        "vest_root_realpath": str((ROOT / ".lelu-engineering/projects/h1-58-vest").resolve()),
        "path_escape_exit": escape["exit_code"],
        "path_escape_error": escape["response"].get("error"),
        "bad_project_id_exit": bad_id["exit_code"],
        "bad_project_id_error": bad_id["response"].get("error"),
        "python_files_in_new_project": py_files,
        "shared_code_not_copied": len(py_files) == 0,
        "projects_list": projects["response"],
    }
    (EV / "isolation/isolation.json").write_text(json.dumps(isolation_info, indent=2) + "\n")

    # 9. cross-project reuse evidence
    registry = json.loads((ROOT / "engineering/capabilities/registry.json").read_text())
    used_groups = sorted({h["group"] for h in hist if h.get("group")})
    shared = {
        "shared_worker_code": [str(p.relative_to(ROOT)) + ":" + sha(p) for p in sorted((ROOT / "engineering").rglob("*.py"))],
        "shared_venv": str(ROOT / ".lelu-engineering/shared/venv/bin/python"),
        "shared_sysroot_present": (ROOT / ".lelu-engineering/shared/sysroot").is_dir(),
        "registry_sha256": sha(ROOT / "engineering/capabilities/registry.json"),
        "registry_entries_used": {t["name"]: {"worker": t["worker"], "version": t["version"],
                                               "license": t["license"], "health_status": t["health_status"],
                                               "decision": t["decision"]}
                                  for t in registry["tools"] if t["worker"] in used_groups},
        "registry_worker_operations": {w: d["operations"] for w, d in registry["workers"].items()},
        "operation_calls": [h for h in hist if h.get("group") in {"cad", "mesh", "draw", "render"}],
        "calls_with_registry_check": sum(1 for h in hist if h.get("tools_checked")),
    }
    (EV / "reuse/cross-project-reuse.json").write_text(json.dumps(shared, indent=2) + "\n")

    # 10. own checks (independent read-back of saved files)
    import ezdxf
    doc = ezdxf.readfile(str(EV / "drawing/bracket.dxf"))
    dims = [round(float(d.get_measurement()), 6) for d in doc.modelspace().query("DIMENSION")]
    wanted = {"length": bx[0], "height": bx[1], "hole_center_x": bx[0] / 2.0, "hole_diameter": hole}
    dim_matches = {}
    for k, want in wanted.items():
        hit = min(dims, key=lambda v: abs(v - want)) if dims else None
        dim_matches[k] = {"expected_mm": round(want, 6), "closest_dxf_mm": hit,
                          "delta_mm": None if hit is None else round(abs(hit - want), 6),
                          "ok": hit is not None and abs(hit - want) <= 0.01}
    stl = trimesh.load(str(EV / "product/bracket.stl"), force="mesh")
    expected_vol = 120.0 * 60.0 * 16.0 - 3.141592653589793 * 7.0 ** 2 * 16.0 - (4.0 - 3.141592653589793) * 5.0 ** 2 * 16.0
    netlist = json.loads((EV / "schematic/led-indicator-netlist.json").read_text())
    checks = {
        "cad_step_readback_valid_single_solid": bool(step_back["response"]["result"]["measured"]["valid"] and step_back["response"]["result"]["measured"]["solid_count"] == 1),
        "cad_bbox_120_60_16": all(abs(a - b) < 1e-6 for a, b in zip(step_back["response"]["result"]["measured"]["bounding_box"]["size_mm"], [120.0, 60.0, 16.0])),
        "cad_hole_diameter_14": any(abs(c["diameter_mm"] - 14.0) < 1e-6 and abs(abs(c["axis_direction"][2]) - 1.0) < 1e-6 for c in step_back["response"]["result"]["measured"]["cylindrical_faces"]),
        "cad_volume_matches_analytic_within_0p1pct": abs(step_back["response"]["result"]["measured"]["volume_mm3"] - expected_vol) <= max(0.001 * expected_vol, 1.0),
        "stl_watertight_single_body": bool(stl.is_watertight and stl_inspect["response"]["result"]["health"]["component_count"] == 1),
        "stl_bbox_120_60_16": all(abs(float(a) - b) < 0.02 for a, b in zip(stl.extents, [120.0, 60.0, 16.0])),
        "gate_pass_exit_0": gate_pass["exit_code"] == 0 and gate_pass["response"]["result"]["verdict"] == "PASS",
        "gate_pass_dest_sha_matches_source": gate_pass["response"]["result"]["exported"]["sha256"] == rec(EV / "product/bracket.stl")["sha256"],
        "gate_refuse_exit_2": gate_bad["exit_code"] == 2 and gate_bad["response"]["error"]["code"] == "export_refused",
        "gate_refuse_reason_has_watertight": "watertight false" in gate_bad["response"]["error"]["message"],
        "drawing_worker_check_pass": drawing["response"]["result"]["check"]["checks"]["every_dimension_matches_model"] and dxf_check["response"]["result"]["checks"]["every_dimension_matches_model"],
        "drawing_dxf_units_mm": int(doc.header.get("$INSUNITS", -1)) == 4,
        "drawing_dimensions_match_model": all(v["ok"] for v in dim_matches.values()),
        "schematic_checks_pass": netlist["pass"] and all(netlist["checks"].values()) and sch["response"]["result"]["checks"] == netlist["checks"],
        "schematic_counts_6_4_12": netlist["counts"] == {"components": 6, "nets": 4, "pins": 12},
        "schematic_every_pin_exactly_one_net": netlist["checks"]["each_pin_in_exactly_one_net"] and len(netlist["pin_net_map"]) == 12,
        "pictures_exist_nonzero": all((EV / p["target"]).stat().st_size > 5000 for p in pic_reports),
        "isolation_path_escape_refused": escape["exit_code"] == 2 and escape["response"]["error"]["code"] == "path_escape",
        "no_code_copied_into_project": len(py_files) == 0,
        "shared_registry_used": len(shared["operation_calls"]) >= 2 and all(h.get("tools_checked") for h in shared["operation_calls"]),
    }
    own = {
        "project": PROJECT,
        "expected_analytic_volume_mm3": round(expected_vol, 6),
        "cad_step_measured": step_back["response"]["result"]["measured"],
        "cad_stl_measured": stl_inspect["response"]["result"]["health"],
        "dxf_dimensions_read_back_mm": dims,
        "dxf_dimension_matches": dim_matches,
        "schematic_netlist": netlist,
        "pictures": pic_reports,
        "checks": checks,
        "pass": all(checks.values()),
        "files": [rec(p) for p in sorted(EV.rglob("*")) if p.is_file() and p.name != "phase7-own-check.json"],
    }
    (EV / "checks/phase7-own-check.json").write_text(json.dumps(own, indent=2) + "\n")
    print(json.dumps({"pass": own["pass"], "failed": [k for k, v in checks.items() if not v],
                      "cad_volume": step_back["response"]["result"]["measured"]["volume_mm3"],
                      "stl_health": stl_inspect["response"]["result"]["health"],
                      "dxf_dims": dims, "gate_pass_exit": gate_pass["exit_code"],
                      "gate_refuse_exit": gate_bad["exit_code"],
                      "gate_refuse_message": gate_bad["response"]["error"]["message"],
                      "pictures": [(p["target"], p["record"]["bytes"], p["record"]["sha256"]) for p in pic_reports]}, indent=2))
    return 0 if own["pass"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
