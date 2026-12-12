# H1.21G — event log

All times are the VM clock on 2026-12-11. Commands ran in
`/workspace/chats/2d4eb23678b614abecb0a95e`.

## Baseline

```
$ git rev-parse --abbrev-ref HEAD   → freebuff/2d4eb23678b614abecb0a95e
$ git rev-parse HEAD                → 0598e087b6ef7c2db8d43adca3b0f71a269d96b9
$ git status --porcelain            → (empty)
```

Dependencies were not installed, so `npm ci` ran (lockfile only, no upgrade).
`node_modules` = 1,002 MB.

## Headless shims (outside the project)

The Node process needs two browser APIs. Neither was added to the project:

- in-memory `localStorage` / `sessionStorage` (written in the harness header);
- `fake-indexeddb@6.2.9`, installed in `/tmp/h121g-tools` only. Without it every
  model call rejected with `indexedDB is not defined` before any provider was
  reached. That failed attempt is kept: `attempt-1-no-indexeddb.json`.

## Live experiments

```
$ H121G_BRANCH=… H121G_HEAD=… \
  npx tsx --tsconfig tsconfig.test.json docs/missions/h1.21g/harness/run-experiments.ts
```

Provider behaviour observed in this run:

| Time | Event |
|---|---|
| 20:28 | Groq answered the first calls in 0.9–1.2 s (`openai/gpt-oss-120b`) |
| 20:29 | Groq `429` tokens-per-minute (limit 8,000, requested 3,338) |
| 20:29 | OpenRouter exceeded its 12 s budget; chain reported provider exhaustion |
| 20:29 | Groq `429` tokens-per-day (limit 200,000, used 199,078, "try again in 10m44s") |
| 20:30–20:32 | Retries succeeded on Groq; WP01 B/C/D completed |
| 20:39–20:46 | Focused WP02 harness: openings and continuations on Groq |

`ProviderResolver.PROVIDER_RUNG_BUDGET_MS = 12_000` is a constant; the
OpenRouter free model sometimes needs more than that.

## Full suites

Current HEAD, in the project tree:

```
$ npm test > /tmp/h121g-current-suite.log
ℹ tests 4061 / pass 4013 / fail 15 / skipped 33 / duration 737,924 ms
```

Baseline `73594667`, in a temporary git worktree at `.h121g-baseline`
(same `node_modules`, same command). The worktree was removed after the run.

The suite did not modify tracked files.

## Browser (WP03)

```
Cloud Browser tab, host pv-2d4eb23678b6-agent37-59fc09a3-…freebuff.site
  → app loaded, real viewport 1024×768
preview_playwright page.setViewportSize(1440×900)
  → innerWidth 1440, innerHeight 900 reported
  → CDP screenshot still 1024×768 (tools do not share a viewport)
preview_playwright after one keyboard interaction
  → stopped after 60 s with no output; again after 90 s
preview_debug evaluate("innerWidth + 'x' + innerHeight")
  → exceeded 10 s
dynamic import of /src/core/multichat/MultiChatStore.ts
  → never resolved (window.__wp03 stayed "start")
old host 9eam4av0z3-3000.agent37.app
  → "Sign-in required"
```

No 1440×900 offer, avatar, composer or window was measured.
