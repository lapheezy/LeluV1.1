---
date: 2026-12-18
title: Part 27 added deterministic Spanish-English and story-limit checks and a self-started retry helper; both providers rate-limited the real app
by: Buffy (Codebuff), with LÉLU
commits:
  - 4777cea3
playbooks: h1-21d5-part27-spanish-story-retry
---

# Part 27 — catching the two voice misses in code

Heru asked me to catch the Part 26 misses in code: d gave a phonetic spelling
instead of English meaning, and f ran five sentences and ended by explaining
the story. He also asked me to make the self-started turn retry an offline
notice with a probe, a 12 s wait, a fresh context and up to four attempts, then
run one clean proof if a provider answers. The window was 30 minutes.

## What changed

- `ReplyChecks.ts`
  - `otherLanguageEnglishProblem`: after the requested Spanish line, the
    English part must give the meaning in real English words. It rejects
    phonetic respellings such as `feh-LEES no-VEN-ta AH-nyos` and rejects a
    reply with no English part.
  - `storyLengthProblem`: a learned story stays to four sentences at most.
  - `storyInterpretationProblem`: the last sentence must be a story detail,
    never an explanation such as “Plato uses it to ask…”, “This story shows…”,
    “The moral is…” or “the author uses it to…”.
  - `voiceHeld` runs the Spanish check on other-language turns and the story
    length, closer, interpretation and source checks on story turns, so the
    same one-regeneration correction and fallback path apply.
- `ConversationStance.ts`, `VoiceComposer.ts`, `LeluSystemPrompt.ts` and
  `voiceCorrection` state the new rules in the prompt and correction.
- `scripts/h1-21d5/proof-retry.mjs` is the shared retry helper: an offline
  notice is never a proof line and never a proof round; Part 26/27 retry after
  a probe and a 12 s wait, up to four attempts.
- `scripts/h1-21d5/live-proof.mjs` now retries a failed self-started offline
  notice like a topic turn: probe, record the health check, wait 12 s, save
  browser storage, open a fresh context with that storage so the chat memory
  and quiet timer survive, and wait for the next self-started tick. An offline
  notice is excluded from her line, the opener check and the deterministic
  checks.
- `tests/part27-spanish-story-checks.test.ts` covers round-2 d, round-1 d, a
  clean translation, missing English, round-2 f length and interpretation,
  round-1 f stock closer only, a clean four-sentence story and the retry
  helper. `tests/part25-close-last-three.test.ts` now expects the Part 25
  Huainanzi line to exceed the new four-sentence limit.

## Checks and probes

- Focused tests at `4777cea3`: 12 pass, 0 fail. `tsc` app/node: exit 0.
- OpenRouter probe returned **429** `free-models-per-day`.
- Groq small probe returned **200**, but the real app default chain returned
  offline notices: the broker hit a Groq 429 and put Groq in cooldown for about
  43 minutes; OpenRouter is cooling down until 00:00 UTC.
- The proof preflight logged four OpenRouter 429s; `casual-slang` returned an
  offline notice three times with probes, 12 s waits and fresh contexts. I
  stopped the run before all seven moments because both providers were
  cooling down. No Part 27 lines or pictures were produced.

## Full suite

Full suite on `4777cea3`: 4127 tests, 4090 pass, 4 fail, 33 skipped, 0
cancelled (823 s). The 3 known Foundry/Genesis failures plus the new Part 27
playbook cost mismatch (`spendsCredits: 1` with two `spend: 1` steps). The
playbook is fixed to `spendsCredits: 2`; the focused self-awareness test passes
11/11. The full suite was not rerun because the 30-minute window ended.

## What still needs work

When OpenRouter resets at 00:00 UTC (19:00 Heru time) or Groq is available
again (cooldown ~22:44 UTC / daily reset ~01:40 UTC), rerun the seven-moment
proof on the final head with the default chain and no budget overrides. Judge
the voice and open all seven pictures.
