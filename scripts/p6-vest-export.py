#!/usr/bin/env python3
"""P6 local engineering exports for the merged D58 Slime Vest model.

Runs inside the pinned `.lelu-engineering` runtime only. No network, no paid
API and no Meshy. It copies the merged D58 STL as the source model, exports a
binary GLB and a faceted STEP B-rep from the same mesh, copies the P5 true-scale
pattern DXF/SVG and converts the SVG pattern sheet to PDF with the pinned
svglib+reportlab runtime, then writes exports-summary.json.

Run:
    .lelu-engineering/shared/venv/bin/python scripts/p6-vest-export.py
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "engineering" / "workers"))
import common  # noqa: E402

common.prepare_native_libs()

import numpy as np  # noqa: E402
import trimesh  # noqa: E402
import manifold3d  # noqa: E402
from OCP.IFSelect import IFSelect_RetDone  # noqa: E402
from OCP.Interface import Interface_Static  # noqa: E402
from OCP.STEPControl import STEPControl_Reader, STEPControl_Writer, STEPControl_StepModelType  # noqa: E402
from OCP.StlAPI import StlAPI_Reader  # noqa: E402
from OCP.TopoDS import TopoDS_Shape  # noqa: E402
from pypdfium2 import PdfDocument  # noqa: E402
from reportlab.graphics import renderPDF  # noqa: E402
from svglib.svglib import svg2rlg  # noqa: E402

SOURCE_STL = ROOT / "docs/missions/h1-59/evidence/step8d58/vest-body-d58.stl"
P5_SVG = ROOT / "docs/missions/universal-creative-engineering-autonomy/evidence/p5/vest-pattern-true-scale.svg"
P5_DXF = ROOT / "docs/missions/universal-creative-engineering-autonomy/evidence/p5/vest-pattern-true-scale.dxf"
OUT = Path(os.environ.get("P6_OUT_DIR") or (ROOT / "docs/missions/universal-creative-engineering-autonomy/evidence/p6")).resolve()
STEP_TOLERANCE_MM = 0.23


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def mesh_health(mesh: trimesh.Trimesh, unit: str = "mm") -> dict:
    edges = mesh.edges_sorted
    _, counts = np.unique(edges, axis=0, return_counts=True)
    boundary = int((counts == 1).sum())
    nonmanifold = int((counts > 2).sum())
    euler = int(len(mesh.vertices) - len(mesh.edges_unique) + len(mesh.faces))
    genus = (2 - euler) / 2.0 if boundary == 0 and nonmanifold == 0 else None
    out = {
        "vertices": int(len(mesh.vertices)),
        "triangles": int(len(mesh.faces)),
        "watertight": bool(mesh.is_watertight),
        "winding_consistent": bool(mesh.is_winding_consistent),
        "is_volume": bool(mesh.is_volume),
        "euler_number": euler,
        "genus": genus,
        "boundary_edges": boundary,
        "nonmanifold_edges": nonmanifold,
        "manifold": bool(mesh.is_watertight and boundary == 0 and nonmanifold == 0),
        "units": unit,
        "mesh_stl_sha256": hashlib.sha256(mesh.export(file_type="stl")).hexdigest(),
    }
    if unit == "m":
        out.update(
            {
                "volume_m3": round(float(mesh.volume), 9),
                "area_m2": round(float(mesh.area), 9),
                "bounds_m": [round(float(x), 6) for x in mesh.bounds.flatten()],
                "extents_m": [round(float(x), 6) for x in mesh.extents],
            }
        )
    else:
        out.update(
            {
                "volume_mm3": round(float(mesh.volume), 3),
                "area_mm2": round(float(mesh.area), 3),
                "bounds_mm": [round(float(x), 3) for x in mesh.bounds.flatten()],
                "extents_mm": [round(float(x), 3) for x in mesh.extents],
            }
        )
    return out


def main() -> int:
    started = time.time()
    OUT.mkdir(parents=True, exist_ok=True)
    summary: dict = {"kind": "p6-vest-exports", "date": "2026-12-16", "runtime": str(Path(sys.executable).relative_to(ROOT)) if str(sys.executable).startswith(str(ROOT)) else sys.executable}

    source = trimesh.load(str(SOURCE_STL), force="mesh")
    source_health = mesh_health(source)
    stl_out = OUT / "vest-d58.stl"
    shutil.copyfile(SOURCE_STL, stl_out)
    summary["stl"] = {
        "file": "vest-d58.stl",
        "bytes": stl_out.stat().st_size,
        "sha256": sha256_file(stl_out),
        "matches_h1_59_d58": sha256_file(stl_out) == sha256_file(SOURCE_STL),
        "health": source_health,
    }
    print(f"STL: {source_health['triangles']} triangles, genus {source_health['genus']}, manifold {source_health['manifold']}", flush=True)

    # glTF 2.0 is Y-up and metres. The merged D58 STL is Z-up millimetres, so
    # the GLB applies one rigid rotation and a uniform 0.001 scale (no topology
    # change): [x, y, z]_mm -> [x, z, -y] * 0.001 m. This lets the real viewer
    # and Forge placement stand the vest upright at human scale.
    glb_vertices_m = np.column_stack([source.vertices[:, 0], source.vertices[:, 2], -source.vertices[:, 1]]).astype(np.float64) * 0.001
    glb_source = trimesh.Trimesh(vertices=glb_vertices_m, faces=source.faces, process=False)
    glb_out = OUT / "vest-d58.glb"
    glb_out.write_bytes(glb_source.export(file_type="glb"))
    glb_loaded = trimesh.load(str(glb_out), force="mesh")
    glb_health = mesh_health(glb_loaded, unit="m")
    if (
        glb_health["triangles"] != source_health["triangles"]
        or glb_health["genus"] != source_health["genus"]
        or not glb_health["manifold"]
    ):
        raise SystemExit("GLB topology check failed against the source STL")
    summary["glb"] = {
        "file": "vest-d58.glb",
        "bytes": glb_out.stat().st_size,
        "sha256": sha256_file(glb_out),
        "health": glb_health,
        "conventions": {
            "upAxis": "+Y",
            "units": "m",
            "source": "merged D58 STL (Z-up, mm)",
            "transform": "[x, y, z]_mm -> [x, z, -y] * 0.001 m (rigid rotation + uniform scale; topology unchanged)",
        },
        "note": "Binary glTF 2.0 exported from the D58 STL in standard Y-up metres (same 347,246 triangles, genus 30, manifold).",
    }
    print(f"GLB: {glb_health['triangles']} triangles, genus {glb_health['genus']}, manifold {glb_health['manifold']}, {glb_out.stat().st_size} bytes", flush=True)

    # STEP: a faceted B-rep of a topology-preserving manifold simplification of
    # the D58 mesh (genus 30 kept). The full mesh is in the STL/GLB; the STEP is
    # a smaller exchange file that opens in CAD.
    manifold_mesh = manifold3d.Mesh64(
        vert_properties=np.asarray(source.vertices, dtype=np.float64).astype(np.float32),
        tri_verts=np.asarray(source.faces, dtype=np.uint32),
    )
    man = manifold3d.Manifold(manifold_mesh)
    simplified = man.simplify(STEP_TOLERANCE_MM)
    simpl_mesh = simplified.to_mesh()
    verts = np.asarray(simpl_mesh.vert_properties)[:, :3]
    faces = np.asarray(simpl_mesh.tri_verts)
    simp = trimesh.Trimesh(vertices=verts, faces=faces, process=False)
    simp_health = mesh_health(simp)
    if simplified.genus() != source_health["genus"]:
        raise SystemExit(f"STEP simplification changed genus from {source_health['genus']} to {simplified.genus()}")
    simp_stl = OUT / "_vest-d58-step-tmp.stl"
    simp.export(str(simp_stl))
    shape = TopoDS_Shape()
    if not StlAPI_Reader().Read(shape, str(simp_stl)):
        raise SystemExit("OCCT could not read the simplified STEP mesh")
    step_out = OUT / "vest-d58.step"
    # OCCT lazily registers STEP statics on the first write. A tiny box write
    # initializes them so the compact AP214CD schema and surface-curve mode 0
    # are accepted (about 56 MB instead of 150 MB for the faceted B-rep).
    from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox  # noqa: E402

    init_box = BRepPrimAPI_MakeBox(1.0, 1.0, 1.0).Shape()
    init_writer = STEPControl_Writer()
    init_writer.Transfer(init_box, STEPControl_StepModelType.STEPControl_AsIs)
    init_path = OUT / "_vest-d58-step-init.step"
    init_writer.Write(str(init_path))
    init_path.unlink(missing_ok=True)
    Interface_Static.SetCVal_s("write.step.unit", "MM")
    Interface_Static.SetCVal_s("write.step.schema", "AP214CD")
    sc_mode_set = bool(Interface_Static.SetIVal_s("write.surfacecurve.mode", 0))
    Interface_Static.SetIVal_s("write.step.assembly", 0)
    writer = STEPControl_Writer()
    writer.Transfer(shape, STEPControl_StepModelType.STEPControl_AsIs)
    status = writer.Write(str(step_out))
    simp_stl.unlink(missing_ok=True)
    if status != IFSelect_RetDone:
        raise SystemExit("STEP writer did not finish")
    header_text = step_out.read_text(encoding="utf-8", errors="ignore")[:400]
    header_ok = "ISO-10303-21" in header_text
    if not header_ok or not sc_mode_set:
        raise SystemExit(f"STEP header or surface-curve setting failed: header_ok={header_ok} sc_mode_set={sc_mode_set}")
    if step_out.stat().st_size > 100_000_000:
        raise SystemExit("STEP file exceeds the 100 MB repository file limit")
    # Read the STEP back to prove the CAD kernel accepts the exported file.
    reader = STEPControl_Reader()
    read_status = reader.ReadFile(str(step_out))
    if read_status != IFSelect_RetDone:
        raise SystemExit("STEP read-back failed")
    reader.TransferRoots()
    step_shape = reader.OneShape()
    from OCP.BRepAdaptor import BRepAdaptor_Surface  # noqa: E402
    from OCP.TopExp import TopExp_Explorer  # noqa: E402
    from OCP.TopAbs import TopAbs_FACE  # noqa: E402

    explorer = TopExp_Explorer(step_shape, TopAbs_FACE)
    face_count = 0
    while explorer.More():
        face_count += 1
        explorer.Next()
    summary["step"] = {
        "file": "vest-d58.step",
        "bytes": step_out.stat().st_size,
        "sha256": sha256_file(step_out),
        "schema": "AP214CD",
        "units": "mm",
        "header_ok": header_ok,
        "read_back_ok": True,
        "faces": face_count,
        "source_mesh_triangles": source_health["triangles"],
        "simplified_triangles": simp_health["triangles"],
        "simplify_tolerance_mm": STEP_TOLERANCE_MM,
        "simplified_health": simp_health,
        "manifold_genus": int(simplified.genus()),
        "note": "Faceted STEP B-rep exported by OCCT from a genus-preserving manifold simplification (0.23 mm tolerance) of the D58 mesh; the STL and GLB carry all 347,246 triangles.",
    }
    print(f"STEP: {step_out.stat().st_size} bytes, faces {face_count}, simplified genus {simplified.genus()}, read-back ok", flush=True)

    # True-scale pattern pages from P5, checked after the merge; PDF comes from
    # the merged runtime's svglib+reportlab conversion of the true-scale SVG.
    svg_out = OUT / "vest-pattern-true-scale.svg"
    dxf_out = OUT / "vest-pattern-true-scale.dxf"
    shutil.copyfile(P5_SVG, svg_out)
    shutil.copyfile(P5_DXF, dxf_out)
    drawing = svg2rlg(str(svg_out))
    pdf_out = OUT / "vest-pattern-true-scale.pdf"
    renderPDF.drawToFile(drawing, str(pdf_out))
    pdf = PdfDocument(str(pdf_out))
    page = pdf[0]
    size_pt = page.get_size()
    size_mm = [round(float(v) / 72.0 * 25.4, 2) for v in size_pt]
    summary["pattern"] = {
        "svg": {"file": "vest-pattern-true-scale.svg", "bytes": svg_out.stat().st_size, "sha256": sha256_file(svg_out)},
        "dxf": {"file": "vest-pattern-true-scale.dxf", "bytes": dxf_out.stat().st_size, "sha256": sha256_file(dxf_out)},
        "pdf": {
            "file": "vest-pattern-true-scale.pdf",
            "bytes": pdf_out.stat().st_size,
            "sha256": sha256_file(pdf_out),
            "pages": len(pdf),
            "page_mm": size_mm,
            "expected_page_mm": [1500.0, 1694.0],
        },
        "note": "P5 true-scale pattern sheet (vest-back net chest width 405.00 mm) copied from the merged Couture proof; PDF converted from that SVG by runtime svglib+reportlab at the same 1500 x 1694 mm page size.",
    }
    print(f"Pattern PDF: {pdf_out.stat().st_size} bytes, {len(pdf)} page, {size_mm[0]} x {size_mm[1]} mm", flush=True)

    summary["elapsed_s"] = round(time.time() - started, 2)
    (OUT / "exports-summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"ok": True, "stl": summary["stl"]["bytes"], "glb": summary["glb"]["bytes"], "step": summary["step"]["bytes"], "pdf": summary["pattern"]["pdf"]["bytes"]}, indent=2), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
