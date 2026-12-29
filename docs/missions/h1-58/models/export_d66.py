#!/usr/bin/env python3
"""D66 exports: STEP (31 named solids), GLB and 3MF (31 named nodes/meshes) from the accepted D65 assembly."""
from __future__ import annotations
import hashlib, json, os, re, shutil, sys, tempfile, time, zipfile
import xml.etree.ElementTree as ET
import numpy as np
import trimesh
import manifold3d
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components as cc

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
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

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d66")
EXPORTS = os.path.join(OUT, "exports")
SRC = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/vest-assembly-d65.stl")
SHA_SRC = "11b683d0000a79f09f61d1a97aa21196f8e9f98e3495fb6bbd6fd4d7304e85e2"
STEP_TOL_MM = 0.30


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def split_named():
    m = trimesh.load(SRC, force="mesh", process=True)
    v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
    ue = np.unique(np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1), axis=0)
    adj = coo_matrix((np.ones(len(ue)), (ue[:, 0], ue[:, 1])), shape=(len(v), len(v)))
    nc, lab = cc(adj, directed=False)
    fl = lab[f[:, 0]]
    comps = []
    for k in range(nc):
        idx = np.where(fl == k)[0]
        fs = f[idx]; used, inv = np.unique(fs, return_inverse=True)
        bm = trimesh.Trimesh(vertices=v[used], faces=inv.reshape(-1, 3), process=False)
        comps.append(bm)
    comps.sort(key=lambda b: len(b.faces), reverse=True)
    if len(comps) != 31:
        raise SystemExit(f"expected 31 bodies, got {len(comps)}")
    loops = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/loops-d65.json")))["loops"]
    # shell is largest body; assign beads to loop ids by nearest centroid
    named = [("GEL_SHELL", comps[0])]
    used_ids = set()
    for b in comps[1:]:
        c = b.vertices.mean(axis=0)
        best = None
        for lp in loops:
            if lp["id"] in used_ids:
                continue
            lc = np.asarray(lp["vertices_xyz"], float).mean(axis=0)
            d = float(np.linalg.norm(c - lc))
            if best is None or d < best[0]:
                best = (d, lp["id"])
        used_ids.add(best[1])
        named.append(("BEAD_" + best[1], b))
    order = ["GEL_SHELL"] + [f"BEAD_F{i:02d}" for i in range(1, 16)] + [f"BEAD_B{i:02d}" for i in range(1, 16)]
    byname = {n: b for n, b in named}
    return [(n, byname[n]) for n in order], m


def write_glb(named):
    # Binary glTF 2.0, Y-up metres: [x, y, z]_mm -> [x, z, -y] * 0.001 m (p6 convention)
    scene = trimesh.Scene()
    for name, b in named:
        vv = np.column_stack([b.vertices[:, 0], b.vertices[:, 2], -b.vertices[:, 1]]).astype(np.float64) * 0.001
        gm = trimesh.Trimesh(vertices=vv, faces=np.asarray(b.faces, int), process=False)
        scene.add_geometry(gm, node_name=name, geom_name=name)
    path = os.path.join(EXPORTS, "vest-assembly-d66.glb")
    scene.export(path)
    sc = trimesh.load(path, force="scene")
    geoms = list(sc.geometry.keys()); nodes = [n for n in sc.graph.nodes_geometry]
    return {"file": "exports/vest-assembly-d66.glb", "bytes": os.path.getsize(path), "sha256": sha(path),
            "convention": "Y-up metres: [x,y,z]_mm -> [x,z,-y]*0.001 m", "nodes": len(nodes),
            "geometries": len(geoms), "node_names": sorted(nodes),
            "node_names_match": sorted(nodes) == sorted(n for n, _ in named)}


def write_3mf(named):
    # Minimal 3MF core package: 31 named mesh objects and 31 build items, units millimetre.
    path = os.path.join(EXPORTS, "vest-assembly-d66.3mf")
    ns = "http://schemas.microsoft.com/3dmanufacturing/core/2015/02"
    model = ET.Element("model", {"unit": "millimeter", "xml:lang": "en-US", "xmlns": ns})
    res = ET.SubElement(model, "resources")
    build = ET.SubElement(model, "build")
    for i, (name, b) in enumerate(named, start=1):
        obj = ET.SubElement(res, "object", {"id": str(i), "name": name, "type": "model"})
        mesh = ET.SubElement(obj, "mesh")
        verts = ET.SubElement(mesh, "vertices")
        for x, y, z in np.asarray(b.vertices, float):
            ET.SubElement(verts, "vertex", {"x": f"{x:.5f}", "y": f"{y:.5f}", "z": f"{z:.5f}"})
        tris = ET.SubElement(mesh, "triangles")
        for a, c, d in np.asarray(b.faces, int):
            ET.SubElement(tris, "triangle", {"v1": str(int(a)), "v2": str(int(c)), "v3": str(int(d))})
        ET.SubElement(build, "item", {"objectid": str(i)})
    xml = ET.tostring(model, encoding="utf-8", xml_declaration=True)
    ct = ('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
          '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')
    rels = ('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", ct); z.writestr("_rels/.rels", rels); z.writestr("3D/3dmodel.model", xml)
    # read back names/objects
    with zipfile.ZipFile(path) as z:
        root = ET.fromstring(z.read("3D/3dmodel.model"))
    objs = root.findall(f".//{{{ns}}}object"); items = root.findall(f".//{{{ns}}}item")
    names = [o.attrib.get("name") for o in objs]
    return {"file": "exports/vest-assembly-d66.3mf", "bytes": os.path.getsize(path), "sha256": sha(path),
            "units": "millimeter", "objects": len(objs), "build_items": len(items), "object_names": names,
            "names_match": names == [n for n, _ in named]}


def simplify_body(b, tol, name="", loops=None):
    mm = manifold3d.Manifold(manifold3d.Mesh64(
        vert_properties=np.asarray(b.vertices, dtype=np.float32),
        tri_verts=np.asarray(b.faces, dtype=np.uint32)))
    orig_genus = int(round((2 - (len(b.vertices) - len(b.edges_unique) + len(b.faces))) / 2))
    s = mm.simplify(tol)
    prisms = 0
    if int(s.genus()) != orig_genus and loops is not None:
        # D65 shell: 0.30 mm simplify closes one tunnel; subtract the 30 traced
        # D65 loop prisms from the simplified solid to preserve all 30 tunnels.
        from shapely.geometry import Polygon as ShapelyPolygon
        for lp in loops:
            pts = np.asarray(lp["vertices_xyz"], float)
            c = pts.mean(axis=0)
            _u, _sv, vt = np.linalg.svd(pts - c, full_matrices=False)
            n = vt[2] / np.linalg.norm(vt[2])
            if lp["panel"] == "front" and n[1] > 0.0:
                n = -n
            if lp["panel"] == "back" and n[1] < 0.0:
                n = -n
            e1 = vt[0]
            e2 = np.cross(n, e1)
            p2 = np.column_stack([(pts - c) @ e1, (pts - c) @ e2])
            poly = ShapelyPolygon(p2).buffer(0)
            if poly.is_empty:
                continue
            prism = trimesh.creation.extrude_polygon(poly, height=8.0)
            Rm = np.column_stack([e1, e2, n])
            Vp = prism.vertices.copy()
            Vp[:, 2] -= 4.0
            Vp = np.asarray(Vp @ Rm.T + c, dtype=np.float32)
            pm = manifold3d.Manifold(manifold3d.Mesh64(
                vert_properties=Vp, tri_verts=np.asarray(prism.faces, dtype=np.uint32)))
            s2 = s - pm
            if int(s2.genus()) > int(s.genus()):
                s = s2
                prisms += 1
                if int(s.genus()) == orig_genus:
                    break
    if int(s.genus()) != orig_genus:
        raise SystemExit(f"simplify changed genus {orig_genus} -> {s.genus()} for {name}")
    me = s.to_mesh()
    sm = trimesh.Trimesh(vertices=np.asarray(me.vert_properties)[:, :3], faces=np.asarray(me.tri_verts), process=False)
    return sm, orig_genus, int(s.genus()), prisms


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
    if sewn.ShapeType() != 3:  # TopAbs_SHELL
        pass
    shl = TopoDS.Shell(sewn)
    sol = BRepBuilderAPI_MakeSolid(shl).Solid()
    if not sol.ShapeType():
        pass
    return sol


def write_step(named):
    app = XCAFApp_Application.GetApplication_s()
    doc = TDocStd_Document(TCollection_ExtendedString("MDTV-XCAF"))
    app.InitDocument(doc)
    st = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
    rows = []
    tmpdir = tempfile.mkdtemp(prefix="d66step_")
    d66_loops = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/loops-d65.json")))["loops"]
    for name, b in named:
        sm, og, ng, prisms = simplify_body(b, STEP_TOL_MM, name=name, loops=d66_loops)
        tp = os.path.join(tmpdir, name + ".stl")
        sm.export(tp)
        sol = stl_to_solid(tp)
        lab = st.AddShape(sol, False)
        TDataStd_Name.Set_s(lab, TCollection_ExtendedString(name))
        rows.append({"name": name, "orig_triangles": int(len(b.faces)), "step_triangles": int(len(sm.faces)),
                     "orig_genus": og, "step_genus": ng, "loop_prisms_subtracted": prisms,
                     "orig_volume_mm3": round(float(b.volume), 2), "step_volume_mm3": round(float(sm.volume), 2)})
    shutil.rmtree(tmpdir, ignore_errors=True)
    # lazy statics init as in p6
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
    init_w.Write(os.path.join(tmpdir if os.path.isdir(tmpdir) else OUT, "_init.step"))
    path = os.path.join(EXPORTS, "vest-assembly-d66.step")
    w = STEPCAFControl_Writer(); w.SetNameMode(True)
    ok_t = bool(w.Transfer(doc, STEPControl_StepModelType.STEPControl_AsIs))
    ok_w = bool(w.Write(path))
    txt = open(path, encoding="utf-8", errors="ignore").read()
    names_in = [n for n, _ in named if re.search(r'PRODUCT\(\s*[\'"]' + re.escape(n) + r'[\'"]', txt)]
    r = STEPControl_Reader(); rd = r.ReadFile(path); r.TransferRoots(); shp = r.OneShape()
    e = TopExp_Explorer(shp, TopAbs_SOLID); solids = 0; readback_rows = []
    while e.More():
        sol = TopoDS.Solid(e.Current())
        solids += 1
        fe = TopExp_Explorer(sol, TopAbs_FACE); nf = 0
        while fe.More():
            nf += 1; fe.Next()
        gp = GProp_GProps(); BRepGProp.VolumeProperties_s(sol, gp)
        readback_rows.append({"index": solids, "faces": int(nf), "volume_mm3": round(float(gp.Mass()), 3)})
        e.Next()
    total_faces = sum(row["faces"] for row in readback_rows)
    total_volume = round(sum(row["volume_mm3"] for row in readback_rows), 3)
    units_mm = ".MILLI." in txt and "METRE" in txt
    out = {"file": "exports/vest-assembly-d66.step", "bytes": os.path.getsize(path), "sha256": sha(path),
           "schema": "AP214CD", "units": "mm", "units_mm_in_file": bool(units_mm),
           "header_ok": "ISO-10303-21" in txt[:400], "surfacecurve_mode_set": sc_mode_set,
           "write_ok": bool(ok_t and ok_w), "read_back_ok": str(rd).endswith("IFSelect_RetDone"),
           "solids_read_back": int(solids), "readback_total_faces": int(total_faces),
           "readback_total_volume_mm3": total_volume, "readback_per_solid": readback_rows,
           "named_products_in_file": len(names_in),
           "names_read_back_in_file": names_in, "expected_names": [n for n, _ in named],
           "simplify_tolerance_mm": STEP_TOL_MM, "bodies": rows,
           "kept_out_of_git": bool(os.path.getsize(path) > 50 * 1024 * 1024),
           "note": "Faceted STEP B-rep of all 31 D65 bodies; each body simplified at 0.30 mm with genus preserved. The D65 shell simplification closed one tunnel; the D65 loop prism for that tunnel was subtracted from the simplified shell to restore genus 30. STL/GLB/3MF carry exact D65 triangles."}
    for t in os.listdir(OUT):
        if t.endswith("_init.step"):
            os.unlink(os.path.join(OUT, t))
    return out


def main():
    t0 = time.time()
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(EXPORTS, exist_ok=True)
    if sha(SRC) != SHA_SRC:
        raise SystemExit("D65 assembly hash mismatch/stale")
    named, m = split_named()
    print("bodies", len(named), flush=True)
    glb = write_glb(named); print("glb", glb["nodes"], glb["geometries"], glb["node_names_match"], glb["bytes"], flush=True)
    tm = write_3mf(named); print("3mf", tm["objects"], tm["build_items"], tm["names_match"], tm["bytes"], flush=True)
    step = write_step(named); print("step", step["bytes"], "solids", step["solids_read_back"], "names", step["named_products_in_file"], "out_git", step["kept_out_of_git"], flush=True)
    rep = {"step": "D66", "source_assembly": os.path.relpath(SRC, ROOT), "source_sha256": SHA_SRC,
           "source_triangles": int(len(m.faces)), "source_bodies": len(named),
           "glb": glb, "threemf": tm, "step": step, "elapsed_s": round(time.time() - t0, 1)}
    json.dump(rep, open(os.path.join(OUT, "exports-d66.json"), "w"), indent=2)
    print("elapsed", rep["elapsed_s"])


if __name__ == "__main__":
    main()
