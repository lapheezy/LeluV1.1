# Mission 44.6 — WP04 Branch Reconciliation

All refs were fetched from `origin` (`https://github.com/lapheezy/LeluV1.1`) with
`git fetch --prune origin '+refs/heads/*:refs/remotes/origin/*'`. Nothing below is
inferred from local memory. No branch was merged, rewritten or force-pushed.

## 1. Verified heads

| Branch | HEAD | Committer date |
|---|---|---|
| `mission/supabase-recalibration` | `83bf4f59` | 2026-11-29 12:00 |
| `mission/44-4-post-reconciliation-validation` | `cd9da722` | 2026-11-29 11:39 |
| `claude/wp21-multi-theme-graphics-engine` | `52dc037a` | 2026-11-29 00:16 |
| `mission/44-8-memory-governance-continuity` | `a141c81e` | 2026-11-28 03:16 |
| `integration/m16-3-wp05-reconciliation` | `85000c80` | 2026-11-27 17:04 |
| `mission/44-3-operational-reliability` | `e2b581e9` | 2026-11-29 00:46 |
| `main` | `f354012a` | 2026-11-27 02:29 |

The starting authority was confirmed: `origin/mission/supabase-recalibration`
is exactly `83bf4f59`, as the brief claimed.

## 2. Ancestry and dependency matrix

`ahead/behind` is `recalibration...branch`.

| Branch | Merge base | Ahead | Behind | Relation | Contains identity work? |
|---|---|---|---|---|---|
| `mission/44-3-operational-reliability` | `e2b581e9` | 3 | 0 | **ancestor** — the foundation recalibration was built on | no |
| `claude/wp21-multi-theme-graphics-engine` | `52dc037a` | 12 | 0 | **ancestor** — fully contained | no |
| `integration/m16-3-wp05-reconciliation` | `85000c80` | 571 | 0 | **ancestor** | no |
| `main` | `f354012a` | 109 | 0 | **ancestor** | no |
| `mission/44-4-post-reconciliation-validation` | `e2b581e9` | 3 | 2 | **sibling** — 2 unique commits, not integrated | no |
| `mission/44-8-memory-governance-continuity` | `adaa97a3` | 569 | 13 | **divergent** — 13 unique commits | no |

### Key correction to the "latest foundation" assumption

`mission/supabase-recalibration` is **not** a superset of
`mission/44-4-post-reconciliation-validation`. 44-4 is a sibling with two commits
of its own (`f6dce50f`, `cd9da722`). Its diff includes the **repairs to the nine
tests that fail on the base commit**:

- `tests/credential-exposure.test.ts` (reads `a || b` secret expressions)
- `tests/foundry-m25c.test.ts` (bags moved to the wardrobe)
- `tests/foundry.test.ts` (sources live inside the checkout)
- `tests/genesis-interface.test.tsx` (portal needs a DOM)
- `tests/mission11-integration.test.ts` (shared attachment pipeline)
- `tests/outfit-switching.test.ts` (pins its own starting look)
- `tests/supabase-config.test.ts` (the blocking skip dialog is gone)

plus `CoreChat.tsx` / `CosmosWorkspace.tsx` guards for render-outside-a-browser.

I inspected each hunk: they **adapt assertions to measured reality and fix the
underlying defect**; none removes a check or weakens a security assertion.
They are therefore a legitimate baseline repair, but they are **not merged here**
— that would conflate 44-4's acceptance with this mission's identity/persistence
acceptance. Recommendation: integrate 44-4 separately, or cherry-pick the test
repairs after its own review.

## 3. `mission/44-8`: the six conflicts, analysed

A trial merge was computed **without touching a worktree**:

```text
git merge-tree --write-tree --name-only \
  origin/mission/supabase-recalibration \
  origin/mission/44-8-memory-governance-continuity
→ exit 1, tree 2652347965b745c2c6a2c0805cd96b6d4e30d44b
→ CONFLICT in exactly six files
```

| File | Recalibration side (inherited 44.3–44.7 work) | 44.8 side | Nature of the conflict |
|---|---|---|---|
| `plugins/modelApi.ts` | +182/−48: one server-side credential contract, provider reset windows, real provider health | +61/−3: make provider/scheduler states true | Both rewrite provider status reporting; 44.8's truthfulness fields need to be expressed through the newer credential contract |
| `src/app/scene/genesis/chat/universe/UniverseChatWindow.tsx` | +342/−139: Neural Map in the conversation, thread stage, voice interruption, circular controls | +37: stop showing a stale result, say when a turn died | 44.8 adds a turn-failure surface to a component 44.9 rebuilt; the insertion points no longer exist |
| `src/core/MemoryBridge.ts` | +433/−48: memory sovereignty, scoped observations, automatic forgetting, read-path repair | +71/−1: provenance, owner, continuation | Both add provenance/ownership; 44.8's owner model predates the sovereignty and scoping rules |
| `src/core/observability/UsageBudgetGate.ts` | +235/−6: per-conversation registration and control, background allowance | +67/−4: keep a turn's work when its provider stops | Both change budget accounting around an interrupted turn; the counters have different shapes |
| `src/core/router/ProviderResolver.ts` | +146/−31: continuity hardened, key reset windows | +457/−35: retry, rate-limit naming, operational grounding, turn counting | The largest divergence: 44.8 substantially rewrites the resolver that the recalibration branch already hardened |
| `src/core/tools/ClaimGrounding.ts` | +12/−1: continuity/push gate | +300/−14: ground every operational family in what ran | 44.8 owns this file's semantics; recalibration only touched it incidentally |

### Independent conclusion

The six conflicts are **not** caused by the identity recalibration. They are the
collision between 44.8's memory/provider/continuity semantics and the earlier
44.3–44.7 work that recalibration already contains. Resolving them is a
**semantic** merge of two features — turn failure/retry/provenance — not a
mechanical one, and it has no bearing on whether LÉLU owns identity or local
state.

**Decision: 44.8 is NOT merged.** Reasons:

1. It would require choosing 44.8's semantics for the resolver, budget and memory
   provenance without running 44.8's own acceptance (`tests/mission-44-8-acceptance.test.ts`)
   against the combined tree.
2. It would put 13 unrelated feature commits between this mission and its
   security/persistence acceptance, making a regression impossible to attribute.
3. The brief explicitly forbids merging it merely because it is newer, and asks
   for independent analysis — which is this section.

**Recommended path for 44.8:** rebase or re-apply its 13 commits on the current
integration foundation in a dedicated mission branch, resolve the six files with
44.8's acceptance suite running, then integrate. Its commit `a141c81e` is intact
and untouched.

## 4. Custody and production boundaries

- No merge into `main`, `integration/*`, `mission/44-3`, `mission/44-4` or
  `mission/44-8`.
- No force push, no history rewrite, no branch deletion.
- No Supabase project created, changed or migrated. No production deployment.
- No dependency added; `bun.lock` and `package-lock.json` untouched.
- This mission's work lives on `mission/44-6-identity-security-persistence`,
  created from `83bf4f59`.
