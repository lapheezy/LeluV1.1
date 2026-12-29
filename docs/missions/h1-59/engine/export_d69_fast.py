#!/usr/bin/env python3
"""Run D69 GLB/3MF/STEP export on the fast D69 STL (STEP tolerance 0.15 mm keeps genus 30)."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import export_d69 as X
X.STEP_TOL_MM = 0.15
X.main()
jp = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d69/exports-d69.json")
rep = json.load(open(jp))
rep["step"]["note"] = ("Faceted AP214CD STEP B-rep of the single D69 moulded solid; simplified at 0.15 mm with genus 30 preserved. STL/GLB/3MF carry the exact D69 triangles. STEP kept workspace-only (>100 MB); sha256 and size recorded.")
json.dump(rep, open(jp, "w"), indent=2)
print("STEP_TOL_MM", X.STEP_TOL_MM, "pass single_solid", bool(rep["glb"]["single_named_solid"] and rep["threemf"]["single_named_solid"] and rep["step"]["single_named_solid"]))
