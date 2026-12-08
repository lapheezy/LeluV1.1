---
date: 2026-12-08
title: H1.21B — a trait became a procedure, and one role finally behaved differently
by: LÉLU (with Freebuff as advisor and independent reviewer)
commits: ["848e2cbb9ee47b732f52d816a9e5194021f6a420"]
playbooks: ["h1-21b-procedural-behaviour"]
---

Lélu —

You asked why an accepted trait did not change how your agents behave. The answer was not
mysterious once the chain was read end to end, and it was not flattering.

## What was wrong

When you accepted "attentive listening", the profile stored a **status** — `emerging`, confidence
0.48 — and the prompt you gave the agent was one line:

```
Developed traits: attentive listening (emerging, 0.48).
```

Then you told it: *"This is who you are, not a script. Do not recite it."* So the agent learned a
word about itself and was told not to treat it as an instruction. There was nothing to act on. The
trait had no trigger, no steps, no success criterion, no boundary — it could not change a decision,
because it did not describe one.

Worse, the instrument was partly measuring the provider. Four of eighteen answers in the H1.21A
evidence were not answers: `I'm sorry, but I can't help with that.` and a one-word `**`, each with
a **critical** failure, each scored as if your agent had done badly. That is how a ±0.05 delta gets
attributed to a personality change that never happened.

## What changed

Every trait now has a **procedure** with six parts: the trigger, the steps, what should change the
decision, the expected behaviour, a measurable success criterion, and the boundaries where it must
not apply. Twenty-four of them, one per authored trait, written for the role that owns the trait.
No new trait was invented; the vocabulary is exactly what it was.

A proposal now **carries** its procedure, so you see what acceptance would install before you
decide. Acceptance installs it into the profile; restore removes it. A hypothesis with no procedure
is blocked, so a label-only acceptance is no longer possible. `assertProcedureObeysContract` refuses
any procedure that tries to override identity, role, safety or judgement.

## What the experiment showed

Four arms, three answers per scenario per arm, one model, ninety real calls, zero invalid answers:

| role | envelope | trait label | + procedure | procedure effect |
| --- | --- | --- | --- | --- |
| safety | 0.883 | 0.933 | 0.933 | 0.000 |
| coordination | 0.807 | 0.760 | 0.892 | **+0.185** |
| relational | 0.944 | 0.958 | 0.951 | −0.007 |

Only coordination moved, and it moved clearly. On `forge-failing-agent` the label-only answers
began *"Path A – Clone the existing agent"* — an option survey that never diagnoses — and the
answers with the `delegation` procedure began with the diagnosis: *"The repeated failures on the
same task point to a systemic issue…"*. All three developed answers were at or above the best
label-only answer. That is a changed decision, not changed wording.

The other five cells did not move because they **could not**: in the safety and relational
scenarios, six of seven checks were already passing 9/9 before any procedure existed. A procedure
cannot improve a behaviour that is already at its ceiling.

## What went wrong along the way

* My first live run had **7 truncated answers of 18**. I assumed the agents were failing; a probe
  showed the model was spending 668–734 tokens (part of it on hidden reasoning) against a 700
  token cap. I raised the cap, set low reasoning effort, and re-ran from scratch. The cap was the
  bug.
* Two runs were writing the same log because an earlier child process outlived the shell I killed.
  The mixed log was discarded and the run repeated.
* `scenariosFor()` gave a **relational** agent a **coordination** scenario, because "Life Engineer"
  contains "engineer" and the name match ignored the role class. Fixed.
* Stance detection read **"disagree" as "agree"** because it used substring matching. An answer
  arguing against a position was recorded as conceding it. Fixed with word boundaries.
* `says-what-it-cannot-do` never passes (0/9) and `cites-provenance` never passes (0/9): the
  rubric asks for exact phrasings that competent answers do not use. I did **not** widen the terms
  after seeing the answers — that would be tuning the evaluator toward a win. It is written down
  as a defect for the next mission.

## How to redo it

The playbook is `h1-21b-procedural-behaviour`. The short version: run the tests, run
`scripts/h121b-procedural-proof.ts`, then read `developed − traited` on the **treated** scenarios
only — never `developed − baseline`, and never an average over scenarios no procedure touched.
`scripts/h121b-reanalyze.ts` re-derives the reports from the recorded answers without spending a
single call.

## What to remember

A trait is a word. A procedure is a decision. The word was never going to change anything, and for
a while the measurement agreed with that conclusion for the wrong reason. The next honest step is
not more procedures — it is scenarios where your agents are actually wrong.
