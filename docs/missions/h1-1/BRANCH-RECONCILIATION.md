# H1.1 — BRANCH RECONCILIATION

**Mission:** H1.1 · Persistent Workspace Identity & Restoration
**Branch created:** `mission/h1-1-persistent-workspace-foundation`
**Starting commit:** `83bf4f59` (`origin/mission/supabase-recalibration`)
**Verified on:** 2026-11-29, against a direct `git fetch origin '+refs/heads/*:refs/remotes/origin/*' --prune`.

Branch truth was established before any source file was touched. Nothing here is inferred from
the absence of a tracking ref, and every hash below came from `git rev-parse` on a fetched ref.

---

## 1. The references in the brief, verified

| Reference | Documented HEAD | Verified remote HEAD | Match |
|---|---|---|---|
| `claude/wp21-multi-theme-graphics-engine` | `52dc037a` | `52dc037a` | yes |
| `mission/supabase-recalibration` | `83bf4f59` | `83bf4f59` | yes |
| `mission/44-4-post-reconciliation-validation` | `cd9da722` | `cd9da722` | yes |
| `mission/44-3-operational-reliability` | `e2b581e9` | `e2b581e9` | yes |
| `docs/acceptance/v1-acceptance-audit-2026-11-29/REPORT.md` | — | present (blob `28e538a582d5`) | yes |
| `docs/missions/H1-DEVICE-PLATFORM-FOUNDATION.md` | — | present (blob `557d9978671c`) | yes |
| `mission/44-8` (bare name) | — | **no such branch** | see §5 |

All four code references verify exactly at their documented hashes. The H1 brief and the V1 audit
are **byte-identical** (same blob hashes) on `wp21`, `44-3`, `44-4`, `supabase-recalibration` and
`44-6-identity-security-persistence`.

The canonical branch is `origin/main` at `f354012a`, which is also the tip of
`integration/lelu-four-workforce-consolidation`. There is no `origin/HEAD` symref.

---

## 2. Verified ancestry

Every branch below was checked with `git merge-base --is-ancestor`, not by date.

```
origin/main  f354012a
 └── claude/mission-44-9-chat-universe            38517ccb   (+15 vs main)
      └── claude/wp21-multi-theme-graphics-engine  52dc037a   (+97 vs main)   ← V1 audit head, H1 brief
           └── mission/44-3-operational-reliability e2b581e9  (+106)
                ├── mission/44-4-post-reconciliation-validation  cd9da722  (+108)
                │    └── (sibling of the line below)
                └── mission/supabase-recalibration               83bf4f59  (+109)
                     └── mission/44-6-identity-security-persistence cbb2a80e (+111)
```

Containment, as measured:

* `wp21` is contained in `44-3`, `44-4`, `supabase-recalibration`, `44-6-identity`.
* `44-3` is contained in `44-4`, `supabase-recalibration`, `44-6-identity`.
* `supabase-recalibration` is contained **only** in `44-6-identity`.
* `44-4` and `supabase-recalibration` are **siblings**: both descend from `44-3`, neither contains the other.

A second, separate line exists that does **not** descend from `main`'s tip:

```
543da7c8  (an ancestor of main, 463 commits behind it)
 ├── mission/44-5-conversational-reliability         fd9169d7  (+6,   −463)
 ├── mission/44-6-conversational-resilience          9251a804  (+8,   −463)
 ├── mission/44-7-claim-integrity                    ffc86419  (+12,  −463)
 ├── mission/44-8-memory-governance-continuity       a141c81e  (+16,  −463)
 └── integration/m16-3-wp05-reconciliation           85000c80  (+1,   −463)  ← the session's starting branch
```

These five are **not** ancestors of `main` and **not** descendants of the H1 line. They are
preserved, untouched, by this mission.

---

## 3. Which ancestor, and why

The H1 brief states its own starting point:

> **Branch to start from:** the V1 audit head on `claude/wp21-multi-theme-graphics-engine`
> (never from `main`, never by resetting the branch).

That fixes `wp21` `52dc037a` as the floor. Three further facts decided the actual base:

**Fact 1 — §4 of this mission requires a persistence-provider stack that does not exist on `wp21`.**
Measured with `git ls-tree` on each candidate for `src/core/persistence/*`:

| File | main | wp21 | 44-3 | 44-4 | supabase-recalibration | 44-6-identity |
|---|---|---|---|---|---|---|
| `PersistenceProvider.ts` | — | — | — | — | **yes** | yes |
| `LocalPersistenceProvider.ts` | — | — | — | — | **yes** | yes |
| `SupabasePersistenceProvider.ts` | — | — | — | — | **yes** | yes |
| `defaultProviders.ts` | — | — | — | — | **yes** | yes |
| `src/core/identity/IdentityContext.ts` | — | — | — | — | **yes** | yes |
| `src/core/identity/SupabaseIdentityProvider.ts` | — | — | — | — | **yes** | yes |
| `domainInventory.ts` | — | — | — | — | — | yes |

The identity provider, admission policy, persistence provider, local provider and Supabase adapter
that §4 asks for exist **only** on `supabase-recalibration` and its descendant `44-6-identity`.

**Fact 2 — `supabase-recalibration` already contains the V1 audit head.** `wp21` `52dc037a` is an
ancestor of `83bf4f59`, and the H1 brief and V1 audit blobs are identical on both. Starting from
`supabase-recalibration` therefore satisfies the brief's instruction *and* supplies §4, with no
merge of unrelated branches.

**Fact 3 — `44-4` contributes no prerequisite code.** Its two unique commits (`f6dce50f`,
`cd9da722`) are validation: docs, evidence screenshots, `measurements.json`, probe scripts, a
regenerated `cognitiveArchitecture.generated.json`, and two small source guards (§4).

### Decision

**`mission/h1-1-persistent-workspace-foundation` starts at `83bf4f59`.**

It is the newest commit that contains *all* of: the H1 brief, the V1 audit, `44-3`, `44-9`, and the
complete persistence-provider stack this mission is required to build on.

`44-4` and `44-6-identity` are **not** merged. Neither is a prerequisite for H1.1, and merging
siblings to flatten history is exactly what the mission forbids.

---

## 4. What was inherited from Mission 44.4, and why

While establishing a green baseline, two **pre-existing** failures surfaced on this base. They were
confirmed pre-existing by checking out `83bf4f59` in a separate worktree and running the suite there:

```
✖ GenesisInterface does not render the placeholder overlay UI   ReferenceError: document is not defined
✖ GenesisInterface renders interactive controls for the living scene   ReferenceError: document is not defined
```

`mission/44-4` had already fixed exactly these two defects (`f6dce50f`, "Prove the merged system
works together, and fix what stops it proving it"). Rather than leave a known-broken base or
re-derive the same answer, this branch carries **three** of 44.4's lines, attributed in place:

| File | Change | Provenance |
|---|---|---|
| `src/app/scene/genesis/home/CoreChat.tsx` | `if (typeof document === "undefined") return null;` before the portal | 44.4 `f6dce50f` |
| `src/app/scene/genesis/home/CosmosWorkspace.tsx` | guard before `document.querySelector` | 44.4 `f6dce50f` |
| `tests/genesis-interface.test.tsx` | assert the unified workspace instead of `data-lelu-home` in static markup; assert CosmosHome/CoreChat are mounted with real controls | 44.4 `f6dce50f` |

The test change is **not** a weakening. CosmosHome portals into the DOM, so a server render
structurally cannot contain its markup; 44.4's version replaces an unsatisfiable runtime assertion
with a satisfiable one **plus** source-level assertions that the home and its controls really exist.
The original file fails both tests on `83bf4f59`; this branch passes both.

---

## 5. Mission 44.8 and the documented conflicts

**The branch is `mission/44-8-memory-governance-continuity` at `a141c81e`.** The bare name
`mission/44-8` in the brief does not resolve; this is the only match after a full fetch.

Its position is: `+16 / −463` against `main`, branched from `543da7c8`. It does **not** contain the
H1 brief, the V1 audit, `wp21`, `44-3`, `44-4`, or the persistence-provider stack.

### The "six conflicts" — reported honestly

No artifact enumerating exactly **six** conflicts involving Mission 44.8 could be located. Every
document on that branch containing the word "conflict" was listed and read. The two candidates are:

**A. `docs/audit/INTEGRATION_CONFLICT_REPORT.md`** — a categorical conflict report, not a six-item
list. It documents:

*§1 Repository-level (5 branch collisions)* — `claude/avatar-3d-world` (207 ahead / 1178 files),
`claude/master-integration` (236 ahead / 1290 files), `claude/cosmos-chat-experience-z6xja0`
(210 ahead / 1156 files), `claude/lelu-interface-control-d2sfdl` (23 ahead / 132 files), and every
live `freebuff/*` worktree. Resolution in all five cases: *not merged, not rebased, not
cherry-picked.*

*§2 Architectural (7 rejected integrations)* — LiveKit Agents as orchestration, `browser-use` as a
second automation system, `@pmndrs/xr` as a new XR engine, a separate device dashboard, Device Bridge
code inside the repo, a second Neko install, a new voice pipeline. All rejected or deferred.

*§3 Factual brief-vs-code (4)* — "Anthropic-first" vs the measured Groq-first order; Neko
"connectivity verification" vs a status probe; ReplayKit with no macOS/iPhone; native companion apps
that do not exist.

*§4 "Do not touch" checkpoint list (7 files)* — `src/App.tsx`, `GenesisCore.tsx`,
`GenesisWindowFrame.tsx`, `GenesisV2Scene3D.tsx`, `AIService.ts`, `AIRuntime.ts`, `Environment.ts`.

**B. `docs/missions/MISSION-44-8-MEMORY-GOVERNANCE-CONTINUITY-CLOSURE.md`** — here "conflict" means a
*memory-record state* (`current / historical / stale / conflicting / superseded / incomplete`), i.e.
provenance semantics, not repository conflicts.

**Conclusion.** The six-conflict framing does not correspond to an artifact on
`mission/44-8-memory-governance-continuity`. What exists is (A) a categorical conflict report whose
binding content is *"these branches are not merged"*, and (B) memory-record conflict states that are
a different subject entirely. This is reported rather than reconstructed, and no merge of 44.8 was
attempted. Its work remains preserved and unmerged.

**Relevance to H1.1:** none of 44.8's modules (`src/core/memory/MemoryProvenance.ts`,
`governance/StandingInstructions.ts`, `continuity/WorkContinuity.ts`, `memory/MemoryObservability.ts`)
exist on this base, and H1.1 does not require them. H1.1's own conflict vocabulary —
`conflict-detected` in `describeSyncState` — is defined independently in
`src/core/workspace/WorkspaceRestoration.ts`.

---

## 6. Can the Supabase recalibration be integrated without disturbing Cosmos or Chat Universe?

**Yes — it is the base, not an integration.** At `83bf4f59` the recalibration is already merged onto
the WP21/Cosmos line: commit `4cb15095` merges `claude/wp21-multi-theme-graphics-engine` into
`mission/44-3-operational-reliability`, and `29cd2f5a` records that "the theme line moved". The
Cosmos theme system (`WorldStore`, `ThemeFamilies`, `cosmosTheme`) and the Chat Universe
(`MultiChatStore`, `ThreadObjects`) are present and untouched by H1.1.

H1.1 adds **no** cloud dependency. Supabase remains one registered provider behind
`PersistenceProvider`; with no project configured, the registry still reports a usable local provider
and the cloud half as `unconfigured`.

---

## 7. Unmerged work preserved

Nothing was reset, rebased, force-pushed or deleted. Specifically preserved and **not** merged:

| Branch | HEAD | State |
|---|---|---|
| `claude/wp21-multi-theme-graphics-engine` | `52dc037a` | contained in this base |
| `mission/44-3-operational-reliability` | `e2b581e9` | contained in this base |
| `mission/44-4-post-reconciliation-validation` | `cd9da722` | sibling; 3 lines inherited, rest unmerged |
| `mission/44-6-identity-security-persistence` | `cbb2a80e` | unmerged descendant of the base |
| `mission/44-5-conversational-reliability` | `fd9169d7` | unmerged, off `543da7c8` |
| `mission/44-6-conversational-resilience` | `9251a804` | unmerged, off `543da7c8` |
| `mission/44-7-claim-integrity` | `ffc86419` | unmerged, off `543da7c8` |
| `mission/44-8-memory-governance-continuity` | `a141c81e` | unmerged, off `543da7c8` |
| `integration/m16-3-wp05-reconciliation` | `85000c80` | unmerged, off `543da7c8` |
| `claude/master-integration` | `fd649b9c` | unmerged |

No production branch, migration, credential or project configuration was modified.
