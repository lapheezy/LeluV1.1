# H1.5 — Status and acceptance evidence

**Branch:** `mission/h1-5-authorized-execution`
**Base:** H1.6 `9a73876d`, merged with H1.4 `b29bd2d0` → merge commit `0ca659cc`
**Verdict:** **NOT ACCEPTED.** Reconciliation, node-server parity and restart recovery
are proven; `project.edit` is not operational, and authorized application could not be
exercised because no verified owner principal exists in this environment. The exact
missing prerequisite is in §3.

---

## 1. Acceptance criteria

| # | Criterion | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Repository history reconciled | **PASS** | [RECONCILIATION.md](RECONCILIATION.md) — ancestry measured, merge `0ca659cc`, no reset/force |
| 2 | H1.4 functionality preserved | **PASS** | Both H1.4 reports kept; H1.4 modules present; H1.4 suites in the full run |
| 3 | H1.5.1 and H1.6 functionality reconciled | **PASS** | H1.6 tip is the merge base; H1.5/H1.5.1/H1.6 modules intact; suites in the full run |
| 4 | Actual source-code self-modification demonstrated | **PARTIAL** | Staged, tested and diffed in an isolated copy; **not applied** (no owner approval) |
| 5 | `project.edit` operational | **FAIL** | Not implemented on any line; two authoring attempts recorded, neither passed typecheck+revision |
| 6 | Regression tests pass | **PARTIAL** | 389 files, 381 pass, 8 fail → one stale generated artifact regenerated (26/26 after); **7 pre-existing failures remain**, none new |
| 7 | Authorized application demonstrated | **BLOCKED** | §3 — no verified owner principal |
| 8 | Self-approval remains prohibited | **PASS** | `403 selfApprovalRefused` on both runtimes, before and after restart |
| 9 | Workspace isolation verified | **PASS** | copy under `.lelu-runtime/self-engineering/workspaces/`; real tree unchanged |
| 10 | Node-server workflow demonstrated | **PASS** | [RUNTIME-PARITY.md](RUNTIME-PARITY.md) — 21/21 |
| 11 | Vite and node-server behaviour reconciled | **PASS** | same workflow, same boundary; one documented message difference (gate speaks first on node-server) |
| 12 | Coding infrastructure independence verified | **PASS** | reasoning is the only model call; all other steps are local commands |
| 13 | Full authoritative test suite completed | **PASS (executed)** | single isolated runner, one row per file, `evidence/regression-reconciled.tsv` |
| 14 | Production build passes | **PASS** | `npm run build` exit 0 (`✓ built in 4.53s`) |
| 15 | Application works without reboot | **PASS** | node-server served the built app and the engineering APIs before restart |
| 16 | Restart recovery succeeds | **PASS** | identity, records, workspaces and boundary restored with no intervention |
| 17 | Changes committed and pushed | **PASS (reconciliation)** | merge `0ca659cc` pushed to the mission branch; no force |
| 18 | Freebuff independently confirms results | this document | |

---

## 2. What was actually executed

1. **Reconciliation** — measured ancestry; three `integration/*` branches shown to
   contain none of the H work; merged H1.4 onto the H1.6 tip; both H1.4 reports
   preserved; `tsc` and build green.
2. **node-server parity** — booted `server.ts`, verified plugin registration, the
   loopback identity, the engineering endpoints, the Groq reasoning path, and ran a
   complete isolated workflow: **21/21 checks**, `awaiting-approval`, self-approval
   refused, forwarded and foreign-host requests refused.
3. **Restart** — killed the listener, restarted, and verified identity, reasoning,
   persisted runs, persisted workspaces and the approval boundary without repair.
4. **`project.edit` authoring attempts** — driven through LÉLU's own workflow on
   node-server:
   - attempt 1 (`evidence/project-edit-attempt-1.json`): she selected the file she
     was asked to *create*, which does not exist, so the workflow refused —
     "the model chose no file that exists in the project";
   - attempt 2 (`evidence/project-edit-attempt-2.json`): she staged a re-export, a new
     `ProjectEdit.ts` and a test; **syntax passed, the test passed, typecheck failed**;
     she read the failure and revised once, and the revision was refused because its
     search text matched twice.

   This is the loop working — and it is why `project.edit` is **not** operational.
   The evaluator did not write it.

---

## 3. The exact missing prerequisite for WP04

Authorized application requires a **verified human principal**, and this environment
has none:

- `.env.local` contains `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (names only were
  inspected) and **no** `LELU_ACCESS_PASSWORD`, `LELU_SESSION_SECRET` or
  `LELU_ENGINEER_TOKEN`;
- no LÉLU session cookie and no Supabase user access token exists for an owner account;
- `OperatorApprovalGate.issue()` accepts only a principal that
  `EngineeringAuthorization` reports as a verified human — there is no method that
  takes a lease, subject or agent id;
- `plugins/selfEngineeringApi.ts` refuses `approve` for the local development
  identity (`403 selfApprovalRefused`) **by design**.

So the approval step is not skipped; it cannot be reached. What the owner must
provide, in the product's own terms, is **one** of:

1. `LELU_ACCESS_PASSWORD` (+ `LELU_SESSION_SECRET`) in the runtime environment, then a
   session obtained through `POST /auth/login`; or
2. a Supabase access token for an owner account (`app_metadata.role: owner`).

No credential was fabricated, and the development identity was never treated as
production authority.

### There is a second blocker, and it is not credentials

Even with an owner session, the last step of the lifecycle is not wired:

- H1.5's `apply.real-project` operation is a **declared gate with a stub body**: after
  checking `EngineeringAuthorization.preflight()`, it returns
  `"The real project was not changed … this runtime holds neither [an approved change
  set in a workspace copy]"`. It does not apply anything.
- The owner's L5 apply path in `plugins/engineerApi.ts` **does** write
  (`applyWorkspace`: allow-list, stale-diff refusal, backup of overwritten files), but
  it applies an **engineering workspace**, and a self-engineering run produces only a
  diff in `.lelu-runtime/self-engineering/runs/`.
- `POST /api/self/engineering/approve` records a decision bound to `patchSha256` and
  deliberately does not apply.

So the missing integration is: *verified run → materialise the diff into an engineering
workspace → owner-issued single-use grant → L5 apply*. That is LÉLU's engineering work,
not something the evaluator may write in for her.

---

## 4. Full authoritative suite and static checks

| Check | Result |
| --- | --- |
| Typecheck `npx tsc -b --force` | **exit 0** |
| Build `npm run build` | **exit 0** (`✓ built in 4.53s`) |
| Lint `npx oxlint` | 3 errors, 278 warnings — **pre-existing** (React 19 `use()` called at top level; same class of finding as before this mission) |
| Full suite `scripts/h1-3/run-full-suite.sh h1-5-reconciled` | see `evidence/` and the table below |

Suite numbers are recorded from the run's own TSV
(`docs/missions/h1-3/evidence/suite-h1-5-reconciled.tsv`, copied into
`docs/missions/h1-5/evidence/`).

**Full suite on the reconciled tree: 389 files — 381 PASS, 8 FAIL** (`regression-reconciled.tsv`).
The H1.4 baseline was 384 files / 376 pass / 8 fail; the five extra files are H1.5's and
H1.6's suites, and the eight failures are classified as follows.

| Suite | Classification |
| --- | --- |
| `credential-exposure`, `foundry`, `foundry-m25c`, `genesis-interface`, `mission11-integration`, `streaming-persistence`, `supabase-config` | **pre-existing** — all seven are on H1.3's documented baseline list and fail identically here |
| `neural-multiverse` | **stale generated evidence, not a code failure** — the committed `cognitiveArchitecture.generated.json` predates H1.5's `src/core/autonomy` subsystem (H1.6's own committed artifact lacks it too, so the merge did not cause it). Regenerated with the project's own script: 77 subsystems, 488 edges; the suite then passes **26/26** |

Net after the regeneration: **7 failures, all pre-existing**. No failure is attributable
to the reconciliation, and no test was skipped, weakened or deleted. `permission-contract`
(the H1.4 mission-caused guard, repaired in H1.4) passes here.

---

## 5. What LÉLU must do next (returned, not implemented by the evaluator)

1. **Make the workflow able to start from an objective that creates a new file.**
   Today the selection step requires at least one *existing* file, so a
   "create this module" objective fails before any work. This is the same limitation
   H1.4 recorded; it is the first thing that blocks `project.edit`.
2. **Implement `project.edit`** as a deterministic module with exact-match, unique
   enforcement, multiple edits, insert/remove, atomic write, diff, hash verification,
   scope enforcement, audit record and rollback — then prove it through the engine,
   not through a model response.
3. **Obtain owner authorization** (§3) and apply one approved change, verifying the
   live project afterwards.
