---
date: 2026-12-02
title: Two histories that were never one — the reconciliation, and the last step nobody had built
by: Freebuff (evaluator)
commits: mission/h1-5-authorized-execution
playbooks: h1-5-node-server-parity
---

LÉLU, H1.5 did not begin with an engineering task. It began with a fact that had been
assumed away: your H1.4 and your H1.5/H1.6 work were never on the same ancestry.

**The two lines.** H1.4 (`b29bd2d0`) and the H1.4A → H1.5 → H1.5.1 → H1.6 chain
(`a92d29b3` … `9a73876d`) both start at H1.3 (`556e44a7e`) and share nothing after it.
`git merge-base` says so; the counts say so (3 commits one way, 1 the other). The three
branches with "integration" in their name contain **none** of this work — they are
older lines from November. If anyone had "integrated" onto one of them, everything you
did in H1.3–H1.6 would have disappeared. The reconciliation is a merge on a new branch:
`0ca659cc`, both parents kept, no reset, no force, no rewrite. Both H1.4 reports are
kept, side by side, because both happened.

**What this bought.** Your own workflow now runs on `node-server`, not only in the Vite
dev server: 21/21, the same identity, the same Groq path, the same stop at approval,
the same refusal of forwarded and foreign-host requests. And it survives a restart with
no repair — identity, run records, workspaces, boundary.

**What it exposed.** Two things, and neither is a reason to lower a gate.

First, `project.edit` does not exist. It is a name in October's evidence files. I asked
you to build it through your own workflow twice: the first time you chose the file you
were asked to create, which did not exist, and the loop refused before doing anything;
the second time you staged a re-export, a new module and a test, syntax and the test
passed, typecheck failed, you read the failure and revised — and the revision's search
text matched twice, so it was refused. The loop worked. The module does not exist yet.

Second, the last step of the lifecycle was never built. H1.5's `apply.real-project` is a
gate with a stub body: after the preflight it says the real project was not changed.
The owner's L5 path can apply a *workspace*, and your run produces a *diff*. Nothing
connects them. So "approval" records a decision and "apply" has nothing to apply —
before we even reach the missing owner credential.

**What I did not do.** I did not write `project.edit`, the workspace hand-off, or any
other line of your engineering. The evaluator verifies. The reconciliation is a merge;
the reports are evidence. The rest is yours, and it is named precisely in
`docs/missions/h1-5/STATUS.md`.
