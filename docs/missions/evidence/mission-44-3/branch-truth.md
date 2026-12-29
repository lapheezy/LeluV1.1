# Branch truth — measured 2026-11-29, before any change

Read from `git ls-remote --heads origin` after a full `git fetch`, not from
earlier reports.

| Role | Branch | Remote HEAD | Note |
|---|---|---|---|
| Worktree when the mission began | `mission/44-8-memory-governance-continuity` | `a141c81` | clean apart from the deliberate untracked `pw-probe.mjs` |
| Canonical | `freebuff/08af6cc9ef212913e6b7209b` | `543da7c8` | unchanged by this mission |
| Mission under reconciliation | `mission/44-3-operational-reliability` | `adaa97a3` | 3 commits, as reported |
| Active theme + Split View line | `claude/wp21-multi-theme-graphics-engine` | `808b41b8` | unchanged by this mission |
| Shared integration branch | `integration/m16-3-wp05-reconciliation` | `85000c80` | unchanged by this mission |
| `main` | `main` | `f354012a` | older than the theme line |

The historical references in the brief were accurate and had not moved:

* theme branch HEAD `808b41b8` — the same commit that was reported before;
* Mission 44.3 HEAD `adaa97a3` — the same three commits.

## Which branch is the current foundation

`claude/wp21-multi-theme-graphics-engine` at `808b41b8` contains, by ancestry:

| Line | Head | In wp21 |
|---|---|---|
| Infinite Cosmos layout languages | `098df2ae` | yes |
| Chat Universe visual system (WP20) | `a0a7251e` | yes |
| Mission 44.9 thread objects | `38517ccb` | yes |
| Chat Universe evolution | `5a02ef8a` | yes |
| Cosmos integration audit | `b291a885` | yes |
| Retro Terminal promotion | `851cf707` | yes |
| M16-3 conversational judgement | `85000c80` | yes |
| Split View / phone multi-window / multi-window theme propagation | `2556a3f8`…`2c1e6f63` | its own commits |
| Volcano / Winter / theme families | `73aeca75`, `a19736ec` | its own commits |

It does **not** contain Mission 44.3 (`adaa97a3` is not an ancestor), 44.7 or
44.8. Those are mission branches that were never merged into the theme line.

## Ancestry and divergence

```
                543da7c8  (canonical, both lines start here)
                   │
        ┌──────────┴───────────┐
        │                      │
  wp21 line                44.3 line
  556 commits             3 commits
  → 808b41b8              → adaa97a3
        │                      │
        └──── merge-base 543da7c8 ────┘
```

* `git merge-base 44.3 wp21` = `543da7c8`.
* `git rev-list --left-right --count 44.3...wp21` = `3  556`.
* `integration/m16-3-wp05-reconciliation` (`85000c80`) **is** an ancestor of
  wp21, so the shared integration branch's one commit arrives through the
  theme line; that branch itself was not moved.
* 44.3 changed 106 paths against `543da7c8`; wp21 changed 8,039.
* 21 paths are touched by both. Of those, 12 conflicted textually (listed in the
  main report, §3).

## Working tree before the merge

`mission/44-3-operational-reliability` at `adaa97a3`, clean except the untracked
`pw-probe.mjs`, which is a probe script from a previous mission and is not
committed anywhere in this mission.

## Strategy chosen

A single `--no-ff` merge of wp21 into the mission branch, resolving the 12
conflicts by hand: the Cosmos line is the UI/architecture foundation, Mission
44.3's laboratory is unique to 44.3 and is preserved untouched. Nothing was
reset, rebased, force-pushed or rewritten; both histories remain in the merge
commit's ancestry.
