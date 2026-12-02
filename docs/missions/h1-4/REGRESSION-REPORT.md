# H1.4 WP06 — Regression report

The outstanding full post-change run H1.3 owed, completed on this tree with **one
isolated runner**, plus the final-tree re-run of every suite this mission touched.

---

## 1. How it was run

```bash
bash scripts/h1-3/run-full-suite.sh h1-4-after
```

- One runner, one process, no concurrent suite run. H1.3's contaminated run came from
  two runners appending to the same TSV; this run uses a distinct label and was not
  overlapped by another runner.
- One row per test file: status, duration, tests, pass, fail, skipped, first failure.
- Inventory: the same list `npm test` uses, minus the live-only
  `autonomy-end-to-end` suite.
- Raw evidence: [evidence/regression-after.tsv](evidence/regression-after.tsv),
  [evidence/regression-after.txt](evidence/regression-after.txt),
  [evidence/regression-after.tsv.rows](evidence/regression-after.tsv.rows).

---

## 2. Result

| Run | Files | Pass | Fail |
| --- | --- | --- | --- |
| H1.3 pristine baseline (H1.2 tree) | 380 | 365 | 15 |
| **H1.4 full after-run (this tree)** | **384** | **376** | **8** |

The four extra files are the suites added after the H1.2 baseline: two from H1.3
(`h1-3-provider-mediation`, `h1-3-sync-states`) and two from H1.4
(`h1-4-local-development-identity`, `h1-4-internal-engineering`).

### The eight failures in the full run

| Suite | Tests | Fail | Origin |
| --- | --- | --- | --- |
| `credential-exposure` | 6 | 1 | pre-existing (in H1.3's baseline list) |
| `foundry` | 21 | 1 | pre-existing |
| `foundry-m25c` | 7 | 1 | pre-existing |
| `genesis-interface` | 2 | 2 | pre-existing |
| `mission11-integration` | 6 | 2 | pre-existing |
| `streaming-persistence` | 15 | 3 | pre-existing (the H1.3/`LocalPersistenceProvider` defect, untouched) |
| `supabase-config` | 9 | 1 | pre-existing |
| `permission-contract` | 3 | 1 | **caused by this mission, found and fixed** |

**`permission-contract` is the only failure this mission caused, and it was a source
guard, not behaviour.** It asserted the literal text `verifyIdentity(req)` in
`plugins/engineerApi.ts`; H1.4 passes the serving runtime — `verifyIdentity(req,
adapter.runtime)` — so the loopback policy can see which runtime it is. The guard now
accepts the runtime-aware call and still requires the server to verify the request's
identity. It passes on the final tree (3/3), and the suite was re-run after the fix.

No other failure is attributable to H1.4. Eight of H1.3's fifteen baseline failures now
pass (`foundry-m25`, `lelu-motion`, `lelu2-artifacts`, `neural-multiverse`,
`outfit-switching`, `perception-understanding`, `resource-sandbox`,
`self-change-awareness`) — regressions were not traded for green, and no failing test
was skipped, weakened or deleted.

---

## 3. Final-tree re-run of touched suites

Because the guard fix and the loopback-scoping of the owner gate landed **after** the
full run, every suite this mission touches was re-run on the final tree with the same
single runner:

```bash
bash scripts/h1-3/run-full-suite.sh h1-4-final-touched \
  tests/h1-4-local-development-identity.test.ts \
  tests/h1-4-internal-engineering.test.ts \
  tests/permission-contract.test.ts \
  tests/access-gate.test.ts \
  tests/authz-relationships.test.ts \
  tests/engineering-workspace.test.ts \
  tests/local-only-operation.test.ts \
  tests/engineering-agent.test.ts tests/engineering-chain.test.ts \
  tests/engineering-command-center.test.ts tests/engineering-orchestrator.test.ts \
  tests/h1-2-engineering-status.test.ts tests/proposal-engineering.test.ts
```

**15/15 PASS.** Evidence:
[evidence/regression-final-touched.tsv](evidence/regression-final-touched.tsv).

---

## 4. Other checks

| Check | Command | Result |
| --- | --- | --- |
| Typecheck (app + node projects) | `npx tsc -b --force` | **exit 0** |
| Production build | `npm run build` | **exit 0** (`✓ built in 6.38s`; only pre-existing `INEFFECTIVE_DYNAMIC_IMPORT` warnings from `ArchitectureMap`) |
| New suite: identity policy + gate scope | `tests/h1-4-local-development-identity.test.ts` | **9/9** |
| New suite: workflow (loop, revision, isolation) | `tests/h1-4-internal-engineering.test.ts` | **7/7** |
| Live demonstration | `scripts/h1-4/demonstrate-autonomy.ts live` | **21/21** |
| Disabled control | `scripts/h1-4/demonstrate-autonomy.ts disabled` | **3/3** |

---

## 5. What is not claimed

- The seven remaining failures were not investigated or fixed here. They are baseline;
  fixing them was not this mission's scope, and doing so without their own tests would
  repeat the problem H1.3 named.
- The live-only `autonomy-end-to-end` suite (`npm run test:live`) is excluded by the
  runner, as in H1.3.
- `LocalPersistenceProvider` was not touched; `streaming-persistence` still fails for
  the same reason it failed at baseline (see the migration roadmap, "out of scope").
