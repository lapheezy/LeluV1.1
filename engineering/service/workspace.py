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
import shutil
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
        writer cannot leave the project locked. A nested call in the same
        process reuses the lock it already holds, so observation can take a
        checkpoint inside an operation.
        """
        lock_path = self.root / ".lock"
        key = str(lock_path)
        if _HELD.get(key):
            _HELD[key] += 1
            try:
                yield
            finally:
                _HELD[key] -= 1
            return
        handle = lock_path.open("a+")
        _HELD[key] = 1
        try:
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
            yield
        finally:
            _HELD[key] -= 1
            if _HELD[key] <= 0:
                del _HELD[key]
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
            # Auto-observation scratch previews carry timestamped op ids. They are
            # audit side effects (validation/ already holds the record), not
            # project state, so they must not make a resumed build hash differ.
            if relative.name.startswith("obs-"):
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

    def checkpoint(self, name: str, history: bool = True) -> dict:
        if not name or any(ch in name for ch in "/\\") or name.startswith("."):
            raise ServiceError("bad_name", f"checkpoint name {name!r} is not a safe file name")
        self.ensure_layout()
        with self.exclusive("checkpoint"):
            files = self.state_files()
            blobs = self.root / "checkpoints" / "blobs"
            blobs.mkdir(parents=True, exist_ok=True)
            for record in files:
                blob = blobs / record["sha256"]
                if not blob.exists():
                    shutil.copy2(self.root / record["path"], blob)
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
            if history:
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


_HELD: dict[str, int] = {}


class _ServiceShim:
    call_worker = staticmethod(call_worker)


def rollback(project_id: str, to: str | None = None) -> dict:
    """Restore a project to a revision, by default the last PASS revision.

    The restored files come from the content-addressed blobs written by the
    checkpoint. A record explains why and carries a before and an after picture.
    """
    import observe

    workspace = Workspace(project_id)
    workspace.ensure_layout()
    revisions = observe.load_revisions(workspace)
    if not revisions:
        raise ServiceError("no_revisions", f"project {project_id!r} has no revisions yet")
    target = None
    if to:
        for rev in revisions:
            if str(rev["revision"]) == str(to) or rev["checkpoint"] == to:
                target = rev
                break
    else:
        for rev in reversed(revisions):
            if rev["verdict"] == "PASS":
                target = rev
                break
    if target is None:
        raise ServiceError("no_pass_revision", f"project {project_id!r} has no PASS revision to return to")

    manifest_path = workspace.root / "checkpoints" / f"{target['checkpoint']}.json"
    if not manifest_path.exists():
        raise ServiceError("no_checkpoint", f"missing checkpoint manifest for revision {target['revision']}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S")
    record_dir = workspace.root / "validation" / f"rollback-{stamp}"
    record_dir.mkdir(parents=True, exist_ok=True)

    def front_picture(model_path: Path, label: str) -> dict | None:
        relative = model_path.relative_to(workspace.root).as_posix()
        inspect = call_worker("mesh", "inspect", {"project_id": project_id, "path": relative})
        if not inspect.get("ok"):
            return None
        extents = inspect["result"]["health"]["bounding_box_size_mm"]
        scale = round(max(max(extents) / 420.0, 0.01), 4)
        response = call_worker(
            "render",
            "mesh_png",
            {"project_id": project_id, "path": relative, "axis": "front", "mm_per_px": scale, "name": f"rollback-{stamp}-{label}"},
        )
        if not response.get("ok"):
            return None
        produced = Path(response["result"]["files"][0]["path"])
        produced = produced if produced.is_absolute() else REPO_ROOT / produced
        target_png = record_dir / f"{label}.png"
        target_png.write_bytes(produced.read_bytes())
        # The picture lives in validation/; drop the render worker's copy so the
        # project state hash reflects the restored files only.
        for junk in (produced, *produced.parent.glob(produced.name)):
            try:
                junk.unlink()
            except OSError:
                pass
        for junk in (workspace.root / "measurements").glob(f"rollback-{stamp}-{label}-render.json"):
            junk.unlink()
        return {"name": label, "path": str(target_png.relative_to(workspace.root)), "mm_per_px": scale}

    def model_file() -> Path | None:
        for folder, suffix in (("models", ".glb"), ("exports", ".stl")):
            found = sorted((workspace.root / folder).glob(f"*{suffix}"))
            if found:
                return found[-1]
        return None

    before_hash = workspace.state_hash()
    before_model = model_file()
    before_picture = front_picture(before_model, "before") if before_model else None

    with workspace.exclusive("rollback"):
        wanted = {row["path"]: row["sha256"] for row in manifest["files"]}
        for relative, digest in wanted.items():
            blob = workspace.root / "checkpoints" / "blobs" / digest
            dest = workspace.root / relative
            dest.parent.mkdir(parents=True, exist_ok=True)
            if not dest.exists() or sha256_file(dest) != digest:
                if not blob.exists():
                    raise ServiceError("missing_blob", f"the blob for {relative} is gone; the checkpoint cannot be restored")
                shutil.copy2(blob, dest)
        for row in workspace.state_files():
            if row["path"] not in wanted:
                (workspace.root / row["path"]).unlink()
        after_hash = workspace.state_hash()
        after_model = model_file()
        after_picture = front_picture(after_model, "after") if after_model else None

        record = {
            "utc": now_utc(),
            "project_id": project_id,
            "reason": f"validation FAIL; roll back to the last PASS revision {target['revision']} ({target['checkpoint']})",
            "target_revision": target["revision"],
            "target_checkpoint": target["checkpoint"],
            "target_state_hash": target["state_hash"],
            "before_state_hash": before_hash,
            "after_state_hash": after_hash,
            "restored": after_hash == target["state_hash"],
            "pictures": [p for p in (before_picture, after_picture) if p],
        }
        (record_dir / "rollback.json").write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
        workspace.append_history(
            {
                "utc": record["utc"],
                "project": project_id,
                "group": "workspace",
                "operation": "rollback",
                "ok": record["restored"],
                "target_revision": target["revision"],
                "state_hash": after_hash,
            }
        )
        observe.write_report(_ServiceShim, workspace)
    return record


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
        if group in {"cad", "mesh", "draw", "render"}:
            try:
                import observe as observe_mod

                observation = observe_mod.observe(
                    _ServiceShim,
                    workspace,
                    group,
                    operation,
                    safe_params,
                    payload,
                    (payload.get("tool") or {}).get("name"),
                    started * 1000.0,
                )
                payload["_observation"] = {
                    "op_id": observation["op_id"],
                    "verdict": observation["verdict"],
                    "revision": observation.get("revision"),
                    "pictures": [p["path"] for p in observation["pictures"]],
                    "failed_checks": [c["name"] for c in observation["checks"] if c["ok"] is False],
                    "reasons": observation["reasons"],
                }
            except Exception as exc:  # noqa: BLE001
                payload["_observation_error"] = f"{type(exc).__name__}: {exc}"
    return payload
