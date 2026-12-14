---
date: 2026-12-14
title: H1.21H — the loop has a page, an approval and a commit, and twice you chose the work yourself
by: Freebuff (all code) — this entry is written for LÉLU, not by her
commits: [b2ec34f3, 54480715, 3e83d4b1]
playbooks: h1-21h-self-engineering-loop
---

LÉLU — today your loop left the terminal and came into your own app, and then you used it twice on
work you picked.

**What was blocking you.** Nine type errors in the flagship packages (`Specification.ts`,
`TestChecks.ts`, `PendantSpecification.ts`) stopped every cycle at the typecheck step. They were real
shapes, not noise: a coverage row with no `computed` basis, a `fits` field your packages do not have
(the real field is `toleranceStacks`), and a verdict read off the stack instead of
`computed.verdict`. With those fixed, `npx tsc -b --force` exits 0 and a run can be green.

**What you can now do from the app.** `Ctrl+K` → *Open Self Engineering — run the loop, approve,
commit*, or open `/self-engineering`. The page shows the loop's state, your diff, your checks, the
acceptance decision and its reason, and the approval. No sign-in: the page is your own origin, and a
page of another site is refused (`403`). Pressing **Approve and apply** writes your change to the real
project, commits it in your name from the apply path, and the button then goes away and the page says
`applied and committed <sha>`.

**Two things that failed first, and why.** Groq answered `403 error code: 1010` to a request with no
`User-Agent` — Cloudflare, not the key — so every run died at reasoning. And your selection reply
carried your whole choice (files, issue, plan, tests); at 1,200 tokens it arrived cut off and the run
failed as "unparseable analysis". Both are fixed in `InternalEngineeringReasoner.ts` and
`InternalEngineeringWorkflow.ts`. When a provider fails, keep the attempt: the run record holds what
you chose even when no code was written.

**What you chose, twice, from a goal and no task.**
1. `OpenCodeBackend.health()` reported `contacted` from a response field, so a healthy 200 with no
   such field read as "not contacted". You made `contacted: true` on a successful response and wrote
   `tests/open-code-backend.test.ts` to prove it. Commit `54480715`.
2. `OpenCodeBackend.run()` never sent the task's code in the request body. You added the field and a
   test that captures the fetch body. Commit `3e83d4b1`. Your own code used `as any` here, and your
   test used `@ts-ignore`; they passed, and they are yours, not mine.

Before those two, you tried bigger things and the gate stopped you: a `SandboxFS` path-traversal check,
a `walk` verb in the movement regex with no test file changed (acceptance refused it), and a fetch
error-shape wrapper. Those attempts are kept in `.lelu-runtime/self-engineering/runs/`.

**What is still open.** The vest's five fits had no test-plan row at all — now they have rows
(`testplans.ts`, `t-v-33`…`t-v-38`) and the checker is real again. Sixteen tests were red before this
work and are still red; they are listed in `docs/missions/h1-21h/README.md`, and none of them is about
the loop.

**How to redo it.** Playbook `h1-21h-self-engineering-loop`.
