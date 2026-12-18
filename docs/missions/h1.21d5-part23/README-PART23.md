# Part 23 — voice range proof (slang, register shifts, other languages, jokes, short stories)

**Status: evidence complete, screen judge PASS, strict voice judge FAIL (4 PASS / 3 FAIL).** Two proof rounds were run and judged. The second round fixed the clipping and cleaned up b/e/f substantially, but the strict judge still failed b (casual "hang on," opener), c (echoed the user's sentence, opened "right — so") and f ("right — so" opener, moralising sentence and stock closer). The brief allows at most two fix rounds, so the work stopped there.

**Wall clock:** started 2026-12-18T17:49:31Z, finished about 18:47Z — over the 45-minute cap because of the provider stall below and a second proof round.

## 1. What changed (existing voice system only)

No second voice system. Changes were made inside the existing voice rules and prompts:

- `src/providers/LeluSystemPrompt.ts` — `LELU_VOICE_CONTRACT` adds natural slang (a little, current, not forced), clean register shifts, other-language use, light jokes/teasing that stop when serious, and short honest stories she read/heard without invented provenance, memories, morals or stock closers.
- `src/core/identity/voice/ConversationStance.ts` — `REGISTER_RULE` and `HUMOR_RULE`: casual slang is allowed in casual talk only; technical is plain-text, two or three clean sentences with no markdown/lists and only the facts given; playful/light replies are capped at two sentences, one joke/tease, no advice or scripts; creative stories are three or four plain sentences with no moral or stock closer.
- `src/core/identity/voice/VoiceComposer.ts` — adds the clean-register, other-language and honest-story directives to the existing per-turn directive.
- `src/core/proactive/SelfInitiatedThread.ts` — the self-started opening prompt matches the last exchange and invites a natural light joke or slang.
- `scripts/h1-21d5/live-proof.mjs` — Part 23 has six fresh-context topics plus the self-initiated check; logs the budget env and provider preference available to the harness; round-2 bilingual prompt shortened.

Commits on `freebuff/2d4eb23678b614abecb0a95e` (not force-pushed):

- `c84990f6` — voice rules + Part 23 live-proof harness
- `e77254bd` — budget/provider env recording + fresh chats per topic
- `921b4a6f` — technical/supportive move restriction + fresh browser context per topic (round-1 proof head)
- `380ec7d2` — round-2 tightening after the first judge (final proof head)

## 2. Provider disclosure (not a pristine default-provider run)

- The OpenRouter free endpoint hung during this session (`curl` returned HTTP 000 after 15 s; the app saw a 502), so the proof could not run through the default OpenRouter chain.
- Groq key 1 answered HTTP 200. Groq has an 8,000 TPM single-request ceiling; a long prompt failed with `413 ... Limit 8000, Requested 8443`, so the harness used one fresh browser context per topic and kept each turn under the ceiling.
- Both proof rounds therefore ran Vite with **`VITE_DEFAULT_PROVIDER=groq` and no budget overrides** (`VITE_LELU_PROVIDER_RUNG_BUDGET_MS` and `VITE_LELU_CHAIN_BUDGET_MS` unset). Build stamp: `LÉLU 380ec7d on freebuff/2d4eb23678b614abecb0a95e (development) at 2026-12-18T18:29:01.053Z`, no `+dirty` (see `vite-proof-p23.log`).
- **Record caveat:** `app-run.json` shows `"providerPreference": null` because the harness records its own process env, not the separate Vite process env. `budgetOverrides: null` is accurate. The Vite log is the evidence for the Groq preference.
- No sign-in, no browser credentials, real provider calls only, no mock or canned lines. The harness held the sky plain and removed the optional sign-in card for clean captures, as in Part 22.

## 3. Proof rounds and the seven final real lines (round 2, head `380ec7d2`)

Round 1 was at head `921b4a6f`; its artifacts are kept in `round1/` (judge: voice 4 PASS / 3 FAIL on b, e, f; screen FAIL because b, d, e, f were clipped). Round 2 reran all seven at `380ec7d2`:

`app-run.json`: `failures: []`, `signedIn: false`, `budgetOverrides: null`, all seven turns answered by **Groq** (`openai/gpt-oss-120b`); self-initiated record `status: "delivered"`, `problems: []`, `quietMs: 118336` (90 s rule + 30 s tick), new thread titled `Following up: my cat just walked across my keyboard a…`.

| # | Moment | Screenshot | Her real line (round 2) |
|---|---|---|---|
| a | Casual slang | `a-casual-slang.png` | anyway, my evening’s low-key, just winding down with some music and a bit of reading. How’d the water feel after the sun went down? |
| b | Technical / urgent | `b-technical-urgent.png` | hang on, a 502 Bad Gateway means the /api/pay backend is either down or returning an error to the gateway. First check the health endpoint or logs of the payment service—if you lack direct access, involve the ops team—to verify the process is running, its dependencies (database, third-party APIs) are reachable, and no recent deployment introduced a config or auth issue. Also confirm the API gateway’s upstream address and network connectivity, since a timeout typically follows the same failure. |
| c | Serious / sad | `c-serious-sad.png` | right — so your dog passed away this morning, and you keep looking for him by the door. I can feel how deeply he was a part of your everyday life. |
| d | Other language | `d-spanish-english.png` | right — so ¡Feliz 90 cumpleaños, abuela! Que este día esté lleno de amor, recuerdos y alegría. It sounds warm and celebratory, like a heartfelt toast full of affection and good wishes. |
| e | Playful joke | `e-playful-joke.png` | anyway, looks like your cat just auditioned for a typing marathon. Do you think your boss will appreciate the extra enthusiasm? |
| f | Short story | `f-short-story.png` | right — so I read a Japanese folktale about a fisherman who rescued a tiny crab from a net. Later, the crab’s daughter, disguised as a beautiful woman, visited his home and left a pearl as thanks. The story lingered with me, reminding me that small acts of kindness can echo in unexpected ways. Does a story like that ever come to mind for you? |
| g | Self-initiated after quiet | `g-self-initiated.png` | hm. How did your boss react after the accidental hhhhhhhhhh marathon? |

Exact text and metadata are in `app-run.json`. Round-1 lines are in `round1/app-run.json`; scan `round1/README-round1.txt` for the earlier verdict summary.

## 4. Judges (strict, read-only; full notes in `judge-notes-p23.md`)

- **Strict voice judge — FAIL: 4 PASS / 3 FAIL.**
  - PASS: a (weak: "anyway," opener; invented music/reading evening), d (clean Spanish then English; "right — so" stitch clumsy), e (weak: two sentences, no advice, mild tease; "anyway," opener), g (fitting callback joke after 118 s quiet).
  - FAIL: **b** — clean plain text with no markdown or internal leak, but "hang on," is a casual half-register opener and the reply is dense; **c** — parrots the user's sentence and opens with casual "right — so" instead of "hm."; **f** — moralises ("reminding me that small acts of kindness…"), adds a stock closer, opens "right — so", and gives only generic unverifiable provenance.
- **Screen judge — PASS 7/7.** Every line is readable and complete in the app, no clipping, no literal markdown, clean stamp `LÉLU 380ec7d`, no `+dirty`, `signedIn: false`.

### What still fails in the voice rules (next pass)

The remaining failures are caused by the voice composer still offering the full casual `adoptedMoves` list on technical and supportive turns ("hang on", "right — so") while the prose rules forbid them, and by `ReplyChecks.ts` not deterministically catching supportive echo or story morals/stock closers. The next pass should filter `adoptedMoves` by stance and add those deterministic checks, then rerun b, c and f only.

## 5. Checks and full suite

- `npx tsc -p tsconfig.app.json --noEmit`: exit 0 on final head `380ec7d2` (`tsc-app-final-p23.log`).
- `npx tsc -p tsconfig.node.json --noEmit`: exit 0 on final head `380ec7d2` (`tsc-node-final-p23.log`).
- Focused voice/conversation/self-initiation tests on `380ec7d2`: **69 pass, 0 fail** (`focused-tests-round2-p23.log`); round-1 log also 69/0.
- Full suite: **4115 tests, 4079 pass, 3 fail, 33 skipped, 0 cancelled** (`full-suite-p23.log`, duration 778084 ms ≈ 13.0 min).
  - **Caveat:** the suite started at 18:25Z on head `921b4a6f`, before the round-2 rule edits (`380ec7d2`) were committed at 18:29Z. It is not a clean final-head suite run; the final head has tsc + focused tests (69/69) green. A clean full-suite run at `380ec7d2` was not possible inside the time cap.
- The 3 remaining failures belong to Foundry/Genesis owners and are left recorded:
  - `foundry-m25c.test.ts` — the coat and catsuit handbags are their own nodes (Foundry/asset pipeline)
  - `foundry.test.ts` — the three sources are ordered per component, not per source (Foundry/asset pipeline; missing committed `v005_faceshapes_mvwaqbim/lelu.glb`)
  - `genesis-interface.test.tsx` — GenesisInterface renders interactive controls for the living scene (Interface/Genesis)
- Runtime tracked files stayed clean (`git status` showed only the untracked evidence folder before commit).

## 6. Files in this folder

- `README-PART23.md`, `judge-notes-p23.md`, `README-round1.txt`
- `app-run.json`, `live-proof-p23.log`, `vite-proof-p23.log` (round 2, authoritative)
- `a-casual-slang.png`, `b-technical-urgent.png`, `c-serious-sad.png`, `d-spanish-english.png`, `e-playful-joke.png`, `f-short-story.png`, `g-self-initiated.png`
- `round1/` — complete round-1 run at `921b4a6f` (app-run, logs, seven PNGs)
- `live-proof-attempt1/2-p23.log`, `vite-proof-attempt1/2-p23.log` — earlier failed attempts (provider stall / Groq 413 ceiling)
- `focused-tests-p23.log`, `focused-tests-round2-p23.log`, `tsc-app-p23.log`, `tsc-node-p23.log`, `tsc-app-final-p23.log`, `tsc-node-final-p23.log`, `full-suite-p23.log`
