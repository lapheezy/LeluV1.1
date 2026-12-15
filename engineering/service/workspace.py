#!/usr/bin/env python3
"""The shared engineering workspace: one service layer for every operation.

Every call carries one ``projectId``. A project lives in
``.lelu-engineering/projects/<project-id>/`` and nothing outside that directory
is reachable from a call. The service checks the capability registry before it
runs a worker, holds an exclusive file lock while it writes, and records every
operation in ``history.jsonl`` and ``validation/``.

Nothing here needs a display, a browser or root.
"""

from __future__ import annotations

import contextlib
import fcntl
import hashlib
import json
import os
import subprocess
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_RUNTIME = REPO_ROOT / ".lelu-engineering"
DEFAULT_REGISTRY = REPO_ROOT / "engineering" / "capabilities" / "registry.json"
WORKERS_DIR = REPO_ROOT / "engineering" / "workers"

GROUPS = {
    "cad": "cad_worker.py",
    "mesh": "mesh_worker.py",
    "vision": "vision_worker.py",
    "draw": "draw_worker.py",
    "render": "render_worker.py",
}

PROJECT_DIRS = (
    "references",
    "specs",
    "constraints",
    "models",
    "geometry",
    "drawings",
    "schematics",
    "measurements",
    "validation",
    "observations",
    "exports",
    "notes",
    "checkpoints",
)

# These change on every call and on every checkpoint, so they are not state.
STATE_EXCLUDES = (".lock", "history.jsonl")
STATE_EXCLUDED_DIRS = ("validation", "checkpoints", "__pycache__")


class ServiceError(Exception):
    def __init__(self, code: str, message: str, hint: str | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.hint = hint

    def to_dict(self) -> dict:
        return {"code": self.code, "message": self.message, "hint": self.hint}


def now_utc() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def runtime_root() -> Path:
    override = os.environ.get("LELU_ENG_RUNTIME_ROOT")
    return Path(override).resolve() if override else DEFAULT_RUNTIME


def registry_path() -> Path:
    override = os.environ.get("LELU_ENG_REGISTRY")
    return Path(override).resolve() if override else DEFAULT_REGISTRY


def validate_project_id(project_id: str) -> str:
    if not project_id or project_id in {".", ".."}:
        raise ServiceError("bad_project_id", "project_id is empty or a path escape")
    if "/" in project_id or "\\" in project_id or project_id.startswith("."):
        raise ServiceError(
            "bad_project_id",
            f"project_id {project_id!r} is not a single safe path segment",
        )
    if not all(ch.isalnum() or ch in "-_." for ch in project_id):
        raise ServiceError(
            "bad_project_id",
            f"project_id {project_id!r} has characters outside letters, digits, - _ .",
        )
    return project_id


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


class Workspace:
    """One project-scoped view of the shared engineering environment."""

    def __init__(self, project_id: str) -> None:
        self.project_id = validate_project_id(project_id)
        self.root = (runtime_root() / "projects" / self.project_id).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    # ------------------------------------------------------------ layout

    def ensure_layout(self) -> dict:
        for name in PROJECT_DIRS:
            (self.root / name).mkdir(parents=True, exist_ok=True)
        manifest = self.root / "project.json"
        if not manifest.exists():
            manifest.write_text(
                json.dumps(
                    {
                        "id": self.project_id,
                        "name": self.project_id,
                        "mission": None,
                        "units": "mm",
                        "created_utc": now_utc(),
                    },
                    indent=2,
                )
                + "\n",
                encoding="utf-8",
            )
        history = self.root / "history.jsonl"
        if not history.exists():
            history.write_text("", encoding="utf-8")
        return self.read_project()

    def read_project(self) -> dict:
        manifest = self.root / "project.json"
        if not manifest.exists():
            raise ServiceError("no_project", f"project {self.project_id!r} has no project.json")
        try:
            return json.loads(manifest.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise ServiceError("bad_project", f"project.json is not valid JSON: {exc}") from exc

    def write_project(self, meta: dict) -> dict:
        data = dict(meta)
        data["id"] = self.project_id
        data.setdefault("units", "mm")
        (self.root / "project.json").write_text(
            json.dumps(data, indent=2) + "\n", encoding="utf-8"
        )
        return data

    # ------------------------------------------------------------ paths

    def path(self, relative: str, *, must_exist: bool = False) -> Path:
        """Resolve one path inside this project. Escapes are refused."""
        if not relative or Path(relative).is_absolute():
            raise ServiceError(
                "path_escape",
                f"{relative!r} is not a relative path inside project {self.project_id!r}",
            )
        candidate = (self.root / relative).resolve()
        try:
            candidate.relative_to(self.root)
        except ValueError as exc:
            raise ServiceError(
                "path_escape",
                f"{relative!r} resolves outside project {self.project_id!r}",
                "use a path relative to the project root",
            ) from exc
        if must_exist and not candidate.exists():
            raise ServiceError("missing_input", f"{relative!r} does not exist in {self.project_id!r}")
        return candidate

    # ------------------------------------------------------------ locks

    @contextlib.contextmanager
    def exclusive(self, why: str = "write"):
        """Take an exclusive advisory lock on the project for the whole write.

        Two processes that write to one project run one after the other. The
        lock is released when the process exits, even after a crash, so a dead
        writer cannot leave the project locked.
        """
        lock_path = self.root / ".lock"
        handle = lock_path.open("a+")
        try:
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
            yield
        finally:
            try:
                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
            finally:
                handle.close()

    # ------------------------------------------------------------ history

    def append_history(self, event: dict) -> None:
        line = json.dumps(event, sort_keys=False) + "\n"
        with (self.root / "history.jsonl").open("a", encoding="utf-8") as handle:
            handle.write(line)

    def read_history(self, limit: int | None = None) -> list[dict]:
        path = self.root / "history.jsonl"
        if not path.exists():
            return []
        rows = []
        for raw in path.read_text(encoding="utf-8").splitlines():
            if raw.strip():
                try:
                    rows.append(json.loads(raw))
                except json.JSONDecodeError:
                    rows.append({"corrupt_line": raw[:200]})
        return rows[-limit:] if limit else rows

    # ------------------------------------------------------------ state

    def state_files(self) -> list[dict]:
        records = []
        for path in sorted(self.root.rglob("*")):
            if not path.is_file() or path.is_symlink():
                continue
            relative = path.relative_to(self.root)
            if relative.name in STATE_EXCLUDES:
                continue
            if relative.parts and relative.parts[0] in STATE_EXCLUDED_DIRS:
                continue
            records.append(
                {
                    "path": relative.as_posix(),
                    "bytes": path.stat().st_size,
                    "sha256": sha256_file(path),
                }
            )
        return records

    def state_hash(self) -> str:
        digest = hashlib.sha256()
        for record in self.state_files():
            digest.update(f"{record['path']}:{record['sha256']}\n".encode("utf-8"))
        return digest.hexdigest()

    def checkpoint(self, name: str) -> dict:
        if not name or any(ch in name for ch in "/\\") or name.startswith("."):
            raise ServiceError("bad_name", f"checkpoint name {name!r} is not a safe file name")
        self.ensure_layout()
        with self.exclusive("checkpoint"):
            files = self.state_files()
            manifest = {
                "checkpoint": name,
                "project_id": self.project_id,
                "created_utc": now_utc(),
                "state_hash": self.state_hash(),
                "file_count": len(files),
                "total_bytes": sum(f["bytes"] for f in files),
                "files": files,
                "history_tail": self.read_history(20),
            }
            target = self.root / "checkpoints" / f"{name}.json"
            tmp = self.root / "checkpoints" / f".{name}.{uuid.uuid4().hex}.tmp"
            tmp.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
            os.replace(tmp, target)
            self.append_history(
                {
                    "utc": manifest["created_utc"],
                    "project": self.project_id,
                    "group": "workspace",
                    "operation": "checkpoint",
                    "ok": True,
                    "state_hash": manifest["state_hash"],
                    "name": name,
                }
            )
        return {
            "project_id": self.project_id,
            "checkpoint": name,
            "path": str(target.relative_to(REPO_ROOT)) if target.is_relative_to(REPO_ROOT) else str(target),
            "state_hash": manifest["state_hash"],
            "file_count": manifest["file_count"],
            "total_bytes": manifest["total_bytes"],
            "created_utc": manifest["created_utc"],
        }

    def resume(self, name: str) -> dict:
        target = self.root / "checkpoints" / f"{name}.json"
        if not target.exists():
            raise ServiceError("no_checkpoint", f"project {self.project_id!r} has no checkpoint {name!r}")
        manifest = json.loads(target.read_text(encoding="utf-8"))
        problems = []
        for record in manifest.get("files", []):
            path = self.root / record["path"]
            if not path.exists():
                problems.append(f"missing {record['path']}")
            elif sha256_file(path) != record["sha256"]:
                problems.append(f"changed {record['path']}")
        recorded = set(r["path"] for r in manifest.get("files", []))
        current = self.state_files()
        for record in current:
            if record["path"] not in recorded:
                problems.append(f"new {record['path']}")
        state_hash = self.state_hash()
        return {
            "project_id": self.project_id,
            "checkpoint": name,
            "state_hash": state_hash,
            "matches_manifest": state_hash == manifest.get("state_hash") and not problems,
            "manifest_state_hash": manifest.get("state_hash"),
            "files_checked": len(current),
            "problems": problems,
            "history_events": len(self.read_history()),
            "history_tail": self.read_history(5),
        }


# ------------------------------------------------------------ registry


def probe_state_path() -> Path:
    path = runtime_root() / "shared" / "registry" / "probe-state.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def load_probe_state() -> dict:
    path = probe_state_path()
    if not path.exists():
        return {}
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return {}


def save_probe_state(state: dict) -> None:
    path = probe_state_path()
    tmp = path.with_suffix(f".{uuid.uuid4().hex}.tmp")
    tmp.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def run_health_probe(group: str) -> dict:
    worker = WORKERS_DIR / GROUPS[group]
    proc = subprocess.run(
        [sys.executable, str(worker), "--health"],
        capture_output=True,
        text=True,
        cwd=str(REPO_ROOT),
        timeout=180,
    )
    try:
        return json.loads(proc.stdout)
    except json.JSONDecodeError:
        return {"ok": False, "error": {"code": "no_json", "message": proc.stderr[-400:] or proc.stdout[-400:]}}


def check_registry(group: str, *, force_probe: bool = False) -> dict:
    """Refuse an operation whose tool the registry marks unhealthy.

    The registry is read at runtime. A stale or missing health record triggers a
    live ``--health`` probe of the worker and the result is cached in
    ``.lelu-engineering/shared/registry/probe-state.json`` for the TTL.
    """
    if group not in GROUPS:
        raise ServiceError(
            "unknown_group",
            f"unknown group {group!r}",
            "known groups: " + ", ".join(sorted(GROUPS)),
        )
    path = registry_path()
    if not path.exists():
        raise ServiceError(
            "registry_missing",
            f"the capability registry is missing at {path}",
            "run engineering/capabilities/probe.py",
        )
    registry = json.loads(path.read_text(encoding="utf-8"))
    tools = [t for t in registry.get("tools", []) if t.get("worker") == group]
    if not tools:
        raise ServiceError(
            "no_tool",
            f"no tool in the registry serves the {group!r} group",
            "add the tool to engineering/capabilities/probe.py and regenerate the registry",
        )
    unhealthy = [t for t in tools if t.get("health_status") != "ok"]
    if unhealthy:
        tool = unhealthy[0]
        raise ServiceError(
            "tool_unhealthy",
            f"the registry marks {tool['name']} as health_status={tool.get('health_status')!r}; refusing a {group} operation",
            "run engineering/capabilities/probe.py after repairing the tool",
        )

    ttl = float(os.environ.get("LELU_ENG_PROBE_TTL", "600"))
    state = load_probe_state()
    entry = state.get(group)
    fresh = entry is not None and (time.time() - entry.get("at", 0.0)) <= ttl
    if force_probe or not fresh:
        payload = run_health_probe(group)
        ok = bool(payload.get("ok"))
        entry = {
            "at": time.time(),
            "ok": ok,
            "tool": payload.get("tool"),
            "error": payload.get("error"),
        }
        state[group] = entry
        save_probe_state(state)
        if not ok:
            message = (payload.get("error") or {}).get("message", "unknown error")
            raise ServiceError(
                "tool_unhealthy",
                f"the health probe of the {group!r} worker failed: {message}",
                "repair the tool, then run engineering/capabilities/probe.py",
            )
    elif not entry.get("ok"):
        message = (entry.get("error") or {}).get("message", "unknown error")
        raise ServiceError(
            "tool_unhealthy",
            f"the last health probe of the {group!r} worker failed: {message}",
            "run engineering/capabilities/probe.py after repairing the tool",
        )
    return {"tools": [t["name"] for t in tools], "probed": force_probe or not fresh}


# ------------------------------------------------------------ operations


def call_worker(group: str, operation: str, params: dict, *, timeout: int = 900) -> dict:
    worker = WORKERS_DIR / GROUPS[group]
    request = json.dumps({"operation": operation, "params": params})
    proc = subprocess.run(
        [sys.executable, str(worker), "--request", request],
        capture_output=True,
        text=True,
        cwd=str(REPO_ROOT),
        timeout=timeout,
    )
    try:
        payload = json.loads(proc.stdout)
    except json.JSONDecodeError as exc:
        raise ServiceError(
            "worker_no_json",
            f"the {group} worker did not answer with JSON (exit {proc.returncode})",
            (proc.stderr or proc.stdout)[-400:],
        ) from exc
    payload["_exit_code"] = proc.returncode
    return payload


def call(
    project_id: str,
    group: str,
    operation: str,
    params: dict | None = None,
    *,
    force_probe: bool = False,
    timeout: int = 900,
    runner=None,
) -> dict:
    """The one entry point every operation goes through."""
    started = time.perf_counter()
    workspace = Workspace(project_id)
    workspace.ensure_layout()
    registry_check = check_registry(group, force_probe=force_probe)

    safe_params = dict(params or {})
    if "project_id" in safe_params and safe_params["project_id"] != workspace.project_id:
        raise ServiceError(
            "project_mismatch",
            f"params carry project_id {safe_params['project_id']!r} but the call is for {workspace.project_id!r}",
        )
    safe_params["project_id"] = workspace.project_id

    with workspace.exclusive(f"{group}.{operation}"):
        payload = (runner or call_worker)(group, operation, safe_params)
        elapsed_ms = round((time.perf_counter() - started) * 1000.0, 1)
        event = {
            "utc": now_utc(),
            "project": workspace.project_id,
            "group": group,
            "operation": operation,
            "ok": bool(payload.get("ok")),
            "elapsed_ms": elapsed_ms,
            "tool": (payload.get("tool") or {}).get("name"),
            "tools_checked": registry_check["tools"],
            "error": payload.get("error"),
        }
        workspace.append_history(event)
        record = {
            "utc": event["utc"],
            "project": workspace.project_id,
            "group": group,
            "operation": operation,
            "params": safe_params,
            "ok": event["ok"],
            "elapsed_ms": elapsed_ms,
            "response": payload,
        }
        stamp = event["utc"].replace(":", "").replace("-", "").replace("+", "")
        name = f"{stamp}-{group}-{operation}-{uuid.uuid4().hex[:6]}.json"
        (workspace.root / "validation" / name).write_text(
            json.dumps(record, indent=2) + "\n", encoding="utf-8"
        )
    return payload
