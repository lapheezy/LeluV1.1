#!/usr/bin/env python3
"""lelu-eng: the command line any project or agent can call.

    lelu-eng <group> <operation> --project <id> [--in FILE] [--out FILE]
                                                  [--warm] [--probe] [--idle SECONDS]
    lelu-eng checkpoint --project <id> --name NAME [--out FILE]
    lelu-eng resume --project <id> --name NAME [--out FILE]
    lelu-eng project create --project <id> --in FILE [--out FILE]
    lelu-eng project show --project <id>
    lelu-eng projects list

Groups: cad, mesh, vision, draw, render.

--in   a JSON object of parameters (default: {}). stdin is read with --in -.
--out  write the JSON response to this file as well as to stdout.
--warm run a cad call through the warm CAD supervisor instead of a new process.
--probe force a live health probe before the operation.

Exit code 0 on success, 2 on a refusal or a failed operation.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
for entry in (str(REPO_ROOT), str(REPO_ROOT / "engineering"), str(REPO_ROOT / "engineering" / "service")):
    if entry not in sys.path:
        sys.path.insert(0, entry)

from workspace import (  # noqa: E402
    GROUPS,
    ServiceError,
    Workspace,
    call,
    check_registry,
    rollback,
    runtime_root,
)


def parse(argv: list[str]) -> tuple[list[str], dict]:
    positional: list[str] = []
    options: dict = {"flags": set()}
    index = 0
    value_options = {"--project", "--in", "--out", "--name", "--idle", "--to"}
    while index < len(argv):
        item = argv[index]
        if item.startswith("--"):
            if item in value_options:
                if index + 1 >= len(argv):
                    raise ServiceError("bad_args", f"{item} needs a value")
                options[item[2:]] = argv[index + 1]
                index += 2
                continue
            options["flags"].add(item[2:])
            index += 1
            continue
        positional.append(item)
        index += 1
    return positional, options


def emit(payload: dict, out: str | None) -> int:
    text = json.dumps(payload, indent=2, default=str) + "\n"
    if out:
        Path(out).write_text(text, encoding="utf-8")
    sys.stdout.write(text)
    return 0 if payload.get("ok", False) else 2


def failure(error: ServiceError, out: str | None) -> int:
    return emit({"ok": False, "error": error.to_dict()}, out)


def read_params(path: str | None) -> dict:
    if not path:
        return {}
    raw = sys.stdin.read() if path == "-" else Path(path).read_text(encoding="utf-8")
    if not raw.strip():
        return {}
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ServiceError("bad_json", f"--in {path} is not valid JSON: {exc}") from exc
    if not isinstance(data, dict):
        raise ServiceError("bad_json", "--in must hold a JSON object")
    return data


def warm_runner(group: str, operation: str, params: dict) -> dict:
    from supervisor import request as warm_request

    if group != "cad":
        raise ServiceError("warm_not_supported", "--warm is only available for the cad group")
    return warm_request({"operation": operation, "params": params})


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    out = None
    try:
        positional, options = parse(argv)
        out = options.get("out")
        if not positional:
            raise ServiceError("bad_args", "usage: lelu-eng <group> <operation> --project <id> (or checkpoint, resume, project, projects)")

        head = positional[0]

        if head == "projects" and len(positional) == 2 and positional[1] == "list":
            projects_dir = runtime_root() / "projects"
            rows = []
            if projects_dir.is_dir():
                for path in sorted(projects_dir.iterdir()):
                    manifest = path / "project.json"
                    if manifest.is_file():
                        try:
                            data = json.loads(manifest.read_text(encoding="utf-8"))
                        except json.JSONDecodeError:
                            data = {"id": path.name}
                        rows.append({"id": data.get("id", path.name), "name": data.get("name")})
            return emit({"ok": True, "projects": rows}, out)

        if head == "project":
            action = positional[1] if len(positional) > 1 else ""
            project_id = options.get("project")
            if not project_id:
                raise ServiceError("bad_args", "project needs --project <id>")
            workspace = Workspace(project_id)
            if action == "create":
                meta = read_params(options.get("in"))
                workspace.ensure_layout()
                with workspace.exclusive("project.create"):
                    data = workspace.write_project(meta)
                    workspace.append_history(
                        {"utc": data.get("created_utc"), "project": project_id, "group": "workspace", "operation": "project.create", "ok": True}
                    )
                return emit({"ok": True, "project": data, "root": str(workspace.root)}, out)
            if action == "show":
                workspace.ensure_layout()
                return emit({"ok": True, "project": workspace.read_project(), "root": str(workspace.root)}, out)
            raise ServiceError("bad_args", f"unknown project action {action!r}")

        if head == "rollback":
            project_id = options.get("project")
            if not project_id:
                raise ServiceError("bad_args", "rollback needs --project <id>")
            record = rollback(project_id, options.get("to"))
            return emit({"ok": True, "result": record}, out)

        if head in {"checkpoint", "resume"}:
            project_id = options.get("project")
            name = options.get("name")
            if not project_id or not name:
                raise ServiceError("bad_args", f"{head} needs --project <id> and --name <name>")
            workspace = Workspace(project_id)
            workspace.ensure_layout()
            if head == "checkpoint":
                return emit({"ok": True, "result": workspace.checkpoint(name)}, out)
            result = workspace.resume(name)
            return emit({"ok": True, "result": result}, out)

        if head not in GROUPS:
            raise ServiceError(
                "unknown_group",
                f"unknown group {head!r}",
                "groups: " + ", ".join(sorted(GROUPS)) + ", or checkpoint, resume, project, projects",
            )
        if len(positional) < 2:
            raise ServiceError("bad_args", f"lelu-eng {head} needs an operation")
        operation = positional[1]
        project_id = options.get("project")
        if not project_id:
            raise ServiceError("bad_args", "every operation needs --project <id>")
        params = read_params(options.get("in"))
        flags = options["flags"]
        payload = call(
            project_id,
            head,
            operation,
            params,
            force_probe="probe" in flags,
            runner=warm_runner if "warm" in flags else None,
        )
        return emit(payload, out)
    except ServiceError as exc:
        return failure(exc, out)
    except Exception as exc:  # noqa: BLE001
        return failure(ServiceError("unhandled", f"{type(exc).__name__}: {exc}"), out)


if __name__ == "__main__":
    raise SystemExit(main())
