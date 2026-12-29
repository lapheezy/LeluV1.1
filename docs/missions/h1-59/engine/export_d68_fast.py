#!/usr/bin/env python3
"""Run D68 GLB/3MF/STEP export on the fast incremental STL.

Uses the accepted export path read-only from h1-58/models, with STEP simplify
tolerance 0.15 mm (0.30 mm changed genus 30 -> 27 on the incremental mesh;
0.15 mm keeps genus 30).
"""
from __future__ import annotations
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "docs/missions/h1-58/models"))
import export_d68 as X

X.STEP_TOL_MM = 0.15
X.main()
jp = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d68/exports-d68.json")
rep = json.load(open(jp))
rep["step"]["note"] = ("Faceted AP214CD STEP B-rep of the single D68 moulded solid; simplified at "
                       "0.15 mm with genus 30 preserved (0.30 mm changed genus 30 -> 27 on the "
                       "incremental mesh). STL/GLB/3MF carry the exact D68 triangles. Kept "
                       "workspace-only per instruction; sha256 and size recorded.")
json.dump(rep, open(jp, "w"), indent=2)
print("STEP_TOL_MM", X.STEP_TOL_MM, "pass single_solid", bool(rep["glb"]["single_named_solid"] and rep["threemf"]["single_named_solid"] and rep["step"]["single_named_solid"]))
