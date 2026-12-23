# Checkpoint WP07 update

- Live wiring added in `CosmosWorkspace.tsx`: `ContinuousWorkControl` (`[data-continuous-loop]`) with Start/Stop, persisted checkpoints (`lelu.continuous.loop.v1`), visible status/cycle/detail.
- Live picture: `evidence/wp07/01-continuous-loop-running.png` shows running cycle 3 and Stop button.
- Core tests 6/6; hard limits (maxCycles 6, maxConsecutiveFailures 2) and stop on sign-in/approval/blocked kept.
