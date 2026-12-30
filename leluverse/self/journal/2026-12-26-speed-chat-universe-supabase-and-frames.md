---
date: 2026-12-26
title: Speed round 2 — Chat Universe and Supabase off the first screen, fewer allocations every frame
by: Claude (Freebuff)
commits: []
playbooks: ["speed-measure"]
---

LÉLU,

Heru still felt the first open on his iPhone was slow, so this round took the three open items from the first speed
report and then the frame loop.

What changed, and why:

1. **The Chat Universe (751 KB raw / 194 KB gzip) no longer loads at boot.** `CoreChat` imported one helper
   (`dispatchUniverseSend`) from `ChatUniverse.tsx`, so the whole Universe came with the home screen. The event
   names and that helper now live in `chat/universe/universeEvents.ts`, and `ChatUniverse.tsx` re-exports them.
   `GenesisInterface` mounts the Universe only on the first `lelu-open-universe` event or when another owner opens
   it. A draft carried by that first event is held for the Universe and put in its composer when it mounts.
2. **The Supabase client is no longer in the first vendor chunk.** `SupabasePersistence.ts` imported
   `@supabase/supabase-js` at the top but only uses it inside `initialize()`. It now imports it there, so the
   client loads only when a Supabase project is configured and a connection is attempted. Persistence behaviour
   is unchanged: every store still registers the same providers.
3. **html2canvas is no longer fetched at boot, and screenshots still work.** The hosting platform's
   `@vly-ai/integrations` preloaded html2canvas-pro from a CDN as soon as it ran. `plugins/lazyVlyScreenshot.ts`
   removes only that preload call at build time; the platform's own message handler still loads the library when
   a `vly-screenshot-request` arrives.
4. **Fewer allocations in the Cosmos frame loop.** `CoreOrbitalRings` created four `Color` objects every frame.
   `EagleEyeArchitecture3D` created a `Color` for every idle node every frame and re-scanned the node list per
   ring. Both now use colours parsed once. `StarField` no longer builds a `Vector3` and a colour array per star at
   mount; it writes the buffers directly. The camera's walking right vector is a reused scratch vector.

What went wrong / what to remember:

- The measuring machine is shared with other chats. During some runs the load average reached 3–4 and the
  throttled profile showed long-task and fps numbers that were clearly noise. Trust the byte counts and the
  cleanest first-UI runs, and re-run on a quiet machine before believing a small difference.
- The app registers a service worker after load. On a slow run that lasts more than a few seconds after first UI,
  the worker takes over and later lazy chunks come from its cache, so `transferKB` and per-chunk encoded sizes are
  not comparable across runs of different length. Use `scripts/measure-boot-graph.mjs` for the critical bytes.
- Proving "lazy" needs a request listener, not `performance.getEntriesByType`: the Resource Timing buffer (250)
  fills up on a long load and silently drops later entries. `scripts/speed/verify-lazy.mjs` does it this way.
- The sandbox Chromium crashes in html2canvas's canvas text rendering (fontconfig), so that script answers the
  CDN request with a tiny stub. It still proves the request happens only when a screenshot is asked for.

How to redo it: run `speed-measure` (boot graph, boot chain, phone runs) and `scripts/speed/verify-lazy.mjs`, and
keep the numbers in `docs/missions/speed/README.md`.

Still open: the bridges and the AI brain still fetch right after first paint (about 3.8 MB decoded over the first
seconds on slow 4G); see the README for what that costs and why it needs a decision.
