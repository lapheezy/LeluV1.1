---
date: 2026-12-16
title: Universal autonomy P1 — capability scope and catalog
by: Buffy
commits: b560a47d
playbooks:
---

I repaired the 9 pre-existing flagship type errors without casts or deleted
checks: `basisCoverage` now initializes `computed`, `TestChecks` reads
`spec.toleranceStacks`, and `buildToleranceStack(...).computed.verdict` is used.
`npm run typecheck` exits 0 with 0 errors.

I added `CapabilityFamilies` and non-enumerable family metadata on every
registered tool. Per-agent capability scopes now travel from agent templates
through `AgentStore`, `AIService.delegate`, the `AIRequest`, schema selection
and the real dispatcher. Scope is checked before approval consumption, so a
human approval can lift autonomy but never an agent's scope. All templates
have explicit fitting scopes; the Fashion Designer gets core, fashion, couture,
creative, forge and product, and no engineering source-code tools. The main
LÉLU runtime remains unscoped and backward compatible.

`tools.catalog` now returns structured, scope-filtered catalog rows with
families, permissions, risk, availability, permitted status and profiles. The
stale `creative.build` description and profile list all nine builders:
gearbox, v8, cabin, molecule, circuit, cell, fabric, furniture, garment.
`FAMILY_HINTS` and intent scoring cover creative build/modify, forge tools,
atelier/workshop/flagship concepts and engineering tools. There are no
registered `workshop.*` or `flagship.*` tool ids yet; hints target the real
`atelier.*`/`creative.*`/`asre.*`/`foundry.*` tools and prefix metadata is
ready for those future ids. AutonomyGate, CapabilityActivation and
`forge.approve` remain unchanged and gated; `/api/engineer` and Meshy stay off.

The real-dispatcher proof is in `tests/p1-capability-scope.test.ts` and
`docs/missions/universal-creative-engineering-autonomy/evidence/p1/`:
catalog.json has 279 unscoped tools; the Fashion Designer catalog has 75 and
excludes engineering tools; out-of-scope `sandbox_read` is refused both
directly, through the ProviderResolver loop and even with an approval id,
while in-scope couture, atelier, creative build/modify and catalog calls
execute and return structured data. Targeted runs passed 540 tests (539 pass,
1 skipped, 0 failed) plus typecheck exit 0. The 15 recorded P0 failures were
not touched. Next: vest acceptance needs the accepted H1-59 SHA, and the
remaining scope/hints work is done.
