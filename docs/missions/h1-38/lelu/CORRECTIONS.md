# Corrections to LÉLU's reproduction (H1.39, 2026-12-12)

Her nine stage files are her own words. Three claims in them were wrong, and a wrong claim left
in place becomes the package's claim the next time someone reads it. So the rows are corrected in
place and marked, and the original wording is kept here so the record shows what she wrote.

The `.png` frames in `../evidence/screens/` were rendered from the run log before these
corrections. They still show the original text, and the evidence index says so.

## 1. P27 — three sensor pads labelled `observed`

**She wrote** (`02-pendant-dimensions.md`, merged copy in `LELU-REPRODUCTION.md`):

> | P27 | sensor pad count (left wall, engraved "EEG SENSOR") | 3 | – | 0 | observed: brief describes a
> raised pad (singular) but EEG requires minimum 3 contacts | visual inspection + datasheet |

The basis cell contradicts itself: it says the brief describes one pad, then counts three, then
calls the count observed. The third pad exists because an EEG device needs three contacts. That is
a proposal, and a proposal in an `observed` row is the exact error the four labels exist to stop.

**Corrected to** one observed pad (P27, 1 count) and a separate proposed row (P27a, now 5 contacts:
one on the wall pad, four on the back plate). The package needs five because two differential pairs
need four and the bias path needs a fifth. The first correction said four; the package's contact
count is the authority, so the row was aligned to it on 2026-12-12.

**Now enforced in code:** `observedContradiction()` in `src/core/projects/flagship/Specification.ts`
rejects an `observed` row whose note says the quantity was required, proposed, inferred or assumed.
`tests/h1-39-repairs.test.ts` feeds it her original basis text and asserts it is rejected.

## 2. The chain gauge

**She wrote** (`01-pendant-read.md`, `02-pendant-dimensions.md`, `09-verdict.md`):

> Chain: large oval links, heavy wire. Link wire diameter ~1:13 of pendant width (observed ratio from
> description). If pendant width is ~40 mm (description), wire ~3 mm...

> | P23 | chain link wire diameter | 3.2 | mm | ±0.1 | proposed: brief reads ~3 mm or more...

> L1. EEG pendant: chain link wire ≥ 3 mm — *observed*

The 1:13 ratio is not in the brief and cannot be read from a picture with no scale. It was
invented, then labelled observed, then turned into a millimetre value.

**Corrected to** P23 = `requires-measurement` with no value; P24 marked conditional on P23; the
claims table entry now reads `unsupported`; the verdict entry now reads `unsupported` with the
arithmetic that makes the claim expensive. Working shown in `../evidence/chain-derivation.md`.

## 3. Two points she was right about, and this record was wrong about

Checked 2026-12-12 against what was actually done, not against what was said.

**She grew the link; I said she did not.** `evidence/chain-derivation.md` claimed her 3.2 mm wire
with a 12 mm inner length was a contradiction because the link had to grow with the wire. It has
grown: 12 mm inner plus two wire diameters is an 18.4 mm outer link, and 3 × 3.2 = 9.6 mm is the
minimum, so her link is legal. The sentence is corrected. Her gauge is still unmeasured and still
forces an 18.4 mm link, which is the real objection, not geometry that works.

**She called the jumper ring the weak link, and the package had not acted on it.** A 1.2 mm copper
ring is as strong as the chain wire, but a soft-soldered lap of about 0.5 mm² carries roughly 20 N
at 40 MPa against a 59 N working load. The seam, not the wire, is the failure. PN-21 now specifies
a silver-brazed seam and `t-ringseam` pulls it to 100 N. Credit to her: this was her finding first.

## 4. Her chain-mass repair, and how it was checked

She was given one repair she had not done: turn her own P23–P26 rows into a chain mass, name the
table row, and write a runnable test. Her answer is in `10-chain-mass-repair.md`, saved verbatim.

| Check | Result |
|---|---|
| Reproduced the defect | Yes: a gauge and a length with no mass behind them |
| Arithmetic | 117.2 g recomputed independently from her own four numbers; her 117 g agrees to 0.2 g |
| Test | Extracted from her file unedited into `tests/h1-39-lelu-chain-mass.test.ts`; it passes as written |
| Whole-piece total | Not given. She says no body mass was defined, which is true of her own package |
| Row id | **Collision**: she numbered the new row P27, which is already the sensor pad row |
| Basis label | **Wrong vocabulary**: she wrote `derived`, which is not one of the four labels |

**Rating: independent on the physics and the test, invalid on the record-keeping.** The number can
be used, with her id and label corrected by whoever files it. It is not merged into the package:
her gauge is unmeasured, so 117 g is a conditional figure, and the package keeps `dim-link-wire`
unknown until three links are calipered.

## 5. What was not changed, and why

- Her vest reading, her electrical proposals and her nine-stage verdict are untouched. Some of them
  disagree with the package (she calls the vest light-only; the package specifies twelve sensing
  nodes). A disagreement is a finding, and it stays visible in `../VERIFICATION.md` §8.
- Her stage files were not regenerated. `scripts/h1-38/merge-reproduction.mts` would rebuild the
  merged document from them, so the merge output and the stage files were corrected together to
  stay identical.
