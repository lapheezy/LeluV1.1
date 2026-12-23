#!/usr/bin/env python3
"""D72 exports: STEP (one named moulded solid), GLB and 3MF (one named solid) from the D72 STL."""
from __future__ import annotations
import hashlib, json, os, re, shutil, sys, tempfile, time, zipfile
import xml.etree.ElementTree as ET
import numpy as np
import trimesh
import manifold3d

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import common
common.prepare_native_libs()
from OCP.XCAFApp import XCAFApp_Application
from OCP.XCAFDoc import XCAFDoc_DocumentTool
from OCP.TDocStd import TDocStd_Document
from OCP.TCollection import TCollection_ExtendedString
from OCP.TDataStd import TDataStd_Name
from OCP.STEPCAFControl import STEPCAFControl_Writer
from OCP.STEPControl import STEPControl_Reader, STEPControl_StepModelType
from OCP.Interface import Interface_Static
from OCP.StlAPI import StlAPI_Reader
from OCP.BRepBuilderAPI import BRepBuilderAPI_Sewing, BRepBuilderAPI_MakeSolid
from OCP.TopoDS import TopoDS_Shape, TopoDS
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE, TopAbs_SOLID
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d72")
EXPORTS = os.path.join(OUT, "exports")
SRC = os.path.join(OUT, "vest-moulded-d72.stl")
NAME = "LELU_VEST_MOULDED_D72"
STEP_TOL_MM = 0.30
os.makedirs(EXPORTS, exist_ok=True)


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def write_glb(m):
    # Binary glTF 2.0, Y-up metres: [x, y, z]_mm -> [x, z, -y] * 0.001 m
    vv = np.column_stack([m.vertices[:, 0], m.vertices[:, 2], -m.vertices[:, 1]]).astype(np.float64) * 0.001
    gm = trimesh.Trimesh(vertices=vv, faces=np.asarray(m.faces, int), process=False)
    scene = trimesh.Scene()
    scene.add_geometry(gm, node_name=NAME, geom_name=NAME)
    path = os.path.join(EXPORTS, "vest-moulded-d72.glb")
    scene.export(path)
    sc = trimesh.load(path, force="scene")
    geoms = list(sc.geometry.keys()); nodes = list(sc.graph.nodes_geometry)
    return {"file": "exports/vest-moulded-d72.glb", "bytes": os.path.getsize(path), "sha256": sha(path),
            "convention": "Y-up metres: [x,y,z]_mm -> [x,z,-y]*0.001 m", "nodes": len(nodes),
            "geometries": len(geoms), "node_names": sorted(nodes),
            "node_names_match": sorted(nodes) == [NAME],
            "single_named_solid": bool(len(nodes) == 1 and len(geoms) == 1 and sorted(nodes) == [NAME])}


def write_3mf(m):
    path = os.path.join(EXPORTS, "vest-moulded-d72.3mf")
    ns = "http://schemas.microsoft.com/3dmanufacturing/core/2015/02"
    model = ET.Element("model", {"unit": "millimeter", "xml:lang": "en-US", "xmlns": ns})
    res = ET.SubElement(model, "resources")
    build = ET.SubElement(model, "build")
    obj = ET.SubElement(res, "object", {"id": "1", "name": NAME, "type": "model"})
    mesh = ET.SubElement(obj, "mesh")
    verts = ET.SubElement(mesh, "vertices")
    for x, y, z in np.asarray(m.vertices, float):
        ET.SubElement(verts, "vertex", {"x": f"{x:.5f}", "y": f"{y:.5f}", "z": f"{z:.5f}"})
    tris = ET.SubElement(mesh, "triangles")
    for a, c, d in np.asarray(m.faces, int):
        ET.SubElement(tris, "triangle", {"v1": str(int(a)), "v2": str(int(c)), "v3": str(int(d))})
    ET.SubElement(build, "item", {"objectid": "1"})
    xml = ET.tostring(model, encoding="utf-8", xml_declaration=True)
    ct = ('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
          '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')
    rels = ('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", ct); z.writestr("_rels/.rels", rels); z.writestr("3D/3dmodel.model", xml)
    with zipfile.ZipFile(path) as z:
        root = ET.fromstring(z.read("3D/3dmodel.model"))
    objs = root.findall(f".//{{{ns}}}object"); items = root.findall(f".//{{{ns}}}item")
    names = [o.attrib.get("name") for o in objs]
    return {"file": "exports/vest-moulded-d72.3mf", "bytes": os.path.getsize(path), "sha256": sha(path),
            "units": "millimeter", "objects": len(objs), "build_items": len(items), "object_names": names,
            "names_match": names == [NAME], "single_named_solid": bool(len(objs) == 1 and len(items) == 1 and names == [NAME])}


def stl_to_solid(path):
    sh = TopoDS_Shape()
    if not StlAPI_Reader().Read(sh, path):
        raise SystemExit("STL read failed for STEP")
    sew = BRepBuilderAPI_Sewing(1e-4)
    e = TopExp_Explorer(sh, TopAbs_FACE)
    while e.More():
        sew.Add(e.Current()); e.Next()
    sew.Perform()
    sewn = sew.SewedShape()
    shl = TopoDS.Shell(sewn)
    sol = BRepBuilderAPI_MakeSolid(shl).Solid()
    return sol


def write_step(m):
    mm = manifold3d.Manifold(manifold3d.Mesh64(
        vert_properties=np.asarray(m.vertices, dtype=np.float64),
        tri_verts=np.asarray(m.faces, dtype=np.uint32)))
    orig_genus = int(mm.genus())
    s = mm.simplify(STEP_TOL_MM)
    step_genus = int(s.genus())
    if step_genus != orig_genus:
        raise SystemExit(f"STEP simplify changed genus {orig_genus} -> {step_genus}")
    me = s.to_mesh64()
    v = np.asarray(me.vert_properties)[:, :3].astype(float); f = np.asarray(me.tri_verts).astype(int)
    sm = trimesh.Trimesh(vertices=v, faces=f, process=False)
    app = XCAFApp_Application.GetApplication_s()
    doc = TDocStd_Document(TCollection_ExtendedString("MDTV-XCAF"))
    app.InitDocument(doc)
    st = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
    tmpdir = tempfile.mkdtemp(prefix="d72step_")
    tp = os.path.join(tmpdir, NAME + ".stl")
    sm.export(tp)
    sol = stl_to_solid(tp)
    lab = st.AddShape(sol, False)
    TDataStd_Name.Set_s(lab, TCollection_ExtendedString(NAME))
    shutil.rmtree(tmpdir, ignore_errors=True)
    # lazy statics init as in D66
    from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox
    init_doc = TDocStd_Document(TCollection_ExtendedString("MDTV-XCAF")); app.InitDocument(init_doc)
    ist = XCAFDoc_DocumentTool.ShapeTool_s(init_doc.Main())
    ilab = ist.AddShape(BRepPrimAPI_MakeBox(1.0, 1.0, 1.0).Shape(), False)
    TDataStd_Name.Set_s(ilab, TCollection_ExtendedString("INIT"))
    Interface_Static.SetCVal_s("write.step.unit", "MM")
    Interface_Static.SetCVal_s("write.step.schema", "AP214CD")
    sc_mode_set = bool(Interface_Static.SetIVal_s("write.surfacecurve.mode", 0))
    Interface_Static.SetIVal_s("write.step.assembly", 1)
    init_w = STEPCAFControl_Writer(); init_w.SetNameMode(True)
    init_w.Transfer(init_doc, STEPControl_StepModelType.STEPControl_AsIs)
    init_w.Write(os.path.join(OUT, "_init_d72.step"))
    path = os.path.join(EXPORTS, "vest-moulded-d72.step")
    w = STEPCAFControl_Writer(); w.SetNameMode(True)
    ok_t = bool(w.Transfer(doc, STEPControl_StepModelType.STEPControl_AsIs))
    ok_w = bool(w.Write(path))
    txt = open(path, encoding="utf-8", errors="ignore").read()
    names_in = [n for n in [NAME] if re.search(r'PRODUCT\(\s*[\'"]' + re.escape(n) + r'[\'"]', txt)]
    r = STEPControl_Reader(); rd = r.ReadFile(path); r.TransferRoots(); shp = r.OneShape()
    e = TopExp_Explorer(shp, TopAbs_SOLID); solids = 0; rows = []
    while e.More():
        sol = TopoDS.Solid(e.Current()); solids += 1
        fe = TopExp_Explorer(sol, TopAbs_FACE); nf = 0
        while fe.More():
            nf += 1; fe.Next()
        gp = GProp_GProps(); BRepGProp.VolumeProperties_s(sol, gp)
        rows.append({"index": solids, "faces": int(nf), "volume_mm3": round(float(gp.Mass()), 3)})
        e.Next()
    total_faces = sum(row["faces"] for row in rows)
    total_volume = round(sum(row["volume_mm3"] for row in rows), 3)
    units_mm = ".MILLI." in txt and "METRE" in txt
    for t in os.listdir(OUT):
        if t.endswith("_init_d72.step"):
            os.unlink(os.path.join(OUT, t))
    return {"file": "exports/vest-moulded-d72.step", "bytes": os.path.getsize(path), "sha256": sha(path),
            "schema": "AP214CD", "units": "mm", "units_mm_in_file": bool(units_mm),
            "header_ok": "ISO-10303-21" in txt[:400], "surfacecurve_mode_set": sc_mode_set,
            "write_ok": bool(ok_t and ok_w), "read_back_ok": str(rd).endswith("IFSelect_RetDone"),
            "solids_read_back": int(solids), "readback_total_faces": int(total_faces),
            "readback_total_volume_mm3": total_volume, "readback_per_solid": rows,
            "named_products_in_file": len(names_in), "names_read_back_in_file": names_in,
            "expected_names": [NAME], "single_named_solid": bool(solids == 1 and names_in == [NAME]),
            "simplify_tolerance_mm": STEP_TOL_MM, "orig_triangles": int(len(m.faces)),
            "step_triangles": int(len(sm.faces)), "orig_genus": orig_genus, "step_genus": step_genus,
            "orig_volume_mm3": round(float(m.volume), 2), "step_volume_mm3": round(float(sm.volume), 2),
            "kept_out_of_git": True, "workspace_only": True,
            "note": "Faceted AP214CD STEP B-rep of the single D72 moulded solid; simplified at 0.30 mm with genus 30 preserved. STL/GLB/3MF carry the exact D72 triangles. Kept workspace-only per instruction; sha256 and size recorded."}


def main():
    t0 = time.time()
    if not os.path.exists(SRC):
        raise SystemExit("D72 STL missing; run build_d72.py first")
    m = trimesh.load(SRC, force="mesh", process=True)
    rep = {"step": "D72", "source_stl": os.path.relpath(SRC, ROOT), "source_sha256": sha(SRC),
           "source_triangles": int(len(m.faces)), "solid_name": NAME, "single_body": True}
    glb = write_glb(m); print("glb", glb["nodes"], glb["geometries"], glb["node_names_match"], glb["bytes"], flush=True)
    tm = write_3mf(m); print("3mf", tm["objects"], tm["build_items"], tm["names_match"], tm["bytes"], flush=True)
    step = write_step(m); print("step", step["bytes"], "solids", step["solids_read_back"], "names", step["named_products_in_file"], "tris", step["step_triangles"], "vol", step["readback_total_volume_mm3"], flush=True)
    rep.update({"glb": glb, "threemf": tm, "step": step, "elapsed_s": round(time.time() - t0, 1)})
    json.dump(rep, open(os.path.join(OUT, "exports-d72.json"), "w"), indent=2)
    print("STEP SHA", step["sha256"], "SIZE", step["bytes"], "workspace_only", step["workspace_only"], flush=True)
    print("exports pass single_solid", bool(glb["single_named_solid"] and tm["single_named_solid"] and step["single_named_solid"]), flush=True)


if __name__ == "__main__":
    main()
