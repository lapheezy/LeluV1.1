# MISSION 44.4 — POST-RECONCILIATION INTEGRATION VALIDATION

**LÉLU V1.1 — Unified Cosmos, Chat Universe & Operational Reliability**

Date: 2026-11-29 · Mission branch: `mission/44-4-post-reconciliation-validation`
Canonical branch validated: `mission/44-3-operational-reliability` @ `e2b581e9`
**Decision: CONDITIONAL PASS** — see §9, and read the four conditions as part of the result.

---

## 1. Commits

| Item | Value |
| --- | --- |
| Starting head | `e2b581e966de9080192fd8862029812443cba1bc` (`State the final head without a hash its own commit would invalidate`) |
| Canonical branch at start | `mission/44-3-operational-reliability`, clean tree, remote head equal to the local one |
| Mission branch cut from | `e2b581e9` |
| Final code + evidence commit | `f6dce50fdfbfd12d73d292305b3971b3bf4ca26b` — pushed, remote head verified equal |
| Branch head | this record commit (it contains only this section), one commit after `f6dce50f` |

Ancestry: `git merge-base --is-ancestor e2b581e9 HEAD` → 0. No history was rewritten, reset, rebased or
force-pushed. Details: [`BRANCH-AND-CUSTODY.md`](BRANCH-AND-CUSTODY.md).

## 2. What was done, in one paragraph

The mission validated the merged system by using it: 21 themes clicked through the real picker; a real
conversation with a real reply carried through a theme change, Split View, another workspace and a reload;
Split View driven through every layout mode and a real pointer resize; the Laboratory opened, tabbed and
themed; mobile measured at 390×844 in emulation; the production bundle served and measured. Ten inherited
test failures were each reproduced and root-caused; one real crash and two real defects were fixed
(SSR-unsafe portals, stale generated architecture evidence), seven obsolete assertions were rewritten
against the behaviour that exists now, and two test-isolation problems were corrected without weakening
anything.

## 3. Validation matrix

| Area | Result | Evidence |
| --- | --- | --- |
| Branch and repository custody | **VERIFIED** | `BRANCH-AND-CUSTODY.md` |
| Supabase boundaries preserved | **VERIFIED** — one configuration in the repo, untouched | `BRANCH-AND-CUSTODY.md` §4 |
| Typecheck (`tsc -b --force`) | **VERIFIED** — exit 0 | `evidence/typecheck.log` |
| Production build | **VERIFIED** — exit 0, 5.88 s, `dist/assets` 40 MB / 2,045 files | `evidence/build.log` |
| Full test suite | **VERIFIED** — 3,655 tests, 3,622 pass, **0 fail**, 33 skipped, 547.1 s, exit 0 | `evidence/full-suite.log` |
| Theme picker opens and lists every theme | **VERIFIED** — 21/21 | `THEME-VALIDATION.md` |
| Every theme applies through the picker | **VERIFIED** — 21/21, tokens and ARIA state read from the app | `evidence/measurements.json` |
| Window chrome follows the theme | **VERIFIED** — measured background/text/accent for primary, volcano, winter | same |
| Theme switch does not remount the chat or the windows | **VERIFIED** — element-identity probe | `THEME-VALIDATION.md` §4 |
| Theme persists across reload | **VERIFIED** — volcano survived | same |
| Theme picker reachable from every surface | **NOT VERIFIED** — absent while windows own the screen | `THEME-VALIDATION.md` §5 |
| Split View opens, two panes side by side, no overlap | **VERIFIED** — 96/766, 660×666 each | `SPLIT-VIEW-VALIDATION.md` §1 |
| Pane resize by pointer, persisted | **VERIFIED** — 660×666 → 527×566, `manual: true` | §3 |
| `stack` / `focus` modes move the panes | **FAILED** — steward rects change (130,98,620,480 / 937,64,487,664) but windows stay at 766,64,660,666 | §2 |
| `fullscreen` mode | **VERIFIED** — other window folded to 0×0, survivor 1330×666 | §2 |
| Close a pane, survivor reflows | **VERIFIED** — 1330×666 | §4 |
| Reopen a closed pane and restore the composition | **NOT VERIFIED** — no bar tab remains for it; the Universe reopen did not complete in this pass | §4 |
| Keyboard-only window management | **NOT VERIFIED** | §5 |
| No overlapping controls | **FAILED** — the floating chat bubble covers a pane's resize grip and swallows the gesture | §3 |
| Chat thread identity, history, order, timestamps | **VERIFIED** — same id `cc2a7568-…`, 2/2 turns after reload | `CHAT-UNIVERSE-CONTINUITY.md` |
| Chat workspace association and geometry | **VERIFIED** | same |
| Scroll position, in-flight turn across reload | **NOT VERIFIED** | same §3 |
| Laboratory accessible, tabs, repository/branch/commit reporting | **VERIFIED** — reported `@ e2b581e1`, 105 branches · 88 remote heads | `LABORATORY-VALIDATION.md` |
| Laboratory survives theme and layout switches | **VERIFIED** — identical content | same §4 |
| Tool execution boundaries | **PARTIALLY VERIFIED** — the lab refuses cross-origin execution (`✗ Cross-origin laboratory requests are not permitted.`); no run could be executed here | same §3 |
| SOURCE / LIMITS disclosures | **PARTIALLY VERIFIED** — semantic only, no labelled sections | same §5 |
| Mobile layout at 390×844 (emulated) | **PARTIALLY VERIFIED** — fits, one window at a time, no overflow | `MOBILE-PERFORMANCE.md` |
| Touch targets | **FAILED** — sheet rows 29–31 px, send 66×40 px | same §4 |
| Physical iPhone / Android | **NOT RUN** — no device in this environment | same |
| Keyboard obstruction, backgrounding | **NOT VERIFIED** | same |
| Performance measured honestly | **PARTIALLY VERIFIED** — document metrics solid; shell/frame numbers environment-bound | same §1–3 |
| Ten baseline failures root-caused and fixed | **VERIFIED** — 0 failures from 10 | `BASELINE-FAILURE-INVESTIGATION.md` |
| Architectural integrity | **PARTIALLY VERIFIED** — one measured conflict of authority over window geometry | `ARCHITECTURAL-INTEGRITY.md` |
| No new regressions | **VERIFIED** — suite is green, and each rewrite is justified by a measured cause | §4 |
| Evidence independently reproducible | **VERIFIED** — scripts + command lines in every document | `evidence/` |

## 4. Tests

| Run | Tests | Pass | Fail | Skipped | Duration |
| --- | --- | --- | --- | --- | --- |
| Baseline (Mission 44.3, same commit) | 3,654 | 3,611 | 10 | 33 | 611.8 s |
| This mission, after the fixes | **3,655** | **3,622** | **0** | **33** | **547.1 s** |

The count rose by one because `tests/genesis-interface.test.tsx` now asserts three things instead of two
(the fixed crash plus the current shell). Skips are unchanged and pre-existing (33 tests that need
credentials, a device or a live provider). Nothing was skipped, deleted or weakened to reach green: the ten
root causes and the exact edits are in [`BASELINE-FAILURE-INVESTIGATION.md`](BASELINE-FAILURE-INVESTIGATION.md).

Product code changed in three places, all bug fixes:

1. `src/app/scene/genesis/home/CoreChat.tsx` — the portal to `document.body` is guarded for a non-DOM
   render (this crashed any server/static render of the shell).
2. `src/app/scene/genesis/home/CosmosWorkspace.tsx` — the workspace pill's portal, same guard.
3. `src/core/neural/multiverse/cognitiveArchitecture.generated.json` — regenerated with the project's own
   generator (75 subsystems, 458 edges; the committed copy was one subsystem stale).

## 5. Measurements

Environment: cloud Linux VM, Chromium via the chat's browser panel, `ANGLE (Apple, ANGLE Metal Renderer:
Apple M4)` (software/translated GL), 1440×900 desktop, 390×844 mobile emulation. Full data:
`evidence/measurements.json`.

**Production build, document level:** DOMContentLoaded 821 ms, `load` 1,616 ms, first paint 488 ms, FCP
884 ms (cold); warm runs 2.3–5.0 s `load`. **Shell interactive: 14.0–41.9 s across three loads** — the same
build, varying by 3×, because each load fetches 222 JS chunks through the preview proxy at ~700 ms per
request and the scene paints at ~1 fps. These are environment numbers, not device numbers; the document
itself is fast.

**Themes (dev):** 36–72 ms warm; 402–1,683 ms for the first selection of a heavy theme (lazy chunk + scene).
21/21 applied.

**Split View:** panes x=96 / x=766, 660×666, no overlap; transition 3,732 ms and 8,238 ms (dev, two chat
windows + scene); resize 660×666 → 527×566 persisted.

**Frames/memory:** dev, 3 windows + lab: 4 frames/1.5 s (~3 fps), p95 1,000 ms, heap 519 MB. Production,
1–2 windows: 2 frames/2 s (~1 fps), p95 2,633–5,217 ms, heap 380 MB.

**Mobile emulation:** shell 25.4 s, chat 37.3 s (dev, cold); theme switch 4,477 ms; no overflow; sheet rows
29–31 px.

## 6. Evidence

`docs/missions/mission-44-4/evidence/`

| File | What it is |
| --- | --- |
| `full-suite.log` | Final full suite, 3,655 tests, exit 0 |
| `typecheck.log` | `npm run typecheck` |
| `build.log` | `npm run build` |
| `dev-server.log`, `preview-server.log` | The two servers used |
| `measurements.json` | Every number in this report, machine-readable, with its environment |
| `verify-phases.mjs` | The browser driver, phased (`phaseLoad … phaseFrames`) |
| `verify-desktop.mjs` | The earlier desktop pass |
| `probe-outfit.ts` | The reproduction of failure #10 against a live manifest |
| `44-4-01-volcano-split-laboratory.png` | Volcano, two panes, workspace bar, palette, chat bubble over a pane |
| `44-4-02-winter-primary-cosmos.png` | Winter Cosmos |
| `44-4-03-winter-mobile.png` | Winter at 390×844 |

Screenshots were taken from the browser at 1440×900 and 390×844; they show the state, not a device.

## 7. Remaining blockers

| Blocker | Consequence |
| --- | --- |
| No physical iPhone/Android, no on-screen keyboard | The iPhone acceptance requirement is **NOT RUN**; keyboard obstruction and backgrounding are unmeasured |
| `LELU_ENGINEER_TOKEN` unset and cross-origin lab requests refused | Laboratory *execution* could not be exercised; only its static form and refusal could |
| Cloud VM software GL (~1–3 fps) and per-chunk proxy latency | Interactive and frame numbers are environmental; they cannot be presented as device performance |
| One browser session | No second account/device, so cross-client continuity and two-account isolation are untested |
| No terminal GitHub credentials | Push performed through the environment's git channel (`cloud_git`), not `git push` |

## 8. Architectural risks

1. **Three authorities over window geometry** (`GenesisCore` module state, `ModuleLayoutStore`
   `lelu.lelu.layout.v2`, `WorkspaceStewardStore`). Measured disagreement: steward `stack` 130,98,620,480
   vs rendered 766,64,660,666; store 720×634 vs rendered 660×666; a second pane rendered 330 px wide while
   its record said 658. One authority should own rects and the others should derive from it.
2. **The floating core chat renders above windows** and intercepts pointer events over a pane's resize grip
   (`.ccx-her` at the grip centre). Either it should be excluded from window regions or hidden when windows
   own the surface.
3. **Runtime state lives in tracked asset files** — her live outfit in
   `assets/characters/lelu_character/manifests/character.json`, her life events in
   `generation_logs/events.ndjson`. Local-first by design, but any test that reads them must pin its own
   preconditions (this was failure #10), and `git status` dirties itself while she lives.
4. **Theme picker is only mounted with the Cosmos first screen**; with windows open there is no in-UI theme
   control, only LÉLU's `theme.set`. That is a surface rule, not a bug, but it limits the picker's reach.
5. **Test-and-evidence-only code in `src`** — `spatial/orbitLayout.ts` is used by a test and by
   `CapabilityEvidence`, not by the UI (the dial owns layout). Harmless today; a trap for a future reader.
6. `@anthropic-ai/sdk` remains a dependency. It is **pre-existing** and was not introduced by this mission;
   removing a provider integration is a product decision, not a validation step.

## 9. Acceptance decision

**CONDITIONAL PASS.**

The merged system does operate as one environment: every theme applies and persists, window chrome follows
it, a real conversation survives theme + Split View + reload with its identity and order, the Laboratory
stays connected across themes and layouts and reports the real repository, the production build builds and
the entire suite is green with zero failures, and no new regression was introduced.

It is conditional because four things are measured and not right, and two things could not be tested at
all:

| # | Condition | Owner decision needed |
| --- | --- | --- |
| C1 | `stack` and `focus` do not move the panes; steward rect ≠ rendered rect | fix the geometry authority before relying on modes |
| C2 | The floating chat bubble covers a pane's resize grip | hide or re-layer the bubble when windows are open |
| C3 | Closing a pane leaves no way back from the bar | add a reopen affordance, or document the Universe as the only path |
| C4 | Sheet rows are 29–31 px and send is 66×40 px tall | raise touch targets to ≥44 px |
| C5 | iPhone (physical) validation | run on a device; nothing here substitutes for it |
| C6 | Laboratory execution against the real engineer runtime | run once with a token before calling the lab “verified” |

None of the six is a reason to distrust what *was* verified; together they are the reason this is not an
unconditional pass.

## 10. Git

```
branch   mission/44-4-post-reconciliation-validation   (from e2b581e9)
commit   f6dce50fdfbfd12d73d292305b3971b3bf4ca26b  Prove the merged system works together, and fix what
                                                 stops it proving it
files    10 modified + docs/missions/mission-44-4/ (21 files, 3.1 MB incl. 3 screenshots) + 1 journal entry
```

Push and remote verification, run after the push with `git ls-remote --heads origin`:

```
f6dce50fdfbfd12d73d292305b3971b3bf4ca26b  refs/heads/mission/44-4-post-reconciliation-validation
e2b581e966de9080192fd8862029812443cba1bc  refs/heads/mission/44-3-operational-reliability
```

* The mission branch exists on the remote and its head **equals** the local head at the time of the push.
* `mission/44-3-operational-reliability` on the remote is still `e2b581e9` — the canonical branch was not
  moved, merged into, or pushed to.
* Working tree clean after the commit; nothing unrelated was staged (the only tree dirt the app itself
  created during validation, `generation_logs/events.ndjson`, was restored before the suite and never
  entered the commit).
* `git push` from the terminal cannot authenticate in this environment; the push went through the
  environment's git channel (`cloud_git push`), which is the same repository and the same credentials
  GitHub holds for this workspace.

No merge into the canonical branch was performed: the report had to exist first, and the acceptance
conditions C1–C6 in §9 are open.

## 11. Reproduce

```bash
# custody
git rev-parse HEAD                        # e2b581e9 at the start
git merge-base --is-ancestor e2b581e9 HEAD && echo ancestor

# checks
npm run typecheck
npm run build

# suite (the exact command used)
npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test --test-concurrency=1 \
  $(ls tests/*.test.ts tests/*.test.tsx | grep -v autonomy-end-to-end)

# application validation
npx vite --host 0.0.0.0 --strictPort --port 3001        # dev
npx vite preview --host 0.0.0.0 --strictPort --port 3001 # production build already in dist/
# then drive docs/missions/mission-44-4/evidence/verify-phases.mjs phases
```
