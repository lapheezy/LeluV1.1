#!/usr/bin/env python3
"""Isolation, persistence, locking and registry tests for the H1.59 workspace.

Each test runs in its own runtime root so the real project data is untouched.
A test fails when isolation breaks: a path escape, a cross-project read, an
unhealthy tool, a lost lock or a changed state hash.

Run:
    .lelu-engineering/shared/venv/bin/python -m unittest discover \
        -s engineering/tests -t engineering/tests -v
"""

from __future__ import annotations

import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
CLI = REPO_ROOT / "engineering" / "service" / "cli.py"
BIN = REPO_ROOT / "engineering" / "bin" / "lelu-eng"
REGISTRY = REPO_ROOT / "engineering" / "capabilities" / "registry.json"
PYTHON = sys.executable


def make_runtime() -> Path:
    root = Path(tempfile.mkdtemp(prefix="lelu-eng-test-"))
    (root / "shared" / "registry").mkdir(parents=True, exist_ok=True)
    return root


def run_cli(args: list[str], *, env: dict, cwd: str | None = None, stdin: str | None = None) -> tuple[int, dict]:
    proc = subprocess.run(
        [PYTHON, str(CLI), *args],
        capture_output=True,
        text=True,
        env=env,
        cwd=cwd or "/tmp",
        input=stdin,
    )
    try:
        payload = json.loads(proc.stdout)
    except json.JSONDecodeError:
        payload = {"ok": False, "raw": proc.stdout[-400:], "stderr": proc.stderr[-400:]}
    return proc.returncode, payload


class Base(unittest.TestCase):
    def setUp(self):
        self.runtime = make_runtime()
        self.env = dict(os.environ)
        self.env["LELU_ENG_RUNTIME_ROOT"] = str(self.runtime)
        self.env["LELU_ENG_PROBE_TTL"] = "600"
        self.env.pop("LELU_ENG_REGISTRY", None)
        self.output = self.runtime.parent / f"out-{os.getpid()}-{time.time_ns()}.json"

    def tearDown(self):
        shutil.rmtree(self.runtime, ignore_errors=True)
        if self.output.exists():
            self.output.unlink()

    def cli(self, args, **kwargs):
        return run_cli(args, env=self.env, **kwargs)

    def seed_file(self, project: str, relative: str, content: bytes) -> Path:
        path = self.runtime / "projects" / project / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
        return path

    def make_part(self, project: str) -> dict:
        params = json.dumps(
            {
                "name": "bracket",
                "length": 60,
                "width": 40,
                "height": 20,
                "hole_diameter": 16,
                "fillet_radius": 4,
            }
        )
        code, payload = self.cli(["cad", "make_part", "--project", project, "--in", "-"], stdin=params)
        self.assertEqual(code, 0, payload)
        return payload


class TestPathIsolation(Base):
    def test_parent_traversal_input_is_refused(self):
        self.make_part("alpha")
        code, payload = self.cli(
            ["mesh", "inspect", "--project", "alpha", "--in", "-"],
            stdin=json.dumps({"path": "../beta/exports/bracket.stl"}),
        )
        self.assertEqual(code, 2)
        self.assertEqual(payload["error"]["code"], "path_escape")

    def test_absolute_input_path_is_refused(self):
        code, payload = self.cli(
            ["mesh", "inspect", "--project", "alpha", "--in", "-"],
            stdin=json.dumps({"path": "/etc/passwd"}),
        )
        self.assertEqual(code, 2)
        self.assertEqual(payload["error"]["code"], "path_escape")

    def test_symlink_escape_is_refused(self):
        outside = self.runtime / "outside-secret.txt"
        outside.write_text("secret", encoding="utf-8")
        project = self.runtime / "projects" / "alpha"
        (project / "exports").mkdir(parents=True, exist_ok=True)
        link = project / "exports" / "escape.stl"
        link.symlink_to(outside)
        code, payload = self.cli(
            ["mesh", "inspect", "--project", "alpha", "--in", "-"],
            stdin=json.dumps({"path": "exports/escape.stl"}),
        )
        self.assertEqual(code, 2)
        self.assertEqual(payload["error"]["code"], "path_escape")

    def test_parent_traversal_output_is_refused(self):
        self.make_part("alpha")
        code, payload = self.cli(
            ["render", "mesh_png", "--project", "alpha", "--in", "-"],
            stdin=json.dumps({"path": "exports/bracket.stl", "name": "../../outside", "axis": "front", "mm_per_px": 1.0}),
        )
        self.assertEqual(code, 2)
        self.assertEqual(payload["error"]["code"], "path_escape")
        self.assertFalse((self.runtime / "outside.png").exists())

    def test_absolute_output_name_is_refused(self):
        self.make_part("alpha")
        code, payload = self.cli(
            ["render", "mesh_png", "--project", "alpha", "--in", "-"],
            stdin=json.dumps({"path": "exports/bracket.stl", "name": "/tmp/lelu-escape", "axis": "front", "mm_per_px": 1.0}),
        )
        self.assertEqual(code, 2)
        self.assertEqual(payload["error"]["code"], "path_escape")
        self.assertFalse(Path("/tmp/lelu-escape.png").exists())

    def test_bad_project_id_is_refused(self):
        for bad in ("../escape", "a/b", ".hidden"):
            code, payload = self.cli(["project", "show", "--project", bad])
            self.assertEqual(code, 2, bad)
            self.assertEqual(payload["error"]["code"], "bad_project_id")

    def test_read_of_other_project_is_refused(self):
        self.make_part("alpha")
        self.make_part("beta")
        code, payload = self.cli(
            ["mesh", "inspect", "--project", "beta", "--in", "-"],
            stdin=json.dumps({"path": "../alpha/exports/bracket.stl"}),
        )
        self.assertEqual(code, 2)
        self.assertEqual(payload["error"]["code"], "path_escape")


class TestRegistryGate(Base):
    def test_healthy_tool_runs_and_probe_is_recorded(self):
        payload = self.make_part("alpha")
        self.assertTrue(payload["ok"])
        state = json.loads((self.runtime / "shared" / "registry" / "probe-state.json").read_text())
        self.assertIn("cad", state)
        self.assertTrue(state["cad"]["ok"])
        history = (self.runtime / "projects" / "alpha" / "history.jsonl").read_text().strip().splitlines()
        self.assertEqual(len(history), 1)
        self.assertTrue(json.loads(history[0])["ok"])

    def test_unhealthy_tool_is_refused_with_a_clear_message(self):
        registry = json.loads(REGISTRY.read_text())
        for tool in registry["tools"]:
            if tool["worker"] == "mesh":
                tool["health_status"] = "failed"
        bad = self.runtime / "bad-registry.json"
        bad.write_text(json.dumps(registry), encoding="utf-8")
        self.env["LELU_ENG_REGISTRY"] = str(bad)
        code, payload = self.cli(
            ["mesh", "inspect", "--project", "alpha", "--in", "-"],
            stdin=json.dumps({"path": "exports/none.stl"}),
        )
        self.assertEqual(code, 2)
        self.assertEqual(payload["error"]["code"], "tool_unhealthy")
        self.assertIn("health_status='failed'", payload["error"]["message"])
        self.assertIn("mesh", payload["error"]["message"])

    def test_broken_engine_fails_the_live_probe(self):
        broken = self.runtime / "broken"
        broken.mkdir(parents=True, exist_ok=True)
        (broken / "cv2.py").write_text("raise ImportError('simulated missing cv2')\n", encoding="utf-8")
        env = dict(self.env)
        env["PYTHONPATH"] = str(broken)
        code, payload = run_cli(
            ["vision", "health", "--project", "alpha"],
            env=env,
        )
        self.assertEqual(code, 2)
        self.assertEqual(payload["error"]["code"], "tool_unhealthy")
        self.assertIn("simulated missing cv2", payload["error"]["message"])

    def test_unknown_group_is_refused(self):
        code, payload = self.cli(["bogus", "health", "--project", "alpha"])
        self.assertEqual(code, 2)
        self.assertEqual(payload["error"]["code"], "unknown_group")


class TestPersistence(Base):
    def test_checkpoint_then_resume_in_a_fresh_process(self):
        self.make_part("alpha")
        code, checkpoint = self.cli(["checkpoint", "--project", "alpha", "--name", "first"])
        self.assertEqual(code, 0, checkpoint)
        state_hash = checkpoint["result"]["state_hash"]

        # A fresh process, with no shared memory of the first one.
        code, resumed = self.cli(["resume", "--project", "alpha", "--name", "first"])
        self.assertEqual(code, 0, resumed)
        self.assertEqual(resumed["result"]["state_hash"], state_hash)
        self.assertTrue(resumed["result"]["matches_manifest"])

    def test_resume_detects_a_changed_file(self):
        self.make_part("alpha")
        self.cli(["checkpoint", "--project", "alpha", "--name", "first"])
        target = self.runtime / "projects" / "alpha" / "exports" / "bracket.stl"
        target.write_bytes(target.read_bytes() + b"\n")
        code, resumed = self.cli(["resume", "--project", "alpha", "--name", "first"])
        self.assertEqual(code, 0)
        self.assertFalse(resumed["result"]["matches_manifest"])
        self.assertTrue(any("changed" in problem for problem in resumed["result"]["problems"]))

    def test_resume_after_a_killed_process(self):
        self.make_part("alpha")
        code, checkpoint = self.cli(["checkpoint", "--project", "alpha", "--name", "killed"])
        self.assertEqual(code, 0)
        expected = checkpoint["result"]["state_hash"]

        # A process that checkpoints and then hangs. Kill it, then resume.
        killer = subprocess.Popen(
            [
                PYTHON,
                "-c",
                "import sys, time; sys.path.insert(0, r'%s');"
                "from workspace import Workspace;"
                "w = Workspace('alpha'); w.checkpoint('killed2'); print('READY', flush=True); time.sleep(300)"
                % str(REPO_ROOT / "engineering" / "service"),
            ],
            stdout=subprocess.PIPE,
            text=True,
            env=self.env,
        )
        line = killer.stdout.readline()
        self.assertIn("READY", line)
        killer.kill()
        killer.wait(timeout=10)

        code, resumed = self.cli(["resume", "--project", "alpha", "--name", "killed2"])
        self.assertEqual(code, 0, resumed)
        self.assertTrue(resumed["result"]["matches_manifest"])
        self.assertEqual(resumed["result"]["state_hash"], resumed["result"]["manifest_state_hash"])
        # the earlier checkpoint is still intact
        code, again = self.cli(["resume", "--project", "alpha", "--name", "killed"])
        self.assertEqual(again["result"]["state_hash"], expected)

    def test_checkpoint_manifest_has_files_and_hash(self):
        self.make_part("alpha")
        code, payload = self.cli(["checkpoint", "--project", "alpha", "--name", "manifest"])
        self.assertEqual(code, 0)
        manifest = json.loads(
            (self.runtime / "projects" / "alpha" / "checkpoints" / "manifest.json").read_text()
        )
        self.assertGreaterEqual(manifest["file_count"], 4)
        self.assertEqual(len(manifest["state_hash"]), 64)
        paths = {row["path"] for row in manifest["files"]}
        self.assertIn("project.json", paths)
        self.assertIn("exports/bracket.step", paths)
        self.assertIn("exports/bracket.stl", paths)
        self.assertFalse(any(p.startswith("validation/") for p in paths))


class TestLocks(Base):
    def test_two_concurrent_writes_do_not_corrupt_the_project(self):
        self.make_part("alpha")
        params = json.dumps({"name": "bracket", "length": 60, "width": 40, "height": 20, "hole_diameter": 16, "fillet_radius": 4})
        first = subprocess.Popen(
            [PYTHON, str(CLI), "cad", "make_part", "--project", "alpha", "--in", "-"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            env=self.env,
        )
        second = subprocess.Popen(
            [PYTHON, str(CLI), "render", "mesh_png", "--project", "alpha", "--in", "-"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            env=self.env,
        )
        out1 = first.communicate(json.dumps(json.loads(params)), timeout=180)[0]
        out2 = second.communicate(json.dumps({"path": "exports/bracket.stl", "axis": "front", "mm_per_px": 0.5, "name": "lock-test"}), timeout=180)[0]
        self.assertTrue(json.loads(out1)["ok"], out1)
        self.assertTrue(json.loads(out2)["ok"], out2)

        history_path = self.runtime / "projects" / "alpha" / "history.jsonl"
        lines = [line for line in history_path.read_text().splitlines() if line.strip()]
        self.assertGreaterEqual(len(lines), 3)
        for line in lines:
            json.loads(line)  # every line is valid JSON
        manifest = json.loads((self.runtime / "projects" / "alpha" / "project.json").read_text())
        self.assertEqual(manifest["id"], "alpha")
        code, resumed = self.cli(["checkpoint", "--project", "alpha", "--name", "after-lock"])
        self.assertEqual(code, 0, resumed)
        self.assertTrue(resumed["result"]["state_hash"])

    def test_lock_is_released_after_a_process_dies(self):
        self.make_part("alpha")
        holder = subprocess.Popen(
            [
                PYTHON,
                "-c",
                "import sys, time; sys.path.insert(0, r'%s');"
                "from workspace import Workspace;"
                "w = Workspace('alpha');"
                "cm = w.exclusive(); cm.__enter__(); print('LOCKED', flush=True); time.sleep(300)"
                % str(REPO_ROOT / "engineering" / "service"),
            ],
            stdout=subprocess.PIPE,
            text=True,
            env=self.env,
        )
        self.assertIn("LOCKED", holder.stdout.readline())
        holder.kill()
        holder.wait(timeout=10)
        started = time.time()
        code, payload = self.cli(["resume", "--project", "alpha", "--name", "missing"])
        self.assertEqual(code, 2)
        self.assertLess(time.time() - started, 20.0)


class TestCommandLine(Base):
    def test_works_from_any_directory(self):
        params = self.runtime / "params.json"
        params.write_text(json.dumps({"name": "bracket", "length": 60, "width": 40, "height": 20, "hole_diameter": 16, "fillet_radius": 4}))
        proc = subprocess.run(
            [str(BIN), "cad", "make_part", "--project", "cli", "--in", str(params), "--out", str(self.output)],
            capture_output=True,
            text=True,
            env=self.env,
            cwd="/",
        )
        self.assertEqual(proc.returncode, 0, proc.stderr + proc.stdout)
        payload = json.loads(proc.stdout)
        self.assertTrue(payload["ok"])
        self.assertTrue(self.output.exists())
        self.assertEqual(json.loads(self.output.read_text())["ok"], True)

    def test_history_and_validation_are_written(self):
        self.make_part("alpha")
        project = self.runtime / "projects" / "alpha"
        self.assertTrue((project / "history.jsonl").exists())
        records = [p for p in (project / "validation").glob("*.json") if p.name != "revisions.json"]
        self.assertEqual(len(records), 1)
        record = json.loads(records[0].read_text())
        self.assertEqual(record["operation"], "make_part")
        self.assertTrue(record["ok"])

    def test_project_layout_has_every_directory(self):
        self.make_part("alpha")
        project = self.runtime / "projects" / "alpha"
        for name in (
            "references", "specs", "constraints", "models", "drawings",
            "measurements", "validation", "observations", "exports", "notes", "checkpoints",
        ):
            self.assertTrue((project / name).is_dir(), name)
        self.assertTrue((project / "project.json").is_file())
        self.assertTrue((project / "history.jsonl").is_file())


class TestWarmSupervisor(Base):
    def test_warm_cad_answers_and_tracks_requests(self):
        sock_dir = self.runtime / "shared" / "registry"
        sock_dir.mkdir(parents=True, exist_ok=True)
        env = dict(self.env)
        server = subprocess.Popen(
            [PYTHON, str(REPO_ROOT / "engineering" / "service" / "supervisor.py"), "--serve", "--idle", "20"],
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            sock = sock_dir / "cad.sock"
            for _ in range(200):
                if sock.exists():
                    break
                time.sleep(0.05)
            self.assertTrue(sock.exists(), "the supervisor did not create its socket")
            client = subprocess.run(
                [
                    PYTHON,
                    "-c",
                    "import sys, json; sys.path.insert(0, r'%s');"
                    "from supervisor import request;"
                    "print(json.dumps([request({'operation':'health'})['ok'], request({'operation':'status'})['result']['requests']]))"
                    % str(REPO_ROOT / "engineering" / "service"),
                ],
                capture_output=True,
                text=True,
                env=env,
            )
            self.assertEqual(client.returncode, 0, client.stderr)
            health_ok, request_count = json.loads(client.stdout.strip())
            self.assertTrue(health_ok)
            self.assertGreaterEqual(request_count, 1)
        finally:
            server.terminate()
            server.wait(timeout=10)


if __name__ == "__main__":
    unittest.main(verbosity=2)
