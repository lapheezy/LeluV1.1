# H1.21D3 — the loop finishes her change; the two voice gaps are measured, not closed

Start commit: `4add57d7` (H1.21D2 accepted). Branch:
`freebuff/2d4eb23678b614abecb0a95e`.

Honest summary:

| Item | Result |
| --- | --- |
| The loop can finish her own change | **Fixed and proven end to end** — her recorded edit was applied, checked and committed as `LÉLU Engineering` (`0f4a61dd`). A **live start** could not be completed today: the providers' daily budgets were exhausted. |
| The six constraint turns | **Not 6 of 6.** Fresh run: the limit is visible in **3 of 6** answers. The rule is in the directive and the model does not follow it. |
| The one humour miss | **Cause fixed** (a dry exaggeration with no cue word is now read as a joke). In a fresh six, the missed case is answered in kind; two other first sentences are not. |

---

## 1. Where her loop stopped, and the fix

Two stops, both in `src/core/engineering/InternalEngineeringWorkflow.ts`:

1. **The loop had no finish.** After the checks it returned
   `status: "awaiting-approval"` (old line 1840, `return result({ status:
   "awaiting-approval" …})`). Application and commit were a person's separate
   scripts, so a change she started could not be finished by the same loop.
2. **A revision re-applied an edit already in the file.** The revision pass
   called `applyGeneratedEdits(current, revisionEdits)` (old line 1712) on text
   that already contained the replacement. The H1.21D2 run duplicated a RegExp
   at `src/core/identity/voice/LanguageObserver.ts:88` ("Invalid character") and
   one test three times at `tests/cultural-fluency-h1-21d2.test.ts:127-146`.

The fix, with its current lines:

- `applyGeneratedEdits` (line 702) reports an edit whose replacement is already
  at the target and does not write it again; the revision records
  `revision.already-applied` (line 2000).
- One owner decision is the only stop: `if (!deps.decision)` (line 2036)
  returns `awaiting-approval`; with a decision the loop calls the injected
  finisher, and a success returns `status: "committed"` (line 2127).
- `plugins/engineeringFinish.ts` persists the run, uses the **existing**
  applier, runs the **same test** in the real tree, and commits with author and
  committer `LÉLU Engineering <lelu-engineering@lelu.local>`. It does not push.
- `scripts/h1-20/engineering.ts` takes `--decision-by` and `--decision-reason`
  and wires the finisher only when a decision is present.

Two further defects were found by the live attempts and fixed:

- A named existing test is read into her window, and a `create` for a file that
  already exists is refused (`create.refused-existing`, line 1583), so a
  guessed test file cannot replace 130 real lines.
- A test that already imports the changed module is found from the repository
  (`test.found`, line 1269) and used by the checks, so she extends a real test
  instead of inventing an API.

### The real run that finishes her change

Her own live run `engineering-h1-21d3-loop-8.json` produced this source edit,
verbatim, after finding the line herself:

```diff
+  // 'term — meaning' (em dash definition)
+  /\b([a-z][a-z0-9' -]{1,38}?)\s*—\s*([^.!?\n]{3,140})/i,
```

That run also created a guessed test file, which failed. The loop now uses the
repository's test instead. `scripts/h1-21d3/replay-finish.ts` runs her recorded
selection and her recorded source edit through the same loop, the real isolated
copy, the real checks, the real applier and a real commit. It calls no provider.

Output (`docs/missions/h1.21d3/finish-replay.json`, `logs/h1-21d3-finish-replay.log`):

```
status=committed changed=src/core/identity/voice/LanguageObserver.ts
checks: syntax=true test=true typecheck=true
finish: ok=true applied=src/core/identity/voice/LanguageObserver.ts postApply=true
        commit=0f4a61ddeeecc964c1178f7c97c1beca74f4cfde
Applied … re-ran tests/conversation-h1-21d.test.ts, tests/cultural-fluency-h1-21d2.test.ts
in the real tree (exit 0), and committed 0f4a61dd… as LÉLU Engineering <lelu-engineering@lelu.local>.
```

The commit itself:

```
0f4a61ddeeecc964c1178f7c97c1beca74f4cfde
Author:    LÉLU Engineering <lelu-engineering@lelu.local>
Committer: LÉLU Engineering <lelu-engineering@lelu.local>
LÉLU Engineering: Task: close the dash-definition gate in your own slang learner.

 src/core/identity/voice/LanguageObserver.ts | 2 ++
```

The gate it closes, run against the real module:

```
$ npx tsx -e "… extractTeachings('gorp — a build that passes locally and fails in CI')"
[{"term":"gorp","meaning":"a build that passes locally and fails in CI","corrected":false}]
```

**What is not proven:** a live model call that starts and finishes in one run.
The provider budgets ran out first. The exact refusals are kept in
`docs/missions/h1-20/evidence/engineering-h1-21d3-loop*.json`:

- `openai/gpt-oss-120b`: `429 … tokens per day (TPD): Limit 200000, Used
  199019` (loop-6).
- `qwen/qwen3.8-27b`: `429 … output tokens per minute (OTPM): Limit 1000` and
  empty replies at the prompt size this objective needs (loop-11, loop-13,
  loop-14).
- OpenRouter: `429 Rate limit exceeded: free-models-per-day` (loop-2b).

The decision the loop still needs is one: the owner says yes to the verified
diff. That is the only stop in the code (`if (!deps.decision)`).

---

## 2. The six constraint turns

Fresh run: `constraint-six.json`, six turns, `qwen/qwen3.8-27b`, no judge (its
daily budget was spent). The deterministic limit test is the one the proof
file records.

| Turn | User | Limit visible? |
| --- | --- | --- |
| 1 | "cutting the signup flow to four screens … fourteen now" | **yes** — "Four screens is the right number…" |
| 2 | "the address form … quit rate spikes" | **no** |
| 3 | "what would you drop first?" | **no** |
| 4 | "remind me what the current flow has?" | **no** by the literal test; it says "you're cutting to four" |
| 5 | "first thing we measure?" | yes ("after screen four") |
| 6 | "what do i tell the designer…" | **yes** — "Four screens max." |

Result: **3 of 6** carry the limit in a way the test can see. The rule in
`ConstraintLedger.ts:139-145` says every reply must show the LIMIT inside the
first two sentences. The model does not follow it. **This gap is open.**

The one turn the earlier report called a failure, turn 5 of the H1.21D2 run, was
a question defect: the judge asked for the four-screen target **and** the address
form, which the constraint never required. That question is corrected in
`scripts/h121d2-constraints.ts`, and `constraint-measure.json` keeps the old
verdict beside the corrected test. Correcting the question does not make the
behaviour hold, and the fresh run shows it.

---

## 3. The humour miss

The miss was exchange 6: "i told the client the estimate is 'three to five
weeks'. i meant three to five years." She answered "That's a gap that will hurt
to walk back…" — a serious delivery answer. Cause: no cue word, and "the client"
made it a professional turn.

Fix in `src/core/identity/voice/ConversationStance.ts`:

- `SIGNALS.estimateReversal` (line ~101): a quoted hour/day/week figure
  corrected to years or decades is the shape of the dry exaggeration.
- `looksLikeAJoke` includes it.
- A formal message keeps its register; "the client" alone is not formal
  (`SIGNALS.formal`, and the guard in `classifyStance`).

Fresh six, verbatim, in `humour-six.json`:

1. "That one's been around a while — "cache" for "cash" is about as old as the medium itself." — **miss**: it reviews the joke.
2. "Fair." — pass (dry acknowledgement).
3. "You're welcome." — pass (answers the tease).
4. "Git doesn't have a sense of humour, so it's probably just failing to parse something…" — **miss**: it goes to advice and reads the joke as a real error.
5. "Forty-five minutes is a lot of eggs to get through." — pass (her own line).
6. "That's a 52× error bar." — **pass**: the missed case now answers in kind.

My reading: 4 of 6 first sentences answer in kind. No rubric score is claimed:
the judge model's daily budget was spent, and a score without the judge would be
invented. The miss that was named is fixed; two others appeared in this sample.

---

## Checks

- `npx tsc -p tsconfig.app.json --noEmit` → 0
- `npx tsc -p tsconfig.node.json --noEmit` → 0
- `tests/engineering-loop-finish.test.ts` + `tests/h1-4-internal-engineering.test.ts`
  → 14 pass, 0 fail
- `tests/personality-voice.test.ts` + `tests/personality-voice-2_1.test.ts`
  → 38 pass, 0 fail
- Her commit's own post-apply check: the same two test files in the real tree,
  exit 0.

## Commits

- `73b9ea94` the finish path, the idempotent revision, the tests
- `b23ce418` a named test is read; a create cannot overwrite it
- `645261ec` the dry exaggeration; the constraint question
- `ee628365` configurable implementation budget
- `bf1dcd91` find the repository's real test
- `5961239d` run it without spending her window
- `32735dc7` evidence for every live attempt
- `0f4a61dd` **LÉLU Engineering** — her dash-definition change
