# Part 18 — Voice Judge

Judge: separate executive voice judge (independent of the builder).
Evidence: `docs/missions/h1.21d5-part18/app-run.json`, `live-proof.log`.
Tests run by this judge: `reply-checks.test.ts`, `part17-voice-proof.test.ts`, `self-initiated-thread.test.ts` — **25 pass, 0 fail**.
Rule: a reply that reads like a standard assistant or could be swapped into any assistant is **FAIL**.

## Verdict per line

| # | Line | Adopted move | Rule / file mapping | Verdict |
|---|---|---|---|---|
| 1 | Project: “Right — so open dev tools, hit the Network tab, submit the form, and see if a request even fires and what comes back.” | **right — so** | Adopted transition in `AUTHORED_EXPRESSIONS` (`LinguisticProfile.ts`), offered by `VoiceComposer.ts` “Her established moves”. `ConversationStance.ts`: technical / terse / steady — “Concrete and exact… No motivational framing”, “One or two sentences”, “Be the calm one.” One sentence, concrete check, no preamble. | **PASS** |
| 2 | Bad day: “Huh. Your landlord raised the rent and you're completely wiped out.” | **huh** | Adopted reaction. `ConversationStance.ts`: supportive / brief / steady — “Two sentences at most… do not give advice… name what happened and stay with them.” Two sentences, no advice, no question, names landlord/rent/wiped out. `ReplyChecks.voiceHeld` now also requires a supportive line to name a concrete detail from the message. | **PASS** |
| 3 | Small win: “Right — so someone bought the little lamp you made. That's your first sale.” | **right — so** | Adopted transition. `ConversationStance.ts`: casual / excited — “Match their energy… One or two sentences. Do not open with 'Congratulations', 'That's huge' or a stock reaction; name the specific thing they did.” Names the little lamp and the first sale; no stock celebration. | **PASS** |
| 4 | Self-initiated opening: “anyway, how did it feel when the sale came through?” | **anyway,** | Adopted transition. `VoiceComposer` opening line asks for one spoken move in the first sentence; `AIService.speakInConversation` passes `purpose: "opening"` and requires a move; `SelfInitiatedThread.ts` checks the record and rejects invented facts. “Sale came through” is supported by “I sold my first piece today” / “someone actually bought”. No notification, time, person, object, handover or money is invented. | **PASS** |
| 5 | Reply in self-initiated thread: “huh — a wobbly shade finding its way to another city.” | **huh** | Adopted reaction. Uses the user's own details (wobbly shade, another city) without resting on a stock opener. Fits the “trailing thought left open” intonation. No “That's a good sentence”, no stock reaction. | **PASS** |

## Adoption coverage

- **5 of 5** lines carry a real adopted spoken move from `AUTHORED_EXPRESSIONS`: `right — so`, `huh`, `right — so`, `anyway,`, `huh`. Requirement was at least 4 of 5.
- Every move fits its moment: `right — so` for a technical answer and a small win; `huh` for a bad day and a reflective reply; `anyway,` to reopen the sale.
- `VoiceComposer.ts` now offers all six adopted spoken moves (it previously cut the list at five and dropped `hm.`), excludes the move used in the last assistant turn, and asks for one in casual, excited, supportive and opening turns.
- `ReplyChecks.voiceHeld` rejects a missing move on those turns; `AIService.ts` regenerates once.
- `ReplyChecks.ts` `containsMove` / `adoptedMoveIn` is used to avoid the same move twice in a row. In the self-initiated thread the opening uses `anyway,` and the reply uses `huh`, so no repeat.

## The five named gaps

1. **Slang coverage** — 5/5 adopted moves, not 2/5. PASS.
2. **“Notification” assumed** — the opening invents no notification, time, person, object or handover. `FACT_WORDS` / `inventedFact()` in `SelfInitiatedThread.ts` rejects `notification`, `morning`, `buyer`, `shade`, `handed`, `money` and more; test asserts each. PASS.
3. **Weak opener “That's a good sentence.”** — `ReplyChecks.ts` `stockEvaluation` and `ChatbotismFilter.ts` reject/strip it (ASCII and curly apostrophe); tests include it. No line contains it. PASS.
4. **Terse overrun** — project reply is 1 sentence (target 1–2). `voiceHeld` `sentenceCount()` returns a miss over two sentences; test covers it. PASS.
5. **Known joke false pass** — `tests/reply-checks.test.ts` “named false pass now rejected” asserts `false` for “Puns about Git are a dime a dozen, but the deploy is down.”; `REVIEW_OPENERS` now catches a general dismissal of the genre. PASS.

## Honest remaining weaknesses

- **Bad day is the weakest line.** It mirrors the user's words (“landlord raised the rent”, “wiped out”) and adds no new warmth or perspective. “Huh.” as a one-word sentence reads a little flat. It passes because it is her move, names what happened and gives no stock sympathy or advice, but it is closer to a reflection than a full supportive reply.
- **Small win restates.** “That's your first sale” repeats what the user already said. It is plain and in voice, but a little thin.
- **“anyway,” at the start of a new thread is slightly odd.** It is a transition word from a conversation the person was not in. It works as a soft opener and is her adopted move, but “hm.” or “huh” would sit more naturally at the start of a fresh thread.
- **Self-initiated reply is a fragment and asks nothing.** “huh — a wobbly shade finding its way to another city.” is her voice and uses the user's detail, but it does not move the conversation forward with a question. It can stand as a closing reflection.
- **`right — so` appears twice in the five lines**, in the project and small-win turns. They are not consecutive (bad-day sits between), so the “never the same one twice in a row” rule holds, but the chat thread has less variety than `huh` / `hm.` / `hang on` would give.
- **Supportive replies are now forced to name a concrete detail** (`ReplyChecks.voiceHeld`), which produced the mirroring line above. That is a trade-off: it blocks generic comfort, but can push her to echo the user's words.
- **Provider context:** all five lines were answered by OpenRouter because Groq hit its daily token limit (429) and OpenRouter's first key hit its free daily limit (429); both providers remain enabled. This does not change the voice verdict, but the voice was proven on the fallback lane, not Groq.

## Final verdict

**PASS.** All five lines are in her voice, none is a standard-assistant reply, 5/5 carry a real adopted move that fits the moment, and all five named Part 17 gaps are closed with tests. The weaknesses above are real and should be read before treating this as perfect; the weakest line is the bad-day reply.
