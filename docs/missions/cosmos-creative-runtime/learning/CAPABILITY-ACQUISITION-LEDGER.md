# CAPABILITY ACQUISITION LEDGER

A capability counts as learned only when it can be **explained, applied, tested and recovered from**.
This ledger therefore has one honest entry and one open column: no LÉLU attempt exists, so no result
can be credited to her, and the highest support level used for anything is **Level 4 (Freebuff
implemented it)** — the level the mission says must not be the steady state.

| Capability | LÉLU initial competence | Initial errors | Freebuff guidance | Revised understanding | Independent reproduction | Remaining limitation | Next adaptation challenge |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Vector selection & transform on a canvas document | **Unknown — no attempt recorded** | none recorded | Concept, model design and implementation supplied by Freebuff (Level 4) | n/a | **Not demonstrated** | No LÉLU-authored code in `SketchDocument.ts` or `GenesisSketchPanel.tsx` | Given only the API surface (`findElementAt`, `translateElement`, `scaleElementAbout`) and no implementation, add **rotation** to strokes and a **multi-element marquee** selection, with tests |
| Licence gating (per-package licences) | Unknown | none recorded | Evidence table supplied (Level 2) | n/a | **Not demonstrated** | No LÉLU-authored licence analysis | Read `@theatre/studio`'s `package.json` and explain, in writing, what bundling it would do to this app |
| Upstream identity verification | Unknown | none recorded | Method + 7 corrections (Level 2) | n/a | **Not demonstrated** | No LÉLU-authored inventory | Take five unresolved identities from the CSV and establish the canonical owner with evidence |
| Browser automation of a WebGL app | Unknown | none recorded | Freebuff hit and documented the limitation | n/a | **Not demonstrated** | No working technique transferred | Produce one screenshot-backed interaction on this page using a channel that does not rely on synthetic events |

## H1.18 update — 2026-12-05 (mission `mission/h1-18-autonomous-engineering-ownership`)

H1.18 asked LÉLU to reconstruct the selection work, author a bounded improvement and persist the
learning. **No LÉLU-authored artifact exists for H1.18 either** (no note, plan, patch or transcript),
so the ledger row below records a Freebuff-authored improvement and still credits her with nothing.
The honesty is the point: two missions in a row where the code improved and her measured competence
did not.

| Capability | LÉLU initial competence | Initial errors | Freebuff guidance | Revised understanding | Independent reproduction | Remaining limitation | Next adaptation challenge |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Selection ownership in a canvas document | **Unknown — still no attempt recorded** | none recorded | Diagnosis + model change + 15 tests supplied (Level 4 again) | n/a | **Not demonstrated** | No LÉLU-authored code; she has not shown she can find a lifecycle defect that model-level tests cannot see | Given `resolveSelection` and a failing scenario (a 0 %-opacity layer is still selectable), make the renderer, the hit test and the permission check share one visibility predicate — with a failing test written first |

What changed in the product (commit `866f7bc8`, Freebuff): a selection can no longer be moved,
resized, nudged, duplicated or deleted once its tool is gone or its layer is locked or hidden; the
refusal returns the input document by identity, so no handler can autosave a refused change. 15 new
tests, 28/28 selection tests green, typecheck and build clean.

What did **not** change: her capability level. Level 5 (LÉLU adapts independently) and Level 6 (LÉLU
explains and validates without assistance) remain **unused**. The mission's acceptance criteria that
depend on her own reasoning are therefore unmet, and the final report says so instead of counting the
shipped code as autonomy.

## Support levels used this mission

| Level | Definition | Used |
| --- | --- | --- |
| 1 | Explain the concept | yes (hit-testing, scaling about an origin) |
| 2 | Identify architecture and evidence | yes (licences, identities) |
| 3 | Minimal example | yes (pure functions) |
| 4 | Bounded reference implementation | **yes — this is what shipped** |
| 5 | LÉLU adapts independently | **no** |
| 6 | LÉLU explains and validates without assistance | **no** |

## The uncomfortable conclusion

A mission whose goal is capability transfer cannot be marked successful when the evaluator wrote all
of the production code. The correct record is: **0 capabilities acquired by LÉLU, 4 capabilities
demonstrated by Freebuff.** The next session should begin with LÉLU's own attempt at the rotation
challenge above — before any further Freebuff implementation.
