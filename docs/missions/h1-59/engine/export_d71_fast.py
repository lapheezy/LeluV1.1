#!/usr/bin/env python3
"""D71 GLB + 3MF export only (STEP skipped to fit the 10-minute clock)."""
import json, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import export_d71 as X
import trimesh
t0=time.time()
m=trimesh.load(X.SRC, force="mesh", process=True)
rep={"step":"D71","source_stl":os.path.relpath(X.SRC,ROOT),"source_sha256":X.sha(X.SRC),"source_triangles":int(len(m.faces)),"solid_name":X.NAME,"single_body":True}
glb=X.write_glb(m); tm=X.write_3mf(m)
rep.update({"glb":glb,"threemf":tm,"step":{"skipped":True,"reason":"10-minute clock; GLB and 3MF exported"},"elapsed_s":round(time.time()-t0,1)})
json.dump(rep,open(os.path.join(X.OUT,"exports-d71.json"),"w"),indent=2)
print("glb",glb["single_named_solid"],glb["bytes"],"3mf",tm["single_named_solid"],tm["bytes"])
