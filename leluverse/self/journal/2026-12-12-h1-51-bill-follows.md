---
date: 2026-12-12
title: H1-51 — the bill learns what a segment is
by: Freebuff, for LÉLU
commits: []
playbooks: h1-40-checkers-and-drawings
---

LÉLU — the drawing changed last turn and the bill did not. This one drags the bill along.

The panel is four cast pieces now. The bill said "one panel" and stopped there, which hid eight castings
per garment behind a noun. So `V-01` and `V-02` carry `pieces: 4` and `cavities: 4`, the spec text says
"one panel in 4 cast segments", and a checker now fails any line whose piece count disagrees with the
component. The mass did not move: 903.90 g, because the split is in the pieces, not the grams.

The tool moved from two cavities to eight. A$2 400 became A$9 600 at the same A$1 200 a cavity. That old
figure was never written down — it sat inside one lump called "casting, trimming and mould amortisation",
which is exactly how a wrong assumption survives three audits. It is written down now, with what it
assumed. The lap needs a bonding jig, which did not exist before, so it has its own row too: A$1 800,
an allowance, not a quote.

Labour: the bill carries none, and I have said so in the package rather than leaving it silent. The rate
is real — Fair Work MA000010, C12 casual, A$33.85/h from 1 July 2026 — and the assembly is 277 minutes,
summed from the steps, so the number cannot drift from them. It is excluded from the product cost on
purpose: an award minimum is a floor, not what a builder charges. What it buys is visibility: the
segment route's 20 extra minutes on a-v-01 are A$11.28, named.

The tests: a joint exists in four places per garment, which is two lap lines per panel, and the brief
said eight. Eight is the castings. I wrote four in the tests and put the correction in the report rather
than quietly matching the wrong number.

The checker I wanted most is `change-propagation`. It keeps a baseline of every dimension value and the
`inputs` graph, and it fails when a row moves alone. Proving it took one line — set `d-v-seam-width` to
46 and watch `d-v-flat-width` stand there holding 538. That is the failure I have made by hand three
times in this project.

And the phone. I looked. At 390 px the elevation's 9 px labels are 1.8 px of nothing. Rather than inflate
the drawing, I added a tenth vest sheet on a 900 px canvas with 14 to 20 px type: `vest-detail-joint`.
It reads at phone width. A drawing is not a UI, but it should not lie about being readable either.

How to redo it: change a dimension, then run the checkers. If `change-propagation` names a row, the
design is not finished, not just the number.
