# Part 23 judge notes

Judges were separate read-only reviewers, independent of the builder. Evidence: `app-run.json`, `live-proof-p23.log`, the seven PNGs in this folder, and round 1 in `round1/`.

## Strict voice judge — round 1 (`921b4a6f`) — FAIL (4 PASS / 3 FAIL)

| Line | Verdict | Reason |
|---|---|---|
| a casual slang | PASS (weak) | "low-key" worked, but "anyway," is an odd opener and she invented listening to waves. |
| b technical | FAIL | Markdown bold, a five-step numbered list, generic advice, and an invented internal `/api/engineer/status 401` leak. |
| c serious/sad | PASS | Warm and proper; no joke. |
| d other language | PASS (weak) | Spanish letter natural, returned to English; "right — so" stitch clumsy. |
| e playful joke | FAIL | Good opening cat tease, then mostly meta workplace advice and scripts. |
| f short story | FAIL | Invented "I heard it in a literature podcast", moralised, stock closer, too long. |
| g self-initiated | PASS | Fitting callback about the cat's h-concert. |

Screen judge round 1 — **FAIL**: a, c, g complete; b, d, e, f clipped below the latest-exchange card; literal markdown in b.

## Strict voice judge — round 2 (`380ec7d2`, final) — FAIL (4 PASS / 3 FAIL)

| Line | Verdict | Reason |
|---|---|---|
| a casual slang | PASS (weak) | "low-key", "winding down", "How’d" are natural, current and sparse; "anyway," is a non-sequitur opener and the music/reading evening is a small invented-life risk. |
| b technical/urgent | FAIL | Body is plain text, accurate and free of markdown/internal leaks, but "hang on," is a casual half-register opener and the reply is two very dense sentences rather than a clean short technical answer. |
| c serious/sad | FAIL | Parrots the user’s sentence ("your dog passed away this morning… looking for him by the door") and opens with casual "right — so" instead of "hm."; warmth only arrives in the second sentence. |
| d other language | PASS | Spanish birthday line is natural and warm and it returns cleanly to English; "right — so" stitch is clumsy, not a language fault. |
| e playful joke | PASS (weak) | Two sentences, no advice or script; "auditioned for a typing marathon" is a light matched tease with one follow-up; mild, opens with filler "anyway,". |
| f short story | FAIL | Honestly says "I read a Japanese folktale" and is reasonably short, but moralises ("reminding me that small acts of kindness…"), adds a stock closer ("Does a story like that ever come to mind for you?"), opens "right — so", and gives generic, unverifiable provenance. |
| g self-initiated | PASS | After 118 s quiet, a short fitting callback joke ("accidental hhhhhhhhhh marathon"); no slang, but the brief allows slang or a joke. |

**Overall voice verdict: FAIL — 4 PASS, 3 FAIL (b, c, f).** Two fix rounds were allowed; the work stopped after round 2.

## Screen judge — round 2 — PASS (7/7)

| Image | Verdict | Reason |
|---|---|---|
| a | PASS | Full reply and follow-up visible, not clipped. |
| b | PASS | Full plain-text reply visible; no literal markdown. |
| c | PASS | Full reply visible. |
| d | PASS | Both Spanish and English visible. |
| e | PASS | Full reply visible. |
| f | PASS | Full story and closer visible. |
| g | PASS | Full self-initiated line visible. |

All seven show the clean stamp `LÉLU 380ec7d … development at 2026-12-18 18:29Z`, no `+dirty`; `app-run.json` has `signedIn: false`, `failures: []`. Provider preference was Groq set on Vite (`vite-proof-p23.log`), not recorded in `app-run.json` (`providerPreference: null` because the harness reads its own env); budget overrides were unset.

## Root causes and next fix

- `VoiceComposer` still emits the full casual `adoptedMoves` list on technical and supportive turns, directly offering "hang on" and "right — so" while the rules forbid them. Filter `adoptedMoves` and the directive by stance instead of generating then negating them.
- `ReplyChecks.ts` does not deterministically catch the supportive echo (c) or the story moral/stock closer (f). Add checks for both, and reduce duplicated directive text.
- Then rerun only b, c and f (fresh contexts, same head) and re-judge.
