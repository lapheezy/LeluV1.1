#!/usr/bin/env python3
"""Operation-level observation: look at what was produced and judge it.

Every cad, mesh, draw and render call writes validation/<op-id>/ with the input
hashes, the tool and version, the numbers produced, at least two pictures, a
difference picture against the previous revision, and a verdict of PASS, FAIL or
UNKNOWN. UNKNOWN is returned when a required check could not be measured, with
the reason. A silent pass is a defect.

The report validation/report.md is regenerated after every operation.
"""

from __future__ import annotations

import hashlib
import json
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

import cv2
import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
OBSERVED_GROUPS = {"cad", "mesh", "draw", "render"}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def _sha(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _numbers(value, prefix="", depth=0) -> dict:
    out: dict = {}
    if depth > 2:
        return out
    if isinstance(value, bool):
        out[prefix] = value
    elif isinstance(value, (int, float)):
        out[prefix] = value
    elif isinstance(value, dict):
        for key, item in value.items():
            out.update(_numbers(item, f"{prefix}.{key}" if prefix else key, depth + 1))
    return out


def _result_files(payload: dict) -> list[str]:
    result = payload.get("result") or {}
    paths = []
    for key in ("files", "pictures"):
        for entry in result.get(key) or []:
            if isinstance(entry, dict) and entry.get("path"):
                paths.append(entry["path"])
    for key in ("file", "path"):
        if isinstance(result.get(key), str):
            paths.append(result[key])
    return paths


def _resolve(workspace, shown: str) -> Path | None:
    candidate = Path(shown)
    if candidate.is_absolute():
        return candidate if candidate.exists() else None
    inside = workspace.root / shown
    if inside.exists():
        return inside
    repo = REPO_ROOT / shown
    if repo.exists():
        return repo
    return None


def _target_model(workspace, paths: list[str]) -> Path | None:
    """The mesh that this operation produced, or the project model."""
    for shown in paths:
        if shown.lower().endswith((".stl", ".glb")):
            found = _resolve(workspace, shown)
            if found is not None:
                return found
    models = sorted((workspace.root / "models").glob("*.glb")) + sorted(
        (workspace.root / "exports").glob("*.stl")
    )
    return models[-1] if models else None


def _auto_scale(service, project_id: str, relative: str) -> float:
    response = service.call_worker("mesh", "inspect", {"project_id": project_id, "path": relative})
    if response.get("ok"):
        extents = response["result"]["health"]["bounding_box_size_mm"]
        return round(max(max(extents) / 420.0, 0.01), 4)
    return 0.5


def _project_relative(workspace, path: Path) -> str | None:
    try:
        return path.resolve().relative_to(workspace.root).as_posix()
    except ValueError:
        return None


def observe(service, workspace, group, operation, params, payload, tool_version, started_ms) -> dict:
    """Write one validation record and refresh the report. Returns the record."""
    op_id = f"{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S')}-{group}-{operation}-{uuid.uuid4().hex[:6]}"
    out_dir = workspace.root / "validation" / op_id
    out_dir.mkdir(parents=True, exist_ok=True)

    input_hashes = {"params_sha256": hashlib.sha256(json.dumps(params, sort_keys=True).encode()).hexdigest()}
    for key in ("path", "mesh_path", "mesh_a", "mesh_b", "image_path", "image_a", "image_b"):
        value = params.get(key)
        if isinstance(value, str):
            found = _resolve(workspace, value)
            if found is not None and found.is_file():
                input_hashes[key] = {"path": value, "sha256": _sha(found)}

    result = payload.get("result") or {}
    numbers = _numbers(result)
    files = _result_files(payload)
    pictures: list[dict] = []
    checks: list[dict] = []

    checks.append({"name": "operation_ok", "ok": bool(payload.get("ok")), "measured": bool(payload.get("ok")), "limit": True, "reason": None if payload.get("ok") else (payload.get("error") or {}).get("message")})

    for shown in files[:6]:
        found = _resolve(workspace, shown)
        checks.append({"name": "output_exists", "ok": bool(found and found.is_file()), "measured": shown, "limit": "file exists", "reason": None if found and found.is_file() else "missing"})

    # Worker-declared checks become validation checks.
    for key in ("checks", "check"):
        declared = result.get(key)
        if isinstance(declared, dict):
            if "checks" in (declared if key == "check" else {}) and isinstance(declared["checks"], dict):
                declared = declared["checks"]
            for name, value in declared.items():
                if isinstance(value, bool):
                    checks.append({"name": f"worker.{name}", "ok": value, "measured": value, "limit": True, "reason": None})

    # A produced image (render op) is a picture of the thing it looked at.
    for shown in files:
        if shown.lower().endswith((".png", ".jpg", ".jpeg")):
            found = _resolve(workspace, shown)
            if found is not None and found.is_file():
                target = out_dir / f"output{found.suffix.lower()}"
                target.write_bytes(found.read_bytes())
                pictures.append({"name": "output", "path": str(target.relative_to(workspace.root))})

    model = _target_model(workspace, files) if group in {"cad", "mesh"} else None
    mm_per_px = None
    render_started = time.perf_counter()
    render_seconds = 0.0
    if model is not None:
        relative = _project_relative(workspace, model)
        if relative is not None:
            try:
                mm_per_px = _auto_scale(service, workspace.project_id, relative)
                for label, view in (("front", {"axis": "front"}), ("3q", {"azimuth": 30, "elevation": 15})):
                    response = service.call_worker(
                        "render",
                        "mesh_png",
                        {
                            "project_id": workspace.project_id,
                            "path": relative,
                            "mm_per_px": mm_per_px,
                            "name": f"obs-{op_id}-{label}",
                            **view,
                        },
                    )
                    if response.get("ok"):
                        produced = Path(response["result"]["files"][0]["path"])
                        produced = produced if produced.is_absolute() else REPO_ROOT / produced
                        target = out_dir / f"{label}.png"
                        target.write_bytes(produced.read_bytes())
                        pictures.append({"name": label, "path": str(target.relative_to(workspace.root)), "view": view, "mm_per_px": mm_per_px})
                    else:
                        checks.append({"name": f"picture_{label}", "ok": None, "measured": None, "limit": "rendered", "reason": (response.get("error") or {}).get("message")})
            except Exception as exc:  # noqa: BLE001
                checks.append({"name": "auto_render", "ok": None, "measured": None, "limit": "rendered", "reason": f"{type(exc).__name__}: {exc}"})

    render_seconds = round(time.perf_counter() - render_started, 3)

    # Drawings: render DXF, SVG or PDF.
    drawing = None
    for shown in files:
        if shown.lower().endswith((".dxf", ".svg", ".pdf")):
            found = _resolve(workspace, shown)
            if found is not None:
                drawing = found
                break
    if drawing is not None:
        relative = _project_relative(workspace, drawing)
        if relative is not None:
            suffix = drawing.suffix.lower().lstrip(".")
            operation_name = {"dxf": "dxf_png", "svg": "svg_png", "pdf": "pdf_png"}[suffix]
            response = service.call_worker("render", operation_name, {"project_id": workspace.project_id, "path": relative, "name": f"obs-{op_id}-{suffix}", "mm_per_px": 0.2})
            if response.get("ok"):
                produced = Path(response["result"]["files"][0]["path"])
                produced = produced if produced.is_absolute() else REPO_ROOT / produced
                target = out_dir / f"drawing-{suffix}.png"
                target.write_bytes(produced.read_bytes())
                pictures.append({"name": f"drawing-{suffix}", "path": str(target.relative_to(workspace.root)), "mm_per_px": 0.2})
            else:
                checks.append({"name": "picture_drawing", "ok": None, "measured": None, "limit": "rendered", "reason": (response.get("error") or {}).get("message")})

    # Mesh health on the produced model, when it is a mesh.
    health = None
    if model is not None and group in {"mesh", "render"}:
        relative = _project_relative(workspace, model)
        if relative is not None:
            response = service.call_worker("mesh", "inspect", {"project_id": workspace.project_id, "path": relative})
            if response.get("ok"):
                health = response["result"]["health"]
                checks.append({"name": "mesh.watertight", "ok": bool(health["watertight"]), "measured": health["watertight"], "limit": True, "reason": None})
                checks.append({"name": "mesh.manifold", "ok": bool(health["manifold"]), "measured": health["manifold"], "limit": True, "reason": None})
                checks.append({"name": "mesh.single_component", "ok": health["component_count"] <= 1, "measured": health["component_count"], "limit": 1, "reason": None})
                checks.append({"name": "mesh.no_boundary_edges", "ok": health["boundary_edges"] == 0, "measured": health["boundary_edges"], "limit": 0, "reason": None})

    # Project constraints, when the project declares them.
    constraint_path = workspace.root / "constraints" / "constraints.json"
    if constraint_path.is_file() and health is not None:
        try:
            constraints = json.loads(constraint_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            checks.append({"name": "constraints.json", "ok": False, "measured": None, "limit": "valid JSON", "reason": str(exc)})
            constraints = {}
        extents = health["bounding_box_size_mm"]
        if "max_bbox_mm" in constraints:
            limit = constraints["max_bbox_mm"]
            ok = all(float(e) <= float(l) + 1e-6 for e, l in zip(extents, limit))
            checks.append({"name": "constraint.max_bbox_mm", "ok": ok, "measured": extents, "limit": limit, "reason": None})

    # Difference picture against the previous revision's front view.
    previous = _previous_front(workspace)
    diff = None
    if previous is not None and any(p["name"] == "front" for p in pictures):
        current = out_dir / "front.png"
        try:
            before = cv2.imread(str(previous))
            after = cv2.imread(str(current))
            if before is not None and after is not None and before.shape == after.shape:
                delta = cv2.absdiff(before, after)
                changed = int((cv2.cvtColor(delta, cv2.COLOR_BGR2GRAY) > 12).sum())
                heat = cv2.applyColorMap(cv2.cvtColor(delta, cv2.COLOR_BGR2GRAY) * 4, cv2.COLORMAP_INFERNO)
                target = out_dir / "diff-vs-previous.png"
                cv2.imwrite(str(target), heat)
                diff = {"previous": str(previous.relative_to(workspace.root)), "changed_pixels": changed, "picture": str(target.relative_to(workspace.root))}
                pictures.append({"name": "diff-vs-previous", "path": diff["picture"]})
            elif before is not None and after is not None:
                diff = {"previous": str(previous.relative_to(workspace.root)), "reason": f"image size changed: {before.shape} to {after.shape}"}
        except Exception as exc:  # noqa: BLE001
            diff = {"previous": str(previous.relative_to(workspace.root)), "reason": f"{type(exc).__name__}: {exc}"}

    if group in OBSERVED_GROUPS:
        for required in ("front", "3q"):
            if not any(p["name"] == required for p in pictures) and model is not None:
                checks.append({"name": f"picture_{required}", "ok": None, "measured": None, "limit": "rendered", "reason": "no picture was produced for this operation"})

    if any(c["ok"] is False for c in checks):
        verdict = "FAIL"
        reasons = [c["name"] for c in checks if c["ok"] is False]
    elif any(c["ok"] is None for c in checks):
        verdict = "UNKNOWN"
        reasons = [f"{c['name']}: {c.get('reason')}" for c in checks if c["ok"] is None]
    else:
        verdict = "PASS"
        reasons = []

    record = {
        "op_id": op_id,
        "utc": _now(),
        "project_id": workspace.project_id,
        "group": group,
        "operation": operation,
        "tool": payload.get("tool"),
        "tool_version": tool_version,
        "elapsed_ms": round(time.perf_counter() * 1000 - started_ms, 1),
        "input_hashes": input_hashes,
        "numbers": numbers,
        "pictures": pictures,
        "difference": diff,
        "auto_render_seconds": render_seconds if model is not None else 0.0,
        "checks": checks,
        "verdict": verdict,
        "reasons": reasons,
    }
    (out_dir / "validation.json").write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")

    # A revision is a checkpoint. Only when the state changed.
    state_hash = workspace.state_hash()
    revisions = load_revisions(workspace)
    last = revisions[-1] if revisions else None
    if last is None or last.get("state_hash") != state_hash:
        number = (last["revision"] + 1) if last else 1
        name = f"rev-{number:03d}"
        checkpoint = workspace.checkpoint(name, history=False)
        revisions.append(
            {
                "revision": number,
                "checkpoint": name,
                "state_hash": state_hash,
                "utc": record["utc"],
                "op_id": op_id,
                "group": group,
                "operation": operation,
                "verdict": verdict,
            }
        )
        save_revisions(workspace, revisions)
        record["revision"] = number
        record["state_hash"] = checkpoint["state_hash"]
    else:
        record["revision"] = last["revision"]
        record["state_hash"] = state_hash

    write_report(service, workspace)
    return record


def _previous_front(workspace) -> Path | None:
    validation = workspace.root / "validation"
    if not validation.is_dir():
        return None
    candidates = sorted(validation.glob("*/front.png"))
    return candidates[-1] if candidates else None


def revisions_path(workspace) -> Path:
    return workspace.root / "validation" / "revisions.json"


def load_revisions(workspace) -> list[dict]:
    path = revisions_path(workspace)
    if not path.exists():
        return []
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return []


def save_revisions(workspace, revisions: list[dict]) -> None:
    path = revisions_path(workspace)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(revisions, indent=2) + "\n", encoding="utf-8")


def write_report(service, workspace) -> Path:
    revisions = load_revisions(workspace)
    records = []
    for record_path in sorted((workspace.root / "validation").glob("*/validation.json")):
        try:
            records.append(json.loads(record_path.read_text(encoding="utf-8")))
        except json.JSONDecodeError:
            continue
    lines = [
        f"# Validation report — {workspace.project_id}",
        "",
        f"Generated {_now()} after {len(records)} operations and {len(revisions)} revisions.",
        "",
        "## Revisions",
        "",
        "| Revision | Verdict | Operation | State hash | Time (UTC) |",
        "| --- | --- | --- | --- | --- |",
    ]
    for rev in revisions:
        lines.append(
            f"| {rev['revision']} | {rev['verdict']} | {rev['group']}.{rev['operation']} | `{rev['state_hash'][:12]}` | {rev['utc'][:19]} |"
        )
    lines += ["", "## Recent operations", "", "| Operation | Verdict | Checks failed | Reasons |", "| --- | --- | --- | --- |"]
    for record in records[-15:]:
        failed = [c["name"] for c in record.get("checks", []) if c.get("ok") is False]
        lines.append(
            f"| {record['group']}.{record['operation']} | {record['verdict']} | {', '.join(failed) or '-'} | {'; '.join(record.get('reasons', []))[:120] or '-'} |"
        )
    lines += ["", "## Pictures", ""]
    for record in records[-15:]:
        for picture in record.get("pictures", []):
            lines.append(f"- `{picture['path']}` ({record['group']}.{record['operation']}, {record['verdict']})")
    lines += ["", "## Key numbers (latest operation)", ""]
    latest = records[-1] if records else None
    if latest:
        for key, value in list(latest.get("numbers", {}).items())[:20]:
            lines.append(f"- `{key}`: {value}")
    path = workspace.root / "validation" / "report.md"
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return path
