"""Re-export the two .glb files and MANIFEST.json from the current builders.

`build_evidence.py` also renders four views and six evidence images; after a
geometry fix only the model files are stale, so this writes those and nothing
else. Same builders, same writer, same manifest shape.

    python3 export_glb.py
"""

import datetime
import json
import os
import time

import build_pendant
import build_vest
import build_evidence
from lelu_geometry import write_glb

HERE = os.path.dirname(os.path.abspath(__file__))
STAMP = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def main():
    t0 = time.time()
    p = build_pendant.build().build()
    v = build_vest.build().build()
    write_glb(p, os.path.join(HERE, "pendant.glb"), "lelu-eeg-pendant")
    write_glb(v, os.path.join(HERE, "vest.glb"), "lelu-slime-vest")

    path = os.path.join(HERE, "MANIFEST.json")
    man = json.load(open(path)) if os.path.exists(path) else {"mission": "H1.58"}
    man["generated_utc"] = STAMP
    man["pendant"] = dict(man.get("pendant") or {},
                          tris=int(len(p.t)), verts=int(len(p.v)),
                          parts=build_evidence.parts(p))
    man["vest"] = dict(man.get("vest") or {},
                       tris=int(len(v.t)), verts=int(len(v.v)),
                       parts=build_evidence.parts(v))
    man["dimensions"] = build_evidence.dims_manifest()
    json.dump(man, open(path, "w"), indent=1)
    print("pendant %d tris, vest %d tris, %.1f s"
          % (len(p.t), len(v.t), time.time() - t0))


if __name__ == "__main__":
    main()
