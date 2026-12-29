/**
 * ==========================================================
 * LÉLU — REFERENCE ROWS (H1.49)
 *
 * Twenty-four dimensions are read from a reference picture rather than drawn on
 * a sheet: seven pendant proportions and seventeen vest counts and proportions.
 * A proportion has no unit, so a picture without a scale can carry it. A count
 * is countable, so a picture can carry that too.
 *
 * Each one now has an owner: a row in `evidence/REFERENCE-INDEX.md` that says
 * exactly what it will be checked against. The checker
 * `checkReferenceOwnership` refuses a dimension that claims this owner and names
 * a row that does not exist, and a test refuses a registry row that is missing
 * from the index document.
 * ==========================================================
 */

export interface ReferenceRow {
  /** The id written into the dimension's `referenceRow`. */
  id: string;
  /** The dimension this row owns. */
  dimensionId: string;
  /** What the row is checked against, in one sentence. */
  checkedAgainst: string;
}

export const REFERENCE_ROWS: ReferenceRow[] = [
  /* ------------------------------ pendant ------------------------------- */
  {
    id: "REF-dim-ratio-body",
    dimensionId: "dim-ratio-body",
    checkedAgainst:
      "The pendant reference picture: body width ÷ body height, read as a proportion. It closes when dim-width and dim-height are measured, and it must then agree within the ±0.05 stated on the row.",
  },
  {
    id: "REF-dim-ratio-inset",
    dimensionId: "dim-ratio-inset",
    checkedAgainst:
      "The pendant reference picture: black inset height ÷ body height. It closes against the measured dim-height and the measured pane height once dim-height and dim-inset-thickness are in.",
  },
  {
    id: "REF-dim-ratio-emblem",
    dimensionId: "dim-ratio-emblem",
    checkedAgainst:
      "The pendant reference picture: emblem height ÷ inset height. It closes against the measured window height and the measured engraving cap height, not against the picture.",
  },
  {
    id: "REF-dim-ratio-sidepad",
    dimensionId: "dim-ratio-sidepad",
    checkedAgainst:
      "The pendant reference picture: left sensor tab height ÷ body height. It closes against the measured dim-pad-proud and dim-height, which are both still open.",
  },
  {
    id: "REF-dim-ratio-module",
    dimensionId: "dim-ratio-module",
    checkedAgainst:
      "The pendant reference picture: right module height ÷ body height. It closes against dim-module-width and dim-height once the module is measured.",
  },
  {
    id: "REF-dim-ratio-bail",
    dimensionId: "dim-ratio-bail",
    checkedAgainst:
      "The pendant reference picture: bail width ÷ body width. It closes against the measured dim-bail-width and dim-width.",
  },
  {
    id: "REF-dim-ratio-link",
    dimensionId: "dim-ratio-link",
    checkedAgainst:
      "The pendant reference picture: chain link length ÷ body height. It closes against the measured dim-link-length and dim-height, and against the chain length row.",
  },

  /* -------------------------------- vest -------------------------------- */
  {
    id: "REF-d-v-001",
    dimensionId: "d-v-001",
    checkedAgainst:
      "The vest reference picture: the six node pucks visible on the front. A count is countable on any picture, so this row is the one kind of number a photograph can settle, and it is settled: six.",
  },
  {
    id: "REF-d-v-002",
    dimensionId: "d-v-002",
    checkedAgainst:
      "The vest reference picture: the six node pucks visible on the back. Counted, not measured: six.",
  },
  {
    id: "REF-d-v-003",
    dimensionId: "d-v-003",
    checkedAgainst:
      "The vest reference picture: the six named LED states. Counted: six. The colour of each state is a separate row, d-v-206, which a picture cannot settle.",
  },
  {
    id: "REF-d-v-004",
    dimensionId: "d-v-004",
    checkedAgainst: "The vest reference picture: one core module at the chest. Counted: one.",
  },
  {
    id: "REF-d-v-005",
    dimensionId: "d-v-005",
    checkedAgainst: "The vest reference picture: one buckle per side. Counted: one each side.",
  },
  {
    id: "REF-d-v-006",
    dimensionId: "d-v-006",
    checkedAgainst: "The vest reference picture: four detail crops on the sheet. Counted: four.",
  },
  {
    id: "REF-d-v-007",
    dimensionId: "d-v-007",
    checkedAgainst: "The vest reference picture: eight capability icons. Counted: eight.",
  },
  {
    id: "REF-d-v-008",
    dimensionId: "d-v-008",
    checkedAgainst: "The vest reference picture: two armholes. Counted: two.",
  },
  {
    id: "REF-d-v-009",
    dimensionId: "d-v-009",
    checkedAgainst: "The vest reference picture: two gel panels, front and back. Counted: two.",
  },
  {
    id: "REF-d-v-011",
    dimensionId: "d-v-011",
    checkedAgainst:
      "The vest reference picture: node diameter ÷ chest width. It closes against the measured d-v-111 and d-v-201, and both are open.",
  },
  {
    id: "REF-d-v-012",
    dimensionId: "d-v-012",
    checkedAgainst:
      "The vest reference picture: opening height ÷ chest width. It closes against the measured d-v-202 and d-v-201.",
  },
  {
    id: "REF-d-v-013",
    dimensionId: "d-v-013",
    checkedAgainst:
      "The vest reference picture: strand width ÷ opening height. It closes against the measured d-v-107 and d-v-202.",
  },
  {
    id: "REF-d-v-014",
    dimensionId: "d-v-014",
    checkedAgainst:
      "The vest reference picture: core module width ÷ node diameter. It closes against the measured d-v-114 and d-v-111.",
  },
  {
    id: "REF-d-v-015",
    dimensionId: "d-v-015",
    checkedAgainst:
      "The vest reference picture: hem line ÷ garment length. It closes against the measured d-v-102.",
  },
  {
    id: "REF-d-v-016",
    dimensionId: "d-v-016",
    checkedAgainst:
      "The vest reference picture: open area ÷ panel area. It closes against the measured d-v-202 opening geometry and the panel outline.",
  },
  {
    id: "REF-d-v-017",
    dimensionId: "d-v-017",
    checkedAgainst:
      "The vest reference picture: front node count ÷ back node count. Both are counted, so this ratio is already settled at 1.0, and it is listed so nothing depends on it twice.",
  },
  {
    id: "REF-d-v-018",
    dimensionId: "d-v-018",
    checkedAgainst:
      "The vest reference picture: strap width ÷ core width. It closes against the measured d-v-104 and d-v-114.",
  },
];

export const REFERENCE_ROW_IDS = new Set(REFERENCE_ROWS.map((row) => row.id));
