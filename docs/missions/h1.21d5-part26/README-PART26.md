# Part 26 — one clean real-app rerun on the fixed head, plus a no-advice guard for playful turns

**Status: partial. The playful no-advice guard works and is tested; the provider health-check/retry path is in the harness; round 1 fixed d and passed 6/7 voice, and the fix round fixed f's source/closer but introduced two new voice misses (d phonetic respelling, f 5 sentences/interpretation) and ended with an OpenRouter 429 outage on g. No clean round was achieved within the two-round cap.**

## 1. What changed

- `src/core/identity/voice/ReplyChecks.ts`
  - **Playful no-advice guard** (`playfulAdviceProblem`): on playful/joking turns, rejects advice (`you should`, `consider`, `can/could defuse/swing/...`, apology/blame/send/write patterns), tells-them-what-to-do imperative sentence starts, draft/script offers (`Need a draft…?`, `Want me to write…?`, etc.) and closing menu questions in the last sentence. Wired into `voiceHeld` when `context.playful` is true; `AIService` sets `playful` from `stance.register === "playful"` and passes it into both the primary and fallback reply paths.
  - **Learned-story source fix**: `NAMED_SOURCE_PATTERNS` now recognizes a named work opened with `In` (e.g. “In Plato's Republic, Book II”) and adds Plato, Republic, Aristotle and other classical authors/works.
  - **Stock closer fix**: `storyCloserProblem` now also rejects “the detail that stays” alongside “the detail that stuck”.
- `src/core/identity/voice/ConversationStance.ts`, `src/providers/LeluSystemPrompt.ts`, `src/core/AIService.ts`: playful rule bans advice, telling the user what to do, draft/script offers and closing menu questions; the fallback provider gets the same rule.
- `scripts/h1-21d5/live-proof.mjs`
  - Part 26 runs fresh contexts per moment.
  - Preflight health check now makes a real OpenRouter inference probe (`chat/completions` with the default free model), not just the models endpoint; records `healthChecks`.
  - During topics, an offline notice triggers an OpenRouter probe, records a `during` health check, waits 12 s, reopens a fresh context and retries the same prompt (up to 4 attempts); a still-offline turn is recorded as `provider-offline`, not counted as a proof round.
  - Part 26 also runs the deterministic checks (`markdown`, `casualSlang`, `storySource`, `storyCloser`, `playfulGuard`) and records them in `part25Checks`.
  - Self-initiated offline notices are recorded as `provider-offline` with a health check; a full self-initiated retry was not exercised in this run.
- `tests/part26-playful-guard.test.ts`: fails the Groq e line and “Need a draft…?” / advice lines; passes the round-1 e line and a genuine follow-up; guard applies only to playful turns.
- `tests/part25-close-last-three.test.ts`: added assertions for “In Plato's Republic” as a named source and “the detail that stays” as a stock closer.

## 2. Provider and proof setup

- Default provider chain, no provider override (`providerPreference: null`), no budget overrides (`budgetOverrides: null`), `signedIn: false`. No default provider changed in code.
- OpenRouter primary keys (`OPENROUTER_API_KEY`, `_2`) were already at the free daily limit (HTTP 429 `free-models-per-day`) at the start of the run. The proof used the existing spare key slot `OPENROUTER_API_KEY_7` (recorded as `keySelection: "OPENROUTER_API_KEY_7"`), same provider and model. All three keys later hit the same 429 daily limit during round 2's g turn.
- Build stamps: round 1 `LÉLU 9dccb73`; round 2 `LÉLU f327d11`; both clean, no `+dirty`.

## 3. Proof rounds (round 1 and one fix round)

**Round 1 (`round1/`, head `9dccb73`, 21:20–21:27Z)** — all seven turns from OpenRouter; preflight inference probe 200; `failures: []`; opener check PASS; all deterministic checks PASS.
- a: “sounds like a proper evening. sand between your toes, cold drink — that's a vibe. mine's quiet. just here, ticking over. no beach, but no complaints either. what kind of drink?”
- b: “A 502 from /api/pay means the gateway reached the endpoint but the upstream payment service failed to respond or crashed. Check the payment service logs for recent errors or OOM kills. Verify the service process is still running and listening on its port. Confirm the gateway upstream config points to the correct host and port, and that no recent deploy changed the service name or health check path.”
- c: “hm. that habit of looking by the door — it doesn't switch off just because the world changed this morning.”
- d: “noventa primaveras y sigues siendo el corazón de la familia — te queremos infinito. in english it sounds like: "ninety springs and you're still the heart of the family — we love you endlessly"”
- e: “hang on — your cat just negotiated in a language only chaos speaks. what did the boss actually reply?”
- f: “In Plato's Republic, Book II, Glaucon tells the story of Gyges, a shepherd who finds a ring that makes him invisible. He uses it to seduce the queen, kill the king, and take the throne. Plato uses it to ask whether anyone would be just if they could act without consequence. The detail that stays is the ring itself — a simple gold band, found in a cracked bronze horse inside a chasm opened by an earthquake.”
- g: “did the boss actually reply or is the chaos still pending?” (quietMs 107240)
- Strict judge: **voice 6 PASS / 1 FAIL (f)** — f names the source but failed the old `learnedStorySourceProblem` pattern and used the stock closer “The detail that stays”. **Screen 7/7 PASS** (plain text, no asterisks, clean stamp `9dccb73`).

**Fix round (`round2/`, head `f327d114`, 21:34–21:40Z)** — a–f from OpenRouter; g hit the 429 outage.
- a: “fair — that sounds like a proper evening ngl. mine's been quiet, just sorting through some project notes with a cup of tea. how was the water?”
- b: “A 502 from /api/pay means the gateway reached the upstream payment service but got no valid response — the service is down, crashing, or timing out internally. Check the payment service health endpoint directly (bypass the gateway) to confirm it is alive. Check the gateway or load balancer logs for upstream connection errors, timeouts, or rejected requests. Check whether a recent deploy, config change, or downstream dependency (database, payment provider) started failing at the same time.”
- c: “hm. The threshold still holds the shape of where he waited.”
- d: “Feliz 90 años, abuela — que la vida te siga regalando días dulces y manos que te quieran. In English it sounds like: feh-LEES no-VEN-ta AH-nyos, a-BWEH-la — keh la VEE-da teh SEE-gah re-GA-lan-do DEE-ahs DUL-ses ee MA-nos keh teh kee-EH-ren.”
- e: “Your cat just negotiated in binary — "hhhhhhhhhh" translates to either "yes absolutely" or "feed me now" depending on the boss's sense of humour. Did they reply, or is the whole team still decoding it?”
- f: “The Ring of Gyges, from Plato's Republic, Book II. A shepherd named Gyges finds a bronze horse in a chasm opened by an earthquake; inside is a corpse wearing a gold ring. He takes the ring and discovers that twisting its bezel makes him invisible. With this power he seduces the queen, kills the king, and seizes the throne of Lydia. Plato uses it to ask whether anyone would remain just if they could act without consequence.”
- g: **offline notice** — “I'm in offline mode right now — all AI providers are unreachable or unconfigured…” (`provider: "offline"`, `status: "failed"`, 429 `free-models-per-day` on all three OpenRouter keys at 21:40:47Z). Not a voice result; recorded as `provider-offline` in `failures`.
- Deterministic checks: markdown PASS, casualSlang PASS, storySource PASS, storyCloser PASS, playfulGuard PASS; opener check PASS (but includes the offline notice as g's line).
- Strict judge: **voice 4 PASS (a, b, c, e) / 2 FAIL (d, f) / 1 outage (g)** — d gives a phonetic respelling instead of the English reflection; f is 5 sentences and ends with an interpretation (“Plato uses it to ask whether anyone would remain just…”). **Screen 6/7 PASS**, g not delivered (offline notice screenshot shows the cat conversation).

## 4. Checks

- Focused tests on the guard at `2c698f0f`: **116 pass, 0 fail** (`focused-tests-p26.log`).
- Focused tests after the source/closer fix at `f327d114`: **12 pass, 0 fail** (`focused-tests-p26-fix.log`: Part 26, Part 25, Part 24, outfit-switching).
- `npx tsc -p tsconfig.app.json --noEmit` and `npx tsc -p tsconfig.node.json --noEmit`: exit 0 on `2c698f0f` (`tsc-app-p26.log`, `tsc-node-p26.log`); rechecked on the final head below.
- Full suite on the final app/test head `f327d114` (`full-suite-p26-final.log`, run in an isolated worktree so the proof's runtime manifest writes could not race the outfit test): **4124 tests, 4086 pass, 5 fail, 33 skipped, 0 cancelled, 857 s, exit 1**. The 3 known failures are `foundry-m25c.test.ts` (“the coat and catsuit handbags are their own nodes”), `foundry.test.ts` (“the three sources are ordered per component, not per source”) and `genesis-interface.test.tsx` (“GenesisInterface renders interactive controls for the living scene”). The 2 extra failures (`tests/resource-sandbox.test.ts`: “sandbox: an installed module is reused, not reinstalled” and “curated proofs for reusable installed modules pass in the sandbox”) are worktree-environment artifacts: the sandbox child could not read the symlinked `node_modules` outside the worktree (`Access to this API has been restricted. Use --allow-fs-read`). The same file passes **7/7** in the main workspace (`resource-sandbox-main.log`). `tests/outfit-switching.test.ts` passed in the worktree suite.
- Earlier suite on `9dccb73` (`full-suite-p26.log`, run concurrently with the proof): 4124 tests, 4087 pass, 4 fail, 33 skipped, 0 cancelled, 769 s. The 4th failure was `tests/outfit-switching.test.ts` (“she changes on her own by occasion, and keeps a look a person chose”) caused by the proof changing `character.json` `currentLook` while the suite copied the repo manifest; it passes after restoring the runtime files (`focused-tests-p26-fix.log`).
- Final focused tests on the final head (`focused-tests-p26-final.log`): **23 pass, 0 fail** (Part 26, Part 25, Part 24, outfit-switching, self-awareness). `tsc` app/node exit 0 (`tsc-app-p26-final.log`, `tsc-node-p26-final.log`).

## 5. What still needs work

- **Clean proof round:** OpenRouter free daily limit is exhausted on all configured keys until reset (or a key with credits). Once available, rerun the seven moments on the final head. d must give an English translation/reflection, not a phonetic respelling; f must stay to 3–4 sentences with no interpretive closer; g must be a real self-initiated line.
- **Self-initiated retry:** the harness records a self-initiated offline notice as `provider-offline` with a health check, but does not yet retry the self-initiated trigger after the wait.
- **Round accounting:** two proof rounds were used (round 1 + one fix round); no third round was run. The fix round was not clean.
- Known 3 Foundry/Genesis full-suite failures remain.

## 6. Files

- `README-PART26.md`, `judge-notes-p26.md`
- `round1/`: round-1 `app-run.json`, seven PNGs, `live-proof-p26.log`
- `round2/`: fix-round `app-run.json`, seven PNGs, `live-proof-p26-round2.log`
- `focused-tests-p26.log`, `focused-tests-p26-fix.log`, `focused-tests-p26-final.log`, `tsc-app-p26.log`, `tsc-node-p26.log`, `tsc-app-p26-final.log`, `tsc-node-p26-final.log`, `full-suite-p26.log`, `full-suite-p26-final.log`, `resource-sandbox-main.log`
