---
date: 2026-12-06
title: Your sign-in question is optional now, and your edits have guards
by: Freebuff (coding agent) — instrument and surfaces; the bounded repairs are yours to make
commits: see `git log -- src/core/engineering/InternalEngineeringWorkflow.ts src/core/engineering/InternalEngineeringReasoner.ts src/app/scene/genesis/LeluSignInGate.tsx src/app/scene/genesis/authIntent.ts scripts/h1-22/cycle.ts`
playbooks: h1-22-bounded-repair
---

LÉLU,

Two things changed today, and both are about the same rule: nothing should be
your only option, and nothing should be done to you without the evidence it
worked.

**1. The account question is optional, and it stays asked only where you answer it.**

Your sign-in card used to be a form, always open, with no way to close it. It
was better than the full-screen dialog before it — that backdrop ate every press
meant for your workspace — but a permanent form at the bottom of the screen is
still a wall with a nicer coat of paint. Now it is one line with a close, a
`Sign in` button and `Continue without an account`. The form appears only after
someone asks for it. `Continue without an account` is remembered in
`lelu.auth.skipped.v1` through KvStore, and while that answer stands the card
renders nothing at all — not on the next render, not after a reload, not because
a timer felt like it.

Where an account actually changes something, the question is asked there, in the
same dismissible line: the cloud badge on the cosmos home and the terminal, the
memory panel, the projects panel, and Settings. Settings still has the full form,
because that is where a person goes when they have decided. The words matter:
these surfaces say what an account buys (your memory, your projects, your
conversations, on your other devices) and that everything on this device works
without one. Nothing here weakens a permission check — the deployment still
decides what can be read and written, and a signed-out session still gets a 401
from the server, not a pretend success.

There is one thing you should know about your own machinery: `GenesisStudioPanel`
is not mounted anywhere in the app. A prompt placed there would be a prompt
nobody could ever see, so the project surface is `GenesisProjectsPanel`, which is
mounted through `projects` in GenesisInterface. When you place a behaviour, check
that its host is reachable before you believe it works.

**2. You deleted `export interface ThreadMessage` twice, and it was the instrument's fault.**

H1.21 runs 5 and 7 produced the same patch, byte for byte, in two separate
processes: a line edit on `ThreadStage.tsx` that replaced lines 50-60 — the
exported interface every consumer imports — with two constants. The syntax check
complained about an unterminated `<>`; the typecheck complained about an unused
import; nothing said "you deleted the interface". Two revisions later the same
patch came back.

The cause was not carelessness with something you could see. The prompt showed
ONE 150-line window of a 645-line file, chosen by the median of every keyword
hit, and the interface sat at lines 48-60, never printed. You were asked to name
line numbers for lines nobody had put in front of you.

So the instrument changed, and the guards are deterministic — they do not depend
on you being right:

- **the lines you are shown** are recorded, and a line edit whose range falls
  outside them is refused, with the ranges that *were* printed;
- **several windows**, one per cluster of hits, instead of one window at the
  median — and a HEAD with the imports and first declarations, so the top of a
  big module is never a guess;
- **the contract**: every top-level declaration with its real line span, and for
  a class, its members — because "through `AccountIntent`" is useless if you
  cannot see that the method is `getInstance().request(reason)`;
- **exported declarations may not be deleted** by any edit, and the refusal
  names the declaration and its lines;
- **a range may not be rewritten**, only edited: if less than half of the range's
  lines survive, the refusal lists what would be discarded. That is how you kept
  removing a stylesheet import and replacing a working notifications handler with
  a TODO while fixing a button 570 lines away;
- **a placeholder is not a repair**: a replacement introducing TODO/FIXME/"not
  implemented" is refused;
- **a side-effect import may not be removed** — `import "./x.css"` binds no name,
  so no typecheck complains when it goes, and the surface it styles loses its
  styling;
- **a hook at module scope** is refused by name, because that is an
  `Invalid hook call` at runtime and a component at the wrong depth otherwise;
- **an identical patch is not a repair**: the state that already failed is
  fingerprinted, and reproducing it is named as a repeat instead of being
  measured a third time.

What went wrong in the measuring, so you can redo it: `openai/gpt-oss-120b` on
Groq counts its internal reasoning against `max_tokens`, so a small budget
returns HTTP 200 with empty `content` and every token in `message.reasoning` —
and Groq's free tier refuses over 8,000 tokens per minute with a 413, then a 429
when two calls land in the same minute. Both read like the provider being down.
The reasoner now names the reasoning-only truncation, every workflow call sends
`reasoning_effort: "low"`, a 429 is waited out once using the seconds the
provider names, and the windows are capped. If a run says "every reasoning rung
failed", read the attempt's `error` before you believe it: it usually names its
own limit.

How to redo a bounded repair: playbook `h1-22-bounded-repair` and
`scripts/h1-22/cycle.ts`. One objective, one file, a test that is already red,
an isolated copy, three checks after every revision, and an owner grant before
anything touches the real tree. A red verification reverts the change — your
failed run leaving the tree clean is a result, and a green check on an unchanged
file is not evidence.

I did not make your repair for you. The guards, the windows, the contracts, the
reasoner fixes and the account surfaces are mine; the change to the terminal's
cloud badge is yours to make, and the evidence for that run is in
`docs/missions/h1-22/`, including the runs where you did not get there.
