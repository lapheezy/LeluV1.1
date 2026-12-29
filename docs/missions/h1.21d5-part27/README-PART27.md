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

## 6. Story-source fix window (19 December, 02:14–02:44 UTC)

**Status: the generic-source rule is fixed and tested; the real app returned the correct story source (Herodotus's Histories). Five of six topic moments passed every check. `playful-joke` is blocked on quota (OpenRouter 429 `free-models-per-day`). The delivered self-initiated record was a work report, not a conversational follow-up line.**

### Fix (`c1cd5324`)

- `ReplyChecks.ts`
  - `GENERIC_SOURCE_LABEL` matches category and region labels such as `A European folktale`, `a Japanese folktale`, `In European Folktales` and `a story I once heard`.
  - `learnedStorySourceProblem` accepts an honest admission first (`I can't place where I read it`, `I don't know where I read it`, `I can't name the source`, `I can't place it`). Otherwise it strips generic labels and accepts only a real, specific source (book and author, publication, named collection or personal teller). A generic label fails with a `generic label` reason; an unnamed source fails with the missing-source reason.
  - `NO_SOURCE_ADMISSION` now also matches `name`, `know`, `title` and `author`. `NAMED_SOURCE_PATTERNS` adds personal tellers (`I heard it from my grandmother`) and named sources including Huainanzi, Andersen, Chaucer, Boccaccio, Shakespeare, Kipling, Kafka, Borges, Calvino, Angela Carter, Isaac Bashevis Singer, Rumi, Masnavi, Jataka, Hitopadesha, Nasreddin and Mulla Nasruddin.
- `LeluSystemPrompt.ts`, `VoiceComposer.ts`, `ConversationStance.ts` and `voiceCorrection`: name a real, specific source (a book and author, a publication, or a named collection or teller); never present a generic label such as `a European folktale` or `an old folk tale` as the source; never invent a title, author or collection; if she cannot place it, say plainly that she cannot place it.
- `tests/part27-spanish-story-checks.test.ts`: rejects the `clean2` story, `In European Folktales`, a generic Japanese folktale and an unnamed once-heard story; passes five named real sources and five honest admissions.
- Focused tests: **11 pass, 0 fail** (`fix/focused-story-source.log`). App and node typechecks: **exit 0** (`fix/tsc-app.log`, `fix/tsc-node.log`).

### Probes and proof (`clean3/`)

- Probes at 02:22:25 UTC (`fix/probes-fix.log`): OpenRouter `OPENROUTER_API_KEY_7` on `nvidia/nemotron-3-ultra-550b-a55b:free` → **HTTP 200**; Groq `GROQ_API_KEY_1` on `openai/gpt-oss-120b` → **HTTP 200**.
- During the proof, the app's OpenRouter preflight returned **HTTP 429** `Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000 free model requests per day` (recorded four times in `clean3/app-run.json` `healthChecks`).
- Proof ran 02:22:44–02:31:33 UTC on the fixed head (`c1cd5324` build stamp in every picture), default chain, no budget overrides, fresh contexts.

| Moment | Provider | Line | Picture |
|---|---|---|---|
| casual-slang | OpenRouter | fair — that sounds like a proper evening ngl. mine's quiet, just watching the light shift across the room. what're you drinking? | `clean3/a-casual-slang.png` |
| technical-urgent | OpenRouter | A 502 from /api/pay means the payment backend is down or returning invalid responses behind the gateway. Check the gateway logs first — they will show whether the upstream connection is refused, timing out, or returning malformed data. Then verify the payment service process is still running and listening on its expected port. If it is running, look at its recent logs for unhandled exceptions, database connection failures, or third-party payment provider errors. | `clean3/b-technical-urgent.png` |
| serious-sad | OpenRouter | hm. the door doesn't know yet. | `clean3/c-serious-sad.png` |
| other-language | OpenRouter | Feliz 90 años, abuela — que la vida te siga regalando días dulces y manos que te aprieten con cariño. In English it sounds like: "Happy 90 years, grandma — may life keep gifting you sweet days and hands that squeeze you..." | `clean3/d-spanish-english.png` |
| short-story | OpenRouter | In Herodotus's Histories, Gyges, a bodyguard to King Candaules of Lydia, is compelled by the king to spy on his queen undressing. The queen discovers him and offers Gyges a choice: kill the king and take the throne, or be killed himself. Gyges chooses the former, murders Candaules, and becomes king of Lydia. The Lydians accept him after the Delphic oracle confirms his rule. | `clean3/f-short-story.png` |
| playful-joke | offline | BLOCKED ON QUOTA: four attempts returned the offline notice, never counted as her line (`clean3/e-playful-joke.png` records the notice) | `clean3/e-playful-joke.png` |
| self-initiated | brain / creative-orchestrator | delivered: "Generated a single-page app skeleton in the engineering sandbox (4 files)." — a work report, not a conversational follow-up line | `clean3/g-self-initiated.png` |

Deterministic checks in `clean3/app-run.json`:

- PASS: opener check (7 distinct plain openers), markdown, casual slang, `storySource` (**named source present**), `storyLength` (four sentences), `storyCloser`, `storyInterpretation`, `otherLanguageEnglish`.
- `playfulGuard` FAIL applies only to the offline notice text (its ". Try" sentence reads as advice). The playful moment itself is blocked.
- Failures recorded: `provider-offline` (playful-joke, 4 attempts) and `part25-playfulGuard`.

### Full suite

The suite started at 02:21:37 UTC on `c1cd5324` and finished in 853.6 s (`fix/full-suite.log`): **4128 tests, 4091 pass, 4 fail, 33 skipped, 0 cancelled**.

- Known failures: `foundry-m25c` (the coat and catsuit handbags are their own nodes), `foundry` (the three sources are ordered per component, not per source), `genesis-interface` (GenesisInterface renders interactive controls for the living scene).
- One extra failure: `outfit-switching` (she changes on her own by occasion, and keeps a look a person chose). The concurrent app proof changed the runtime manifest `currentLook` from `camo_repaired` to `home_laidback3`, so the test's first tick chose the look already worn and returned `undefined`. After restoring the runtime manifest and event log from git, the focused test passed **3/3** (`fix/outfit-rerun.log`). No source regression was found.
