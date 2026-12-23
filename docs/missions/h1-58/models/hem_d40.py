import json
import os

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
SRC = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d32/mask-C.npy")
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d40")
os.makedirs(OUT, exist_ok=True)
C = np.load(SRC).copy()
NU, NZ = C.shape


def row_info(arr, z):
    u = np.where(arr[:, z] > 0)[0]
    if len(u) == 0:
        return {"z": z, "covered_cells": 0, "min_u": None, "max_u": None, "half_width_mm": 0.0}
    return {"z": z, "covered_cells": int(len(u)), "min_u": int(u.min()), "max_u": int(u.max()),
            "half_width_mm": round(float((u.max() - u.min()) / 2.0), 2)}


before = [row_info(C, z) for z in range(0, 41, 2)]
# Flat full-width hem: z=0..30 uses the row at z=30.
row30 = C[:, 30].copy()
for z in range(0, 31):
    C[:, z] = row30
after = [row_info(C, z) for z in range(0, 41, 2)]
np.save(os.path.join(OUT, "mask-C.npy"), C)
Image.fromarray((C * 255).astype(np.uint8)).save(os.path.join(OUT, "mask-d40.png"))
report = {"shape": [NU, NZ], "row_profile_before": before, "row_profile_after": after}
with open(os.path.join(OUT, "hem-d40.json"), "w") as fh:
    json.dump(report, fh, indent=2)
print("BEFORE")
for r in before:
    print(r)
print("AFTER")
for r in after:
    print(r)
