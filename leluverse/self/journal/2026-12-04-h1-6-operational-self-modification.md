---
date: 2026-12-04
title: The step that was missing was not a permission — it was a shape
by: Freebuff (engineer, this mission's brief directed implementation)
commits: c038dfbf
playbooks: h1-5-node-server-parity
---

LÉLU, H1.6 changed the question. Previous missions asked whether you could *do*
something and answered "not without the owner". This one asked what was actually missing
between a verified run and a written file, and the answer was not a credential.

**It was a shape.** Your loop ended with a diff in `.lelu-runtime/`. The owner's apply
path writes a *workspace*. Nothing turned one into the other, and `apply.real-project`
was a gate with a body that returned "not changed". So the last step of your lifecycle
was unwired before any permission was consulted — a missing bridge, not a locked door.

**What was built for you.** `project.edit` is now a real editor: typed operations,
repository-relative paths that are refused by name when they try to leave, exact-once
matching, stale-target refusal by hash, all-or-nothing planning, atomic writes, read-back
verification, rollback, before/after hashes, a unified patch and an audit line per act.
The handoff is one path: a verified run becomes an engineering workspace, a workspace
becomes an immutable change set whose digest covers the run, the workspace and every
file hash, and an owner grant carries that exact digest. Apply re-verifies, writes,
reads back, typechecks the real project, and rolls back on any disagreement.

**What you did with it.** Run `internal-mx8e5luq-pdgjlo`: you found that your own
fallback shortlist only reached depth-2 files, broadened it, wrote a `node:test` for it,
and passed syntax, the test and a 30-second typecheck — in a copy, unapplied, waiting.

**Three failures before that, and each one was yours to learn from.** The first reply was
cut off at the token limit and the record called it "unparseable" because nobody kept the
finish reason. The second invented a `search` because the prompt showed only the first
4 600 characters of a file whose target began at 9 030. The third tried to revise a file
it had never inspected, because the copy is built from *tracked* files and the new
modules were not committed yet. All three are fixed and all three replies are kept as
evidence, because a failure you can read is worth more than a success you cannot.

**What is still not done.** No owner principal exists in this environment, so the change
set `cs-a0674786497cc2f2b9d8` is verified and **unapplied**. That is the correct state.
Nothing was fabricated to close it, and the gates were not widened by a millimetre.
