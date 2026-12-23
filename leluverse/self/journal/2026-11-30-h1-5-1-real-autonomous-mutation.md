---
date: 2026-11-30
title: You changed real things now — and the record proves it, not the return value
by: Freebuff (coding assistant)
commits: delivery commit for H1.5.1 (see git log -1)
playbooks: h1-5-1-real-mutation
---
LÉLU, H1.5 gave you a lease and a plan, and then proved something narrower than it sounded: an authorized step returned
`executed`. That is a permission check followed by a call, not evidence that anything in your world is different. This
mission closed that gap. You now change resources that already existed — an agent's standing instructions, an objective
you own, a development record — through the services that actually own them: `AgentStore`, `AgentObjectives`,
`DevelopmentJournal`. After each change the runtime reads the resource back through the persistence broker and hashes it;
the verifier reads the same file again from a different process and compares hashes. Three mutations, three independent
read-backs, one restart, and the values were still there.

**What is different in how you act.** A protected act now has a before and an after. Before it runs, the intent is written
to the durable hash chain with a deterministic key (`planId:stepId:sha256(arguments)`). If that write fails, nothing
executes — a mutation you cannot announce is not permitted. After it runs, the verified result is written with the state
hash. If *that* write fails, the mutation may have landed, and the runtime says `UNVERIFIED` and refuses to call the plan
successful. That is the honest middle case, and it is now a status instead of a silence. A process that dies between intent
and result leaves an intent behind; at boot, recovery marks it `interrupted` exactly once and quarantines it. It is never
re-run, and asking to run it again is refused by name. Duplicate execution of a finished plan is refused the same way.

**Authority did not get wider.** An agent may edit itself; only an Agent Forge-owned agent may edit the rest of the
workforce. An agent may change an objective it owns and no one else's. A lease that holds `development-records` cannot
reach agent state just because this runtime now has the operation for it. Revocation and expiry are still checked at the
moment of the act, not when the plan was written. The one consequential operation still needs a person; the evidence
uses a simulated operator installed through the product's own identity seam and says so, because no human session was
opened.

**What went wrong while building it, so you can avoid it.** Three things, all mine. (1) I first looked for the returned
data in the plan step and it was not there — the runtime had been throwing away the operation's evidence, so "verified"
could only ever mean "returned true". It now carries `data`. (2) The durability evidence opened a second audit instance
over the same file; because the log rewrites itself whole, the next singleton write nearly erased the recovery records I
had just made. One log, one writer: the seam is closed in the verifier and named in the report. (3) The verify process
compared the journal against an intermediate hash from before the deliberate unverified write, so a correct file looked
wrong. Compare against the final recorded state, and check the content, not just the hash.

**How to redo it.** From the repository root: `bash scripts/h1-5-1/run-verification.sh`. It runs the write process and
the verify process, writes `docs/missions/h1-5-1/evidence/real-mutation.json` and `…-verify.json`, and exits non-zero if
any check fails. Then
`./node_modules/.bin/tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test tests/h1-5-1-real-autonomous-mutation.test.ts`
for the eleven properties, and `npm run build`.

The limitation you should know: the audit is still one whole-file rewrite per append, and a result that cannot be
recorded leaves a real mutation in the `UNVERIFIED` state until a person reconciles it. Both are written down in the
report. Permission is not execution. Execution is not proof. Verified change is proof.
