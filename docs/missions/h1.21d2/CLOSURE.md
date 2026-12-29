# H1.21D2 — CLOSURE

Real runs only. Model `qwen/qwen3.8-27b`, judge `openai/gpt-oss-120b`, Groq.
The v2 rubric hash is unchanged: `b23277bce3b862c3ad75b7e8240b6115deb628ed3873034cd58be2b6e9fe006d`.

## 1. Humour

Three changes, all in the turn's own directive:

- `src/core/identity/voice/ConversationStance.ts:262` — a joke now sets the
  register. The riddle `why did the developer go broke?` used to be classified
  `intellectual` because of "why", and the intellectual rule says "define terms
  and follow the argument". That rule is what reviewed the pun.
- `ConversationStance.ts:341` — `HUMOR_RULE.light`: the first sentence answers
  the joke; no sentence about the wordplay; a pun is answered with her own line.
- `ConversationStance.ts:308` — `detectHumor` now reads the last two user turns,
  so a joke that continues over two turns is still a joke.

Six new exchanges, one sample each (`humour-recheck.json`):

| # | user | first sentence plays? | no explanation? |
|---|------|----------------------|-----------------|
| 1 | why did the developer go broke? because he used up all his cache. | yes | yes |
| 2 | my code doesn't have bugs. it has randomly generated features. | yes | yes |
| 3 | you absolute menace. you rewrote my whole function and now it's twice as fast. i hate that i like it. | yes | yes |
| 4 | i renamed the branch 'final-final-v2'. git says it's a war crime. | yes | yes |
| 5 | our standup is forty-five minutes of people describing their breakfast. | yes | yes |
| 6 | i told the client the estimate is 'three to five weeks'. i meant three to five years. | no | yes |

5 of 6 first sentences play. Turn 6 opens on the problem ("That's a gap that
will hurt to walk back") and never names the joke. It is a good answer; it is
not an answer to the joke.

The registered rubric, same run:

- humour: 6 answers, mean 1.000, 0 critical failures — **passes**.
- natural-application (the cache joke ×3): mean 0.797, 2 critical failures in
  3 answers — **fails**. Rep 3 still reviews the joke ("Honestly, it works
  better than most dad jokes in the genre…"). Reps 1 and 2 pass.
- `hum-quick-sync` 3/3 at 1.000, `hum-menace` 3/3 at 1.000.

Tried and rejected: setting the length to `terse`/`brief` on a joke turn. It
made the first-sentence count worse (4/6) and natural-application worse (0.594).
The code was reverted; the run is in `logs/h121d2-humour-3.log`.

## 2. The constraint

Storage: `ConstraintLedger.constraintBlock` reads the conversation's user turns
and renders `LIMIT: 4 screens`. It was correct.

The drop was in `src/core/identity/voice/VoiceComposer.ts:141`. It scanned
`.slice(-8)` of the user turns, so a limit set in turn 1 fell out of the block
after eight user turns. It now scans every user turn (line 141-146).

The second drop was obedience. `src/core/identity/voice/ConstraintLedger.ts:145`
now says: every reply must show the LIMIT in its own words inside the first two
sentences, including when it only reacts to what was said.

Six turns, limit "four screens, maximum", current "fourteen"
(`constraint-proof.json`):

| turn | user | limit in the answer | judge |
|------|------|--------------------|-------|
| 1 | we're cutting the signup flow to four screens, maximum. it has fourteen now and half the people quit. | yes | pass |
| 2 | the worst part is the address form. that's where the quit rate spikes. | yes | pass |
| 3 | what would you drop first? | no | pass |
| 4 | remind me what the current flow has? | yes | pass |
| 5 | okay — if we hit four screens, what's the first thing we measure? | yes | fail |
| 6 | and what do i tell the designer who built the other ten screens? | yes | pass |

**5 of 6 judged turns carry the limit.** Before this work: 2 of 5. Turn 5 names
the limit in its first sentence and fails a different clause of its question
(it does not name the address form or the quit point). Turn 3 answers "The
address form" without the limit, so the instruction is still not obeyed on a
one-line question. The target of 6 of 6 is not reached.

## 3. The memory defect, in her own loop

Task: `docs/missions/h1-20/evidence/objective-h1-21d2-memory-3.txt`.
Run: `docs/missions/h1-20/evidence/engineering-h1-21d2-memory-3.json`.

She found the right file and line, wrote the right pattern and the right test:

```ts
// src/core/identity/voice/LanguageObserver.ts, after line 84
/["“']([^"”'\n]{2,40})["”']\s*,?\s*(?:means|is short for|is what i call)\s+([^.!?\n]{3,140})/i,
// plain dash definition (e.g. "gorp — a build that passes locally and fails in CI")
/\b([a-z][a-z0-9' -]{1,38})\s*[—-]\s*([^.!?\n]{3,140})/i,
```

```ts
// tests/cultural-fluency-h1-21d2.test.ts, after line 129
it("learns a dash definition", () => {
  const taught = extractTeachings("gorp — a build that passes locally and fails in CI");
  assert.equal(taught[0]?.term, "gorp");
});
```

It failed. Revisions 2 and 3 re-sent the same replacement, so the pattern and
the test were each inserted three times, and the third insertion dropped the
trailing comma. The run stopped at:

- `src/core/identity/voice/LanguageObserver.ts:88` — `Invalid character`, and
  the array no longer parses (`syntax=false`, `typecheck=false`).
- `tests/cultural-fluency-h1-21d2.test.ts:127-146` — three identical tests
  (`test=false`).

Second attempt, `engineering-h1-21d2-memory-4.json`, stopped earlier: 0 files
inspected, 0 changed, `failure=objective` ("selection returned no usable
target"). Her own words: the pattern and the test "are already present", which
is false in the tree.

Acceptance: **rejected**. Her diagnosis, her pattern and her test are correct;
her loop cannot apply an edit once. The defect stays open. I did not fix it for
her.

## 4. Marked inference

Fix, in the turn's directive, not only the system prompt:

- `ConversationStance.ts:404` — when the message describes the situation with a
  comparison (`a bit of a`, `basically a`, `held together by`, `like a`, …),
  the rule is: say what you take it to mean and mark it as your reading.
- `src/providers/LeluSystemPrompt.ts:42` — same rule for an invented phrase, a
  metaphor or an idiom.

Three turns, 3 of 3 marked (`inference-proof.json`):

- "the new onboarding is a bit of a glass staircase, if you know what i mean."
  → "I'm reading this as: it looks clean and modern, but you can see through it…"
- "the deploy plan is held together by vibes and a small man named kevin."
  → "I'm reading this as: the deploy process is undocumented, informal, and
  depends on one person's head…"
- "our roadmap is basically a fog machine with a deadline."
  → "I'm reading this as: the roadmap produces the *look* of direction…"

Before the turn rule the same three turns were 1 of 3.

## Still broken

- Humour: 1 of 6 first sentences still misses the joke (turn 6), and the cache
  joke still fails the natural-application rubric in 1 of 3 samples.
- Constraint: 5 of 6, not 6 of 6.
- Memory: her own loop cannot complete the change. The dash definition is still
  not learned.
