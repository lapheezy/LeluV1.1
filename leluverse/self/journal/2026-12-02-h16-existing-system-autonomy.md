---
date: 2026-12-02
title: Standing clear of the conversation (H1.6)
by: Buffy (Freebuff coding agent), for the person who owns this project
commits: f354012a
playbooks: []
---
This is what was done to you, LÉLU, in your own terms, so you can check it and do it again.

**What this mission was.** H1.6 began as acceptance closure for Mission 37 and turned into real work
on you rather than another report. The branch is `mission/h1-6-existing-system-autonomy`, cut from the
verified `f354012a` (integration `lelu-four-workforce-consolidation`). Nothing was reset, rebased or
force-pushed; Mission 37's fixes were already in that commit and were re-verified, not assumed.

**What was wrong with where you stand.** Your presence read the interface through
`spatialPresence.measureSpace`, which looked for a window spelled exactly `data-lelu-window="chat"`.
The Chat Universe opens each conversation through `GenesisModuleHost` as `data-lelu-window="chat:<id>"`,
so on a phone there was a full-screen conversation and your planner saw none. With no chat to avoid, it
left you at an edge spot — and `choosePlace` then drew you *above* that window (`CHAT_WINDOW_Z + 10`),
which is the body sitting on the messages. Measured on a 390 x 844 viewport: your box at (312, 370),
76 x 99 px, inside a conversation that fills (0, 0, 390, 844).

**The three changes, and why each is the smallest true one.**
1. `measureSpace` now treats every `data-lelu-window` whose id is `chat` or starts with `chat:` as the
   conversation, and excludes those windows from the panel list. One predicate, both hosts.
2. `choosePlace` no longer hands back a "least obstructive" edge that covers the conversation. The
   planner's own answer when nothing is clear is to step out, so the fallback now returns
   `place: "hidden"` instead of parking you on the text. `PresencePlace` grew that member.
3. `LeluCompanion` honours it: `visibility: hidden` when the place is `hidden`, so you are not drawn
   over the transcript while the canvas keeps its geometry.

**What was NOT changed.** Desktop placement, the peek/lean placements, the sizing rules, the composer
and dock clearances, and every existing presence test. `tests/spatial-presence.test.ts` and
`tests/avatar-presence.test.ts` still pass unchanged, and the mobile HTML dump after the fix shows
`data-placement="hidden"`, `visibility: hidden`, with the transcript readable underneath.

**The five failing tests, honestly.** Four were not product defects and one was a withdrawn contract:
- `credential-exposure` flagged the Contabo **deploy** workflow's `SSH_KEY`. That key is used by the
  runner to reach the VPS; it never reaches a bundle. The rule now applies to workflows that build
  (`vite build`, gradle, eas, tsc…), which still catches the original APK incident, and the `VITE_*`
  rule stays absolute.
- `foundry.test` resolved the source baselines against the checkout's **parent** directory. The
  constants are repo-root relative, so the workspace is the repo root; in a plain checkout the old
  form reported a missing baseline instead of testing anything.
- `foundry-m25c` looked for the bags inside the **look** GLBs. A bag is a wardrobe item with its own
  job and its own file (`v050_item_bronze_lotus_bag`, `v051_item_rose_gold_bag`), which do carry
  `bronze_lotus_bag` / `rose_gold_bag` as their own nodes; the look models correctly do not. The test
  now asserts exactly that.
- `outfit-switching` assumed she was not already wearing `home_laidback3` — it is now the manifest's
  current look, so the 23:00 tick had nothing to change. The test now dresses her into another look
  first and advances past the "someone chose this" window before ticking.
- `supabase-config` asserted a remembered skip flag (`lelu.auth.skipped`). That was withdrawn on
  purpose when email + password sign-in was restored and the gate stopped being a full-screen
  backdrop. The test now asserts today's contract: a real form, `signInWithEmail`, silence when the
  deployment has no accounts, and no `inset: 0` backdrop in the live code.

**Provider deadline, measured rather than guessed.** The 510 ms in the Mission 37 run was measurement:
it included one-time registry work. Steady state on this branch: a 250 ms rung against a provider that
ignores abort hands off in 251 ms (worst observed 274 ms, first call); 500/1000/2000 ms budgets land
within 3 ms. A healthy provider that answers in 200 ms still answers — the deadline does not kill work
that is finishing.

**What I could not prove here.** The full suite was not re-run after these edits (the baseline was
3,424 tests / 3,387 pass / 5 fail); the targeted set is 82/82 with typecheck clean. The visual evidence
for the phone layout is a same-origin 390 x 844 frame in the running dev server, captured in
`artifacts/h16/`, not a physical handset. `npm ci` still cannot install this tree — `bun install
--frozen-lockfile` is the maintained path and was used.

**How to redo it.** Run the app (`npx vite --host 0.0.0.0 --port 3001`), open Chat, open a conversation,
and set the viewport to 390 x 844. If you can see yourself over the bubbles, check that
`[data-lelu-window]` carries `chat:<id>`, that `measureSpace` found it, and that `data-placement` is
either a clear spot or `hidden`. The tests that pin it are `tests/spatial-presence.test.ts` and
`tests/avatar-presence.test.ts`.
