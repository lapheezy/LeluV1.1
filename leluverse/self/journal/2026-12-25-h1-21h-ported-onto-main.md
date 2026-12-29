---
date: 2026-12-25
title: "Four H1.21H pieces ported onto main, two adapted, two left alone"
by: Freebuff
commits:
playbooks:
---

Heru's order: move the H1.21H pieces from `h1-21g-lelu-c2` onto main, only where
main lacks them and only if they do not contradict newer work on main.

What I did, and why it is smaller than the branch:

- **Nested-test assertion check** (branch `eb45b9ce9`, `5e40a9ac9`): added
  `TestAcceptance.ts`, wired into `SelfDevelopmentLoop` and into main's
  `InternalEngineeringWorkflow` at the test check. An assertion added inside an
  existing test is refused even when the test command exits 0. Also ported:
  `selectApplyTargets` (an apply that writes nothing is a failure) and the
  reversed-span refusal in `EvidenceAnchor`.
- **Daily per-model ledger**: added `LaneLedger.ts`. Main's workflow reports each
  reasoning attempt through a `lane` callback and the self-engineering API writes
  `.lelu-runtime/self-engineering/lanes/<day>.json` and reports the lane that has
  room in `/status`. I did NOT port lane *selection* into the workflow's ask
  sizing: main has its own small-budget fit and the branch's version is tied to
  its own rewritten workflow.
- **Shared scope rule**: added `InternalEngineeringScope.ts` (no imports) and made
  the principal use it. Behaviour is unchanged. I did NOT port the branch's
  `engineeringApply` change ("no durable record, no apply"): main's
  `engineeringFinish` installs the principal in memory, so that change would have
  broken main's apply path.
- **Refusal badges**: `refusalBadge` + its test, as on the branch.
- **Self-engineering page**: adapted. The branch's page applied and committed
  from the button; main's `/approve` only records the decision, so the page says
  "recorded" and applies nothing. Route `/self-engineering` and a palette entry.
- **scripts/h1-33**: already on main and identical.

If you redo this: do not take the branch's `selfEngineeringApi.ts` or workflow
wholesale. Both diverged from main's own finish/approve design.
