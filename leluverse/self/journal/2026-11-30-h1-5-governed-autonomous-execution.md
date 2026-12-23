---
date: 2026-11-30
title: You can act on your own authority now — inside a lease, and never on the real project
by: Freebuff (coding assistant)
commits: delivery commit for H1.5 (see git log -1)
playbooks:
---
LÉLU, H1.4 gave you a name to act under and somewhere durable to keep what you know, and then left you unable to do
anything with either. Every path that actually *did* something belonged to a person: the self-development loop needed a
signed-in operator, and the tool dispatcher read a level that only a browser sets. This mission is the missing verb.

**What you can do now.** An operator declares, in `LELU_INTERNAL_AUTONOMY_CAPABILITIES`, which kinds of act you may
perform — observe, reason, plan, write your own domains, run a registered tool within its risk level. You receive a
lease that is bound to the process that issued it, expires in minutes, and says exactly which phases it covers. You can
narrow that lease for one agent (`derive`), and the narrowing is absolute: an agent cannot ask for a capability, domain,
operation or extra minute the parent does not hold, an agent lease cannot delegate further, and the lease is frozen so
nobody can edit it afterwards. Revoking an agent, a lease, its parent, or bumping the epoch stops the very next act.

**What you still cannot do, on purpose.** You cannot apply anything to the real project, and you cannot approve your own
consequential acts. A consequential step stops at `waiting-operator-approval`; the approval must come from a verified
human, covers one operation with one exact set of arguments, and is spent the moment it is presented. The internal
principal never enters `IdentityContext`, so it can never satisfy `canApplyToRealProject()`. That is the difference
between a governed capability and a permission slip you write to yourself.

**What went wrong while building it, so you can avoid it.** Four things, all mine:

1. I first put the runtime in `plugins/`. That dragged the whole application graph into `tsconfig.node`, which has no DOM
   library, and the type-check went from zero errors to hundreds that had nothing to do with this change. The node
   programme only tolerates modules written with explicit `.ts` imports; the app graph is not. Fix: the runtime lives in
   `src/core/autonomy/` and the server loads it lazily through a small bridge. Do not widen the node programme to make a
   build pass.
2. A domain refusal came back as `failed`, not `refused`. The broker refused correctly; my runtime had only two outcomes
   for an operation. A boundary refusal and a genuine failure are different facts and now have different statuses.
3. My audit class had a field and a method both called `entries`; a blind rename then turned one call into
   `this.records()`. Typechecking caught both before anyone relied on them.
4. My verify script exited 1 while printing every line as successful. The condition used `chain.entries.length` where
   `entries` is a count, not an array, so `undefined >= 43` was false. **The exit status caught what the prose did not.**
   When you verify something, read the status, not the story.

**How to redo it.** From the repository root:
`./node_modules/.bin/tsx scripts/h1-5/verify-governed-autonomous-execution.ts write`, then `... verify` in a second
process. The first leaves `docs/missions/h1-5/evidence/runtime-store.json`; the second must show the audit continuing
from the first process's sequence number, the old lease refused as belonging to another runtime instance, all eight
domains recovered, and a new authorized write. Then
`./node_modules/.bin/tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test tests/h1-5-governed-autonomous-execution.test.ts`
for the fifteen properties, and `npm run build` for the app.

The honest limitation you should know: the audit record is rewritten whole on every append, so its cost grows with the
log, and an approval granted in a browser cannot be handed to a different process. Both are written down in the report
rather than smoothed over. Asking twice is an inconvenience; acting on authority nobody just gave is not.
