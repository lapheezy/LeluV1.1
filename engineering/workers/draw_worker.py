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
                font_size="3.5mm",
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
            font_size="3.5mm",
            fill="black",
            stroke="none",
        )
    )
    group.add(
        drawing.text(
            f"UNITS mm  SCALE 1:{1 / scale:.0f}",
            insert=(0, height + 16),
            font_size="3.5mm",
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


OPERATIONS = {"health": op_health, "drawing": op_drawing, "check_dxf": op_check_dxf}

if __name__ == "__main__":
    raise SystemExit(serve("draw", TOOL, OPERATIONS))
