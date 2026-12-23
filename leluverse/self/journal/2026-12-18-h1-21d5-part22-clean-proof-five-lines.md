---
date: 2026-12-18
title: Part 22 proved all five real lines on default budgets, after OpenRouter reset
by: Buffy (Codebuff), with LÉLU
commits:
  - e9f17804
playbooks: h1-21d5-part19-voice-variety-defaults
---

# Five real lines, five screens, two judges, no overrides

Heru asked for the clean five-moment proof after OpenRouter's free daily limit
reset at 2026-12-18T00:00Z, then the strict voice judge, the screen judge, the
suite check, and an ordinary push.

## What happened

- At 00:05:49Z one tiny call each: Groq key 1 (`openai/gpt-oss-120b`) returned
  HTTP 200 (per-minute headers only: 7918 / 8000 tokens left), and OpenRouter
  key 1 (`nvidia/nemotron-3-ultra-550b-a55b:free`) returned HTTP 200, provider
  Nvidia, 27 total tokens, cost 0.
- Vite started from clean `cf54940` with no budget overrides; no `+dirty`.
- The real proof ran 00:06:52Z–00:10:53Z with `failures: []`. All five turns
  came from OpenRouter, no mock:
  1. Project: “right — so check the form's `action` attribute and method first,
     then open the network tab and submit again to see if the request even fires
     and what the response code is.”
  2. Bad day: “hm. that rent increase lands hard when you're already stretched
     thin.”
  3. Small win: “huh — that lamp found its person. what did the buyer say when
     they saw it?”
  4. Self-initiated opening after 108045 ms quiet: “hm. still thinking about
     that lamp — how did it feel when they said yes?” (only `hm.`, no `anyway,`).
  5. Reply inside that thread: “right — so it found a home. that's the good
     part. / what city?”
- All six captures were opened and checked: clean `LÉLU cf54940` stamp, no
  offline notice, no sign-in prompt. Both independent judges passed (voice PASS
  5/5; screen PASS with minor caveats: latest-exchange cards, clipped first
  bubble in full-thread, literal backticks on the project card).

## What went wrong and what I fixed

- The first full suite run showed 7 failures, not 6. The extra one was caused by
  the proof itself: her OutfitAutopilot changed `currentLook` to
  `home_laidback3` in the tracked
  `leluverse/assets/characters/lelu_character/manifests/character.json` and
  appended `generation_logs/events.ndjson`. The night tick in
  `tests/outfit-switching.test.ts` then had nothing to change. I restored both
  tracked runtime files with `git checkout --`; the outfit test passes again.
- One small real failure was quick to fix: `tests/streaming-persistence.test.ts`
  still expected the removed 250 ms timer and the legacy storage key. I updated
  it to the current contract: a new message is journaled immediately, streamed
  growth writes no workspace on a timer, `flush()` writes the atomic snapshot
  (staging + previous + commit = 3 workspace-key writes), and the snapshot key
  is `lelu.persistence.multichat.workspace.v1`.
- Final `npm test`: 4115 tests, 4079 pass, 3 fail, 33 skipped (621 s, exit 1).
  Only the three owner-recorded failures remain: `foundry-m25c.test.ts`
  (Foundry/asset pipeline), `foundry.test.ts` (Foundry/asset pipeline), and
  `genesis-interface.test.tsx` (Interface/Genesis). `tsc` app and node both pass.
  Focused `streaming-persistence` + `outfit-switching`: 18 pass, 0 fail.

## What she can redo

The playbook `h1-21d5-part19-voice-variety-defaults` now records that the
OpenRouter reset worked, the five-line proof passed on defaults, and that the
proof run can move her tracked wardrobe manifest — restore those runtime files
before tests or commits. Evidence is in `docs/missions/h1.21d5-part22/` and the
Part 19 captures were replaced with the real ones.
