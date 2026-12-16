# Universal Creative & Engineering Autonomy — P1 Report

**Status: P1 complete and pushed.** Code, tests, evidence and journal are in commit `46c07638badd85784dbc5f178e261f071e6151f2`. This report is a separate commit.

## Base

- Branch: `mission/universal-creative-engineering-autonomy`
- Parent: `b560a47d17b6f91273fcca7553d9e25228b691ba` (P0 baseline)
- Approved base: `d92ec0c6b9cedf209b175d9b7c0549190faf9e92`

## What changed

1. **Type repair (9 pre-existing errors, no casts or deleted checks)**
   - `Specification.ts`: `basisCoverage` initializes `computed: 0`.
   - `TestChecks.ts`: reads `spec.toleranceStacks`, and uses `buildToleranceStack(stack).computed.verdict`.
   - `spec/PendantSpecification.ts`: removes the invalid duplicate `fits` property while keeping `toleranceStacks`.
2. **Capability families and per-agent scope**
   - Added `src/core/tools/CapabilityFamilies.ts` with 21 families, exact overrides and prefix rules. Every one of the 279 registered tools resolves to at least one family; metadata is non-enumerable so existing registration-integrity checks stay unchanged.
   - `ToolRegistry` normalizes metadata; `ToolDispatcher` checks `request.capabilityScope` before consuming an approval and refuses out-of-scope tools with an explicit scope message. The unrestricted main runtime stays unchanged.
   - `AIRequest.capabilityScope` travels from `LeluAgent` through `AIService.delegate` and `ProviderResolver` into schema selection and dispatch.
   - Every template has an explicit job-fitting scope; custom agents get a conservative scope derived from their declared tools. Fashion Designer scope is `core, fashion, couture, creative, forge, product` and excludes engineering source-code tools. No template gets every family.
3. **Catalog and descriptions**
   - Reused `tools.catalog` and `CapabilityProfiles` as the catalog. `tools.catalog` now returns structured, scope-filtered tool metadata (families, risk, permissions, availability, permitted status, profile fields) and accepts `family` filtering.
   - `creative.build` description and profile limits list all nine builders: `gearbox, v8, cabin, molecule, circuit, cell, fabric, furniture, garment`.
4. **Hints and intent scoring**
   - Extended `FAMILY_HINTS` and intent-aware scoring for `creative.build`, `creative.modify`, `forge_*`, workshop/product concepts, and engineering source-code tools.
   - No registered `workshop.*` or `flagship.*` tool ids exist in this branch, so those names were not invented. Hints target the real `atelier.*`, `creative.*`, `asre.*` and `foundry.*` tools; prefix metadata is ready for future `workshop.*` / `flagship.*` ids.
5. **Security and gates unchanged**
   - `AutonomyGate`, `CapabilityActivation` and approval gates remain in force. `forge.approve` stays risk-3 and refused below the required autonomy level; scope does not lift it.
   - `/api/engineer` remains closed; no token, sign-in, or security change. Meshy remains paid and off.

## Verification (real runs)

`npm run typecheck` (`tsc -b --force`): **exit 0, 0 errors**.

| Run | Files / scope | Tests | Pass | Fail | Skipped | Exit |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Batch A | agent*, tool*, atelier, h1-29, P1, couture, workforce integrity | 147 | 147 | 0 | 0 | 0 |
| Batch B | creative*, forge* | 116 | 116 | 0 | 0 | 0 |
| Extra agent suite | asre-agent-tools, autonomy-bridge, delegation-durability, deploy-pull-agent, engineering-agent, live-agent, memory-hardening, memory-model, shaman-routing | 146 | 145 | 0 | 1 | 0 |
| Selection regression | cognition-context-routing, creation-studio, engineering command/workspace, environment*, interface, live-cognition, mission-continuity, repo-workforce-chat, runtime-integrity, world-tools | 131 | 131 | 0 | 0 | 0 |

**Total targeted: 540 tests, 539 pass, 0 fail, 1 skipped.** The 15 P0 failing tests were not run or modified for this piece and stay as recorded in `P0-BASELINE.md`.

New P1 integration test: `tests/p1-capability-scope.test.ts` (9 tests, all pass) drives the real `ToolDispatcher`, real `tools.catalog`, real `ToolRegistry` and real `ProviderResolver` loop.

### Negative tests and outcomes

- Out-of-scope `sandbox_read` for a fashion-scoped agent: **refused** with `outside this agent's capability scope` and `Nothing was executed`.
- Same out-of-scope call with an approval id: **refused before approval consumption**; approval cannot lift scope.
- Out-of-scope `sandbox_read` through the scripted `ProviderResolver` tool loop: **refused** with the scope message; engineering tools are not offered in the scoped request.
- In-scope `couture_design`, `couture_objects`, `atelier_project`, `creative_domains`, `creative_build`, `creative_modify` and `tools_catalog`: **executed**, returned structured `data`.
- `forge_approve` at autonomy level 2 with fashion scope: **refused** as not permitted at the current autonomy level.

### Catalog evidence

Saved in `docs/missions/universal-creative-engineering-autonomy/evidence/p1/`:

- `catalog.json` — real unscoped `tools.catalog` output: 279 of 279 registered tools.
- `catalog-fashion-designer.json` — real scoped output: 75 tools, no engineering source-code tools.
- `catalog-generation.json` — generation summary.
- `test-summary.json` — counts, exit codes and negative outcomes.
- `typecheck.txt` and targeted test logs.

## Remaining

- P1 scope is complete.
- The vest benchmark acceptance is blocked on the accepted H1-59 SHA from the user.
- The 15 pre-existing P0 test failures remain untouched for the final report.
