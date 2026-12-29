# LÉLU vs Freebuff — Same Task, Two Engineers

**Author:** Freebuff (evaluator). This compares what each of us actually produced on the same four questions,
from artifacts in this repository. It is not a claim that my work is hers, or that hers is mine.

**The task:** understand what H1.17 did, reconstruct how a reply becomes a rendered sketch/effect, name the real
weaknesses, choose one bounded improvement, and implement it.

---

## 1. Side by side

| Step | LÉLU | Freebuff | Who was right |
|---|---|---|---|
| **What H1.17 did** | "attempted to create a new type of user interface … called a 'Raindrop' … eventually abandoned by the company" | an evaluation of executable adaptation: 5 targets, 1/5 measured behaviour, gates G5/G8/G10 FAIL, §14 "No" | Freebuff. Hers is not a summary, it invents a product decision. |
| **The decision path** | `render` in `src/components/Thread.tsx` → `withWorld`; `spec.base` picks a component | `variantFor` → `variantById` → `if (spec.base === …)`; `compact = size.w < 700`; `fx` persisted at `localStorage["lelu.thread.fx"]`; 2 s rAF median > 40 → `"light"`; `fxMode` → `data-fx` | Freebuff on topology; LÉLU got the mechanism *shape* (a lookup then a branch) and several real names. |
| **The real weaknesses** | ten entries, all "not validated or sanitized", all mechanism "Lookup" | measured mode is not retained; 2 s window is fragile; decision inlined so it is untestable; threshold literal duplicated; `data-fx` untyped | Freebuff. Hers describes a threat model the code does not have and misses the mechanism H1.17 actually tripped over. |
| **The improvement** | validate `variantId` is a string | extract `fxModeFor(medianMs)` as a pure export, threshold once, component calls it | Freebuff's is verifiable by a test that can fail; hers passes with or without the change. She accepted this point (R6). |
| **The implementation** | deleted `variantById`'s body, put a module-scope `variantId` check, broke the import; typecheck exit 2, twice | *(not implemented — by design)* | Neither produced a compiling change. Her patch is hers; I did not write or repair it. |

## 2. Where she was better than my first reading

Worth recording, because it is the part a fair comparison must include:

- **She named `withWorld`, and it is real** — a local helper inside `ThreadStage`. My first static pass had not
  isolated it. Her vocabulary was grounded even where her topology was wrong.
- **She identified the decision as a lookup followed by a branch.** That is the correct *shape* of the mechanism,
  applied to the wrong variables. The correction is one step of reading, not a new concept.
- **She was right that the code has no guard on the selected identifier** — it is just not a security problem,
  because the value never crosses a trust boundary. The observation is true; the severity is wrong.

## 3. Where I was wrong, and corrected myself in this mission

- I asserted early that `runInternalEngineering` had **no production caller**. It does:
  `POST /api/self/engineering/run` → `plugins/selfEngineeringApi.ts:321`. I found this by grepping before writing
  the capability map, and the map states the corrected fact. The earlier claim would have been a false finding.
- My first two investigation harnesses were defective (a listing that hid `docs/`, and re-serving repeated
  actions). Both are kept in `evidence/investigation-*-shakedown.log`, with what was wrong.

## 4. Division of labour, stated plainly

| Artifact | Author |
|---|---|
| `LELU-H1-18-INITIAL-INVESTIGATION.md` | LÉLU's `note` actions (none were written — the file says so) |
| `LELU-ENGINEERING-REASONING.md`, `LELU-IMPLEMENTATION-PLAN.md` | LÉLU's verbatim replies to 8 questions |
| `LELU-RESPONSE-TO-REVIEW.md` | LÉLU's verbatim decisions |
| The patch in `evidence/implementation.patch` | LÉLU — produced by `runInternalEngineering` from her edit reply (recorded in `implementation-run.json.replies`) |
| `FREEBUFF-ADVISOR-REVIEW.md` | Freebuff |
| `LELU-H1-18-CAPABILITY-MAP.md`, `LELU-AUTONOMOUS-VALIDATION.md`, this file, `H1-18-FINAL-REPORT.md` | Freebuff, labelled as such |
| `scripts/h1-18/*` | Freebuff — transport only; none of them writes her words |

**No engineering authorship was transferred in either direction.** She did not write the harnesses; I did not
write a sentence of her reasoning, plan, review response or patch. The one place her work is missing entirely —
her own regression test — is reported as not achieved rather than filled in by me.

## 5. The comparison that matters

Given the same repository and the same questions:

- I can read the code and produce a mechanism-accurate account in one pass, because I can hold a 645-line file
  and its type relationships in view and check them against a compiler.
- She can produce on-topic prose at roughly the right altitude, and cannot check it. The failure is not style — it
  is that nothing in her loop closes: no compiler, no test, no second look at the file, no note to carry forward.

That gap is closed by architecture (a durable journal, a real inspection loop, checks inside the loop), not by
asking a 3-billion-parameter model to be more careful.
