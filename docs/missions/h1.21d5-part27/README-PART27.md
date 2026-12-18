# Part 27 — catch the Spanish and story misses in code, retry the self-started turn, then one clean run if a provider answers

**Status: partial. The Spanish-then-English check, the story length/last-sentence checks and the self-started retry helper are in and pass focused tests and typechecks. OpenRouter's live probe returned 429 (`free-models-per-day`), Groq's small probe returned 200, but the real app's default chain returned offline notices: the broker hit a Groq 429 and put Groq in cooldown for about 43 minutes while OpenRouter is cooling down until 00:00 UTC. The clean seven-moment proof did not complete, so there are no Part 27 moment lines or pictures.**

## 1. What changed

- `src/core/identity/voice/ReplyChecks.ts`
  - **Spanish-then-English check** (`otherLanguageEnglishProblem`): after the requested Spanish line, requires an English part with real English words that give the meaning or a short reflection. Rejects phonetic respelling (hyphen-split syllables and capitals inside words such as `feh-LEES`, `no-VEN-ta`, `AH-nyos`, `a-BWEH-la`) and rejects a reply with no English part. Wired into `voiceHeld` for `otherLanguage` turns, so it shares the one-regeneration correction flow and the fallback provider path.
  - **Story sentence limit** (`storyLengthProblem`): a learned story must be four sentences at most.
  - **Story last-sentence rule** (`storyInterpretationProblem`): the last sentence must tell the story's own detail, not explain what it means. Rejects endings such as “Plato uses it to ask whether…”, “This story shows…”, “The moral is…”, “The author uses it to…” and any “uses it to ask/show/teach/…” sentence. The named-source rule stays.
  - `voiceHeld` checks story length, closer, interpretation and source in that order. Round-1 Part 26 f fails only on the stock closer; round-2 Part 26 f fails length (5 sentences) and interpretation.
- `src/core/identity/voice/ConversationStance.ts`, `VoiceComposer.ts`, `src/providers/LeluSystemPrompt.ts`: prompt rules now require an English translation/reflection after the requested line (never a phonetic respelling, never omit the English part), at most four story sentences, and a last sentence that is a story detail (not “Plato uses it to ask…”, “This story shows…”, “The moral is…” or “the author uses it to…”).
- `scripts/h1-21d5/proof-retry.mjs`: shared retry helper (`isOfflineNotice`, `isProofLine`, `retryDecision`, `MAX_PROOF_ATTEMPTS = 4`, `RETRY_WAIT_MS = 12000`). An offline notice is never a proof line and never a proof round.
- `scripts/h1-21d5/live-proof.mjs`
  - Part 27 is included in fresh contexts, preflight, deterministic checks and retry decisions.
  - Topic turns use the shared retry helper: probe, wait 12 s, fresh context, up to 4 attempts.
  - Self-started turns now retry the same way: when the failed record is an offline notice, probe, record a `during` health check, wait 12 s, save browser storage, open a fresh context with that storage so the recent chat memory is kept, and wait for the next self-started tick, up to 4 attempts. An offline notice is excluded from the opener and deterministic checks and from her line.
  - `part25Checks` now also records `storyLength`, `storyInterpretation` and `otherLanguageEnglish`.
- `tests/part27-spanish-story-checks.test.ts`: round-2 d fails on phonetic respelling; round-1 d and a clean translation pass; a reply with no English part fails; round-2 f fails on both length and interpretation; round-1 f fails only on the stock closer; a clean four-sentence telling passes; the retry helper retries an offline notice with a 12 s wait up to 4 attempts and never treats it as a proof line.
- `tests/part25-close-last-three.test.ts`: updated for the new four-sentence rule — the Part 25 Huainanzi line names its source but now exceeds the limit.

## 2. Live probes and provider state

`docs/missions/h1.21d5-part27/probes.log`:

- **OpenRouter** (`OPENROUTER_API_KEY_7`, `nvidia/nemotron-3-ultra-550b-a55b:free`, `say ok`): **HTTP 429** — `Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000 free model requests per day`.
- **Groq** (`GROQ_API_KEY_1`, `openai/gpt-oss-120b`, `say ok`): **HTTP 200** — a real completion came back.

The real app default chain still could not answer. The Vite broker reported:

- OpenRouter: `CAPACITY_LIMITED`, last failure 429, retry at 00:00 UTC.
- Groq: `CAPACITY_LIMITED`, last failure 429 (`lastFailureStatus: 429`, `retryAfterSeconds: 2559`, about 43 minutes from 22:01 UTC).

The proof preflight logged four OpenRouter `UNREACHABLE status=429` results (`live-proof-p27.log`). The first moment (`casual-slang`) returned an offline notice three times; each time the harness probed OpenRouter, waited 12 s and retried in a fresh context. The run was stopped before a full seven-moment pass because both providers were cooling down. No moment lines or pictures were produced, and the run is not counted as a clean round.

## 3. Checks

- Focused tests on final head `4777cea3` (`docs/missions/h1.21d5-part27-focused.log`): **12 pass, 0 fail** (Part 27, Part 26, Part 25, Part 24).
- `npx tsc -p tsconfig.app.json --noEmit`: exit 0 (`tsc-app-p27.log`).
- `npx tsc -p tsconfig.node.json --noEmit`: exit 0 (`tsc-node-p27.log`).
- Full suite on final head `4777cea3` (`full-suite-p27.log`, exit 1, 823 s): **4127 tests, 4090 pass, 4 fail, 33 skipped, 0 cancelled**. Failures: the 3 known Foundry/Genesis tests (`foundry-m25c.test.ts`, `foundry.test.ts`, `genesis-interface.test.tsx`) plus `tests/self-change-awareness.test.ts` — the new Part 27 playbook declared `spendsCredits: 1` while two steps had `spend: 1`. The playbook was changed to `spendsCredits: 2` after the suite; the focused self-awareness test passes 11/11 (`self-awareness-p27.log`). The full suite was not rerun because the 30-minute window ended.

## 4. What still needs work

- Wait for OpenRouter's daily reset at 00:00 UTC (19:00 Heru time) or Groq's cooldown/daily reset (~22:44 UTC / 17:44 Heru for the cooldown, or 01:40 UTC / 20:40 Heru for the daily limit). Then run the clean seven-moment proof on the final head with the default chain and no budget overrides, open all seven pictures, and judge voice and screen.
- Known 3 Foundry/Genesis full-suite failures remain if the suite shows only them.

## 5. Files

- `README-PART27.md`, `probes.log`, `live-proof-p27.log`, `vite-proof-p27.log`
- `focused-tests-p27.log` (also at `docs/missions/h1.21d5-part27-focused.log`), `tsc-app-p27.log`, `tsc-node-p27.log`, `full-suite-p27.log`
