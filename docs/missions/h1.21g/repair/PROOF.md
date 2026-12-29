# H1.21G repair — proof record

Recorded 2026-12-12, before the repair commit. All commands ran in
`/workspace/chats/2d4eb23678b614abecb0a95e`.

## Baseline

| item | value |
| --- | --- |
| branch | `freebuff/2d4eb23678b614abecb0a95e` |
| HEAD | `0598e087b6ef7c2db8d43adca3b0f71a269d96b9` (H1.21F ending commit) |
| repair on top | uncommitted: `ContinuationRuntime.ts`, `InternalEngineeringWorkflow.ts`, new test, docs |

The repair is a change to two tracked files plus new files. HEAD was the
expected start commit, so no other mission's work was touched.

## 1. The new test fails on the old code, passes on the repaired code

The file `src/app/scene/genesis/conversation/ContinuationRuntime.ts` was
reset to HEAD (`053a142e…`), the test ran, then the repaired file
(`2c38c567…`) was put back and the test ran again.

```
npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test --test-concurrency=1 tests/continuation-idempotence-h1-21g.test.ts
```

| file under test | tests | pass | fail | exit | log |
| --- | --- | --- | --- | --- | --- |
| HEAD version (old) | 3 | 0 | 3 | 1 | `proof-old-code.log` |
| repaired version | 3 | 3 | 0 | 0 | `proof-repaired-code.log` |

Failed on the old code:

- a second restore appends nothing and calls no provider → the store held 3
  messages, expected 3, got 4: the line was written a second time.
- two simultaneous restores share one provider call → 2 provider calls, expected 1.
- a stored nested id from the old code is recognised, not appended to →
  `alreadyPresent` was `false`, expected `true`.

## 2. Concurrency: one provider call, one stored message

```
npx tsx --tsconfig tsconfig.test.json docs/missions/h1.21g/repair/repro-concurrent.ts
```

Exit 0. `providerCalls: 1`, `messages: 2` (one user turn, one continuation),
`continuations: 1`, second result `alreadyPresent: true`, first
`alreadyPresent: false`, same `messageId`. `defect: false`.
Log: `proof-concurrency.log`.

## 3. Focused continuation tests

```
npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test --test-concurrency=1 tests/continuation-idempotence-h1-21g.test.ts \
  tests/continuation-context.test.ts
```

5 tests, 5 pass, 0 fail, exit 0. Log: `proof-focused-tests.log`.

## 4. Type check

```
npx tsc -b --force
```

Exit 0, no output. Log: `proof-tsc.log`.

## 5. Live provider run (from the earlier turn, unchanged)

`live-repeat-restore.json` — a real Groq call, counts 1 → 2 → 2, one
continuation id, second call `alreadyPresent: true`.

## 6. Visual proof, 1440×900

Real Chromium at `innerWidth 1440`, `innerHeight 900`. See
`docs/missions/h1.21g/IMAGES.md` for the index.

## What this does not prove

The repeat-restore test drives `ContinuationRuntime` directly. The signed-in
browser click is a separate proof and is recorded in its own file.
