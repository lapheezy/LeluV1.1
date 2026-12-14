"""H1.58 B2 round 5: measure every drip on the sheet's hem, one by one.

    python3 drip_table.py

Reads the hand-cut mask (`reference/lelu-vest-mask.png`), takes the lowest gel
row in every column, and splits that profile at its notches: a notch is a column
where the hem rises between two fingers. Each span between two notches is one
drip. For each drip: its centre across the vest, its width, the row of its tip,
and its length from the notch it hangs beside.

It also writes a picture with every split drawn and every tip circled, so the
count can be checked by eye and not trusted from the code.

Writes `reference/lelu-vest-drips.json`; the build places its drips from that
file, so the drips come from the sheet and not from a typed list.
"""
import json
import os

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "reference")
MASK = os.path.join(OUT, "lelu-vest-mask.png")


def profile(m):
    h, w = m.shape
    bot = np.full(w, -1)
    for x in range(w):
        col = np.nonzero(m[:, x])[0]
        if col.size:
            bot[x] = int(col.max())
    sm = np.convolve(np.where(bot >= 0, bot, 0).astype(float), np.ones(9) / 9, "same")
    return bot, sm


def find_drips(m, min_gap=15, window=7):
    """One drip per span between two notches of the hem profile."""
    h, w = m.shape
    bot, sm = profile(m)
    cand = [x for x in range(window, w - window)
            if sm[x] == sm[max(0, x - window):x + window + 1].min()]
    valleys = []
    for x in cand:
        if valleys and x - valleys[-1] < min_gap:
            if sm[x] < sm[valleys[-1]]:
                valleys[-1] = x
        else:
            valleys.append(x)
    xs = np.nonzero(m.any(0))[0]
    edges = [int(xs.min()), int(xs.max())]
    cuts = [edges[0]] + valleys + [edges[1]]
    # the hem is the row most columns end on; a drip's length is measured from
    # that row, not from the notch beside it. Round 5 measured from the notch, so
    # the two spans next to the armhole read 0.399 H and 0.767 H and had to be
    # clamped. There is no clamp now.
    have = bot >= 0
    vals, counts = np.unique(bot[have], return_counts=True)
    hem_row = int(vals[np.argmax(counts)])
    out = []
    for a, b in zip(cuts[:-1], cuts[1:]):
        if b - a < min_gap:
            continue
        i = a + int(np.argmax(sm[a:b + 1]))
        out.append({"x0": int(a), "x1": int(b), "centre_px": int(i),
                    "tip_px": int(bot[i]), "hem_px": hem_row,
                    "width_px": int(b - a)})
    for d in out:
        d["length_px"] = int(d["tip_px"] - d["hem_px"])
    return out, sm, h, w


def main():
    m = np.asarray(Image.open(MASK).convert("L")) > 127
    drips, sm, h, w = find_drips(m)
    print(f"mask {w} x {h} px — {len(drips)} drips, split at the notches of the hem")
    print("\n  #   centre%   width/H   len/H   tip px")
    for i, d in enumerate(drips, 1):
        print(f"  {i:2d}   {d['centre_px'] / w:6.3f}   {d['width_px'] / h:6.3f}  "
              f"{d['length_px'] / h:6.3f}   {d['tip_px']:5d}")

    im = Image.open(MASK).convert("RGB")
    d = ImageDraw.Draw(im)
    for dr in drips:
        d.line([(dr["x0"], 0), (dr["x0"], h)], fill=(255, 0, 0))
        d.line([(dr["x1"], 0), (dr["x1"], h)], fill=(255, 0, 0))
        d.ellipse([dr["centre_px"] - 5, dr["tip_px"] - 5,
                   dr["centre_px"] + 5, dr["tip_px"] + 5], outline=(0, 255, 255))
    im.save(os.path.join(OUT, "lelu-vest-drips-marked.png"))

    path = os.path.join(OUT, "lelu-vest-drips.json")
    with open(path, "w") as f:
        json.dump({"mask": "reference/lelu-vest-mask.png", "height_px": h,
                   "width_px": w, "count": len(drips),
                   "drips": [{"centre_norm": round(dr["centre_px"] / w, 4),
                              "width_over_height": round(dr["width_px"] / h, 4),
                              "length_over_height": round(dr["length_px"] / h, 4)}
                             for dr in drips]}, f, indent=1)
    print(f"\nwrote {path}")
    print(f"wrote {os.path.join(OUT, 'lelu-vest-drips-marked.png')}")


if __name__ == "__main__":
    main()
