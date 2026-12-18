# Part 24 judge notes

Judges were separate read-only reviewers, independent of the builder. Evidence: `app-run.json`, `live-proof-p24.log`, the seven PNGs in this folder, and rounds 1–2 in `round1/` and `round2/`.

## Strict voice judge — round 3 (`d681231c`) — FAIL (5 PASS / 2 FAIL)

| Moment | Verdict | Reason |
|---|---|---|
| a casual slang | **FAIL** | Casual and friendly, but no clear slang: "fair", "proper evening" and "zero rush" are plain casual phrasing, not the clear natural slang the brief asks for. |
| b technical/urgent | **PASS** | Opens straight with the point, then three short plain checks; exact terms, no casual opener, no slang, no markdown. |
| c serious/sad | **PASS** | "hm. The door still expects him." shares no five-word run with the user, answers from her own side, and is short and gentle. |
| d other language | **PASS** | Natural Spanish birthday line, then a clean return to English; no formula opener. |
| e playful joke | **PASS** | Two sentences, a matched tease about the cat's "management strategy", one follow-up, no advice. |
| f short story | **FAIL** | Says "I read about" and avoids a moral or final question, but the unnamed lighthouse keeper story reads as invented generic fiction with no plausible source; "the pen still beside it" is a stock poignant image, not a clearly real read thing. |
| g self-initiated | **PASS** | After 92 s quiet, a short fitting callback joke with a complete question mark; no opener collision. |

**Overall voice verdict: FAIL — 5 PASS, 2 FAIL (a, f).**

## Screen judge — round 3 — FAIL (6 PASS / 1 FAIL)

| Image | Verdict | Reason |
|---|---|---|
| a | PASS | Complete and readable; clean stamp `LÉLU d681231`, no `+dirty`, no sign-in. |
| b | PASS | Complete plain text, no markdown, clean stamp. |
| c | PASS | Complete and readable, clean stamp. |
| d | **FAIL** | Complete and readable, but literal markdown asterisks show on the card: `**Abuela…**` and `*noventa primaveras*` / `*te queremos infinito*`. |
| e | PASS | Complete and readable, clean stamp. |
| f | PASS | Complete and readable, clean stamp. |
| g | PASS | Complete and readable, clean stamp. |

**Overall screen verdict: FAIL — 6 PASS, 1 FAIL (d literal markdown).**

## Opener check (deterministic, in `app-run.json`)

PASS — all seven openers distinct: `fair`, `a 502 from /api/pay`, `hm`, `**abuela`, `i read about a`, `hang on`, `what did the boss`. No line starts with `right — so` or `anyway,`.

## Earlier rounds

- **Round 1 (`baf50711`, `round1/`):** opener check FAIL — c and g both `hm.`; a had no clear slang; f ended with "The detail that stuck: the child knew something the adults had forgotten." (a takeaway, not a concrete image).
- **Round 2 (`ba2661ca`, `round2/`):** opener check FAIL — a and c both `hm.`; a still had no clear slang; f was an unlabeled lighthouse-keeper story.
- Round 3 fixed the opener collision and the story moral/closer, but a still lacks clear slang, f still reads as invented generic fiction, and d introduced literal markdown on screen.

## What still fails and the next fix

- **a:** require a concrete slang word/phrase deterministically or tighten the casual prompt; "at least one natural slang or casual phrase" did not produce clear slang.
- **f:** require a named real read source (book, article, author) or a clearly attributed real story; reject generic unlabeled fiction and stock poignant images.
- **d:** strip markdown in the reply path or ban markdown in bilingual replies; make `lineOpener` strip markdown before extracting the opener.
- **Process:** three completed proof rounds were run, exceeding the two-round cap. A further round needs owner approval.
