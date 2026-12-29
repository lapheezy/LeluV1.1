# WP21.5 — one theme for every window: freeze record

**Branch:** `claude/wp21-multi-theme-graphics-engine`
**Commit audited:** `808b41b8` (parent of this report's commit)
**Date:** 2026-11-29
**Status:** FROZEN unless the acceptance audit finds a regression.

**Evidence types in this report**
- *browser-rendered*: the real app in the cloud Chromium (software GPU, 1024×768 panel viewport), this branch's
  dev server.
- *emulated phone*: Chromium at 320×568 / 360×640 / 390×844 with touch emulation. **Not a physical device.**
- Nothing here was tested on a physical iPhone, a second browser engine or a hardware GPU.

## What the pass changed

A theme is the world engine's active world (`WorldStore`). Before this pass the palette stopped at the
environment: every window title bar read `--lelu-chrome-bg`, which no world theme ever set, so it stayed navy.

| Piece | File | What it does |
|---|---|---|
| Palette publisher | `src/app/scene/worlds/ThemeVars.tsx` | Mounted for the whole session; writes `--w-tint`, `--w-edge`, `--w-glow`, `--w-ink` and `data-lelu-cosmos-theme` on `<html>`. The only theme provider. |
| Interface rules | `src/app/scene/genesis/themeChrome.css` | Derives `--lelu-chrome-bg`, the text/accent colours, the window surface tokens, inputs, controls, focus rings, scrollbars, the workspace bar and the dial from those four variables. Excludes `primary` and the OG experience. |
| Theme family | `src/core/worlds/ThemeFamilies.ts` | `retro-terminal` added as a real world family; its dark panel is deliberately **not** `ink: 1` (that flag means a light panel and flips `.lq` to dark text). |
| Phone dial | `src/app/scene/genesis/GenesisInterface.tsx` | With more than one module window open on a phone the dial stays the floating 60 px dial instead of portal-ing into the top window's header and covering it. |
| Compact layout | `src/app/scene/genesis/layout/workspaceBar.css`, `chat/thread/thread.css` | The workspace bar fits the viewport; the compact variant row scrolls horizontally (572 px of tabs in a 291 px slot). |
| Removed duplicate | `src/app/scene/worlds/CosmosTheme.tsx` | Its palette effect duplicated `ThemeVars`; removed so there is one owner. |

The attribute is `data-lelu-cosmos-theme`, not `data-lelu-theme`: the latter belongs to `DesignTokens.ts`
(writes `"custom"`) and is removed by `InterfaceRuntime.tsx`, so themed rules silently stopped matching.

## Acceptance (the four items the handoff asked to record)

| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | Theme propagation across four compact-layout windows | **VERIFIED** (browser-rendered, emulated phone 390×844) | Volcano → Winter → Retro Terminal → Volcano with four tiled windows open: all four rects constant (`[0,52,195,348]` …), every window changed in lockstep, 12 notification cards and the chat messages preserved. `shots/live-volcano-390.png`, `shots/live-winter-390.png`, `shots/live-retro-terminal-390.png`, `shots/live-volcano-return-390.png`; `shots/accept-{volcano,winter,retro-terminal,volcano-return}-multiwindow.png` |
| 2 | Desktop simultaneous-window behaviour | **PARTIAL** | The desktop steward places only the active module; other modules exist but measure 0×0. Measured again on 2026-11-29 at this commit: one Browser window `[96,64,914,534]`, three other module windows `0×0`. Side-by-side Browser + Chat under Winter exists only in the compact layout: `shots/desktop-winter.png`, `shots/chat-ground-winter-verified.png` |
| 3 | Multiple Browser instances | **NOT SUPPORTED** | `GenesisCore.openModule` stores windows as `modules[id]`; `browser` is one id, so a second Browser window is a second *tab*, not a second window. Not a regression: it is the current architecture. |
| 4 | Physical iPhone and second browser engine | **NOT RUN** | No physical device and no second engine in this environment. Emulated phone is not physical-device verification and is not reported as such. |

## Measured values at this commit (2026-11-29, browser-rendered)

Four module windows open; the theme switched live between measurements:

| Theme | `--w-tint` | Chrome background | Chrome text | Field background | Border |
|---|---|---|---|---|---|
| Volcano | `#1c0905` | `color(srgb .0944 .0304 .0169)` = rgb(24,8,4) | rgb(255,241,230) | tint @ 52 % | glow @ 55 % |
| Winter | `#0f1c33` | `color(srgb .0506 .0944 .172)` = rgb(13,24,44) | rgb(248,250,252) | tint @ 52 % | ink @ 55 % |
| Retro Terminal | `#01170c` | `color(srgb .0034 .0776 .0405)` = rgb(1,20,10) | rgb(220,252,231) | tint @ 52 % | glow @ 55 % |
| Primary Cosmos | cleared | `rgba(8,16,38,.82)` (original) | original | original | original |

No page errors during the run. The screenshots for these measurements are
`shots/audit-04-winter-open-windows.png`, `shots/audit-05-retro-terminal-open-windows.png`,
`shots/audit-05-volcano-open-windows.png`, `shots/audit-06-{winter,retro-terminal,volcano,primary-cosmos}-chrome.png`.

Compact Freestyle was measured at 320×568, 360×640 and 390×844: the stage fills the window, the transcript
scrolls, the composer stays above the bottom edge, and the variant row scrolls instead of clipping
(`shots/freestyle-320x568*.png`, `shots/freestyle-360x640*.png`, `shots/freestyle-390x844*.png`).

## Tests at this commit

| Check | Result |
|---|---|
| `tsc -b --force` | 0 errors |
| Theme/world/diagnostics/experience/interface/self-awareness set (11 files) | 89 tests: **87 pass, 2 fail** — both are the pre-existing `genesis-interface` `document is not defined` failures |
| Repaired theme-related test (`tests/chat-surface.test.ts`) | **PASS** (part of the 87) |
| Baseline debt reproduction (7 files, 78 tests) | **8 fail**, identical to the baseline list below |
| Baseline debt total | **10 failures**, tracked as technical debt; none were edited to obtain a green suite |
| Full `npm test` | See `docs/acceptance/v1-acceptance-audit-2026-11-29/REPORT.md` §7 for the complete-run numbers |

### The ten baseline failures (tracked debt, not caused by WP21.5)

1. `tests/credential-exposure.test.ts` — “no workflow hands a provider credential to a build”
2. `tests/foundry-m25c.test.ts` — “the coat and catsuit handbags are their own nodes”
3. `tests/foundry.test.ts` — “the three sources are ordered per component, not per source”
4. `tests/genesis-interface.test.tsx` — “does not render the placeholder overlay UI” (`document is not defined`)
5. `tests/genesis-interface.test.tsx` — “renders interactive controls for the living scene” (`document is not defined`)
6. `tests/mission11-integration.test.ts` — “the Universe composer passes documents to GenesisChat's real send path”
7. `tests/mission11-integration.test.ts` — “each chat window owns one expandable control tab”
8. `tests/neural-multiverse.test.ts` — “V2's committed evidence matches the source as it is now”
9. `tests/outfit-switching.test.ts` — “she changes on her own by occasion, and keeps a look a person chose”
10. `tests/supabase-config.test.ts` — “skipping is a remembered, first-class answer”

These ten also fail at `73aeca75`, the commit this pass branched from; the pass did not touch them.

## Freeze decision

WP21.5 is **frozen**. Its focused checks pass, and a live re-measurement at the freeze commit confirms the
token chain. The three limitations above (desktop window placement, single Browser instance, no physical
device) are recorded as limits of the current architecture, not defects introduced here. Reopening WP21.5
requires a genuine regression, not a preference.

## Evidence index

37 files in `shots/` were committed at `808b41b8`; the eight `audit-*.png` added by the acceptance audit bring
the directory to 45. The ones that matter for the claims above:

- **Multi-window themes:** `accept-*-multiwindow.png`, `live-*-390.png`, `audit-04/05/06-*.png`
- **Desktop:** `desktop-{volcano,winter,retro-terminal,primary-cosmos}.png`, `desktop-browser-*.png`
- **Chat ground:** `chat-ground-{volcano,winter,retro-terminal}.png`, `chat-ground-{winter,retro}-verified.png`
- **Notifications:** `final-notifications-{volcano,winter,retro-terminal,primary-cosmos}.png`
- **Freestyle at phone sizes:** `freestyle-320x568*.png`, `freestyle-360x640*.png`, `freestyle-390x844*.png`
- **Layout probes:** `accept-layout-probe.png`, `accept-layout-tile.png`, `phone-*.png`

Every image was captured from the running app in the cloud browser. None is a mockup, and no screenshot is
presented as physical-device evidence.
