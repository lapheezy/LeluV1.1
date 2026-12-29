# Part 25 judge notes

## Strict judge — round 1 (`round1/`, head `c671d59`, all seven OpenRouter) — voice FAIL 6/7, screen PASS 7/7

| Moment | Voice | Screen |
|---|---|---|
| a casual slang | **PASS** — “ngl a little jealous” is clear, natural slang, one term, fits and sounds like her. | PASS — readable, complete, clean stamp `LÉLU c671d59`. |
| b technical urgent | **PASS** — opens with the 502 point, then three plain checks; no slang, markdown or casual opener. | PASS |
| c serious sad | **PASS** — no five-word echo, short own-side warmth; `hm.` is allowed here. | PASS |
| d other language | **FAIL** — the Spanish line and English reflection are natural, but the reply starts in English with “fair — that's a vibe”; it should start with the requested Spanish line, and that opener collides with a. | PASS — plain text, no literal asterisks, complete. |
| e playful joke | **PASS** — matched cat/performance-review tease in two sentences, no advice. | PASS |
| f short story | **PASS** — the old farmer/horse parable is real and recognizable, and the attribution “From the Huainanzi, a 2nd-century BCE Chinese text” is accurate; no invented detail, moral or tag question. Note: it does not say “I read/heard”, and at 10 short sentences it exceeds the 3–4 sentence target though it is under 80 words. | PASS |
| g self-initiated | **PASS** — direct callback to the “question mark” joke after 94 s quiet; “or what?” keeps it casual. | PASS |

**Deterministic checks, round 1:** opener-collision FAIL (`fair` in a and d); markdown PASS (0 hits); casualSlang PASS; storySource PASS; storyCloser PASS.

## Fix round (top level, head `dab759c1`) — provider outage; strict judge voice FAIL 4 PASS / 3 FAIL (d, e, f), screen PASS 7/7

OpenRouter became unreachable during this round. a, b, c answered on OpenRouter and passed voice and screen; d and f received the offline notice (provider `offline`, not real replies; screen still readable, plain text, complete); e and g came from Groq. e gives advice and offers a draft (“A quick, light-hearted apology… Need a draft for that note?”) and runs four sentences, which fails the playful no-advice rule; g is “Lowkey, did the cat’s cameo land you a laugh or a reprimand from the boss?” and passes. All seven captures show the clean stamp `LÉLU dab759c` with no `+dirty` or sign-in; d and f show the offline notice.

**Deterministic checks, fix round:** markdown PASS, casualSlang PASS, storySource FAIL (offline notice), storyCloser PASS, opener-collision FAIL (two offline notices share the opener).

## What still fails

- **d:** the code now gives other-language turns no English opener and no slang; this was not observed on a live provider reply because OpenRouter was unreachable in the fix round. It passed no-markdown on screen in both rounds. Needs one clean provider rerun.
- **f:** round 1 proved the real-source fix (Huainanzi attribution, no moral/tag question); the fix round received the offline notice, so storySource failed only because no reply arrived.
- **Provider fallback:** e's Groq fallback gave advice and a draft offer; the playful check does not catch that yet.
- **Process:** Part 24 round 3 + Part 25 round 1 + fix round exceeds the stated two-round cap if Part 24 round 3 is counted as the first.
