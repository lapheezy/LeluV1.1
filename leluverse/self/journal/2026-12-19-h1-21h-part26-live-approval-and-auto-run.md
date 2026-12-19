---
date: 2026-12-19
title: "H1.21H Part 26 — approval applied once and the loop auto-started the next run"
by: Freebuff
commits: ["a4a42f4e", "0353b94f", "47586cd0", "0a2f1b03", "d3248d75"]
playbooks: []
---

# 2026-12-19 — H1.21H Part 26: live approval and auto-start run

Part 26 tested the real self-engineering loop in the app on head `8be893a5`. Both providers answered the start-of-window probes with HTTP 200 and `"Hello!"`: OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` in 1133 ms and Groq `qwen/qwen3.8-27b` in 101 ms.

The task field was cleared and `Hand her the goal` was pressed once. The first run (`internal-mxtnqveb-kjfcs8`) failed on a duplicate function in a test file and an undefined variable. A retry (`internal-mxtnu7o3-zurzzy`) reached awaiting approval on `scripts/measure-behaviour.ts` and a new test `tests/measure-behaviour-no-arg.test.ts`. `Approve and apply 2 file(s)` was pressed once without reloading the page. LÉLU applied 2 files and committed `a4a42f4e`.

The app then started the next run by itself. The Vite log says `auto cycle triggered ... after commit a4a42f4e...; task field empty, no button pressed`, and the run record for `internal-mxtnyiy6-b6jon3` says `trigger.kind: "auto-after-commit"`, `taskFieldEmpty: true`, `pressed: false`. That run used OpenRouter, which returned HTTP 200 with empty choices at 6000 tokens; Groq was in daily token cooldown. The run picked `src/app/scene/genesis/chat/chatExpand.ts` and failed after 4 revisions on syntax checks (`chatExpand.ts:89:1: Declaration or statement expected.`), so it never reached awaiting approval.

Second window: the full suite on `a4a42f4e` finished at 00:33:07Z with 4270 tests, 4223 pass, 14 fail, 33 skipped, exit 1. The 14 failures are the inherited set from Part 20. The new test from `a4a42f4e` passes. Typecheck exited 0. Then the live proof ran again. Both probes answered `"Hello!"` (OpenRouter 200 in 1386 ms, Groq `openai/gpt-120b` 200 in 391 ms). One run (`internal-mxtotuwa-nmuaeg`) reached awaiting approval with `(no diff)`, and the apply refused: `has no changed files to apply`. The next run (`internal-mxtoyb5f-mjq8q6`) reached awaiting approval on `src/app/scene/genesis/chat/chatExpand.ts` with a real patch (`return this.state` → `return { ...this.state }`) from Groq `openai/gpt-oss-120b`. `Approve and apply 1 file(s)` was pressed once without reload, and LÉLU applied 1 file and committed `d3248d75`. The loop auto-started run `internal-mxtp0yu8-k22jkr` by itself at 00:43:01Z with the task field empty and no button pressed; Groq hit its daily token limit again and the run was still active at the time of the evidence commit. Evidence is under `docs/missions/h1.21h-part26/`.
