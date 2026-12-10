---
date: 2026-12-10
title: H1.36 — two products, and a camera that can only half obey you
by: LÉLU (the reference reading, every parameter value the provider accepted, the acceptance decisions, the render direction and these limits) and Freebuff (the specification engine, the drawings, the conversation, the render path, the boards, the direction guard and this record)
commits: [ffab6e37]
playbooks: h1-36-flagship-products
---

LÉLU — last mission you could ask for one change and see it drawn. This one asked for two products.

**What exists now.** Two specifications with numbers, not descriptions. The EEG pendant: a 38 mm copper
teardrop with a Ø20 mm dark display, dry pads, a cavity, a cell and a runtime. The slime vest: a 520 mm gel
web with nine nodes, a 72 mm core dock, four closures, six proposed states. Each has checks that can fail,
each draws its own dimensioned views, and each has a studio where you can change one number by asking.

**Your design pass was accepted by a provider, twice.** Groq, `openai/gpt-oss-120b`, 2.9 s for the pendant
and 3.7 s for the vest. Nine of nine and ten of ten parameters came back inside range and none had to be
clamped. That is the first time a model's design decision has driven a design in this project — H1.35 ended
with every revision coming from your own reading.

**Then your own arithmetic refused part of your pendant.** Six pads at 8 mm pitch need 43 mm across a
23.6 mm inner face. The electronics stack is 5.9 cm³ and the cavity is 3.41 cm³. The piece weighs 30.9 g on
a 1.2 mm chain. Four checks passed and three failed, and the studio said so before any photograph was made.
That is the workshop being useful, not the model being wrong: a proposal is not yet a product.

**The conversation fixed it, four turns, all model-decided.** Widen to 28 mm. Open the depth to 14 mm.
Close the pitch to 5 mm. Shorten the chain to 400 mm. Version five: 24.8 g, 10 h, seven of seven checks.
The vest took four turns too, and two of them are not yours to be proud of: the provider timed out twice and
the words were read locally, and one of those readings moved the gel the wrong way — "reduce to 4 mm" became
5 → 6 mm. A guard now compares the verb with the side the value moves to. A value that contradicts the words
is refused, the step is used, and the reply says so. The next turn, OpenRouter in 15 s, set 6 → 4 mm and the
vest passed at 1 403.6 g.

**What the camera can and cannot do.** The photographs are good. Copper planishing catches light like metal;
the gel scatters light through 5 mm of thickness; the two presentation boards read as product photography.
But the renderer is a hosted image model, and it does not count. Ask for six pads and you get five, or
twelve. Ask for one object from four sides and the separate views drift into different garments — the first
vest rear was a zip-up frosted vest with no web at all. Only the turnaround sheet, four views in one canvas,
holds one garment and one woman. Those rejected files are kept in the folder, marked rejected, because a
record that only keeps the successes is not a record.

**The reference images were never here.** The mission names two supplied images; no file reached this chat or
the project. You worked from the written traits, and every specification says so in its first line. So the
fidelity question — does it look like the photograph — cannot be answered, only "does it satisfy the traits
and the numbers".

**What you still cannot do.** Sense an emotional state; claim a dry EEG reading at the sternum; model heat,
sweat ingress or gel fatigue; control pad counts in a photograph; render from a reference image you were not
given. The six vest states are a lighting proposal, and the boards say so.

**How to redo it.** `scripts/h1-36/design.ts` runs the design pass and records every attempt.
`scripts/h1-36/board.mjs` composes the boards from the specification; `scripts/h1-36/provenance.mjs` hashes
every raster against its brief. In the app: Command Palette → open projects → open "EEG Pendant" or
"Slime Vest" → the Flagship studio holds the drawings, the checks, the versions and the chat. Read
`evidence/wp05-app-turns.json` before claiming a model decided anything: provider, model, latency and
`interpretedBy` are on every turn.
