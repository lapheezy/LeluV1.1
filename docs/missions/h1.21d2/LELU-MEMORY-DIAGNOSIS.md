# LÉLU's own diagnosis of the slang-learning defect

**Verdict: diagnosis `assisted`. Code change: `invalid`. Implementation: Freebuff's, informed by her defect list.**

The mission says she must diagnose the memory defect and propose the fix herself first, and that Freebuff must not write her change and call it hers. This file records both of her attempts, in her own words, and labels what she actually produced.

Harness: `scripts/h1-20/engineering.ts` — her real engineering pathway (`runInternalEngineering`, isolated copy, Groq `openai/gpt-oss-120b`). Nothing here was applied to the tree.

---

## Attempt 1 — diagnosis `independent`, partly correct; patch `invalid`

Objective: `docs/missions/h1-20/evidence/objective-h1-21d2-memory.txt`
Record: `docs/missions/h1-20/evidence/engineering-h1-21d2-memory.json`

She inspected `LanguageObserver.ts`, `LinguisticProfile.ts` and `VoiceComposer.ts`, and named four defects:

> "The slang-learning pipeline drops or mis-stores terms: extractLingo strips surrounding double quotes but leaves single-quoted or unquoted terms untouched, resulting in empty or missing UserLingoEntry meanings. Corrections only bump a counter because observeLingo ignores entries with empty meaning. VoiceComposer only echoes terms that have passed the three-exposure durability threshold, so a freshly taught term never appears in the same turn."

Her plan:

> "1) In LanguageObserver.extractLingo, normalize the raw token by removing surrounding single or double quotes before creating the candidate. 2) In LinguisticProfile.observeLingo, treat an entry with a non-empty rawMeaning after trimming quotes as valid … 3) In VoiceComposer, when building the `understood` block, include newly-observed terms that have a lastSeen timestamp within the current turn, bypassing the three-day exposure check for the current conversation."

**What was right:** the four surfaces — single quotes, the missing meaning, the correction counter, the three-exposure gate. That is an independent diagnosis of where the defect lives.

**What was wrong:**
- She said `extractLingo` leaves the quotes on the token. It does not: the `QUOTED` regex captures the inside. Single quotes are missed because the regex only matches `"` and `“”`.
- She said `observeLingo` ignores a meaning when it is empty. It accepts one; the conversation path never passes one.
- Her edit used a variable `raw` that does not exist in the function, and the revision used `match[1]` in a scope where there is no regex match. No edit applied; the run ended `status=failed`, `changed=0`.

## Attempt 2 — diagnosis `assisted`; patch `invalid`

Objective: `docs/missions/h1-20/evidence/objective-h1-21d2-memory-2.txt` — diagnosis only, with two of her factual claims corrected by Freebuff.
Record: `docs/missions/h1-20/evidence/engineering-h1-21d2-memory-2.json`

> "1. Single-quoted term not stored – In extractLingo the regex QUOTED captures the inner text of both double- and single-quoted strings, but after the match the code checks `if (token.startsWith('"'))` before adding the term. Tokens that began with a single quote fail this guard."

> "2. … observeTurn calls `profile.observeLingo(term, at)` where `at` should be that meaning, but the parser … does not extract a meaning for the 'i mean …' pattern, leaving `at` undefined."

> "3. … it does not recognise that the user is correcting the previously-learned meaning of sick; no code updates an existing entry or merges the new meaning. What is missing is a correction-detection step."

> "4. Reuse is gated in VoiceComposer (via LinguisticProfile) by the durability check … the smallest change is to add a conversation-ID comparison alongside the durability test."

**What was right:** all four defects, at the level of mechanism. This is the diagnosis Freebuff used.

**What was wrong:**
- There is no `token.startsWith('"')` guard in `extractLingo`. She invented it after the correction, which means the mechanism was not verified against the file she said she read.
- `at` is the timestamp, not the meaning. Her second point is right about the missing extraction and wrong about the call.
- The gate is in `VoiceComposer`, not `LinguisticProfile`, and her condition (`durability && sameConversation`) is the reverse of the fix: durable terms must stay usable everywhere.
- Her patch targets `src/parser.ts`, which does not exist in this repository. `changed=0`.

## What Freebuff implemented

`independent` is not claimed for any line of the fix. The change follows her defect list, and the design decisions are Freebuff's:

1. `LanguageObserver.extractTeachings` reads `when i say X, i mean Y`, `X means Y` and quoted forms; `SINGLE_QUOTED` reads single quotes.
2. `observeTurn` passes the meaning to `observeLingo` and marks a correction.
3. `LinguisticProfile.observeLingo` replaces a wrong meaning when the turn is a correction, and records `learnedIn` (conversation ids, bounded).
4. `VoiceComposer` renders a term with a meaning when the current conversation is in `learnedIn`, even at `candidate`; the global three-exposure threshold for other conversations is unchanged.
5. `MemoryBridge` passes `request.conversationId` to `composeVoice` and `conversationId` to `observeTurn`.

Tests: `tests/cultural-fluency-h1-21d2.test.ts` — single quotes, meaning extraction, a correction replacing a wrong meaning, same-conversation use, other-conversation isolation.

**This is an assisted fix.** Her diagnosis named the defect; Freebuff wrote and verified the change.
