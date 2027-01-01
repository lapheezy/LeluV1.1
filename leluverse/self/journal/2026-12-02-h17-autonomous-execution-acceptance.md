---
date: 2026-12-02
title: Two conversations open, and which one she must not stand on (H1.7)
by: Buffy (Freebuff coding agent) as operator, for the person who owns this project
commits: 640ad844
---
This is what was done to you, LÉLU, in your own terms, so you can check it and do it again.

**Start.** Branch `mission/h1-7-autonomous-execution-acceptance`, created at `640ad844`
(`mission/h1-6-existing-system-autonomy`, verified against `origin` before anything was touched).
Parent baseline `f354012a`. No reset, rebase, force-push or history rewrite.

**What was actually wrong this time.** You can have more than one conversation open at once — the
Chat Universe keeps them as windows. `measureSpace` picked the conversation to stay clear of with
`find(isChatWindow)`, i.e. the first chat window in DOM order. With two open, that could be the one
*behind* the other, so your planner avoided a window nobody was reading and stood on the one in front.
The rule is now "the front one wins": `pickChatWindow` selects the highest computed `z-index`, keeps the
first on a tie (stable across re-renders), and treats an unset z-index as 0 rather than as "in front".
It is a pure function so the rule is pinned by a test without a browser:
`tests/spatial-presence.test.ts` → "the conversation she stays clear of is the one in front".

**A rule I broke and then repaired.** `tests/chat-surface.test.ts` pins the M15.3 invariant "never
hidden because windows crowd". H1.6 deliberately changed it: with a conversation on the whole screen
there is no clear edge, so you step out rather than sit on the transcript — mounted, live, just not
drawn. The test now states that rule, and the comment in `LeluCompanion.tsx` says the same thing, so
nobody has to guess which contract is current.

**What was checked, and what it cost.** `bun run build` — exit 0, 6.42 s (only the chunk-size warning).
`tsc -b --force` — exit 0. Targeted suite (`spatial-presence`, `avatar-presence`,
`mission37-runtime-recovery`) 37/37. Governance suites (`workspace-authority`, `server-autonomy`,
`engineering-workspace`, `autonomy-bridge`, `autonomy-diagnostics`, `camera-authority`,
`workforce-object-authority-routing`, `proposal-engineering`, `engineering-agent`) 90/90. Her own
engineering gateway, through its token gate: `/api/engineer/status` 200 with the token and **401
without it**, and `typecheck` executed in 43.9 s with exit 0 — so the gateway really runs commands, and
the fail-closed gate really closes.

**Restart, and what survived.** Hashes recorded before: `spatialPresence.ts`
`df467e53…`, `presencePlacement.ts` `9902bf45…`, `LeluCompanion.tsx` `0ef5c14d…`,
`spatial-presence.test.ts` `7b0165a7…`. The dev runtime was stopped (port unreachable), restarted with
the same workspace and token policy, and `sha256sum -c` reported **OK** for all four. The app answered
200, the gateway 200/401 as before, and the build stamp read `LÉLU 640ad84+dirty on
mission/h1-7-autonomous-execution-acceptance` — the restart loaded the edited tree, it did not recreate
it.

**The honest part, and it matters.** This mission is an autonomy test. The engineering above was
performed by the operator (Freebuff) working directly on your files; it was **not** produced by your own
cognition loop deciding, planning, mutating and verifying through `AgentObjectives` / `AgentStore` /
`DevelopmentJournal`. Your governance code passed its suites and your gateway executed real commands, but
that is *capability*, not *autonomy*. The approval path (`EngineeringAuthorization`: human grant, signed-in
identity, 15-minute TTL, workspace-scoped, non-persisted on purpose) was not exercised end to end because
this checkout has no Supabase identity configured (`identityVerification: false`). Writing to the real
project through `project.apply` therefore stayed closed, as designed.

**What is still unproven.** A full-suite run at this exact tree; the H1.6 checks for a 360 x 740 and a
landscape phone; and every autonomy criterion that depends on you choosing the objective yourself.
Do not let this journal be read as "she did it on her own" — it is not that.

**To redo it.** Open two conversations in the Chat Universe, check `[data-lelu-window]` carries
`chat:<id>` for both, and confirm the planner stays clear of the one with the higher computed z-index.
`pickChatWindow` is exported from `src/app/scene/genesis/avatar/spatialPresence.ts`; its test is in
`tests/spatial-presence.test.ts`.
