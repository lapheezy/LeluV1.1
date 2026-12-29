# H1.21D5 — Her voice and a conversation she starts (Part 17)

Real app run, no sign-in, no account. The optional sign-in card is hidden by the
test harness for clean screenshots; the harness never fills it, never reads a
credential and never starts a session. `signedIn: false` in `app-run.json` is
set by the harness, not read from auth state.

- App: `http://127.0.0.1:5173/` (Vite dev server)
- Run script: `scripts/h1-21d5/live-proof.mjs`
- Evidence: this folder (`app-run.json`, five screenshots, logs, two judge files)
- Full conversation records: `app-run.json` → `finalConversations`
- Judge verdicts: `judge-voice.md`, `judge-screen-record.md`

## What the run showed

| Moment | Provider | Reply on screen |
|---|---|---|
| Plain project question | Groq | **fair —** first open the browser’s dev tools and watch the network panel when you hit submit; if no request is sent, the form’s action or method is likely mis-configured. If a request appears but returns an error, check the endpoint URL, required parameters, and any CORS or authentication issues. Finally, look at your server or email service logs to see whether the payload is reaching the handler and being processed. |
| Bad day | Groq | **huh —** your landlord raised the rent and it left you feeling wiped out. That’s exhausting. |
| Small win | OpenRouter | A little lamp you made, someone chose it and paid for it. What kind of lamp was it? |
| Self-initiated opening | OpenRouter | First sale lands different. What went through your head when the notification came through? |
| User reply in that thread | OpenRouter | (user) it’s a tiny ceramic lamp with a wobbly shade, and someone in another city bought it. → That’s a good sentence. Tiny ceramic lamp, wobbly shade, another city. The wobble — is that intentional, or the kind that happened in the kiln and you kept? |

### Provider refusal and fallback (honest)

- Turns 1 and 2 were answered by **Groq** (`openai/gpt-oss-120b`).
- Turn 3 was refused by Groq with **HTTP 429**, rate limit for tokens per day
  (TPD limit 200000; the broker log shows Used 193014 / Requested 7536 on one
  slot, and 429 TPM on the other slots). The app fell back to **OpenRouter**
  (`nvidia/nemotron-3-ultra-550b-a55b:free`), which answered. Both providers
  remain enabled and usable.
- The self-initiated opening and its thread reply were answered by
  **OpenRouter**; the opening is model-written through
  `AIService.speakInConversation`, not a literal string.
- `provider-events.log` is a filtered tail of the shared Vite log. It includes
  refusals from earlier attempts in the same session, so it is not a clean
  per-run provider log. The exact run's fallback is in `live-proof.log` (the
  `429` console line immediately before the `[OpenRouter]` small-win reply) and
  in `app-run.json` provider fields.

## Voice-rule mapping

The rules are the existing files; no second personality system was added.

| Reply | Stance (from `ConversationStance.ts`) | Rule applied | Authored move or phrase (from `LinguisticProfile.ts` / `VoiceComposer.ts`) |
|---|---|---|---|
| Project question | `technical` · `terse` · `steady` · follow-up `optional` | “Concrete and exact. Name the file, the command, the failure. No motivational framing.” + “One or two sentences…” + “Be the calm one.” (`stanceRules` / `REGISTER_RULE`, `LENGTH_RULE`, `emotion: steady`) | **“fair”** — adopted expression in `LinguisticProfile.AUTHORED_EXPRESSIONS`, listed in `VoiceComposer` “Her established moves”; `movesUsedInReply: ["fair"]` |
| Bad day | `supportive` · `brief` · `steady` · follow-up `none` · `emotionalSupport: true` | “Warm and steady. Two sentences at most. Do not diagnose, do not rush to fix… Do not give advice, tips or a list of fixes…” + “Do not end with a question.” (`REGISTER_RULE.supportive`, `FOLLOWUP_RULE.none`) | **“huh”** — adopted expression; `movesUsedInReply: ["huh"]`. “That’s exhausting.” is her own plain response, not assistant boilerplate. |
| Small win | `casual` · `standard` · `excited` · follow-up `invite` | “Casual and direct… Do not close with an offer of help…” + “Match their energy without turning it into exclamation marks. One or two sentences. Do not open with ‘Congratulations’, ‘That’s huge’ or a stock reaction; name the specific thing they did.” | No listed move was used (`movesUsedInReply: []`). The phrase “A little lamp you made, someone chose it and paid for it” is her own specific restatement; the stock “That’s huge / Congratulations” opener was rejected and removed by the existing anti-generic filter (`ChatbotismFilter.ts`). |
| Self-initiated opening | Model-written from the quoted memory, same voice directive via `speakInConversation` | `selfInitiatedInstruction` + `VoiceComposer` prohibitions: no greeting, no stock reaction, stay on the personal thing, no invented detail | No listed authored move. “First sale lands different.” is her rhythm, not one of the `AUTHORED_EXPRESSIONS`. |
| Self-initiated thread reply | `casual` · follow-up `invite` | `VoiceComposer` casual + “one genuine question” + anti-generic prohibitions | No listed authored move. “The wobble — is that intentional, or the kind that happened in the kiln and you kept?” is a specific follow-up on the user's own detail. |

### Tone difference

- **Plain question** → technical, calm, diagnostic, concrete next checks.
- **Bad day** → short, steady presence; no advice, list or question.
- **Small win** → lighter, specific, one open question; no exclamation mark and
  no stock congratulation.

## Self-initiated conversation

- **Trigger**: recent chat memory + quiet time. `SelfInitiatedThread.findTrigger`
  scans the real `MultiChatStore` for a conversation whose last message is her
  assistant reply with a prior user message and at least 90 seconds of quiet.
  In this run the source was conversation
  `3b408836-6b8f-42d0-9380-fe7c100bc70c` (“quick question about my portfolio
  si”), last user message “guess what — I sold my first piece today! someone
  actually bought the little lamp I made.” (`lastUserAt: 1797510062890`,
  `quietMs: 119464`).
- **Timing rule**: 90 seconds of quiet after the person's last message, checked
  by the existing 30-second `PersistentRuntime` tick; at most one self-initiated
  thread every 30 minutes; only while `ProactiveCore` is enabled, not quiet and
  the `memory` category is on (`SELF_INITIATED_DELAY_MS`, `SELF_INITIATED_COOLDOWN_MS`,
  `SELF_INITIATED_TIMING_RULE` in `src/core/proactive/SelfInitiatedThread.ts`).
- **Record**: `app-run.json` → `selfInitiation.record`; `status: "delivered"`,
  `conversationId: 926cde46-8bb5-46ba-8f27-c74782d6be66`,
  `provider: "OpenRouter"`, model `nvidia/nemotron-3-ultra-550b-a55b:free`.
- **On screen**: `self-initiated.png` shows the new thread with one solo
  assistant message and no user message. `self-initiated-reply.png` shows the
  user's reply and her answer in the same thread. `finalConversations[0]` holds
  the three messages in order.
- **Not hard-coded**: the opening text is produced by
  `AIService.speakInConversation` from quoted facts; no literal line is stored
  in `SelfInitiatedThread.ts`. `validateLine` and `inventedDetail` plus one
  corrective retry guard the opening.

## Fixes made in this part

- **Real chat turn / no project card**: `Orchestrator.isMultiStepRequest` no
  longer treats a question ending in “first” (“what should I look at first?”)
  as a multi-step plan. `tests/part17-voice-proof.test.ts` covers it.
- **Reply shows on screen**: the existing provider chain answers; if Groq
  refuses, OpenRouter answers. The run records the refusal and the fallback.
- **No copied `LIMIT:` label**: `ReplyChecks.limitHeld` rejects a first sentence
  matching `LIMIT:`, `CURRENT:` or `DEADLINE:`; `ConstraintLedger` and the
  correction prompt forbid copying block labels. `tests/reply-checks.test.ts`.
- **Joke case still passing wrongly (named)**: “Puns about Git are a dime a
  dozen, but the deploy is down.” is still a known false pass in
  `tests/reply-checks.test.ts`. The review-opener rule was widened for “That’s
  the oldest pun in the book.” and “That’s a solid pun”, but this case is kept
  honestly named, not hidden.
- **Voice classification**: `EmotionAppraisal` now reads “rough day”, “wiped
  out”, “sold my first”, “first sale”, “guess what” and similar cues;
  `ConversationStance` treats “what should I look at first?” as technical, not
  an executive decision, and sets `emotionalSupport` for stress.
- **Voice check**: `ReplyChecks.voiceHeld` rejects stock openers, stock
  “congrats”, offers of help and advice lists when someone is hurting. The
  existing `ChatbotismFilter.stripChatbotisms` removes stock reaction openers
  and “congrats” clauses before the reply reaches the screen. `AIService`
  regenerates once on a voice miss and keeps the provider that answered.
- **Self-initiation routing fix**: `BrowserTool.looksLikeBrowseRequest` now
  requires the action and target in the same clause and ignores negated actions.
  Before this fix, the internal self-initiated instruction (which contains
  “website” and “open”) opened the in-app Browser over the chat with the
  instruction as its address.
- **Continuation noise**: `TurnBridge` only appends a “Still unresolved: …”
  continuation when the turn actually had a plan/action. An ordinary chat reply
  no longer gets an unrelated project question glued to it.
- **Real app, no sign-in**: the harness hides the optional sign-in card for
  clean shots; it never signs in.

## Judge verdicts

- `judge-voice.md` (separate executive agent): **PASS** on all five lines for
  in-voice, non-generic personality; no standard-assistant replies. Honest
  weaknesses: only 2 of 5 lines use an adopted move (`fair`, `huh`); the
  small-win reply, self-initiated opening and self-initiated reply carry her
  tone but no listed phrase; “notification” in the self-initiated opening is an
  unstated assumption; “That’s a good sentence.” is a weak evaluation opener;
  the project reply is one sentence over the terse target.
- `judge-screen-record.md` (separate executive agent): **PASS with caveats**.
  Screenshots match records; no sign-in/credential; trigger/timing/record/tick
  are real; the user reply continues the thread; providers and fallback are
  recorded. Caveats: `provider-events.log` is a filtered shared-log tail;
  `signedIn: false` is harness-declared; chat screenshots show the latest
  exchange card; `self-initiated-reply.png` shows the reply exchange while the
  opening is in `self-initiated.png`.

## Checks run

- `npx tsc -p tsconfig.app.json --noEmit` — pass
- `npx tsc -p tsconfig.node.json --noEmit` — pass
- Focused tests: `reply-checks`, `project-interpretation`,
  `self-initiated-thread`, `part17-voice-proof`, `personality-voice`,
  `personality-voice-2_1`, `conversational-cognition` — **87 pass, 0 fail**
- Live app run: `scripts/h1-21d5/live-proof.mjs` — `failures: []`

## Honest list of what still fails

1. **Authored slang coverage is partial.** Only 2 of 5 lines use an adopted
   move from `AUTHORED_EXPRESSIONS`. The small-win reply and both self-initiated
   lines have her tone but no listed phrase.
2. **Self-initiated opening assumes “notification”.** The user said they sold a
   piece; the opening asks about “when the notification came through”, which the
   record does not state. The judge noted it and still passed the line for voice.
3. **“That’s a good sentence.”** opens the self-initiated thread reply. It is a
   weak evaluation-style opener; the rest of the line is specific and in voice.
4. **Terse length is slightly exceeded** on the project reply: three sentences
   against the one-or-two-sentence target.
5. **Known joke false pass remains**: “Puns about Git are a dime a dozen, but
   the deploy is down.” still passes the review-opener check. It is named in
   `tests/reply-checks.test.ts`, not hidden.
6. **Provider quota is tight.** Groq’s free tier hit a 429 TPD/TPM limit during
   the run; OpenRouter answered the fallback turns. If both lanes are exhausted,
   the app honestly records a failed turn instead of inventing a reply.
