/**
 * ==========================================================
 * LÉLU — PENDANT TOLERANCE STACKS (H1.39)
 *
 * Five fits decide whether the pendant can be built: the pane inside its bezel,
 * the wall pad reaching skin before the shell does, the jumper ring passing the
 * bail, the cell inside the cavity and the board inside the cavity.
 *
 * The arithmetic is in `buildToleranceStack`. Nothing here is typed as a result.
 * Where a contributor has no tolerance the stack is blocked and names the row
 * that owns the unknown: a stack that assumes a value for an unknown is worse
 * than no stack at all.
 * ==========================================================
 */

import { buildToleranceStack, type ToleranceStack } from "../Specification";

const fits: ToleranceStack[] = [
  {
    id: "fit-window",
    fit: "Inset pane inside the frame bezel",
    question: "Does the copper bezel stay wide enough to hide the adhesive line at worst case, without growing so wide that the pane misses the observed 0.58 inset ratio?",
    mode: "clearance",
    contributors: [
      { name: "Frame half-width at the waist", nominal: 12.5, tolerance: 0.1, basis: "proposed" },
      { name: "Pane half-width at the waist", nominal: 10.9, tolerance: 0.075, basis: "proposed" },
    ],
    limit: { description: "Bezel width must be 1.2 mm or more, and no more than 2.0 mm", value: 1.2, direction: "at-least" },
    computed: { nominal: 0, worstCaseMin: null, worstCaseMax: null, margin: null, verdict: "blocked", blockedBy: null },
    note: "Worst-case maximum bezel is 1.78 mm, inside the 2.0 mm upper bound, so the pane keeps more than 0.9 of the observed inset ratio at the loosest stack.",
  },
  {
    id: "fit-pad-skin",
    fit: "Wall sensor pad to skin",
    question: "Does the wall pad touch skin before the copper shell does, with the pendant hanging as photographed?",
    mode: "sum",
    contributors: [
      { name: "Pad stand-off from the wall", nominal: 1.2, tolerance: 0.1, basis: "proposed" },
      { name: "Contact proud of the pad face", nominal: 0.05, tolerance: 0.02, basis: "proposed" },
      {
        name: "Tilt of the hanging body at the pad",
        nominal: 0,
        tolerance: null,
        blockedBy: "dim-pad-proud",
        basis: "requires-measurement",
      },
    ],
    limit: { description: "Pad must stand 0.5 mm proud of the shell line at the contact point", value: 0.5, direction: "at-least" },
    computed: { nominal: 0, worstCaseMin: null, worstCaseMax: null, margin: null, verdict: "blocked", blockedBy: null },
    note: "Blocked at dim-pad-proud, which is unknown until the pad is measured on the piece. The stand-off is a design number; the tilt is not. A hanging pendant turns, and how far it turns at the pad decides whether the pad or the shell touches. That needs the real step height and a wear trial with pressure film, so the stack stops here rather than assuming a tilt.",
  },
  {
    id: "fit-chain-bail",
    fit: "Jumper ring through the bail bore",
    question: "Does the ring still pass the bail and move freely when the bore is at its small end and the wire at its thick end?",
    mode: "clearance",
    contributors: [
      { name: "Bail bore", nominal: 1.8, tolerance: 0.1, basis: "proposed" },
      { name: "Jumper ring wire diameter", nominal: 1.2, tolerance: 0.05, basis: "proposed" },
    ],
    limit: { description: "Clearance around the ring wire must be 0.2 mm or more for free movement", value: 0.2, direction: "at-least" },
    computed: { nominal: 0, worstCaseMin: null, worstCaseMax: null, margin: null, verdict: "blocked", blockedBy: null },
    note: "Before this stack the bore was 1.6 ±0.2 mm, which gives a worst case of 0.15 mm: below the limit, so the ring could bind on a tight bail. The bore is now 1.8 ±0.1 mm. This is the fit LÉLU warned about when she called the ring the weak point of the suspension.",
  },
  {
    id: "fit-cell-shell",
    fit: "Pouch cell inside the cavity",
    question: "Does the cell, its thermal pad and its lead clear the back plate once the gasket is crushed?",
    mode: "clearance",
    contributors: [
      { name: "Cavity depth behind the inset", nominal: 0, tolerance: null, blockedBy: "dim-cavity-depth", basis: "requires-measurement" },
      { name: "Pack thickness with tabs", nominal: 4, tolerance: 0.15, basis: "proposed" },
      { name: "Thermal pad", nominal: 0.5, tolerance: 0.05, basis: "proposed" },
      { name: "Lead clearance", nominal: 0.3, tolerance: 0.1, basis: "proposed" },
    ],
    limit: { description: "Remaining clearance must be 0 mm or more: the cell must not be crushed by the seal", value: 0, direction: "at-least" },
    computed: { nominal: 0, worstCaseMin: null, worstCaseMax: null, margin: null, verdict: "blocked", blockedBy: null },
    note: "The stack stops at the cavity depth, which is the one number that decides whether the specified 4 mm pouch fits at all. Nominal here is meaningless until dim-cavity-depth is measured.",
  },
  {
    id: "fit-pcb-shell",
    fit: "Main board inside the cavity",
    question: "Does the board, its stand-off and the gasket land all fit under the back plate?",
    mode: "clearance",
    contributors: [
      { name: "Cavity depth behind the inset", nominal: 0, tolerance: null, blockedBy: "dim-cavity-depth", basis: "requires-measurement" },
      { name: "Board thickness", nominal: 0.8, tolerance: 0.1, basis: "proposed" },
      { name: "Mount stand-off", nominal: 1.2, tolerance: 0.1, basis: "proposed" },
      { name: "Gasket compression allowance", nominal: 0.15, tolerance: 0.05, basis: "proposed" },
    ],
    limit: { description: "Board must sit at least 0.2 mm below the gasket land", value: 0.2, direction: "at-least" },
    computed: { nominal: 0, worstCaseMin: null, worstCaseMax: null, margin: null, verdict: "blocked", blockedBy: null },
    note: "Blocked at the same row as the cell stack. The two stacks share the cavity, so measuring it once closes both, and until then the electronics stack is a drawing, not a fit.",
  },
];

export const PENDANT_FITS: ToleranceStack[] = fits.map(buildToleranceStack);
