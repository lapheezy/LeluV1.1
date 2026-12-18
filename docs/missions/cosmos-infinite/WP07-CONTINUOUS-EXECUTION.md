# WP07 — Bounded continuous execution

**State: PASS for the bounded loop core and its safety rules (tests); NOT YET WIRED to a live workspace control in this pass.**

## What exists
- `src/core/autonomy/ContinuousExecutionLoop.ts` (`runContinuousExecution`, `isResumable`, `describeContinuousStatus`).
  - Runs bounded work cycles without a new prompt; each cycle is supplied by the existing task/autonomy runtime.
  - Hard cycle limit (default 6, max 50), consecutive-failure limit (default 2), and stop on `done` / `paused` / `blocked` / `failed`.
  - Pause reasons include `approval` and `sign-in`, with visible status text ("Paused — sign-in needed", "Paused — waiting for approval").
  - Persists a snapshot after every cycle through an injected `persist` callback (TaskEngine checkpoint / KvStore seam) and resumes from `resumeFrom`.
  - Reuses `TaskEngine`, `AutonomousExecutionRuntime` and `AgentCognitionRuntime` as the step executor; no new agent framework, no LangGraph/LangChain/Anthropic, no paid API.
- `tests/cosmos-infinite-continuous-loop.test.ts`: 6/6 pass (completion, approval/sign-in pause, failure bound, cycle limit, persist/resume, exception handling).

## Honest limit
- The loop core is tested, but no new live UI control or live multi-cycle run in the cloud browser was captured for WP07. Existing `/api/autonomy/*` runtime endpoints were not exercised with a live plan in this pass. State for live UI wiring: NOT VERIFIED.
