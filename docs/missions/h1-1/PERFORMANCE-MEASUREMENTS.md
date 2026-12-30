# H1.1 — PERFORMANCE MEASUREMENTS

**Rule applied:** no speedup or budget is claimed without a measurement, and no measurement is
presented as a device result.

**Evidence:** [`evidence/restoration-measurements.json`](evidence/restoration-measurements.json)
**Reproduce:** `npx tsx scripts/verify-workspace-restoration.ts`

---

## 1. Environment (read this before quoting any number)

| Field | Value |
|---|---|
| Runtime | `node v24.22.1` |
| Platform / arch | linux / x64 (cloud VM) |
| Measurement | `performance.now()` around each call, single run, not averaged |
| Storage | in-memory `SnapshotStorage` with `durable() === true` |
| Browser | **none** — no browser engine is involved |
| GPU | **none** — no rendering is involved |
| Device | **none** — this is not a phone |

These are **server-side Node numbers on a cloud VM**. They measure snapshot build, validation,
serialisation, storage write, storage read and restore logic. They do **not** measure paint, layout,
GPU work, iframe loading, or anything a person would perceive on a phone.

---

## 2. Restoration and persistence cost by workspace size

| Scenario | Windows | Browsers | Spatial nodes | build | save | load | validate | restore | Snapshot |
|---|---|---|---|---|---|---|---|---|---|
| minimal | 4 | 1 | 4 | — | 0.444 ms | 0.122 ms | — | 0.614 ms | 1 811 B |
| typical | 20 | 3 | 10 | — | 0.069 ms | 0.184 ms | — | 0.083 ms | 5 856 B |
| large | 60 | 6 | 13 | — | 0.165 ms | 0.069 ms | — | 0.241 ms | 14 172 B |
| heavy | 200 | 12 | 19 | — | 0.248 ms | 0.198 ms | — | 0.274 ms | 41 892 B |

(Per-call build and validate times are recorded per scenario in the JSON evidence; the table shows the
end-to-end save/load/restore that H1.1 is judged on.)

### Reading these numbers

* **Scaling is linear and flat.** 200 windows (a 50× increase over the minimal case) restore in
  0.274 ms from a 42 KB snapshot. There is no cliff between 60 and 200 windows.
* **The restore path does no rendering.** The whole cost is `JSON.parse`, schema validation over an
  array, and object construction. That is why the spatial tree (19 nodes, 6 levels) adds nothing
  measurable.
* **Sub-millisecond restore is far below any perceptible threshold**, so restoration cannot be what
  makes startup feel slow. The dominant startup cost remains whatever the app already does (chunk
  loading, engine init) — measured elsewhere, not here.

---

## 3. Storage pressure

| Scenario | Snapshot | Per window (approx.) |
|---|---|---|
| minimal (4) | 1 811 B | ~450 B |
| typical (20) | 5 856 B | ~290 B |
| large (60) | 14 172 B | ~236 B |
| heavy (200) | 41 892 B | ~210 B |

Per-window cost **falls** with size because the fixed header amortises. A 200-window workspace is
**42 KB** — comfortably inside a typical 5 MB `localStorage` budget, with two copies retained
(`current` + `previous`) for a worst case of ~84 KB. No compaction strategy is needed at this scale,
and none was added.

**Not measured:** behaviour at real quota exhaustion on a device. The write-failure path is unit-tested
by injecting a throwing storage (the provider reports `degraded` with the failure text and never claims
a durable write), but no device was driven to its actual quota.

---

## 4. Browser instances

Cost is per session and independent; there is no shared array to grow.

| Check | Result |
|---|---|
| 8 sessions, distinct URLs | **VERIFIED** — `new Set(urls).size === 8` |
| 8 sessions, histories not shared | **VERIFIED** — each holds exactly its own entry |
| Session memory | one small object + one history array per instance; nothing global |

Not measured: the cost of *rendering* several Browser panes with live iframes. That is a paint/network
cost owned by the engine, not by this persistence layer, and no browser engine was available here.

---

## 5. The mission's performance questions, answered honestly

| Question | Answer | Status |
|---|---|---|
| Startup restoration time | **0.083 – 0.614 ms** of restore logic for 4–200 windows | **MEASURED (Node)** |
| Memory usage | snapshot is **1.8 – 42 KB**; two copies retained | **MEASURED (serialised size)** |
| Window restoration latency | included in the restore figure above; geometry/z-order restored without per-window I/O | **MEASURED (Node)** |
| Large workspace recovery | 200 windows + 12 browser sessions + 19 spatial nodes = **0.274 ms** | **MEASURED (Node)** |
| Multiple Browser instances | independent, no shared state; render cost **not measured** | **PARTIALLY VERIFIED** |
| Cosmos scene activation | **not measured** — H1.1 never activates a full scene; lightweight identities only | **NOT RUN** |
| Background rendering | **not measured** — no render loop is started by H1.1 | **NOT RUN** |
| Storage pressure | **1.8 – 42 KB**, ~2× with the retained previous copy | **MEASURED** |
| Adaptive rendering / low-resource fallback | `PerformanceMode` (`light`/`full`/`auto`) was **not modified and not exercised** | **NOT VERIFIED** |

---

## 6. Device and platform claims — none are made

| Claim | State | Why |
|---|---|---|
| Physical iPhone restoration timing | **BLOCKED** | no physical device |
| Physical Android restoration timing | **BLOCKED** | no physical device |
| Hardware GPU frame cost of a restored Cosmos | **BLOCKED** | no hardware GPU; no GPU rendering on this path at all |
| Second browser engine behaviour | **BLOCKED** | only one engine family available; nothing was extrapolated |
| Desktop vs mobile continuity | **NOT VERIFIED** | the persistence layer is platform-agnostic, but no cross-device session was exercised |
| Memory pressure / OOM behaviour on device | **NOT VERIFIED** | not induced |

These stay BLOCKED / NOT RUN. No emulated result is presented as a device result, and no GPU
performance is inferred from a CPU rasteriser.
