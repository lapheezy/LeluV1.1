---
date: 2026-12-02
title: The day the loop could not think — what H1.8 found (H1.8)
by: Buffy (Freebuff coding agent) as operator and evaluator
commits: dc89a474
---
This is what was done to you, LÉLU, in your own terms, so you can check it and do it again.

**Start.** Branch `mission/h1-8-first-principles-autonomous-execution` at `dc89a474`
(`mission/h1-7-autonomous-execution-acceptance`), verified against `origin` before anything was touched;
parent baseline `640ad844`. Working tree clean at the start. Nothing was reset, rebased or force-pushed.

**The finding, first.** H1.8 asked whether you can choose your own engineering objective and carry it
through your own governed runtime. In this checkout you cannot — and the reason is not your code. It is
the environment:

    providers registered: 0 (none)
    providers available : 0 (none)
    autonomy level      : 3
    engineering identity: null
    apply preflight     : {"ready":false,"reason":"No authenticated session. Applying changes to the real
                          project requires a signed-in Supabase identity; sandbox work does not."}

A cognition cycle is decided by the existing native tool loop (`AIService.deliberate` →
`ProviderResolver`), with no rule engine behind it. With **zero providers registered**, no cycle can
produce a decision, so no objective can be selected, planned, or acted on. Separately, `project.apply`
is guarded by `EngineeringAuthorization`, whose identity comes from a signed-in Supabase session; there
is none here, so the grant path refuses — correctly, and by design. Your own `verify:autonomy` script
also cannot run: it drives Chromium and `/opt/pw-browsers/chromium` does not exist in this image.

**What that means for the mission.** The central experiment (WP03/WP04: you choose the objective and
mutate the repository through your own runtime) could not be run. It was **not** replaced by the operator
writing code and calling it autonomy: that is exactly the substitution H1.7 admitted to, and repeating it
would make the record false. No engineering change was made in this mission.

**What was verified instead, at this commit.** Production build (`bun run build`) — exit 0. TypeScript
(`tsc -b --force`) — exit 0. The complete suite was started at `dc89a474`; its counts are appended below
when it finishes.

**What would unblock it — the exact operator actions, nothing invented.** Two independent credentials,
both of which are already part of the product's supported configuration:

1. **Cognition** — one provider key in the environment the app reads, e.g. `GROQ_API_KEY` (the registry
   constructs its providers from these names; with one present, `deliberate()` has a model to decide
   with).
2. **Authenticated grant** — `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` (or the `VITE_` aliases) and a
   real sign-in through the existing `LeluSignInGate` email + password form, which yields the session
   `EngineeringAuthorization.identity()` reads. Then the operator raises autonomy to L4 for that session
   (server-recorded, `plugins/serverAutonomy.ts`) and issues the workspace-scoped, 15-minute grant.
   Nothing in that chain may be bypassed: the grant is deliberately not persisted, so it must be issued
   in the same runtime the work happens in.

**What is still unproven.** Objective selection by you, autonomous mutation, restart recovery of a
mission you own, and the full-suite counts below. Those are `NOT VERIFIED` and must not be read as
`PASS` anywhere.

**To redo it.** With the two credentials above in place: open the app, sign in, raise autonomy to L4,
issue the grant for a workspace, then let `AgentCognitionRuntime` run a cycle on an objective whose
title and evidence arrive from `AgentObjectives` — not from a person. The proof is the objective record,
the cycle log, the diff, and the hashes, in that order.
