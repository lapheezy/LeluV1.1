# H1.21D5 — Screen and record verdict

Checker: separate executive screen-and-record checker (read-only; no code edits).
Date: 2026-12-17.
Evidence read: `docs/missions/h1.21d5/app-run.json`, the five screenshots in `docs/missions/h1.21d5/`, `docs/missions/h1.21d5/live-proof.log`, `docs/missions/h1.21d5/provider-events.log`, `scripts/h1-21d5/live-proof.mjs`, `src/core/proactive/SelfInitiatedThread.ts`, `src/core/proactive/PersistentRuntime.ts`, `src/core/proactive/ProactiveCore.ts`.

## Overall verdict

**PASS with caveats.** The screenshots match the saved records. The run used no sign-in or account. The self-initiated thread was triggered by a real recent-chat memory and the quiet-time rule, not by hard-coded text. The user's reply continued the new thread normally. The caveats are about evidence hygiene, not about the behaviour shown.

## 1. Screenshots match saved records — PASS

- `chat-1-project.png` shows the user prompt “quick question about my portfolio site — the contact page sends nothing when someone submits the form. what should I look at first?” and the reply beginning “fair — first open the browser’s dev tools…”. Both match `app-run.json` `topics[0].userMessage.text` and `topics[0].reply.text` (provider Groq).
- `chat-2-bad-day.png` shows the user prompt “today was rough. my landlord raised the rent and I’m completely wiped out.” and the reply “huh — your landlord raised the rent and it left you feeling wiped out. That’s exhausting.” Both match `topics[1]` (provider Groq).
- `chat-3-small-win.png` shows the user prompt “guess what — I sold my first piece today! someone actually bought the little lamp I made.” and the reply “A little lamp you made, someone chose it and paid for it. What kind of lamp was it?” Both match `topics[2]` (provider OpenRouter).
- `self-initiated.png` shows one solo assistant message, “First sale lands different. What went through your head when the notification came through?”, with no user message in that thread. It matches `selfInitiation.record.text` and `selfInitiation.activeAtAppearance.activeMessages` (one assistant message, provider OpenRouter).
- `self-initiated-reply.png` shows the user message “it’s a tiny ceramic lamp with a wobbly shade, and someone in another city bought it.” and the reply “That’s a good sentence. Tiny ceramic lamp, wobbly shade, another city. The wobble — is that intentional, or the kind that happened in the kiln and you kept?” Both match `selfInitiationReply.userMessage.text` and `selfInitiationReply.reply.text`.

Caveat: each chat screenshot shows the latest exchange card, not the full six-message thread. The full thread is in `app-run.json` `finalConversations` (6 messages for the three-topic conversation, 3 messages for the self-initiated conversation).

## 2. No sign-in, account or credential — PASS with caveat

- `scripts/h1-21d5/live-proof.mjs` never calls a sign-in function, never fills an email or password, and never reads a credential. It launches a fresh Chromium context and types only the three topic prompts and the one self-initiated reply.
- The harness removes the optional sign-in card with `document.querySelectorAll("[data-lelu-signin-gate]").forEach((element) => element.remove())` (lines 27–31 and `hideSignInGate`). This is disclosed in the script comment: “The optional sign-in card is not used in this run; hide it for clean proof shots.”
- `app-run.json` has `"signedIn": false`, set by the script (line 155). This is a script-declared field, not an independent read of auth state.
- The logged 401 console errors are Supabase requests from the app, not a sign-in performed by the test.

Caveat: the screenshots therefore do not show the signed-out UI with the optional card present; they show the UI after the harness removed that card. No sign-in was performed.

## 3. Trigger, timing rule, record and tick are real, not hard-coded — PASS

- Trigger: `SelfInitiatedThread.findTrigger` scans the real `MultiChatStore` for a conversation whose last message is her assistant reply, with a prior user message, and where `now - lastUser.timestamp >= 90_000`. It skips archived threads and threads tagged `self-initiated`. No trigger timestamp or message text is hard-coded.
- Record evidence: `app-run.json` `selfInitiation.record.evidence` quotes the real source conversation title and id (`quick question about my portfolio si`, `3b408836-6b8f-42d0-9380-fe7c100bc70c`) and `119s of quiet since the person's last message`. `lastUserAt` `1797510062890` matches `topics[2].userMessage.timestamp`. `quietMs` is `119464`, above the 90,000 ms delay. `delayMs` is `90000`.
- Timing rule: `SELF_INITIATED_DELAY_MS = 90_000`; `SELF_INITIATED_COOLDOWN_MS = 30 * 60_000`; `PersistentRuntime` uses `TICK_MS = 30_000` and calls `SelfInitiatedThread.getInstance().evaluate()` from `tick()`. `ProactiveCore` defaults are `enabled: true`, `notificationLevel: "normal"`, and categories including `memory`; `evaluate()` checks those before triggering.
- Message is model-written: `SelfInitiatedThread.evaluate()` calls `AIService.speakInConversation` with the quoted record and an instruction that does not contain the line. The delivered text “First sale lands different. What went through your head when the notification came through?” matches `record.text` and is recorded with provider OpenRouter and model `nvidia/nemotron-3-ultra-550b-a55b:free`. `ai.deliverReply` stores it in the new conversation; no literal line is present in `SelfInitiatedThread.ts`.
- The new conversation `926cde46-8bb5-46ba-8f27-c74782d6be66` was created with title `Following up: guess what — I sold my first piece toda…` and one assistant message at the moment of appearance (`activeAtAppearance.activeMessages` length 1). The record `at` is `1797510191614`, about 128.7 s after the last user message; the 30-second tick + 90-second quiet rule fits.

Caveat: `selfInitiation.activeAtAppearance.conversations` includes an `Engineering` thread with three assistant messages created at app startup (`1797510014385`–`1797510014389`), before the test prompts. It is unrelated to the self-initiated thread and is not counted as a user-started conversation.

## 4. User reply continues the self-initiated thread normally — PASS

- `selfInitiationReply.conversationId` is `926cde46-8bb5-46ba-8f27-c74782d6be66`, the same id as the self-initiated thread.
- The thread holds three messages in order: her opening assistant message, the user reply, and her assistant reply, in `app-run.json` `selfInitiationReply.messages` and `finalConversations[0]`.
- The reply is from OpenRouter and appears in `self-initiated-reply.png`. The harness waits for the assistant count to increase in the same active conversation before reading the record (`sendAndWait`).

## 5. Providers and lane refusal/fallback recorded honestly — PASS with caveat

- `app-run.json` records providers per reply: `project-question` = Groq, `bad-day` = Groq, `small-win` = OpenRouter, self-initiated opening = OpenRouter, self-initiated reply = OpenRouter.
- `docs/missions/h1.21d5/live-proof.log` shows a console `429 (Too Many Requests)` immediately before the `small-win` reply, and the next reply is labelled `[OpenRouter]`. It also shows the first two replies labelled `[Groq]`.
- `docs/missions/h1.21d5/provider-events.log` shows Groq 429/413 rate-limit refusals, including “Rate limit reached for model `openai/gpt-oss-120b` … tokens per day (TPD): Limit 200000…” and “Request too large … Requested 8029…”. Both Groq and OpenRouter remain configured; OpenRouter answered when Groq refused the third turn.

Caveat: `provider-events.log` was produced by filtering the tail of the shared Vite log (`logs/vite-h1-21d5.log`) and has no timestamps or run id. It includes refusals from earlier attempts in the same session, so it is not a clean per-run provider log. The exact run’s fallback is still visible in `live-proof.log` (the 429 immediately before the OpenRouter small-win reply) and in `app-run.json` (provider fields).

## 6. Items that fail or could mislead

No hard failure in the saved screen/record evidence. The following are evidence caveats, not failures of the shown behaviour:

1. `provider-events.log` is not scoped to this run and includes earlier-run refusals. Read it with `live-proof.log`, or regenerate a timestamped per-run log before citing exact refusal counts.
2. `signedIn: false` is a harness-declared field, not an auth-state read. The script itself performs no sign-in and removes the optional card; the wording in the final report should say that.
3. The chat screenshots show only the latest exchange per card. The full six-message thread is in `app-run.json`; the final report should point there.
4. `self-initiated-reply.png` shows the user reply and her answer, not the opening assistant message above them. The opening is shown separately in `self-initiated.png`; the three-message order is in `app-run.json`.
5. The self-initiated opening is delivered via `ai.deliverReply`, so its provider is recorded as OpenRouter from `speakInConversation`; there is no second model call for that opening. This is consistent with the code and the record.
