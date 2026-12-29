# LÉLU: universal continuous autonomy and the living Cosmos

Branch `claude/modest-lovelace-l44v8b`, started from `7563949324150fc0fe5e809d4270f658cfaeaf29` (`main` at the time).
The mission's reference checkpoint `28bbc03ac04e3d611b9b0786cf351490072933c3` is an ancestor of it.

## What the audit found

| Existing system | State before | What was done |
|---|---|---|
| `AgentStore`, `AgentTemplates` | Browser storage; agents act only when called | Still the authority on who exists; the server's directory derives identities from it |
| `ExecutiveBoard`, `ExecutiveRuntime`, `Shaman` | Classes that run once per request | Kept; their identities are the board in the society |
| `ContinuousExecutionLoop`, `AutonomousExecutionRuntime` | Loop inside a tab, gone when it closes | Kept for the browser; the society is the server's loop |
| `CosmosAutonomy` | Decides whether a Cosmos action is green, amber or red | Reused; new green action `develop-region` |
| `AgentDevelopmentEngine` | Skill records from outcomes | Reused; receives real outcomes |
| Runtime persistence | One JSON file | Same file-store class, one namespace per kind of record |
| Reasoning router | Local, then free providers | Reused as is; no Anthropic |
| V3 neural map | Static organisation chart | Same nodes, now with live state and recorded relationships |
| Cosmos scene | One canvas; decorative motion | Regions are drawn in that same canvas from simulation state |

## How it works

`plugins/societyHost.ts` starts one `SocietyRuntime` in `server.ts` and in the Vite server.

- **One leader.** A lock file with a heartbeat; a second process stays on standby and takes over when the first is gone.
- **Lifecycle.** INITIALIZE to CONTINUE, for every identity in the directory. No per-agent wiring.
- **Objectives.** `duties.ts` looks at real state against thresholds. Each objective records its origin, purpose, completion criteria and how it will be verified.
- **Work.** Dependencies, leases, bounded retries and a write-ahead step status. An interrupted step is resumed under the same operation id, so its effect happens once.
- **Memory.** Scoped by agent, relationship and society, in the namespaces of `memory.ts`.
- **Ledger.** Append-only, fsynced, hash-chained; Ma'at verifies it continuously.
- **Living Cosmos.** Deterministic and seeded: orbits, weather, damage, plants, grazers, predators. Time that passes while the server is off is simulated on return, within a cap.
- **Relationships and affect.** Folded from recorded interactions and measured working state. Nothing claims consciousness.

## Limits and authority

Defaults: 4 agents and 3 steps at once, 400 Cosmos changes, 2 engineering runs and 24 free-model calls a day.
No agent can apply code, deploy, spend, read secrets, delete permanently, publish, change governance or control the supervisor (`OWNER_ONLY` in `governance.ts`).
Engineering works in an isolated copy and ends in a patch. Approving records the decision; a person applies the patch.
Owner controls need a signed-in administrator or `LELU_ENGINEER_TOKEN`: pause, resume, suspend, emergency stop, approve, reject.

## Undoing it

- Stop: Observatory, Continuity, Emergency stop; or `LELU_SOCIETY=off` and restart.
- State: backups are kept in the society directory.
- Code: revert this branch's commits. Existing records are not migrated or changed.

## Known limits

- The self-engineering lane repairs one class of fault (`no-useless-escape`). Everything else it finds is reported, not changed.
- Agents made on a device reach the server only when its user is signed in.
- `AgentKnowledgeExchange` is not joined to the society: it exchanges knowledge about human-nature domains the society does not work in. Agents teach one another through tested lessons instead.
- One server is the leader. Several machines would need shared storage.
- The society runs while the server runs. Where the host puts the server to sleep, it sleeps too and catches up on return.

## Evidence

Pictures and the real-server results are in `docs/missions/evidence/universal-autonomy/`. Repeat with `npx tsx scripts/verify-agent-society.ts --engineering`.
