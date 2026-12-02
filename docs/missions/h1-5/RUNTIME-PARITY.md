# H1.5 WP05 — node-server parity, and restart recovery

H1.4 demonstrated the internal engineering workflow through `vite-dev` only. This is
the same workflow through the **actual `node-server` runtime** on the reconciled tree,
plus the restart that H1.4 never tested.

**Tree:** `mission/h1-5-authorized-execution` @ `0ca659cc`
**Runtime:** `npx tsx server.ts`, `PORT=4173`, `LELU_LOCAL_DEV_IDENTITY=1`
**Build served:** `dist/` from `npm run build` on this tree (`✓ built in 4.53s`)

> `bun` is not installed in this environment, so the documented `bun run serve` was
> executed as `npx tsx server.ts` — the same `server.ts` entry point, same plugins,
> same boot sequence. That substitution is stated rather than hidden.

---

## 1. Boot and plugin registration

The boot log (`evidence/node-server-boot.txt`) shows every subsystem deciding its own
posture:

```
[LÉLU runtime] internal autonomy persistence: LELU_RUNTIME_STORE is not set, so the runtime
               keeps the registry's default local provider.
[LÉLU runtime] governed autonomous execution: Internal autonomy is disabled
               (LELU_INTERNAL_AUTONOMY is not truthy), so the execution runtime was not
               loaded and no process lease was issued. Nothing can act.
[LÉLU access] local development identity is ENABLED (LELU_LOCAL_DEV_IDENTITY=1): loopback
               requests from this machine are admitted; every forwarded request is refused;
               production apply stays refused.
[LÉLU runtime] serving …/dist on http://0.0.0.0:4173 … access gate ON, version 0ca659cc.
```

Both runtimes mount the same modules; the parity claim is about behaviour, not source
identity:

| Surface | `vite-dev` (H1.4) | `node-server` (this run) |
| --- | --- | --- |
| `/api/self/engineering/status` | `runtime: "vite-dev"` | `runtime: "node-server"` |
| authority | `identity` | `identity` |
| development identity | enabled, loopback-only, `allowsProductionApply: false` | identical |
| reasoning | groq, configured, 3 credentials, `openai/gpt-oss-120b`, `paidProvidersUsed: []` | identical |
| `/api/engineer/status` | available | available (`identityRole: owner`) |
| access gate | on | on |
| version stamp | `b29bd2d0` | `0ca659cc` (the reconciled merge) |

---

## 2. A complete isolated engineering workflow through node-server

`scripts/h1-4/demonstrate-autonomy.ts live` against `http://127.0.0.1:4173`:

**21 / 21 checks passed** — evidence
[`evidence/demo-live.json`](evidence/demo-live.json), transcript
[`evidence/demo-live.md`](evidence/demo-live.md).

Run `internal-mx5le6uj-cktqff`:

- inspected `src/core/engineering/EngineeringAccess.ts` from an isolated copy;
- explained the issue and proposed a plan in its own words;
- staged a two-file change in
  `.lelu-runtime/self-engineering/workspaces/internal-mx5le6uj-cktqff`;
- **syntax passed, the new test passed, `tsc -p tsconfig.app.json --noEmit` passed**;
- produced an 18-line diff over 2 files;
- stopped at `awaiting-approval`, `selfApproved: false`;
- refused its own approval: `403 selfApprovalRefused`.

The attribution trail is the same shape as the Vite run: `lelu-reasoning`,
`lelu-tool-execution`, `automated-validation`, `human-approval`, and **no**
`external-harness` entry.

### Boundary checks on this runtime

| Attempt | Result |
| --- | --- |
| `X-Forwarded-For` on `/run` | `401` — "Sign in to LÉLU first." (gate + identity) |
| `Host: lelu.example.com` on `/status` | `401` — same |
| Self-approval as local identity | `403` — `selfApprovalRefused: true` |
| Cross-origin POST | `403` (route code; same as Vite) |

One honest difference: on `node-server` the owner **access gate** answers first, so a
refused request reports the gate's message ("Sign in to LÉLU first.") rather than the
engineering route's message. Both are refusals; the status code is the same (`401`).
That is consistent behaviour from two gates in series, not divergent policy.

---

## 3. Restart recovery (WP08)

The server was stopped (listener PID killed, port released) and started again with the
same environment — **no repair, no reconfiguration, no state deletion** between runs.

| After restart | Result |
| --- | --- |
| Boot | succeeds; gate ON; version `0ca659cc` |
| Engineering identity | `authority: identity`, `developmentIdentity.enabled: true` |
| Production apply | still `false` |
| Reasoning | `groq`, `configured: true` |
| Persisted run records | `.lelu-runtime/self-engineering/runs/*.json` intact |
| Persisted workspaces | `.lelu-runtime/self-engineering/workspaces/<id>/` intact |
| Approval boundary | unchanged: `403 selfApprovalRefused` on the pre-restart run id |

The identity is process configuration, not a credential, so there is nothing to
"recover": the point is that the capability, the records and the boundary came back
without intervention.

---

## 4. What this does **not** prove

- **Authorized application.** No owner session exists here, so no approval could be
  issued and nothing was applied to the real tree. See [STATUS.md](STATUS.md) §3.
- **Chat/cognition end-to-end.** The app is served and its APIs answer, but the chat
  surface is behind the owner gate and no session was available to drive it.
- **Bun.** The documented `bun run serve` was run as `npx tsx server.ts`; bun is absent
  in this environment.
