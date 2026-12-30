# Mission 44.4 — The Ten Inherited Test Failures

Baseline: the full suite recorded by Mission 44.3 on this same commit
(`docs/missions/evidence/mission-44-3/sync-full-test.log`): **3,654 tests, 3,611 passed, 10 failed,
33 skipped, 611.8 s**. Those ten also reproduced on `808b41b8` (the theme head), so none was introduced by
the reconciliation.

Rule applied: each failure was reproduced, its cause measured, and only then classified. No test was
deleted. No assertion was weakened to make a run green — where an assertion was rewritten, the new one
covers the behaviour that exists now, and the cause is stated below.

| # | Test | File | Root cause | Class | Change |
| --- | --- | --- | --- | --- | --- |
| 1 | “GenesisInterface does not render the placeholder overlay UI” | `tests/genesis-interface.test.tsx` | **Existing defect.** `CoreChat` called `createPortal(…, document.body)` during render; a non-DOM render throws `ReferenceError: document is not defined` | real bug | guarded the portal target |
| 2 | “GenesisInterface renders interactive controls for the living scene” | `tests/genesis-interface.test.tsx` | Same crash, then a second one in `CosmosWorkspace` (`document.querySelector` during render), then **obsolete assertions** (`data-lelu-home`, “Infinite Library”, “Notifications” expected on the interface root) | real bug + obsolete assertion | second guard; assertions moved to the unified root + the components that actually mount the home |
| 3 | “no workflow hands a provider credential to a build” | `tests/credential-exposure.test.ts` | **False positive.** The matcher required `${{ secrets.X }}` exactly; `forge.yml` writes `${{ secrets.MESHY_API_KEY \|\| secrets.MESHY_API }}`, so the fallback alias was read as a credential in a build | test defect | parse `\|\|` alternatives; apply the provider-secret rule to workflows that build the client (`bun run build`, `vite build`) and the `VITE_*` inlining rule to all |
| 4 | “the three sources are ordered per component, not per source” | `tests/foundry.test.ts` | **Environment.** The locator was told the workspace is the *parent* of the checkout (`path.resolve(ROOT,"..")`); the sources live inside it, so the Meshy baseline was “missing” and `meshy.usable` false | environment/test data | `workspace: ROOT` — the files are at `leluverse/assets/...` and `artifacts/...` |
| 5 | “the coat and catsuit handbags are their own nodes” | `tests/foundry-m25c.test.ts` | **Obsolete assertion.** M25 round 3 moved the purses into the wardrobe: each bag is its own item, its own GLB, its own node, carried on `RightHand`. The look meshes no longer contain them (measured: v046 33 nodes, v047 35 nodes, zero bag nodes) | obsolete assertion | the test now reads `wardrobe.json`, checks the bag slot/bone/look and the node name in the bag's own GLB |
| 6 | “the Universe composer passes documents to GenesisChat's real send path” | `tests/mission11-integration.test.ts` | **Stale implementation probe.** Text preview moved to the one shared attachment pipeline: `attachments.ts` has `preview = (await file.text()).slice(0, 800)` | obsolete assertion | asserts the shared importer + that pipeline + `files: attachedFiles` |
| 7 | “each chat window owns one expandable control tab” | `tests/mission11-integration.test.ts` | **Stale implementation probe.** The bespoke `ContextMenu` became the shared `CircularControl` with `ariaHasPopup` — the component's own comment says so | obsolete assertion | asserts `CircularControl` + `ariaHasPopup` + the `aria-haspopup` in the one interaction component |
| 8 | “V2's committed evidence matches the source as it is now” | `tests/neural-multiverse.test.ts` | **Stale generated evidence.** The committed graph has 74 subsystems; the source has 75 (the theme line added `src/core/experience`); edges 450 → 458 (1.8 %, inside the 10 % tolerance, but node ids must match exactly) | stale artifact | regenerated with the project's own generator (`npx tsx scripts/neural/build-cognitive-architecture.ts`) |
| 9 | “skipping is a remembered, first-class answer” | `tests/supabase-config.test.ts` | **Obsolete assertion.** The blocking “Continue without an account” dialog was deliberately removed (documented in `LeluSignInGate.tsx`: its backdrop was measured swallowing every press). With no question there is nothing to remember | obsolete assertion | asserts the current contract: nothing is asked when no one can sign in, and no skip flag is written |
| 10 | “she changes on her own by occasion, and keeps a look a person chose” | `tests/outfit-switching.test.ts` | **Live-state coupling.** The fixture copies her manifest, whose `currentLook` is runtime state the running app writes. With the dev server up she was already in the night look, so `tick()` had nothing to change and the test failed; the same commit passes with no app running | test isolation | the fixture pins its own starting look and documents why |

## Proof for #10 (the only one that needed a reproduction)

1. With the app stopped, `tests/outfit-switching.test.ts` → 3/3 pass.
2. Set the real manifest's `currentLook` to `home_laidback3` (what the running app had written):
   the suite failed exactly as recorded (`actual: undefined, expected: 'home_laidback3'`, line 79).
3. With the fixture pinning `currentLook = "camo_repaired"` and the manifest still set to
   `home_laidback3`, the file → **3/3 pass**.

The manifest was restored afterwards (`git status` clean under `leluverse/assets`).

## What the ten have in common

Seven of ten were **tests describing an older implementation**, not defects in the product: the UI moved
from bespoke controls to shared ones, the preview moved into the attachment pipeline, the bags moved into
the wardrobe, the sign-in dialog was removed on measured grounds, the architecture evidence needed its
generator. One was a **real bug** hiding behind an awkward test (portals without a DOM). One was
**environment data**. One was **test isolation against live runtime state**.

The pattern worth keeping: a test that asserts *implementation text* (a variable name, a component name)
breaks on every honest refactor, while a test that asserts *behaviour* survives it. The rewritten
assertions keep the behavioural half of each claim.

## Result after the work

| Run | Tests | Pass | Fail | Skipped |
| --- | --- | --- | --- | --- |
| Baseline (44.3, same commit) | 3,654 | 3,611 | 10 | 33 |
| This mission (final run) | see `MISSION-44-4-REPORT.md` §4 | | | |
