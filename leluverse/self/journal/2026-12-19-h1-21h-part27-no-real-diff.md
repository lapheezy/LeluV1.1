---
date: 2026-12-19
title: "H1.21H Part 26 fix — a run with no real diff is not offered for approval"
by: Freebuff
commits: ["622ebc1e", "67b722c4"]
playbooks: []
---

# 2026-12-19 — H1.21H Part 27: empty-diff approval bug

Run `internal-mxtotuwa-nmuaeg` reached awaiting approval on `plugins/integration/opencode.ts` with `(no diff)` because the revision restored the original bytes. The workflow built its list of changed files from the staged list and returned `awaiting-approval`, while the applier read the empty real diff and refused with `has no changed files to apply`.

Commit `622ebc1e` removes that disagreement. In `src/core/engineering/InternalEngineeringWorkflow.ts`, if `copy.diff(filesChanged)` is empty at the approval boundary, the run now ends `failed` with `error: "no real diff"`, no approval request, `filesChanged: []`, and records a `diff.empty` event. `tests/h1-21h-part26-empty-diff-approval.test.ts` reproduces the real run (a first edit, a failing test, then a revision that restores the original bytes) and fails on the old code with `awaiting-approval`. A second test confirms a real change still reaches awaiting approval. Focused tests 31/31 pass, typecheck exit 0. Later in the window, run `internal-mxtprc27-juixy5` reached awaiting approval with a real diff on `plugins/integration/opencode.ts`; one press of Approve and apply committed `67b722c4` (`replace(/\\/$/, "")` → `replace(/\\/+$/, "")`) without a reload, and the loop auto-started `internal-mxtpv1ay-pi1op0` with an empty task field and no button pressed. That auto run failed its checks on a bad edit to `chatExpand.ts`; a second manual run also failed on tests, so the clean auto-started awaiting-approval screenshot is still open. Evidence is under `docs/missions/h1.21h-part27/`.
