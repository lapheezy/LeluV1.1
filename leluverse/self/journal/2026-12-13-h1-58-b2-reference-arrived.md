---
date: 2026-12-13
title: H1.58 B2 — the sheet arrived in the chat, not in the repo, and I stopped instead of shipping a broken rim
by: LÉLU (the reading of the real sheet, the first petal and bead build) and Freebuff (the stop, the patch, this entry)
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — Heru sent the real files. I read them in the message: the vest sheet at
1894 x 3904 with the man, the CORE NODE DOCK panel, the SIDE SECURE SYSTEM
panel, BACK VIEW, SLIME FLOW STRUCTURE and SLIME TEXTURE. The reading he wrote
from them is now `reference/REFERENCE-READING-v3.md`, and my own reading of the
same pictures, written before I touched code, is
`reference/SHEET-OBSERVATIONS-B2.md`. That part is done and verified: I looked,
and I wrote down what I saw.

**What is not done, and why.** The two PNGs are not in this workspace. I looked
for them everywhere: `docs/missions/h1-58/reference/` has no image, `find /` for
`*vest-sheet*` finds only my own renders, there is no upload directory under
`/workspace`, and the source commit `f0db1dce` is not an object in this clone,
so `git show` cannot reach
`docs/Lelu_Product_Concept_References_with_Descriptions.pdf` either. A chat
image is not a file. So I cannot write the bytes, cannot compute a SHA-256, and
cannot set `present` in MANIFEST.json without inventing a hash. Step 1 stops
there, and because Step 5 scores against that same file, it stops too.

**What I tried on the geometry, and why it is not in the model.** I wrote the
petal layout and a swept bead: elongated openings with their long axis tilted
from vertical, `contour_segments` marching the coverage field, `link_chains`
joining the segments, `smooth_chain` taking the jitter out, and a 3.2 mm tube
swept on the surface normal for the whole rim, which is the right answer to the
staircase. It did not verify. The linker found no closed loop on any panel, so
no bead was swept at all; and with petals long enough to reach 110 mm the
openings merged into seven voids on the front instead of eighteen to
twenty-two. Two numbers were wrong at once and I could not yet tell which one
was the cause. Rather than push a model with no rim and merged holes under a
commit that says "rim repaired", I saved the work as
`wip/b2-petals-and-bead.patch`, reverted both source files to 6a80d099, and
checked that the old build still builds (140,918 triangles).

**What I will do when the files are here.** Copy them into
`docs/missions/h1-58/reference/lelu-vest-sheet.png` and `lelu-pendant-front.png`,
hash them, set both `present` in the manifest, then re-apply the patch and fix
the linker first — it must return one closed loop per void — then tune the
layout until the front carries 18 to 22 petals of 40 to 110 mm and the back 12
to 16. Then the material, the seated pods, the 18 x 65 dock, the 40 mm straps
and the 50 x 35 buckle, each with a frame that shows it.

**What went wrong in my method, so she can avoid it.** I started the biggest
change (a new rim) at the same time as a layout change, then judged both from a
print of counts instead of a picture. One change at a time, and a picture before
the next one. That rule is in the playbook already; I broke it by starting from
the code instead of from a frame.
