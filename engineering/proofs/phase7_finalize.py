#!/usr/bin/env python3
"""Finalize Phase 7 evidence: registry, vest untouched hashes, combined checks, file manifest."""
from __future__ import annotations
import hashlib, json, os, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EV = ROOT / "docs/missions/h1-59/evidence/phase7"


def h(p: Path) -> str:
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def manifest(root: Path) -> dict:
    files = {}
    for r, ds, fs in os.walk(root):
        for f in sorted(fs):
            p = Path(r) / f
            files[str(p.relative_to(root))] = {"bytes": p.stat().st_size, "sha256": h(p)}
    agg = hashlib.sha256("".join(f"{k}:{v['sha256']}\n" for k, v in sorted(files.items())).encode()).hexdigest()
    return {"root": str(root), "file_count": len(files), "tree_sha256": agg, "files": files}


def main() -> int:
    # registry snapshot after probe
    shutil.copy2(ROOT / "engineering/capabilities/registry.json", EV / "reuse/registry-after.json")
    registry = json.loads((ROOT / "engineering/capabilities/registry.json").read_text())
    reuse = json.loads((EV / "reuse/cross-project-reuse.json").read_text())
    used = {t["name"]: {"worker": t["worker"], "version": t["version"], "license": t["license"],
                        "health_status": t["health_status"], "decision": t["decision"]}
            for t in registry["tools"] if t["worker"] in {h["group"] for h in reuse["operation_calls"]}}
    reuse["registry_sha256"] = h(ROOT / "engineering/capabilities/registry.json")
    reuse["registry_entries_used"] = used
    reuse["registry_worker_operations"] = {w: d["operations"] for w, d in registry["workers"].items()}
    reuse["shared_worker_code"] = [f"{p.relative_to(ROOT)}:{h(p)}" for p in sorted((ROOT / "engineering").rglob("*.py")) if "__pycache__" not in str(p)]
    (EV / "reuse/cross-project-reuse.json").write_text(json.dumps(reuse, indent=2) + "\n")

    # vest untouched: before/after full project manifest + critical evidence files
    before = json.loads((EV / "reuse/vest-hash-before.json").read_text())
    after = manifest(ROOT / ".lelu-engineering/projects/h1-58-vest")
    (EV / "reuse/vest-hash-after.json").write_text(json.dumps(after, indent=2) + "\n")
    crit_before = json.loads((EV / "reuse/critical-evidence-before.json").read_text())
    crit_after = {p: h(ROOT / p) for p in crit_before}
    untouched = {
        "vest_project_root": before["root"],
        "vest_file_count_before": before["file_count"],
        "vest_file_count_after": after["file_count"],
        "vest_tree_sha256_before": before["tree_sha256"],
        "vest_tree_sha256_after": after["tree_sha256"],
        "vest_project_untouched": before["files"] == after["files"] and before["tree_sha256"] == after["tree_sha256"],
        "critical_evidence_before": crit_before,
        "critical_evidence_after": crit_after,
        "critical_evidence_untouched": crit_before == crit_after,
    }
    (EV / "reuse/vest-untouched.json").write_text(json.dumps(untouched, indent=2) + "\n")

    # combine final checks
    own = json.loads((EV / "checks/phase7-own-check.json").read_text())
    persist = json.loads((EV / "persistence/persistence-compare.json").read_text())
    probe_out = (EV / "reuse/registry-probe.stdout").read_text()
    final_checks = {
        "own_checks_pass": own["pass"],
        "vest_project_untouched": untouched["vest_project_untouched"],
        "critical_evidence_untouched": untouched["critical_evidence_untouched"],
        "persistence_state_hash_identical": persist["state_hash_identical"] and persist["files_identical"],
        "persistence_resume_matches_manifest": persist["resume_after_kill_matches_manifest"],
        "registry_probe_both_passes": "tests pass 1: pass" in probe_out and "tests pass 2: pass" in probe_out,
        "registry_all_workers_ok": all(d["healthy"] for d in registry["workers"].values()),
        "registry_draw_has_schematic": "schematic" in registry["workers"]["draw"]["operations"],
        "registry_health_ok_tools": all(t["health_status"] == "ok" for t in registry["tools"]),
    }
    final = {
        "phase": "H1.59 Phase 7 Generalization",
        "final_checks": final_checks,
        "pass": all(final_checks.values()),
        "product_numbers": {
            "cad_step_volume_mm3": own["cad_step_measured"]["volume_mm3"],
            "cad_analytic_volume_mm3": own["expected_analytic_volume_mm3"],
            "cad_bbox_mm": own["cad_step_measured"]["bounding_box"]["size_mm"],
            "cad_solid_count": own["cad_step_measured"]["solid_count"],
            "cad_face_count": own["cad_step_measured"]["face_count"],
            "hole_diameter_mm": 14.0,
            "stl_health": own["cad_stl_measured"],
            "dxf_dimensions_mm": own["dxf_dimensions_read_back_mm"],
            "dxf_dimension_matches": own["dxf_dimension_matches"],
        },
        "persistence": {k: persist[k] for k in ("clean_state_hash", "killed_resumed_state_hash", "state_hash_identical",
                                                "clean_file_count", "killed_file_count", "files_identical",
                                                "resume_after_kill_matches_manifest", "start_checkpoint_state_hash")},
        "vest_untouched": {k: untouched[k] for k in ("vest_file_count_before", "vest_file_count_after",
                                                     "vest_tree_sha256_before", "vest_tree_sha256_after",
                                                     "vest_project_untouched", "critical_evidence_untouched")},
        "code_hashes": {str(p.relative_to(ROOT)): h(p) for p in [
            ROOT / "engineering/workers/draw_worker.py", ROOT / "engineering/workers/render_worker.py",
            ROOT / "engineering/workers/cad_worker.py", ROOT / "engineering/service/workspace.py",
            ROOT / "engineering/capabilities/probe.py", ROOT / "engineering/capabilities/registry.json",
            ROOT / "engineering/proofs/phase7_main.py", ROOT / "engineering/proofs/phase7_build.py",
            ROOT / "engineering/proofs/phase7_persistence.py", ROOT / "engineering/proofs/phase7_finalize.py"]},
    }
    (EV / "checks/phase7-final-check.json").write_text(json.dumps(final, indent=2) + "\n")

    # evidence file manifest (excluding itself to avoid recursion)
    files = {}
    for p in sorted(EV.rglob("*")):
        if p.is_file() and p.name != "phase7-evidence-manifest.json":
            files[str(p.relative_to(EV))] = {"bytes": p.stat().st_size, "sha256": h(p)}
    (EV / "phase7-evidence-manifest.json").write_text(json.dumps({"root": "docs/missions/h1-59/evidence/phase7",
                                                                  "file_count": len(files), "files": files}, indent=2) + "\n")
    print(json.dumps(final["final_checks"], indent=2))
    print("PASS", final["pass"], "evidence files", len(files))
    return 0 if final["pass"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
