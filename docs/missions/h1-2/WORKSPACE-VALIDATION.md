# H1.2 — WORKSPACE DATA VALIDATION

Implementation: `src/core/workspace/workspaceValidation.ts`, wired into
`src/core/interface/WorkspaceStewardStore.ts` and
`src/core/cosmos/objects/CosmosObjectStore.ts`.

## 1. The defect

`WorkspaceStewardStore.setStage(conversationId, stage)` accepted any string.
The `StageMode` union is erased at runtime, so `"cinema"`, an empty string, or
a value from a stale/crafted payload was written to storage. On the next boot:

```ts
const stages = Object.fromEntries(
  Object.entries(saved?.stages ?? {}).filter(([, s]) => STAGE_MODES.includes(s as StageMode)),
) as Record<string, StageMode>;
```

The invalid value was filtered out — no record, no reason, no bytes. The person
sees a conversation "forget" its stage and nobody can tell whether they ever
chose one.

The Cosmos loader had the same shape of bug:

```ts
if (!object?.id || !object.scene?.objects) continue;   // silently dropped
```

with no geometry check at all and no check that a named parent existed.

## 2. The boundary rule

| Phase | Rule |
| --- | --- |
| **Write** | refuse invalid input, change nothing, return the reason |
| **Read** | accept valid, migrate old, repair recoverable, quarantine the rest, report everything |

Validation lives at the boundary, not in the renderer, and not in a filter that
nobody can observe.

## 3. Stage and steward validation

`validateStageSelection(value)` — refuses anything not in `STAGE_MODES`
(imported from `WorkspaceSteward.ts`; the list has **one** definition).
`WorkspaceStewardStore.setStageResult()` is now the only writer of a stage and
returns `{ ok, reason? }`; `setStage()` delegates to it.

`validateStewardSnapshot(raw)`:

| Input | Result |
| --- | --- |
| not an object | `rejected`, value quarantined |
| version > build | `rejected`, full value quarantined, nothing rewritten |
| version < build / absent | `migrated`, fields validated and defaulted |
| unknown `mode` | repaired to `auto` + `invalid-mode` issue |
| `focusId` not a non-empty string | cleared + `invalid-focus` issue |
| `focusIds` not an array / non-strings / > 6 | repaired, each drop reported |
| stage key empty | dropped + `invalid-stage-key`, value quarantined |
| stage value not in `STAGE_MODES` | not applied + `unknown-stage`, exact value quarantined |
| `needs` not a finite positive number | dropped + `invalid-need` |
| unknown top-level fields | **preserved** in `extras` (forward compatibility) |

Rejected values are written to `lelu.workspace.quarantine.v1` with `{at, source,
path, code, detail, value}` — capped at 20, best-effort so quarantine can never
break the boot that is recovering from it.

Nothing is destroyed: an unreadable snapshot is quoted in full in the quarantine
record, so it can be inspected or re-imported by hand.

## 4. Cosmos object validation

`validateCosmosObjects(raw)` returns `{ valid, rejected, issues,
repairedParents }`.

| Case | Recovery |
| --- | --- |
| not an object / no usable id | rejected, quarantined with bytes |
| duplicate id | later copy rejected and quarantined |
| no scene parts | rejected and quarantined |
| non-finite frame/scene geometry | rejected and quarantined — never placed at `NaN` |
| parent references a missing object | parent link cleared, **object kept**, counted |
| parent cycle (direct or chained) | one link cleared, counted, reported |

`CosmosObjectStore.load()` now uses it for objects **and** trash and exposes
`recoveryReport()`. Trash is validated too: a corrupt trash entry used to be
restored unexamined.

## 5. Parent-child relationships

Every object's parent chain is walked with a visited set. A chain that never
terminates is broken at the object being examined, which is the minimum change
that makes the graph traversable again. The object is never deleted for a bad
link; the link is cleared and reported (`parent-cycle` / `dangling-parent`).

## 6. Tests

From `tests/h1-2-durable-continuity.test.ts`:

- invalid stage refused at write; state unchanged; nothing written (PASS)
- unknown stored stage not applied, reported, and quarantined with its value (PASS)
- unknown fields preserved; newer version refused and preserved (PASS)
- missing version migrated and reported (PASS)
- invalid geometry quarantined; dangling parent and cycle repaired (PASS)

## 7. Limits

- Schema validation is structural, not semantic: it checks that a focus id is a
  string, not that the window still exists. A focus id for a closed window is
  kept and simply has no effect.
- `needs` is measured data and is deliberately **not** restored; a stale width
  must not reshape a new screen.
- Quarantine is bounded. Once 20 entries exist, the oldest is evicted.
