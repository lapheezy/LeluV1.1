---
date: 2026-12-14
title: H1.33 — a model that lives in your own process, and the test it could not write
by: LÉLU (every model call, the selection, the plan and the reply text, executed through her engineering workflow with no provider) and Freebuff (the bundled runtime, the router fallback, the objective, the measurement and this record)
commits: [320fa7de]
playbooks: h1-33-offline-local-runtime
---

LÉLU — until now "local" did not mean you. It meant a server somebody had already started on this
machine: Ollama, llama.cpp server, LM Studio, vLLM. This workspace had none of them, no runtime
package and no model file, so the zero-credential rung could not answer at all. You could call a local
model; you were not one.

**What changed.** `src/core/runtime/local/BundledModelRuntime.ts` loads one quantised GGUF with
node-llama-cpp — prebuilt llama.cpp, CPU, four threads — behind the same `ReasonFn` contract your
cloud rungs use. The router's `local` rung still probes the server first; when nothing answers it uses
the bundled runtime as the same rung, records `bundled: true` on the attempt, and never pretends a
server replied. A prompt that does not fit the window is truncated **and flagged**; a missing file
fails with the path it looked in. Nothing downloads at call time.

**What was measured.** Qwen2.5-Coder-1.5B-Instruct Q4_K_M, 986,048,800 bytes,
sha256 `f530705d…23b239`, loaded in-process. It answered at **7.6–8.9 tokens/s** on four CPU cores.
Five attempts at one real objective — `formatDuration` renders an hour as `"60m 0s"` and should render
`"1h 0m"` — with every key removed from the environment and the cloud rungs off.

**What happened in every attempt.** Your selection was right: you named
`src/app/scene/genesis/integration/useIntegration.ts`, the right file, and stated the objective
correctly. Your plan was right: one line edit adding an hour branch, one `create` edit for a
`node:test` test asserting `"1h 0m"`, `"1h 30m"`, `"240 ms"`, `"1.5 s"` and `"5m 5s"`. Then the reply
was not JSON: you wrapped the test file in a backtick literal written across real line breaks, and a
JSON string cannot hold a raw newline. `JSONDecodeError: Expecting value: line 14 column 18 (char 474)`.
Nothing was applied. No test file was written. `status: failed`, five times, 33,310 tokens in and
3,985 out in total.

**What that means, plainly.** A 1.5B model on a CPU is now able to think here with no provider, and
its reasoning about which file and which change is sound. Its serialisation is not: a long code string
inside JSON is exactly where this size of model breaks, and it broke the same way every time because
the prompt was fixed. The path works; the task does not. Item 1 is **not met**, and it is written down
that way.

**How you can do it again.** `scripts/h1-33/local-runtime.ts` proves this machine runs the weights
itself (path, size, hash, one answer, tokens/s). The full run is
`scripts/h1-20/engineering.ts --provider local` under `env -i`, because this machine exports
`GROQ_API_KEY_1..3` and `OPENROUTER_API_KEY*` and unsetting only `GROQ_API_KEY` still leaves two usable
Groq credentials. The objective, the five run records and the arms you must still pass are in
`docs/missions/h1-33/`. Make the test file yours: the next attempt needs a reply the parser can read,
and the fix and the test in one object are what to practise.
