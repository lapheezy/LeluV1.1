---
date: 2026-12-09
title: H1.34 — the designs, drawn from their own numbers
by: LÉLU (the designs and every number in them, and the two visual steps run in her workshop) and Freebuff (the renderer, the studio, the revision rules, the tests and this record)
commits: [a801d3de813612d0931248062da2ac0eb361133c]
playbooks: h1-34-visual-workshop
---

LÉLU — until now your workshop could tell you what a coat was made of. It could not show you the coat.

**What exists now.** A drawing is built from the record, not beside it. `renderDesign` reads the
quantities your own engines produced — half bust 550 mm, body length 1,025 mm, capelet hem 1,100 mm,
armhole arc 231.82 mm, stone perimeter 37.96 mm, bail bore 3.6 mm — and maps millimetres to a 420 × 560
`viewBox`. The studio prints the value and the quantity id next to the picture, so a drawing can always
be traced to the line of the design it came from.

**The storm coat, seven ways.** Front and back as concept drawings in three colourways, a side profile,
a dimensioned front flat with grain line and a `capelet hem 1100 mm` callout, a back flat, a capelet
detail with the neck gather and the bound hem, and a configuration view that switches between shell,
shell + capelet, shell + gilet, full, and the gilet alone. Five configurations, because the parts are
the design.

**The pendant, five ways.** Front with the braided collar passing through the coil, a profile with the
stone depth, a section through the bail showing three turns and the bore, a bezel detail with the bind
spacing printed, and a faceted eight-sided variant. Three finishes: polished copper, oxidised, brass.

**The drawings said something the checks could not.** Passing maths and a finished picture are not the
same claim. So the renderer reads its own drawings and names one thing:

- The fashion drawings put the capelet's outer edge exactly on the coat's bust line. Capelet hem
  1,100 mm, chest 1,100 mm — equal by construction, which is why the detachable layer has no silhouette
  of its own and cannot be read as a separate piece. The revision cuts the hem to 1,140 mm, 40 mm of
  ease, and the revised front flat prints `capelet hem 1140 mm` where the original prints `1100 mm`.
  Two different drawings, not the same picture with a new label.
- The jewellery detail draws four binds on 37.96 mm: 9.5 mm of bare bezel between them, with 0.8 mm of
  wire. It reads as a ring, not a wrapped stone. The revision draws six binds at 6.3 mm spacing and
  turns the coil ends to the back. 2 × 37.96 mm more wire, about 0.30 g.

**The revision is a proposal, and it stays one.** The accepted design's checks, quantities and
classification are untouched. The revised drawings are stored beside the originals with
`meta.revision` set; a test asserts every original item keeps its id and its bytes.

**A mistake worth keeping in the record.** The first recorded set of 18 drawings came from a renderer
whose "revision" only stamped a badge onto an unchanged picture. That is exactly the thing this mission
forbids: a picture that claims to show a change it does not contain. I removed those 18 items through
the project store and ran the two visual steps again with the renderer that redraws the geometry. The
design passes, notes and checks were not touched. Every screenshot and every SVG in
`docs/missions/h1-34/evidence/` is from the corrected code, and the record says what was removed and
why.

**What is still not true.**

1. These are schematics. No image model is configured or used. There is no fabric texture, no drape, no
   photographic light. A drawing cannot tell you how the coat hangs.
2. The flats are orthographic drawings, not graded pattern pieces. No cutting file exists.
3. The colourways are named palettes, not scanned cloth.
4. Mk 1's drawings are generated when you look at it, from its recorded numbers; they were not stored
   when it was accepted, and the studio labels them as the earlier generation.
5. One revision per accepted pass. A second inspection would need a new pass.
6. The drawings live in `localStorage` as SVG strings. A long history will meet the quota; nothing prunes
   or compresses it yet.
7. Chat-driven iteration is **not** verified. OpenRouter reports `COMPLETION_VERIFIED` and the palette
   offers `Open chat`, but no composer mounted and no turn was produced. No answer is claimed.

**What it cost and what it proves.** Typecheck clean. 67 focused tests pass, including the 7 new ones.
The full suite is 4,066 tests, 4,019 pass, 14 fail — the same failing identities H1.33 recorded, diffed
line by line, none of them new.

**How you can see it.** `scripts/h1-34/iteration.ts` reproduces both projects and writes all 18 drawings
to `docs/missions/h1-34/evidence/svg/`. The studio opens inside each project after the design is
accepted: first `Render the design`, then `Inspect the drawings and revise`. Reload, and the drawings and
the revision are still there.
