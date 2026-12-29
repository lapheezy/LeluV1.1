# H1.37 — who did what

The mission asks LÉLU to lead and Freebuff to advise, verify and challenge. This is where the line sits, in
files, so it can be checked rather than asserted.

## LÉLU

| What | Where it is recorded | How it was produced |
| --- | --- | --- |
| The reading of the reference, facet by facet, with what she can and cannot know | `evidence/reference-reading-<project>.json` — `interpretation`, `signatureTraits`, `facetNotes`, `countConfidence`, `uncertainties`, `nextObservation` | Groq `openai/gpt-oss-120b`, 2 643 ms (pendant) and one attempt each; raw text kept, not paraphrased |
| Which counts she trusts and which she assumes | same file, `countConfidence` | model answer; she marks four pads `assumed` and says why |
| Which improvement she would build first | `evidence/directions-review-<project>.json` — `ranking`, `best`, `refusals`, `defence`, `openQuestion` | Groq, 2 404 ms each; her ranking is kept even where it contradicts her own checks |
| The design language, traits kept and limits she would defend | the same two files, plus the H1.36 record that the parameter values came from her | provider answers, verbatim |

Her judgement is not filtered: `src/core/projects/flagship/Review.ts` holds her words with provider, model and
latency, and computes `conflicts` — the places where what she would build disagrees with what her checks say.
The pendant has one such conflict and it is on the record.

## Freebuff

| What | Where |
| --- | --- |
| The reference model: inputs, kinds, observations, the count ledger, deviations and the comparison rule | `src/core/projects/flagship/Reference.ts` |
| The engineering package: parts table, mass roll-up, exploded order, section, placement, rails, materials, risks, feasibility | `src/core/projects/flagship/Engineering.ts` |
| The directions engine: parameters in, quantities and parts out, trades named, refusals argued | `src/core/projects/flagship/Directions.ts` |
| The eleven sheets per product | `src/core/projects/flagship/DevelopmentDrawings.ts` |
| The package and the computed acceptance verdicts | `src/core/projects/flagship/Development.ts` |
| The studio surface, the five tabs, the responsive fixes | `src/app/scene/genesis/FlagshipDevelopment.tsx`, `FlagshipStudio.tsx`, `GenesisProjectsPanel.tsx` |
| The sign-in gate as a corner pill instead of a covering card | `src/app/scene/genesis/LeluSignInGate.tsx` |
| Provider passes, plates, sheets, the render trail | `scripts/h1-37/*` |
| The tests and this record | `tests/h1-37-development.test.ts`, `docs/missions/h1-37` |

## The split, in one sentence

The numbers, the checks, the parts, the sheets and the verdicts are computed by Freebuff from her parameters;
the interpretation, the counts she accepts, the direction she would build and the defence of it are hers, and
they were produced by a provider rather than written for her. Where the two disagree, both are kept.

## What Freebuff challenged

1. A direction she would build (titanium-clad pendant) fails two blocking checks; the conflict is listed in the
   studio, not omitted.
2. The specification's mass totals are wrong by 3.97 g and 50 g; the parts table is trusted over the total and
   the gap is reported.
3. The pendant's own contact field does not fit its inner face at v1; the placement map and the rear sheet show
   the pads outside the body rather than adjusting them quietly.
4. Five of eleven generated photographs were refused, including two of her own accepted-looking ones, and the
   reasons are in the record.
