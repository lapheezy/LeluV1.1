/**
 * ==========================================================
 * LÉLU — VEST TOLERANCE STACKS (H1.48)
 *
 * Five fits decide whether the vest can be worn: the electrode reaching skin
 * through the node stack, the doubled strand clearing the liner, the core module
 * inside its dock, the webbing through the buckle slot, and the bonded seam
 * carrying the load it was sized for.
 *
 * The arithmetic is in `buildToleranceStack`. Nothing here is typed as a result.
 * Where a contributor has no tolerance the stack is blocked and names the row
 * that owns the unknown, exactly as the pendant does.
 *
 * Contributor `name` is the dimension id, so every term can be looked up.
 * ==========================================================
 */

import { buildToleranceStack, type ToleranceStack } from "../Specification";

const fits: ToleranceStack[] = [
  {
    id: "fit-v-node-skin",
    fit: "Electrode dome to skin through the node stack",
    question: "Does the electrode dome stand proud of the gel skin at worst case, so it touches skin before the gel does?",
    mode: "sum",
    contributors: [
      { name: "d-v-124", nominal: 0.8, tolerance: 0.2, basis: "proposed" },
      { name: "d-v-109", nominal: 3.5, tolerance: 0.3, basis: "proposed" },
      {
        name: "d-v-204",
        nominal: 0,
        tolerance: null,
        blockedBy: "d-v-204",
        basis: "requires-measurement",
      },
    ],
    limit: { description: "Dome must stand 0.5 mm proud of the skin line", value: 0.5, direction: "at-least" },
    computed: { nominal: 0, worstCaseMin: null, worstCaseMax: null, margin: null, verdict: "blocked", blockedBy: null },
    note: "Blocked at d-v-204, the node internal stack height, which nobody has measured. The dome protrusion and the gel skin are design numbers; the stack height is not, and the dome sits on top of it. A stack that assumed a stack height would be arithmetic on a guess, so it stops here and names the row.",
  },
  {
    id: "fit-v-gel-liner",
    fit: "Doubled strand over the liner",
    question: "Does the doubled strand stay thick enough that the electrode never bottoms on the liner under compression?",
    mode: "sum",
    contributors: [
      { name: "d-v-110", nominal: 7, tolerance: 0.5, basis: "proposed" },
      { name: "d-v-109", nominal: 3.5, tolerance: 0.3, basis: "proposed" },
    ],
    limit: { description: "Doubled strand plus skin must stay 6.5 mm or more", value: 6.5, direction: "at-least" },
    computed: { nominal: 0, worstCaseMin: null, worstCaseMax: null, margin: null, verdict: "blocked", blockedBy: null },
    note: "Both terms are proposed moulding numbers with a stated tolerance, so the stack closes: 10.5 mm nominal, 9.7 mm at worst case, against a 6.5 mm floor. The floor is the point where a compressed strand lets the dome bottom on the liner and stop reading skin.",
  },
  {
    id: "fit-v-module-dock",
    fit: "Core module inside the dock pocket",
    question: "Does the core module seat fully in the dock without standing proud of the housing face?",
    mode: "clearance",
    contributors: [
      { name: "d-v-135", nominal: 15, tolerance: 0.3, basis: "proposed" },
      { name: "d-v-116", nominal: 14, tolerance: 0.4, basis: "proposed" },
    ],
    limit: { description: "Module must sit 0.2 mm or more below the dock face", value: 0.2, direction: "at-least" },
    computed: { nominal: 0, worstCaseMin: null, worstCaseMax: null, margin: null, verdict: "blocked", blockedBy: null },
    note: "The dock pocket is a new proposed row, d-v-135, chosen so the module sits 1.0 mm below the face at nominal. Worst case is 0.3 mm, still inside the 0.2 mm limit, so the stack closes with 0.1 mm to spare. That is thin, and the note says so rather than rounding it away.",
  },
  {
    id: "fit-v-buckle",
    fit: "Webbing through the buckle slot",
    question: "Does the webbing pass the buckle slot with enough clearance to thread cold and wet, without rattling loose?",
    mode: "clearance",
    contributors: [
      { name: "d-v-137", nominal: 1.8, tolerance: 0.1, basis: "proposed" },
      { name: "d-v-136", nominal: 1.4, tolerance: 0.1, basis: "proposed" },
    ],
    limit: { description: "Slot clearance must be 0.1 mm or more", value: 0.1, direction: "at-least" },
    computed: { nominal: 0, worstCaseMin: null, worstCaseMax: null, margin: null, verdict: "blocked", blockedBy: null },
    note: "Webbing thickness and slot height are both new proposed rows, d-v-136 and d-v-137. Nominal clearance is 0.4 mm and worst case 0.2 mm, against a 0.1 mm floor. The floor exists because a slot tighter than 0.1 mm will not thread with cold hands, and a slot much looser lets the buckle cock and slip.",
  },
  {
    id: "fit-v-seam",
    fit: "Bonded side seam width against the load it carries",
    question: "Is the seam wide enough at its narrowest dispensed width to carry the seam load at the weakest peel strength?",
    mode: "clearance",
    contributors: [
      { name: "d-v-seam-width", nominal: 48, tolerance: 2, basis: "computed" },
      { name: "d-v-seam-required", nominal: 45.3, tolerance: 0, basis: "computed" },
    ],
    limit: { description: "Drawn seam width must be at least the required width", value: 0, direction: "at-least" },
    computed: { nominal: 0, worstCaseMin: null, worstCaseMax: null, margin: null, verdict: "blocked", blockedBy: null },
    note: "This stack is why the seam moved from 46 to 48 mm. At 46 ±2 the narrowest bond is 44 mm, below the 45.3 mm the load and the weakest peel strength require, so the stack failed by 1.3 mm. The design value is now 45.3 + 2 = 47.3, rounded to 48, and the narrowest bond is 46 mm with 0.7 mm to spare.",
  },
  {
    id: "fit-v-joint",
    fit: "Segment joint lap width against the joint load",
    question: "Is the 12 mm segment joint wide enough, at its narrowest, for the share of the seam load it carries?",
    mode: "clearance",
    contributors: [
      { name: "d-v-138", nominal: 12, tolerance: 1, basis: "proposed" },
      { name: "d-v-joint-required", nominal: 2.9, tolerance: 0, basis: "computed" },
    ],
    limit: { description: "Drawn lap must be at least the lap the joint load requires", value: 0, direction: "at-least" },
    computed: { nominal: 0, worstCaseMin: null, worstCaseMax: null, margin: null, verdict: "blocked", blockedBy: null },
    note: "The 12 mm lap has 9.1 mm to spare against a 2.9 mm requirement, so the joint is not the weak point of the segmented panel. It is sized on the nominal load because the joint carries shear from stretch, not the hanging mass; even on the worst-case load it would need 4.5 mm and still clear.",
  },
];

export const VEST_FITS: ToleranceStack[] = fits.map(buildToleranceStack);
