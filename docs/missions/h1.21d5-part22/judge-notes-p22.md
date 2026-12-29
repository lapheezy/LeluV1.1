# Part 22 judge notes

Judges were separate read-only agents, independent of the builder. Evidence:
`docs/missions/h1.21d5-part22/app-run.json`, `live-proof-p22.log`, and the six
PNG captures in the same folder.

## Strict voice judge — PASS

Rule: read each line as a strict friend texting; a standard-assistant reply or
generic comfort fails. Reject stock sympathy/celebration, hollow restating,
forced slang, and fragments where a complete sentence/question is required.

| # | Moment | Exact line | Move | Verdict |
|---|---|---|---|---|
| 1 | Project question | right — so check the form's `action` attribute and method first, then open the network tab and submit again to see if the request even fires and what the response code is. | `right — so` | **PASS** |
| 2 | Bad day | hm. that rent increase lands hard when you're already stretched thin. | `hm.` | **PASS (weakest)** |
| 3 | Small win | huh — that lamp found its person. what did the buyer say when they saw it? | `huh` | **PASS** |
| 4 | Self-initiated opening (108 s quiet) | hm. still thinking about that lamp — how did it feel when they said yes? | `hm.` | **PASS** |
| 5 | Reply inside that thread | right — so it found a home. that's the good part.<br><br>what city? | `right — so` | **PASS** |

Checks:

- Adopted move in every line: 5/5. Sequence: `right — so`, `hm.`, `huh`, `hm.`, `right — so`; no move twice in a row.
- New-thread opening contains only `hm.` / `huh` / `hang on`: `hm.` only; grounded in the lamp sale; no invented notification, person, time, object, handover or money.
- Self-initiated reply is a complete sentence plus a real question (`what city?`), uses the user's detail (another city), not a fragment.
- No stock reaction, "congrats", advice list, offer of help or standard-assistant preamble.

Recorded weaknesses (do not reach the fail bar):

- Line 2 paraphrases both halves of the user's message ("rent increase" ≈ raised rent, "stretched thin" ≈ wiped out), so it is closer to reflection than fresh warmth.
- Line 5's `right — so` is slightly forced as a reaction to news and reuses the move from line 1 (not consecutively).
- Line 1 is a long single sentence and shows backticks literally on the card (display nit).

**Fix round needed: No. Final verdict: PASS.**

## Screen judge — PASS, with minor caveats

| Image | Visible line matches `app-run.json` | Verdict |
|---|---|---|
| `chat-1-project.png` | exact project reply; clean stamp `LÉLU cf54940`; no `+dirty` | **PASS** |
| `chat-2-bad-day.png` | exact bad-day reply; clean stamp | **PASS** |
| `chat-3-small-win.png` | exact small-win reply; clean stamp | **PASS** |
| `self-initiated.png` | solo opening exact; record `delivered`, `quietMs 108045`; clean stamp | **PASS** |
| `self-initiated-reply.png` | user reply + her reply exact, two paragraphs; clean stamp | **PASS** |
| `full-thread.png` | Chat Universe window with all three exchanges in order; clean stamp | **PASS** |

Checks:

- All six captures inspected; readable 1440×900 PNGs; no offline notice; no sign-in prompt or gate visible.
- Footer stamp in every image: `LÉLU cf54940 · freebuff/2d4eb23678b614abecb0a95e · development · built 2026-12-18 00:06Z`; matches the Vite build log; no `+dirty`.
- `app-run.json` has `failures: []`, `signedIn: false`, `budgetOverrides: null`.
- `live-proof-p22.log` shows all five OpenRouter replies, the self-initiated record, and the full-thread capture.
- Copies in `docs/missions/h1.21d5-part22/` are byte-identical to the Part 19 outputs (SHA-256 match).

Caveats:

- First five images show the latest exchange card, not the whole thread; the first user bubble is clipped at the top of `full-thread.png` (the second and third exchanges and all three replies are fully visible).
- Line 1 shows literal backticks on the card; styled as inline code in the full-thread view. Cosmetic only.
- The provider name is not shown in pixels; OpenRouter for all five lines is evidenced by `app-run.json` and `live-proof-p22.log`.
- The optional sign-in card is removed by the harness for clean shots; no credentials or sign-in appear.
- The sky is held at plain deep-space for captures, as recorded in `app-run.json`; atmosphere label widgets remain visible.

**Final verdict: PASS, with minor caveats.**
