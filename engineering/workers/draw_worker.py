#!/usr/bin/env python3
"""Drawing worker: DXF, SVG and PDF from real model dimensions, then check them.

Engines: ezdxf 1.4.5 (DXF), svgwrite 1.4.3 (SVG), reportlab 5.1.3 (PDF).

The dimensions are passed in from the CAD worker's STEP readback. They are never
typed by hand. The worker writes the three files, then reads the DXF back and
compares every dimension line with the model. A wrong unit or a wrong scale
fails the operation.

Operations
    health      write and re-read a 100 x 50 mm sheet, check the unit and scale
    drawing     front view with four dimension lines, DXF + SVG + PDF, checked
    check_dxf   read a DXF file and compare its dimensions with given values

Run:
    python engineering/workers/draw_worker.py --health
    python engineering/workers/draw_worker.py --request '{"operation":"drawing",
        "params":{"project_id":"demo","name":"part","length":60,"width":40,
                  "height":20,"hole_diameter":16,"scale":1.0}}'
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import (  # noqa: E402
    WorkerError,
    file_record,
    project_path,
    require,
    serve,
    write_json,
)

TOOL = {"name": "ezdxf+svgwrite+reportlab", "version": "unknown"}

try:
    import ezdxf
    import svgwrite
    from reportlab.lib.units import mm as PDF_MM
    from reportlab.pdfgen import canvas as pdf_canvas

    TOOL["version"] = f"ezdxf {ezdxf.__version__}, svgwrite {svgwrite.__version__}"
    ENGINE_ERROR = None
except Exception as exc:  # noqa: BLE001
    ezdxf = None
    ENGINE_ERROR = f"{type(exc).__name__}: {exc}"

INSUNITS_MM = 4
TOLERANCE_MM = 0.01


def _need_engine() -> None:
    if ezdxf is None:
        raise WorkerError(
            "engine_missing",
            f"the drawing engines did not import: {ENGINE_ERROR}",
            "run engineering/runtime/bootstrap.py",
        )


def _write_dxf(path: Path, dims: dict, scale: float) -> None:
    doc = ezdxf.new("R2010", setup=True)
    doc.header["$INSUNITS"] = INSUNITS_MM
    doc.header["$MEASUREMENT"] = 1
    doc.header["$DIMSCALE"] = float(scale)
    doc.header["$LUNITS"] = 2
    msp = doc.modelspace()

    length = dims["length"]
    height = dims["height"]
    hole = dims["hole_diameter"]
    hole_x = dims["hole_center_x"]

    msp.add_lwpolyline(
        [(0, 0), (length, 0), (length, height), (0, height)],
        close=True,
        dxfattribs={"layer": "OUTLINE"},
    )
    msp.add_circle(
        (hole_x, height / 2.0), hole / 2.0, dxfattribs={"layer": "OUTLINE"}
    )
    msp.add_line(
        (hole_x, height / 2.0 - hole / 2.0 - 2.0),
        (hole_x, height / 2.0 + hole / 2.0 + 2.0),
        dxfattribs={"layer": "CENTER"},
    )

    for dim in (
        msp.add_linear_dim(
            base=(0, -12),
            p1=(0, 0),
            p2=(length, 0),
            dimstyle="EZDXF",
            dxfattribs={"layer": "DIMENSIONS"},
        ),
        msp.add_linear_dim(
            base=(-12, 0),
            p1=(0, 0),
            p2=(0, height),
            angle=90,
            dimstyle="EZDXF",
            dxfattribs={"layer": "DIMENSIONS"},
        ),
        msp.add_linear_dim(
            base=(0, height + 12),
            p1=(0, height),
            p2=(hole_x, height),
            dimstyle="EZDXF",
            dxfattribs={"layer": "DIMENSIONS"},
        ),
        msp.add_diameter_dim(
            center=(hole_x, height / 2.0),
            radius=hole / 2.0,
            angle=45,
            dimstyle="EZDXF",
            dxfattribs={"layer": "DIMENSIONS"},
        ),
    ):
        dim.render()

    path.parent.mkdir(parents=True, exist_ok=True)
    doc.saveas(str(path))


def _write_svg(path: Path, dims: dict, scale: float) -> None:
    length = dims["length"]
    height = dims["height"]
    hole = dims["hole_diameter"]
    hole_x = dims["hole_center_x"]
    pad = 20.0
    width = length + 2 * pad
    tall = height + 2 * pad
    drawing = svgwrite.Drawing(
        str(path),
        size=(f"{width}mm", f"{tall}mm"),
        viewBox=f"0 0 {width} {tall}",
    )
    drawing.add(drawing.rect(insert=(0, 0), size=(f"{width}mm", f"{tall}mm"), fill="white"))
    group = drawing.g(transform=f"translate({pad},{pad})", stroke="black", fill="none")
    group["stroke-width"] = "0.35"
    group.add(drawing.rect(insert=(0, 0), size=(length, height)))
    group.add(drawing.circle(center=(hole_x, height / 2.0), r=hole / 2.0))

    def dim_line(x1, y1, x2, y2, text, offset_x=0.0, offset_y=0.0):
        group.add(drawing.line(start=(x1, y1), end=(x2, y2)))
        group.add(
            drawing.text(
                text,
                insert=(x1 + offset_x, y1 + offset_y),
                font_size="3.5",
                fill="black",
                stroke="none",
            )
        )

    dim_line(0, height + 8, length, height + 8, f"{length:.2f} mm")
    dim_line(-8, 0, -8, height, f"{height:.2f} mm")
    dim_line(0, -8, hole_x, -8, f"{hole_x:.2f} mm")
    group.add(
        drawing.text(
            f"HOLE DIA {hole:.2f} mm",
            insert=(hole_x + hole / 2.0 + 2.0, height / 2.0),
            font_size="3.5",
            fill="black",
            stroke="none",
        )
    )
    group.add(
        drawing.text(
            f"UNITS mm  SCALE 1:{1 / scale:.0f}",
            insert=(0, height + 16),
            font_size="3.5",
            fill="black",
            stroke="none",
        )
    )
    drawing.add(group)
    drawing.save()


def _write_pdf(path: Path, dims: dict, scale: float) -> None:
    length = dims["length"]
    height = dims["height"]
    hole = dims["hole_diameter"]
    hole_x = dims["hole_center_x"]
    pad = 20.0
    page_w = (length + 2 * pad) * PDF_MM
    page_h = (height + 2 * pad) * PDF_MM
    path.parent.mkdir(parents=True, exist_ok=True)
    pdf = pdf_canvas.Canvas(str(path), pagesize=(page_w, page_h))
    pdf.setLineWidth(0.35)

    def px(x_mm: float, y_mm: float) -> tuple[float, float]:
        return (x_mm + pad) * PDF_MM, (y_mm + pad) * PDF_MM

    pdf.rect(*px(0, 0), length * PDF_MM, height * PDF_MM)
    pdf.circle(*px(hole_x, height / 2.0), (hole / 2.0) * PDF_MM)
    pdf.line(*px(0, height + 8), *px(length, height + 8))
    pdf.line(*px(-8, 0), *px(-8, height))
    pdf.line(*px(0, -8), *px(hole_x, -8))
    pdf.setFont("Helvetica", 7)
    pdf.drawString(*px(0, height + 9), f"{length:.2f} mm")
    pdf.drawString(*px(-7, height / 2.0), f"{height:.2f} mm")
    pdf.drawString(*px(0, -7), f"{hole_x:.2f} mm")
    pdf.drawString(*px(hole_x + hole / 2.0 + 2.0, height / 2.0), f"HOLE DIA {hole:.2f} mm")
    pdf.drawString(*px(0, height + 17), f"UNITS mm  SCALE 1:{1 / scale:.0f}")
    pdf.showPage()
    pdf.save()


def _check_dxf(path: Path, dims: dict, scale: float) -> dict:
    doc = ezdxf.readfile(str(path))
    units = int(doc.header.get("$INSUNITS", -1))
    dim_scale = float(doc.header.get("$DIMSCALE", -1))
    dimensions = list(doc.modelspace().query("DIMENSION"))
    measured = []
    for dim in dimensions:
        value = dim.get_measurement()
        measured.append(
            {
                "type": dim.dimtype,
                "measurement_mm": round(float(value), 6),
                "text": dim.dxf.get("text", "<>"),
            }
        )
    expected = {
        "length": dims["length"],
        "height": dims["height"],
        "hole_center_x": dims["hole_center_x"],
        "hole_diameter": dims["hole_diameter"],
    }
    values = [row["measurement_mm"] for row in measured]
    matched = {}
    for key, want in expected.items():
        hit = min(values, key=lambda v: abs(v - want)) if values else None
        matched[key] = {
            "expected_mm": round(float(want), 6),
            "closest_dimension_mm": hit,
            "delta_mm": None if hit is None else round(abs(hit - want), 6),
            "ok": hit is not None and abs(hit - want) <= TOLERANCE_MM,
        }
    checks = {
        "units_are_millimetres": units == INSUNITS_MM,
        "scale_is_one_to_one": abs(dim_scale - scale) <= 1e-9,
        "at_least_three_dimensions": len(dimensions) >= 3,
        "every_dimension_matches_model": all(row["ok"] for row in matched.values()),
    }
    failed = [key for key, ok in checks.items() if not ok]
    if failed:
        raise WorkerError(
            "check_failed",
            "failed checks: " + ", ".join(failed),
            f"units={units} dimscale={dim_scale} dimensions={len(dimensions)} matched={matched}",
        )
    return {
        "units": {"$INSUNITS": units, "meaning": "millimetres"},
        "dimension_scale": dim_scale,
        "dimension_count": len(dimensions),
        "dimensions": measured,
        "matched": matched,
        "checks": checks,
    }


def op_health(params: dict) -> dict:
    _need_engine()
    project_id = require(params, "project_id", str, default="health")
    dims = {
        "length": 100.0,
        "height": 50.0,
        "hole_diameter": 10.0,
        "hole_center_x": 50.0,
    }
    path = project_path(project_id, "drawings/health.dxf")
    _write_dxf(path, dims, 1.0)
    checked = _check_dxf(path, dims, 1.0)
    return {
        "engine": "ezdxf",
        "version": ezdxf.__version__,
        "probe": "100 x 50 mm sheet with a 10 mm hole",
        "dimension_count": checked["dimension_count"],
        "units": checked["units"],
    }


def op_drawing(params: dict) -> dict:
    _need_engine()
    project_id = require(params, "project_id", str)
    name = require(params, "name", str, default="drawing")
    scale = float(require(params, "scale", (int, float), default=1.0))
    dims = {
        "length": float(require(params, "length", (int, float))),
        "height": float(require(params, "height", (int, float))),
        "hole_diameter": float(require(params, "hole_diameter", (int, float))),
        "hole_center_x": float(
            require(params, "hole_center_x", (int, float), default=None)
            or require(params, "length", (int, float)) / 2.0
        ),
    }
    source = require(params, "source", str, default="unspecified")

    dxf_path = project_path(project_id, f"drawings/{name}.dxf")
    svg_path = project_path(project_id, f"drawings/{name}.svg")
    pdf_path = project_path(project_id, f"drawings/{name}.pdf")

    _write_dxf(dxf_path, dims, scale)
    _write_svg(svg_path, dims, scale)
    _write_pdf(pdf_path, dims, scale)
    checked = _check_dxf(dxf_path, dims, scale)

    report = {
        "source_of_dimensions": source,
        "model_dimensions_mm": dims,
        "scale": {"ratio": f"1:{1 / scale:.0f}", "dimscale": scale},
        "units": "millimetres",
        "check": checked,
        "files": [
            file_record(dxf_path),
            file_record(svg_path),
            file_record(pdf_path),
        ],
    }
    write_json(project_path(project_id, f"measurements/{name}-drawing.json"), report)
    return report


def op_check_dxf(params: dict) -> dict:
    _need_engine()
    project_id = require(params, "project_id", str)
    relative = require(params, "path", str)
    scale = float(require(params, "scale", (int, float), default=1.0))
    dims = {
        "length": float(require(params, "length", (int, float))),
        "height": float(require(params, "height", (int, float))),
        "hole_diameter": float(require(params, "hole_diameter", (int, float))),
        "hole_center_x": float(require(params, "hole_center_x", (int, float))),
    }
    path = project_path(project_id, relative, must_exist=True)
    return _check_dxf(path, dims, scale)


def _schematic_checks(components: list, nets: list) -> tuple[dict, dict]:
    refs = [str(c.get("ref", "")) for c in components]
    checks = {"component_refs_unique": len(refs) == len(set(refs)) and all(refs)}
    pins_by_ref = {}
    for comp in components:
        pins = [str(p) for p in (comp.get("pins") or [])]
        pins_by_ref[str(comp.get("ref"))] = pins
        if not pins or len(pins) != len(set(pins)):
            checks["pins_defined_unique"] = False
    checks.setdefault("pins_defined_unique", True)
    used = {}
    net_names = []
    bad_refs = []
    duplicate_pin = []
    empty_net = []
    for net in nets:
        name = str(net.get("name", ""))
        net_names.append(name)
        members = net.get("pins") or []
        if len(members) < 2:
            empty_net.append(name)
        seen = set()
        for member in members:
            if not isinstance(member, (list, tuple)) or len(member) != 2:
                bad_refs.append(f"{name}:{member}")
                continue
            ref, pin = str(member[0]), str(member[1])
            if ref not in pins_by_ref or pin not in pins_by_ref[ref]:
                bad_refs.append(f"{ref}.{pin}")
                continue
            key = f"{ref}.{pin}"
            if key in seen:
                duplicate_pin.append(key)
            seen.add(key)
            used[key] = used.get(key, 0) + 1
    all_pins = [f"{ref}.{pin}" for ref, pins in pins_by_ref.items() for pin in pins]
    checks["net_names_unique_nonempty"] = len(net_names) == len(set(net_names)) and all(net_names)
    checks["every_net_pin_references_defined_pin"] = not bad_refs
    checks["no_duplicate_pin_in_net"] = not duplicate_pin
    checks["every_net_has_at_least_two_pins"] = not empty_net
    checks["each_pin_in_exactly_one_net"] = all(used.get(p) == 1 for p in all_pins)
    checks["all_component_pins_connected"] = len(used) == len(all_pins)
    detail = {
        "bad_references": bad_refs,
        "duplicate_pin_in_net": duplicate_pin,
        "nets_with_fewer_than_two_pins": empty_net,
        "unconnected_pins": [p for p in all_pins if used.get(p, 0) != 1],
        "all_pins": all_pins,
        "pin_net_map": {}
    }
    for net in nets:
        for member in net.get("pins") or []:
            if isinstance(member, (list, tuple)) and len(member) == 2:
                detail["pin_net_map"][f"{member[0]}.{member[1]}"] = str(net.get("name", ""))
    return checks, detail


def _write_schematic_svg(path: Path, title: str, components: list, nets: list) -> None:
    cols = 6
    box_w, box_h, gap = 44.0, 30.0, 5.0
    x0, top = 14.0, 36.0
    sheet_w, sheet_h = 336.0, 186.0
    tracks = [104.0, 119.0, 134.0, 149.0, 160.0]
    palette = ["#c0392b", "#1f6feb", "#1e8449", "#8e44ad", "#b9770e", "#117a65"]
    drawing = svgwrite.Drawing(str(path), size=(f"{sheet_w}mm", f"{sheet_h}mm"), viewBox=f"0 0 {sheet_w} {sheet_h}")
    drawing.add(drawing.rect(insert=(0, 0), size=(f"{sheet_w}mm", f"{sheet_h}mm"), fill="#fbfbf8"))
    drawing.add(drawing.rect(insert=(3, 3), size=(f"{sheet_w - 6}mm", f"{sheet_h - 6}mm"), fill="none", stroke="#222222", stroke_width=0.6))
    drawing.add(drawing.text(title, insert=(x0, 15), font_size="6.2", font_family="DejaVu Sans, Arial, sans-serif", font_weight="bold", fill="#111111"))
    drawing.add(drawing.text(f"Worker operation: draw schematic  |  {len(components)} components  |  {len(nets)} nets  |  {sum(len(c['pins']) for c in components)} pins  |  units mm",
                             insert=(x0, 23), font_size="3.0", font_family="DejaVu Sans, Arial, sans-serif", fill="#444444"))
    pin_xy = {}
    for index, comp in enumerate(components):
        col, row = index % cols, index // cols
        bx = x0 + col * (box_w + gap)
        by = top + row * (box_h + 16.0)
        drawing.add(drawing.rect(insert=(bx, by), size=(box_w, box_h), fill="#eaf2dc", stroke="#2f4f1f", stroke_width=0.55))
        drawing.add(drawing.text(str(comp["ref"]), insert=(bx + 3.0, by + 8.0), font_size="5.0", font_family="DejaVu Sans, Arial, sans-serif", font_weight="bold", fill="#16210d"))
        drawing.add(drawing.text(str(comp.get("value", "")), insert=(bx + 3.0, by + 14.5), font_size="3.4", font_family="DejaVu Sans, Arial, sans-serif", fill="#222222"))
        drawing.add(drawing.text(str(comp.get("footprint", "")), insert=(bx + 3.0, by + 20.0), font_size="2.7", font_family="DejaVu Sans, Arial, sans-serif", fill="#555555"))
        pins = [str(p) for p in comp["pins"]]
        for k, pin in enumerate(pins):
            px = bx + (k + 0.5) * box_w / len(pins)
            py = by + box_h
            pin_xy[f"{comp['ref']}.{pin}"] = (px, py)
            drawing.add(drawing.line(start=(px, py), end=(px, py + 5), stroke="#222222", stroke_width=0.35))
            drawing.add(drawing.circle(center=(px, py + 5), r=1.0, fill="#222222"))
            drawing.add(drawing.text(pin, insert=(px, by + box_h + 9.5), font_size="2.6", text_anchor="middle", font_family="DejaVu Sans, Arial, sans-serif", fill="#333333"))
    for ni, net in enumerate(nets):
        ty = tracks[ni] if ni < len(tracks) else tracks[-1] + (ni - len(tracks) + 1) * 8.0
        colour = palette[ni % len(palette)]
        members = [f"{m[0]}.{m[1]}" if isinstance(m, (list, tuple)) else str(m) for m in net["pins"]]
        xs = [pin_xy[m][0] for m in members if m in pin_xy]
        if not xs:
            continue
        drawing.add(drawing.line(start=(min(xs) - 1.0, ty), end=(max(xs) + 1.0, ty), stroke=colour, stroke_width=0.7))
        drawing.add(drawing.text(str(net["name"]), insert=(max(xs) + 3.0, ty + 1.3), font_size="3.2", font_weight="bold", fill=colour))
        for m in members:
            if m not in pin_xy:
                continue
            px, py = pin_xy[m]
            drawing.add(drawing.line(start=(px, py + 5), end=(px, ty), stroke=colour, stroke_width=0.55))
            drawing.add(drawing.circle(center=(px, ty), r=1.1, fill=colour))
    drawing.add(drawing.line(start=(x0, 166.0), end=(sheet_w - 10.0, 166.0), stroke="#999999", stroke_width=0.3))
    bom_parts = ", ".join(f"{c['ref']}={c.get('value', '')} ({c.get('footprint', '')})" for c in components)
    drawing.add(drawing.text("BOM: " + bom_parts, insert=(x0, 172.0), font_size="2.7", font_family="DejaVu Sans, Arial, sans-serif", fill="#333333"))
    drawing.add(drawing.text("Net lines: colour-coded tracks below the component pins; every pin belongs to exactly one net (checked).",
                             insert=(x0, 178.5), font_size="2.7", font_family="DejaVu Sans, Arial, sans-serif", fill="#555555"))
    path.parent.mkdir(parents=True, exist_ok=True)
    drawing.save()


def op_schematic(params: dict) -> dict:
    _need_engine()
    project_id = require(params, "project_id", str)
    name = require(params, "name", str, default="schematic")
    title = require(params, "title", str, default="ELECTRONICS SCHEMATIC")
    components = require(params, "components", list)
    nets = require(params, "nets", list)
    if not components or not nets:
        raise WorkerError("bad_param", "components and nets must both be non-empty lists")
    checks, detail = _schematic_checks(components, nets)
    failed = [key for key, ok in checks.items() if not ok]
    if failed:
        raise WorkerError(
            "check_failed",
            "schematic failed checks: " + ", ".join(failed),
            f"detail={detail}",
        )
    bom = []
    for comp in components:
        bom.append({
            "ref": str(comp["ref"]),
            "value": str(comp.get("value", "")),
            "footprint": str(comp.get("footprint", "")),
            "pins": [str(p) for p in comp["pins"]],
        })
    net_rows = [{"name": str(net["name"]), "pins": [f"{m[0]}.{m[1]}" for m in net["pins"]]} for net in nets]
    svg_path = project_path(project_id, f"schematics/{name}.svg")
    _write_schematic_svg(svg_path, title, bom, net_rows)
    netlist = {
        "title": title,
        "discipline": "electronics",
        "components": bom,
        "nets": net_rows,
        "pin_net_map": detail["pin_net_map"],
        "counts": {
            "components": len(bom),
            "nets": len(net_rows),
            "pins": sum(len(c["pins"]) for c in bom),
        },
        "checks": checks,
        "pass": True,
    }
    netlist_path = project_path(project_id, f"schematics/{name}-netlist.json")
    write_json(netlist_path, netlist)
    report = {
        "title": title,
        "discipline": "electronics",
        "components": len(bom),
        "nets": len(net_rows),
        "pins": netlist["counts"]["pins"],
        "bom": bom,
        "checks": checks,
        "netlist": netlist,
        "files": [file_record(netlist_path), file_record(svg_path)],
    }
    write_json(project_path(project_id, f"measurements/{name}-schematic.json"), report)
    return report


OPERATIONS = {"health": op_health, "drawing": op_drawing, "check_dxf": op_check_dxf, "schematic": op_schematic}

if __name__ == "__main__":
    raise SystemExit(serve("draw", TOOL, OPERATIONS))
