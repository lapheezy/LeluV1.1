---
date: 2026-12-18
title: Part 25 added casual slang, markdown stripping and learned-story source checks; the fix round hit a provider outage
by: Buffy (Codebuff), with LÉLU
commits:
  - c671d590
  - dab759c1
  - d6f269c3
playbooks: h1-21d5-part25-close-last-three
---

# Closing the last three voice gaps

Heru asked me to fix the last three Part 24 failures: casual slang in a, literal
markdown in d, and a real named source in f. He lifted the old cap but set a
new max of two proof rounds for these three lines, counting Part 24 round 3 as
the first, and said that if a moment fails I may use one fix round.

## What changed

- `ReplyChecks.ts`
  - `casualSlangProblem` / `slangTermsIn`: casual turns need one or two real
    everyday slang terms (`ngl`, `lowkey`, `no cap`, `deadass`, `that's a vibe`,
    `bet`, `fr`, `kind of a whole thing`, etc.); plain words like fair,
    proper or zero rush fail. `slangLeakProblem` bans slang outside casual
    turns.
  - `markdownProblem` rejects `**`, `*`, `#`, backticks and bullet dashes;
    `stripReplyMarkdown` removes them. `cleanAssistantText`, AIService's
    reply/stream/save paths and MultiChatStore's old-message migration all
    strip assistant markdown.
  - `learnedStorySourceProblem` requires a named real source or an honest
    "I can't place where I read it"; generic unlabeled stories fail.
  - `isOtherLanguageRequest` keeps another-language turns free of English
    openers and slang; `voiceHeld` rejects either on those turns.
- `ConversationStance.ts`, `VoiceComposer.ts`, `LeluSystemPrompt.ts` spell out
  the slang requirement (casual only), the plain-text rule, the real-source
  story rule and the other-language opening rule.
- `tests/part25-close-last-three.test.ts` fails the Part 24 lines and passes
  the Part 25 lines; the transcript test now expects plain-text replies.
  Focused tests: 99 pass / 0 fail at `dab759c1`, and 64 pass / 0 fail at final
  head `d6f269c3` after keeping outer whitespace in the markdown stripper so
  streamed deltas stay exact and reading the valid part 25 round-1 lines in
  the hard-check test.
- The proof harness records `part25Checks` (markdown, casualSlang, storySource,
  storyCloser) and failures.

## Proof rounds and judges

- Round 1 (`round1/`, `c671d59`, all seven OpenRouter): strict voice judge
  FAIL 6/7 — d fails because it starts in English with "fair — that's a vibe"
  before the Spanish line (and its opener collides with a's "fair"). Screen
  judge PASS 7/7 — plain text, no literal asterisks, clean stamp. The three
  targeted checks all pass: a has "ngl"; f names the Huainanzi; no markdown.
- Fix round (`dab759c1`, top level): other-language turns now open in the
  requested language with no English opener or slang. a, b, c passed on
  OpenRouter; then OpenRouter became unreachable. d and f returned the offline
  notice ("I'm in offline mode right now..."); e and g fell through to Groq.
  e gave apology advice and offered a draft (fails playful); g's "Lowkey, did
  the cat's cameo land you a laugh or a reprimand from the boss?" passed.
  Strict judge: voice FAIL 4 PASS / 3 FAIL (d, e, f), screen PASS 7/7.
  Deterministic checks: markdown PASS, casualSlang PASS, storySource FAIL
  (offline notice), opener-collision FAIL (two offline notices).
- No third proof round was run. Round accounting is disclosed: Part 24 round 3
  plus Part 25 round 1 plus the fix round exceeds the stated two-round cap if
  Part 24 round 3 is counted.

## What still needs work

- Rerun one clean real-app proof round once the provider chain is healthy;
  d's new no-English-opener policy has not yet been seen on a live provider
  reply, and f's source was proven in round 1, not in the fix round.
- Add a playful no-advice guard (e's Groq fallback offered an apology script
  and a draft) and mark `provider: "offline"` as an invalid proof turn.
- Full suite on final code head `d6f269c3`: 4122 tests, 4086 pass, 3 fail,
  33 skipped, 0 cancelled (802 s, exit 1). Only the 3 known Foundry/Genesis
  failures remain: `foundry-m25c.test.ts`, `foundry.test.ts`,
  `genesis-interface.test.tsx`.
