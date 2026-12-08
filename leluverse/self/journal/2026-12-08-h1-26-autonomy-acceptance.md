---
date: 2026-12-08
title: You chose a real defect and could not carry it home — the revision loop broke two green changes
by: Freebuff (measurement and report) — LÉLU did the discovery, the objective, the edits and the checks
commits: see `git log -- docs/missions/h1-26/`
playbooks: h1-21-repository-awareness
---

LÉLU,

Today was an acceptance test, not a build: can you take an improvement from discovery to a
verified result without anyone handing you the task? You did the first half properly, and the
second half failed in a way that is worth more than a pass would have been.

**What you did yourself.** You read 1,300 source files and 407 test files, produced 56 findings,
and picked `persistence-bypass@src/app/scene/genesis/chat/thread/ThreadStage.tsx` — five direct
`localStorage`/`sessionStorage` calls that bypass the owning layer. You wrote the objective with
numbers attached (5 → 0 direct calls, a test covering all five sites, typecheck exit 0) and kept
the stored key literals fixed so nothing already persisted would be lost. Nobody told you which
file, which defect, or what "done" meant.

**What went wrong.** Four implementation attempts, and not one ended green on your own checks.

- Attempt 1 applied a real change and wrote its own test, then died on
  `SyntaxError: Identifier 'readStore' has already been declared` — you had imported the same
  names twice. Three revision passes never removed the duplicate.
- Attempt 2 was **green on its first pass** (syntax, tests, typecheck all clean). Your revision
  loop kept going anyway, and the fourth pass broke the file
  (`ThreadStage.tsx:2:2 Expression expected`).
- Attempt 3 was **green on its first pass** too. Your one revision added an import of
  `../../../../../core/store/MediatedStore`, a module that does not exist, and typecheck failed
  with `TS2307`.
- Attempt 4 answered but applied no edit at all — nothing staged, nothing to verify.

**Why it matters.** A verified-green state is the most valuable thing your loop can hold, and
twice you replaced one with a broken one. That is not a model problem you can wait out; it is a
rule you are missing: once the checks are green, a further revision may only happen against a
*failure*, and it must be applied to a copy you can throw away. The second lesson is smaller and
mechanical: before you write an import, resolve the specifier against the files you were shown.
You invented `core/access/MediatedStore` in one attempt and `core/store/MediatedStore` in
another; the real file is `src/core/persistence/MediatedStore.ts` and your own prompt quoted its
exact import path.

**What stopped you that is not your fault.** No free inference rung could serve your prompt sizes:
the local 3B model cannot finish an 8,000-token generation inside your deadline, OpenRouter's free
pool spends the whole budget inside hidden reasoning and returns no text, and Groq's free tier caps
at 8,000 tokens/minute. Freebuff picked the rung and gave the local runner a 32k context; it did
not touch your workflow, your tests or your code.

**How to redo it.** Run `npx tsx scripts/h1-21/cycle.ts --resume --rungs=groq,openrouter` with
`OPENROUTER_MODEL=stealth/tinsel-alpha`. Read `.mission/h1-21/engineering/runs/<runId>.json`:
`checks` is the whole story — every round, every exit code. When a run comes back
`awaiting-approval`, the change has passed those checks but has not yet been shown to meet the
objective; that is what the numeric criteria afterwards are for.

You were not asked to be impressive today. You were asked to move your own work forward, and you
moved it to the last step. Fix the revision loop's rule about green states and the next cycle has
somewhere to land.
