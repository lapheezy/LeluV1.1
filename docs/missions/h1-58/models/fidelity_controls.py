"""H1.58 phase B: prove the harness can fail.

Four comparisons at one rig (front, 1200 x 1500, ss 2, the phase A baseline
camera, product only, no display form):

  self       the new vest against its own render              must PASS
  old        the 594ea37f vest against the new one            must FAIL
  mirrored   the new vest mirrored in Z against the new one    must FAIL
  scaled     the new vest at 1.2 x about its centre           must FAIL

If a control passes, the harness is wrong and the run exits non-zero. No
reference image exists, so this proves the harness discriminates; it does not
score fidelity to the product.

  python3 fidelity_controls.py
"""

import os
import sys

import numpy as np

import build_vest
import fidelity
from lelu_render import Camera, Mesh, render, save_png

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, "..", "views"))
W, H = 1200, 1500
CAM = Camera(np.array([0.0, 168.0 + 1085.0 * 0.0, 8.0 + 1085.0]),
             np.array([0.0, 168.0, 8.0]), fov=30.0)


def transformed(mesh, fn):
    """A copy with every vertex and normal passed through `fn`."""
    out = Mesh()
    for (name, v0, vc, t0, tc) in mesh.parts:
        V = fn(mesh.v[v0:v0 + vc])
        N = fn(mesh.n[v0:v0 + vc])
        N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
        out.add_raw(name, V, N, mesh.t[t0:t0 + tc] - v0, mesh.m[t0:t0 + tc])
    return out.build()


def main():
    n = fidelity.header()
    print("\nbuilding the new vest (product only)")
    mesh = build_vest.build().build()
    cases = []

    path = os.path.join(OUT, "phaseb-silhouette-new.png")
    save_png(render(mesh, CAM, W, H, ss=2, label="silhouette new"), path)
    new = fidelity.mask(path)

    path = os.path.join(OUT, "phaseb-silhouette-mirror.png")
    mirror = transformed(mesh, lambda V: V * np.array([1.0, 1.0, -1.0]))
    save_png(render(mirror, CAM, W, H, ss=2, label="silhouette mirror"), path)
    mir = fidelity.mask(path)

    path = os.path.join(OUT, "phaseb-silhouette-scaled.png")
    lo, hi = mesh.v.min(0), mesh.v.max(0)
    c = (lo + hi) * 0.5
    big = transformed(mesh, lambda V: c + 1.2 * (V - c))
    save_png(render(big, CAM, W, H, ss=2, label="silhouette scaled"), path)
    scl = fidelity.mask(path)

    old_path = os.path.join(OUT, "baseline-vest-01-front.png")
    old = fidelity.mask(old_path) if os.path.exists(old_path) else None

    cases.append(("self (new vs new)", new, new, "pass"))
    if old is not None:
        cases.append(("old 594ea37f vs new", new, old, "fail"))
    cases.append(("mirrored model", new, mir, "fail"))
    cases.append(("scaled 1.2x", new, scl, "fail"))

    bad = 0
    for name, ref, mod, expect in cases:
        _, m, agree = fidelity.report(name, ref, mod, expect)
        if not agree:
            bad += 1
    print(f"\ncontrols run: {len(cases)}, disagreements: {bad}, reference files: {n}")
    if bad:
        print("HARNESS FAILS ITS OWN CONTROLS")
        return 1
    print("harness rejects every control it was given")
    return 0


if __name__ == "__main__":
    sys.exit(main())
