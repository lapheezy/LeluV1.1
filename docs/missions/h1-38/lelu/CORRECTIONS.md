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

**Corrected to** one observed pad (P27, 1 count) and a separate proposed row (P27a, 4 contacts:
one on the wall pad, three on the back plate). The package itself keeps five contacts in total
(one wall, four back) because two differential pairs need four and the bias path needs a fifth.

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

## 3. What was not changed, and why

- Her vest reading, her electrical proposals and her nine-stage verdict are untouched. Some of them
  disagree with the package (she calls the vest light-only; the package specifies twelve sensing
  nodes). A disagreement is a finding, and it stays visible in `../VERIFICATION.md` §8.
- Her stage files were not regenerated. `scripts/h1-38/merge-reproduction.mts` would rebuild the
  merged document from them, so the merge output and the stage files were corrected together to
  stay identical.
