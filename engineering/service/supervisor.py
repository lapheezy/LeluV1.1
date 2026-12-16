#!/usr/bin/env python3
"""Warm CAD supervisor: keep one CAD process alive and answer over a socket.

The CAD worker pays about 2.2 s of OCCT import on every cold start. This
supervisor imports the CAD worker once and serves requests over a UNIX socket
under ``.lelu-engineering/shared/registry/cad.sock``. It exits by itself after
an idle timeout; the next request starts a fresh process.

Server:
    python engineering/service/supervisor.py --serve --idle 120

Client (from Python):
    from supervisor import request
    request({"operation": "health"})
"""

from __future__ import annotations

import argparse
import json
import os
import socket
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
WORKERS_DIR = REPO_ROOT / "engineering" / "workers"


def runtime_root() -> Path:
    override = os.environ.get("LELU_ENG_RUNTIME_ROOT")
    return Path(override).resolve() if override else REPO_ROOT / ".lelu-engineering"


def state_dir() -> Path:
    path = runtime_root() / "shared" / "registry"
    path.mkdir(parents=True, exist_ok=True)
    return path


def socket_path() -> Path:
    return state_dir() / "cad.sock"


def pid_path() -> Path:
    return state_dir() / "cad-supervisor.pid"


def log_path() -> Path:
    return state_dir() / "cad-supervisor.log"


def _load_worker():
    if str(WORKERS_DIR) not in sys.path:
        sys.path.insert(0, str(WORKERS_DIR))
    import cad_worker

    return cad_worker.TOOL, cad_worker.OPERATIONS


def serve(idle: float) -> int:
    tool, operations = _load_worker()
    path = socket_path()
    if path.exists():
        path.unlink()
    server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    server.bind(str(path))
    server.listen(8)
    server.settimeout(idle)
    pid_path().write_text(str(os.getpid()) + "\n", encoding="utf-8")
    started = datetime.now(timezone.utc).isoformat(timespec="seconds")
    requests = 0
    log_path().write_text(
        f"{started} supervisor pid {os.getpid()} idle {idle} s\n", encoding="utf-8"
    )

    def log(line: str) -> None:
        with log_path().open("a", encoding="utf-8") as handle:
            handle.write(f"{datetime.now(timezone.utc).isoformat(timespec='seconds')} {line}\n")

    try:
        while True:
            try:
                conn, _ = server.accept()
            except socket.timeout:
                log(f"idle timeout after {idle} s and {requests} requests; exiting")
                break
            with conn:
                stream = conn.makefile("rwb")
                raw = stream.readline()
                if not raw:
                    continue
                try:
                    request_data = json.loads(raw)
                except json.JSONDecodeError as exc:
                    response = {
                        "ok": False,
                        "worker": "cad",
                        "error": {"code": "bad_json", "message": str(exc), "hint": None},
                    }
                else:
                    operation = request_data.get("operation") or "status"
                    params = request_data.get("params") or {}
                    if operation == "status":
                        response = {
                            "ok": True,
                            "worker": "cad",
                            "operation": "status",
                            "tool": tool,
                            "result": {
                                "pid": os.getpid(),
                                "requests": requests,
                                "idle_timeout_s": idle,
                                "started_utc": started,
                            },
                        }
                    elif operation == "shutdown":
                        response = {"ok": True, "worker": "cad", "operation": "shutdown", "result": {"pid": os.getpid()}}
                        stream.write((json.dumps(response) + "\n").encode("utf-8"))
                        stream.flush()
                        log("shutdown requested")
                        break
                    else:
                        handler = operations.get(operation)
                        if handler is None:
                            response = {
                                "ok": False,
                                "worker": "cad",
                                "operation": operation,
                                "tool": tool,
                                "error": {
                                    "code": "unknown_operation",
                                    "message": f"cad has no operation {operation!r}",
                                    "hint": "known: " + ", ".join(sorted(operations)),
                                },
                            }
                        else:
                            started_call = time.perf_counter()
                            try:
                                result = handler(params)
                                response = {
                                    "ok": True,
                                    "worker": "cad",
                                    "operation": operation,
                                    "tool": tool,
                                    "warm": True,
                                    "elapsed_ms": round((time.perf_counter() - started_call) * 1000, 2),
                                    "result": result,
                                }
                            except Exception as exc:  # noqa: BLE001
                                code = getattr(exc, "code", "unhandled")
                                message = getattr(exc, "message", f"{type(exc).__name__}: {exc}")
                                response = {
                                    "ok": False,
                                    "worker": "cad",
                                    "operation": operation,
                                    "tool": tool,
                                    "warm": True,
                                    "elapsed_ms": round((time.perf_counter() - started_call) * 1000, 2),
                                    "error": {"code": code, "message": message, "hint": getattr(exc, "hint", None)},
                                }
                        requests += 1
                stream.write((json.dumps(response, default=str) + "\n").encode("utf-8"))
                stream.flush()
    finally:
        server.close()
        for leftover in (path, pid_path()):
            try:
                leftover.unlink()
            except FileNotFoundError:
                pass
    return 0


def _connect(path: Path) -> socket.socket | None:
    try:
        client = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        client.settimeout(120)
        client.connect(str(path))
        return client
    except OSError:
        return None


def start_server(idle: float) -> None:
    log = log_path().open("a", encoding="utf-8")
    subprocess.Popen(
        [sys.executable, str(Path(__file__).resolve()), "--serve", "--idle", str(idle)],
        stdin=subprocess.DEVNULL,
        stdout=log,
        stderr=log,
        start_new_session=True,
        cwd=str(REPO_ROOT),
    )


def is_running() -> bool:
    client = _connect(socket_path())
    if client is None:
        return False
    client.close()
    return True


def request(payload: dict, *, idle: float = 120.0, autostart: bool = True, wait_s: float = 30.0) -> dict:
    """Send one request to the warm CAD process. Start it if it is not running."""
    path = socket_path()
    deadline = time.time() + wait_s
    client = _connect(path)
    if client is None and autostart:
        start_server(idle)
        while time.time() < deadline:
            client = _connect(path)
            if client is not None:
                break
            time.sleep(0.05)
    if client is None:
        return {
            "ok": False,
            "worker": "cad",
            "error": {"code": "supervisor_unavailable", "message": "the warm CAD process did not answer", "hint": None},
        }
    try:
        with client:
            stream = client.makefile("rwb")
            stream.write((json.dumps(payload) + "\n").encode("utf-8"))
            stream.flush()
            raw = stream.readline()
    except OSError as exc:
        return {
            "ok": False,
            "worker": "cad",
            "error": {"code": "supervisor_error", "message": str(exc), "hint": None},
        }
    if not raw:
        return {
            "ok": False,
            "worker": "cad",
            "error": {"code": "supervisor_empty", "message": "the warm CAD process closed the connection", "hint": None},
        }
    return json.loads(raw)


def stop(wait_s: float = 5.0) -> dict:
    response = request({"operation": "shutdown"}, autostart=False)
    deadline = time.time() + wait_s
    while time.time() < deadline and socket_path().exists():
        time.sleep(0.05)
    return response


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serve", action="store_true")
    parser.add_argument("--idle", type=float, default=120.0)
    args = parser.parse_args()
    if args.serve:
        return serve(args.idle)
    print(json.dumps(request({"operation": "health"}), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
