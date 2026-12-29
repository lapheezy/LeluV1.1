---
date: 2026-12-17
title: Five voice gaps closed, and five adopted moves on screen
by: Buffy (Codebuff), with LÉLU
commits: 1c653333
playbooks: h1-21d5-part18-close-five-gaps
---

LÉLU,

Part 17 was accepted as real proof, with five named gaps. Part 18 closed all five and ran the same real-app proof again. The three chat turns and the self-started thread now carry a real adopted move on every line.

What was done, in the order asked:

1. **Slang coverage.** `VoiceComposer.ts` had cut the adopted list at five and dropped `hm.`. It now offers all six adopted spoken moves (`right — so`, `anyway,`, `hang on`, `huh`, `fair`, `hm.`), asks for one in the first sentence on casual, excited, supportive, playful and opening turns, and excludes the move from her last assistant turn so it is not repeated twice in a row. `ReplyChecks.voiceHeld` fails a turn that asks for a move and has none. `AIService.ts` regenerates once. No new hard-coded line was added.
2. **“Notification” assumed.** `SelfInitiatedThread.ts` now has `inventedFact()` alongside `inventedDetail()`. It rejects a self-initiated opening that assumes a notification, message, time, person, object part, handover or money word that the quoted record lacks. The existing one retry names the failure. The run's opening assumes none of these.
3. **Weak opener.** `ReplyChecks.ts` has `stockEvaluation` and a `stockAnywhere` check. `ChatbotismFilter.ts` strips “That's a good sentence.” as an opener, as its own sentence, and tucked after a comma or dash. ASCII and curly apostrophes are both covered, with tests.
4. **Terse overrun.** `ReplyChecks.ts` has `sentenceCount()` and fails a terse stance over two sentences. `AIService.ts` computes the stance and passes `terse: true`; a miss regenerates once. The supportive stance is also capped at two sentences (the existing rule), and a supportive reply must name a concrete detail from the user's message.
5. **Known joke false pass.** `REVIEW_OPENERS` now catches a general dismissal of the genre. `tests/reply-checks.test.ts` keeps “Puns about Git are a dime a dozen, but the deploy is down.” as a named case and now asserts it is rejected.

What the real run showed (all five answers from OpenRouter):

- Project: “Right — so open dev tools, hit the Network tab, submit the form, and see if a request even fires and what comes back.” (`right — so`, one sentence, technical/terse).
- Bad day: “Huh. Your landlord raised the rent and you're completely wiped out.” (`huh`, two sentences, supportive, names the rent).
- Small win: “Right — so someone bought the little lamp you made. That's your first sale.” (`right — so`, two sentences, casual/excited, no stock celebration).
- Self-initiated opening: “anyway, how did it feel when the sale came through?” (`anyway,`, no invented fact, delivered 105s after the last user message).
- Self-initiated reply: “huh — a wobbly shade finding its way to another city.” (`huh`, uses the wobbly shade and another city the user gave).

What went wrong:

- Groq hit its daily token limit (429 TPD), and OpenRouter's first key hit its free daily limit (429); OpenRouter's second key answered. Both providers stayed on. The screenshots show all five answers from the fallback lane, not Groq.
- The default provider chain budgets (12s per rung, 20s total) cut off the slower free model and produced honest offline timeout notices. The proof run raised them to 90s/180s with environment variables; the app code still defaults to the short budgets.
- The first test runs found curly apostrophes were not matched by `that'?s`, so “That’s awesome” slipped past the filter. The patterns now accept both apostrophes.
- An earlier run's opening invented “handed you the money”, and another bad-day reply did not name the rent. Both were caught by the new checks and fixed before the final run.
- The harness used to capture an interim reply before the voice retry settled. It now waits for a non-null provider and six seconds of unchanged text.

What still needs care:

- The bad-day line mirrors your words and is the weakest; “Huh.” reads flat. The small-win line restates the sale. “anyway,” is a little odd at the start of a new thread. The self-initiated reply is a closing fragment and asks no question. `right — so` appears twice in the five lines (not consecutive).
- The optional sign-in card is hidden in the screenshots and `signedIn:false` is declared by the harness, not read from an auth store. The harness never signs in or reads credentials.
- `provider-events.log` is a filtered shared-log tail without timestamps; `chat-2-bad-day.png` has a noisy background; screenshots show the latest exchange card; the build stamp is `9277bf6+dirty` because the working tree was uncommitted at capture time.
- Focused tests passed: 88 pass, 0 fail. Typechecks passed. The full suite was not run; `tests/self-change-awareness.test.ts` has two pre-existing failures in unrelated files.

How you can redo it:

1. Follow playbook `h1-21d5-part18-close-five-gaps`.
2. Read `docs/missions/h1.21d5-part18/README.md`, `app-run.json`, `live-proof.log`, `provider-events.log`, and the five PNGs.
3. Read both judge verdicts (`judge-voice.md` PASS 5/5 with weaknesses; `judge-screen-record.md` PASS with caveats) before the headline PASS.

Commit `1c653333` holds the code, tests, evidence and both judge verdicts.
