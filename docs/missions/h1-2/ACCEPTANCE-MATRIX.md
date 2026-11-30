# H1.2 — Acceptance Matrix

Every row is classified **VERIFIED / PARTIALLY VERIFIED / NOT VERIFIED / FAILED / BLOCKED**.
"VERIFIED" means it was exercised in a real Chromium session at commit `2b656c36` on this VM and the
observed value is recorded in `evidence/runtime-sessions.json`. It never means "a unit test passed".

Environment: Chromium (Freebuff cloud browser), viewport 1024×768, no GPU, viewport-hosted origin.
No physical device exists in this environment.

---

## 1. Starting authority

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1.1 | Remote H1.1 commit verified | **VERIFIED** | `2b656c36` reachable on `origin/mission/h1-1-persistent-workspace-foundation`; `FETCH_HEAD` == local `HEAD` |
| 1.2 | Exact H1.1 mission branch identified | **VERIFIED** | `git branch -r --contains 2b656c36` returns exactly one branch |
| 1.3 | H1.1 implementation inspected | **VERIFIED** | `src/core/workspace/` (4 modules), `GenesisCore` wiring, both save sites read |
| 1.4 | H1.1 acceptance evidence inspected | **VERIFIED** | `docs/missions/h1-1/ACCEPTANCE-MATRIX.md`, `evidence/*` read; claims compared to code |
| 1.5 | H1.2 branch from verified HEAD | **VERIFIED** | `mission/h1-2-runtime-validation` at `2b656c36` |
| 1.6 | Sibling `h1-2`/`h1-3` branches not disturbed | **VERIFIED** | both are off `83bf4f59`; neither merged, neither pushed over |

## 2. Independent Browser state

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 2.1 | Two Browser windows are not one panel wearing two hats | **VERIFIED** | two module ids `browser` and `browser:second` present in DOM simultaneously |
| 2.2 | Each instance owns a separate tab set | **VERIFIED** | `lelu.browser.tabs.v1` → Wikipedia; `lelu.browser.tabs.second` → arXiv, read in the same page |
| 2.3 | Instance identity survives a cold start | **VERIFIED** | both ids restored from a seeded snapshot, run C (dev) and E (prod) |
| 2.4 | Separate *browser contexts* (storage/cookie/JS isolation) | **FAILED (by design)** | one document, one origin, one `localStorage`. Independent state, **not** an isolation boundary. H1.1 never claimed isolation; this row exists so nobody infers it |
| 2.5 | Cross-origin page content actually renders in a Browser window | **NOT VERIFIED** | external frames are blocked by the sites' own `X-Frame-Options`; the Neko virtual-browser path was not exercised |
| 2.6 | Scroll position per instance | **NOT VERIFIED** | `scrollY` is in the schema and round-trips as data; no scroll was performed in a live window |

## 3. Restoration across reloads

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 3.1 | Snapshot is written by the real app in a real browser | **VERIFIED** | `lelu.persistence.workspace.snapshot.current` present and parsed, schema 1 |
| 3.2 | Previous-copy rotation works at runtime | **VERIFIED** | `…snapshot.previous` present after the first save; run A shows rotation on unload |
| 3.3 | Modules restore on a cold start | **VERIFIED** | ids `chat, browser, browser:second, projects` restored exactly (runs B, F) |
| 3.4 | Restored modules become real windows | **VERIFIED** | 2 `[data-lelu-module-window]` nodes with correct ids and `presentation="inline"` |
| 3.5 | Browser instances and their URLs restore | **VERIFIED** | `primary=…Bioluminescence`, `second=…arXiv/2401.00001` in runs B, E, F |
| 3.6 | Restored URL appears in the live address bar | **NOT VERIFIED** | the address field read "New tab" in both windows; the panel's own tab persistence key was seeded with a guessed shape, so this run cannot distinguish "not restored" from "not seeded correctly" |
| 3.7 | `activePanel` restores | **VERIFIED** | `chat` in, `chat` out |
| 3.8 | Theme restores | **FAILED** | seeded `volcano`, observed `null` in all four cold starts |
| 3.9 | Split View restores | **FAILED** | seeded split `{left,right,ratio:0.42}`, observed `null` |
| 3.10 | Spatial tree restores | **FAILED** | `GenesisCore` never reads `snapshot.spatial` |
| 3.11 | In-flight operations restore after a reload | **FAILED** | seeded `["op-h12-midflight"]`, observed `[]`; the save never writes the field |
| 3.12 | Restoration works in the production bundle | **VERIFIED** | 2 windows restored from `./dist` on a static server (run E) |
| 3.13 | Hard-crash (process kill) recovery | **NOT VERIFIED** | no crash was induced; only reload-with-flush was exercised |
| 3.14 | Corrupt-current → previous fallback | **NOT VERIFIED in a browser** | covered by unit tests and the H1.1 script only |

## 4. Cosmos and Chat Universe continuity

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 4.1 | Conversations referenced by the workspace persist | **VERIFIED** | `conversationRefs` written with real conversation ids; the app's own `MultiChatStore` key `lelu.multichat.workspace.v1` is populated alongside it |
| 4.2 | Conversation *content* survives a reload | **NOT VERIFIED** | the multichat authority was not inspected beyond the key's presence; no message was composed and reloaded |
| 4.3 | Cosmos destination/workspace restores | **PARTIALLY VERIFIED** | `activeDestination`/`activeWorkspace` are written and read; a non-null destination was not exercised |
| 4.4 | Spatial parent/child integrity after restore | **PARTIALLY VERIFIED** | validated and preserved by the store; never applied by the interface (§3.10) |

## 5. Performance measured in a browser

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 5.1 | Real browser timings captured | **VERIFIED** | `DOMContentLoaded` 4845 ms (dev), 4943–5775 ms (prod); FCP 7236 ms; TTFB 180 ms |
| 5.2 | Distinguish browser numbers from Node benchmarks | **VERIFIED** | Node: 200-window restore **0.274 ms**, 41 892 B. Browser: **~5–7 s** to a usable frame. Four orders of magnitude apart; the Node figure is a pure-function cost and is never startup |
| 5.3 | Restoration cost isolated from app boot | **NOT VERIFIED** | restore happens inside React's first render; no instrumentation separates the two |
| 5.4 | Frame rate / GPU behaviour | **BLOCKED** | no hardware GPU in this container |
| 5.5 | Phone performance | **BLOCKED** | no physical device |

## 6. Hardware and infrastructure honesty

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 6.1 | Mobile verification not claimed | **VERIFIED** | no device exists; every mobile row is BLOCKED or absent |
| 6.2 | Limitations documented | **VERIFIED** | `LIMITATIONS.md`, report §6 |
| 6.3 | Simulated tests not presented as browser verification | **VERIFIED** | unit results and browser results are kept in separate tables throughout |

## 7. Restrictions honoured

| # | Restriction | Status | Note |
|---|---|---|---|
| 7.1 | Do not recreate H1.1 modules | **VERIFIED** | no file in `src/core/workspace/` modified |
| 7.2 | Do not overwrite H1.1 evidence | **VERIFIED** | `docs/missions/h1-1/` unchanged (diff is empty for that tree) |
| 7.3 | Do not merge unrelated branches | **VERIFIED** | sibling `h1-2`/`h1-3` lines untouched; this branch is a linear child of `2b656c36` |
| 7.4 | No competing persistence authority | **VERIFIED** | the browser test reads and writes through the app's existing keys only |
| 7.5 | Preserve unrelated branch work | **VERIFIED** | no force-push, no reset, no branch deletion |

---

## 8. Regression checks

| # | Check | Status | Result |
|---|---|---|---|
| 8.1 | `tsc -b --force` | **VERIFIED** | exit 0 |
| 8.2 | `oxlint` | **VERIFIED** | 272 warnings / 3 errors — identical to the H1.1 baseline |
| 8.3 | `vite build` | **VERIFIED** | exit 0, `✓ built in 4.21s` |
| 8.4 | H1.1 focused suites | **VERIFIED** | 45/45 pass |
| 8.5 | `npm test` (full) | **PARTIALLY VERIFIED** | 3701 pass / 1 fail / 33 skipped. The failure is `tests/outfit-switching.test.ts`, which is green 3/3 in isolation and was green once at this same commit; red twice, green once at `2b656c36` with no source change on this branch. Flaky and order-dependent, not a regression. Left failing and reported rather than skipped |

## Tally

| Status | Count |
|---|---|
| VERIFIED | 31 |
| PARTIALLY VERIFIED | 3 |
| NOT VERIFIED | 8 |
| FAILED | 5 |
| BLOCKED | 2 |

**The five FAILED rows are one root cause**, not five: both save sites in `GenesisCore` omit `split`,
`spatial` and `pendingOperations`, and supply `theme` from `activeWorld()?.id`, while the restore
initialiser never reads any of the four. The store, the schema and the validator are all correct; the
interface is not connected to them. Details in `RUNTIME-REPORT.md` §4.3.
