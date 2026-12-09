# H1-33 — Independent Creative Engineering

**Verdict: PARTIAL PASS.**

Both creative projects produced a second design that is a different piece, not Mk 1 renamed: a
double-breasted storm coat with a set-in two-piece sleeve, a panelled capelet on the coat's own hem
zip and a sleeveless gilet; and a four-bind oval pendant on a coiled bail with a three-strand braided
collar, no band and no rivets. The Mk 2 passes are independent, guided and retained, are judged by
their own checks, and are accepted only after the checks pass. The design engine was found to be
limited by the Mk 2 attempt itself and was revised: revision 1 cannot price a bound edge, revision 2
does, and the before-fail/after-pass pair runs on identical parameters. The take-up principle was
retrieved, restated, and carried to two consumables it was never taught on — bias tape on an armhole
curve and wire in a three-strand braid — with a check as the test.

Two gates are **not** met:

1. **The engine revision was written by Freebuff.** LÉLU's pass found the limitation, produced the
   evidence and validated the result; the code change is Freebuff's. The revision is therefore
   classified **guided**, not independently implemented. The acceptance criterion allows this only as
   "a documented guided attempt"; it is documented as such, and it does not claim independence.
2. **The real project chat turn was not captured.** An authorized inference route is configured in
   this VM (`/api/model/status` reports Groq and OpenRouter `CONFIGURED`), but the chat surface could
   not be brought up in the run and no grounded reply was obtained. No chat answer is claimed.

| | |
|---|---|
| Branch (start and end) | `mission/h1-20-operational-autonomy` |
| HEAD at start | `a5e0600a6c73246e36e02a18b8b356603fc99893` (the H1.32 records commit; resolved, not guessed) |
| Worktree at start | clean |
| Preserved | `c0aa6a35…` (H1.29) and `a5e0600a…` (H1.32) are both ancestors of HEAD (`git merge-base --is-ancestor`) |
| Code + tests + harness | `27885fa95f17c2adf404f030975b35f538f5b09f` |
| Records | the commit containing this file |
| Provider policy | Groq/OpenRouter configured server-side; **no model call was made and no chat turn is claimed**. No paid API, no Anthropic, no LangGraph/LangChain, no new dependency |
| New tests | 12 (`tests/h1-33-second-generation.test.ts`), 12 pass; 1 new case in `tests/forge-wardrobe.test.ts` |
| Engine revision | `planFinishes()` revision 1 → 2 in `src/core/projects/workshop/Second.ts` |

## 1. What was added, and what was not rebuilt

| File | Change |
|---|---|
| `src/core/projects/workshop/Second.ts` | **new.** Second-generation engines (`designFashionSecond`, `designCopperSecond`), the arc/ellipse geometry, and `planFinishes()` — the engine revision with its before/after behaviour |
| `src/core/projects/workshop/Workshop.ts` | generation-2 flow: history for Mk 2 passes, improvement and lesson applications; `attempt2`, `improve`, `correct2`, `retain2` steps; retention notes for the new applications |
| `src/core/projects/workshop/WorkshopTypes.ts` | `generation` and `engineRevision` on a design |
| `src/core/projects/workshop/Fashion.ts` | three helpers exported (`Panel`, `packPanels`, `allowanceArea`) so the second engine reuses the first one's packing instead of a parallel copy |
| `src/app/scene/genesis/GenesisProjectsPanel.tsx` | shows the engine revision, the engine finding with its plan, and the earlier generation beside Mk 2 |
| `plugins/forgeStore.ts` | live look state moved to `manifests/live-state.json` and overlaid on read; the tracked `character.json` is no longer written by dressing |
| `tests/h1-33-second-generation.test.ts` | **new.** 12 tests |
| `tests/forge-wardrobe.test.ts` | one new case: dressing leaves the tracked manifest byte-identical |
| `tests/h1-32-workshop.test.ts` | one assertion updated: after an accepted Mk 1 the next action is a new design, not a re-run. Nothing else in H1.32 changed |
| `scripts/h1-33/iteration.ts` | **new.** Reproducible headless run that writes every number |

The H1.32 engines (`Fashion.ts`, `Copper.ts`) were not replaced: Mk 1 is still computed by them, with
the numbers it was accepted with.

## 2. Fashion — "Convertible storm coat, Mk 2"

Different construction, same one interface standard. Assumptions: the same size-M body (bust 960,
bicep 320, arm 600, neck 380, head 560 mm), 5 °C target, 1450 mm bolt, 12 mm seam allowance, bust
ease 140 mm, storm flap 120 mm, armhole chord 200 mm with a 50 mm rise.

Derived (from `evidence/design.json`, Mk 2 retained pass):

| Quantity | Value | Basis |
|---|---|---|
| Panels | 12 shell + 3 gilet | derived from the part list |
| Half bust / chest | 550 / 1,100 mm | derived: (960 + 140) / 2 |
| Shell area / fabric on the bolt | 2.26 m² / 2.10 m | derived: panel areas + allowances, first-fit packing |
| Gilet area / fabric / wadding | 1.09 m² / 1.05 m / 1.07 m² | derived |
| Total system mass | 1,237.2 g | derived; limit 1,800 g |
| Armhole arc | 231.82 mm | derived: R = 200²/(8×50) + 50/2 = 125 mm, arc = 2R·asin(c/2R) |
| Sleeve cap arc | 237.38 mm | derived: R 119.1 mm over the same chord, sagitta 54.4 mm |
| Capelet hem | 1,100 mm = the coat's hem | derived: cut to the shell hem so one zip serves both modules |
| Capelet neck gather | 1,100 → 400 mm = 2.75 : 1 | derived; limit 3 : 1 |
| Seam total | 5,348.4 mm | derived; the armhole uses its arc |
| Thread plan | 13.29 m | derived: seam × 2 threads × 1.08 × 1.15 |
| Bias tape | 1.82 m planned / 1.82 m required | derived per edge, on the curve |
| Front / hem / collar zip | 1,025 / 1,120 / 420 mm | derived |

Five configurations from the same parts (shell 0.45 clo ≈ 19.9 °C … shell + capelet + gilet 1.2 clo ≈
13.2 °C). Comfort is the stated clo estimate, not a measurement.

**The independent attempt was rejected 8/13, 4 blocking:**

* `f2-capelet-interface` — the capelet was cut as a full annulus: hem 2,222.1 mm against the coat's
  1,100 mm hem, a 1,122.1 mm difference. On a modular system the hem zip must serve both modules.
* `f2-armhole-match` — the cap was cut straight: 200 mm against the armhole's 231.82 mm arc + 10 mm
  ease, 41.8 mm short.
* `f2-edge-finish` — the engine has no consumable for a bound edge, so 2,222.1 mm of capelet hem and
  463.65 mm of armhole were bound with no tape planned.
* `f2-tape-reserve` — 0 m planned against 3.14 m the curves need (a consequence of the same gap).
* minor: `f2-thread-reserve` — 6.00 m against 14.92 m.

**Remedies were evaluated, not chosen by name:** the panelled capelet clears the interface check and
was chosen; shortening the annulus to 180 mm still leaves 431 mm of mismatch and fails coverage;
straightening the armhole leaves the cap 10 mm short; a gusset adds 25 g and changes no length. Each
rejection carries the check and the number it broke.

**Correction (guided) → 11/13.** Capelet cut to the 1,100 mm hem and gathered 2.75 : 1; cap cut to
237.38 mm; tape now planned per edge at 1.70 m. The tape check still fails: 1.70 m against the 1.82 m
the armhole's curve needs. Thread 5.35 m.

**Retention → 13/13 accepted.** The take-up principle learned on the copper weave applied to two
consumables: tape on a 125 mm-radius armhole at (125 + 10)/125 = 1.08, and thread at 2 × 1.08 × 1.15.
Tape 1.82 m, thread 13.29 m.

## 3. Jewellery — "Coiled bail pendant, Mk 2"

No band, no rivets, no cuff: a four-bind oval bezel, a coiled bail wrap-locked to it, and a
three-strand braided collar. Assumptions: neck 380 mm, 40 mm ease, 0.6 mm round collar wire,
14 × 10 mm oval cabochon, 0.8 mm bezel wire, 4 binds, 1.2 mm bail wire, 4 turns, 0.6 mm bundle
clearance, 30 mm anneal interval, copper 8.96 g/cm³ at 22 USD/kg.

| Quantity | Value | Basis |
|---|---|---|
| Collar length | 420 mm | assumed: neck + ease |
| Braid take-up applied | 1.35 mm/mm | derived (retained pass) |
| Collar wire required / planned | 1.70 m / 1.96 m | derived: 3 × 420 × 1.35, × 1.15 reserve |
| Oval stone perimeter | 37.96 mm | derived: Ramanujan, a 7, b 5 |
| Bezel wire | 199.85 mm | derived: 4 binds + tails |
| Bail wire | 95.4 mm | derived: 4 turns × π × 6.0 mm + tails |
| Bail bore | 3.6 mm | derived: 6.0 − 2 × 1.2 |
| Join binding wire | 57.7 mm | derived: 2 legs × 3 wraps × π(0.8 + 1.2) + 20 |
| Total copper mass / cost | 7.1 g / 0.16 USD | derived; limit 35 g |
| Anneal stops | 9 | derived: worked wire / 30 mm |

**Independent attempt 8/11, 3 blocking:**

* `j2-collar-takeup` — 1.45 m planned against the braid's 1.70 m path.
* `j2-bail-bore` — 1.6 mm bore against a 1.8 mm bundle + 0.6 mm clearance.
* `j2-joint-wraps` — 2 wraps per leg where the design requires 3.

**Guided correction → 10/11:** bail re-coiled over a 6.0 mm form (bore 3.6 mm), 3 contact wraps per
leg. The 0.8 mm bail remedy loses on `j2-bail-wire` (the bail would ovalise); solder loses on
`j2-joint-wraps`; two strands lose on the bore. **Retention → 11/11:** braid take-up 1.35, collar
wire 1.96 m.

## 4. The engine revision — found by the design, judged by a test

`evaluateFashion()` sums seams and zips. An edge finished by binding is not a seam to another panel,
so it contributed **no quantity at all** — and no check can fail on a number that is never computed.
That is the limitation the Mk 2 attempt exposed: 2,222.1 mm of bound capelet hem and 463.65 mm of
bound armhole with no tape line.

The revision (`planFinishes`) adds an edge-finish plan: each edge states its finish, its arc length and
its curve radius; the plan returns the cut length, the tape and the thread; `f2-edge-finish` fails
while a bound edge has no planned consumable. On identical default parameters:

| | revision 1 | revision 2 |
|---|---|---|
| `f2-edge-finish` | fail — "2 bound edge(s) unplanned: Capelet hem 2222.1 mm; Armhole edges, both sides 463.7 mm" | pass — "2 bound edge(s), 2.89 m of tape planned" |
| tape quantity | 0 m | 2.89 m |
| seam total | 6,004.7 mm | 6,004.7 mm (unchanged) |

The before/after pair is `tests/h1-33-second-generation.test.ts` → "the engine revision fails before it
and passes after it on identical parameters". The Mk 2 attempt keeps revision 1 in its own record: the
app shows `engine rev 1` until the correction is recorded, so an accepted pass is never recomputed
under a newer model and shown as if it had passed then.

**Ownership: guided.** The limitation, the evidence and the validation are the project's; the code
change is Freebuff's. The panel says so on the improvement note.

## 5. Cross-project learning

| Step | Evidence |
|---|---|
| Retrieve the lesson | `Lesson · geometry-take-up` is recorded on the jewellery project with its principle and derivation; `lessonsTaught()` reads it across projects |
| State the principle | wire/thread/tape consumed = the **path** travelled, not the distance covered; learned on the weave at 11.86 mm of wire per millimetre of band |
| New application, independently | fashion Mk 2: bias tape on a 125 mm-radius armhole, (r + 10)/r = 1.08; jewellery Mk 2: three-strand braid, 1.35 × chord — neither is a weave |
| Validate | `f2-tape-reserve` and `j2-collar-takeup` are the tests: 1.70 → 1.82 m and 1.45 → 1.96 m, both accepted after the transfer |
| Record | `Retention · geometry-take-up → binding tape on a curve`, `Lesson applied · geometry-take-up → braided collar on Mk 2`, and the same for the fashion tape/thread |
| Refusal | `retain2` refuses before the lesson exists anywhere on the record, as in H1.32 |
| Related but different problem | the same `planFinishes` on a straight 400 mm edge gives 400 × 1.06 × 1.05 + 20 mm, and on a 125 mm radius gives × 1.08 more. No lesson-specific branch exists; the test pins both |

## 6. Chat — route exists, turn not captured

`GET /api/model/status` on the running dev server:

```
{"groq":{"state":"CONFIGURED"},"openrouter":{"state":"CONFIGURED"}, …}
```

So an authorized inference route is present. The project chat surface was **not** reached: the
command palette's chat entry and the app's own `lelu-open-universe` event did not mount a composer
while the Projects panel was open, and several page evaluations exceeded the 10 s tool limit because
the 3D scene saturates the tab's main thread. No chat reply was produced and **none is claimed**. The
project-context wiring itself is covered by test (`contextFor` carries the design pass, the check
count and the checkpoint), not by a live turn.

## 7. What was demonstrated in the running app

Real app at `https://pv-54030455d45e-agent37-b4dc3fd7-079b-444b-b959-750aa733fcff.freebuff.site/`,
Vite on `0.0.0.0:3010`, Cloud browser at 1024 × 768. Build banner: `LÉLU a5e0600+dirty ·
mission/h1-20-operational-autonomy · development`.

| # | Evidence | What it shows |
|---|---|---|
| 01 | `01-hub.png` | the hub: three projects, none selected, H1.32's accepted Mk 1 designs on both |
| 02 | `02-fashion-mk1-accepted-mk2-offered.png` | Mk 1 accepted, and the next action is "Develop the second design" |
| 03 | `03-fashion-mk2-accepted.png` | Fashion, Mk 2, engine rev 2, retained, **accepted 13/13**; 12-panel storm coat, capelet, gilet, armhole arc 231.82 mm, 2.26 m² shell |
| 04 | `04-jewelry-mk2-accepted.png` | Jewelry, Mk 2, retained, **accepted 11/11**; bezel, bail bore 3.6 mm, braid take-up 1.35, collar 1.96 m planned against 1.70 m required |
| extra | `03-fashion-mk2-step1.png`, `04-fashion-mk2-step2.png`, `05-fashion-mk2-step3.png` | the Mk 2 passes as they landed (attempt at rev 1, engine finding, corrected at rev 2), captured during the same run |

Both projects were advanced by the panel's own single action button (4 passes for Fashion, 3 for
Jewelry), and the passes are in the projects as notes: `Design pass · 4 · fashion · attempt · not
accepted · Mk 2 · rev 1`, `Improvement · f-edge-finish`, `Design pass · 5 … corrected … rev 2`,
`Retention · geometry-take-up → binding tape on a curve`, `Lesson applied · …`, `Design pass · 6 …
retained · accepted · Mk 2 · rev 2`. The jewellery project holds its own five passes with its own
retention and application notes. After a page reload the store still reads `Fashion: 30 items ·
Convertible storm coat, Mk 2 · 13/13` and `Jewelry: 23 items · Coiled bail pendant, Mk 2 · 11/11`.

**Screenshot caveat.** The shots were taken before one display/model fix (a facing was counted in the
tape order). That changed the fashion tape figure from 3.07 m to 1.82 m and left every pass count and
every acceptance unchanged. The numbers in `evidence/design.json` and in the tests are from after the
fix; the screenshots' stored note text still holds 3.07 m.

## 8. Checks

| Check | Result |
|---|---|
| `npm run typecheck` | exit 0 (`evidence/typecheck.log`) |
| `tests/h1-33-second-generation.test.ts` | 12 / 12 pass (`evidence/h1-33-tests.log`) |
| `tests/h1-32-workshop.test.ts` | 14 / 14 pass (unchanged except the one updated assertion) |
| `tests/h1-29-atelier.test.ts` | 18 / 18 pass |
| `tests/forge-wardrobe.test.ts` | 7 / 7 pass, including the new isolation case |
| `npm test` | 4,059 tests · 4,012 pass · **14 fail** · 33 skipped · exit 1 (`evidence/full-suite-rerun.log`) |
| Failing identities vs the H1.32 suite | the same 13 real identities; one H1.32 failure (`she changes on her own by occasion, and keeps a look a person chose` — the live-look test) now **passes**, because dressing no longer writes the tracked manifest |
| New failures from H1.33 | none |
| Live look isolation | `git diff --numstat -- leluverse/assets/characters/lelu_character/manifests/character.json` is empty after the whole app session (`evidence/worktree-before-checks.txt`), and the new test pins it |

The first full run was cut short by a runner restart at 4,314 log lines; `evidence/full-suite.log` keeps it. The second run finished. In both, the failing names are a subset of the H1.32 baseline; the one difference is the live-look test, which the manifest isolation fixed. `every playbook step is runnable…` fails inside the suite exactly as it did in H1.32 and passes when `tests/self-awareness.test.ts` runs alone (11/11); it is pre-existing, not caused here.

## 9. What is independent, guided, unproven, failed

| Claim | Class | Evidence |
|---|---|---|
| Fashion Mk 2 is a new configuration with its own numbers | independent | 8/13 on its first pass; 12 panels; arc-derived armhole and cap |
| Jewellery Mk 2 is a new geometry with a new join | independent | 8/11; no band, no rivets; bore and braid checks |
| Remedies chosen on revalidated evidence | independent | each rejected option carries the check and number it broke |
| The engine revision's diagnosis, evidence and validation | independent | the failing check comes from the design pass |
| The engine revision's code | **guided** | written by Freebuff; recorded as such on the project |
| Tape and braid take-up applied without instruction | retained | checks `f2-tape-reserve`, `j2-collar-takeup`; accepted after transfer |
| A real project chat turn | **unproven** | route configured; composer not reached; no reply claimed |
| Physical construction | **unproven** | nothing cut, sewn, woven or worn |
| Anything failed | none | no step was abandoned |

## 10. Limitations, stated plainly

1. **Freebuff wrote the code.** The revision, the second engines, the checks and the panel are
   Freebuff's. What ran at runtime — the numbers, the rejections, the remedy evaluation, the transfers
   and the acceptance — is the engine's. "Independent" here never means "no one built the ability".
2. **Unbuilt.** No material prototype exists. Tape length, thread, bore, wall and mass are
   calculations on stated assumptions. A prototype must still answer: does the 2.75 : 1 gather lie
   flat, does 0.8 mm bezel wire hold a 14 mm stone, does the 1.2 mm coil take 4 turns without cracking.
3. **The tape plan has no spare.** Retained plan 1.8214 m against a 1.8216 m requirement passes the
   0.999 test by 0.2 mm. That is a real design limit: a cutting plan should add reserve, and the
   check should say so.
4. **Packing ignores grain direction**, rotation and nap; the 2.10 m shell figure is a first-fit
   lower bound for that panel set.
5. **One second design per project**, not a search over many candidates. Mk 3 is not offered.
6. **No mobile capture this run** (1024 × 768 only). H1.32 captured 390 × 844 for the same panel.
7. **The chat gate is open**, with an inference route configured but no turn captured.

## 11. Reproduce

```
./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-33/iteration.ts
./node_modules/.bin/tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test --test-concurrency=1 tests/h1-33-second-generation.test.ts
```

The first writes `docs/missions/h1-33/evidence/design.json`: twelve steps, every check and quantity,
the revision's before/after pair, the geometry probes and the stored project items. No network and no
model are involved.
