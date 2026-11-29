# Mission 44.4 — Theme Engine Validation

Validated in the running application on the local dev server (Chromium through the chat's cloud
browser, viewport 1440×900), by clicking the same controls a person clicks. No token was set by hand:
every reading is the token or ARIA state the app itself wrote.

Environment: `vite dev` on this checkout, build stamp `e2b581e+dirty · mission/44-4-post-reconciliation-validation`,
browser reported `ANGLE (Apple, ANGLE Metal Renderer: Apple M4)`, software-accelerated cloud VM.
Dev-server timings are **not** production timings and are labelled as such throughout.

## 1. The picker

| Check | Result | Evidence |
| --- | --- | --- |
| Opens from the chat's “+” (Controls) | **VERIFIED** — `[data-core-controls]` appears, `[data-section="theme"]` present | `verify-phases.mjs` `phaseThemes` |
| Lists every registered theme | **VERIFIED** — 21 buttons; `themes()` also returns 21; ids match exactly | same |
| Selecting a theme applies it | **VERIFIED** — all 21 reached `aria-checked="true"` on their button and `currentTheme()` returned the id | same |

## 2. Every registered theme

| Theme | Applied | Switch latency (dev) | `--w-edge` |
| --- | --- | --- | --- |
| primary-cosmos | yes | 115 ms | *(cleared — no theme)* |
| celestial | yes | 1425 ms | `#f5c46b` |
| volcano | yes | 44 ms | `#ff7a2a` |
| hurricane | yes | 41 ms | `#93c5fd` |
| underwater | yes | 37 ms | `#5eead4` |
| valley | yes | 36 ms | `#bbf7d0` |
| urban-neon | yes | 46 ms | `#f0abfc` |
| doodle | yes | 38 ms | `#1f1b16` |
| liquid-prism | yes | 38 ms | `#e879f9` |
| spring | yes | 38 ms | `#fbcfe8` |
| summer | yes | 1683 ms | `#fde68a` |
| autumn | yes | 668 ms | `#f59e0b` |
| winter | yes | 402 ms | `#f8fafc` |
| aurora | yes | 587 ms | `#86efac` |
| street-comic | yes | 64 ms | `#111827` |
| kemet | yes | 72 ms | `#e8b04a` |
| quantum | yes | 716 ms | `#38bdf8` |
| holo-hud | yes | 599 ms | `#a855f7` |
| sacred-geometry | yes | 169 ms | `#f5c46b` |
| digital-rain | yes | 813 ms | `#22c55e` |
| retro-terminal | yes | 210 ms | `#22c55e` |

Reading the table honestly: the first selection of a heavy theme (celestial, summer, autumn, quantum,
holo-hud, digital-rain) pays for its lazy chunk and its scene on a cold dev server — 0.6–1.7 s. Once
loaded, a switch is 36–72 ms. `retro-terminal` shows no *token* change after `digital-rain` because both
use `#22c55e` as their edge colour; the theme did apply (ARIA state and `currentTheme()` both agree), the
token simply already held that value.

## 3. Surfaces that follow the theme

Window chrome and title bar were measured with windows open, switching primary → volcano → winter:

| Theme | Title-bar background | Title-bar text | Accent |
| --- | --- | --- | --- |
| primary-cosmos | `rgba(103, 232, 249, 0.08)` | `rgb(103, 232, 249)` | *(none)* |
| volcano | `color(srgb 1 0.301961 0 / 0.09)` | `rgb(255, 241, 230)` | `#ff4d00` |
| winter | `color(srgb 0.121569 0.227451 0.2 / 0.09)` | `rgb(248, 250, 252)` | `#1f3a33` |

So the theme is not only the drawn Cosmos: the chrome of windows already on screen follows it, because
`ThemeVars` writes the palette on `<html>` for the whole session
(`src/app/scene/worlds/ThemeVars.tsx`). **VERIFIED.**

## 4. State that must survive a switch

| Check | Result |
| --- | --- |
| Chat draft survives 21 switches | **VERIFIED** — the same textarea still held “draft survives a theme switch” |
| The chat surface is not remounted | **VERIFIED** — a marker set on the element before the loop was still on the same element after it |
| Open windows are not remounted | **VERIFIED** — every `[data-lelu-module-window]` tagged before a switch was still tagged after it |
| Persistence across reload | **VERIFIED** — volcano set, page reloaded, `currentTheme()` still `volcano`, title bar still orange |

State authority: one module (`src/core/worlds/cosmosTheme.ts`) over one store (`WorldStore` →
`lelu.worlds.v1` in localStorage). The picker, LÉLU's `theme.set` tool and a spoken sentence all call
the same `setTheme()`. No second theme state was found.

## 5. The previous picker obstruction — and what is left

The Mission 44.3 record said the picker itself had never been exercised (theme validation there was
driven by `setTheme()` inside the page). This mission exercised it: it opens, lists 21 themes, and
applies each. **The obstruction inside the chat box is resolved.**

What remains, measured: the picker lives in the **chat box's** Controls sheet, and the chat box is only
mounted when the Cosmos first screen owns the surface
(`GenesisInterface`: `!ogExperience && homeStore.immersive && state.activePanel === "none" && !universeOpen && …`).
With two workspace windows on screen, `document.querySelector("[data-core-chat]")` returned `null`
(`phaseLab` → `reach.plus: false`), so **there is no in-UI theme switch while windows own the screen**.
The only path there is LÉLU's `theme.set` tool through a chat. That is a remaining obstruction, and it is
a deliberate consequence of the current surface rule, not a broken control.

**Classification: PARTIALLY VERIFIED.** Picker and switching: VERIFIED. Reachable from every surface:
NOT VERIFIED (it is not reachable from the window workspace).

## 6. How to reproduce

```bash
npm run dev                     # or: npx vite --host 0.0.0.0 --port 3001
node -e ""                       # then open the app in a browser
```

Script: `docs/missions/mission-44-4/evidence/verify-phases.mjs`, `phaseThemes(page)` — it clears
storage, opens the picker through the “+” button, walks all 21 themes, records latency/token/ARIA state,
checks the draft, and restores the primary Cosmos.
