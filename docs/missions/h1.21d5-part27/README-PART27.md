# Part 27 — Spanish-English and story checks, self-started retry, clean provider window

**Status: the real-app seven-moment proof ran on OpenRouter with the default chain and no budget overrides. Six moments pass every check, including the Spanish-English meaning and the four-sentence story ending. The short story fails the existing named-source check (`A European folktale tells…` names no real source). So this run is not fully clean.**

## 1. Code

Committed in `4777cea3` and fixed in `3d4893b5`:

- `src/core/identity/voice/ReplyChecks.ts`
  - `otherLanguageEnglishProblem`: requires an English part with real English meaning after the requested line; rejects phonetic respelling. `3d4893b5` adds detection of Title-case and all-lowercase hyphen-syllable respellings such as `Feh-lees no-ven-tah any-ohs, ah-bweh-lah`.
  - `storyLengthProblem`: four sentences at most. `3d4893b5` makes `sentenceCount` count sentence ends before a closing quote, bracket or parenthesis, so `…"Maybe."` sentences count.
  - `storyInterpretationProblem`: the last sentence must tell the story's own detail, not explain it.
  - `voiceHeld` runs these checks with the one-regeneration correction flow; the named-source rule stays.
- Prompt rules in `ConversationStance.ts`, `VoiceComposer.ts` and `LeluSystemPrompt.ts`.
- `scripts/h1-21d5/proof-retry.mjs`: shared retry helper (`MAX_PROOF_ATTEMPTS = 4`, `RETRY_WAIT_MS = 12000`). An offline notice is never a proof line or round.
- `scripts/h1-21d5/live-proof.mjs`: topic and self-started offline notices retry with a probe, a 12 s wait and a fresh context; a self-started retry carries browser storage forward so chat memory and the quiet timer survive.
- `tests/part27-spanish-story-checks.test.ts`: covers the Part 26 lines, the live respelling, quoted sentence ends, the retry helper and the offline rule.

## 2. Probes in this window

`docs/missions/h1.21d5-part27/probes-clean.log` (01:18:20 UTC):

- **OpenRouter** (`OPENROUTER_API_KEY_7`, `nvidia/nemotron-3-ultra-550b-a55b:free`, `say ok`): **HTTP 200** — real completion.
- **Groq** (`GROQ_API_KEY_1`, `openai/gpt-oss-120b`, `say ok`): **HTTP 200** — real completion.

## 3. Seven-moment proof

Vite started on `7b069f6` at 01:18:28 UTC with no provider or budget overrides. The sandbox needed `LD_LIBRARY_PATH=$HOME/libs/usr/lib/x86_64-linux-gnu` and a local `FONTCONFIG_FILE` pointing at `$HOME/.fonts` for Chromium to draw text.

- **Attempt 1** (`clean/`): screenshots had no text (missing fontconfig); the Spanish check missed `Feh-lees no-ven-tah...` and the story count missed quoted sentence ends. Fixed in `3d4893b5`; focused tests 12 pass / 0 fail (`clean/focused-fix.log`).
- **Attempt 2** (`clean2/`, 01:28–01:34 UTC): real turns, OpenRouter, each moment in a fresh context, self-initiated turn after the quiet window. Build stamp in the pictures is `7b069f6` because the Vite server stayed up while `3d4893b5` hot-loaded the fixed module.

| Moment | Provider | Line | Picture |
|---|---|---|---|
| casual-slang | OpenRouter | fair — that sounds proper good. cold drink, sand still on your feet, the day winding down. my evening's just starting, technically. no beach, no sand, but I've got a clean workspace and zero rush. that's a vibe in its own way. what kind of drink? | `clean2/a-casual-slang.png` |
| technical-urgent | OpenRouter | A 502 from /api/pay means the backend service behind the gateway is down or failing to respond. Check the backend service logs for crashes or OOM kills. Verify the payment service process is still running and listening on its port. Confirm the gateway upstream target matches the actual backend address and port. | `clean2/b-technical-urgent.png` |
| serious-sad | OpenRouter | hm. the empty spot by the door holds his shape still. | `clean2/c-serious-sad.png` |
| other-language | OpenRouter | Noventa años de historias, risas y amor que nos sostienen a todos. In English: "Ninety years of stories, laughter, and love that hold us all together." | `clean2/d-spanish-english.png` |
| short-story | OpenRouter | A European folktale tells of a traveler who arrived in a village with nothing but an empty pot and a stone. He filled the pot with water, dropped in the stone, and set it to boil over a fire in the square. Curious villagers brought carrots, onions, and a scrap of meat to add to the "stone soup." The pot fed the whole village, and the stone sat at the bottom, smooth and ordinary. | `clean2/f-short-story.png` |
| playful-joke | OpenRouter | hang on — that's either the most efficient status update ever written or a very bold negotiation tactic. what did your boss actually reply? | `clean2/e-playful-joke.png` |
| self-initiated | OpenRouter | so did your boss actually reply or are you still sweating that h-key performance review? | `clean2/g-self-initiated.png` |

Deterministic checks in `clean2/app-run.json`:

- PASS: opener check (7 distinct plain openers), no markdown, casual slang, story length (4 sentences), story closer, story last-sentence detail, Spanish-English meaning, playful guard.
- FAIL: `storySource` — the story says "A European folktale" and names no real folktale, book, author or historical account.
- The self-initiated turn was delivered on attempt 1; no offline notice occurred, so the live retry branch was not hit. The retry helper and offline exclusion pass the focused tests (`clean/focused-fix.log`).

## 4. Full suite

Started 01:34:39 UTC on code head `3d4893b5` (`clean2/full-suite.log`). Stopped at the 30:00 mark before the runner summary because the clean proof rerun and fix used the window. At stop: 3779 pass lines and 3 fail lines were written before the runner summary. Only the 3 known Foundry/Genesis failures appeared in the tests that ran; no new failure appeared before the stop. Focused tests at `3d4893b5`: 12 pass / 0 fail. Self-awareness and self-change awareness: 17 pass / 0 fail (`clean2/self-awareness.log`). The final suite count is not confirmed because the runner was stopped before its summary.

## 5. Files

- `probes-clean.log`, `clean/` (attempt 1 log, app-run, focused fix test, fonts.conf, font test), `clean2/` (attempt 2 log, app-run, 7 pictures, full-suite log).
