# H1.36 — LÉLU PREMIUM DESIGN RECONSTRUCTION

Two flagship products, each a specification with numbers, each rendered, each argued with its own checks
and its own conversation.

## Preflight — verified before any change

| Item | Value |
| --- | --- |
| Branch | `mission/h1-20-operational-autonomy` |
| Starting HEAD (full SHA) | `8827cf4e9ec3b6aefab41e7525ff482548591b0c` |
| Baseline anchor | `a616dc087f707b87b6e5ed01b4e3a6ec442e802b` (H1.34), confirmed ancestor |
| Commits above the anchor | two, `8af8d147` (H1.35 code) and `8827cf4e` (H1.35 records) |
| Worktree | clean (`git status --porcelain` empty) |
| H1.35 evidence | left in place, not reset, not rewritten |

## The reference images were not in the workspace

The mission refers to two supplied images. No image file, attachment or document reached this chat or the
project: a search of the whole workspace for `pendant`, `slime`, `vest`, `eeg` found only earlier mission
artefacts, and the conversation carried no attachment. LÉLU therefore worked from the mission's written
description of the references, and every document says so in its own words
(`spec.reference` begins "The reference image itself was not present…").

This is a real limitation of the record, not a detail: the fidelity check that compares her output to the
supplied photograph cannot be made. What is compared instead is her output to her own written reading of
the reference traits, and to the mission's required characteristic list.

## What was built

| File | What it is |
| --- | --- |
| `src/core/projects/flagship/Spec.ts` | Two specifications. Parameters, derived quantities with formulas and basis, checks that can fail, components, material alternatives, proposed states, limitations, versioned hash. |
| `src/core/projects/flagship/Drawings.ts` | Dimensioned vector views computed from the specification: front, rear, side, exploded, contact macro (pendant); front, rear, side, core dock, layer breakdown, states (vest). |
| `src/core/projects/flagship/Turn.ts` | The project conversation: one intent, one parameter moved, a new version recorded, the changed views drawn, provider/model/latency kept with the turn. Earlier versions stay whole. |
| `src/app/scene/genesis/FlagshipStudio.tsx` | The studio room for a flagship project: drawings, version compare, checks, numbers, components, chat. |
| `src/app/scene/genesis/GenesisProjectsPanel.tsx` | Mounts the studio for a project recognised as flagship. |
| `scripts/h1-36/design.ts` | Her design pass against the configured provider, with every attempt recorded. |
| `scripts/h1-36/board.mjs`, `scripts/h1-36/provenance.mjs` | Presentation boards composed from the specification; SHA-256 provenance for every raster. |
| `tests/h1-36-flagship.test.ts` | 14 tests (see Checks). |

Authoring is separated in `docs/missions/h1-36/AUTHORSHIP.md`: the engine, the render path and the
records are Freebuff's; the parameter values, the acceptance decisions and the judgements that the
provider accepted are LÉLU's.

## WP03 — design intelligence, model-executed

Her design pass asked the configured provider resolver for one JSON object: the design language she reads,
the traits she keeps, what she expands, what the reference does not settle, the parameter values she
chooses, the honest risks, and the render direction.

| Project | Provider / model | Latency | Parameters set | Accepted? |
| --- | --- | --- | --- | --- |
| EEG pendant | Groq · `openai/gpt-oss-120b` | 2 873 ms | 9 of 9 | yes, all inside range, none clamped |
| Slime vest | Groq · `openai/gpt-oss-120b` | 3 699 ms | 10 of 10 | yes, all inside range, none clamped |

Full raw answers: `evidence/eeg-pendant/intent-attempts.json`, `evidence/slime-vest/intent-attempts.json`.
Accepted specifications: `evidence/<project>/spec.json`. No keyword table produced those values; the only
filter is a range guard, and it clamped nothing.

**Her own checks then rejected part of her pendant proposal.** That is the design intelligence doing its
job: the model chose six pads at 8 mm pitch on a 28 mm teardrop, and the specification's own arithmetic
showed a 43 mm field on a 23.6 mm inner face, a 5.9 cm³ electronics stack in a 3.41 cm³ cavity, and 30.9 g
on a fine chain. The vest passed all seven of its checks.

## Project 01 — LÉLU EEG Sensor Pendant

**Reference traits kept:** copper teardrop enclosure, dark glossy round display, blue illuminated geometric
mark, dry EEG contact face, bail and fine chain, premium metal finish.

**Her expansion (accepted from the model):** stacked rigid-flex board, magnetic latch for tool-free
opening, silicone gasket land, Qi charging coil behind the display, BLE with OTA updates, haptic
micro-motor, replaceable gold sensor cartridges, split cell across the bail, and six named things the
reference does not settle (IP rating, compliance path, data privacy, patina maintenance, tolerances).

**Specification v2 (`b853cb97`):** 38 × 28 × 9.2 mm, 1.2 mm wall, Ø20 mm display, 6 pads at 8 mm pitch,
Ø3 mm bore, 650 mm chain, 180 mAh. Derived: 30.9 g total, 19.9 h runtime at 33.4 mW, 0.42 cm² contact area,
3.41 cm³ cavity against 5.9 cm³ packed. **Checks: 4 pass, 3 fail** (sensor field, cavity, mass).

**Renders** (`renders/pendant/`, all with prompts in `renders/briefs.json`):

| Deliverable | File | Verdict |
| --- | --- | --- |
| Hero | `p-hero.jpg` | accepted |
| Turnaround (4 views, one object) | `p-turnaround-v2.jpg` | accepted with one defect (pad count 12, spec says 6) |
| Worn on body | `p-worn.jpg` | accepted |
| Contact macro | `p-macro.jpg` | accepted |
| Exploded assembly | `p-exploded.jpg` | accepted |
| Internal electronics | `p-electronics.jpg` | accepted with defect (cavity depth not to scale) |
| Bail and chain | `p-bail.jpg` | accepted |
| Rear elevation | `p-rear.jpg`, `p-rear-v2.jpg` | **rejected**: pad count and etched lettering |
| Side profile | `p-side.jpg`, `p-side-v2.jpg` | **rejected**: display moved onto the side face |
| Front elevation | `p-front.jpg`, `p-front-v2.jpg` | superseded by the turnaround |

## Project 02 — LÉLU Slime Vest

**Reference traits kept:** translucent green gel, web of strands and flowing openings, biofeedback nodes,
removable central core node, adjustable side closures, embedded electronics, LED state indication.

**Her expansion (accepted from the model):** cast silicone web with a ribbon conductor, modular magnetic
node housings, core hub with MCU/cell/charging, distributed I²C sensor bus, piezo haptic actuators, PWM LED
zones, 1 200 mAh lumbar cell with Qi charging, hook-and-loop side closures with strain sensors, antimicrobial
ventilation channels; and seven named unknowns (gel rheology, heat path, sweat ingress, UI for state
selection, recyclability, centre of mass, compliance).

**Specification v2 (`1805ba80`):** 520 mm drop, 980 mm circumference, 9 nodes Ø34 mm, 72 mm core, 58 mm
pitch, 17 mm strands, 5 mm gel, 4 closures, 6 zones, 1 200 mAh. Derived: 52.7 % open area, 1 480.8 g,
20.6 h runtime, 68 % entry strain against 180 % working strain. **Checks: 7 pass, 0 fail.**

**Renders** (`renders/vest/`): hero on body, turnaround (4 views, one garment, one woman — `v-turnaround-v2.jpg`),
material study, core dock macro, node macro, side closure, layer breakdown, slime-flow geometry, six state
presentations. The first separate rear and side views (`v-rear.jpg`, `v-side.jpg`) were **rejected**: they
showed different garments. They remain in the folder as rejected attempts.

## WP04 — quality gate, judged by Freebuff

| Criterion | Verdict | Evidence |
| --- | --- | --- |
| Convincing material properties | **pass** | copper planishing, gel translucency and internal scatter read as material, not paint |
| Realistic lighting and shadows | **pass** | consistent studio key/rim, grounded contact shadows |
| Surface detail | **pass** | micro-texture on metal, bubbles and moulded seams in the gel |
| Accurate proportions | **partial** | hero and turnaround agree with the specification within a few percent; the electronics render is stylised |
| Consistent geometry across views | **partial** | achieved inside each turnaround sheet; separate views failed and are marked rejected |
| Component counts and placement | **fail** | pendant pads appear as 5 and 12 where the specification says 6; a core disc appears on the vest back |
| High-resolution editorial presentation | **pass** | 880–1392 px captures, boards at 1440 px |
| Not a vector schematic standing in for a render | **pass** | photographs and vector drawings are separate deliverables, labelled |

**Honest conclusion:** the render path reaches premium product photography for material, light and
composition. It does not give controlled geometry: a text-to-image model cannot be made to place six pads
at a stated pitch. The specification and its vector drawings carry the counts; the photographs carry the
material. No claim of measured consistency is made.

Renderer: a hosted image model invoked through Freebuff's renderer support, from LÉLU's brief. The brief for
each file is recorded verbatim; the file's SHA-256 is in `renders/provenance.json` (31 files, 0 unmatched).
No 3D engine, no Blender and no paid provider were used, and no photoreal capability existed before this
mission.

## WP05 — real design-chat validation

Both projects were created in the workspace and driven through the actual studio chat. Every turn below is a
provider call or a recorded failure; nothing is reconstructed.

**EEG Pendant — 4 turns, all accepted by the model, v1 → v5, 11 drawings, all checks pass at v5**

| Turn | Request | Provider / model | Latency | Result | Decision |
| --- | --- | --- | --- | --- | --- |
| 1 | "Widen the shell to 28 mm." | Groq `openai/gpt-oss-120b` | 19 843 ms | width 22 → 28 | model |
| 2 | "Open the shell depth to 14 mm." | Groq `openai/gpt-oss-120b` | 9 731 ms | depth 9.2 → 14 | model |
| 3 | "Reduce the sensor pitch to 5 mm so the field fits the inner face." | Groq `openai/gpt-oss-120b` | 16 059 ms | pitch 7.5 → 5 | model |
| 4 | "Shorten the chain to 400 mm." | Groq `openai/gpt-oss-120b` | 16 534 ms | chain 550 → 400 | model |

**Slime Vest — 4 turns, v1 → v5, 14 drawings, all checks pass at v5**

| Turn | Request | Provider / model | Latency | Result | Decision |
| --- | --- | --- | --- | --- | --- |
| 1 | "Make the vest drop longer, to 560 mm." | offline (timeout) | 15 751 ms | drop 520 → 560 | her reading |
| 2 | "Add four more biofeedback nodes." | Groq `openai/gpt-oss-120b` | 11 666 ms | nodes 9 → 13 | model |
| 3 | "Reduce the gel thickness to 4 mm…" | offline (timeout) | 21 132 ms | gel 5 → 6 | her reading — **wrong direction** |
| 4 | "Reduce the gel thickness to 4 mm." | OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` | 14 993 ms | gel 6 → 4 | model |

Turn 3 exposed a real defect: the words said reduce, the value it applied went up. A direction guard now
compares the verb with the side the value moves to; a contradicting value is not obeyed, the step is used,
and the reply says so. Turn 4 confirms the guard on live input.

Verified in the browser, then again after a full page reload:

- pendant: v5 `195d8e1f`, accepted 7/7, 8 chat items, 11 drawings across 5 versions;
- vest: v5 `39f8d032`, accepted 7/7, 8 chat items, 14 drawings across 5 versions;
- the compare control shows v1 beside the current version with both hashes;
- every turn keeps provider, model, latency and `interpretedBy` on the project item.

Evidence: `evidence/wp05-app-turns.json` (all turns, versions, drawing hashes), `evidence/wp05-app-store.json`
(raw store items), screenshots `renders/app-pendant-studio.png`, `renders/app-pendant-compare.png`,
`renders/app-vest-chat.png`.

## Before and after

| | Reference-derived v1 | Model design pass v2 | Accepted after chat |
| --- | --- | --- | --- |
| Pendant hash | `9844569c` | `b853cb97` | `195d8e1f` |
| Pendant checks | 3/7 | 4/7 | 7/7 (4 pads, pitch 5 mm, depth 14 mm, chain 400 mm) |
| Pendant mass / runtime | 22.0 g / 10 h | 30.9 g / 19.9 h | 24.8 g / 10 h |
| Vest hash | `1805ba80` | `1805ba80` | `39f8d032` |
| Vest checks | 7/7 | 7/7 | 7/7 |
| Vest mass / open area | 1 480.8 g / 52.7 % | 1 480.8 g / 52.7 % | 1 403.6 g / 52.7 % |

The vest's model pass returned the same parameters as the reference pass, which is why the hashes match: it
expanded the engineering, not the geometry.

## Presentation boards

- `renders/pendant-board.png` (1440 px, 4 812 px tall) and `renders/eeg-pendant-board.html`;
- `renders/vest-board.png` (1440 px, 5 638 px tall) and `renders/slime-vest-board.html`.

Both are composed by script from the specification file, so no number on a board was typed by hand.

## What she still cannot do

- Sense or interpret an emotional state: the vest's six states are a lighting proposal, labelled
  `proposed` in the specification and on the board.
- Deliver a dry-contact EEG reading: contact area and spacing are computed; signal quality is not modelled.
- Model heat, ingress, gel fatigue, cleaning cycles or manufacturing yield.
- Control component counts and placement in the generated photographs.
- Render from a supplied reference photograph, because none was supplied.

## Checks

- `tests/h1-36-flagship.test.ts`: 14 tests — quantities finite and formula-bearing, wall check fails at
  0.8 mm, vest open-area check fails at 30/38 mm, hash content-addressed, her reading binds a sentence to one
  target, an intent outside the targets is refused, every view draws from the specification, project
  recognition, a turn writes v2 and keeps v1 with drawings and provenance, reading vs model recorded, a
  contradicting model value is not obeyed, a no-change turn changes nothing, judgement derived, targets cover
  the mission's numbers.
- Typecheck `tsc -b --force`: exit 0.
- Full suite (`npm test`): **4 093 tests, 4 046 pass, 14 fail, 33 skipped** (`evidence/full-suite.log`). The 14 failing identities are byte-identical to H1.35's list (`evidence/failing-identities.txt`); the count rose by exactly the 14 H1.36 tests. One of those pre-existing failures is the `cosmos-creative-runtime-integration.json` playbook, which has no `id`, `title`, `why` or `spendsCredits`; the new H1.36 playbook validates against the same test.
- Regression cause check: the H1.36 tests pass inside the full suite (fourteen `✔ H1.36 …` lines).

## Remaining engineering limits, named by LÉLU

1. The pendant's cavity is the binding constraint; every added function competes for 3–5 cm³.
2. A 6-pad field cannot sit across a 28 mm teardrop's inner face; the pads belong on the side walls, as the
   reference's side elements suggest, and the field check should measure the side band, not the back.
3. The vest's mass is dominated by gel volume; open area and thickness trade directly against
   cushioning, and the 1 500 g budget leaves about 100 g of margin.
4. Both products need a thermal path and an ingress test before either could be called wearable hardware.
