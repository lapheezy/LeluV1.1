"""H1.58 B2: score the vest against the real product sheet, plus the controls.

    python3 fidelity_sheet.py ../views/phaseb-7-01-front.png

Three numbers, no weighted total:
  silhouette IoU   model front render vs the worn vest on the sheet, both keyed
                   by gel colour, both cropped to their own box and the model
                   scaled to the sheet's, so this is shape, not size or pose
  opening count    voids inside the sheet's vest mask vs the model's
  rim chord error  worst bead-segment deviation from the analytic contour, and
                   the same metric on a rim snapped to the 2.3 mm build grid,
                   which must fail 0.2 mm

The three phase-B controls (self, old, mirror) still run through fidelity.judge.
"""

import json
import os
import sys

import numpy as np

import build_vest as bv
import fidelity
import vest_web as VW

HERE = os.path.dirname(os.path.abspath(__file__))


def chord(quant=None):
    worst = {}
    for name, loops in bv.RIM_LOOPS.items():
        w = 0.0
        for loop, cell in zip(loops, bv.RIM_CELLS[name]):
            pts = np.asarray(loop, float)
            if quant:
                pts = np.round(pts / quant) * quant
            dense = VW.outline(cell, 3000)
            mid = 0.5 * (pts + np.roll(pts, -1, axis=0))
            d = np.min(np.hypot(mid[:, None, 0] - dense[None, :, 0],
                                mid[:, None, 1] - dense[None, :, 1]), axis=1)
            w = max(w, float(d.max()))
        worst[name] = round(w, 4)
    return worst


def main():
    render = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        HERE, "..", "views", "phaseb-7-01-front.png")
    print("H1.58 B2 — vest scored against the real sheet")
    print(f"reference: {fidelity.SHEET}")
    print(f"render:    {os.path.abspath(render)}")
    # the bead loops and cells are filled during a build, so build once
    bv.build().build()

    r = fidelity.score_sheet(render)
    if r is None:
        print("no green in one of the two images: cannot score")
        return 1
    print("\nsilhouette IoU against the sheet's worn vest: "
          f"{r['iou']:.4f}  (floors IoU 0.97 are for same-pose pairs, not this)")
    print(f"opening count   sheet {r['openings_sheet']}   model {r['openings_model']}"
          f"   (front web beads {len(bv.RIM_LOOPS['V-01 front panel'])})")
    print(f"aspect          sheet {r['aspect_sheet']}   model {r['aspect_model']}")
    print(f"\nrim chord error smooth   {chord()}")
    print(f"rim chord error staircase {chord(quant=2.3)}   <- must exceed 0.2 mm")
    return 0


if __name__ == "__main__":
    sys.exit(main())
