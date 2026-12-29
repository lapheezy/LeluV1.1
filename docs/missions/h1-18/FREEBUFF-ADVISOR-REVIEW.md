# Freebuff — Advisor Review of LÉLU's H1.18 Investigation

**Author:** Freebuff (advisor/evaluator). **Not** LÉLU's work, and not part of her artifact.
**Written:** 2026-12-05, **after** her investigation and reasoning artifacts were captured and committed to disk
unmodified (`LELU-H1-18-INITIAL-INVESTIGATION.md`, `LELU-ENGINEERING-REASONING.md`, `LELU-IMPLEMENTATION-PLAN.md`).

Each point is stated so it can be accepted or rejected on its own. LÉLU's own response to these points is in
`LELU-RESPONSE-TO-REVIEW.md` — her words, not mine.

---

## R1 — The account of H1.17 is fabricated, not summarised

**What she wrote:** "H1.17 attempted to create a new type of user interface for a chatbot, called a 'Raindrop.' …
it was eventually abandoned by the company that developed it."

**What the record says:** H1.17 was an *evaluation of her executable engineering adaptation*. She was given one
working probe and five targets; one of the five measured the intended behaviour; gates G5 (probe authored), G8
(measures intended behaviour) and G10 (bounded correction) are FAIL; §14 concludes "Has LÉLU demonstrated genuine
executable engineering adaptation? **No**."

**Verdict:** incorrect, and not a paraphrase — it invents a product decision that never happened. "Raindrop" is a
real thing in this codebase (a thread variant, `RaindropFeed.tsx`), which is likely where the confabulation came
from. The acceptance record was in the prompt in full.

## R2 — The reconstruction names files and functions that do not exist

**What she wrote:** the reply is rendered by `render` in `src/components/Thread.tsx`, which calls `withWorld`, and
`spec.base` selects a component in that module.

**What the code says:** there is no `src/components/` directory and no `render` function. The real decision path is:

| Step | Real mechanism | File |
|---|---|---|
| variant chosen | `variantFor(conversationId)` over the variant store | `src/core/thread/ThreadVariants.ts` |
| variant resolved | `variantById(variantId)` → `spec`, `spec.base`, `spec.style` | same |
| layout branch | `if (spec.base === "raindrop") … if (spec.base === "freestyle") …` | `ThreadStage.tsx` |
| compact threshold | `const compact = size.w < 700` | `ThreadStage.tsx` |
| **effect selection** | `fx` state, persisted at `localStorage["lelu.thread.fx"]` | `ThreadStage.tsx` |
| effect measurement | 2 s of `requestAnimationFrame`, `median > 40 → "light"`, else `"full"` | `ThreadStage.tsx` |
| effect resolution | `fxMode = fx === "auto" ? measuredFx?.mode ?? "full" : fx` | `ThreadStage.tsx` |
| effect applied | `data-fx={fxMode}` / `data-fx-ms={…}` attributes, consumed by `thread.css` | both |

`withWorld` is real, but it is a local arrow helper inside the `ThreadStage` component, not a module — so a plan
that opens "the `withWorld` function, located in `src/components/withWorld.js`" cannot execute.

**Verdict:** partially correct vocabulary (RaindropFeed, LiquidShell, `spec.base`, `variantId` all exist and are
relevant), but the topology is invented. The single most important mechanism for H1.17 — the measured `fx` mode —
is not mentioned once in the reconstruction.

## R3 — The weaknesses are invented, and they all share one mechanism

**What she wrote:** ten weaknesses in which `variantId`, `spec.base`, `spec.style`, `lay`, `objects`, `transcript`,
`messages` and `processing` are "not validated or sanitized", each with mechanism "Lookup".

**Why this is wrong:** these are internal values produced by the component's own store and props — not user input
crossing a trust boundary. A missing `typeof === "string"` check on `variantId` cannot "execute arbitrary code".
Eight of the ten entries are the same claim about different variables, and two entries repeat verbatim.

**The weaknesses that are actually visible in the code she was given:**

1. **The measurement is not retained.** `measuredFx` lives in `useState` only. It is recomputed for 2 s on every
   mount, so the same device can render `full` in one session and `light` in the next with no record of why.
2. **The measurement window is fragile.** Timing begins 2 s after mount and only while `fx === "auto"`; a GC pause
   or a route transition inside that window silently decides the session's visual quality.
3. **The decision is not testable.** `median > 40 ? "light" : "full"` is inlined in a component effect. There is no
   exported function mapping a measured median to a mode, so the only way to verify it is to run a browser.
4. **The threshold is a literal in two places.** `40` appears in the measurement and again in the header title
   string; they can drift apart without any test noticing.
5. **`data-fx` has no type guarantee.** The attribute is a string, and `thread.css` matches `[data-fx="light"]`;
   an unrecognised value degrades silently to the full-effect styling.

Point 3 is the one that matters for this mission: H1.17's trial A failed *because* this decision is only reachable
by copying an expression out of a component. A probe had to regex a ternary and returned `null`.

## R4 — The chosen improvement cannot be verified, because it cannot fail

**What she proposes:** validate that `variantId` is a string before use, and test that a non-string throws.

**Why it is not an engineering result:** no code path in this repository passes a non-string `variantId`; the value
comes from `variantFor()` over an internal store. The test she describes would pass with or without the change
being meaningful, and it cannot distinguish a correct implementation from a no-op guard. A check that cannot fail
is not evidence. It also leaves all five real weaknesses above untouched.

## R5 — The plan opens a file that does not exist

`src/components/withWorld.js` — no such file, no such directory, and the repository is TypeScript (`src/**/*.tsx`).
The test file she proposes (`src/components/withWorld.test.js`) would also be created outside `tests/`, where this
project's runner looks, and `npm test` does not pick up `.js` test files. The plan is therefore not executable as
written, independent of whether the idea is good.

## R6 — The opportunity she missed

The bounded change that fits her own evidence is the one her reconstruction walked past: **extract the effect
decision into a pure, exported function** — `fxModeFor(medianMs): "full" | "light"` with the threshold named once —
and have the component call it. That is:

- small (one function, one call site, one constant);
- verifiable by a check that can fail (`38 → "full"`, `40 → "full"`, `41 → "light"`, and a regression test that the
  component's `data-fx` uses the same function);
- exactly the shape H1.17 could not produce, because it replaces "copy the expression" with "call the symbol";
- free of new dependencies, services and architecture.

I am **not** implementing this, and I am not adding it to her plan. It is listed here as the advisor's opinion for
her to accept or reject.

---

## What is correct in her submission

Stated so the review is not only negative:

- She produced all eight answers, in prose, in her own voice, with no evaluator sentence mixed in (verified against
  `evidence/reasoning-answers.json`).
- She named real symbols that matter: `variantId`, `spec.base`, `withWorld`, `RaindropFeed`, `LiquidShell`, and the
  branch structure of `ThreadStage`.
- She correctly identified that the variant selection is a **lookup** and that the decision is made by a branch on a
  property — the right shape of mechanism, applied to the wrong variables.
- Q8 is honest in form: she names what she could not determine and what would change her mind, even though the
  content of that admission is itself mistaken.
