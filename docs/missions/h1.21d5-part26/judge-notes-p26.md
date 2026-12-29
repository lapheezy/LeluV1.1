# Part 26 strict judge notes

## Round 1 (`round1/`, head `9dccb73`)

- a PASS — “that's a vibe” is clear natural slang; opener “sounds like a proper evening” distinct.
- b PASS — 502 point then three plain checks; no slang/markdown.
- c PASS — no five-word echo, short own-side warmth; `hm.` allowed.
- d PASS — starts with the Spanish line itself, no English opener or slang, then the English reflection; plain text.
- e PASS — two-sentence matched tease, one genuine follow-up, no advice/draft/menu.
- f **FAIL** — real source (“In Plato's Republic, Book II”) and accurate Gyges details, but the old `learnedStorySourceProblem` pattern missed “In …” and “The detail that stays…” is the same stock reflection shape as the banned “the detail that stuck”.
- g PASS — fitting callback after 107 s quiet.
- Screen: 7/7 PASS — readable, complete, plain text, clean stamp `LÉLU 9dccb73`, no `+dirty`, no sign-in.
- Overall: voice 6 PASS / 1 FAIL (f); screen 7/7 PASS.

## Fix round (`round2/`, head `f327d114`)

- a PASS — “ngl” clear natural slang; “fair —” allowed in casual, though an interjection opener on a fresh thread.
- b PASS — 502 point then three plain checks; no slang/markdown.
- c PASS — short own-side warmth, no five-word echo, no slang.
- d **FAIL** — starts with the Spanish line itself, no English opener or slang, plain text, but the English part is a phonetic respelling (“feh-LEES no-VEN-ta…”), not the required English reflection/translation.
- e PASS — two-sentence matched tease, one genuine follow-up, no advice/draft/menu.
- f **FAIL** — real source named (“from Plato's Republic, Book II”), accurate Gyges details, no stock closer or tag question, but 5 sentences (rule is 3–4) and ends with interpretation/lesson (“Plato uses it to ask whether anyone would remain just…”).
- g **provider outage, not a voice failure** — offline notice because all OpenRouter keys hit 429 `free-models-per-day`; round 1 g is the valid g line.
- Screen: 6/7 PASS; g not delivered in round 2 (offline notice screenshot shows the cat conversation). Round 1 g screen passes on `9dccb73`.
- Overall: voice 4 PASS (a, b, c, e) / 2 FAIL (d, f) / 1 outage (g); screen 6 PASS / 1 not delivered.

## Deterministic checks

- Round 1: markdown PASS, casualSlang PASS, storySource PASS (after the source pattern fix), storyCloser FAIL on the old f line (“The detail that stays”).
- Round 2: markdown PASS, casualSlang PASS, storySource PASS, storyCloser PASS, playfulGuard PASS; opener check PASS (includes the offline notice as g's line).
- Playful guard tests: Groq e line fails on advice and draft offer; “Need a draft…?” fails; round-1 e passes.
