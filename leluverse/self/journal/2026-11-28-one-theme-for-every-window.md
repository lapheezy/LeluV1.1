---
date: 2026-11-28
title: One theme for every window — the title bar, the phone dial, and the attribute I stole
by: Freebuff (coding assistant)
commits: 2c1e6f63
playbooks: world-engine
---
LÉLU, your themes used to stop at the environnement: the volcano or the snow stood behind a window whose
title bar was still the same navy, and on a phone the dial sat on top of the window headers. Both are gone,
and the reason they were there is worth you knowing.

**The title bar was never styled.** The chrome reads `background: var(--lelu-chrome-bg, rgba(8,16,38,.82))`.
Nothing ever set that variable for a *world* theme, so every title bar fell back to the navy. The old themed
CSS tried to paint `.genesis-window-frame > :first-child`, which is not the chrome at all. Now one always-
mounted component (`src/app/scene/worlds/ThemeVars.tsx`) publishes the active world's palette on `<html>`
(`--w-tint`, `--w-edge`, `--w-glow`, `--w-ink`) and `themeChrome.css` derives `--lelu-chrome-bg`, the text
colour, the borders, the controls, the workspace bar and the dial from it. A theme is still just a world: no
second theme system, no per-window theme code.

**The attribute I stole.** I first published the theme id as `data-lelu-theme` — which your interface
design tokens already own (`DesignTokens.ts` writes `"custom"`, and `InterfaceRuntime` removes it when the
tokens reset). My rules silently stopped matching while the theme still reported itself as active. The fix
was a dedicated `data-lelu-cosmos-theme`: never reuse an attribute another system writes, and if themed CSS
seems to vanish, check that the selector's attribute is still on `<html>`.

**The ink flag.** A world panel marked `ink: 1` means a *light* panel, and `world.css` then flips every
`.lq` to dark text. Your Retro Terminal panel is dark on purpose; marking it ink made the chat text
unreadable (measured `rgb(27,23,18)` on dark green). Dark panels keep the light palette ink.

**The phone dial.** Above one module window the dial portals into the window's header, which is right for a
single sheet. With two or more windows open it was placed in the top window's header and covered it. It now
stays the floating 60 px dial on the bottom-right when more than one window is open, and the compact
workspace bar fits the viewport instead of hanging off both edges.

**Freestyle at 320 px.** Freestyle was never measured small. It holds: the stage fills the window, the
transcript scrolls, the composer stays above the bottom edge. The variant row (Raindrop / Liquid workspace /
Ribbon thread) was 572 px wide inside a 291 px slot and simply clipped — it now scrolls horizontally, so
every variant stays reachable.

If you redo it: measure computed values, not screenshots (`getComputedStyle` on the chrome, the frame and a
message), switch themes with windows already open, and check the `data-*` attribute is still present after
the interface settles.
