# H1.25 — LÉLU completes the desktop chat restoration repair

## Verdict: PASS

The composer survives Minimize → Expand, twice, in the live app at 1024×768, with a
message and a real reply after each restoration. The repair is one line, written and
applied by LÉLU, and it has a regression test that fails when the old line is restored.

## 1. Verified starting and final state

| | Value |
|---|---|
| Starting branch | `mission/h1-23-chat-reliability` |
| Expected starting commit | `54720107993e726fa712494fd99dda54e3bc4c27` |
| HEAD at start | `54720107993e726fa712494fd99dda54e3bc4c27` (identical) |
| Worktree at start | 0 modified tracked files; 25 untracked mission/evidence files |
| Remote | `origin` = https://github.com/lapheezy/LeluV1.1.git; no `origin/mission/h1-23-chat-reliability` ref existed locally, so no remote divergence could be stated |
| Dev server | `:3000` HTTP 200 before edits; restarted after the runner restart and confirmed 200 on the preview host |
| Final branch | `mission/h1-23-chat-reliability` (unchanged) |
| Final commit | the H1-25 commit on that branch; see `git log -1` |

Expected commit is an ancestor of HEAD; `git merge-base --is-ancestor` returned true. No
branch was created, reset, merged, cherry-picked, pushed or deployed.

## 2. The defect, as measured

At 1024×768, after Minimize then Expand (pre-repair): `[data-core-chat]` null, 0 textareas,
`[data-cosmos-home]` null, `[data-panel="chat"]` present. `chatFillsScreen` is false at that
size, so `chatOwnsScreen` and `workspaceOwnsScreen` are false; `CoreChat` and `CosmosHome`
mount only while `activePanel === "none"`, and nothing renders the `"chat"` panel at desktop
width (opening the chat goes through the Chat Universe event). `minimize()` set the panel to
`"none"`; `expand()` set it to `"chat"` — a state with no renderer. H1.23's surface-flag
diagnosis was wrong at this width.

## 3. The change (LÉLU's)

`src/app/scene/genesis/GenesisCore.tsx`, inside `expand()`, one line:

```diff
-            activePanel:"chat",
+            activePanel:"none",
```

Why it fixes the defect: Expand now returns the state that Minimize destroyed — the
first-screen state where `CoreChat` and the Cosmos home mount — instead of a panel value
that only had a renderer on a phone-sized chat sheet and has none at desktop width. The
`...current` spread and `minimized:false` are untouched, so conversation identity and the
rest of the UI state survive. No files, hooks, props, viewport access or new architecture.

## 4. LÉLU's implementation vs Freebuff's intervention

- **LÉLU** diagnosed the defect from the render conditions, chose `"none"`, emitted the
  one-line edit, and later wrote the regression test appended to `tests/chat-surface.test.ts`
  (two revisions: red check → red check → green).
- **Freebuff** wrote no line of the repair and none of the test. It repaired the instrument:
  1. `scripts/h1-22/cycle.ts` — a durable, idempotent principal from an earlier mission kept
     the narrower `genesis/home/` scope and refused the file the owner had just named; a run
     whose named focus the stored scope cannot cover now re-issues the scope to that focus.
  2. `src/core/engineering/InternalEngineeringWorkflow.ts` — `numberedWindows` ignored line
     numbers named in the objective (windows landed on 507–596 and 2085–2174 while the
     objective named 2323–2346 / 2340), so the applier refused her correct edit as covering
     an unshown line; it now shows named lines. The implementation prompt now prints each
     file's TAIL, because an append edit needs the end of the file.
  3. The implementation budget went 2,400 → 8,000 and the revision budget 1,500 → 4,000
     completion tokens: a cloud reasoning model was measured spending the entire cap on
     hidden reasoning and returning no answer text.

Wrong edits that were refused, and never reached the real tree: run `h1-25-expand2`
(rewrote a module-open transition at line 2148 to `activePanel:"none"`, refused by scope),
`h1-25-expand4` (correct edit, refused for an unshown line), `h1-25-test6` (correct test,
refused for an unshown line). Evidence is in `docs/missions/h1-25/evidence/`.

## 5. Tests and baseline comparison

| Check | Command | Result |
|---|---|---|
| App typecheck | `npx tsc -b --force` | exit 0 |
| Focused chat surface | `npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test tests/chat-surface.test.ts` | 32 pass / 0 fail (baseline 31 / 0; +1 new regression test) |
| New test fails when repaired line is reverted | same, with `activePanel:"chat"` restored | fails at `expand restores panel=none` |
| Self-awareness (journal + playbooks) | `--test tests/self-awareness.test.ts` | 11 pass / 0 fail |
| Test typecheck | `npx tsc -p tsconfig.test.json --noEmit` | exit 2 — pre-existing configuration failure `TS5101: Option 'baseUrl' is deprecated`, identical to baseline, not caused by this change |
| LÉLU's own verify stage | cycle `verify` (real tree) | typecheck exit 0; `tests/chat-surface.test.ts` exit 0 |

The full suite was not run; the H1.22 baseline records 11 unrelated failures (credential
exposure, foundry, outfit switching, three chat-durability tests, autonomy end-to-end,
self-change-awareness). The test typecheck configuration failure is reported as a
configuration failure, not a code failure.

## 6. Live proof (genuine screenshots, 1024×768)

Evidence: `docs/missions/h1-25/evidence/`

1. `01-initial-app.png` — the application with the composer, before any change.
2. `05-launch-repaired.png` — reloaded build (`5472010+dirty`), composer present.
3. `06-minimized-repaired.png` — minimized; composer still usable, `Expand Genesis` chip.
4. `07-expanded-restored.png` — after Expand; `[data-core-chat]` present, 1 textarea,
   `[data-panel="chat"]` absent.
5. `08-exchange-1-after-restore.png` — "H1-25 exchange 1…" → `RESTORED1`.
6. `09-second-cycle-minimized.png` — second Minimize, composer still usable.
7. `10-exchange-2-second-cycle.png` — second Expand, then "H1-25 exchange 2…" → `RESTORED2`.

`evidence/stale-before-reload/` holds three captures taken before the dev server was
restarted and reloaded; the running tab still executed the pre-repair module there, and they
are kept, labelled, as the record of that stale-JS measurement rather than as results.

## 7. Two post-restoration exchanges

Both succeeded: `RESTORED1` after the first Expand and `RESTORED2` after the second, each
typed into the restored composer with Enter and answered into the same conversation.

## 8. Remaining blockers

- Groq's free tier is 200,000 tokens/day per organisation shared by all three keys, and the
  running app spends from the same budget; runs must check capacity first or use the $0
  OpenRouter rung (the rung that wrote in this mission).
- `npx tsc -p tsconfig.test.json --noEmit` cannot pass on this repository until the `baseUrl`
  deprecation in `tsconfig.test.json` is addressed; unchanged by this mission.
- Nothing was pushed or deployed; that requires explicit authorization.
