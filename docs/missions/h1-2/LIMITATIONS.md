# H1.2 — Limitations

Everything below is a limit of this *validation*, not of the product. Each row says what was not done,
why, and what would settle it.

## Hardware

| Limitation | What it blocks | What would settle it |
|---|---|---|
| No physical iPhone | every iOS row: reload after backgrounding, Safari storage eviction, 100vh/keyboard behaviour, touch drag of windows | a physical iPhone run producing an evidence file; nothing simulated counts |
| No physical Android | the same for Chrome on Android, plus WebView-in-Capacitor behaviour (the project ships a Capacitor shell) | a physical device run |
| No hardware GPU | frame cost of the Cosmos scene, WebGL/canvas behaviour, battery and thermal effects | a machine with a real GPU, and a profile of frame times |

No row in any H1.2 document is a mobile measurement. Mobile is **BLOCKED**, not "pending".

## Browser

| Limitation | Consequence |
|---|---|
| Chromium only | no cross-engine claim. Safari's storage (7-day ITP eviction) and Firefox's partitioning are unexamined, and either could invalidate durability on real phones |
| Headless-hosted cloud browser | "visible" means "in the DOM", not "on a screen a person looked at". Rendering correctness is not asserted |
| One viewport (1024×768) | responsive breakpoints and the mobile layout were not exercised |
| Cross-origin frames blocked by the sites themselves | page content inside a Browser window is unproven; only the stored URL is |

## Environment

| Limitation | Consequence |
|---|---|
| Container with software rendering | the ~5 s `DOMContentLoaded` figures are this VM's, not a user's |
| Production run served by `python3 -m http.server` over `./dist` | the app's API surface is absent: 403 on `manifest.webmanifest`, 503 on API routes. Continuity was measurable; networked features were not |
| The built bundle self-reports "development" | `dist` here is a measurement artifact, not a release build; no deployment was performed |
| No Supabase project, no credentials | live cloud reconnection, cross-device merge and remote-write sync states were not exercised. `remote === true` remains the only gate and it was never true in this run |

## Test coverage gaps in the runtime session

| Gap | Detail |
|---|---|
| Hard crash | no process kill was induced, so "interrupted session" is proven only for reload-with-`pagehide`-flush. A kill between two 400 ms debounce windows is untested |
| Corrupt snapshot fallback | the `current` → `previous` recovery is covered by unit tests and the H1.1 Node script, not by a browser run |
| Message content | conversation ids persist; a composed message surviving a reload was not tested |
| Live navigation | no URL was typed into a Browser window; restored URLs came from a cold start |
| Theme and Split View | these **failed** rather than being untested — see `ACCEPTANCE-MATRIX.md` §3.8–3.9 |

## Method limitations that shaped the result

Two false negatives were produced and corrected during this mission, and both are recorded rather
than removed:

1. **Seeding a live tab.** The departing page's `pagehide` flush overwrote the seed. This proved the
   flush works and proved the method was wrong. Later runs seed on a cold page.
2. **A wrong selector.** `[data-lelu-surface="panel"]` matched nothing; the real identity is
   `[data-lelu-module-window]`. For a while the app looked like it rendered no windows, and it was
   rendering two.

Both are the reason the mission's rule is "count it in the DOM or do not claim it".
