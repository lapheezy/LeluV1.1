"""Shared JSON worker protocol for the LÉLU engineering tools.

Every worker is a separate process. LÉLU calls it with one JSON request and gets
one JSON response. No GUI, no display, no notebook.

Request (argv or stdin):

    {"operation": "<name>", "params": {...}}

Response, success:

    {"ok": true, "worker": "<name>", "operation": "<name>",
     "tool": {"name": ..., "version": ...}, "elapsed_ms": 12.3,
     "result": {...}}

Response, failure (exit code 2):

    {"ok": false, "worker": "<name>", "operation": "<name>",
     "error": {"code": "...", "message": "...", "hint": "..."}}

A worker that cannot load its engine answers with code "engine_missing" and the
real import error. It never pretends to work.
"""

from __future__ import annotations

import json
import os
import sys
import time
import traceback
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
ENGINEERING_ROOT = REPO_ROOT / "engineering"
RUNTIME_ROOT = REPO_ROOT / ".lelu-engineering"


class WorkerError(Exception):
    """A failure the caller can act on."""

    def __init__(self, code: str, message: str, hint: str | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.hint = hint


def _inside(root: Path, candidate: Path) -> bool:
    try:
        candidate.relative_to(root)
        return True
    except ValueError:
        return False


def runtime_root() -> Path:
    """The runtime root. ``LELU_ENG_RUNTIME_ROOT`` overrides it for tests."""
    override = os.environ.get("LELU_ENG_RUNTIME_ROOT")
    if override:
        return Path(override).resolve()
    return RUNTIME_ROOT


def project_root(project_id: str) -> Path:
    """Return the isolated root of one project.

    The id must be a single safe path segment. The returned directory is created
    if it does not exist. Nothing outside ``.lelu-engineering/projects/<id>`` is
    reachable through this function.
    """
    if not project_id or project_id in {".", ".."}:
        raise WorkerError("bad_project_id", "project_id is empty or a path escape")
    if "/" in project_id or "\\" in project_id or project_id.startswith("."):
        raise WorkerError(
            "bad_project_id",
            f"project_id {project_id!r} is not a single safe path segment",
        )
    root = (runtime_root() / "projects" / project_id).resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root


def project_path(project_id: str, relative: str, *, must_exist: bool = False) -> Path:
    """Resolve a path inside one project. Symlinks that escape are refused."""
    root = project_root(project_id)
    candidate = (root / relative).resolve()
    if not _inside(root, candidate):
        raise WorkerError(
            "path_escape",
            f"{relative!r} resolves outside project {project_id!r}",
            "use a path relative to the project root",
        )
    if must_exist and not candidate.exists():
        raise WorkerError("missing_input", f"{relative!r} does not exist in {project_id!r}")
    return candidate


def repo_path(relative: str, *, must_exist: bool = False) -> Path:
    """Resolve a path inside the repository checkout.

    Used for shared, non-private output such as mission evidence. It still
    refuses to leave the checkout.
    """
    candidate = (REPO_ROOT / relative).resolve()
    if not _inside(REPO_ROOT, candidate):
        raise WorkerError("path_escape", f"{relative!r} resolves outside the repository")
    if must_exist and not candidate.exists():
        raise WorkerError("missing_input", f"{relative!r} does not exist")
    return candidate


def emit(payload: dict) -> None:
    sys.stdout.write(json.dumps(payload, indent=2, sort_keys=False, default=str))
    sys.stdout.write("\n")
    sys.stdout.flush()


def _read_request(argv: list[str]) -> dict:
    if "--request" in argv:
        index = argv.index("--request")
        raw = argv[index + 1] if index + 1 < len(argv) else ""
        if raw in {"", "-"}:
            raw = sys.stdin.read()
    else:
        raw = sys.stdin.read()
    if not raw.strip():
        raise WorkerError(
            "no_request",
            "no JSON request given",
            'pass --request \'{"operation": "health"}\' or pipe JSON on stdin',
        )
    try:
        request = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise WorkerError("bad_json", f"request is not valid JSON: {exc}") from exc
    if not isinstance(request, dict):
        raise WorkerError("bad_request", "request must be a JSON object")
    return request


def serve(worker: str, tool: dict, operations: dict, argv: list[str] | None = None) -> int:
    """Run one request and print one JSON response. Returns the exit code."""
    argv = list(sys.argv[1:] if argv is None else argv)

    if "--list" in argv:
        emit({"ok": True, "worker": worker, "tool": tool, "operations": sorted(operations)})
        return 0

    started = time.perf_counter()
    operation = "health" if "--health" in argv else None
    try:
        request = {"operation": operation} if operation else _read_request(argv)
        operation = request.get("operation") or "health"
        handler = operations.get(operation)
        if handler is None:
            raise WorkerError(
                "unknown_operation",
                f"{worker} has no operation {operation!r}",
                "known operations: " + ", ".join(sorted(operations)),
            )
        params = request.get("params") or {}
        if not isinstance(params, dict):
            raise WorkerError("bad_request", "params must be a JSON object")
        result = handler(params)
        emit(
            {
                "ok": True,
                "worker": worker,
                "operation": operation,
                "tool": tool,
                "elapsed_ms": round((time.perf_counter() - started) * 1000, 2),
                "result": result,
            }
        )
        return 0
    except WorkerError as exc:
        emit(
            {
                "ok": False,
                "worker": worker,
                "operation": operation,
                "tool": tool,
                "elapsed_ms": round((time.perf_counter() - started) * 1000, 2),
                "error": {"code": exc.code, "message": exc.message, "hint": exc.hint},
            }
        )
        return 2
    except Exception as exc:  # noqa: BLE001 - the worker must never crash silently
        emit(
            {
                "ok": False,
                "worker": worker,
                "operation": operation,
                "tool": tool,
                "elapsed_ms": round((time.perf_counter() - started) * 1000, 2),
                "error": {
                    "code": "unhandled",
                    "message": f"{type(exc).__name__}: {exc}",
                    "hint": traceback.format_exc(limit=4),
                },
            }
        )
        return 3


def require(params: dict, key: str, kind, default=None):
    """Read one required parameter with a clear error."""
    if key not in params:
        if default is not None:
            return default
        raise WorkerError("missing_param", f"parameter {key!r} is required")
    value = params[key]
    if not isinstance(value, kind):
        names = (
            kind.__name__
            if isinstance(kind, type)
            else " or ".join(k.__name__ for k in kind)
        )
        raise WorkerError(
            "bad_param",
            f"parameter {key!r} must be {names}, got {type(value).__name__}",
        )
    return value


def safe_name(value: str, field: str = "name") -> str:
    """Refuse a file name that is really a path."""
    if not value or "/" in value or "\\" in value or ".." in value or value.startswith("."):
        raise WorkerError(
            "path_escape",
            f"{field} {value!r} must be a plain file name, not a path",
        )
    return value


def shown_path(path: Path) -> str:
    """Show a path relative to the repository when it is inside it."""
    try:
        return str(path.relative_to(REPO_ROOT))
    except ValueError:
        return str(path)


def write_json(path: Path, payload: dict) -> str:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=False) + "\n", encoding="utf-8")
    return shown_path(path)


def file_record(path: Path) -> dict:
    """Size and sha256 of one produced file, for the evidence trail."""
    import hashlib

    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    return {
        "path": shown_path(path),
        "bytes": path.stat().st_size,
        "sha256": digest,
    }


def env_flag(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in {"1", "true", "yes"}


SYSROOT_LIB = RUNTIME_ROOT / "shared" / "sysroot" / "usr" / "lib" / "x86_64-linux-gnu"

# Load order matters: each library is loaded before the one that needs it.
NATIVE_LIBS = (
    "libmd.so.0",
    "libbsd.so.0",
    "libXau.so.6",
    "libXdmcp.so.6",
    "libxcb.so.1",
    "libX11.so.6",
    "libGLdispatch.so.0",
    "libGLX.so.0",
    "libGL.so.1",
    "libEGL.so.1",
)


def prepare_native_libs() -> dict:
    """Make the self-contained system libraries visible to the dynamic loader.

    The OCCT wheel links against libGL and libX11, which this container does not
    have. ``engineering/runtime/bootstrap.py`` unpacks those libraries into
    ``.lelu-engineering/shared/sysroot``. They are loaded here, in dependency
    order, with RTLD_GLOBAL, so a later ``import OCP`` finds them by soname.
    No root, no apt, no display.
    """
    import ctypes

    if not SYSROOT_LIB.is_dir():
        return {"sysroot": str(SYSROOT_LIB), "present": False, "loaded": []}
    loaded, failed = [], []
    for name in NATIVE_LIBS:
        path = SYSROOT_LIB / name
        if not path.exists():
            continue
        try:
            ctypes.CDLL(str(path), mode=ctypes.RTLD_GLOBAL)
            loaded.append(name)
        except OSError as exc:
            failed.append(f"{name}: {exc}")
    return {
        "sysroot": str(SYSROOT_LIB),
        "present": True,
        "loaded": loaded,
        "failed": failed,
    }
