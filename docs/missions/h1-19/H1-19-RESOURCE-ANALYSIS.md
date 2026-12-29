# H1.19 — WP11: RESOURCE-AWARE AUTONOMY

## 1. Measured, before choosing any strategy

| Resource | Value | Measured how |
|---|---|---|
| CPU | 4 vCPU | `nproc` |
| Memory | 15,988 MB total · **13,221 MB available** during concurrent runs | `free -m` |
| Disk | 99 GB total · **5.7 GB free (95 % used)** | `df -h /workspace` |
| Prior mission state | 1.4 GB under `.lelu-runtime` | `du` |
| Local model | `qwen2.5-coder:3b`, 1,929,912,626 bytes (1.93 GB) | `/api/tags` |
| Models installed | exactly one | `/api/tags` |
| Cloud | none; `allowCloud: false` on every call | router options in both harnesses |

**Disk is the binding constraint, not CPU or RAM.** Four cores and 13 GB free were never
saturated; a 95 %-full 99 GB volume is what actually limits what may be written, and it is why no
model was pulled and no large artifact was produced.

## 2. Latency, measured per call

Local model, temperature 0, single concurrent call (`scripts/h1-19/investigate.ts`):

| Run | Calls | min | median | max | total |
|---|---|---|---|---|---|
| Test B, first instrument (attempt cap, no refusal budget) | 14 | 4,854 ms | **14,202 ms** | 35,038 ms | 199,630 ms |
| Test B, refusal budget, warm | 5 | 5,511 ms | **6,685 ms** | 6,901 ms | 32,324 ms |

Engineering pathway (`scripts/h1-19/engineering.ts`): **170,050 ms** wall for three passes, of
which **89,316 ms** was three `tsc -p tsconfig.app.json --noEmit` runs (30,817 / 29,287 / 29,213 ms).
So roughly half the engineering budget was compiler time and half was model time.

Two consequences that shaped the design:

* A 10-action investigation costs **1–4 minutes**, not seconds. A 20-step loop — H1.18's cap — costs
  the same as a mission, which is why the action budget in the guard defaults to 24 but the Test B
  instrument used 10.
* **A typecheck in an isolated copy is ~30 s.** Any workflow that re-checks after every revision
  pays 30 s per pass. `maxRevisionPasses` is therefore a real resource decision, not a tuning knob.

## 3. Degradation, as implemented

| Pressure | Mechanism | Where |
|---|---|---|
| Model is slow / a call hangs | `localTimeoutMs: 240 s` per call, `maxTokens` 420–450, one action per turn | both harnesses |
| Investigation is not progressing | action budget, per-action repeat allowance, no-progress streak, **refusal budget** → escalation | `InvestigationGuard` |
| Engineering keeps failing | `maxRevisionPasses` (2 in Test D), isolated copy, no write to the real tree | `runInternalEngineering` |
| Mission cannot continue | `MissionCheckpointStore.suspend()` records the reason and the exact resume point | `MissionCheckpoint.ts` |
| Unbounded growth | journal 200 explicit entries, engineering memory 200, checkpoints 60, evidence 50 per checkpoint | the stores |
| No durable location | `installRuntimePersistence()` probes and reports `unavailable` instead of claiming durability | `plugins/runtimePersistence.ts` |

The **suspend → resume** pair is the actual graceful-degradation path: the mission can stop, keep
its state and its reason, and a later session can reconstruct it (see
`H1-19-RECOVERY-AND-CONTINUITY.md`).

## 4. What resource-awareness does *not* do yet

* There is **no runtime probe** of CPU/memory/disk before a mission starts. The numbers above were
  measured by hand for this document; nothing in the runtime reads them.
* There is **no adaptive model or token selection** — one model, fixed budgets.
* **No concurrency control.** Two engineering runs at once would each spawn a `tsc`; nothing
  prevents it.
* **No store compaction.** The file store rewrites the whole map on every write; with a 95 %-full
  disk that is a real risk once the map grows.
* **No pre-flight disk check** on the isolated-copy factory, which is what fills `.lelu-runtime`.

Recommendation for the next milestone, in order: a disk pre-flight on copy creation, a
`durability().fileBytes` reading surfaced to the operator, and store compaction — all cheap, all
directly motivated by the 95 % measurement.
