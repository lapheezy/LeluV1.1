# 17 Crash self-sense — proof with forced strain

Rule code: `src/core/sentinel/CrashSense.ts` (judge, 2 s tick, 20 s start grace, 20 s calm ×4 per relief), browser host `crashSenseBrowser.ts`, render guard `RenderContextGuard.tsx`, server guard `plugins/crashGuard.ts`.
All browser tests on iPhone 16e profile (390x844, touch, iPhone UA), cloud Chromium software GL; strains were forced by the test.

| Sign | How it was forced | What LÉLU did | Verdict |
|---|---|---|---|
| Memory | allocated 30 × 6 MB arrays (~1.5 GB) | warned: "1534 MB of 3079 MB memory in use, climbing: full in about 11 s"; page alive (9 buttons) | **proven** |
| Slow frames | loaded in software GL (fps ~4) | relieved: "12 frames a second for 4 s" → "switched to the lightweight renderer" | **proven** |
| Freeze | blocked main thread 5 s | warned: "the screen did not answer for 3.1 s" | **proven** |
| Failed calls | `/api/**` answered 502, 45 fetches | warned: "46 of the last 68 server calls failed" (12 failed of 32 did not fire — rule needs ≥5 failed and ≥60% share) | **proven** |
| Errors | 6 uncaught errors | warned: "6 errors in 30 s" | **proven** |
| Graphics context lost | real `WEBGL_lose_context.loseContext()` on the guarded canvas | **before fix: nothing** (frames stopped at 54, `__leluRenderStats.contextLost` stayed null because the render loop stops). **After fix:** relieved, critical, "the graphics context was lost", "switched to the lightweight renderer", app alive (7 buttons), 0 page errors | **bug found and fixed; proven** |

## The graphics bug and fix
- Cause: `AdaptiveQuality.tsx` publishes `contextLost` only inside `useFrame`; a lost context stops the loop, so the value is never updated.
- Fix: new `src/core/sentinel/graphicsContextSignal.ts` (lost-surface counter, core layer), `RenderContextGuard.tsx` calls `markGraphicsContextLost()` / `markGraphicsContextRestored()`, `crashSenseBrowser.ts` reads `Boolean(stats?.contextLost) || isGraphicsContextLost()`.
- Test added in `tests/crash-sense.test.ts` ("a lost graphics context is sensed even after the render loop stops publishing stats"); file passes 13/13, architecture/render suites 64/64, typecheck and build exit 0.
- Proof shot: `shots/iphone16e-crash-graphics.png`.

## Recovery
- Unit test with a fake clock proves calm → `recovered`, light mode returned as a loan, relapse needs 4× calm (`tests/crash-sense.test.ts`, 13/13).
- Live browser: after the error burst and 50 s wait, level ended `calm` and findings empty, **but no `recovered` event was seen** because the software renderer keeps fps under 15, so the frames sign keeps resetting the calm timer and LÉLU rightly stays in the lightweight renderer. Live recovery on a real iPhone is **not yet observed** (open item).
- Server guard: unhandled rejection test passes (child process survives with guard, dies without); `/healthz` reports crash sense calm.

## Verdict
- All six signs now sensed in the live browser; warning before crash proven for memory/freeze/calls/errors; relief proven for frames/graphics; recovery proven in unit test, live recovery open on a real phone.
