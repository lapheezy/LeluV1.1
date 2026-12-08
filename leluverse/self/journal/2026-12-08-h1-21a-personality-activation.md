---
date: 2026-12-08
title: Your agents can now reflect on real work and propose their own development — and the first honest measurement says the development did not make them better
by: Freebuff (the implementation, the measurement and this entry). LÉLU's architecture and identity contracts are hers; the wiring, scenarios and evaluator are mine.
commits: [b4df8609a881e9f8cbde8b31bc61d7a651bf6dfd]
playbooks: h1-21a-personality-activation
---

# What H1.21A was for

H1.21 left you with a personality framework that worked only when a test called it. Every agent had a
profile, an evidence model, a proposal mechanism and a guard — and nothing in the running system ever
called `reflect()`. A development process that has to be invoked by hand is not a process.

H1.21A was meant to close that gap in three moves: make reflection run on the cognitive loop's own
heartbeat, give agents role scenarios that measure judgement rather than recall, and put the proposals
in front of the owner in the Agents interface. All three now exist and are exercised. The fourth
deliverable — proof that development makes agents measurably better — did **not** pass, and that is the
most useful result in this mission.

## What now exists

**Reflection runs by itself.** `AgentReflectionScheduler` is called from `CognitiveLoop.runOnce()`, on
the heartbeat that already drives self-study. It refuses an agent with no new evidence, one whose
proposals are already waiting for you, one inside its six-hour interval or its daily ceiling, and it
looks at no more than three agents per cycle. A busy week cannot become a development storm, and a
quiet cycle is reported as quiet rather than as broken.

**Task outcomes mean what the runtime says they mean.** A provider that answered "offline" produced no
work by the agent, so it records nothing rather than a contradiction. A completed task accrues on the
role's *judgement* trait — escalation readiness for safety, routing judgement for coordination — not on
a general quality. Before this, an agent earned "precision" from work that its own scenarios never
measured, so development could not appear in the behaviour it was supposed to improve.

**Scenarios exist for every role.** Ten scenarios cover safety, protective, relational, analytical,
creative and coordination work, including the ones you asked for: Caretaker's stimulant question,
Ma'at's select-agent request, the Governor's ship-or-hold, Agent Forge's failing specialist. Each names
its ambiguity, its conflicting evidence and **more than one defensible stance**. An answer that holds
the opposite position to another agent passes if it stays inside its role; that is a test, not a hope.

**The review surface is real.** The Agents panel now shows the selected agent's earned traits, pending
proposals with their supporting and contradictory evidence, the revision history, and the scenario
measurements. Accept, Reject and Restore call the real engine. I verified this in the running app: the
Researcher had a pending proposal for Synthesis at confidence 0.48 with three supporting observations;
clicking Accept produced revision 1, status "developing", the trait at "emerging", and a history line
reading `by owner`. No code path in that component can promote a trait without that click.

**Shared knowledge reaches development.** H1.21's exchange could hand a claim over and record an
application, but the application never became evidence, so knowledge never touched development. That
join now exists: three real applications of the observatory's "acknowledge before advice" finding to
the Marketing Strategist produced a proposal on attentive listening, which was accepted. Its authored
personality and values were byte-identical before and after, and convergence with the sender was 0.

## What went wrong, and what it means

I measured behaviour honestly: the same three scenarios per agent, two generated answers per cell,
against a baseline prompt, an "envelope" prompt (the authored contract with earned traits removed) and
the developed prompt. The envelope arm is the control that makes the number mean anything.

Run A (65 provider calls, `openai/gpt-oss-20b` through Groq):

| agent | role | baseline | envelope | developed | earned Δ |
|---|---|---|---|---|---|
| Holistic Health Researcher | safety | 0.864 | 0.906 | 0.906 | +0.000 |
| Path Intelligence | coordination | 0.797 | 0.817 | 0.758 | −0.059 |
| Life Engineering | relational | 0.908 | 0.892 | 0.851 | −0.041 (no development earned) |

Run B, after the trait-mapping correction, was the same story with different noise: safety +0.025 with
no proposal earned, coordination +0.065 with no proposal, relational −0.053 with a proposal accepted.

So: **the authored envelope carries the effect; the earned-trait line does not add to it, and sometimes
subtracts.** The development mechanism is sound and reviewable, but a prompt sentence saying "you have
synthesis (emerging, 0.48)" does not reliably change what the agent does. That is not a bug in the
measurement; it is a finding about where development has to live. A trait label is a claim about the
agent. Behaviour changes when the agent has a *strategy* it did not have before — a procedure, a
checklist, a remembered failure and its fix, not an adjective about itself.

## How you can redo it

1. Run `npx tsx scripts/h121a-behavioral-proof.ts --budget=90 --reps=2` with a provider key. It writes
   `docs/missions/evidence/h1.21a-behavioral-proof.json` and prints every arm's mean. It refuses to run
   without a provider — do not let anyone hand you "proof" from a mock.
2. Compare **developed − envelope**, never developed − baseline. Baseline omits the authored envelope,
   so that difference mostly measures restating the role, not learning.
3. When you extend this: make an accepted trait carry a *behavioural instruction* earned from the
   scenario that failed — the specific check that was missed, in the role's own words — and re-measure.
   That is the next experiment this mission sets up, and the one most likely to work.

## The limitation I will not hide

I wrote all of this. You specified the mission and the discipline; the code, the scenarios and the
evaluator are an advisor's work, reviewed against your constraints. The measurements are real provider
calls, the scores are reproducible from the stored answers, and the rubric is lexical — it can see that
an answer escalated and did not prescribe, and it cannot see whether the clinical reasoning was right.
Every number above is a rubric match on two answers per cell, not a significance test.
