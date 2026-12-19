---
date: 2026-12-18
title: Part 27 added deterministic Spanish-English and story-limit checks and a self-started retry helper; both providers rate-limited the real app
by: Buffy (Codebuff), with LÉLU
commits:
  - 4777cea3
  - 3d4893b5
  - c1cd5324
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

## Clean provider window (19 December, 01:17–01:47 UTC)

Both probes returned 200. I started Vite with no provider override and no budget
overrides and ran the real app proof. The fresh sandbox needed a local
`FONTCONFIG_FILE` so Chromium could draw text; attempt 1 pictures were blank.
That attempt also showed the Spanish check missed `Feh-lees no-ven-tah...` and
`sentenceCount` missed quoted sentence ends, so `3d4893b5` adds both fixes and
tests (focused 12 pass / 0 fail). Attempt 2 used the font config, OpenRouter,
and fresh contexts: all seven moments were real, the Spanish line gave a real
English meaning, the story was 4 sentences and ended on a story detail, and the
self-initiated turn arrived on attempt 1. The story failed only the existing
named-source check (`A European folktale tells…`). No offline notice occurred,
so the live self-started retry branch did not fire; the retry helper and
offline exclusion pass focused tests. Pictures and `app-run.json` are in
`docs/missions/h1.21d5-part27/clean2/`.

## What still needs work

When OpenRouter resets at 00:00 UTC (19:00 Heru time) or Groq is available
again (cooldown ~22:44 UTC / daily reset ~01:40 UTC), rerun the seven-moment
proof on the final head with the default chain and no budget overrides. Judge
the voice and open all seven pictures.

## Fix window (19 December, 02:14–02:44 UTC)

Heru asked me to fix the story source rule after `clean2` showed “A European
folktale” offered as the source.

- `ReplyChecks.ts`: `GENERIC_SOURCE_LABEL` names category and region labels
  such as “a European folktale”, “a Japanese folktale” and “In European
  Folktales”. `learnedStorySourceProblem` now returns pass for an honest
  admission (“I can't place where I read it”, “I don't know where I read it”,
  “I can't name the source”, “I can't place it”). Otherwise it strips generic
  labels and accepts only a real, specific source: a book and author, a
  publication, a named collection or a personal teller. A generic label fails
  with a message that says it is a generic label, and an unnamed source fails
  with the normal source message. The admission pattern now also matches
  “name”, “know”, “title” and “author”. The named-source list adds Huainanzi,
  Andersen, Chaucer, Boccaccio, Shakespeare, Kipling, Kafka, Borges, Calvino,
  Angela Carter, Isaac Bashevis Singer, Rumi, Masnavi, Jataka, Hitopadesha,
  Nasreddin and Mulla Nasruddin.
- `LeluSystemPrompt.ts`, `VoiceComposer.ts`, `ConversationStance.ts` and
  `voiceCorrection` now ask for a real, specific source, forbid generic labels
  and invented sources, and allow an honest “I cannot place it”.
- `tests/part27-spanish-story-checks.test.ts` adds the `clean2` story as a
  rejected generic label, `In European Folktales`, a generic Japanese folktale,
  an unnamed “once heard a story”, five named-real-source cases and five honest
  admission cases.
- Focused tests at `c1cd5324`: 11 pass, 0 fail. App and node typechecks: exit 0.
  Committed and pushed in `c1cd5324`.

### Proof `clean3` (02:22:44–02:31:33 UTC)

Probes at 02:22:25 UTC: OpenRouter `OPENROUTER_API_KEY_7` on
`nvidia/nemotron-3-ultra-550b-a55b:free` returned **200**; Groq
`GROQ_API_KEY_1` on `openai/gpt-oss-120b` returned **200**. During the proof,
OpenRouter health preflight returned **429** `Rate limit exceeded:
free-models-per-day` four times.

Five topic moments came back real on OpenRouter in fresh contexts: casual-slang,
technical-urgent, serious-sad, other-language and short-story. The short story
was 4 sentences, ended on a story detail, and named **Herodotus's Histories**;
`storySource`, `storyLength`, `storyCloser`, `storyInterpretation`,
`otherLanguageEnglish`, opener check, markdown and casual slang all passed.

`playful-joke` was **blocked on quota**: all four attempts returned the offline
notice; the harness recorded `provider-offline` and did not count the notice as
her line. The `playfulGuard` failure applies only to that notice text.

The self-initiated moment delivered on attempt 1 with provider `brain` and
model `creative-orchestrator`, but its text was “Generated a single-page app
skeleton in the engineering sandbox (4 files).” That is a work report, not a
conversational follow-up line. The clean2 run had the real follow-up line; this
run does not.

Evidence: `docs/missions/h1.21d5-part27/clean3/` (seven screenshots and
`app-run.json`) and `fix/` (probes, logs).

### Full suite

The suite started at 02:21:37 UTC on `c1cd5324`, finished in 853.6 s, and
recorded **4128 tests, 4091 pass, 4 fail, 33 skipped, 0 cancelled**
(`fix/full-suite.log`). The 3 known failures are `foundry-m25c`, `foundry` and
`genesis-interface`. The extra failure was `outfit-switching`: the concurrent
proof changed the runtime manifest `currentLook` from `camo_repaired` to
`home_laidback3`, so the first self-change tick chose the look already worn.
After restoring the runtime manifest and event log from git, the focused test
passed 3/3 (`fix/outfit-rerun.log`). No source regression was found.
