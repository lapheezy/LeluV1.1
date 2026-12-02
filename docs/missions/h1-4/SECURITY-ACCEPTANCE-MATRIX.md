# H1.4 WP08 — Security acceptance matrix

Every row states **how** it was verified. A row is PASS only if the evidence exists in
this tree or in a live recording; "reviewed" is marked as such rather than counted as a
test.

---

## 1. The matrix

| # | Requirement | Verification | Evidence | Result |
| --- | --- | --- | --- | --- |
| 1 | **Production authentication remains intact** | Code review of the diff + the existing suites that cover the chain | No change to `verifyLeluSession`, Supabase verification, `LELU_ENGINEER_TOKEN` handling, or the access gate's refusal paths. `tests/authz-relationships.test.ts` and `tests/access-gate.test.ts` pass in the H1.4 regression run. A runtime *without* the flag refused `status` and `run` (`401`) | **PASS** |
| 2 | **The local identity cannot be reached remotely** | Policy tests + live negative controls | 9 identity tests (non-loopback peer, forwarded headers, foreign `Host`, foreign `Origin`, production env, non-dev runtime). Live: `X-Forwarded-For` → `401`; `Host: lelu.example.com` → `403` | **PASS** |
| 2b | **The loopback admission is scoped to engineering** | Gate test | `tests/h1-4-local-development-identity.test.ts` starts the real gate: `/api/self/engineering/status` and `/api/engineer/status` are admitted on loopback; `/api/model/status` still requires the owner session (`401`); a forwarded request is refused (`401`) | **PASS** |
| 3 | **The local identity cannot be enabled remotely** | Code review | Enabling requires `LELU_LOCAL_DEV_IDENTITY=1` in the *process environment* before start. No route, header or body value can set it | **PASS** |
| 4 | **Secrets are not exposed to browser clients** | Code review + response scanning | The reasoner and workflow are imported only by server plugins (`selfEngineeringApi`, `isolatedCopy`) and their test — never by client code. Status returns names/booleans (`configured`, credential *count*), never a value or length. The live responses were scanned for `gsk_…`, `sk-…`, `apiKey` and `Authorization` values: none found (recorded in both evidence files) | **PASS** |
| 5 | **Server-side credential loading does not reach the browser** | Code review | `loadEnvFilesIntoProcess` writes to `process.env` only; it is called from a server plugin, and Vite serves only `import.meta.env` / the runtime key bridge, unchanged | **PASS** |
| 6 | **Workspace isolation remains intact** | Existing adapter boundary + live run | The copy is created under `.lelu-runtime/self-engineering/workspaces/<id>`; `read`/`write` resolve inside it and throw on escape; the live run's changed test file does not exist in the real tree afterward. `tests/engineering-workspace.test.ts` passes | **PASS** |
| 7 | **Unapproved changes cannot reach production** | Structural + tests + live | No apply route exists in the self-engineering API; `InternalRunResult` has no `appliedToRealProject` field (asserted); `approve` refuses the local identity (`403 selfApprovalRefused`, live); the approval record is written with `applied: false`; the autonomy subject starts below `APPLY_AUTONOMY_LEVEL` | **PASS** |
| 8 | **LÉLU cannot approve her own change** | Test + live | `401/403` refusal path; live `403` with `selfApprovalRefused: true` | **PASS** |
| 9 | **All operations are auditable** | Persisted trail + live | Every run writes `runs/<runId>.json` and appends to `attribution.jsonl`; 12 attributed entries for the demonstrated run, naming reasoning, tool execution, validation and the pending approval; approvals are written with `patchSha256`, `by`, `provider`, `at` | **PASS** |
| 10 | **External work is not attributed to LÉLU** | Type + live assertion | `external-harness` exists only for a refusal with no reasoner; absent from the live trail, and the demonstration asserts its absence | **PASS** |
| 11 | **Cross-origin requests cannot drive the runtime** | Route code + existing tests | `isCrossOrigin` compares `Origin` host to `Host`; cross-origin POST → `403` before any work | **PASS** |
| 12 | **The status surface is identity-gated like its routes** | Code review | `GET /status` requires the same authority and capability as `POST /run`; without it the response is the existing auth failure | **PASS** |
| 13 | **No new dependency, no paid provider, no Anthropic path** | Status payload + review | `paidProvidersUsed: []`; the reasoner imports only credential/endpoint/model modules; `package.json` unchanged | **PASS** |
| 14 | **Owner control over application is preserved** | Review | Applying a change remains on the owner's authenticated L5 path; this mission adds no writer | **PASS (by absence of a path)** |

---

## 2. What was *not* verified here

1. **A complete owner sign-in and approval.** No operator account or session exists in
   this environment, and creating one is out of scope. The approval half is proven by
   the refusal (`selfApprovalRefused`) and by the code path, not by a recorded
   `approve`.
2. **Remote reachability from another machine.** The negative controls were run from
   the same host (loopback peer) with forged forwarding/host headers. A second host was
   not available; the policy does not rely on the peer alone, which is why the forged
   header controls matter — but a real network test is still a different test.
3. **A production deployment.** The production chain was reviewed and its suites pass;
   no production deployment was touched by this mission.
4. **`node-server` live.** The plugin is mounted on both runtimes; the live
   demonstration used `vite-dev`.

---

## 3. Security posture in one paragraph

The new pathway is a second *way in* for an owner already sitting at the machine, and a
second *way out* for a proposed change that still has to pass an owner's decision. It
adds no credential, no remote surface, no apply path and no attribution ambiguity. Its
default is off, its enablement is process-level, its refusal is fail-closed, and every
step it takes is written down with the component that took it.
