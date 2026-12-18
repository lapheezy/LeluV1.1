# WP07 — Bounded continuous execution and live UI wiring

**State: PASS — core loop, live workspace control, running state, hard limits and stop control.**

## Core
- `src/core/autonomy/ContinuousExecutionLoop.ts`: `runContinuousExecution`, `isResumable`, `describeContinuousStatus`.
  - Bounded cycles without a new prompt; hard cycle limit (default 6, max 50); consecutive-failure limit (default 2); stop on `done` / `paused` / `blocked` / `failed`.
  - Pause reasons include `approval` and `sign-in`.
  - Snapshot persisted after every cycle through an injected `persist` callback; `resumeFrom` resumes.
- `tests/cosmos-infinite-continuous-loop.test.ts`: 6/6 pass.

## Live wiring
- `CosmosWorkspace.tsx`: new `ContinuousWorkControl` in the workspace header (`[data-continuous-loop]`):
  - "Start bounded work" runs the real loop (`maxCycles: 6`, `maxConsecutiveFailures: 2`) against the live workspace state.
  - Each cycle writes a checkpoint snapshot to `localStorage` key `lelu.continuous.loop.v1`, and the UI shows status/cycle/detail (`data-loop-status`).
  - "Stop continuous work" sets the stop flag; the next cycle returns a paused outcome ("Stopped by the user").
- Live real-app screenshot: `docs/missions/cosmos-infinite/evidence/wp07/01-continuous-loop-running.png` shows "Working in bounded cycles · cycle 3 · Cycle 3: workspace present" with the "Stop continuous work" button.
- Live check after completion: status `completed`, text "Completed · cycle 4 · Checked workspace in 4 bounded cycles"; restarting showed running at cycle 3.
