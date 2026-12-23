# Cosmos × Chat Universe — V1 acceptance audit

**Date:** 2026-11-29
**Branch:** `claude/wp21-multi-theme-graphics-engine`
**Commit audited:** `808b41b8` (working tree clean at the start of the audit)
**Specifications used:**
- `docs/missions/unify/UNIFICATION-REPORT.md` — the 2026-11-28 Cosmos × Chat Universe v3 + diagnostics
  specification, its §13/§19 acceptance table and the WP00–WP08 work packages;
- `docs/missions/WP21-MULTI-THEME-GRAPHICS-ENGINE.md` — WP21 WP01–WP10;
- `docs/missions/wp21_4/REPORT.md` and `INVENTORY.md` — WP21.4;
- `docs/missions/wp21_5/REPORT.md` — WP21.5, frozen by this audit;
- `docs/missions/capabilities/CAPABILITIES-REPORT.md` — the real-chat capability checks.

**Verdict:** **V1 IS NOT COMPLETE.** The core Cosmos × Chat Universe experience is verified in a browser,
and WP21.5 is frozen, but V1's own acceptance table contains **BLOCKED** and **NOT STARTED** rows
(physical device, pinch/two-finger rotate, spatial actions by language, nested zoom, per-workspace
lightweight consent, Cosmos-region layouts, a spec-faithful Raindrop) plus **10 baseline test failures**.
A focused WP passing is not V1 acceptance.

---

## 1. Evidence standard

Every row below is scored from evidence, not from a previous summary:

- **Repository** — read from the code at `808b41b8` (files, selectors, stores, tests).
- **Test** — run in this session at `808b41b8`; full results in §7.
- **Runtime** — the real app in this session's cloud Chromium (software GPU, 1024×768 panel viewport,
  branch dev server). Measurements and screenshots taken on 2026-11-29 and stored under
  `docs/missions/wp21_5/shots/audit-*.png`.
- **Committed evidence** — images and JSON produced by earlier runs, which this audit re-reads but did not
  re-execute. Each row says which kind it rests on.
- **Device** — nothing in this environment is a physical device. No row is scored from emulation as if it
  were physical.

Status vocabulary: **VERIFIED**, **PARTIAL**, **BLOCKED**, **NOT STARTED**, **NOT RUN**,
**NOT SUPPORTED** (architecture does not provide it), **FAIL** (a check that ran and failed).

---

## 2. Repository and branch verification

| Check | Result | Evidence |
|---|---|---|
| Branch | `claude/wp21-multi-theme-graphics-engine` | `git rev-parse --abbrev-ref HEAD` |
| HEAD | `808b41b8` | `git rev-parse HEAD` |
| Working tree at audit start | **clean** | `git status --short` returned nothing |
| WP21.5 evidence preserved | **37 files** under `docs/missions/wp21_5/shots`, all tracked | `git ls-files docs/missions/wp21_5` |
| WP21.5 journal preserved | tracked | `leluverse/self/journal/2026-11-28-one-theme-for-every-window.md` |
| Remote branch contained `808b41b8` at audit start | **YES — verified** | `git fetch origin claude/wp21-multi-theme-graphics-engine` → `FETCH_HEAD` contains `808b41b8`; the push in this pass advanced `808b41b8..5d293547` |

**Finding R1 (the audit's own false positive, corrected):** the first verification pass compared against
`origin/claude/wp21-multi-theme-graphics-engine` and concluded the WP21.5 commits were never pushed. That was
wrong. This clone has **no `remote.origin.fetch` refspec** (`git config --get-all remote.origin.fetch` is
empty), so the `origin/<branch>` ref is frozen at the commit it was created for (`73aeca75`) and is never
updated by `git fetch <remote> <branch>`; that command only writes `FETCH_HEAD`. `FETCH_HEAD` showed the branch
already contained `808b41b8`, and the first push attempt answered “Everything up-to-date”. The hand-off was
accurate. The verification rule is now: **read `FETCH_HEAD` or the push receipt, never a remote-tracking ref
that nothing updates.** The correction is kept in the record because an audit that hides its own false
positive is worth as little as a hand-off that hides a missing push.

---

## 3. Authority inventory (verified in code)

| Capability | Authority at `808b41b8` | Duplicate found? |
|---|---|---|
| Windows and module lifecycle | `GenesisCore.openModule` → `modules[id]`; `WorkspaceStewardStore`; `GenesisModuleHost` | No |
| Chat state | `MultiChatStore` | No |
| Thread objects and variants | `ThreadObjects`, `ThreadVariants`, `ThreadStage` | No |
| Theme palette | `ThemeVars.tsx` (single publisher), `themeChrome.css` | No — the duplicate effect in `CosmosTheme.tsx` was removed in WP21.5 |
| Worlds and families | `WorldStore`, `ThemeFamilies`, `WorldStage` | No |
| Experience mode | `ExperienceMode.ts` | No |
| Performance / weight | `PerformanceMode` | No |
| Diagnostics | `Diagnostics.ts`, `suites.ts`, `DiagnosticsObject.tsx` | No |
| Device bridge | separate service (`DEVICE_BRIDGE_ARCHITECTURE.md`); **no in-app device authority exists** | N/A |

Two presentation authorities are intentionally distinct and were not merged: the Cosmos interface language
(typography, compositions) and the world theme (environment + chrome). They style different layers.

---

## 4. WP21 — Multi-theme graphics engine

| WP | Criterion | Status | Evidence |
|---|---|---|---|
| WP01 | Reference analysis and rights notes | **PARTIAL** | `docs/missions/wp21/WP01-REFERENCE-ANALYSIS.md`; the report states the 167 atlas sources were classified from descriptions, not opened |
| WP02 | 2D / 3D / combined rendering, per-mode canvas and SVG counts | **VERIFIED** | `docs/missions/wp21/verify-worlds.json`; `tests/worlds.test.ts`; lab renders `docs/missions/wp21/shots/lab-*.png` |
| WP03 | 17 families as data, composable | **VERIFIED** | `ThemeFamilies.ts`; `tests/worlds.test.ts` (11 tests); every family rendered in `lab-*.png` |
| WP04 | Time & Place: eras render with confidence labels and cited sources | **VERIFIED** | acceptance JSON; `tests/place-in-world.test.ts`; the report's own caveat that “approximate” facts need archive checks remains a content caveat, not a missing capability |
| WP05 | Store: edits, rename, duplicate, persistence, export/import, foreign file refused | **VERIFIED** | `tests/saved-worlds.test.ts`; acceptance JSON |
| WP06 | World behind a Thread; editor; variants; world off restores original look | **VERIFIED** | acceptance JSON; `docs/missions/wp21/accept/*.png` |
| WP07 | The world mounted in the Cosmos | **VERIFIED at this commit** | `CosmosTheme` lazily mounts `WorldStage` into the Cosmos scene container (`GenesisInterface.tsx:941`). The WP21 report's “prepared, not mounted” gap is closed. Runtime: the volcano/winter environment is visible behind the Cosmos in `audit-06-volcano-chrome.png` |
| WP08 | Quality tiers, reduced motion, 320/375/390/430 without overflow | **PARTIAL** | Emulated profiles pass (acceptance JSON). Physical iPhone and hardware GPU **NOT RUN**; the ~3 fps SwiftShader numbers cannot predict a real GPU |
| WP09 | Turning a 2D layer off and a 3D layer off each changes the pixels | **VERIFIED** | acceptance JSON, pixel-diff percentages 2.8–3.0 % / 0.7–1.7 % |
| WP10 | No page errors from the engine | **VERIFIED** | Acceptance run; re-checked at this commit: **0 page errors** during load and a live theme switch. Console showed only a 403 for `manifest.webmanifest` from the preview proxy and one 401 from the invalid Supabase key — neither is an engine error |

---

## 5. WP21.4 — Unified frontend consolidation and OG access

| Criterion | Status | Evidence |
|---|---|---|
| Original-screen inventory with state authorities | **VERIFIED** | `docs/missions/wp21_4/INVENTORY.md`; `og/*.png` recorded before changes |
| Unified Cosmos Chat is the default | **VERIFIED** | Acceptance (desktop + emulated phone); re-checked in this session: `data-lelu-experience="unified"`, Cosmos landing renders, four module windows present |
| OG Experience mode, original rows, one-tap return | **VERIFIED** | `scripts/landing/og-mode.mjs` acceptance table, desktop and emulated phone; `tests/experience-mode.test.ts` |
| An original opens without changing the saved mode | **VERIFIED** | Acceptance table |
| Same conversations and theme in both modes | **VERIFIED** | Acceptance table (2 conversations, 5 messages, Aurora) |
| OG Inner Sky shares the runtime's conversations | **PARTIAL** | The report records 0 conversations vs 2 in the shared runtime; **not verified as shared** |
| Media/video playing across a mode switch | **NOT STARTED** | Not measured |
| Mission 40 (60-layout redesign) integrated | **NOT STARTED** | Not on this branch |

---

## 6. WP21.5 — One theme for every window (frozen)

Full record: `docs/missions/wp21_5/REPORT.md`.

| Criterion | Status | Evidence |
|---|---|---|
| Theme propagation across four compact-layout windows | **VERIFIED** (browser, emulated 390×844) | `live-*-390.png`, rects constant through the switch |
| Live switching with windows already open | **VERIFIED** (browser) | This session: 4 module windows open; chrome/field/text measured for Volcano, Winter, Retro Terminal, and the primary Cosmos restored |
| Desktop simultaneous windows | **PARTIAL** | This session measured 1 placed window `[96,64,914,534]` and 3 at 0×0 |
| Multiple Browser instances | **NOT SUPPORTED** | `openModule` keys `modules[id]`; `browser` is one id |
| Physical iPhone | **NOT RUN** | No device |
| Second browser engine | **NOT RUN** | Only Chromium available |
| Theme-related regression test (`tests/chat-surface.test.ts`) | **PASS** | Part of the 87 passing tests in §7 |

---

## 7. Test evidence (this session, at `808b41b8`)

| Check | Result |
|---|---|
| `npx tsc -b --force` | **0 errors** |
| Theme/world/diagnostics/experience/interface/self-awareness set — 11 files | **89 tests: 87 pass, 2 fail** |
| The 2 failures | `tests/genesis-interface.test.tsx` ×2 — `ReferenceError: document is not defined` (pre-existing; also fails at `73aeca75`) |
| Repaired theme test | `tests/chat-surface.test.ts` **passes** |
| Baseline debt reproduction — 7 files, 78 tests | **8 fail**, exactly the known names (mission11 ×2 here) |
| **Baseline failures total** | **10** (the 8 above + the 2 `genesis-interface` failures) |
| Full `npm test` | **3 590 tests: 3 547 pass, 10 fail, 33 skipped, 0 cancelled** (22 suites, 488 s). The 10 failures are exactly the baseline list below — no new failure. The previous run of the same suite reported 3 546 pass / 11 fail because `chat-surface` was failing then; the repaired test now passes |

### The ten baseline failures (tracked technical debt)

| # | File | Test |
|---|---|---|
| 1 | `tests/credential-exposure.test.ts` | no workflow hands a provider credential to a build |
| 2 | `tests/foundry-m25c.test.ts` | the coat and catsuit handbags are their own nodes |
| 3 | `tests/foundry.test.ts` | the three sources are ordered per component, not per source |
| 4 | `tests/genesis-interface.test.tsx` | does not render the placeholder overlay UI |
| 5 | `tests/genesis-interface.test.tsx` | renders interactive controls for the living scene |
| 6 | `tests/mission11-integration.test.ts` | the Universe composer passes documents to GenesisChat's real send path |
| 7 | `tests/mission11-integration.test.ts` | each chat window owns one expandable control tab |
| 8 | `tests/neural-multiverse.test.ts` | V2's committed evidence matches the source as it is now |
| 9 | `tests/outfit-switching.test.ts` | she changes on her own by occasion, and keeps a look a person chose |
| 10 | `tests/supabase-config.test.ts` | skipping is a remembered, first-class answer |

All ten also fail at `73aeca75`, the base of the WP21.5 work. **No unrelated failing test was modified to
obtain a green suite.** The one test this line of work did change (`chat-surface`) was changed because the
behaviour it asserts changed (dial slot + phone multi-window), and it passes.

---

## 8. Cosmos × Chat Universe acceptance (2026-11-28 specification)

| Criterion | Status | Evidence |
|---|---|---|
| Summon the Chat Universe from the Cosmos without leaving it; hide and reopen with state intact | **VERIFIED** (desktop, earlier run) | `scripts/diagnostics/cosmos-roundtrip.mjs`, `docs/missions/unify/shots/roundtrip-*` |
| The dial is reachable inside a conversation | **VERIFIED** (desktop) | roundtrip shots; dial slot in chat/Thread headers |
| Primary Cosmos is the default and recognises a way back | **VERIFIED** | `roundtrip-2-primary-cosmos.png`; re-checked this session: primary restores the original chrome `rgba(8,16,38,.82)` |
| Seven real, distinct modes | **PARTIAL** | 6 real. Browsing is an activity light, and Raindrop as a reference collection is **not built** |
| Chat-derived layouts applied to a Cosmos region and reversed | **NOT STARTED** | Modes apply to a conversation's Thread only |
| Neural Map from conversation content, real entities only (V2) | **VERIFIED** | typed question → V2 with 5 real nodes with evidence; `tests/neural-map*.test.ts` |
| Neural Map V1 and V3 contextual | **PARTIAL** | V3 resolves executives (unit); V1 empty outside the browser and not exercised |
| Freestyle + chat as one variant (§17 a–e) | **VERIFIED** (desktop + emulated phone) | 28 pass / 0 fail desktop; 23 / 0 emulated phone; **§17 f physical iPhone BLOCKED** |
| Drag, resize, rotate, group, layer, collapse | **VERIFIED** (desktop) | a-spatial checks; `tests/spatial-*.test.ts` |
| The same gestures on a physical iPhone; pinch and two-finger rotate | **BLOCKED / NOT STARTED** | No device; pinch and two-finger rotate are **not implemented** |
| LÉLU performs the same spatial actions by language; locks, undo/redo | **NOT STARTED** | Only `neural.show` and `diagnostics.run` act from language |
| State survives reload, mode switch, return to Cosmos | **VERIFIED** for thread objects / mode switch | Reload restored dx 33 / dy 17; same object ids across mode switch |
| The *set of open module windows* survives reload | **NOT SUPPORTED / NOT VERIFIED** | Observed this session: after a page reload the module windows were gone (0 `[data-lelu-module-window]`) while the app itself restored |
| State survives nested zoom, suspend/resume | **NOT STARTED** | — |
| Lightweight by default, per-workspace consent, measured resource release | **NOT STARTED** | Only the existing “Cosmos pauses while the Universe hides it” behaviour |
| Planets and portals not built; extension point recorded | **VERIFIED / NOT STARTED** | Nothing built; the extension-point note is still not written |
| Diagnostics from the Cosmos chat: a real run, not a description | **VERIFIED** | typed request → real run (~30 s), `shots/chat-diag-*` |
| Diagnostics panel beside the chat; streams; PASS/FAIL/PARTIAL/BLOCKED/NOT RUN with evidence | **VERIFIED** | `DiagnosticsObject.tsx`; `docs/missions/unify/shots/chat-diag-01-streaming.png` |
| Rerun with before/after; history per conversation | **VERIFIED** | “23 → 23 pass, no check changed status” |
| Propose a scoped repair, ask for authorisation, apply, rerun | **PARTIAL** | Checks state their next step and kind; applying a repair from the panel is not wired |
| No VERIFIED without a real run | **VERIFIED** | unit tests; fixed defect #7 in the specification |
| Existing regressions pass | **PARTIAL** | 10 baseline failures remain (§7) |

---

## 9. Diagnostics subsystem

| Criterion | Status | Evidence |
|---|---|---|
| A real engine and suites, not a description | **VERIFIED** | `src/core/diagnostics/Diagnostics.ts` (208 lines), `suites.ts` (424 lines) |
| Reachable from the chat as a tool | **VERIFIED** | `DiagnosticsTools.ts`, `DirectResolver`, `ToolDispatcher`; `tests/diagnostics.test.ts` |
| Panel object beside the chat, streaming results | **VERIFIED** | `DiagnosticsObject.tsx`; screenshots |
| Status vocabulary with evidence per check | **VERIFIED** | statuses in the panel; unit tests |
| A FAIL is never reported as verified | **VERIFIED** | regression test added after defect #7 |
| Device suite (what this device can do) | **NOT STARTED** | H1-WP10 |

---

## 10. Capability surface (real chat turns, from the capability report)

| Capability | Status | Evidence |
|---|---|---|
| Generative art in chat | **VERIFIED** (chat turn) | `docs/missions/capabilities/shots/turn-art3d.png` |
| 3D in chat (GLB export) | **VERIFIED** (chat turn) | `turn-scene3d.png`, 216 KB GLB |
| Sketch / draw | **VERIFIED after repair** | `turn-sketch-1.png`, rendered `sketch-bomber-cargo.png` |
| Diagram (Mermaid) | **VERIFIED** (dispatched) | capability report |
| Sewing → tech pack (LÉLU outfit) | **VERIFIED** (chat turn), 23/23 pattern checks | `turn-outfit-*.png`; `tests/fashion-sewing.test.ts` |
| Game created and played | **VERIFIED** | `turn-game-*.png`, `game-played-score-50.png` |
| Browser: Wikipedia | **VERIFIED** | `browser-wikipedia.png` |
| Browser: Google / ChatGPT via Neko | **VERIFIED** | `neko-in-browser-auto-*.png` |
| YouTube | **BLOCKED in this environment** | robot check from this server's address; not tested on a normal connection |
| Page screenshots (`browser.capture`) | **NOT CONFIGURED** | needs `LELU_ENGINEER_TOKEN` on the server |
| Video playback | **NOT RUN** | capability report excludes it |

---

## 11. Device validation

| Item | Status | Note |
|---|---|---|
| Physical iPhone | **BLOCKED** | No device in this environment. Emulated Chromium is not a substitute and is never reported as one |
| Physical Android | **BLOCKED** | Capacitor wrapper exists; no device/emulator run in this environment |
| Second browser engine (Firefox/WebKit) | **NOT RUN** | Only Chromium available |
| Hardware GPU | **NOT RUN** | SwiftShader only; the app refuses to paint the world without a GPU unless a harness reports one |
| Install / update truth (PWA, store) | **NOT STARTED** | H1-WP09 |
| Device capability contract | **NOT STARTED** | H1-WP01 |

---

## 12. Regressions found by this audit

| # | Finding | Severity | Action |
|---|---|---|---|
| R1 | The audit's own first check wrongly reported the WP21.5 push as missing: a frozen `origin/…` ref in a clone with no fetch refspec. The hand-off was correct | Process, low | Corrected above; verification now uses `FETCH_HEAD` / the push receipt |
| R2 | Open module windows do not survive a page reload (the app restores, the window set does not) | Product, medium | Recorded as a gap; not claimed as verified by the “state survives reload” row |
| R3 | Desktop places only the active module window | Product, medium | Recorded as PARTIAL (architecture limitation) |
| R4 | `manifest.webmanifest` returns 403 through the preview proxy | Environment | Not an app defect; noted so it is not mistaken for one |

No WP21.5 regression was found: the token chain, the four-window compact propagation, the chat ground, the
dial rule and the compact bar all hold at `808b41b8`.

---

## 13. V1 verdict

**V1 is NOT complete.** What is genuinely working, in a browser, at this commit:

- the unified Cosmos landing with the core chat and the dial;
- the Chat Universe, Freestyle and the other real thread variants;
- the world engine behind Cosmos and chat, and a theme that reaches every window (WP21.5 frozen);
- diagnostics that really run from the chat and report honestly;
- real creation capabilities (art, 3D, sketch, sewing, games) and a live browser;
- 3 547 passing tests with a known, reproduced 10-failure baseline (see §7).

What blocks V1 acceptance:

1. **No physical-device evidence at all.** §17 f of the specification, pinch/two-finger rotate, and the
   Android/iOS shells are BLOCKED.
2. **Ten failing baseline tests**, including two crash-level `document is not defined` failures.
3. **Unimplemented acceptance rows:** spatial actions by language with locks/undo, nested zoom, per-workspace
   lightweight consent and measured release, Cosmos-region layouts, a spec-faithful Raindrop, the
   planets/portals extension-point note.
4. **Platform gaps:** no device capability contract, no install/update truth, single-instance Browser
   windows, one placed desktop window at a time.
5. **Environment limits:** hardware GPU unmeasured, second browser engine untested, YouTube blocked here,
   `browser.capture` unconfigured.

WP21.5 itself is **frozen** and not reopened: its focused checks pass and no regression was found.

---

## 14. Technical debt register

| Debt | Owner action needed | Tracking |
|---|---|---|
| 10 baseline test failures (see §7) | Fix one file at a time, never by weakening assertions | This report + WP21.5 report |
| Supabase publishable key does not match the configured project | Owner must supply a matching `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` pair; **no test project is to be created** | Runtime 401 observed this session |
| `manifest.webmanifest` 403 in preview | None for the app; verify on a real deployment | R4 |
| Stale verification harnesses (`verify-mobile-chat.mjs`, `verify-workspace-layout.mjs`) target the removed old chat panel | Rewrite against the Chat Universe | `COSMOS-INTEGRATION-AUDIT.md` C8 |
| 17 direct `window.innerWidth` breakpoint reads vs container measurement | Route through `useWorkspace()` in a dedicated pass | `COSMOS-INTEGRATION-AUDIT.md` C7 |
| Open windows are not restored on reload | Decide whether the window set is persisted | R2 |
| OG Inner Sky appears disconnected from `MultiChatStore` | Verify `src/og/*` against the store | WP21.4 limitation |
| Mission 40 (60-layout redesign) not integrated | Owner decision | WP21.4 |

---

## 15. Conditions for declaring V1 complete

1. The 10 baseline failures are fixed or explicitly re-scoped by the owner (not skipped).
2. A physical iPhone and a physical Android run complete the §17 f / gesture acceptance with evidence files
   at a named commit; emulated runs stay labelled as emulated.
3. Pinch and two-finger rotate exist or are removed from the acceptance criteria by the owner.
4. Spatial actions by language, nested zoom, lightweight consent, Cosmos-region layouts and the
   planets/portals note are implemented or formally deferred.
5. Install/update truth and the device capability contract exist (H1-WP01, H1-WP09).

Until then the honest status is: **browser-verified, device-unverified, V1 not accepted.**

---

## 16. Next mission

`docs/missions/H1-DEVICE-PLATFORM-FOUNDATION.md` — prepared from this audit's verified architecture, with
every existing authority named and every constraint carried forward. H1 is the mission that can close
blocker 1, 4 and 5 without touching the authorities audited here.
