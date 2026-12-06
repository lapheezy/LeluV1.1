# Advisor note 05 — pathway repairs before the c2 consumer migrations

Date: 2026-12-05
By: Freebuff (advisor)
Scope: infrastructure only. No objective was selected, no plan step was written,
no line of her implementation was written.

## What I read first

`c2.steps[2]` and `[3]` had failed with a green typecheck that named a different
result than the step claimed. The evidence (`evidence/c2/run-step3-a2.json`)
contains her edit agent's own words:

> the provided file window (lines 105-254) does not contain the import section
> ... or the specific local regex logic at line 273 ... I cannot generate a
> valid line-range edit.

and the labEngine attempt (`run-step2-a2.patch`):

```
-    const markers = countPattern(scanned, root, /\b(TODO|FIXME|XXX|not implemented|placeholder)\b/gi);
+    const markers = countTechnicalDebtMarkers(scanned);
```

`scanned` is an array of file **paths**; the helper takes source **lines**.
Both are context defects, not judgement defects: the facts needed to write the
edit correctly were missing from the prompt.

## Defects measured and repaired

1. **A named file without a line could not be anchored.** Step 2 named
   `plugins/labEngine.ts` but no line number, so `numberedWindow` anchored on a
   keyword median and showed lines 628-677 of a 1603-line file, while her own
   discovery evidence had located the marker at line 876. Repairs:
   - `numberedWindow` now also anchors on a measured `path:NNN` location, not
     only on the phrase "line N".
   - `scripts/h1-21/cycle.ts` adds `Measured location in this repository:
     <path>:<line>` to the step objective, taken from her own evidence bundle
     and only for the step's declared target. The location is evidence; the
     edit is still hers.
   Measured: labEngine window moved from 628-677 to 851-900, which covers 876.

2. **The export index carried names but not signatures.** `countTechnicalDebt-
   Markers` was imported and called with the wrong argument type because only
   its name was ever in front of her. The index now prints the real declaration
   line (`export function countTechnicalDebtMarkers(lines: string[]): number`).

3. **The index never covered the module the objective named.** It scanned only
   `MODULE_HINT` paths (persistence/provider/journal/...), so
   `src/core/utils/technicalDebt.ts` was invisible. It now scans the files she
   inspected first, then the persistence-shaped modules.

## What I did not do

I did not choose the objective, edit `StudyAgentRouter.ts`, `SandboxFS.ts` or
`labEngine.ts`, or adjust her plan. Attempt counters were reset again
(`--reset-attempts`) because these runs failed on the pathway, and each reset is
written into `c2.interventions` with this note as its reason.

`tsc -p tsconfig.app.json` and `tsc -p tsconfig.node.json` both exit 0 after the
repairs.
