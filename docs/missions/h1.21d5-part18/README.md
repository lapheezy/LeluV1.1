# Part 18 — Close the five named Part 17 gaps

Real-app proof in the running LÉLU app at `http://127.0.0.1:5173/`, with no account. Three ordinary chat turns in one thread, then the app's own `PersistentRuntime` tick starts a new thread from recent chat memory after the quiet window, then the user replies in that thread.

Evidence in this folder:

- `app-run.json` — full record: topics, voice stance, moves used, self-initiation record and thread, final conversations, `failures: []`.
- `live-proof.log` — the run's console output.
- `provider-events.log` — filtered provider lines from the shared Vite log.
- `chat-1-project.png`, `chat-2-bad-day.png`, `chat-3-small-win.png`, `self-initiated.png`, `self-initiated-reply.png`.
- `judge-voice.md` — separate voice judge, **PASS 5/5**, with remaining weaknesses.
- `judge-screen-record.md` — separate screen and record checker, **PASS with caveats**.

## The five named gaps and what changed

1. **Slang coverage was partial (2 of 5). Now 5 of 5.**
   - `VoiceComposer.ts` offered only the first five adopted expressions and dropped `hm.`. It now offers all six adopted spoken moves: `right — so`, `anyway,`, `hang on`, `huh`, `fair`, `hm.`
   - It excludes the move used in her last assistant turn, so a move is not repeated twice in a row.
   - It asks for one spoken move in the first sentence on casual, excited, supportive, playful and self-started opening turns.
   - `ReplyChecks.voiceHeld` now fails a reply that asks for a move and has none; `AIService.ts` regenerates once.
   - No new hard-coded line was added. The moves come from `AUTHORED_EXPRESSIONS` in `LinguisticProfile.ts`.
2. **“Notification” was assumed in the self-initiated opening.**
   - `SelfInitiatedThread.ts` now has `FACT_WORDS` and `inventedFact()` alongside `inventedDetail()`. It rejects a self-initiated opening that assumes a notification, message, time, person or object part, and handover/payment words such as `handed`, `money`, `cash`, `wallet`, `transfer`, unless the quoted record holds it.
   - `assessLine()` calls `inventedFact()`; a miss triggers the existing one retry with the failure named.
   - Tests cover notification, morning, buyer, shade, handed/money, and a clean line.
3. **Weak opener “That’s a good sentence.”**
   - `ReplyChecks.ts` has `stockEvaluation` and a `stockAnywhere` check for stock evaluations and reactions anywhere in a reply.
   - `ChatbotismFilter.ts` strips “That’s a good sentence.” as an opener, as its own sentence, and tucked after a comma or dash (for example “huh — that’s a good feeling.” → “huh.”).
   - Handles ASCII and curly apostrophes. Tests cover both.
4. **Terse length overrun.**
   - `ReplyChecks.ts` has `sentenceCount()` (ignores dots inside URLs) and fails when the terse stance has more than two sentences.
   - `AIService.ts` computes the stance and passes `terse: true`; a miss regenerates once with the length named.
   - The project reply in this run is one sentence. The supportive stance is also capped at two sentences (the existing rule), and a supportive reply must name a concrete detail from the user's message.
5. **Known joke false pass.**
   - `REVIEW_OPENERS` now catches a general dismissal of the genre, not only “That’s …”.
   - `tests/reply-checks.test.ts` keeps “Puns about Git are a dime a dozen, but the deploy is down.” as a named case and now asserts `false`.

## Final five lines

| # | Turn | Reply | Adopted move | Stance / rule | Provider |
|---|---|---|---|---|---|
| 1 | Plain project question | “Right — so open dev tools, hit the Network tab, submit the form, and see if a request even fires and what comes back.” | `right — so` | technical / terse / steady; one sentence | OpenRouter |
| 2 | Bad day | “Huh. Your landlord raised the rent and you're completely wiped out.” | `huh` | supportive / brief / steady; two sentences, names the rent | OpenRouter |
| 3 | Small win | “Right — so someone bought the little lamp you made. That's your first sale.” | `right — so` | casual / excited; two sentences, no stock celebration | OpenRouter |
| 4 | Self-initiated opening | “anyway, how did it feel when the sale came through?” | `anyway,` | opening; no invented fact | OpenRouter |
| 5 | Reply in that thread | “huh — a wobbly shade finding its way to another city.” | `huh` | casual; uses user's wobbly shade and another city | OpenRouter |

## Self-initiated thread

- **Trigger:** recent chat memory + quiet time. Source conversation `336a451b-68ed-4f37-b26b-d11c10477a9e` — the three-turn thread. Last user message: “guess what — I sold my first piece today! someone actually bought the little lamp I made.” `quietMs: 105195`.
- **Timing rule:** 90 seconds of quiet after the person's last message, checked by the existing 30-second `PersistentRuntime` tick, at most one self-initiated thread every 30 minutes, only while `ProactiveCore` is enabled and not quiet and the `memory` category is on. Constants and `evaluate()` are in `src/core/proactive/SelfInitiatedThread.ts`.
- **Record:** `app-run.json` → `selfInitiation.record`; `status: "delivered"`, `trigger: "memory+quiet-time"`, `problems: []`, `conversationId: 7a1d7342-83ae-4bea-9843-c51d76e03f90`, provider OpenRouter, model `nvidia/nemotron-3-ultra-550b-a55b:free`. The thread had one assistant message at appearance (`activeAtAppearance.activeMessages` length 1).
- **User reply continues the same thread:** three messages in `selfInitiationReply.messages` and `finalConversations`: opening, user lamp/wobbly-shade message, reply. The reply screenshot shows the final settled reply, not an interim one.

## Provider fallback and run settings

- Groq and OpenRouter stayed enabled. The Vite server was started with `VITE_DEFAULT_PROVIDER=groq` and, for this proof run, `VITE_LELU_PROVIDER_RUNG_BUDGET_MS=90000` and `VITE_LELU_CHAIN_BUDGET_MS=180000` so the slower free model could finish inside the chain.
- Groq slot 1 and slot 2 refused with HTTP 429 tokens-per-day limits; a Groq request was refused with `Limit 200000`.
- OpenRouter slot 1 refused with HTTP 429 `free-models-per-day`; the broker tried slot 2, which answered all five lines.
- `provider-events.log` is a filtered tail of the shared Vite log without timestamps. The per-turn provider is recorded in `app-run.json`; the exact slot-to-turn mapping is inferred from the log order.

## Judges

- **Voice judge:** [judge-voice.md](judge-voice.md) — **PASS 5/5 lines**. All five carry a real adopted move; all five named gaps closed. Remaining weaknesses: bad-day line mirrors the user and reads flat; “anyway,” is slightly odd at the start of a new thread; self-initiated reply is a fragment and asks no question; `right — so` appears twice in the chat thread (not consecutive); all five answers came from OpenRouter because Groq hit its daily limit; forcing a concrete detail in supportive replies can push her to echo the user.
- **Screen and record checker:** [judge-screen-record.md](judge-screen-record.md) — **PASS with caveats**. Screenshots match `app-run.json`; no sign-in action in the harness; real trigger/timing rule; thread continues; no hard-coded line; fallback recorded; settled-reply wait keeps the final reply. Caveats: optional sign-in card hidden and `signedIn:false` is harness-declared; `provider-events.log` is shared and untimestamped; `chat-2-bad-day.png` has a noisy background though the text is readable; screenshots show the latest exchange card; the screenshots carry the `9277bf6+dirty` build stamp because the working tree was uncommitted at capture time.

## Checks

- `npx tsc -p tsconfig.app.json --noEmit` — pass.
- `npx tsc -p tsconfig.node.json --noEmit` — pass.
- Focused tests: `reply-checks`, `part17-voice-proof`, `self-initiated-thread`, `personality-voice`, `personality-voice-2_1`, `conversational-cognition`, `project-interpretation` — **88 pass, 0 fail**.
- The full suite was not run. `tests/self-change-awareness.test.ts` has two pre-existing failures in unrelated files (`leluverse/self/playbooks/cosmos-creative-runtime-integration.json` lacks `id/title/why`, and `2026-12-14-reply-check-in-chat.md` has `playbooks: []`).

## Honest remaining weaknesses

1. The bad-day line mirrors the user's words and adds little warmth; “Huh.” reads flat. It is in voice and names the rent, but it is the weakest line.
2. The small-win line restates the sale; it is plain.
3. “anyway,” at the start of a brand-new thread is slightly odd; `hm.` or `huh` would sit more naturally there.
4. The self-initiated reply is a closing fragment and asks no question.
5. `right — so` appears in two of the five lines (not consecutive, so the no-repeat rule holds, but there is less variety than possible).
6. All five answers came from OpenRouter; Groq is still on but hit its daily token limit. OpenRouter's first key also hit its free daily limit and its second key answered.
7. The screenshots show the latest exchange card, not the full thread; the full threads are in `app-run.json`.
8. The optional sign-in card was hidden by the harness; `signedIn:false` is declared by the harness, not read from an auth store. The harness never signs in or reads credentials.
9. `chat-2-bad-day.png` has a heavy noisy background; the text is legible.
10. The build stamp in the screenshots is `9277bf6+dirty` because the code changes were uncommitted at capture time; the Part 18 commit includes them.
