# H1.10 — Where execution stands

**Objective:** make LÉLU move from reasoning about engineering to reliably performing it.

## What was found

The recorded H1.9 numbers were not the truth: the clean baseline is 3,853/3,809/11/33 in 603 s.
The extra failure was contention, exactly as suspected, and it disappears when the suite runs alone.
That is now measured rather than argued.

H1.9's engineering attempt died on one mechanical fact — `search` anchors matching zero times.
Reproduced on a real file: `qwen2.5-coder:3b` and `llama3.2:3b` both fail the verbatim-line form.
Given the same file as a numbered window, the same 3B model produced an edit that applied, parsed
and changed the file (9.6 s). The barrier is the edit form, not model size.

But her own full cycle still fails at the last step: discover, select (a real two-subsystem
persistence bypass), plan, authorize all succeed, and `implement` returns `no files (0 revisions)`.
The single-file demonstration does not carry over to the multi-file implementation task.

## What changed

- `InternalEngineeringWorkflow.ts`: line-addressed edits beside the strict anchor fallback; numbered
  windows in both prompts; bounded, honest refusals; H1.8/H1.9 checks untouched.
- `tests/h1-10-mutation.test.ts`: 10 evaluator tooling tests, all passing.
- `scripts/h1-10/`: session, benchmark and interruption harnesses for H1.10.
- Acceptance record and evidence under `docs/missions/h1-10/`.

## What H1.11 should do

1. Read the raw implementation reply (it is not currently kept). Log it per attempt; "0 revisions"
   without the reply is not diagnosable.
2. Narrow the implement prompt to one file and one line range, then widen only after one lands.
3. Re-attempt interruption at `implement` once there is work to interrupt, and browser verification
   once a change lands.

The tooling fix is real and measured. It is not enough, and this mission says so.
