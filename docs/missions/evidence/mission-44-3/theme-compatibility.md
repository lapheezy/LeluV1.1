# Theme compatibility — Mission 44.3 surfaces under the Cosmos themes

## One theme authority, and the laboratory did not add a second

The theme in force is a single state: the world engine's active world
(`WorldStore`, key `lelu.worlds.v1`). `src/core/worlds/cosmosTheme.ts` owns it:

* `PRIMARY = "primary-cosmos"` — no active world means the primary Cosmos;
* `setTheme(id)` — reuses a saved world of that family (keeping the owner's
  edits) or composes one, and activates it;
* `currentTheme()` — read by the chrome, every chat variant and the controls.

Theme families include Volcano (`volcano`), Winter (`valley` + `season: winter`),
Retro Terminal (`retro-terminal`), and Primary Cosmos, alongside Celestial,
Hurricane, Underwater, Urban Neon, Doodle, Liquid Prism, Aurora, Street Comic,
Kemet, Quantum, Holo HUD, Sacred Geometry and Digital Rain.

The laboratory added **no theme state**: `GenesisSelfDevelopmentLab.tsx`,
`plugins/labApi.ts`, `lab-scheduler.ts` and `src/core/selfdev/lab/*` contain no
`localStorage`, no colour constants of their own and no `data-theme`. What the
laboratory draws is chrome (`--lelu-theme-*` variables in
`themeChrome.css`), so a theme change propagates to it by construction, and
there is no second design-token authority to drift.

## Multi-window propagation

The theme line's own guarantee — the active theme reaches every window,
including title bars, notifications and the dial (`2c1e6f63`, `73aeca75`,
`0e9de6a1`) — was preserved untouched by this mission. The laboratory panel is
one more window under the same rule: it reads theme variables, it does not paint
its own palette.

## Rendering checks

| Check | Result |
|---|---|
| no independent theme state in laboratory files | grep for `localStorage` / `data-theme` / hex palettes in the lab surface: none |
| one token authority | `themeChrome.css` + `WorldStore`; laboratory uses `var(--lelu-theme-*)` |
| provenance/evidence surfaces readable under a theme | browser validation, see `browser-evidence.md` |
| theme restoration after leaving | `setTheme(PRIMARY)` → `activate(null)`; `cosmos-theme` tests pass |

## What was NOT verified

* Physical iPhone under each theme — **NOT RUN** (no device).
* Every one of the sixteen families — the browser pass covers Primary Cosmos,
  Volcano, Winter and Retro Terminal, the four the brief names; the rest are
  covered only by the `cosmos-theme` unit tests.
