# 15 GitHub branches and commits

Remote branches at audit start: **161** including `main` → **160 other** branches.
`origin/main` was `ce96ba8b`. Work branch `freebuff/b3167ecdb410f579ecd5b3fb` at `99784cb9`: `main` + 76 commits from the earlier audit pass (crash sense, proof scripts, speed cuts, Earth, spatial workspace), behind 0.

| Group | Count | Verdict |
|---|---:|---|
| Other branches already merged in main | 137 | **dead**, remove |
| Unmerged, content in this branch (via its merge commits) incl. this branch | 4 | removed after this branch merges to main |
| Unmerged, stale/abandoned/superseded | 16 | **dead/abandoned**, removed; tip SHA kept in manifest |
| Live mission branches (`mission/47.1-generative-environment`, `mission/47.2-widget-system`, `mission/live-voice-while-working`) | 3 | **KEEP, untouched** |
| `main` | 1 | **KEEP, never rewritten** |

Kept refs after pruning: **4** = `main` + the 3 live mission branches Heru named (that is the "3 branches" kept, plus main itself).

## Removed branches
Every removed branch, its tip SHA, ahead/behind, date and reason: **`REMOVED_BRANCHES.tsv`** in this folder (160 rows + header; 3 rows marked KEEP, 157 marked REMOVE).

All 157 REMOVE rows were deleted on GitHub with `GITHUB_DELETE_A_REFERENCE` (each returned success). After deletion the GitHub API listed **exactly 4 branches**: `main` (d9b95ff2dd8dc34d63c13992f8a6c532244893b0), `mission/47.1-generative-environment` (ab7c96af), `mission/47.2-widget-system` (3e0fb9e3), `mission/live-voice-while-working` (0366d69e). The 3 mission branches were not touched.

## Backup refs added for the 16 unmerged tips (second pass)
Every one of the 16 unmerged branch tips removed above is now protected by a new branch ref `refs/heads/backup/<name>` on GitHub (16 created, all returned success, all 16 verified present with the exact tip SHA). No commit object was gone. Repository branch refs now: **20** = main + 3 live missions + 16 backup refs. Full table with what each holds: **`20-backup-refs.md`** and `data/backup-refs.tsv`.

## Notes on the 16 unmerged branches removed
- `claude/awesome-archimedes-pajwz8`: changes already on this branch (`fc23d69b`, `793d4d88`).
- `integration/lelu-four-workforce-consolidation`: superseded by main's newer contabo workflow; its 5 commits are also on local branch `audit-prev-d94` (never pushed).
- `claude/open-session-rbwmdw`: old default branch, 2,100 behind, adds one PDF upload; default branch was switched to `main` before removal.
- Others: old `mission/h1-18/19/20/21/22/23/5/59`, `mission/genesis-crash`, `claude/wp21-multi-theme-graphics-engine`, `claude/peaceful-galileo-4442a2`, `freebuff/84d15a2e…`, `h1-21g-lelu-c2` — unverified stale work, not merged. **Their commits are not in main**; the tip SHA in the TSV lets Heru restore any of them on GitHub (`git push origin <sha>:refs/heads/<name>`).

## Commits
- Merged this branch into `main` by pull request #18 (`https://github.com/lapheezy/LeluV1.1/pull/18`), merge commit `d9b95ff2`, ordinary merge, no force-push, main not rewritten.
- Local-only branches: `audit-prev-d94` (5 old commits, superseded), `freebuff-base`; not pushed.

## Default branch
Changed from `claude/open-session-rbwmdw` to `main` (verified `default_branch: "main"` on the repository). The old default branch was then deleted; main is the default.

## Vibe of the repo size
GitHub repo size 7,767,100 KB (~7.4 GiB) stays: history is not rewritten and no force-push is allowed. Branch removal frees refs/labels, not blob history.
