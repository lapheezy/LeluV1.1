#!/usr/bin/env python3
"""P8 pendant technical datasheet PDF from the workflow's real JSON record.

Uses the pinned `.lelu-engineering` runtime (reportlab + pypdfium2). No network.
Reads the technical-documentation JSON file and writes a multi-line A4 PDF,
then re-opens the PDF to count pages.

Environment:
    P8_DOC_JSON  path to technical-documentation.json (or rev2 JSON)
    P8_PDF_OUT   path to the PDF to write
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
from pypdfium2 import PdfDocument


def esc(value: object) -> str:
    text = str(value if value is not None else "")
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def main() -> int:
    doc_path = Path(os.environ.get("P8_DOC_JSON") or "").resolve()
    out_path = Path(os.environ.get("P8_PDF_OUT") or "").resolve()
    if not doc_path.exists() or not out_path:
        print("P8_DOC_JSON and P8_PDF_OUT are required", file=sys.stderr)
        return 2
    doc = json.loads(doc_path.read_text(encoding="utf-8"))
    out_path.parent.mkdir(parents=True, exist_ok=True)

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("P8Title", parent=styles["Title"], fontSize=17, leading=21, spaceAfter=6)
    h_style = ParagraphStyle("P8H", parent=styles["Heading2"], fontSize=11.5, leading=14, spaceBefore=8, spaceAfter=4)
    body = ParagraphStyle("P8Body", parent=styles["BodyText"], fontSize=8.8, leading=11.5, spaceAfter=3)
    small = ParagraphStyle("P8Small", parent=styles["BodyText"], fontSize=7.6, leading=9.8, spaceAfter=2)

    story = []
    identity = doc.get("identity") or {}
    story.append(Paragraph(esc(identity.get("title") or "LÉLU EEG Sensor Pendant — technical datasheet"), title_style))
    story.append(Paragraph(esc(f"Workflow run {doc.get('runId', '?')} · project {doc.get('projectId', '?')} · product {doc.get('product', 'eeg-pendant')} · revision {doc.get('revision', {}).get('version', 1)}"), body))
    if doc.get("revision", {}).get("version", 1) > 1:
        story.append(Paragraph(esc(f"Revision {doc['revision']['version']}: {doc['revision'].get('reason', '')}"), body))
    story.append(Spacer(1, 3 * mm))

    story.append(Paragraph("1. Reference and scale", h_style))
    for line in doc.get("scaleStatement") or []:
        story.append(Paragraph(esc(line), body))
    story.append(Paragraph(esc("Reference record: " + json.dumps(doc.get("reference") or {}, ensure_ascii=False)), small))

    story.append(Paragraph("2. Product package", h_style))
    pkg = doc.get("package") or {}
    for line in [
        f"Identity: {pkg.get('id')} — {pkg.get('title')}",
        f"Components: {pkg.get('components')} · Dimensions: {pkg.get('dimensions')} · BOM lines: {pkg.get('bomLines')} · Tests: {pkg.get('tests')}",
        f"Mass: {pkg.get('massG')} g shipped · {pkg.get('wornMassG')} g worn · {pkg.get('massUnknownMaxG')} g unweighed max",
        f"Cost: {pkg.get('costAud')} AUD · Open questions: {pkg.get('openQuestionsCount')}",
    ]:
        story.append(Paragraph(esc(line), body))

    story.append(Paragraph("3. Chosen defaults (absolute millimetres stay unknown)", h_style))
    for row in doc.get("chosenDefaults") or []:
        story.append(Paragraph(esc(f"• {row.get('field')} = {row.get('value')} {row.get('unit', '')} [{row.get('origin')}] — {row.get('note', '')}"), small))

    story.append(Paragraph("4. Jewellery variations (P2 engine lineage)", h_style))
    variants = doc.get("variants") or {}
    for key in ("base", "child", "retained"):
        row = variants.get(key)
        if not row:
            continue
        story.append(Paragraph(esc(f"• {key}: {row.get('id')} · parent={row.get('parent')} · identity={row.get('identity', {}).get('title')} · checks={row.get('checks')} · mass={row.get('mass')}"), body))
    if variants.get("child"):
        story.append(Paragraph(esc(f"Changed axes: {', '.join(variants['child'].get('changedAxes') or [])}"), small))
    if variants.get("realDefect"):
        defect = variants["realDefect"]
        story.append(Paragraph(esc(f"Real defect {', '.join(defect.get('appearedInCorrected') or [])} corrected by retained stage: {defect.get('fixedRetained')} — {defect.get('fixedBy')}"), small))

    story.append(Paragraph("5. Local 3D shell model", h_style))
    model = doc.get("model") or {}
    stl = model.get("stl") or {}
    glb = model.get("glb") or {}
    health = stl.get("health") or {}
    story.append(Paragraph(esc(f"STL: {stl.get('file')} · {stl.get('bytes')} bytes · {health.get('triangles')} triangles · watertight={health.get('watertight')} · manifold={health.get('manifold')} · extents={health.get('extents_mm')} mm"), body))
    story.append(Paragraph(esc(f"GLB: {glb.get('file')} · {glb.get('bytes')} bytes · {glb.get('note')}"), body))
    story.append(Paragraph(esc(f"Mesh-derived copper shell mass estimate: {model.get('massEstimateG')} g"), body))

    story.append(Paragraph("6. Limitations and open questions", h_style))
    for line in doc.get("limitations") or []:
        story.append(Paragraph(esc(f"• {line}"), small))
    for line in doc.get("openQuestions") or []:
        story.append(Paragraph(esc(f"Open: {line}"), small))

    story.append(Paragraph("7. Validation and revision", h_style))
    validation = doc.get("validation") or {}
    if validation:
        story.append(Paragraph(esc(f"Validation: {validation.get('passed')}/{validation.get('total')} checks passed · ok={validation.get('ok')}"), body))
    story.append(Paragraph(esc(f"Delivered files recorded in manifest: {doc.get('fileCount', 'see manifest')}"), small))

    pdf = SimpleDocTemplate(str(out_path), pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=14 * mm, bottomMargin=14 * mm, title="LÉLU EEG Sensor Pendant technical datasheet", author="LÉLU P8 workflow")
    pdf.build(story)
    pages_doc = PdfDocument(str(out_path))
    pages = len(pages_doc)
    pages_doc.close()
    raw = out_path.read_bytes()
    print(f"PDF: {out_path} · {len(raw)} bytes · {pages} page(s) · sha256={hashlib.sha256(raw).hexdigest()}")
    print(f"PAGES={pages}")
    if len(raw) < 1000 or pages < 1:
        print("PDF verification failed (empty or unreadable)", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
