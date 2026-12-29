/**
 * ==========================================================
 * LÉLU — MASS TABLES FOR BOTH PACKAGES (H1.39)
 *
 * A total that nobody can take apart is a claim. These tables give every bill
 * line a mass, a basis and a group, so the document can print a rollup and the
 * validator can check that the total is the sum of its lines.
 *
 *   computed  arithmetic on nominal geometry at a stated density
 *   estimate  a judgement about a catalogue part, ±20 %
 *   unknown   nobody can weigh it yet: an upper bound and a measurement plan
 *
 * Densities used, g/cm³: C110 copper 8.96, brass 8.50, 304/316 stainless 7.90,
 * aluminosilicate glass 2.50, PMMA 1.18, FR-4 with copper 1.85, platinum-cure
 * silicone 1.15, silicone gap filler 2.00, packaged lithium pouch about 1.25,
 * polycarbonate-ABS 1.20, polyester knit about 0.35 per cm² of 1 mm fabric.
 * ==========================================================
 */

import type { MassTable } from "../Specification";

/* ---------------------------------- pendant -------------------------------- */

export const PENDANT_MASS: MassTable = {
  "PN-01": { massG: 10.4, basis: "computed", group: "body", note: "1 160 mm³ of C110 at 8.96 g/cm³: a 1.1 mm wall band on a 95 mm perimeter, a 9.5 mm deep shell and the 1.6 mm bezel ring." },
  "PN-02": { massG: 0.79, basis: "computed", group: "body", note: "Tapered pane, 453 mm² at 0.7 mm, aluminosilicate at 2.5 g/cm³." },
  "PN-03": { massG: 0.13, basis: "computed", group: "body", note: "112 mm³ of PMMA at 1.18 g/cm³: the emblem lines only, not the full pane." },
  "PN-04": { massG: 0.1, basis: "estimate", group: "electronics", note: "Six 0404 side-emitting LEDs on a 0.2 mm FPC, 200 mm²." },
  "PN-05": { massG: 1.3, basis: "computed", group: "electronics", note: "4-layer 0.8 mm FR-4, 600 mm² at 1.85 g/cm³, plus 0.4 g of soldered parts." },
  "PN-06": { massG: 0.4, basis: "estimate", group: "electronics", note: "nRF52840-class module, 10 × 15 mm with shielding." },
  "PN-07": { massG: 0.3, basis: "estimate", group: "electronics", note: "TQFP-64 body plus its decoupling." },
  "PN-08": { massG: 0.05, basis: "estimate", group: "electronics", note: "3225 crystal with two load capacitors." },
  "PN-09": { massG: 0.2, basis: "estimate", group: "electronics", note: "About forty 0402 parts, 5 mg each." },
  "PN-10": { massG: 0.02, basis: "estimate", group: "electronics", note: "SOT-23-5 regulator with its 1 µF capacitor." },
  "PN-11": { massG: 3, basis: "estimate", group: "electronics", note: "Catalogued 90 mAh 402030 pouch: 2.4 cm³ at the packaged density, consistent with a 2.8 to 3.2 g commercial part." },
  "PN-12": { massG: 0.02, basis: "estimate", group: "electronics", note: "1.5 × 1.5 mm gauge with a 10 mΩ shunt." },
  "PN-13": { massG: 0.03, basis: "estimate", group: "electronics", note: "2 × 2 mm linear charger." },
  "PN-14": { massG: 0.35, basis: "estimate", group: "electronics", note: "16-pin receptacle with a stainless shell." },
  "PN-15": { massG: 0.12, basis: "computed", group: "fixings", note: "Per puck: 14.1 mm³ of brass at 8.5 g/cm³. The bill carries five." },
  "PN-16": { massG: 0.1, basis: "computed", group: "fixings", note: "95 mm perimeter of 1.5 × 0.6 mm section at 1.15 g/cm³." },
  "PN-17": { massG: 6.3, basis: "computed", group: "body", note: "640 mm² face at 1.1 mm of C110 at 8.96 g/cm³." },
  "PN-18": { massG: 3.1, basis: "computed", group: "body", note: "350 mm³ of milled copper: 12.5 × 11.2 mm block with a USB-C pocket and a 2.4 mm wall." },
  "PN-19": { massG: 0.01, basis: "estimate", group: "fixings", note: "Per M1.4 × 2 torx screw. The bill carries two." },
  "PN-20": { massG: 2.6, basis: "computed", group: "chain", note: "Flat strap 8.5 × 1.5 mm, 22 mm developed, C110 at 8.96 g/cm³." },
  "PN-21": { massG: 0.15, basis: "computed", group: "chain", note: "15.1 mm mean path of 1.2 mm copper wire, 1.13 mm² section." },
  "PN-22": { massG: 0.2, basis: "estimate", group: "chain", note: "Turned eyelet, 4 mm outside diameter." },
  "PN-23": { massG: 13.3, basis: "computed", group: "chain", note: "179 links at 74 mg, from evidence/chain-derivation.md." },
  "PN-24": { massG: 1.44, basis: "computed", group: "body", note: "161 mm³ of copper: 16.8 × 8 × 1.2 mm pad." },
  "PN-25": {
    massG: null,
    basis: "unknown",
    group: "fixings",
    maxG: 1,
    measurement: {
      quantity: "Mass of adhesive dispensed per unit, weighed before and after the glass and pad are bonded",
      part: "the adhesive bead on the frame recess and the pad face",
      instrument: "0.01 g balance, one cured dummy unit",
      tolerance: "±0.1 g",
    },
    note: "A 0.15 mm bead is a volume nobody has weighed. The bound of 1 g is 0.9 cm³ of epoxy, far more than the bond line needs.",
  },
  "PN-26": { massG: 0.15, basis: "estimate", group: "electronics", note: "50 µm acrylic over 600 mm² of board, at 1.2 g/cm³." },
  "PN-27": { massG: 0.005, basis: "estimate", group: "fixings", note: "Per M1.2 × 3 torx screw. The bill carries four." },
  "PN-28": { massG: 0.055, basis: "computed", group: "fixings", note: "Per insert: 6.4 mm³ of brass at 8.5 g/cm³. The bill carries four." },
  "PN-29": { massG: 0.6, basis: "computed", group: "electronics", note: "300 mm³ of gap filler at 2.0 g/cm³." },
  "PN-30": { massG: 0.05, basis: "estimate", group: "electronics", note: "2.4 GHz ceramic chip antenna." },
  "PN-31": { massG: 0.4, basis: "estimate", group: "electronics", note: "PCM board with a 2 A fuse, bonded to the pouch." },
  "PN-32": { massG: 0.05, basis: "estimate", group: "fixings", note: "1.0 mm section silicone O-ring, 6 mm inside diameter." },
  "PN-34": { massG: 0.2, basis: "estimate", group: "electronics", note: "Switch body 0.15 g and boot 0.05 g. Not weighed." },
  "PN-33": { massG: 12, basis: "estimate", group: "packaging", note: "ESD bag 4 g and a die-cut foam insert 8 g. Not worn." },
};

/* ----------------------------------- vest ---------------------------------- */

export const VEST_MASS: MassTable = {
  "V-01": { massG: 127, basis: "computed", group: "gel", note: "87 500 mm² panel × 3 mm strand at 42 % solid, silicone at 1.15 g/cm³." },
  "V-02": { massG: 110, basis: "computed", group: "gel", note: "Back panel at 0.87 of the front area and the same 42 % solid." },
  "V-03": { massG: 2.2, basis: "computed", group: "gel", note: "20 mm boss, 6 mm thick, silicone: 1.9 cm³ at 1.15 g/cm³." },
  "V-04": { massG: 8, basis: "estimate", group: "gel", note: "34 mm two-shot puck: glass-filled nylon core and TPE skirt." },
  "V-05": { massG: 0.5, basis: "computed", group: "electronics", note: "0.4 mm 316L dome, 9 mm across." },
  "V-06": { massG: 3.5, basis: "computed", group: "electronics", note: "24 mm round 4-layer FR-4 at 1.85 g/cm³, plus 1.1 g of parts." },
  "V-07": { massG: 0.6, basis: "estimate", group: "electronics", note: "2-layer polyimide tail, 6 mm wide." },
  "V-08": { massG: 3.6, basis: "estimate", group: "electronics", note: "3 m of 8 mm silver-plated nylon tape at about 1.2 g/m." },
  "V-09": { massG: 30, basis: "computed", group: "electronics", note: "PC-ABS shell 22 × 42 × 14 mm with 2 mm walls at 1.2 g/cm³, plus the TPE overmould." },
  "V-10": { massG: 9, basis: "computed", group: "electronics", note: "6-layer FR-4, 924 mm² at 1.85 g/cm³, plus 2.5 g of parts." },
  "V-11": { massG: 42, basis: "estimate", group: "electronics", note: "Catalogued 2 200 mAh protected pouch: about 250 Wh/kg at 8.1 Wh." },
  "V-12": { massG: 4, basis: "estimate", group: "fabric", note: "20 mm polyester webbing, 220 mm, at about 18 g/m." },
  "V-13": { massG: 12, basis: "computed", group: "gel", note: "Dock insert, 10.4 cm³ of 50A silicone." },
  "V-14": { massG: 3, basis: "estimate", group: "electronics", note: "Six-pin pogo block with gold over nickel pins." },
  "V-15": { massG: 2.2, basis: "estimate", group: "electronics", note: "8 mm linear resonant actuator." },
  "V-16": { massG: 1.2, basis: "estimate", group: "electronics", note: "Flex strip with four side-firing LEDs and a cast lens." },
  "V-17": { massG: 12, basis: "estimate", group: "fixings", note: "38 mm POM side-release buckle." },
  "V-18": { massG: 3.2, basis: "estimate", group: "fabric", note: "20 mm polyester tail, 160 mm." },
  "V-19": { massG: 3.6, basis: "computed", group: "fixings", note: "25 × 15 × 1.2 mm 304 plate at 7.9 g/cm³." },
  "V-20": { massG: 6, basis: "estimate", group: "fixings", note: "2 m of silicone binder tape." },
  "V-21": { massG: 4, basis: "estimate", group: "fixings", note: "Wider armhole binder, about 1.3 m." },
  "V-22": { massG: 1.5, basis: "estimate", group: "fabric", note: "Die-cut cotton-elastane patch, 30 mm across." },
  "V-23": { massG: 70, basis: "computed", group: "fabric", note: "Cropped knit panel, about 0.2 m² of 350 g/m² polyester-elastane." },
  "V-24": { massG: 60, basis: "computed", group: "gel", note: "Second-shot silicone over the carrier: 52 cm³ of 35A." },
  "V-25": { massG: 12, basis: "computed", group: "gel", note: "1.5 m of 4 mm bore tube, 1.5 mm wall: 10.4 cm³ of silicone." },
  "V-26": { massG: 3, basis: "estimate", group: "fixings", note: "Tethered silicone charge plug." },
  "V-27": { massG: 30, basis: "estimate", group: "packaging", note: "Charger puck shipped in the pack, not worn." },
  "V-28": { massG: 2, basis: "estimate", group: "fixings", note: "20 mm POM tri-glide." },
  "V-29": { massG: 3, basis: "estimate", group: "fixings", note: "In-mould logo plate." },
  "V-30": { massG: 1, basis: "estimate", group: "fixings", note: "Bonded PTFE filament used per garment." },
  "V-31": {
    massG: null,
    basis: "unknown",
    group: "fixings",
    maxG: 30,
    measurement: {
      quantity: "Mass of adhesive dispensed per garment, weighed on the dispensers before and after a build",
      part: "the side-seam, segment-lap and node-seat beads on one size M garment",
      instrument: "0.01 g balance on the cartridge, or a cured coupon of the same bead",
      tolerance: "±2 g",
    },
    note: "A dispensed bead is a volume nobody has weighed. The bound of 30 g is a sixth of the 310 ml cartridge; the 20 832 mm² of segment lap adds 5.7 g of bead by calculation, leaving 24.3 g for the side seams and node seats inside the same ceiling.",
  },
  "V-32": { massG: 2, basis: "estimate", group: "electronics", note: "Acrylic coating on 12 node boards and the core board." },
  "V-33": { massG: 2, basis: "computed", group: "fixings", note: "1 mm gap pad cut to the cell footprint, 1 cm³ at 2.0 g/cm³." },
  "V-34": { massG: 1, basis: "estimate", group: "electronics", note: "LDS antenna flex with a U.FL plug." },
  "V-35": { massG: 0.5, basis: "estimate", group: "electronics", note: "Protection IC and NTC on a SOT-23 block." },
  "V-36": { massG: 4, basis: "estimate", group: "fixings", note: "Two tethered silicone wash plugs." },
  "V-37": { massG: 1, basis: "estimate", group: "packaging", note: "Woven size and care label." },
  "V-38": { massG: 25, basis: "estimate", group: "packaging", note: "Mailer and moulded pulp insert. Not worn." },
};
