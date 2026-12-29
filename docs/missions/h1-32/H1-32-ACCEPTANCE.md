# H1-32 — Creative Intelligence & Design Autonomy

**Verdict: PARTIAL PASS.** Both creative projects now design: they generate a garment system
and a copper cuff from stated dimensions, compute the material and construction quantities, reject
their own first attempt on real contradictions, correct it by choosing between evaluated
alternatives, and carry one lesson from the copper weave to the fashion seam plan. That is
demonstrated in the running app on desktop and at 390 × 844, and it survives reload.

The gate that is **not** met is the live Chat turn: the chat composer opened, but no model provider
was reachable in this VM (no Ollama binary; no cloud provider is permitted) and the offline path did
not produce a grounded answer inside the run. The design reaches the fields chat-side cognition
reads — that is asserted by test — but it was not shown in a live chat reply. No chat answer is
claimed.

| | |
|---|---|
| Branch (start and end) | `mission/h1-20-operational-autonomy` |
| HEAD at start | `c0aa6a35e28d7ce72dac786459abc452465d9073` (resolved from `c0aa6a35`; not guessed) |
| Worktree at start | clean |
| H1.29 preserved | `docs/missions/h1-29/`, journal `2026-12-08-h1-29.md`, playbook `h1-29-atelier-workspace.json`; `c0aa6a35` is an ancestor of HEAD |
| Code + tests + harness | `76c1f932d089cf66e4d513d2a8ce7425cb092c42` |
| Records | the commit containing this file |
| Provider policy | none. No model call, no network, no paid API, no credit spent |
| New tests | 14 (`tests/h1-32-workshop.test.ts`), 14 pass |

Ancestry was checked with `git merge-base --is-ancestor c0aa6a35 HEAD`. No reset, merge, push or
deployment was performed. This worktree has no remote-tracking ref for
`mission/h1-20-operational-autonomy` (`git branch -r` lists other branches only), so the remote's SHA
could not be read here; `origin` is `https://github.com/lapheezy/LeluV1.1.git` and nothing was pushed.
HEAD is 1 commit ahead of `c0aa6a35` at the time of writing, plus this records commit.

## 1. What was actually missing

H1.29 gave each creative project a direction and a deterministic cursor over authored construction
knowledge. Everything it offered was written before the project existed, and the project could only
retrieve it or ask a question. There was no design object, no dimension, no material calculation and
no check that could fail. "Develop →" advanced a counter.

The distinction the mission asks for:

* **Authored domain knowledge** — `ProjectAtelier.ts` packs (interfaces, gauges, weaves, finishes).
* **Deterministic suggestions** — the atelier's stages, selected by the decision cursor.
* **Her generated design decisions** — new in H1.32: a design object built from measured-shaped
  inputs, with quantities that did not exist before the pass (`Fashion.ts`, `Copper.ts`).
* **Calculations and validated conclusions** — the quantity table with each value's basis, and the
  checks that accept or reject the design (`WorkshopTypes.ts`).

## 2. Fashion — "Modular winter coat, Mk 1"

One shell, one zip-off hem module, one reversible liner and one hood on the single 30 mm interface.
Body assumptions: bust 960, waist 820, hip 1000, neck 380, head 560, arm 600, bicep 320 mm; 5 °C
target; 1450 mm bolt; 12 mm seam allowance. Each is labelled `assumed` in the panel.

Derived values (from `evidence/design.json`):

| Quantity | Value | Basis |
|---|---|---|
| Half bust / shell panels | 560 mm back, 300 + 260 mm fronts | derived |
| Shell fabric area with allowances | 2.17 m² | derived |
| Shell fabric on a 1450 mm bolt | 2.05 m | derived, first-fit packing |
| Liner face + back fabric | 1.80 m | derived |
| Wadding area | 1.46 m² | derived |
| Shell / liner / hardware mass | 693.9 / 442.9 / 206.8 g | derived |
| Total system mass | 1343.6 g | derived |
| Total seam length | 8,870 mm | derived |
| Thread plan | 22.03 m (retained pass) | derived |
| Front / hem / hood zip | 1,030 / 1,200 / 420 mm | derived |

Configurations from the same parts: jacket (≈20.9 °C), coat (≈19.9 °C), jacket + liner (≈14.1 °C),
coat + liner + hood (≈12.3 °C), liner reversed alone (≈17.3 °C). Comfort is an estimate from the
stated model `T = 24 − 9·clo`, not a measurement.

## 3. Jewellery — "Lattice cuff, Mk 1"

Woven copper cuff with a wrapped stone and riveted terminals, no solder. Assumptions: wrist 170 mm,
15 mm ease, 10 mm overlap, 1.5 mm square frame, 0.6 mm half-round weave, 1.1 mm pitch, 10 mm
cabochon, 6 wraps, 30 mm anneal interval, copper 8.96 g/cm³ at 22 USD/kg.

| Quantity | Value | Basis |
|---|---|---|
| Band length | 195 mm | derived |
| Weave take-up (path per mm of band) | 11.86 mm/mm | derived: √(1.1² + 12²)/1.1 |
| Weave wire per pass / required / planned | 2.31 / 6.94 / 7.98 m | derived |
| Weave crossings | 177 | derived |
| Weave coverage | 28 % | derived |
| Frame / binding / wrap / rivet wire | 450 / 478.5 / 258.7 / 18 mm | derived |
| Total copper mass | 21.1 g | derived |
| Material cost | 0.46 USD | derived |
| Anneal stops | 6 | derived |
| Rivet wall | 0.40 mm | derived |
| Skin-contact area | 25.35 cm² | derived |

Construction plan is nine ordered steps, from cutting the frame to choosing the patina against a
10 / 20 / 40 s offcut set.

## 4. Real validation, and the contradictions it found

Both designs are checked against themselves. The independent attempt was built on the naive
assumptions an engineer makes before the first contradiction.

**Fashion attempt — 10/14, 3 blocking:**

* `f-hood-neckline` — hood neckline 660 mm vs collar stand 400 mm (difference 260 mm).
* `f-liner-clearance` — liner 0 mm smaller than the shell's 1,120 mm circumference.
* `f-skirt-layering` — hem module 1,120 mm against a 1,120 mm shell hem, 0 mm spare.

**Jewellery attempt — 12/15, 3 blocking:**

* `j-wire-reserve` — planned 0.67 m vs the 6.41 m path the weave actually travels.
* `j-stone-clearance` — 12 mm band vs 12.8 mm needed for stone, setting wire and wrap.
* `j-rivet-wall` — (1.5 − 1.0)/2 = 0.25 mm wall under the 0.35 mm limit.

Minor, stated, not hidden: the fashion thread plan fails until the take-up lesson is applied
(9.08 m planned against 22.55 m required).

### The remedy is chosen on evidence

Each candidate remedy is applied to a copy of the design and the whole design is revalidated; the
cheapest one that clears its flaw without a new blocking failure wins.

* Collar stand extended to 660 mm → rejected: it gaps 260 mm off a 380 mm neck.
* Hood halves recut to 200 mm → rejected: 400 mm cannot cover a 560 mm head.
* Weave pitch widened to 2.4 mm → rejected: pitch exceeds two wire diameters.
* Two-pass weave → rejected: coverage falls to 20 %.
* 1.2 mm rivet → rejected: leaves 0.15 mm of wall.
* Solder the terminal → rejected: the piece must hold without solder.
* Raise the setting 4 mm → rejected: catches on a sleeve.
* 8 mm stone → rejected: the design's own presence rule.

Chosen: three 45 mm pleats (absorbs 270 mm, leaves 390 mm against 400 mm); liner cut 20 mm smaller;
hem module flared 30 mm per panel; weave planned by its path; band widened to 13 mm; 0.8 mm rivets.

Results: jewellery corrected **15/15 accepted**; fashion corrected **13/14** (thread open), then
**14/14 accepted** after the retention pass.

## 5. Independent, guided, retained — recorded per pass

| Pass | Project | Classification | Outcome |
|---|---|---|---|
| 1 | Jewellery | independent | rejected: 3 blocking contradictions |
| 2 | Jewellery | guided | accepted 15/15 |
| 1 | Fashion | independent | rejected: 3 blocking + thread |
| 2 | Fashion | guided | 13/14, thread still open |
| 3 | Fashion | retained | accepted 14/14 |

The lessons themselves are recorded on the project with the principle and its derivation, marked
`taught by Freebuff`: `geometry-take-up`, `material-clearance`, `joint-wall`, `edge-length-matching`,
`layer-clearance`. The corrections keep the alternatives that lost, with the check each one broke.

**Retention.** The take-up principle was learned on the copper weave (6.94 m of path, not 0.67 m).
In the fashion project, with no further instruction, the seam plan became
8,870 mm × 2 threads × 1.08 stitch take-up × 1.15 waste = **22.03 m**, and the coat passed 14/14.
The retention pass refuses to run before the lesson exists — the refusal is a test.

**What "independent" means here.** The design is generated and computed by her engine at runtime,
not retrieved from the authored packs, and the attempt is refused before any correction. Freebuff
wrote the engine, the primitive vocabulary, the validators and the lesson text; those are the
conditions of the experiment, not her achievement. This is stated again in §9.

## 6. Project continuity and separation

* The design is written through `ProjectStore`: a design pass note, each flaw with its numbers, each
  correction with its rejected alternatives, each lesson, and the retention. The project's objective,
  actionables and checkpoint are updated, which is exactly what `ProjectIntent` and
  `MemoryBridge.formatProjects` read — the checkpoint test asserts a non-empty next action and the
  blockers.
* The design reads the project's own recorded cold target (`5 °C` default; a recorded `-5 °C` gives a
  1,150 mm shell and more fabric — test).
* Fashion and Jewelry keep separate items, histories and designs; two projects of the same craft keep
  separate passes (tests).
* Ceramics (0 items) has no workshop and is refused, not given an invented design (test).
* No project gained priority: the hub still opens with nothing selected, and the workshop appears
  only inside a project that has an atelier.

## 7. What was demonstrated in the running app

Real app at `https://pv-54030455d45e-agent37-b4dc3fd7-079b-444b-b959-750aa733fcff.freebuff.site/`,
Vite on `0.0.0.0:3010`, Cloud browser. Build banner in every shot:
`LÉLU c0aa6a3+dirty · mission/h1-20-operational-autonomy · development`.

| # | Evidence | What it shows |
|---|---|---|
| 01 | `01-fashion-independent-attempt.png` | Fashion workshop before any pass: independent, 10/14, three contradictions with numbers and Freebuff's explanation |
| 02 | `02-fashion-attempt-recorded.png` | after "Attempt the design": recorded pass 1, flaws written to the project |
| 03 | `03-fashion-calculations.png` | quantity table with assumption/derivation basis, configurations with estimated comfort, and the correction action |
| 04 | `04-fashion-corrected-guided.png` | guided correction applied: pleats, 20 mm liner clearance, flared hem module |
| 05 | `05-jewelry-independent-attempt.png` | Jewellery attempt: 12/15, 0.67 m planned against a 6.41 m path |
| 06 | `06-fashion-retained-accepted.png` | retained pass, accepted 14/14, thread plan corrected |
| 07 | `07-jewelry-corrected-accepted.png` | guided cuff accepted 15/15, components and derived quantities |
| 08 | `08-hub-after-reload.png` | after reload: hub, three projects, none selected, both ateliers with Mk 1 direction |
| 09 | `09-fashion-accepted-after-reload.png` | accepted design still on the project after reload (17 items) |
| 10 | `10-mobile-fashion-390x844.png` | 390 × 844: workshop reachable, retained/accepted visible |
| 11 | `11-mobile-hub-390x844.png` | 390 × 844: hub with three independent project cards |

The screenshots hide the WebGL canvas (`visibility: hidden`) so the still frame is stable; the panel,
text and controls are the real DOM. No visual state was fabricated. Viewport was set in the same
call as each capture, because a fresh Playwright context reports no viewport.

**Chat: not demonstrated.** The composer opened with the placeholder "Message LÉLU…" and a question
was typed, but with no reachable provider no grounded reply was produced, and the turn was not
retried with a fabricated answer. The cognition connection is covered by the checkpoint/context
test, not by a live chat turn.

## 8. Checks

| Check | Result |
|---|---|
| `npm run typecheck` | exit 0 (`evidence/typecheck.log`) |
| `tests/h1-32-workshop.test.ts` | 14 / 14 pass (`evidence/h1-32-workshop-tests.log`) |
| `npm test` | 4,046 tests · 3,998 pass · 15 fail · 33 skipped · exit 1 (`evidence/full-suite.log`) |
| Failing identities vs H1.29 baseline | identical except one |
| That one (`outfit-switching`) after restoring the app's live look change | 3 / 3 pass, exit 0 (`evidence/outfit-switching-rerun.log`) |

The extra failure is a state artifact, not a regression: while the app ran in the browser, LÉLU
changed her look and the app wrote `currentLook: home_laidback3` plus two event lines into the
tracked character manifest and log. `tests/outfit-switching.test.ts` copies those files, so the
suite picked up the live change and failed one assertion (`currentLook` undefined). Restoring the two
generated files and re-running that test gives 3/3. The restored tree is what this record is committed
on; running the app again can dirty them again.

Baseline comparison used normalised test names (`sed` strips the duration) and `comm`; the new-test
delta is exactly the 14 H1.32 tests (4,032 → 4,046).

The full suite started before one display-only edit (the thread quantity reports `basis: derived`
once the take-up is applied). The committed code therefore differs from the code the suite measured by
that label and its formula string; the typecheck log and the 14-test log in `evidence/` were produced
after that edit and pass.

## 9. Limitations, stated plainly

1. **Freebuff wrote the capability.** The engines, the primitive vocabulary, the checks and the lesson
   text are Freebuff's code. What LÉLU did at runtime is generate the design, compute every number,
   evaluate and select remedies, apply the corrections and apply the lesson to a second design. She
   did not author the engineering technique. "Independent" in this record means "generated and
   rejected by her own numbers without a correction applied", not "no one helped build the ability".
2. **The designs are unbuilt.** Nothing was cut, sewn, woven or worn. Every number is derived from
   stated assumptions; none is a measurement. The panel says so on every table.
3. **One design per project.** The accepted design stands at its target. A second design (Mk 2) is
   not offered, because it would need its own attempt/correct loop; showing the same numbers under a
   new Mk number would claim work that did not happen.
4. **Chat is missing from the demonstration** (see §7).
5. **No model, no network.** The design engines are deterministic. That is a limit on how surprising
   the designs can be, and it is also what makes the arithmetic reproducible.
6. Two environment interruptions: the runner restarted once mid-run, and the dev server was restarted
   twice (the second with `LELU_ALLOWED_HOSTS` so the preview host reached the dev server). One
   screenshot set was captured before the restart and kept.

## 10. Reproduce

```
./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-32/design.ts
./node_modules/.bin/tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test --test-concurrency=1 tests/h1-32-workshop.test.ts
```

The first writes `docs/missions/h1-32/evidence/design.json` with every quantity, check, remedy and
stored item. No network and no model are involved.
