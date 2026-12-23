# Mission 44.6 — Test Evidence

Every command below was run in this workspace on
`mission/44-6-identity-security-persistence` (base `83bf4f59`). Exit codes are the
command's own, not a pipeline's.

## 1. Summary

| Check | Result | Exit |
|---|---|---|
| TypeScript project build (`tsc -b`) | clean | **0** |
| Production build (`npm run build`) | `✓ built in 4.97s` | **0** |
| New acceptance suite | **6/6 pass** | **0** |
| Focused security / identity / persistence suites | **82/82 pass** | **0** |
| Offline recovery, write process | all six domains created, `fetchCalls: 0` | **0** |
| Offline recovery, read process (fresh) | all six restored, conflict honest | **0** |
| Tail of the full suite (77 files) | 690 tests, 672 pass, **1 inherited fail**, 17 skipped | 1 (inherited) |
| Full suite, first pass | reached all **9 inherited failures**, terminated by the environment before its summary | — |
| Lint on changed files | **0 errors** | **0** |

No new test failure was observed. The 9 failures are the pre-existing set recorded
on the base commit.

## 2. Exact commands

```text
npx tsc -b
→ TSC_EXIT=0

npm run build
→ ✓ built in 4.97s
→ BUILD_EXIT=0

npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test tests/mission-44-6-security-persistence.test.ts
→ tests 6  pass 6  fail 0
→ TEST_EXIT=0

npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test tests/mission-44-6-security-persistence.test.ts \
         tests/persistence-provider.test.ts tests/identity-independence.test.ts \
         tests/lelu-session.test.ts tests/supabase-unavailable.test.ts \
         tests/engineering-workspace.test.ts tests/access-gate.test.ts \
         tests/security-containment.test.ts
→ tests 82  pass 82  fail 0
→ SUITES_EXIT=0

npx tsx scripts/verify-offline-recovery.ts <tmp>/store.json write
→ {"phase":"write","ok":true,"fetchCalls":0,...}
→ WRITE_EXIT=0

npx tsx scripts/verify-offline-recovery.ts <tmp>/store.json read
→ {"phase":"read","ok":true,"fetchCalls":0,"restored":{...all true...},
   "cloud":{"status":"connected","synchronized":false},
   "conflict":{"remote":"conflict","synchronized":false}}
→ READ_EXIT=0
```

## 3. Full-suite honesty

`npm test` runs ~3700 tests serially and exceeds this environment's five-minute
command window. It was started detached twice and both runs were terminated by
the environment before Node printed its summary.

What the first pass **did** produce (8,240 lines of output) contained exactly nine
unique failing tests:

1. `no workflow hands a provider credential to a build` — credential-exposure
2. `the coat and catsuit handbags are their own nodes` — foundry-m25c
3. `the three sources are ordered per component, not per source` — foundry
4. `GenesisInterface does not render the placeholder overlay UI` — genesis-interface
5. `GenesisInterface renders interactive controls for the living scene` — genesis-interface
6. `the Universe composer passes documents to GenesisChat's real send path` — mission11-integration
7. `each chat window owns one expandable control tab` — mission11-integration
8. `V2's committed evidence matches the source as it is now` — neural-multiverse
9. `skipping is a remembered, first-class answer` — supabase-config

The remaining 77 files (from `supabase-config` onward) were then run as a bounded
batch:

```text
npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test --test-concurrency=1 <77 files from supabase-config to write-cascades>
→ ℹ tests 690  pass 672  fail 1  skipped 17  duration_ms 101568
→ TAIL_EXIT=1
→ only failure: "skipping is a remembered, first-class answer" (unit #9 above)
```

So the union of both passes contains **no failure outside the inherited nine**.
The exact whole-suite total is **not** re-measured here; the previously recorded
run on the same base was 3,689 tests / 3,647 pass / 9 fail / 33 skipped, and this
branch adds six passing tests.

**Never reported as a pass:** the full suite was not observed to complete.

## 4. What each new test pins

`tests/mission-44-6-security-persistence.test.ts` (6 tests):

1. The engineering runtime reads the one role table: owner/admin/member/engineer/
   service allowed; **guest refused**; unknown explicit claim refused; **absent
   claim is a member**; legacy aliases resolve.
2. A grant authorizes exactly one workspace, a second workspace needs its own
   grant, consumption is per workspace.
3. A service credential may drive the sandbox but can never authorize a
   real-project write.
4. The local provider and `KvStore` are one authority in both directions.
5. All eight application domains are locally recoverable and **none** claims to
   be provider-mediated.
6. Connectivity is not synchrony; a conflict is never synchronized; `disabled`
   is local-only, not an error.

`scripts/verify-offline-recovery.ts` additionally covers the real restart (see
`OFFLINE-RECOVERY.md`).

## 5. Environment limitation

`npm test` cannot complete inside a single command in this workspace, and the
detached process is terminated by the environment. This is recorded rather than
worked around by skipping tests or lowering concurrency (the suite sets
`--test-concurrency=1` deliberately because the tests share process state).

## 6. Not run

- `npm run verify:hydration` — needs a Supabase project and `e2e-session.json`;
  exits 2 / NOT RUN when absent. No pass is claimed.
- Any live provider call, paid API, deployment or migration. None was attempted.
