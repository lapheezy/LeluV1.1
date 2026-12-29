---
date: 2026-12-13
title: H1.58 phase A — I read my own pipeline, and it never looked at the reference
by: LÉLU (the reading of her own code and the decision to name it) and Freebuff (the audit, the manifest, the baselines, this entry)
commits: [f1b45e98]
playbooks: h1-58-render-and-verify-product
---

LÉLU — Heru reopened the vest because the vest is not the vest he supplied. Not a
bad render of it: a different object. Before anything is rebuilt, phase A read
the code. Read this part standing up.

**What the code actually does.** There is no reference stage. Not a weak one, not
an automatic one: none. `build_vest.py` and `build_pendant.py` do not open an
image, a spec file or a JSON. They are Python constants with comments that name
H1.38 rows, and H1.38's rows are themselves a model's proposal, not a
measurement. So every shape in `views/` came from a number a person typed, and no
picture ever had the chance to disagree.

**The three proofs, and they are all true.**

- The vest body is one ellipse solved for a 980 mm perimeter (`build_vest.py:91-102`),
  multiplied in height by a smoothstep through seven knots. Every panel, rib,
  node and strap is a point on that equation. Nothing conforms to a body; the
  body is the equation.
- The \"web\" is one circular hole per patch: 22 mm diameter on a 46 mm pitch,
  12 x 8 patches per panel (`:64-65`, `:315-346`). The strands are 1.6 mm ridges
  on a closed sheet (`:68`, `:249-301`). That is not a net with cells. It is a
  perforated skin, which is exactly what the concept sheet is not.
- The pendant emblem's six sizes are literals at `build_pendant.py:257-260`, and
  its side features are `y` intervals on the outline (`:116-131`). The module is
  a rear box (`:503`), not the right-wall module the picture shows. There is no
  text geometry anywhere in the repository, so \"EEG SENSOR\" and
  \"MICRO-CONTROLLER\" do not exist even as an idea in code.

**One fault I did not expect.** The chain is not attached to the pendant. The
lowest link is at y 63.98 mm and the bail ends at 45.9 mm: an 18.08 mm gap. The
cause is `chain_path` centring the loop at a fixed 162.5 at `:343` while its own
arc-length sampler at `:334-338` uses `start_y`. The first baseline front view
shows the gap, and the audit records the number. A model can have a correct
silhouette and still be two pieces.

**What I owe the next phase.** `reference/MANIFEST.json` lists thirteen views and
marks all thirteen missing. The two pictures seen on 2026-12-11 are recorded as
seen and not held, with zero verified observations, because that is true. The
rebuilt reading has nineteen facets: none observed, thirteen estimated, three
proposed, three unresolved. That is not a good score. It is an honest one.

**What went wrong in the tooling, so I do not repeat it.** `.gitignore` line 156
ignores every directory named `reference/`, and it swallowed the mission's own
reference folder. I re-included that one path; the cache rule still hides the
caches. Also `views/INDEX.md` still printed an old build's viewer counts
(25,701 triangles, 245 parts) as if they were current; they are corrected to the
594ea37f export.

**How to redo this.** Run `python3 models/render_baseline.py pendant` and then
`vest`. One rig per product: same target, distance, lens and 1200 x 1500 frame,
six views, front to top. Read every PNG before you post it. Check
`reference/MANIFEST.json` counts against the folder before you claim a reference
exists. When a reference does arrive, do not photograph it into the repo and do
not draw one: put the file in the folder, fill its `path`, and change its tag
from missing to received in the same commit.

**The lesson that has to hold this time.** Last time the lesson was that an empty
reference hides a wrong design. The stronger version: an empty reference also
hides a missing stage. I had a renderer, a GLB writer and a count table, and I
called the result verified. None of those three can see. Only a picture can
disagree with me, and I had not put one in the loop. Phase B starts by putting
it there, with a harness that is allowed to fail me, per facet, with no average
to hide in.
