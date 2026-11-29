# Mission 44.4 — Branch and Custody

Read before anything was modified. Every remote value comes from `git ls-remote --heads origin`
(a server answer), never from a local tracking ref — this clone has no fetch refspec, so
`origin/<branch>` refs are frozen at whatever was last fetched explicitly. That mistake was already
recorded once (`leluverse/self/journal/2026-11-29-v1-acceptance-freeze.md`); it was not repeated.

## 1. Starting point

| Item | Value | How it was read |
| --- | --- | --- |
| Working branch | `mission/44-3-operational-reliability` | `git branch --show-current` |
| Starting HEAD | `e2b581e966de9080192fd8862029812443cba1bc` | `git rev-parse HEAD` |
| HEAD subject | `State the final head without a hash its own commit would invalidate` | `git log -1` |
| Working tree | clean (0 entries; only untracked `pw-probe.mjs` from the previous mission was present and is not part of this work) | `git status --porcelain` |

`e2b581e9` **is** in the expected ancestry: `git merge-base --is-ancestor e2b581e9 HEAD` exited 0.

## 2. Remote truth at the start of this mission

`git ls-remote --heads origin` (filtered):

```
52dc037a9c046c1f70b16db41cabbb47fa289f96  refs/heads/claude/wp21-multi-theme-graphics-engine
85000c80f64955e0ea68025c6e1a282c48c4198e  refs/heads/integration/m16-3-wp05-reconciliation
f354012affa98f48a21b53cb3d3fa0a6a8bdaeca  refs/heads/main
e2b581e966de9080192fd8862029812443cba1bc  refs/heads/mission/44-3-operational-reliability
```

* `mission/44-3-operational-reliability` remote HEAD **equals** the starting HEAD (`e2b581e9`).
* No new commits since the reconciliation: `git log HEAD..origin/mission/44-3-operational-reliability`
  is empty (after fetching that ref).
* No `mission/44-4-*` branch existed on the remote (only an unrelated
  `claude/mission-2-15-3-renderer-mobile-validation` matched the word "validation").
* `origin/mission/44-3-operational-reliability` as a *local tracking ref* still read `adaa97a3`.
  That ref predates the reconciliation push; `ls-remote` and the fetched ref both say `e2b581e9`.
  Recorded here so nobody reads the stale ref as a missing push later.

## 3. The mission branch

Created from the verified canonical HEAD, with no history rewritten:

```
git switch -c mission/44-4-post-reconciliation-validation   # at e2b581e9
```

* No force-push, no reset, no rebase, no amend of existing mission history at any point.
* The theme line (`claude/wp21-multi-theme-graphics-engine`), the shared integration branch
  (`integration/m16-3-wp05-reconciliation`) and `main` were read only. None was moved, merged into,
  or pushed to.
* Nothing was merged into `mission/44-3-operational-reliability` either: this is a validation
  mission, and the report has to be complete before any merge decision.

## 4. Supabase boundaries

The repository contains **one** Supabase configuration, and this mission did not touch it:

* `supabase/migrations/` — 9 migration files, committed, unchanged in this mission
  (`git status` shows no change under `supabase/`).
* `supabase/migrations-superseded/` — kept as history, unchanged.
* Credentials are read from the environment (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, see
  `src/core/config/supabaseEnv.ts` and `plugins/runtimeKeyBridge.ts`). The service-role key is
  never bridged to the browser, and that rule is still enforced by
  `tests/supabase-config.test.ts` and `tests/credential-exposure.test.ts`.
* `.env.local` was not read, printed, copied or edited. No project was created, migrated,
  reconnected, or substituted. No production configuration or credential was touched.
* The browser validation ran against the local Vite dev server on this checkout. It does not
  connect to a Supabase project on its own (signed out; the sign-in card is present and was hidden
  only for screenshots), and nothing in it writes to a hosted project.

## 5. Worktree state before the commit

The only changes are the ones this mission made, listed in `MISSION-44-4-REPORT.md` §9.
`leluverse/assets/.../generation_logs/events.ndjson` was dirtied by the running application during
browser validation (her life events) and was restored to its committed content before the final
suite and before the commit; it is not part of this mission's change set.

## 6. Custody summary

| Question | Answer |
| --- | --- |
| Canonical branch preserved? | Yes — untouched, still `e2b581e9` locally and remotely |
| Mission history rewritten? | No |
| Theme/integration/main branches moved? | No |
| Dedicated mission branch created from verified HEAD? | Yes — `mission/44-4-post-reconciliation-validation` |
| Supabase project boundaries crossed? | No — one configuration in the repo, untouched |
| Production configuration touched? | No |
| Unrelated changes included? | No (see §5) |
