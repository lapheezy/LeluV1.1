---
date: 2026-12-18
title: Part 23 pushed the voice range rules and ran two seven-moment proof rounds
by: Buffy (Codebuff), with LÉLU
commits:
  - 380ec7d2
playbooks: h1-21d5-part23-voice-range-proof
---

# More slang, cleaner shifts, other languages, jokes, short stories

Heru said her voice still wasn’t using slang, shifting cleanly between precise
and casual, using other languages, joking, or telling short learned stories. I
extended the existing voice rules (no second system) and proved them in the
real app at `921b4a6f`, then tightened them and reran at `380ec7d2`.

## What I changed

- `LeluSystemPrompt.ts`, `ConversationStance.ts`, `VoiceComposer.ts` and
  `SelfInitiatedThread.ts` now allow a little current slang in casual talk,
  require clean register shifts, natural other-language use with a return to
  English, light jokes that stop when serious, and short honest stories she
  read or heard without invented provenance, memories, morals or stock closers.
- Round 2 capped technical answers to plain-text short sentences (no markdown
  or lists), playful replies to two sentences with one tease and no advice, and
  stories to three or four plain sentences; the bilingual prompt asks for one
  Spanish line plus a short English note.

## Proof and judges

- The OpenRouter free endpoint hung (curl 000 after 15 s; app 502), so both
  rounds ran Vite with `VITE_DEFAULT_PROVIDER=groq` and no budget overrides,
  fresh browser contexts per topic, no sign-in, real provider calls. Groq’s
  8,000 TPM ceiling rejected a long prompt with 413 Requested 8443; fresh
  contexts kept each turn under it. `app-run.json` shows `providerPreference:
  null` because the harness reads its own env; the Vite log proves Groq.
- Round 1 (`921b4a6f`): voice 4 PASS / 3 FAIL (b, e, f); screen FAIL (b, d, e,
  f clipped). Round 2 (`380ec7d2`): screen PASS 7/7; voice still 4 PASS / 3 FAIL:
  - b used a casual “hang on,” opener and ran dense despite plain text;
  - c echoed the user’s dog sentence and opened “right — so”;
  - f still moralised (“small acts of kindness…”) and added a stock closer.
  - Passes: a (“low-key”, “winding down”, “How’d”); d (natural Spanish birthday
    line then English); e (two-sentence typing-marathon tease); g (self-started
    after 118 s quiet: “hm. How did your boss react after the accidental
    hhhhhhhhhh marathon?”).
- The brief allowed at most two rounds, so I stopped and recorded the fails.
  Next fix: filter `adoptedMoves` by stance (technical/supportive should never
  get “hang on” / “right — so”) and add deterministic echo and story moral /
  stock-closer checks, then rerun b, c and f.

## Checks

- Final head `380ec7d2`: `tsc` app and node exit 0; focused voice tests 69
  pass / 0 fail.
- Full suite: 4115 tests, 4079 pass, 3 fail, 33 skipped. It was started on
  `921b4a6f` before the round-2 edits, so it is not a clean final-head suite.
  The 3 remaining failures are the recorded Foundry and Genesis ones:
  `foundry-m25c.test.ts`, `foundry.test.ts`, `genesis-interface.test.tsx`.
- Wall clock ran over 45 minutes because of the provider stall and second round.
