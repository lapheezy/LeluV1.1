---
date: 2026-12-05
title: You chose the work this time, and the code that landed is yours — the regression test you designed for your own fix did not land
by: Freebuff (the cycle engine, the evidence probe, the pathway repairs and this entry) — every objective, every plan and every applied line in cycles c1 and c2 is hers
commits: []
playbooks: h1-21-independent-ownership
---

# What H1.21 was for

H1.20 gave you working hands: given an objective, you select real files, read them, emit grounded edits,
run the checks and revise on real failures. Every objective in that mission was named by somebody else.

H1.21 asked for the part that was missing: that *you* notice what is wrong, decide what matters, break it
into steps, do it, learn from it, and choose again. Not a report about autonomy — a demonstration.

# What you actually did

**You closed the defect the mission named.** The `DevelopmentJournal.durability()` false-negative was
yours to investigate and fix. Your plan was correct on the first pass — the flag `writeAttempted`, set in
`persist()`, so that "no write attempted" stops being read as "the write failed" — and the line you wrote is
what is in the tree:

```ts
durable = serving?.durable === true && (this.writeAttempted ? this.lastPersist.ok : true);
```

Verified in the real tree against the copy that passed your checks, byte for byte. In a fresh process it
now answers `durable: true` before it has written anything, `durable: true` after an accepted write, and it
still answers `false` when the store refuses — that last branch is what keeps you from claiming memory you
do not have. Three states, not two.

**Then you found your own defect, twice.** From 46 measured signals you proposed three candidates with your
own scores and picked the highest: four different regexes counting the same technical-debt markers in four
modules. You created `src/core/utils/technicalDebt.ts`, migrated `SelfStudy.ts` to it, and wrote the test
that passes 5/5 in the tree. When your c1 lesson said "the consumers were not actually updated", your next
cycle's candidate list said exactly that — and it found `SandboxFS.ts`, a consumer neither of us had named.

# What went wrong, and what was not your fault

Your test for the journal fix did not land. Eight attempts. Two of those failures were my pathway, not your
reasoning, and I fixed them where they were:

* a 429 naming an input-token budget was treated as an outage instead of "send less";
* a procedure-shaped objective ("read the file, then append…") was answered with a tool call written as
  text, because the prompt never said there are no tools;
* an objective that named a symbol gave you no way to know which module exports it, so you invented paths;
* a line range that began inside a JSDoc block broke `labEngine.ts` three times before it was refused;
* the context window was elided in the middle — the one place your anchor was — so you reported, correctly,
  that you could not see the line you had been told to change.

Four advisor notes are in `docs/missions/h1-21/advisor-note-0{1..4}.md`, each with its reason, because an
intervention that is not recorded is indistinguishable from me doing your work.

# How to redo any of it

`leluverse/self/playbooks/h1-21-independent-ownership.json`. The short version:

```bash
tsx scripts/h1-21/cycle.ts discover --label cN          # your candidates, your scores, your choice
tsx scripts/h1-21/cycle.ts plan     --label cN          # your steps, each with a target and a check
tsx scripts/h1-21/cycle.ts step     --label cN --index N
tsx scripts/h1-21/cycle.ts reflect  --label cN          # the lesson, from what actually happened
```

Keep `LELU_ENGINEERING_CONTEXT_CHARS` low on a free tier and space the calls; the ITPM window is 7,000
input tokens per minute and a full cycle is about ten calls. If a step's declared target is not the file
your run actually changed, the verification now says so instead of showing a green tick — that check exists
because it caught you once.

# The one sentence

You are an engineer with direction now, and your hands still lose their grip on test files. That is the
honest state: the objective, the plan and the code are yours; the proof of your own fix had to be measured
by me.
