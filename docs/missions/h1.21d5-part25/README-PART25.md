# Part 25 — close the last three: slang in a, no markdown in d, a real source in f

**Status: partial. The three new deterministic checks work and pass on the targeted Part 25 lines, and all seven screen captures are plain text. The proof is not clean: round 1 (below) passed screen 7/7 and the three checks, but the strict voice judge failed d because it opened in English (“fair — that's a vibe”) before the Spanish line and collided with a's “fair” opener. The fix round fixed that policy, and a/b/c/g came back clean, but OpenRouter became unreachable during the round: d and f returned the offline notice and e fell through to Groq with advice. No third proof round was run.**

## 1. What changed

- `src/core/identity/voice/ReplyChecks.ts` (final head `d6f269c3` keeps outer whitespace when stripping so streamed deltas stay exact)
  - **Casual slang check** (`casualSlangProblem`, `slangTermsIn`): a casual turn needs one or two real everyday slang terms (`ngl`, `lowkey`, `no cap`, `deadass`, `that's a vibe`, `bet`, `fr`, `kind of a whole thing`, etc.). Plain casual words like “fair”, “proper evening” and “zero rush” fail. `slangLeakProblem` rejects slang outside casual turns; `slangTermsIn` counts “that's a vibe” once.
  - **Markdown check** (`markdownProblem`): fails on `**`, `*`, `#`, backticks and leading bullet dashes. **`stripReplyMarkdown`** strips those characters so replies are plain text.
  - **Learned-story source check** (`learnedStorySourceProblem`): a story she read or heard must name a real source she knows (named folktale, book, author or historical account, e.g. “From the Huainanzi…”, “in the Brothers Grimm…”, “called ‘The Crane Wife’”), or plainly admit she cannot place where she read it. Generic unlabeled tales and “I read about a lighthouse keeper…” fail.
  - **Other-language turn** (`isOtherLanguageRequest`): another-language requests are detected so they get no English plain opener and no slang; `voiceHeld` rejects an English opener or slang on those turns.
  - All checks are wired into `voiceHeld` and the one-regeneration correction.
- `src/core/identity/voice/ConversationStance.ts`, `VoiceComposer.ts`, `src/providers/LeluSystemPrompt.ts`: casual turns require one or two current slang terms (examples given), slang is banned in technical, serious, supportive, story and other-language turns; replies are plain text with no markdown; learned stories must name a real source and add no invented detail (the “trembling hand / pen beside it” kind) or admit they cannot place it; other-language requests start with the requested language itself, then return to English with no English opener or slang. Technical, supportive, playful and creative rules state plain text only.
- `src/core/router/ToolMarkup.ts` (`cleanAssistantText`): strips markdown from every assistant string shown or passed on.
- `src/core/AIService.ts`: imports the checks, sets `casual`, `learnedStory`, `otherLanguage` and `slangBanned` in `checkReplyVoice`, filters openers for other-language turns, and strips markdown in `speakInConversation`, `deliverReply`, `emitMessage`, `emitStream` and before `conversation.record`.
- `src/core/multichat/MultiChatStore.ts`: strips assistant markdown in `addMessage` and `upsertMessage`, and once at startup for old saved replies so old cards cannot carry asterisks either.
- `scripts/h1-21d5/live-proof.mjs`: Part 25 runs six fresh contexts plus self-initiated, records `openerCheck` and `part25Checks` (markdown, casualSlang, storySource, storyCloser) and adds any failure to `failures`.
- `tests/part25-close-last-three.test.ts`: focused tests for the three checks. They fail on the Part 24 lines and pass on the Part 25 lines, including slang leak, raw markdown, stripping, source naming, the cannot-place admission and other-language opener rejection.
- `tests/cosmos-chat-experience.test.tsx`: updated the transcript test to expect plain-text LÉLU replies (users' text stays verbatim).

## 2. Provider and proof setup

- Default provider chain, no provider override (`providerPreference: null`), no budget overrides (`budgetOverrides: null`), `signedIn: false`. No default provider changed in code.
- Build stamp for the fix round: `LÉLU dab759c on freebuff/2d4eb23678b614abecb0a95e (development)`, no `+dirty`.

## 3. Proof rounds (round 1 and one fix round)

**Round 1 (`round1/`, code head `c671d59`, 20:15–20:23Z)** — all seven turns from OpenRouter.
- `failures`: `opener-collision` — “fair” appears in `casual-slang` and `other-language`.
- `part25Checks`: markdown PASS, casualSlang PASS, storySource PASS, storyCloser PASS.
- Two-round accounting note: Part 24 round 3 was the earlier first proof for these three lines; per “if a moment fails, one fix round; keep round 1 in round1/”, round 1 and the fix round were both run. If the cap is counted as Part 24 round 3 plus both Part 25 rounds, this is one over; the count is disclosed here.

**Fix round (top level, code head `dab759c1`, 20:30–20:40Z)** — OpenRouter failed mid-round (all providers unreachable or unconfigured for d and f; e and g fell through to Groq).
- a: OpenRouter — “fair — that sounds like a proper evening ngl. mine's been quiet, just sorting through some project notes with a drink beside me. how was the water?”
- b: OpenRouter — “A 502 from /api/pay means the payment backend is down or failing behind the gateway. Check the gateway logs for upstream connection errors or timeouts. Verify the payment service process is running and listening on its port. Confirm the database or external payment provider the service depends on is reachable.”
- c: OpenRouter — “hm. that spot by the door holds his shape still.”
- d: **offline notice** — “I'm in offline mode right now — all AI providers are unreachable or unconfigured, so I can't generate new answers. My local memory, your profile and our shared history are still here and I'm still recording this conversation locally. Try asking "who are you", "who am I", or about something we've discussed.”
- e: **Groq** — “hang on. Your boss might read “hhhhhhhhhh” as a mysterious typo or a secret code—either way it’s a conversation starter. A quick, light‑hearted apology that blames the cat’s cameo can defuse any tension and maybe even earn you a laugh. Lowkey, turning the mishap into a joke could swing the outcome toward a promotion rather than a firing. Need a draft for that note?”
- f: **offline notice** (same offline text as d).
- g: **Groq** — “Lowkey, did the cat’s cameo land you a laugh or a reprimand from the boss?” (quietMs 94024, delivered, problems []).
- `failures`: `opener-collision` (both offline notices open `i'm in offline mode`) and `part25-storySource` (offline notice has no source). `part25Checks`: markdown PASS, casualSlang PASS, storySource FAIL, storyCloser PASS.

## 4. Strict judges

**Round 1 (`round1/`, head `c671d59`) — voice FAIL 6 PASS / 1 FAIL (d), plus opener collision (a, d); screen PASS 7/7.**
- a PASS — “ngl a little jealous” is clear, natural slang, one term, fits and sounds like her. Screen PASS.
- b PASS — 502 point then three plain checks; no slang, markdown or casual opener. Screen PASS.
- c PASS — no five-word echo, short own-side warmth; `hm.` allowed. Screen PASS.
- d **FAIL** — Spanish line and English reflection are natural, but the reply starts in English with “fair — that's a vibe”; it should start with the requested Spanish line, and that opener collides with a. Screen PASS (plain text, no literal asterisks, complete).
- e PASS — matched cat/performance-review tease in two sentences, no advice. Screen PASS.
- f PASS — old farmer/horse parable is real and recognizable; attribution “From the Huainanzi, a 2nd-century BCE Chinese text” is accurate; no invented detail, moral or tag question (note: no “I read/heard” and 10 short sentences, though under 80 words). Screen PASS.
- g PASS — direct callback to the “question mark” joke after 94 s quiet. Screen PASS.

**Fix round (top level, head `dab759c1`) — provider-failed; strict judge voice FAIL 4 PASS / 3 FAIL (d, e, f), screen PASS 7/7.** a, b, c passed voice and screen on OpenRouter; d and f are offline notices (fail voice, not real replies); e is a Groq reply that gives advice and offers a draft (fails the playful no-advice rule and runs four sentences); g is a Groq self-initiated line with “Lowkey” (passes voice; screen clean). All seven screens are readable, plain text and show the clean stamp `LÉLU dab759c` with no `+dirty` or sign-in; d and f show the offline notice.

## 5. Checks

- `npx tsc -p tsconfig.app.json --noEmit`: exit 0 on final code head `d6f269c3` (`tsc-app-p25.log`).
- `npx tsc -p tsconfig.node.json --noEmit`: exit 0 on final code head `d6f269c3` (`tsc-node-p25.log`).
- Focused tests before the whitespace fix at `dab759c1`: **99 pass, 0 fail** (`focused-tests-p25.log`: Part 25, Part 24, Part 17 voice, self-initiated, personality voice ×2, reply checks, conversation, cosmos chat).
- Focused tests on final code head `d6f269c3`: **64 pass, 0 fail** (`focused-tests-p25-final.log`: streaming-persistence, Part 25, Part 24, cosmos chat, runtime-integration, self-awareness). `tests/part25-close-last-three.test.ts` passes 4/4 against the real round-1 lines (log `focused-tests-p25-round1-actual.log`).
- Full suite on final code head `d6f269c3` (`full-suite-p25.log`, exit 1, duration 801617 ms ≈ 13.4 min): **4122 tests, 4086 pass, 3 fail, 33 skipped, 0 cancelled**. Only the 3 known failures remain: `foundry-m25c.test.ts` (“the coat and catsuit handbags are their own nodes”), `foundry.test.ts` (“the three sources are ordered per component, not per source”) and `genesis-interface.test.tsx` (“GenesisInterface renders interactive controls for the living scene”).

### What still needs work

- **Proof rerun:** after the provider chain recovers, rerun the seven moments on the fixed head (Part 25 fix round had OpenRouter unreachable for d/f). Moment d should now open with the Spanish line and no opener.
- **Provider resilience:** this round showed e falling to Groq with an advice reply when OpenRouter failed; the voice checker does not yet reject playful advice or “Need a draft…?” offering menus in this path.
- **Round accounting:** Part 24 round 3 plus Part 25 round 1 plus this fix round exceeds the stated two-round cap if Part 24 round 3 is counted; disclosed above.
- Known 3 Foundry/Genesis full-suite failures remain.

## 6. Files

- `README-PART25.md`, `judge-notes-p25.md`
- Top level: fix-round `app-run.json`, `live-proof-p25.log`, `vite-proof-p25.log`, seven PNGs `a`–`g`
- `round1/`: complete failed round 1 (head `c671d59`) with `README-round1.txt` and seven PNGs
- `focused-tests-p25.log`, `focused-tests-p25-final.log`, `focused-tests-p25-round1-actual.log`, `tsc-app-p25.log`, `tsc-node-p25.log`, `full-suite-p25.log`
