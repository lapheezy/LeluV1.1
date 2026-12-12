/**
 * H1.56 — the quote set.
 *
 * One pack per unquoted line, grouped by the shop type that can answer it. The
 * pack is the whole question: what the part is, the material, the quantities,
 * the process, the tolerance, the finish, the drawing and its hash, the
 * inspection, and what the reply must state.
 *
 * Nothing here holds a price. A price only exists when a shop writes one, and
 * that lands in the tracker, not in this file.
 */

export type RfqGroup =
  | "Silicone casting"
  | "Copper machining"
  | "PCB and flex"
  | "Soft goods"
  | "Assembly and overmould"
  | "Components and stock";

export const RFQ_GROUPS: RfqGroup[] = [
  "Silicone casting",
  "Copper machining",
  "PCB and flex",
  "Soft goods",
  "Assembly and overmould",
  "Components and stock",
];

export const RFQ_GROUP_ASK: Record<RfqGroup, string> = {
  "Silicone casting": "Casting shop with a platinum-cure silicone and a vacuum pot: the cast parts and the bonded joints.",
  "Copper machining": "Precision metal shop: copper plate and strip, stainless domes and plates, milling, forming and laser cutting.",
  "PCB and flex": "Board house and flex fabricator: the node and core boards, the pendant board and the polyimide tails.",
  "Soft goods": "Cut-and-sew shop for knit, binder and patch work, with a bar tacker and a cover stitch.",
  "Assembly and overmould": "Moulder with a second-shot press: the puck, the core housing, the overmould and the in-mould plate.",
  "Components and stock": "Distributor or specialist stockist: the parts where a catalogue exists but no AUD price was published.",
};

export interface RfqPack {
  ref: string;
  group: RfqGroup;
  what: string;
  material: string;
  process: string;
  tolerance: string;
  finish: string;
  inspection: string;
  /** Sheet ids that show the part. The renderer turns them into files and hashes. */
  sheets: string[];
  notes: string;
}

export const RFQ_PACKS: RfqPack[] = [
  {
    ref: "V-03",
    group: "Silicone casting",
    what: "Strand junction doubler: a raised boss cast into the panel at each crossing, 12 per garment.",
    material: "Platinum-cure silicone, 35 Shore A, translucent lime, same batch as the panel. No peroxide cure.",
    process: "Cast in the panel mould as a raised boss on the strand crossing. No separate part, no second bond.",
    tolerance: "Boss height +0.3 / -0 mm above the strand face; footprint ±0.5 mm; no flash on the skin face.",
    finish: "Moulded, matte. No release agent on the skin face; state your release system.",
    inspection: "Boss height at five crossings per panel, 0.01 mm. No void visible at 2x. One peel check where the boss meets the strand.",
    sheets: ["vest-dimensioned-front", "vest-section-gel"],
    notes: "This part is the reason the panel mould has a raised feature. Quote it with V-01 and V-02, not alone.",
  },
  {
    ref: "V-04",
    group: "Assembly and overmould",
    what: "Biofeedback node puck: two-shot housing that holds the electrode pair and its board, 12 per garment.",
    material: "Glass-filled nylon core, TPE overmould, 60 Shore A. Both grades must be skin-contact rated.",
    process: "Two-shot injection. Bayonet seat moulded in. Potted after assembly by us, not by you.",
    tolerance: "Bayonet seat diameter ±0.1 mm; puck height ±0.2 mm; dome seat depth ±0.05 mm.",
    finish: "Moulded. No paint, no lacquer. Texture on the outer face per the drawing.",
    inspection: "Bayonet fit on a gauge, 3 parts. Dome seat depth on a depth gauge, 3 parts. Water leak check at 0.2 bar on 3 parts.",
    sheets: ["vest-dimensioned-front", "vest-detail-electrode", "vest-exploded"],
    notes: "Tooling is the larger number here. Say what the tool covers: one cavity or a family tool for 12 seats.",
  },
  {
    ref: "V-05",
    group: "Copper machining",
    what: "Electrode dome pair: 0.4 mm stainless dome, press-formed, electropolished, press-fit into the puck. 12 pairs per garment.",
    material: "316L stainless steel, 0.4 mm, medical-grade sheet. Certificate of conformity required.",
    process: "Press forming, trimming, electropolishing. No plating.",
    tolerance: "Dome diameter ±0.05 mm; crown height ±0.05 mm; edge burr under 0.02 mm.",
    finish: "Electropolished, Ra 0.4 µm or better on the skin face. Passivation per ASTM B912.",
    inspection: "Crown height and diameter on 5 parts, 0.01 mm. Burr check under a microscope. Surface finish certificate.",
    sheets: ["vest-detail-electrode", "vest-dimensioned-front"],
    notes: "The polish is the requirement, not the shape: a rough dome reads noise. Say if you cannot electropolish at this size.",
  },
  {
    ref: "V-06",
    group: "PCB and flex",
    what: "Node PCB: 24 mm round, 4-layer, SMT both sides, assembled and coated. 12 per garment.",
    material: "FR-4, 0.8 mm, ENIG. IPC-6012 class 2 minimum.",
    process: "Fabricate, stencil, assemble both sides, reflow, electrical test. Coating applied by us.",
    tolerance: "Board diameter ±0.1 mm; hole position ±0.05 mm; finished thickness 0.8 ±0.1 mm.",
    finish: "ENIG, 0.05 to 0.1 µm gold over nickel. No HASL.",
    inspection: "Flying probe on every board. AOI both sides. First article with X-ray on the BGA land.",
    sheets: ["vest-wiring", "vest-detail-electrode"],
    notes: "The board outline is on the electrode sheet; the netlist is on the wiring sheet. We supply the Gerbers and the BOM.",
  },
  {
    ref: "V-07",
    group: "PCB and flex",
    what: "Node flex tail: 2-layer polyimide flex, 6 mm wide, with a ZIF end. 12 per garment.",
    material: "Polyimide, 25 µm base, 1 oz rolled copper, 25 µm coverlay. Halogen free.",
    process: "Etch, coverlay, stiffener at the ZIF end, punch. No assembly.",
    tolerance: "Width ±0.1 mm; length ±0.2 mm; ZIF finger pitch ±0.02 mm.",
    finish: "ENIG on the fingers, 0.05 µm minimum. Coverlay opening ±0.1 mm.",
    inspection: "Finger pitch and width on 5 parts. Bend test at 10 mm radius, 100 cycles, no crack.",
    sheets: ["vest-wiring", "vest-detail-electrode"],
    notes: "The bend is the life test. Say the minimum bend radius you guarantee.",
  },
  {
    ref: "V-09",
    group: "Assembly and overmould",
    what: "Core module housing: two-shot shell, ultrasonic weld, gasketed lid, dock lip. One per garment.",
    material: "PC-ABS core, TPE overmould, 70 Shore A. Flame retardant V-0 on the core.",
    process: "Two-shot injection, ultrasonic weld of the lid, gasket fitted by us.",
    tolerance: "Dock lip ±0.1 mm; gasket land flatness 0.05 mm; wall 1.2 ±0.05 mm.",
    finish: "Moulded. In-mould logo plate added by us (V-29).",
    inspection: "Dock lip on a gauge. Flatness on a surface plate. Leak check at 0.2 bar on 3 parts.",
    sheets: ["vest-dimensioned-front", "vest-detail-connector", "vest-exploded"],
    notes: "This is the part that has to keep water out. State the weld process and the leak test you can do.",
  },
  {
    ref: "V-10",
    group: "PCB and flex",
    what: "Core PCB: 6-layer, 22 x 42 mm, SMT, castellated antenna keep-out. One per garment.",
    material: "FR-4, 0.8 mm, ENIG. IPC-6012 class 2.",
    process: "Fabricate, assemble, reflow, test. Keep-out must stay free of copper and of coating.",
    tolerance: "Outline ±0.1 mm; thickness 0.8 ±0.1 mm; castellation ±0.05 mm.",
    finish: "ENIG. No via in the antenna keep-out.",
    inspection: "Flying probe on every board. AOI. Impedance coupon for the 50 ohm feed if you can.",
    sheets: ["vest-wiring", "vest-detail-connector"],
    notes: "The antenna keep-out is a hard rule: copper within 3 mm detunes it.",
  },
  {
    ref: "V-13",
    group: "Silicone casting",
    what: "Dock recess insert: cast silicone insert with a moulded lip and a blind gasket face. One per garment.",
    material: "Platinum-cure silicone, 50 Shore A, translucent. Same cure family as the panel.",
    process: "Cast in a two-part mould, trimmed, bonded into the panel by us.",
    tolerance: "Lip ±0.2 mm; depth ±0.2 mm; gasket face flatness 0.1 mm.",
    finish: "Moulded, matte.",
    inspection: "Depth and lip on 3 parts. Gasket face on a surface plate. Bond test on one sample to the panel.",
    sheets: ["vest-detail-connector", "vest-dimensioned-front"],
    notes: "The insert is cast, not printed: a printed insert does not bond to the panel.",
  },
  {
    ref: "V-19",
    group: "Copper machining",
    what: "Closure anchor plate: 1.2 mm stainless plate, laser cut, two rivet holes, bonded pad. 4 per garment.",
    material: "304 stainless, 1.2 mm. No plating.",
    process: "Laser cut, deburr, tumble. Holes punched or drilled. No forming.",
    tolerance: "Outline ±0.2 mm; hole position ±0.1 mm; hole diameter ±0.05 mm; flatness 0.1 mm.",
    finish: "Deburred, brushed. No sharp edge on the webbing side.",
    inspection: "Hole position on 5 parts. Edge break check by hand and at 10x.",
    sheets: ["vest-dimensioned-front", "vest-assembly"],
    notes: "Four plates spread the closure load into the gel. A thicker plate would be stronger and would also cut the gel.",
  },
  {
    ref: "V-20",
    group: "Soft goods",
    what: "Hem and neckline binder: silicone binder tape, bonded and rolled under heat. One length per garment.",
    material: "Silicone binder tape, 20 mm, translucent. Must bond to platinum-cure silicone.",
    process: "Cut to length, bond with the same adhesive as V-31, roll under heat. We can do this if you supply the tape.",
    tolerance: "Width ±0.5 mm; bond line 0.2 ±0.05 mm; no gap over 1 mm.",
    finish: "Rolled edge, matte.",
    inspection: "Peel check on one sample per batch, 8 N per 25 mm minimum. Visual gap check along the full edge.",
    sheets: ["vest-dimensioned-front", "vest-section-gel"],
    notes: "The drawing does not state the length. Quote per metre and state the roll length you supply; we will cut.",
  },
  {
    ref: "V-21",
    group: "Soft goods",
    what: "Armhole binder: wider silicone tape, bonded in the round. 2 per garment.",
    material: "Silicone binder tape, 25 mm, translucent.",
    process: "Cut, bond, roll. Same process as V-20 with a wider tape.",
    tolerance: "Width ±0.5 mm; bond line 0.2 ±0.05 mm.",
    finish: "Rolled edge, matte.",
    inspection: "Peel check on one sample. Gap check along the armhole.",
    sheets: ["vest-elevation-side", "vest-dimensioned-front"],
    notes: "The armhole is the highest-stress edge on a pull-on garment. Say if a wider tape is not available.",
  },
  {
    ref: "V-22",
    group: "Soft goods",
    what: "Skin-contact liner patch: die-cut knit patch, bonded under the node perimeter. 12 per garment.",
    material: "Cotton-elastane knit, 180 g/m2, undyed, skin-contact rated.",
    process: "Die cut to the patch outline, edge sealed, bonded by us.",
    tolerance: "Outline ±0.3 mm; no frayed edge.",
    finish: "Cut edge sealed. No dye, no softener.",
    inspection: "Outline on 10 parts. Edge fray check after 20 wash cycles on one sample.",
    sheets: ["vest-detail-electrode", "vest-exploded"],
    notes: "The patch size is not on the drawing. Quote the die and the cut, and state the smallest patch you can cut.",
  },
  {
    ref: "V-29",
    group: "Assembly and overmould",
    what: "Logo plate: in-mould decoration on the housing face, the leaf mark. One per garment.",
    material: "Printed TPE film, 0.2 mm, colour matched to the gel.",
    process: "In-mould labelling in the second shot of V-09. We supply the artwork.",
    tolerance: "Registration ±0.3 mm to the housing face.",
    finish: "Matte, same as the housing.",
    inspection: "Registration on 5 parts. Adhesion pull test on one part.",
    sheets: ["vest-detail-connector", "vest-exploded"],
    notes: "Quote this with V-09. A separate plate that is glued on is not the same part and would stand proud.",
  },
  {
    ref: "PN-02",
    group: "Components and stock",
    what: "Inset glass: aluminosilicate pane, 0.7 mm, printed border, laser cut to the window. One per pendant.",
    material: "Aluminosilicate glass, 0.7 mm. No soda-lime.",
    process: "Laser cut, edge polish, print the border, cure. No tempering.",
    tolerance: "Outline ±0.05 mm; thickness 0.7 ±0.05 mm; print registration ±0.1 mm.",
    finish: "Polished edges, no chip over 0.05 mm.",
    inspection: "Outline on 5 parts. Chip check at 10x. Print adhesion tape test.",
    sheets: ["pendant-elevation-front", "pendant-section-cavity"],
    notes: "No Australian listing was found for a 30 mm mineral lens. State whether you cut to size or supply a watch crystal.",
  },
  {
    ref: "PN-03",
    group: "Components and stock",
    what: "Light guide: 0.8 mm PMMA sheet with a laser-etched emblem. One per pendant.",
    material: "Optical PMMA, 0.8 mm, clear.",
    process: "Laser etch the emblem on one face, cut to outline. No printing.",
    tolerance: "Outline ±0.1 mm; etch depth 0.1 ±0.02 mm.",
    finish: "Optical polish on the edges.",
    inspection: "Etch depth on 3 parts. Light test: the emblem reads even from 300 mm.",
    sheets: ["pendant-elevation-front", "pendant-detail-point"],
    notes: "No Australian listing was found for 3 mm clear rod; this is sheet, not rod. Say what sheet you stock.",
  },
  {
    ref: "PN-05",
    group: "PCB and flex",
    what: "Main PCB: 4-layer, 0.8 mm, ENIG, assembled both sides. One per pendant.",
    material: "FR-4, 0.8 mm, ENIG. IPC-6012 class 2.",
    process: "Fabricate, assemble, reflow, test. The board is small; say your panel utilisation.",
    tolerance: "Outline ±0.1 mm; thickness 0.8 ±0.1 mm; hole position ±0.05 mm.",
    finish: "ENIG, 0.05 to 0.1 µm gold.",
    inspection: "Flying probe on every board. AOI. First article X-ray.",
    sheets: ["pendant-wiring", "pendant-section-cavity"],
    notes: "We supply the Gerbers and the BOM. Ask for the panel price at 1, 10 and 50 boards.",
  },
  {
    ref: "PN-07",
    group: "Components and stock",
    what: "Biopotential front end: 24-bit, 2-channel AFE, 32-TQFP. One per pendant.",
    material: "Silicon, 32-TQFP 5 x 5 mm. Industrial temperature range.",
    process: "Supply only, tape or cut tape. We assemble.",
    tolerance: "Not applicable: this is a bought part.",
    finish: "As supplied.",
    inspection: "Certificate of conformance and date code. No counterfeits.",
    sheets: ["pendant-wiring", "pendant-section-cavity"],
    notes: "No AUD price was published. Quote the ADS1292IPBSR or an equivalent you stock, with the AUD price and the lead time.",
  },
  {
    ref: "PN-10",
    group: "Components and stock",
    what: "Low-noise 3.3 V regulator, SOT-23-5. One per pendant.",
    material: "Silicon, SOT-23-5. Low output noise, high PSRR.",
    process: "Supply only.",
    tolerance: "Not applicable.",
    finish: "As supplied.",
    inspection: "Certificate of conformance and date code.",
    sheets: ["pendant-wiring"],
    notes: "No AUD price was published. Quote a 3.3 V, 200 mA, low-noise SOT-23 part you stock.",
  },
  {
    ref: "PN-12",
    group: "Components and stock",
    what: "Fuel gauge: 1-cell ModelGauge, I2C, 8-TDFN. One per pendant.",
    material: "Silicon, 8-TDFN 2 x 2 mm.",
    process: "Supply only.",
    tolerance: "Not applicable.",
    finish: "As supplied.",
    inspection: "Certificate of conformance and date code.",
    sheets: ["pendant-wiring"],
    notes: "No AUD price was published. Quote the MAX17048G+T10 or an equivalent 1-cell gauge.",
  },
  {
    ref: "PN-14",
    group: "Components and stock",
    what: "USB-C receptacle: 16-pin, SMD, top mount. One per pendant.",
    material: "Stainless shell, 16 contacts, USB 2.0.",
    process: "Supply only, cut tape.",
    tolerance: "Not applicable.",
    finish: "As supplied.",
    inspection: "Certificate of conformance. Check the shell for damage on arrival.",
    sheets: ["pendant-section-cavity", "pendant-wiring"],
    notes: "No AUD price was published. Quote the USB4110-GF-A or an equivalent 16-pin top-mount part.",
  },
  {
    ref: "PN-17",
    group: "Copper machining",
    what: "Back plate: 1.1 mm C110 copper, 640 mm2 face, gasket land. One per pendant.",
    material: "C110 copper, 1.1 mm, bare. We price the plate; state whether you supply it.",
    process: "Mill or laser cut, deburr, flat. No plating.",
    tolerance: "Outline ±0.1 mm; flatness 0.05 mm; thickness 1.1 ±0.05 mm.",
    finish: "Brushed, then clear acrylic lacquer on the outer face only.",
    inspection: "Flatness on a surface plate. Outline on 3 parts. Lacquer thickness if you apply it.",
    sheets: ["pendant-elevation-rear", "pendant-section-cavity"],
    notes: "The plate is the gasket land: flatness is the seal. Say how you hold 0.05 mm.",
  },
  {
    ref: "PN-20",
    group: "Copper machining",
    what: "Bail: formed C110 copper strap, 1.5 mm, 22 mm developed, with a 1.8 mm bore. One per pendant.",
    material: "C110 copper strip, 1.5 mm, bare.",
    process: "Blank, form, drill the bore, deburr. No plating.",
    tolerance: "Bore 1.8 ±0.1 mm; developed length ±0.2 mm; no crack at the form.",
    finish: "Brushed, clear lacquer.",
    inspection: "Bore on 5 parts. Form check on a gauge. Bend test to 90 degrees on one part.",
    sheets: ["pendant-detail-bail", "pendant-elevation-side"],
    notes: "The bail takes the whole hanging load. A crack at the form is a fail, not a rework.",
  },
];

/** The pack for a line, or nothing when the line needs no quote. */
export function rfqPackFor(ref: string): RfqPack | undefined {
  return RFQ_PACKS.find((pack) => pack.ref === ref);
}
