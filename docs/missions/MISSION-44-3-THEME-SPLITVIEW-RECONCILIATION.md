# Mission 44.3 — Synchronisation with the Cosmos theme and Split View line

**Status:** reconciled, verified, pushed. Not merged, not deployed.
**Date:** 2026-11-29
**Branch:** `mission/44-3-operational-reliability`
**Merge commits:** `217251e6c7fc2ab3a63a0285ae7078c85bb46e3e` (theme line), `4cb15095` (theme line's later commits)
**Final HEAD:** the branch tip at delivery (verified by `git ls-remote` in §11; this record is one of its commits)

---

## 1. Branch and commit reconciliation

Read from `git ls-remote --heads origin` after a full fetch, before anything was
changed. The historical references in the brief were all still true.

| Role | Branch | HEAD before | HEAD after |
|---|---|---|---|
| Mission under reconciliation | `mission/44-3-operational-reliability` | `adaa97a3` | two merges + this record (tip in §11) |
| Active theme + Split View line | `claude/wp21-multi-theme-graphics-engine` | `808b41b8` | `52dc037a` (it moved; not pushed to by us) |
| Shared integration branch | `integration/m16-3-wp05-reconciliation` | `85000c80` | `85000c80` (untouched) |
| Canonical | `freebuff/08af6cc9ef212913e6b7209b` | `543da7c8` | `543da7c8` (untouched) |
| `main` | `main` | `f354012a` | `f354012a` (untouched) |

Mission 44.3's three commits are intact and are ancestors of the merge:

* `21421e9a` — checkpoint of 95 accumulated paths (laboratory API/engine, self-development loop, scheduler, spatial work, evidence);
* `db9901b2` — renderer fix and provenance integration (17 paths);
* `adaa97a3` — report and evidence path updates (1 path).

No commit was reset, rebased, amended or force-pushed. The branch had no
uncommitted changes; the only untracked file was `pw-probe.mjs`, a probe from an
earlier mission, which remains untracked and uncommitted.

**The theme line moved during the mission.** It was `808b41b8` when the work
started and `52dc037a` when the branch was pushed: four commits (`c87d2f0f`,
`5d293547`, `b7b23253`, `52dc037a`) adding an acceptance freeze note, audit
screenshots and a correction, changing 12 files with no source change. They were
merged (`4cb15095`) rather than left behind, because "compatible with the current
foundation" means the current one. The focused suite and `tsc -b` were re-run
after that merge with identical results (194 / 192 / 2, tsc exit 0).

## 2. Ancestry and integration strategy

```
                    543da7c8  (both lines start here)
                       │
        ┌──────────────┴───────────────┐
        │                              │
  claude/wp21-…                  mission/44-3-…
  556 commits                    3 commits
  → 808b41b8                     → adaa97a3
        │                              │
        └────────── 217251e6 ──────────┘
               (merge, --no-ff)
```

* merge base: `543da7c8`;
* divergence: `3` commits on the mission side, `556` on the theme side;
* `integration/m16-3-wp05-reconciliation` (`85000c80`) is an ancestor of the theme line, so its commit arrives through the merge;
* the theme line contains every related line: Infinite Cosmos layouts (`098df2ae`), WP20 Chat Universe (`a0a7251e`), Mission 44.9 (`38517ccb`), Chat Universe evolution (`5a02ef8a`), Retro Terminal (`851cf707`), multi-window Split (`2556a3f8`…`2c1e6f63`), theme propagation (`73aeca75`, `2c1e6f63`).

**Strategy:** one `--no-ff` merge of the theme line into the mission branch,
conflicts resolved by hand. The theme line is the development foundation, so it
owns every surface it had already replaced; Mission 44.3 owns what does not
exist there (the laboratory) and every additive change is kept from both sides.
Nothing was copied wholesale over either branch.

## 3. Files changed during reconciliation

| Measure | Count |
|---|---|
| Paths changed by the merge against 44.3's HEAD | 8,040 |
| Added | 7,729 |
| Modified | 309 |
| Deleted | 0 |
| Paths Mission 44.3 had changed against `543da7c8` | 106 |
| Of those, also touched by the theme line (potential conflicts) | 21 |
| Textual conflicts resolved by hand | 12 |

The 106 Mission 44.3 paths are all present in the result; nothing of 44.3's was
deleted by the merge.

Conflicts and how each was resolved:

| File | Resolution |
|---|---|
| `src/app/scene/genesis/SceneRenderManager.ts` | **both** — 44.3's `paintsContinuousFrames` kept beside the theme line's `capabilitySignature` / `RenderReason` / `profileReason` / overrides |
| `src/app/scene/genesis/avatar/LeluCharacter3D.tsx` | **both** — theme line's cadence (`mode === "full" ? …`) and covered-cosmos behaviour, with 44.3's profile guard added |
| `src/app/scene/genesis/GenesisV2Scene3D.tsx` (auto-merged, then corrected) | v2 follows v1's rule: capability blanks, measurement keeps a still frame (see §6) |
| `src/providers/LeluSystemPrompt.ts` | **both** — 44.3's Evidence block, then the theme line's `LELU_SYSTEM_PROMPT` / `leluSystemPrompt` exports |
| `src/core/tools/ToolDispatcher.ts` | **both** — theme line's executor list plus `LAB_EXECUTORS` |
| `src/core/selfdev/ImprovementQueue.ts` | **both** — 44.3's lifecycle fields plus the theme line's origin / owner-decision fields |
| `src/app/scene/genesis/GenesisSelfDevPanel.tsx` | **both** — tabs `laboratory` and `development`, both render branches |
| `tests/render-manager.test.ts` | **both** — 44.3's profile test and the theme line's measured-light test |
| `tests/self-awareness.test.ts` | **both files** — 44.3's lifecycle tests stay; the theme line's unrelated suite becomes `tests/self-change-awareness.test.ts` |
| `plugins/engineerApi.ts` | **theme line** — its metacharacter-free `inspect` command (44.3's copy could not run under `commandSafety`) |
| `src/app/scene/spatial/SpatialNavigator.tsx` | **theme line** — the radial dial replaced the orbit markup |
| `src/app/scene/genesis/home/spatialNav.css` | **theme line** — same reason |
| `src/core/perception/FeatureUnderstanding.ts` | **theme line** — `numericMeasurement()` treats an absent count as zero, as the previous comparison did |

`tests/spatial-orbit.test.ts` was then updated by hand: two of its assertions
pinned the old navigator's source text. They now assert the dial's own
guarantees (one dial, grouped destinations, the Core anchor, no tab strip, a
floating shell that passes the pointer through between controls, a 44 px phone
target). The geometry tests were left untouched. Nothing was skipped and no
assertion was loosened to hide a failure.

## 4. Architecture ownership matrix

| Concern | Authority after the merge | Second authority? |
|---|---|---|
| Theme in force | `WorldStore` active world via `cosmosTheme.ts` (`setTheme`, `currentTheme`) | no — laboratory adds none |
| Theme tokens | `themeChrome.css` (`--lelu-theme-*`, `--w-edge`) | no |
| Render profile (device capability + measurement) | `SceneRenderManager` | no |
| Frame cadence / occlusion / hidden page | `SceneRenderBudget` + `SceneFrameGovernor` | no — v1 and v2 derive from it |
| Avatar frame rate | `FrameCap` in `LeluCharacter3D` | no |
| Window composition (Split, Tile, Stack, Focus, Full) | `arrangeWorkspace` + `moduleLayout` + `WorkspaceStewardStore` | no |
| Navigation | `SpatialNavigator` (radial dial) + `RadialMenu` | no |
| Laboratory (git, scheduler, experiments) | `plugins/labApi.ts`, `labEngine.ts`, `src/core/selfdev/lab/*` | no — one scheduler lock, one journal |
| Provenance | `PROVENANCE` / `withProvenance`, Evidence prompt rule, `LAB_RECORD` router guard | no new writer added |

## 5. Theme integration compatibility

* The laboratory reads theme variables and defines no palette, no `data-theme`
  and no storage key of its own — there is one design-token authority and no
  second state to drift.
* In the running app, switching the active theme moved the chrome tokens and
  every window's frame with it: Volcano `#ff7a2a`, Winter `#f8fafc`, Retro
  Terminal `#22c55e`, and Primary Cosmos restored to the default (no override
  variable). The two Split panes and the Self-Development panel stayed mounted
  through all four switches.
* The Laboratory and Development tabs coexist in the panel (screenshot 3), which
  is the visual proof that the tab-set conflict kept both sides.

## 6. Renderer and resource lifecycle

`docs/missions/evidence/mission-44-3/renderer-lifecycle.md` has the detail. The
short version:

* 44.3's predicate — a `light` profile has no continuous WebGL — survives in
  `paintsContinuousFrames()` and guards the avatar and both worlds.
* The theme line's newer rule — measured-slow is not incapable — survives too:
  a measured-light world is drawn on demand, only where the budget would let it
  paint at all.
* The merge found v2 had drifted from v1 (v2 would have gone `never` on a
  measured-slow device). It was brought back to v1's expression and the test
  now asserts both halves.
* Occlusion, page-hide, context loss and covered-scene preparation are all still
  owned by one budget and one manager.

## 7. Provenance and laboratory validation

* `PROVENANCE` / `withProvenance`, the Evidence system-prompt rule and the
  `LAB_RECORD` router guard are all present and their tests pass
  (`lab-chat-tools`, `spatial-chat`, `provenance`-related suites in the full run).
* In the browser the laboratory mounted (`data-lab="root"`) inside a Split pane
  and reported real state: `github reachable · lapheezy/LeluV1.1 ·
  mission/44-3-operational-reliability @ adaa97a · 104 branches · 88 remote
  heads`.
* Where the runtime cannot execute, it says so instead of simulating:
  `STATIC-ONLY · /api/engineer/status responded 503 — the engineering runtime
  is disabled on this deployment: LELU_ENGINEER_TOKEN is not set`.
* Approval gates are untouched: the laboratory still declares L0–L4 and L3/L4
  require approval; no new bypass was added, and the scheduler test
  "the scheduler cannot publish anything" passes.

## 8. Tests, with the correct baseline

**Focused set (21 files covering renderer, themes, windows/Split, laboratory,
layout, workspace persistence):**

| Run | Tests | Pass | Fail | Notes |
|---|---|---|---|---|
| Merged tree | 194 | 192 | 2 | both `GenesisInterface` tests |
| `808b41b8` (theme line alone) | 130 (15 files exist there) | 128 | 2 | the same two |

**Full suite (`npm test`, concurrency 1):**

| Run | Tests | Pass | Fail | Skipped | Time |
|---|---|---|---|---|---|
| Merged tree | 3,654 | 3,611 | 10 | 33 | 611.8 s |
| `808b41b8` (8 files containing the failures) | 80 | 70 | 10 | 0 | — |

All ten failures reproduce identically on the theme line without the merge:
`GenesisInterface` (×2), `V2's committed evidence matches the source`,
`each chat window owns one expandable control tab`,
`no workflow hands a provider credential to a build`,
`she changes on her own by occasion`, `skipping is a remembered, first-class
answer`, `the Universe composer passes documents`,
`the coat and catsuit handbags are their own nodes`,
`the three sources are ordered per component`.
**Zero new failures.**

Also: `npx tsc -b --force` exit 0; `npm run build` exit 0 (`vite` 5.78 s).

Tests **not** executed: the autonomy end-to-end suite (excluded by the project's
own `npm test` script), and no test was run against a physical device.

## 9. Browser and device evidence

Cloud browser (Chromium) against the real dev server on port 3001, desktop
viewport 1440×900.

| Evidence | What it shows |
|---|---|
| `evidence/mission-44-3/sync-02-volcano-split.png` | Volcano theme applied to chrome and title bar after the merge; chat window above, Self-Development window below |
| `evidence/mission-44-3/sync-03-retro-terminal-lab-split.png` | Retro Terminal green on every frame; the panel's tabs include **Laboratory** and **Development**; the laboratory mounted below |
| measurements | Split mode active with two panes: chat at x=96 w=625, evolution at x=731 w=695, same y/h, no overlap |

Honest limits of this pass: the theme was switched by calling the app's own
`setTheme()` inside the loaded page (the picker sits behind the chat "+" sheet
and the sign-in card overlaps it in this environment), not by clicking the
picker; the sign-in card was hidden for the screenshots because this deployment
has an invalid Supabase key — that is an environment fact, not a code change.

**NOT RUN:** physical iPhone Split and per-theme iPhone rendering; two
independent browser profiles side by side; multi-monitor.

## 10. Changed-file inventory

`evidence/mission-44-3/changed-files.txt` lists the 8,040 paths. The files this
mission changed by hand, beyond taking one side:

* `src/app/scene/genesis/SceneRenderManager.ts`, `GenesisV2Scene3D.tsx`, `avatar/LeluCharacter3D.tsx` — renderer reconciliation;
* `src/core/tools/ToolDispatcher.ts`, `src/core/selfdev/ImprovementQueue.ts`, `GenesisSelfDevPanel.tsx`, `LeluSystemPrompt.ts` — both-sides merges;
* `tests/render-manager.test.ts`, `tests/spatial-orbit.test.ts` — assertions restated against the merged code;
* `tests/self-change-awareness.test.ts` — the theme line's suite kept as its own file.

## 11. Final remote branch and HEAD

`mission/44-3-operational-reliability` tip verified equal locally and on the
remote with `git ls-remote` at delivery; the command and its output are in the
mission reply. The record's own commit is the parent of that tip. The theme line's own HEAD is `52dc037a`, untouched by this
mission and merged into the branch; the shared integration branch
(`85000c80`) and the canonical branch (`543da7c8`) are unchanged. No deployment,
no production change.

## 12. Remaining blockers, risks and rollback

**Blockers / limits**

* Physical iPhone and multi-Browser-instance multi-window: NOT RUN.
* The engineering runtime (`LELU_ENGINEER_TOKEN`) is not configured on this
  host, so the laboratory showed its static-only state; execution paths were
  verified by tests, not in the browser.
* `src/app/scene/spatial/orbitLayout.ts` is now used by tests only — the live
  navigator is the dial. It was kept rather than deleted; it is dead weight that
  a later mission should either use or remove.
* Nine pre-existing failures on the theme line are inherited unchanged.

**Risks**

* The theme line will keep moving; this merge is a snapshot of `808b41b8`, and
  further theme commits will need another reconciliation.
* Any future surface that paints the world must route through
  `SceneRenderBudget` and the profile; a second frameloop authority is the
  failure mode this merge consolidated.

**Rollback**

```
git checkout mission/44-3-operational-reliability
git revert -m 1 4cb15095      # drops the theme line's later doc commits
git revert -m 1 217251e6      # restores the tree of adaa97a3, keeps history
git push origin mission/44-3-operational-reliability
```

Nothing outside this branch was changed, so no other branch needs rollback.
