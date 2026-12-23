#!/usr/bin/env python3
"""Run the clean build, then a killed build + resume, and compare state hashes."""
from __future__ import annotations
import json, os, shutil, signal, subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PY = sys.executable
EV = ROOT / "docs/missions/h1-59/evidence/phase7/persistence"
RUNTIME = ROOT / ".lelu-engineering/phase7-persistence"
PROJECT = "killbuild"
BIN = ROOT / "engineering" / "bin" / "lelu-eng"


def env():
    e = os.environ.copy()
    e["LELU_ENG_RUNTIME_ROOT"] = str(RUNTIME)
    return e


def cli(args: list[str], payload=None):
    cmd = [str(BIN)] + args
    stdin = None
    if payload is not None:
        cmd += ["--in", "-"]
        stdin = json.dumps(payload)
    p = subprocess.run(cmd, input=stdin, capture_output=True, text=True, cwd=str(ROOT), env=env())
    return p.returncode, json.loads(p.stdout)


def main() -> int:
    EV.mkdir(parents=True, exist_ok=True)
    if RUNTIME.exists():
        shutil.rmtree(RUNTIME)
    RUNTIME.mkdir(parents=True)

    # Clean build
    clean_out = EV / "clean-done.json"
    cp = subprocess.run([PY, str(ROOT / "engineering/proofs/phase7_build.py"), "--project", PROJECT,
                         "--runtime", str(RUNTIME), "--out", str(clean_out)],
                        capture_output=True, text=True, cwd=str(ROOT))
    (EV / "clean-build.log").write_text(cp.stdout + cp.stderr)
    assert cp.returncode == 0, cp.stdout + cp.stderr
    clean = json.loads(clean_out.read_text())
    clean_hash = clean["done_checkpoint"]["state_hash"]
    clean_state = sorted(clean["done_checkpoint"].get("files", []))
    # Capture the state file list from the clean checkpoint manifest, then move the project aside
    proj_dir = RUNTIME / "projects" / PROJECT
    clean_manifest = json.loads((proj_dir / "checkpoints/done.json").read_text())
    shutil.copy2(proj_dir / "checkpoints/done.json", EV / "clean-done-manifest.json")
    shutil.move(str(proj_dir), str(RUNTIME / "clean-project-snapshot"))

    # Killed build: wait for CadStart marker, kill the whole process group during CAD
    killed_out = EV / "killed-done.json"
    killed_log = EV / "killed-build.log"
    log_handle = killed_log.open("w")
    proc = subprocess.Popen([PY, str(ROOT / "engineering/proofs/phase7_build.py"), "--project", PROJECT,
                             "--runtime", str(RUNTIME), "--out", str(killed_out)],
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, cwd=str(ROOT),
                            start_new_session=True)
    marker_seen = False
    lines = []
    deadline = time.time() + 120
    while time.time() < deadline and proc.poll() is None:
        line = proc.stdout.readline()
        if not line:
            break
        lines.append(line)
        log_handle.write(line); log_handle.flush()
        if "BUILD_STEP:CadStart" in line:
            marker_seen = True
            break
    assert marker_seen, "CadStart marker not seen: " + "".join(lines)
    time.sleep(0.35)
    os.killpg(proc.pid, signal.SIGKILL)
    rc = proc.wait(timeout=10)
    # collect any remaining output
    try:
        rest = proc.stdout.read()
        log_handle.write(rest)
    except Exception:
        pass
    lines.append(f"KILLED pid={proc.pid} process_group_sigkill returncode={rc}\n")
    log_handle.write(lines[-1]); log_handle.close()
    proj_killed = RUNTIME / "projects" / PROJECT
    after_kill_files = sorted(str(p.relative_to(proj_killed)) for p in proj_killed.rglob("*") if p.is_file())
    mid = {
        "pid": proc.pid,
        "killed_during": "cad make_part after BUILD_STEP:CadStart marker, 0.35 s into call",
        "returncode": rc,
        "signal": "SIGKILL to process group",
        "files_after_kill": after_kill_files,
        "bracket_step_exists_after_kill": (proj_killed / "exports/bracket.step").exists(),
        "bracket_stl_exists_after_kill": (proj_killed / "exports/bracket.stl").exists(),
    }
    (EV / "killed-mid-run.json").write_text(json.dumps(mid, indent=2) + "\n")

    # Resume the checkpoint in a fresh CLI process
    rrc, resumed = cli(["resume", "--project", PROJECT, "--name", "start"])
    (EV / "resume-after-kill.json").write_text(json.dumps({"exit_code": rrc, "response": resumed}, indent=2) + "\n")
    assert rrc == 0 and resumed["result"]["matches_manifest"], resumed

    # Continue the build from the start checkpoint in a fresh process
    cp2 = subprocess.run([PY, str(ROOT / "engineering/proofs/phase7_build.py"), "--project", PROJECT,
                          "--runtime", str(RUNTIME), "--out", str(killed_out), "--resume-start"],
                         capture_output=True, text=True, cwd=str(ROOT), env=env())
    (EV / "resumed-build.log").write_text(cp2.stdout + cp2.stderr)
    assert cp2.returncode == 0, cp2.stdout + cp2.stderr
    killed = json.loads(killed_out.read_text())
    killed_hash = killed["done_checkpoint"]["state_hash"]
    killed_manifest = json.loads((proj_killed / "checkpoints/done.json").read_text())
    shutil.copy2(proj_killed / "checkpoints/done.json", EV / "killed-done-manifest.json")

    clean_files = sorted((f["path"], f["sha256"], f["bytes"]) for f in clean_manifest["files"])
    killed_files = sorted((f["path"], f["sha256"], f["bytes"]) for f in killed_manifest["files"])
    diff = []
    cm = {f[0]: f for f in clean_files}
    km = {f[0]: f for f in killed_files}
    for k in sorted(set(cm) | set(km)):
        if cm.get(k) != km.get(k):
            diff.append({"path": k, "clean": cm.get(k), "killed": km.get(k)})
    compare = {
        "clean_state_hash": clean_hash,
        "killed_resumed_state_hash": killed_hash,
        "state_hash_identical": clean_hash == killed_hash,
        "clean_file_count": len(clean_files),
        "killed_file_count": len(killed_files),
        "files_identical": clean_files == killed_files,
        "state_hash_lists_identical": clean_hash == killed_hash and clean_files == killed_files,
        "differences": diff,
        "resume_after_kill_matches_manifest": resumed["result"]["matches_manifest"],
        "resume_after_kill_state_hash": resumed["result"]["state_hash"],
        "start_checkpoint_state_hash": clean.get("start_checkpoint", killed.get("start_checkpoint", {})).get("state_hash"),
        "killed_mid_run": mid,
        "clean_project_snapshot": str((RUNTIME / "clean-project-snapshot").relative_to(ROOT)),
        "files": [{"path": p, "sha256": h, "bytes": b} for p, h, b in killed_files],
    }
    (EV / "persistence-compare.json").write_text(json.dumps(compare, indent=2) + "\n")
    print(json.dumps({k: compare[k] for k in ("clean_state_hash", "killed_resumed_state_hash", "state_hash_identical",
                                              "clean_file_count", "killed_file_count", "files_identical",
                                              "resume_after_kill_matches_manifest", "differences")}, indent=2))
    return 0 if compare["state_hash_lists_identical"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
