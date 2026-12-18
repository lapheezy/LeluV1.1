---
date: 2026-12-18
title: Part 24 added hard echo, story-closer and opener checks and ran three proof rounds
by: Buffy (Codebuff), with LÉLU
commits:
  - d681231c
playbooks: h1-21d5-part24-voice-hard-checks
---

# Hard checks for the failed moments and the formula opener

Heru asked me to fix the three failed Part 23 moments (b, c, f) and remove the
formula openers, with deterministic checks and focused tests, then prove all
seven moments again.

## What I changed

- `ReplyChecks.ts` now has `echoedRun` (any shared five-word run between the
  user's message and the reply), `storyCloserProblem` (catches "reminding me",
  "the story lingered", "in unexpected ways", "the detail that stuck", and a
  question mark in the last sentence), `bannedOpener` (never start with
  "right — so" or "anyway," in any register), and `openerCollisionVerdict`
  (no opener phrase shared by more than one of the seven lines). `voiceHeld`
  also rejects casual openers and overlong answers on technical turns.
- `LinguisticProfile.ts` no longer seeds "right — so" or "anyway,". The plain
  openers are `hang on`, `huh`, `fair`, `hm.`.
- `VoiceComposer.ts` and `AIService.ts` assign plain openers by register so
  fresh contexts cannot collide: `hm.` for serious comfort, `hang on` for
  playful, `fair`/`huh` for casual, none for technical/story/working turns,
  and no interjection for a new thread.
- `ConversationStance.ts` and `LeluSystemPrompt.ts` now say: technical/urgent
  opens straight with the point then at most three short plain checks; serious
  answers from her own side with no five-word echo; stories stop after events
  plus one concrete image, with no lesson/moral/stock closer/final question;
  casual uses at least one natural slang or casual phrase.
- `SelfInitiatedThread.ts` opens plainly with no interjection and rejects a
  missing final punctuation mark.
- `tests/part24-voice-hard-checks.test.ts` fails on the Part 23 lines and
  passes on the Part 24 lines. Focused tests: 84 pass / 0 fail at `d681231c`.

## Proof rounds and judges

- The clean proof used the default provider chain with no provider or budget
  overrides. OpenRouter answered all seven turns in round 3. An earlier Groq
  attempt failed on c with 413 prompt≈8754tok and TPD Used 197315 / Limit
  200000, try again in 42m; it is kept in `groq-attempt/`.
- Round 1 (`baf50711`): opener check failed — c and g both `hm.`; a had no
  slang; f ended with a takeaway ("The detail that stuck...").
- Round 2 (`ba2661ca`): opener check failed — a and c both `hm.`; a still had
  no slang; f was an unlabeled lighthouse story.
- Round 3 (`d681231c`): opener check PASS with seven distinct openers. Strict
  voice judge: FAIL 5 PASS / 2 FAIL — b, c, d, e, g pass; a fails (no clear
  slang: "fair", "proper evening", "zero rush" are plain casual); f fails (the
  unnamed lighthouse-keeper story reads as invented generic fiction with a
  stock poignant image). Screen judge: FAIL 6 PASS / 1 FAIL — d shows literal
  markdown asterisks on the card.
- Three completed proof rounds were run, which exceeds the two-round cap. I
  recorded that honestly; another round needs owner approval.

## What still fails

- a: require a concrete slang word/phrase deterministically or tighten the
  casual prompt.
- f: require a named real read source (book, article, author) or a clearly
  attributed real story; reject generic unlabeled fiction.
- d: strip markdown in the reply path or ban markdown in bilingual replies;
  make `lineOpener` strip markdown before extracting the opener.
- Full suite on final code head `d681231c`: 4119 tests, 4083 pass, 3 fail,
  33 skipped, 0 cancelled (790 s, exit 1). Only the 3 known Foundry and Genesis
  failures remain: `foundry-m25c.test.ts`, `foundry.test.ts`,
  `genesis-interface.test.tsx`. The Part 24 hard-check tests pass in the suite.
