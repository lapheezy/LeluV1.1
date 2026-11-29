# H1.2 — BRANCH CUSTODY

Date: 2026-11-29
Base: `mission/44-6-identity-security-persistence` @ `cbb2a80e71ed6673aa2e86411441693e7db1b1f7`
Mission branch: `mission/h1-2-durable-continuity-engineering-validation`

## 1. Remote truth, fetched not assumed

`git ls-remote --heads origin` was run before any modification. The heads that
matter to this mission:

| Branch | Remote HEAD | Relationship to this work |
| --- | --- | --- |
| `mission/44-6-identity-security-persistence` | `cbb2a80e` | **Starting implementation branch** |
| `mission/supabase-recalibration` | `83bf4f59` | Ancestor of 44-6 (identity/persistence abstractions) |
| `mission/44-3-operational-reliability` | `e2b581e9` | Ancestor (operational reliability) |
| `claude/wp21-multi-theme-graphics-engine` | `52dc037a` | Ancestor (Cosmos/themes/Split View; 14 commits behind 44-6, 0 unique) |
| `integration/m16-3-wp05-reconciliation` | `85000c80` | Ancestor (integration foundation) |
| `main` | `f354012a` | Ancestor of the integration line |
| `mission/44-4-post-reconciliation-validation` | `cd9da722` | **Sibling**, not an ancestor |
| `mission/44-8-memory-governance-continuity` | `a141c81e` | **Divergent**, not an ancestor |
| `mission/h1-1-persistent-workspace-foundation` | (local only) | Points at `83bf4f59`; contains **0 unique commits** |

`mission/h1-1-persistent-workspace-foundation` is a local branch at
`83bf4f59` with `git rev-list --left-right --count h1-1...cbb2a80e` = `0 2`.
There is no H1.1 implementation to inherit or preserve; it is an alias of the
recalibration commit. Nothing was discarded.

## 2. Ancestry verification

Verified with `git merge-base --is-ancestor` and `git rev-list --left-right
--count HEAD...<branch>`:

- `83bf4f59` (recalibration) — ancestor. The identity/authorization/persistence
  abstractions this mission builds on are present.
- `e2b581e9` (44-3) — ancestor.
- `52dc037a` (WP21 Cosmos/themes) — ancestor; 14 commits behind the starting
  HEAD, 0 commits ahead.
- `85000c80` (integration) — ancestor.
- `f354012a` (main) — ancestor of that line.

So `cbb2a80e` **is** the latest compatible foundation for this work: it contains
every ancestor listed above plus the 44.6 identity and persistence fixes.

## 3. Mission 44.4 — inspected, not merged

`origin/mission/44-4-post-reconciliation-validation`: 2 unique commits
(`f6dce50f`, `cd9da722`); `HEAD...44-4` = 5 ahead / 2 behind.

Its own log describes exactly two legitimate defect repairs plus a measurement
record. It does **not** contain the 44.6 identity files (`LeluSession`,
`AdmissionPolicy`, `EngineeringAccess`, `LocalPersistenceProvider`), so a merge
would delete or regress this mission's foundation while the merge is resolving —
a semantic conflict of the worst kind (a clean textual merge that removes the
identity architecture).

**Decision: not merged.** Its repairs are real, and the correct handling is to
re-port them onto this branch in a separate, reviewed change where each repair's
assertions can be re-run. Conflating them with H1.2 would make Gate A's
"no unacceptable regressions" impossible to attribute.

## 4. Mission 44.8 — inspected, six conflicts, not merged

`origin/mission/44-8-memory-governance-continuity`: **13 unique commits**,
`HEAD...44-8` = 571 behind / 13 ahead.

`git merge-tree --write-tree --name-only HEAD origin/mission/44-8-...` was run
without touching any worktree. It reports exactly **6 conflict files**:

1. `plugins/modelApi.ts`
2. `src/app/scene/genesis/chat/universe/UniverseChatWindow.tsx`
3. `src/core/MemoryBridge.ts`
4. `src/core/observability/UsageBudgetGate.ts`
5. `src/core/router/ProviderResolver.ts`
6. `src/core/tools/ClaimGrounding.ts`

The six are the same files 44.6 identified. Each is a *semantic* conflict, not a
formatting one — they sit on turn continuity, provider rungs, budget accounting,
claim grounding and the memory bridge, all of which H1.2 also touches indirectly
through the chat store and persistence path.

**Decision: not merged.** 44.8 is newer, and newer is not a reason. Its twelve
preceding commits form a chain (44.5 → 44.7 → 44.8) whose acceptance suite is
part of the 44.8 delivery; merging the tip without that chain's context would
either import unverified behaviour or require inventing resolutions for six
semantic conflicts. It is preserved on its branch and is the natural next
mission, not a shortcut for this one.

## 5. Unmerged work preserved

Nothing was deleted, force-pushed, rebased away or reset. All remote branches
listed above still point at the commits they pointed at before this mission.
The only new ref is this mission's own branch.

## 6. Working-tree verification

Before the first edit: clean tree at `cbb2a80e`, no stashes, no untracked
changes. Every later change in this mission is attributable to a file listed in
`AUTONOMOUS-IMPLEMENTATION-RECORD.md` or this directory.
