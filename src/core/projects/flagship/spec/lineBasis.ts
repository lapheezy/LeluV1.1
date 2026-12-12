/**
 * H1.53 — what every bill line rests on.
 *
 * Three states, and no fourth:
 *   verified  — a real listing, with the page and the date it was read.
 *   estimate  — a sum of material and process time at the stated rate.
 *   unquoted  — no supplier price yet. It carries no money and is excluded
 *               from the priced total. A guessed figure is a plug.
 */

import type { CostComponent } from "../Specification";

export interface LineBasisRow {
  basis: "verified" | "estimate" | "unquoted";
  /** AUD per unit. Zero for an unquoted line: it has no price. */
  aud: number;
  price?: CostComponent[];
  note: string;
}

const RATE = 33.85;
const SILICONE_PER_G = 86.9 / 1000;

const silicone = (grams: number): CostComponent => ({
  label: `Platinum-cure silicone, 35 Shore A, ${grams} g`,
  aud: Math.round(grams * SILICONE_PER_G * 100) / 100,
  basis: "verified",
  source: "Dalchem (Australia), Silastomer P35 addition-cure silicone, 5 kg kit A$434.50 including GST, read 2026-12-12",
  checkedOn: "2026-12-12",
  arithmetic: `${grams} g x A$86.90/kg = A$${(grams * SILICONE_PER_G).toFixed(2)}`,
});

const minutes = (label: string, min: number): CostComponent => ({
  label,
  aud: Math.round((min / 60) * RATE * 100) / 100,
  basis: "estimate",
  source: "Fair Work Pay Guide MA000010, C12 casual A$33.85/h, effective 1 July 2026, published 2026-07-28",
  checkedOn: "2026-12-12",
  arithmetic: `${min} min; ${min} / 60 x 33.85 = A$${((min / 60) * RATE).toFixed(2)}`,
});

const unquoted = (what: string): LineBasisRow => ({
  basis: "unquoted",
  aud: 0,
  note: `Unquoted: ${what}. No supplier price is held, so the line carries no money and is outside the priced total.`,
});

export const VEST_LINE_BASIS: Record<string, LineBasisRow> = {
  "V-03": unquoted("a cast boss inside the panel mould, priced only with the tool"),
  "V-04": unquoted("a two-shot moulded puck, no quote"),
  "V-05": unquoted("316L domes, no quote at the required polish"),
  "V-06": unquoted("an assembled 4-layer node board, no quote"),
  "V-07": unquoted("a custom polyimide flex, no quote"),
  "V-08": unquoted("silver-plated knit tape, no quote"),
  "V-09": unquoted("a two-shot housing, no quote"),
  "V-10": unquoted("an assembled 6-layer core board, no quote"),
  "V-11": {
    basis: "verified",
    aud: 10.95,
    price: [
      {
        label: "LiPo cell 2200 mAh 3.7 V, protected, JST-PH",
        aud: 10.95,
        basis: "verified",
        source: "Ecocell, SKU LIP2-200, code LIPO-2200-604560, A$10.95 inc GST, 19 in stock, read 2026-12-12; https://ecocell.com.au/product/lipo-2200-604560/",
        checkedOn: "2026-12-12",
        arithmetic: "one cell at the listed price; 1 x 10.95 = A$10.95. IEC 62133-2 documentation is still required and is not part of this price",
      },
    ],
    note: "Verified at Ecocell. The listing does not state IEC 62133-2 paperwork, so the safety file is still open.",
  },
  "V-12": unquoted("20 mm webbing with an anchor stitch, no quote for the stitch"),
  "V-13": unquoted("a cast silicone dock insert, priced only with the tool"),
  "V-14": unquoted("a 6-pin pogo block, no quote"),
  "V-15": unquoted("a linear resonant actuator, no quote"),
  "V-16": {
    basis: "verified",
    aud: 6.3,
    price: [
      {
        label: "WS2812B strip, 1 m cut from a 5 m roll",
        aud: 6.3,
        basis: "verified",
        source: "Core Electronics, SKU CE04853, 5 m WS2812B 30 per metre white weatherproof, A$31.50 inc GST, read 2026-12-12; https://core-electronics.com.au/5m-rgb-led-strip-ws2812-30-per-meter-white-strip-weatherproof.html",
        checkedOn: "2026-12-12",
        arithmetic: "A$31.50 / 5 m = A$6.30 per metre; the bill carries 6 strips of 1 m, so 6 x 6.30 = A$37.80. The 1 m is the drawing's strip length, not a measurement",
      },
    ],
    note: "Verified per metre. The strip length is taken from the drawing and is not measured.",
  },
  "V-17": {
    basis: "verified",
    aud: 1,
    price: [
      {
        label: "20 mm webbing side-release buckle",
        aud: 1,
        basis: "verified",
        source: "Cams Cords, Webbing Side Release Buckle Black 20 mm, A$1.00 each, read 2026-12-12; https://www.camscords.com.au/products/webbing-side-release-buckle-black-20mm",
        checkedOn: "2026-12-12",
        arithmetic: "A$1.00 each; the bill carries 2 buckles, so 2 x 1.00 = A$2.00",
      },
    ],
    note: "Verified at Cams Cords. A moulded buckle with a metal spring bar would cost more; this is the catalogue part.",
  },
  "V-18": {
    basis: "verified",
    aud: 0.34,
    price: [
      {
        label: "20 mm polyester webbing, 220 mm",
        aud: 0.34,
        basis: "verified",
        source: "Vardhman Threads, Polyester Light Duty Ribbed Webbing Black 20 mm x 10 m, A$15.60, read 2026-12-12; https://vardhman.com.au/polyester-light-duty-ribbed-webbing-black-20mm-x-1",
        checkedOn: "2026-12-12",
        arithmetic: "A$15.60 / 10 m = A$1.56 per metre; 0.22 m x 1.56 = A$0.34 per strap; 4 straps = A$1.36",
      },
    ],
    note: "Verified per metre. The 220 mm length is the drawing's strap length.",
  },
  "V-19": unquoted("silicone binder tape, no quote"),
  "V-20": unquoted("silicone binder tape, no quote"),
  "V-21": unquoted("wider armhole binder, no quote"),
  "V-22": unquoted("a die-cut cotton-elastane patch, no quote"),
  "V-23": unquoted("350 g/m2 polyester-elastane knit, no quote"),
  "V-24": {
    basis: "estimate",
    aud: 7.47,
    price: [silicone(60), minutes("Overmould shot and trim", 4)],
    note: "Broken down: 60 g of silicone at the verified kit price plus 4 minutes at the published rate.",
  },
  "V-25": {
    basis: "estimate",
    aud: 2.73,
    price: [silicone(12), minutes("Tube cut and fit", 3)],
    note: "Broken down: 12 g of silicone plus 3 minutes.",
  },
  "V-26": unquoted("a tethered charge plug, no quote"),
  "V-27": unquoted("a charger puck, no quote"),
  "V-28": unquoted("a 20 mm POM tri-glide, no quote"),
  "V-29": unquoted("an in-mould logo plate, priced only with the tool"),
  "V-30": unquoted("bonded PTFE filament, no quote"),
  "V-31": {
    basis: "verified",
    aud: 32,
    price: [
      {
        label: "Sikasil SG-20, 300 ml cartridge",
        aud: 32,
        basis: "verified",
        source: "Sydney Tools, Sika 535464 300 ml Sikasil SG20 glazing adhesive, A$32.00, read 2026-12-12; https://sydneytools.com.au/product/sika-535464-300ml-sikasil-sg20-glazing-adhesive-black",
        checkedOn: "2026-12-12",
        arithmetic: "one 300 ml cartridge at the listed price; 1 x 32.00 = A$32.00. The cartridge covers two garments at 44 832 mm2 of lap each",
      },
    ],
    note: "Verified at Sydney Tools. The old A$14.00 estimate was for 310 ml and was not a listing.",
  },
  "V-32": unquoted("conformal coating, no quote"),
  "V-33": unquoted("a silicone gap pad, no quote"),
  "V-34": unquoted("an LDS antenna flex, no quote"),
  "V-35": unquoted("a protection IC and NTC, no quote"),
  "V-36": unquoted("silicone wash plugs, no quote"),
  "V-37": unquoted("a woven care label, no quote"),
};

export const PENDANT_LINE_BASIS: Record<string, LineBasisRow> = {
  "PN-02": unquoted("printed aluminosilicate glass, no quote"),
  "PN-03": unquoted("a laser-etched PMMA light guide, no quote"),
  "PN-04": unquoted("a 6-LED flex array, no quote"),
  "PN-05": unquoted("an assembled 4-layer main board, no quote"),
  "PN-06": unquoted("a pre-certified radio module, no quote"),
  "PN-07": unquoted("a 24-bit biopotential front end, no quote"),
  "PN-08": unquoted("a 24 MHz crystal, no quote"),
  "PN-09": unquoted("the passive set, no quote"),
  "PN-10": unquoted("a low-noise regulator, no quote"),
};
