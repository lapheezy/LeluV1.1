# Browser evidence — merged tree in the running app

* Dev server: `npx vite --host 0.0.0.0 --strictPort --port 3001`, HTTP 200,
  log `dev-server-sync.log`.
* Browser: Freebuff cloud browser (Chromium), page
  `https://pv-08af6cc9ef21-agent37-d7b6d97a-d4c0-4a53-8b17-fe2b020d959b.freebuff.site/`.
* Build under test: `adaa97a+dirty · mission/44-3-operational-reliability ·
  development · built 2026-11-29 00:30Z` (the merge commit's tree, before commit).
* Viewport for the Split measurement: 1440×900. Screenshots were taken at the
  browser panel's own viewport (654×1024), which is why they show the phone
  composition of the same session.

## What was observed

| Observation | Value |
|---|---|
| Layout mode chosen | `split` (`[data-lelu-layout][data-on="true"]` = `split`) |
| Pane 1 (chat) | x=96, y=64, w=625, h=666 |
| Pane 2 (Self-Development) | x=731, y=64, w=695, h=666 |
| Overlap | none — 10 px gutter between 721 and 731 |
| Laboratory mounted | `data-lab="root"` |
| Laboratory reports | `github reachable · lapheezy/LeluV1.1 · mission/44-3-operational-reliability @ adaa97a · 104 branches · 88 remote heads` |
| Laboratory unavailable state (engineering runtime) | `STATIC-ONLY · /api/engineer/status responded 503 · LELU_ENGINEER_TOKEN is not set` |

## Theme switches, measured in the page

`setTheme()` from `src/core/worlds/cosmosTheme.ts`, the app's own module, with
`--w-edge` sampled from the document after each switch:

| Theme | `currentTheme()` | `--w-edge` |
|---|---|---|
| Primary Cosmos | `primary-cosmos` | *(empty — no override)* |
| Volcano | `volcano` | `#ff7a2a` |
| Winter | `winter` | `#f8fafc` |
| Retro Terminal | `retro-terminal` | `#22c55e` |

`--lelu-theme-edge` followed as `color-mix(in srgb, <edge> 55%, transparent)` in
each case, i.e. the chrome variable every workshop surface reads.

The two Split panes and the laboratory stayed mounted across all four switches.

## Screenshots

* `sync-02-volcano-split.png` — Volcano chrome; chat pane and Self-Development
  pane stacked (phone-width composition of the same split session).
* `sync-03-retro-terminal-lab-split.png` — Retro Terminal chrome; the panel's
  tabs show **Overview · Laboratory · Development · Architecture ·
  Capabilities**, with the laboratory content below.
* `sync-01-split-command-palette.png` — the sign-in card that this deployment
  shows (invalid Supabase key) and the workspace bar behind it; kept to document
  why the card is hidden in the other two shots.

## Not run

* Physical iPhone (theme rendering, Split, drag divider) — **NOT RUN**.
* Two independent browser instances side by side — **NOT RUN**.
* The theme picker's click path — the theme was applied through `setTheme()` in
  the page; the picker itself was not exercised.
