# H1-26 directed objective (provenance: Freebuff, not her)

Her own discovery was refused twice by her validator, so there is no self-selected
objective to execute. This directive exists so the implementation stage can be
measured honestly instead of skipped. It is passed through the harness's
`--directive` path, which records provenance as `directed`: she did not select it.

## Directive

In `src/core/selfdev/IndependentEngineeringCycle.ts`, `parseDiscovery` accepts a
discovery whose `investigationTargets` are all invented paths. The list is
filtered against the real inventory and then sliced, but an empty result is never
refused, so a discovery that names no real file is accepted and `plan` receives
no files to read. Refuse a discovery that names no real investigation target,
the same way an invented evidence citation is refused, and prove it with a test
in `tests/h1-21-independent-cycle.test.ts`.
