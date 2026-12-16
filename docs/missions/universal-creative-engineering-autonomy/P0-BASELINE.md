# Universal Creative & Engineering Autonomy — P0 Baseline

**Status: P0 baseline recorded. No product code was changed.**

## Preflight

| Item | Value |
| --- | --- |
| Required base | `d92ec0c6b9cedf209b175d9b7c0549190faf9e92` (`integration/m16-3-wp05-reconciliation`) |
| Local HEAD at start | `d92ec0c6b9cedf209b175d9b7c0549190faf9e92` |
| Local branch at start | `freebuff/03d84718c8a2f416c3834644` |
| Working tree before edits | clean (`git status --porcelain` empty) |
| Mission branch created | `mission/universal-creative-engineering-autonomy` |
| Remote branch before push | absent (`git ls-remote --heads origin mission/universal-creative-engineering-autonomy` empty) |
| Node / npm / Python | v24.22.1 / 11.19.1 / 3.12.3 |
| Hardware | 4 CPU, 15 GiB RAM, no GPU |
| Dependencies | `npm ci` exit 0 |

The HEAD matched the approved base. No reconciliation stop was needed.

## Baseline checks

| Check | Exit code | Result |
| --- | --- | --- |
| `npm ci` | 0 | Dependencies installed from `package-lock.json`. npm warned that `esbuild` and `sharp` install scripts were not approved by the allowScripts policy. |
| `npm run typecheck` (`tsc -b --force`) | 2 | **9 TypeScript errors** in 3 flagship files. |
| `npm test` | 1 | **4,186 tests**: 4,138 pass, 15 fail, 33 skipped, 0 cancelled, 0 todo. Duration 665,515.94 ms (11 min 5.5 s). |

Evidence files are in `docs/missions/universal-creative-engineering-autonomy/evidence/00-baseline/`:

- `preflight.txt`
- `npm-ci.txt`
- `typecheck.txt`
- `test.txt` (793,073 bytes)
- `test-exit.txt` (value `1`)
- `baseline.json`

## Pre-existing typecheck errors (base `d92ec0c6`)

1. `src/core/projects/flagship/Specification.ts(982,9)`: `basisCoverage` misses the `computed` key in `Record<Basis, number>`.
2. `src/core/projects/flagship/TestChecks.ts(104,34)`, `(128,28)`, `(168,11)`: reads `spec.fits`, but `ProductSpecification` declares `toleranceStacks`.
3. `src/core/projects/flagship/TestChecks.ts(104,51)`, `(169,16)`, `(170,13)`: implicit `any` on `stack` because `spec.fits` is missing.
4. `src/core/projects/flagship/TestChecks.ts(169,53)`: reads `buildToleranceStack(stack).verdict`; the value returned by `buildToleranceStack` has no `verdict`.
5. `src/core/projects/flagship/spec/PendantSpecification.ts(1767,3)`: object literal contains `fits`, which is not in `ProductSpecification`.

These errors exist before any mission edit. They must be repaired before the mission's own typecheck can be called clean.

## Pre-existing test failures (base `d92ec0c6`)

Full details and stack traces are in `test.txt` lines 8164 onward. The 15 failures include the parent test and two subtests of `tests/streaming-persistence.test.ts`:

- `tests/credential-exposure.test.ts`: no workflow hands a provider credential to a build (`contabo-provider-env.yml` flags `secrets.LELU_VPS_SSH_KEY`).
- `tests/foundry-m25c.test.ts`: the coat and catsuit handbags are their own nodes (`bronze_lotus_bag` missing).
- `tests/foundry.test.ts`: the three sources are ordered per component, not per source (missing `v005_faceshapes_mvwaqbim/lelu.glb`).
- `tests/genesis-interface.test.ts`: GenesisInterface does not render the placeholder overlay UI; GenesisInterface renders interactive controls for the living scene (both: `document is not defined` at `CoreChat.tsx:189`).
- `tests/h1-4-internal-engineering.test.ts`: a model that chooses a path outside `src/` or `tests/` fails without writing anything (error message changed).
- `tests/` multi-chat/Genesis: the Universe composer passes documents to GenesisChat's real send path; each chat window owns one expandable control tab (source checks).
- `tests/neural-architecture.test.ts`: V2's committed evidence matches the source as it is now (requires `npx tsx scripts/neural/build-cognitive-architecture.ts`).
- `tests/self-change-awareness.test.ts`: journal entries are well-formed and name playbooks that exist (existing H1-58 round 33 journal names missing `h1-58-cast-shoulder-sheet.json`); every playbook step is runnable or an explicit instruction, and its script exists (one existing playbook JSON has no `steps` array).
- `tests/streaming-persistence.test.ts`: the deltas do land, on their own, without anyone flushing; a finished turn is durable immediately, not in 250ms; and the parent test `streaming writes are coalesced, and a finished turn is durable`.
- `tests/supabase-config.test.ts`: skipping is a remembered, first-class answer (missing `/lelu\.auth\.skipped/` in `LeluSignInGate`).

No failure in the new mission folder caused any of these failures. New code and evidence added after P0 must not add failures. Existing other-chat journal/evidence files were not changed.

## Next piece

P1 — capability catalog, discovery, and agent capability scopes, including repair of the 9 pre-existing flagship type errors before new checks are measured. No paid provider, no sign-in, no mocked executors.
