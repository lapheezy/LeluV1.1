/**
 * ==========================================================
 * LÉLU — MEASUREMENT WORK INSTRUCTION (H1.46)
 *
 * Every row here is a job for a person with a caliper at a table. Nothing in
 * this file is a reading: the package stays open until a real number comes back
 * in `evidence/MEASUREMENT-RETURN.md`.
 *
 * A row says what to measure, where on the part, with what, to what resolution,
 * how many times, what makes a reading valid, and what the answer will change.
 * If a reading needs the part cut open, the row says so before anyone starts.
 * ==========================================================
 */

export interface MeasurementWork {
  /** The number printed on the inspection sheet and in the return form. */
  point: number;
  /** The dimension id or part ref the reading fills. */
  id: string;
  what: string;
  where: string;
  instrument: string;
  /** The resolution the reading is written to. */
  resolution: string;
  /** How many readings, and how they combine. */
  repeats: string;
  /** What makes a reading valid. */
  valid: string;
  /** What the answer changes in the package. */
  unlocks: string;
  /** True when the part must be opened or cut. */
  cutOpen: boolean;
  /** A check row confirms a computed value; the package does not wait on it. */
  check?: boolean;
}

export const PENDANT_MEASUREMENT_WORK: MeasurementWork[] = [
  {
    point: 1,
    id: "dim-height",
    what: "Overall height, point to shoulder",
    where: "Front face, from the lowest point of the teardrop to the top of the shoulder, parallel to the centre line",
    instrument: "Digital caliper, jaws on the point and the shoulder",
    resolution: "0.1 mm",
    repeats: "3 readings, take the median",
    valid: "The three readings agree within 0.2 mm and the caliper is square to the face",
    unlocks: "Every ratio row, the front sheet outline, and the chain length that follows from it",
    cutOpen: false,
  },
  {
    point: 2,
    id: "dim-width",
    what: "Overall width at the widest point",
    where: "Front face, across the widest part of the body, square to the centre line",
    instrument: "Digital caliper",
    resolution: "0.1 mm",
    repeats: "3 readings, take the median",
    valid: "The three readings agree within 0.2 mm",
    unlocks: "The width ratio, the front sheet, and the pad position on the left wall",
    cutOpen: false,
  },
  {
    point: 3,
    id: "dim-depth",
    what: "Body depth at the shoulder",
    where: "Side face, from the front bezel face to the back plate face, at the shoulder line",
    instrument: "Digital caliper with a depth bar",
    resolution: "0.1 mm",
    repeats: "3 readings, take the median",
    valid: "The caliper sits on both faces, not on the bezel lip",
    unlocks: "The cavity chain, the side elevation, and the module stand-off",
    cutOpen: false,
  },
  {
    point: 4,
    id: "dim-wall",
    what: "Frame wall thickness",
    where: "The open back, on the wall between the cavity and the outside, at three places",
    instrument: "Ball caliper, or an ultrasonic thickness gauge",
    resolution: "0.1 mm",
    repeats: "3 places, take the thinnest",
    valid: "The ball sits in the cavity and the anvil on the outside, with no gasket in between",
    unlocks: "The wall row, the thread-insert depth, and the mass of the frame",
    cutOpen: false,
  },
  {
    point: 5,
    id: "dim-inset-thickness",
    what: "Inset glass thickness",
    where: "The edge of the glass at the bezel, or the glass alone once removed",
    instrument: "Ultrasonic thickness gauge; sectioning is the fallback",
    resolution: "0.1 mm",
    repeats: "3 readings, take the median",
    valid: "The gauge is zeroed on a known glass slide of the same family",
    unlocks: "The bezel step, the pane fit stack, and the dome rise check",
    cutOpen: true,
  },
  {
    point: 6,
    id: "dim-pad-proud",
    what: "Sensor tab height above the left wall",
    where: "Left wall, from the wall face to the face of the tab, beside the engraved legend",
    instrument: "Depth micrometer, or a straight edge and a feeler gauge",
    resolution: "0.1 mm",
    repeats: "3 readings, take the median",
    valid: "The straight edge spans the wall, not the tab, and the tab is not pressed",
    unlocks: "The pad-to-skin fit stack, test t-fit-pad, and the side elevation",
    cutOpen: false,
  },
  {
    point: 7,
    id: "dim-module-proud",
    what: "Module height above the right wall",
    where: "Right wall, from the wall face to the outer face of the module block",
    instrument: "Depth micrometer, or a straight edge and a feeler gauge",
    resolution: "0.1 mm",
    repeats: "3 readings, take the median",
    valid: "Measured at the module centre, away from the two fasteners",
    unlocks: "The side elevation, the module stand-off, and the button pocket depth",
    cutOpen: false,
  },
  {
    point: 8,
    id: "dim-fastener-size",
    what: "Module fastener head size",
    where: "The two fasteners on the right module, across the flats of the head",
    instrument: "10× loupe with a 0.1 mm reticle, or caliper jaws on the head",
    resolution: "0.1 mm",
    repeats: "Both fasteners, one reading each",
    valid: "The jaws sit on the flats, not on the corners",
    unlocks: "The fastener row, the torque figure, and the module drawing",
    cutOpen: false,
  },
  {
    point: 9,
    id: "dim-chain-length",
    what: "Chain length, end to end",
    where: "The chain laid straight on the table, clasp to clasp, including both end fittings",
    instrument: "Steel rule, 1 mm graduations",
    resolution: "1 mm",
    repeats: "2 readings, take the longer",
    valid: "The chain is straight and not stretched; both ends are included",
    unlocks: "The chain mass, the neck load, and the drop test height",
    cutOpen: false,
  },
  {
    point: 10,
    id: "dim-link-wire",
    what: "Chain wire gauge",
    where: "One link, across the wire, away from the weld",
    instrument: "Digital caliper",
    resolution: "0.01 mm",
    repeats: "5 links, take the median",
    valid: "The jaws close on the wire only, not on the link opening",
    unlocks: "The chain mass calculation and the pull figure",
    cutOpen: false,
  },
  {
    point: 11,
    id: "dim-bezel-width",
    what: "Bezel width at the shoulder",
    where: "Front face, from the outer edge to the inner edge of the bezel, at the widest point",
    instrument: "Caliper, or an optical comparator",
    resolution: "0.1 mm",
    repeats: "3 places around the bezel, take the narrowest",
    valid: "Measured on the front face, not on the chamfer",
    unlocks: "The bezel row, the window size, and the pane fit stack",
    cutOpen: false,
  },
  {
    point: 12,
    id: "dim-engraving-height",
    what: "Engraving cap height",
    where: "The legend on the sensor tab, one capital letter, top to bottom",
    instrument: "Loupe with a 0.1 mm reticle, or an optical comparator",
    resolution: "0.1 mm",
    repeats: "3 letters, take the median",
    valid: "Measured on a flat letter, not on a curved one",
    unlocks: "The engraving row, the mask artwork, and the emblem test",
    cutOpen: false,
  },
  {
    point: 13,
    id: "dim-luminance",
    what: "Emblem luminance with the piece lit",
    where: "The emblem, straight on, at 300 mm, in a dark room",
    instrument: "Photometer reading in cd/m²",
    resolution: "0.1 cd/m²",
    repeats: "3 readings, take the median",
    valid: "The room is dark, the piece is at full brightness, and the meter is square to the face",
    unlocks: "The luminance row and the emblem test acceptance",
    cutOpen: false,
  },
  {
    point: 14,
    id: "dim-mass-actual",
    what: "Mass of the physical piece",
    where: "The whole pendant, chain off, then the chain alone",
    instrument: "Balance, 0.01 g",
    resolution: "0.01 g",
    repeats: "2 weighings each, take the mean",
    valid: "The balance is zeroed and the piece is at room temperature",
    unlocks: "The mass row, the neck load, and every mass ratio",
    cutOpen: false,
  },
  {
    point: 15,
    id: "PN-25",
    what: "Mass of structural adhesive used",
    where: "The dispenser before and after one build, or the bonded joint by difference",
    instrument: "Balance, 0.01 g",
    resolution: "0.01 g",
    repeats: "One build, weighed twice",
    valid: "The same dispenser tip is used for the whole build",
    unlocks: "The one unknown mass line in the pendant bill",
    cutOpen: false,
  },
  {
    point: 16,
    id: "dim-cavity-depth",
    what: "Check the computed cavity depth, 7.25 ±0.35 mm",
    where: "The open back, from the back land to the underside of the inset",
    instrument: "Depth micrometer",
    resolution: "0.01 mm",
    repeats: "3 readings, take the median",
    valid: "The back plate is off and the gasket is out",
    unlocks: "Confirms or refutes the computed row; a reading outside 6.93 to 7.565 mm reopens the cell and board stacks",
    cutOpen: true,
    check: true,
  },
  {
    point: 17,
    id: "dim-glass-rise",
    what: "Check the computed dome rise, 1.3 ±0.15 mm",
    where: "The glass dome, from its edge plane to its highest point",
    instrument: "Depth gauge on a surface plate, or a radius gauge",
    resolution: "0.01 mm",
    repeats: "3 readings, take the median",
    valid: "The glass is off the frame and sits on its edge, not on its face",
    unlocks: "Confirms or refutes the computed row; a reading outside 1.15 to 1.45 mm changes the bezel step",
    cutOpen: true,
    check: true,
  },
];

export const VEST_MEASUREMENT_WORK: MeasurementWork[] = [
  {
    point: 1,
    id: "d-v-201",
    what: "Chest of the model in the sheet",
    where: "Around the chest under the arms, on the person, or pit to pit on the flat-lay times two",
    instrument: "Tape measure, 1 mm graduations",
    resolution: "1 mm",
    repeats: "3 readings, take the median",
    valid: "The tape is level and snug, not tight, and the wearer is standing",
    unlocks: "The chest row, the size table, and every node position on the front sheet",
    cutOpen: false,
  },
  {
    point: 2,
    id: "d-v-202",
    what: "Opening geometry: widest hole and the strand",
    where: "Front panel, flat on the table, the largest opening near the sternum and the strand beside it",
    instrument: "Steel rule, 1 mm graduations",
    resolution: "1 mm",
    repeats: "3 openings, take the median",
    valid: "The panel is flat and not stretched; the rule is in the plane of the panel",
    unlocks: "The strand width, the open area, the gel mass, and the front sheet",
    cutOpen: false,
  },
  {
    point: 3,
    id: "d-v-203",
    what: "Hardness of the reference gel",
    where: "A flat area of the front panel, away from a node and away from a seam",
    instrument: "Shore 00 durometer, ASTM D2240",
    resolution: "1 Shore A",
    repeats: "5 readings, take the median",
    valid: "Read within 1 s of contact, on a flat area at least 6 mm thick, at 23 °C",
    unlocks: "The hardness row, the gel grade, and the tear and abrasion tests",
    cutOpen: false,
  },
  {
    point: 4,
    id: "d-v-204",
    what: "Node internal stack height",
    where: "One node, cut through the centre, from the puck floor to the top of the dome",
    instrument: "Depth micrometer or comparator",
    resolution: "0.1 mm",
    repeats: "2 nodes, one reading each",
    valid: "The cut is through the centre of the dome, not beside it",
    unlocks: "The stack height row, test t-v-24, and the electrode detail",
    cutOpen: true,
  },
  {
    point: 5,
    id: "d-v-205",
    what: "Buckle make and model, webbing width",
    where: "One side buckle: the maker's mark on the face, and the webbing through it",
    instrument: "Macro photo, then caliper",
    resolution: "0.1 mm",
    repeats: "Both buckles, one reading each",
    valid: "The mark is readable in the photograph and the caliper is on the flat webbing",
    unlocks: "The buckle row, test t-v-25, and the closure pull figure",
    cutOpen: false,
  },
  {
    point: 6,
    id: "d-v-206",
    what: "True gel colour under neutral light",
    where: "Front panel, unlit, on a neutral grey background, three spots",
    instrument: "Colour meter under D65",
    resolution: "ΔE 0.1",
    repeats: "3 spots, averaged",
    valid: "The LEDs are off, the light is D65, and the panel is not in direct sun",
    unlocks: "The colour row, the state swatches, and the colour test acceptance",
    cutOpen: false,
  },
  {
    point: 7,
    id: "V-31",
    what: "Mass of adhesive dispensed per garment",
    where: "The dispenser before and after one build",
    instrument: "Balance, 0.01 g",
    resolution: "0.01 g",
    repeats: "One build, weighed twice",
    valid: "The same cartridge and tip are used for the whole build",
    unlocks: "The one unknown mass line in the vest bill, and the 30 g ceiling",
    cutOpen: false,
  },
];

/** Every row in both instructions, in sheet order. */
export const ALL_MEASUREMENT_WORK = [...PENDANT_MEASUREMENT_WORK, ...VEST_MEASUREMENT_WORK];
