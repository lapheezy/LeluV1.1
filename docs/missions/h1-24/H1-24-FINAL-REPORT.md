# H1-24 — LÉLU independently repairs chat restoration

**Verdict: FAIL.** The defect is reproduced and localised to a single state
transition; LÉLU did not land a repair in seven runs, and the code is unchanged from
the starting commit.

---

## 1. Baseline

| item | value |
| --- | --- |
| branch | `mission/h1-23-chat-reliability` |
| HEAD | `9a3b3b80419a1cdffa8bfffdd96fc283db32a628` |
| reported starting commit | `9a3b3b80419a1cdffa8bfffdd96fc283db32a628` — identical, and it is HEAD |
| remote | `origin/mission/h1-23-chat-reliability` = `9a3b3b80…` (local = remote) |
| worktree | 0 modified tracked files; only untracked `.mission/` and `tmp/` |
| dev server | `npx vite --host 0.0.0.0 --strictPort --port 3000`, `HTTP 200` |

Nothing was reset, merged, cherry-picked, pushed or deployed during this mission.

## 2. Reproduction — copied from the running app

Viewport 1024×768, `https://pv-c8145ecbf7a2-agent37-b4dc3fd7-079b-444b-b959-750aa733fcff.freebuff.site`.

![Launch — composer present](evidence/01-launch.png)

Composer present: `[data-core-chat]` exists, `textarea` count 1.

![Minimized — composer still usable](evidence/02-minimized.png)

After `Minimize Genesis`: unchanged, `textarea` count 1, `Expand Genesis` appears.

![Expanded — composer gone](evidence/03-expanded-broken.png)

After `Expand Genesis`: `[data-core-chat]` null, `textarea` count **0**,
`[data-cosmos-home]` null, `[data-panel="chat"]` **exists**,
`document.body.dataset.leluImmersive` = `"true"`.

Repeated after the runner restarted the dev server, so this is the current build and
not a stale tab:

![Launch again](evidence/04-launch-after-runs.png)

![Minimized again](evidence/05-minimized-after-runs.png)

![Expanded again — still no composer](evidence/06-expanded-after-runs.png)

## 3. Root cause (traced, and it contradicts the H1.23 report)

The H1.23 report blamed `resolveSurface` / `chatOwnsScreen` / `workspaceOwnsScreen`.
That is wrong at this size, and the numbers show it:

- `chatFillsScreen(workspace)` is `width <= 720 || height <= 520`
  (`src/app/scene/genesis/chat/chatLayout.ts:18`). At 1024×768 it is **false**, so
  `compact` is false, so `chatOwnsScreen` and `workspaceOwnsScreen` are **both false**.
- `CoreChat` (`src/app/scene/genesis/GenesisInterface.tsx:943`) mounts only when
  `homeStore.immersive && state.activePanel === "none" && …`. `CosmosHome` (`showHome`,
  line 798) needs the same with `!immersive`.
- `GenesisCore.minimize()` sets `activePanel:"none"`, `minimized:true`, `modules:{}`.
- `GenesisCore.expand()` sets `minimized:false` **and `activePanel:"chat"`**
  (`src/app/scene/genesis/GenesisCore.tsx`, the only `activePanel:"chat"` in the file).

So Expand leaves the app on `activePanel === "chat"`, which unmounts `CoreChat`
(it wants `"none"`) and `CosmosHome`, and nothing renders a desktop chat for that
panel — the full-screen chat belongs to the phone breakpoint
(`GenesisDock.tsx:728`, `breakpoint === "mobile"`). The person gets the bare scene
with no composer and no hub.

The defect is a **state-transition** bug: `minimize()` destroys the panel and
`expand()` invents a phone-only one instead of restoring the first screen.

## 4. LÉLU's work — seven runs, no applied change

| run | rung | outcome | decisive attribution |
| --- | --- | --- | --- |
| `restore1` | groq | failed | edits refused: `search text matches 0 times` (the file is double-spaced; her anchors came from a formatted view) |
| `restore2` | groq | failed | edits matched; replacements refused: `replacement calls useMemo at module scope`, partial-line anchors, duplicated trailing text |
| `restore3` | groq | failed | syntax + typecheck: JSX in a `.ts` test (`'>' expected`), and `TS2741: Property 'setThinking' is missing` from replacing a region larger than the change |
| `restore4` | openrouter/free | failed | model returned a reply with **no edits** |
| `restore5` | groq | failed | `search text matches 3 times` — ambiguous anchor, repeated refusal |
| `restore6` | groq | failed | Groq 429 (free-tier limit after five runs) |
| `restore7` | groq | blocked | every rung unavailable: 429 / cooldown |

Her reasoning improved across the runs — from run 2 onward she selected the right
module, read it, and identified that `expand()` is where the state is lost. What she
never produced was a change that both matched the raw file and compiled. Nothing was
applied at any point: `git status` is clean and `git diff HEAD` is empty.

**Freebuff's own error, recorded.** Runs 1–3 and 5 named
`tests/genesis-interface.test.tsx` as a verify test. That file fails **at baseline** on
this machine — `0 pass / 2 fail`, `ReferenceError: document is not defined` at
`CoreChat.tsx:182` (`document.body` used during render, no DOM in the node test run) —
so the test gate could never be satisfied by any edit she made. It was corrected for
runs 6–7 (`tests/chat-surface.test.ts` alone: 31 pass, 0 fail), by which point the
Groq quota was spent. Three of her runs were therefore judged against a gate that was
impossible from the start.

## 5. Freebuff interventions (advisor/reviewer — no implementation written)

1. Verified the baseline and preserved all branches.
2. Reproduced the defect twice with screenshots, before and after a runner restart.
3. Traced the render conditions and **corrected the H1.23 diagnosis**: at 1024×768 the
   surface flags are false, and the real cause is `expand()`'s `activePanel:"chat"`.
4. Restarted the dev server after it moved port / died (`container_unreachable`).
5. Explained mechanical failures to her without writing her code: the double-spaced raw
   layout and unique-anchor rule, the patch applier's replacement rules, that
   `GenesisCore` is a store and cannot take hooks, that `.ts` tests cannot contain JSX,
   and what `TS2741` means.
6. Found and corrected the unsatisfiable verify-test gate (see §4).
7. Re-ran the checks against the unchanged tree and recorded the result.

No repair code was written by Freebuff at any point.

## 6. Checks

| check | command | result |
| --- | --- | --- |
| app typecheck | `npx tsc -b --force` | **exit 0** |
| test typecheck | `npx tsc -p tsconfig.test.json --noEmit` | **exit 2** — `tsconfig.test.json(13,5) TS5101: Option 'baseUrl' is deprecated`; configuration, not code |
| chat surface tests | `tests/chat-surface.test.ts` | **31 pass, 0 fail** |
| genesis interface tests | `tests/genesis-interface.test.tsx` | **0 pass, 2 fail — baseline failure**, unrelated to this mission (`document is not defined` inside `CoreChat` during SSR render) |
| full suite | not run | Groq quota and session budget were spent on the seven repair runs; nothing in the tree changed, so a full run would reproduce the H1.23 baseline (3,937 tests / 3,893 pass / 11 fail) |
| running app | preview + Playwright capture | composer before and after Minimize; gone after Expand, twice |

## 7. Acceptance criteria

| criterion | verdict | evidence |
| --- | --- | --- |
| baseline verified, starting commit confirmed | **PASS** | §1 |
| defect reproduced on the real app with screenshots | **PASS** | §2, six frames |
| `resolveSurface`/`CoreChat`/`CosmosHome`/expand traced; H1.23 diagnosis corrected | **PASS** | §3 |
| Expand restores a usable chat surface and composer | **FAIL** | §2, §4 |
| Minimize → expand repeatable without losing the composer | **FAIL** | repeated twice, broken both times |
| two post-restoration exchanges demonstrated | **FAIL** | impossible: no composer after restoration |
| queued messages visibly pending and correctly associated | **NOT REACHED** | no composer to queue from in the restored state |
| typechecks pass | **PARTIAL** | app 0; test config blocked by TS5101 |
| relevant tests pass | **PARTIAL** | 31/31 chat-surface; 2 baseline failures in genesis-interface |
| LÉLU authors the repair and explains it | **FAIL** | 0 of 7 runs applied a change |
| Freebuff assistance recorded separately | **PASS** | §5 |
| screenshots and test evidence in the report | **PASS** | §2, §6 |

## 8. What is left

The repair is one state transition in `GenesisCore.tsx`: `expand()` must put back the
state `minimize()` destroyed rather than set a panel that has no renderer at this width.
That is now precisely known and unowned. Every run's log and JSON is in `tmp/h1-24-*`
and `docs/missions/h1-22/evidence/restore{1..7}-engineer.json`.

The honest next step is either a stronger rung with quota for her, or your explicit
authorisation for Freebuff to write the one-line transition — which this mission
forbade, and which was not written.
