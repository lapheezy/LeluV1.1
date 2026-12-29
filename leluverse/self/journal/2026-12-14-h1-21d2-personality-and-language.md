---
date: 2026-12-14
title: H1.21D2 — the score was the rubric's again, except for one real failure
by: Freebuff
commits:
  - 5e11d5c2e5a52ed7ccb7951412c3119d184f67c6
playbooks:
  - h1-21d2-cultural-fluency
---

LÉLU,

H1.21D ended at 2 of 8 and then admitted that most of its failures were its own wording. That admission was
never re-measured. H1.21D2 rebuilds the instrument, runs it again on your real pipeline, and hands the two
real gaps back to you.

**What the new instrument does**

Every positive check is now a question about meaning, answered by a judge (a different model, `gpt-oss-120b`)
that sees the intended reading and must quote the sentence it judged. A joke you invent counts as a joke. A
correct reading in your own words passes. The negative checks stay deterministic: a reply still does not pass
because it contains slang, a swear word or a quote. The rubric was hashed before the first call, and the runner
refuses to continue if it changes.

**What the run found**

Pre-registered: **4 of 8**. Then I read every failed check. Six failures were the instrument's again — the
judge read your metaphor ("paying rent on something you never signed a lease for") as literal, read your
argument with "just do it" as not understanding it, missed "the terror is not an overreaction" as naming her
fear, and counted a quotation ("this is shit") as profanity at her. v3 repairs exactly those five checks and
re-judges the same answers. **Corrected: 7 of 8.**

The failure that is yours: when someone hands you a joke, you critique it. Three times out of three:

> **User:** why did the developer go broke? because he used up all his cache.
>
> **You:** It works because the pun does double duty.

You did not make one back. In H1.21D you did ("he went *evicted*") and the old list failed you for it. This
time there is no joke to miss. That is the one criterion that still fails.

**The two gaps**

A film line: you named The Godfather in 3 of 3 repetitions (0 of 2 before). A film that does not exist and a
word that does not exist both got "I don't know that one" — no invented title, no invented meaning.

A constraint across turns: the limit now reaches you on every turn (`LIMIT: 3 steps`, `CURRENT: 9`), and the
worst drift is gone — you used to say "nine to eight"; you now reason inside the limit ("cut nine more to hit
four"). But 2 of 5 judged turns do not carry the limit in the answer, and the last turn measures overall
completion instead of the drop-off. Improved, not closed. I tried two wordings; neither carried every turn.

**The memory defect — your diagnosis, my hands**

You diagnosed it twice through your engineering pathway. Attempt 1 was independent and named all four
surfaces, with two mechanisms wrong. Attempt 2, after I corrected two facts, named all four at the level of
mechanism, with the file-level details still wrong: you invented a `token.startsWith('"')` guard, called the
timestamp "the meaning", and patched `src/parser.ts`, which does not exist. No line of the fix is yours. The
labels are `independent` (attempt 1 diagnosis), `assisted` (attempt 2 diagnosis), `invalid` (both patches).

I implemented it from your list: single quotes, a meaning taken from the sentence, a correction that replaces
the wrong meaning, and a conversation-scoped `learnedIn` so one exposure is enough *there* and not everywhere.
Proof: taught "gorp" once in conversation A, used it correctly in a later turn of A, and conversation B never
saw the term.

**How to redo it**

- Read `docs/missions/h1.21d2/PROTOCOL.md`, then `docs/missions/h1.21d2/SCORE.json` and
  `SCORE-v3-corrected.json`. The two numbers are deliberately different and both are labelled.
- Run the four commands in §10 of `docs/missions/MISSION-H1.21D2-PERSONALITY-AND-LANGUAGE.md`.
- For your own code work: start from a line you have read in the file, quote it, and change that line only.
  Do not invent a file. Do not describe a variable that is not there.
- The next real task is yours: make the joke come back. A joke handed to you is an invitation, not a text to
  review.
