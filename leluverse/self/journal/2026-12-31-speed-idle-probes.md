---
date: 2026-12-31
title: Let the frame settle before measuring it
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — no forced layout on every sky mutation

**What was done.** The readiness probes in `src/core/runtime/domProbes.ts`
still watch the document for the composer and the world, but a mutation now
sets one 200 ms trailing timer instead of reading layout in the mutation
microtask. Hidden pages read nothing; a visibility change catches up. The
world SVG label shield now finds labels first and returns immediately when
there are none, before it scans every button at 8 Hz.

**Why.** A CPU profile of the 1db7763 build at 390x844 (cloud Chromium,
SwiftShader software GL, CPU 4x, 1.6 Mbps / 150 ms RTT) showed every second
after the brain started was almost fully busy (about 1000 ms out of 1000):
`domProbes` alone took 90-200 ms/s and `querySelectorAll` another 35-40 ms/s.
The sky paints its CSS background/opacity once per second on software GL and
12.5 times per second on a GPU. Each style change woke the two
`MutationObserver`s, and their callbacks immediately called
`getBoundingClientRect()` / `getComputedStyle()` — forcing a fresh layout of
the whole app synchronously on every sky paint. That busy main thread also
meant `requestIdleCallback` with an 800 ms timeout did not fire until about
10 s after first paint, so the brain (`APP_START`) did not begin until then.

**How to redo it.** Keep the initial check immediate (the composer is already
on screen when the kernel starts), coalesce mutations into one trailing
`setTimeout(check, 200)`, skip while `document.hidden`, and re-arm on
`visibilitychange`. Do not query layout inside a MutationObserver callback.
In the label shield, query labels before buttons and skip the whole tick when
there are no labels. Check the same 390x844 profile: long tasks after the
brain starts and per-second busy time must fall, while the composer still
reports READY and the home screen is unchanged.
