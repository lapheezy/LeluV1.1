# Reference index — what the pictures are, and what they are not

Recorded 2026-12-12.

## The two reference images

Heru sent two reference images into the chat: one of the copper EEG pendant, one of the Slime Vest.
They arrived as pictures in the conversation, not as files in this repository.

| | Pendant reference | Vest reference |
|---|---|---|
| Arrived as | A picture in the chat | A picture in the chat |
| File in this repository | None | None |
| Hash | None: there is no file to hash | None: there is no file to hash |
| Scale | None: no ruler, no known dimension | None: no ruler, no known dimension |
| Use in this package | **Quality reference only** | **Quality reference only** |

**They are not measurement evidence.** No dimension in either package is read from them. No blocker is
closed by them. They tell us what the object should look like; they cannot tell us how big it is,
because a picture with no scale has no size.

Every number in the packages comes from one of four places: a supplier price with a date, a
calculation shown in the row, a proposal this package makes and labels as a proposal, or a row marked
`requires-measurement` that carries no number at all.

## What the pictures do establish

Shape, part count and part position. These are countable or visible without a scale, so they are
recorded as `observed`:

**Pendant**

- A teardrop body with a pointed base and faceted shoulders.
- A thick flat bail on a short eyelet.
- An EEG sensor tab standing out on the left wall, with its own contact.
- A controller block on the right wall, with a port and a small button.
- A domed, dark lens with a glyph lit from behind, inside a bezel with faceted lower edges.

**Vest**

- A core dock at the centre of the chest.
- Side buckles on webbing at the waist, one each side.
- A gel web of large open organic holes, with the lower edges drawn down into frozen drips.
- Six LED states: calm, focused, happy, stressed, fatigued, recovering.

## What changed because of them

| Feature | State before | What was done |
|---|---|---|
| Pendant faceted shoulders and lower bezel edge | The frame was described as a plain milled teardrop | `PN-01` construction and note now name the facets. The facet angles are not measured and are not claimed |
| Pendant lens | Described as a flat 0.7 mm pane | `PN-02` is now a slumped, dark-tinted dome. A new open row, `dim-glass-rise`, records that the dome rise is unknown |
| Pendant sensor tab | Named "Sensor pad", described as bonded flush to the wall | Renamed "Sensor tab"; the note now says it stands out from the wall with its own contact |
| Pendant module button | **Missing**: the module had a port and no control | New part `PN-34` module button, 0.2 g, A$1.20 estimate, fitted at step 7, with a bill line and a mass row |
| Vest gel web | Described as "strands and openings" | Now "a web of strands around large open organic holes, with the lower edges drawn down into frozen drips" |
| Pendant bezel metal | The picture reads bronze; the package says C110 copper | **Decided by Heru on 2026-12-12: copper.** C110 copper, bare, sealed with a clear acrylic lacquer so it does not go green in wear. The verified C110 price stands. No bronze anywhere in the package |

## What the pictures did not change

- No dimension value.
- No blocker. `dim-cavity-depth`, `dim-pad-proud`, `dim-glass-rise`, `d-v-201` to `d-v-206` are all
  still open.
- No test result. Every test row is still `not started` or `blocked`.

## The twenty-four rows the pictures own

Twenty-four dimensions are read from the reference pictures rather than drawn on a sheet: seven pendant
proportions and seventeen vest counts and proportions. Each one now names the row below as its owner, and
each row says what it will be checked against.

A proportion has no unit, so a picture without a scale can carry it. A count is countable, so a picture
can carry that too. What a picture cannot carry is any number with a unit, and none of these rows has
one.

| Reference row | Dimension | What it is checked against |
|---|---|---|
| `REF-dim-ratio-body` | `dim-ratio-body` | The pendant reference picture: body width ÷ body height, read as a proportion. It closes when dim-width and dim-height are measured, and it must then agree within the ±0.05 stated on the row. |
| `REF-dim-ratio-inset` | `dim-ratio-inset` | The pendant reference picture: black inset height ÷ body height. It closes against the measured dim-height and the measured pane height once dim-height and dim-inset-thickness are in. |
| `REF-dim-ratio-emblem` | `dim-ratio-emblem` | The pendant reference picture: emblem height ÷ inset height. It closes against the measured window height and the measured engraving cap height, not against the picture. |
| `REF-dim-ratio-sidepad` | `dim-ratio-sidepad` | The pendant reference picture: left sensor tab height ÷ body height. It closes against the measured dim-pad-proud and dim-height, which are both still open. |
| `REF-dim-ratio-module` | `dim-ratio-module` | The pendant reference picture: right module height ÷ body height. It closes against dim-module-width and dim-height once the module is measured. |
| `REF-dim-ratio-bail` | `dim-ratio-bail` | The pendant reference picture: bail width ÷ body width. It closes against the measured dim-bail-width and dim-width. |
| `REF-dim-ratio-link` | `dim-ratio-link` | The pendant reference picture: chain link length ÷ body height. It closes against the measured dim-link-length and dim-height, and against the chain length row. |
| `REF-d-v-001` | `d-v-001` | The vest reference picture: the six node pucks visible on the front. A count is countable on any picture, so this row is the one kind of number a photograph can settle, and it is settled: six. |
| `REF-d-v-002` | `d-v-002` | The vest reference picture: the six node pucks visible on the back. Counted, not measured: six. |
| `REF-d-v-003` | `d-v-003` | The vest reference picture: the six named LED states. Counted: six. The colour of each state is a separate row, d-v-206, which a picture cannot settle. |
| `REF-d-v-004` | `d-v-004` | The vest reference picture: one core module at the chest. Counted: one. |
| `REF-d-v-005` | `d-v-005` | The vest reference picture: one buckle per side. Counted: one each side. |
| `REF-d-v-006` | `d-v-006` | The vest reference picture: four detail crops on the sheet. Counted: four. |
| `REF-d-v-007` | `d-v-007` | The vest reference picture: eight capability icons. Counted: eight. |
| `REF-d-v-008` | `d-v-008` | The vest reference picture: two armholes. Counted: two. |
| `REF-d-v-009` | `d-v-009` | The vest reference picture: two gel panels, front and back. Counted: two. |
| `REF-d-v-011` | `d-v-011` | The vest reference picture: node diameter ÷ chest width. It closes against the measured d-v-111 and d-v-201, and both are open. |
| `REF-d-v-012` | `d-v-012` | The vest reference picture: opening height ÷ chest width. It closes against the measured d-v-202 and d-v-201. |
| `REF-d-v-013` | `d-v-013` | The vest reference picture: strand width ÷ opening height. It closes against the measured d-v-107 and d-v-202. |
| `REF-d-v-014` | `d-v-014` | The vest reference picture: core module width ÷ node diameter. It closes against the measured d-v-114 and d-v-111. |
| `REF-d-v-015` | `d-v-015` | The vest reference picture: hem line ÷ garment length. It closes against the measured d-v-102. |
| `REF-d-v-016` | `d-v-016` | The vest reference picture: open area ÷ panel area. It closes against the measured d-v-202 opening geometry and the panel outline. |
| `REF-d-v-017` | `d-v-017` | The vest reference picture: front node count ÷ back node count. Both are counted, so this ratio is already settled at 1.0, and it is listed so nothing depends on it twice. |
| `REF-d-v-018` | `d-v-018` | The vest reference picture: strap width ÷ core width. It closes against the measured d-v-104 and d-v-114. |
