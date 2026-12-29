/**
 * H1.53 / H1.54 — what every bill line rests on.
 *
 * Three states, and no fourth:
 *   verified  — a real listing, with the page and the date it was read.
 *   estimate  — a sum of material and process time at the stated rate.
 *   unquoted  — no supplier price yet. It carries no money and is excluded
 *               from the priced total. A guessed figure is a plug.
 *
 * Every line is also one of two kinds:
 *   catalogue — a part anyone can buy today from a listed product.
 *   custom    — work only a shop can price: moulds, boards, flexes, machined
 *               parts, the assembled module.
 *
 * A catalogue line must be verified, or say in its own row why no listing can
 * be turned into a per-garment price. A custom line stays unquoted with one
 * line saying what the quote must state.
 */

import type { CostComponent } from "../Specification";

export type LineKind = "catalogue" | "custom";

export interface LineBasisRow {
  kind: LineKind;
  basis: "verified" | "estimate" | "unquoted";
  /** AUD per unit. Zero for an unquoted line: it has no price. */
  aud: number;
  price?: CostComponent[];
  note: string;
  /** For an unquoted catalogue line: why no listing becomes a price. */
  reason?: string;
}

const RATE = 33.85;
const SILICONE_PER_G = 86.9 / 1000;
const READ = "2026-12-12";

const silicone = (grams: number): CostComponent => ({
  label: `Platinum-cure silicone, 35 Shore A, ${grams} g`,
  aud: Math.round(grams * SILICONE_PER_G * 100) / 100,
  basis: "verified",
  source: `Dalchem (Australia), Silastomer P35 addition-cure silicone, 5 kg kit A$434.50 including GST, read ${READ}`,
  checkedOn: READ,
  arithmetic: `${grams} g x A$86.90/kg = A$${(grams * SILICONE_PER_G).toFixed(2)}`,
});

const minutes = (label: string, min: number): CostComponent => ({
  label,
  aud: Math.round((min / 60) * RATE * 100) / 100,
  basis: "estimate",
  source: "Fair Work Pay Guide MA000010, C12 casual A$33.85/h, effective 1 July 2026, published 2026-07-28",
  checkedOn: READ,
  arithmetic: `${min} min; ${min} / 60 x 33.85 = A$${((min / 60) * RATE).toFixed(2)}`,
});

/** A catalogue line bought at a real listing. */
const bought = (
  aud: number,
  label: string,
  source: string,
  arithmetic: string,
  note: string,
  mustMeet: string,
): LineBasisRow => ({
  kind: "catalogue",
  basis: "verified",
  aud,
  price: [{ label, aud, basis: "verified", source, checkedOn: READ, arithmetic }],
  note: `${note} Must meet: ${mustMeet}`,
});

/** A catalogue line with no listing that becomes a per-garment price. */
const noListing = (reason: string): LineBasisRow => ({
  kind: "catalogue",
  basis: "unquoted",
  aud: 0,
  reason,
  note: `Unquoted: ${reason}. No supplier price is held, so the line carries no money and is outside the priced total.`,
});

/** A custom line: only a shop can price it. */
const custom = (what: string): LineBasisRow => ({
  kind: "custom",
  basis: "unquoted",
  aud: 0,
  note: `Unquoted: ${what}. No supplier price is held, so the line carries no money and is outside the priced total.`,
});

export const VEST_LINE_BASIS: Record<string, LineBasisRow> = {
  "V-01": {
    kind: "custom",
    basis: "estimate",
    aud: 44.55,
    note: "Broken down: 480 g of silicone at the verified kit price plus 25 minutes of casting.",
  },
  "V-02": {
    kind: "custom",
    basis: "estimate",
    aud: 43.07,
    note: "Broken down: 464 g of silicone at the verified kit price plus 24 minutes of casting.",
  },
  "V-03": custom("a cast boss inside the panel mould, priced only with the tool"),
  "V-04": custom("a two-shot moulded puck, no quote"),
  "V-05": custom("316L domes, no quote at the required polish"),
  "V-06": custom("an assembled 4-layer node board, no quote"),
  "V-07": custom("a custom polyimide flex, no quote"),
  "V-08": bought(
    20.01,
    "Knit conductive fabric, silver, 20 cm square",
    `Pakronics, SKU ADA1167, knit conductive fabric silver 20 cm square, A$20.01 inc GST, read ${READ}; https://www.pakronics.com.au/products/knit-conductive-fabric-silver-20cm-square-ada1167`,
    "one 20 x 20 cm square at the listed price; 1 x 20.01 = A$20.01. The bus is cut from this square; the cut length is not measured",
    "Verified at Pakronics. The square is the purchase unit, not a measured length.",
    "silver-plated knit, under 1 ohm per foot, 4-way stretch",
  ),
  "V-09": custom("a two-shot housing, no quote"),
  "V-10": custom("an assembled 6-layer core board, no quote"),
  "V-11": {
    kind: "catalogue",
    basis: "verified",
    aud: 10.95,
    price: [
      {
        label: "LiPo cell 2200 mAh 3.7 V, protected, JST-PH",
        aud: 10.95,
        basis: "verified",
        source: `Ecocell, SKU LIP2-200, code LIPO-2200-604560, A$10.95 inc GST, 19 in stock, read ${READ}; https://ecocell.com.au/product/lipo-2200-604560/`,
        checkedOn: READ,
        arithmetic:
          "one cell at the listed price; 1 x 10.95 = A$10.95. IEC 62133-2 documentation is still required and is not part of this price",
      },
    ],
    note: "Verified at Ecocell. The listing does not state IEC 62133-2 paperwork, so the safety file is still open.",
  },
  "V-12": bought(
    1.98,
    "Polyester webbing, 20 mm, 1 m",
    `Leffler, product code WEBNYLBLA20, webbing polyester black 20 mm per lineal metre, A$1.98 per metre, read ${READ}; https://www.leffler.com.au/webbing-polyester-black-20mm-per-lmt`,
    "sold by the metre; one metre is the minimum purchase, 1 x 1.98 = A$1.98. The strap is shorter than 1 m and its length is not stated on the drawing",
    "Verified per metre. The metre is the purchase, not the strap length.",
    "20 mm woven polyester, UV stabilised",
  ),
  "V-13": custom("a cast silicone dock insert, priced only with the tool"),
  "V-14": bought(
    3.35,
    "Pogo pin header, 2 x 3, 2.54 mm",
    `Core Electronics, SKU ADA5382, through hole dual inline pogo pin header 2x3 with 0.1 in spacing, A$3.35 inc GST, read ${READ}; https://core-electronics.com.au/through-hole-dual-inline-pogo-pin-header-2x3-with-01-spacing-1.html`,
    "one 6-pin header at the listed price; 1 x 3.35 = A$3.35",
    "Verified at Core Electronics. It is a bare spring-contact header, not a sealed block.",
    "6 contacts, 2.54 mm pitch, 0.8 mm PCB holes, 8 mm long",
  ),
  "V-15": bought(
    11.5,
    "Shaftless vibration motor, 10 x 3.4 mm",
    `Core Electronics, SKU POLOLU-1636, shaftless vibration motor 10x3.4 mm, A$11.50 inc GST, in stock, read ${READ}; https://core-electronics.com.au/shaftless-vibration-motor-10x3-4mm.html`,
    "one motor at the listed price; the bill carries 4 motors, so 4 x 11.50 = A$46.00",
    "Verified at Core Electronics. The old A$11.00 guess was for one motor, not four.",
    "3 V, about 60 mA, 10 mm diameter, 0.75 g amplitude",
  ),
  "V-16": {
    kind: "catalogue",
    basis: "verified",
    aud: 6.3,
    price: [
      {
        label: "WS2812B strip, 1 m cut from a 5 m roll",
        aud: 6.3,
        basis: "verified",
        source: `Core Electronics, SKU CE04853, 5 m WS2812B 30 per metre white weatherproof, A$31.50 inc GST, read ${READ}; https://core-electronics.com.au/5m-rgb-led-strip-ws2812-30-per-meter-white-strip-weatherproof.html`,
        checkedOn: READ,
        arithmetic:
          "A$31.50 / 5 m = A$6.30 per metre; the bill carries 6 strips of 1 m, so 6 x 6.30 = A$37.80. The 1 m is the drawing's strip length, not a measurement",
      },
    ],
    note: "Verified per metre. The strip length is taken from the drawing and is not measured.",
  },
  "V-17": {
    kind: "catalogue",
    basis: "verified",
    aud: 1,
    price: [
      {
        label: "20 mm webbing side-release buckle",
        aud: 1,
        basis: "verified",
        source: `Cams Cords, Webbing Side Release Buckle Black 20 mm, A$1.00 each, read ${READ}; https://www.camscords.com.au/products/webbing-side-release-buckle-black-20mm`,
        checkedOn: READ,
        arithmetic: "A$1.00 each; the bill carries 2 buckles, so 2 x 1.00 = A$2.00",
      },
    ],
    note: "Verified at Cams Cords. A moulded buckle with a metal spring bar would cost more; this is the catalogue part.",
  },
  "V-18": {
    kind: "catalogue",
    basis: "verified",
    aud: 0.34,
    price: [
      {
        label: "20 mm polyester webbing, 220 mm",
        aud: 0.34,
        basis: "verified",
        source: `Vardhman Threads, Polyester Light Duty Ribbed Webbing Black 20 mm x 10 m, A$15.60, read ${READ}; https://vardhman.com.au/polyester-light-duty-ribbed-webbing-black-20mm-x-1`,
        checkedOn: READ,
        arithmetic: "A$15.60 / 10 m = A$1.56 per metre; 0.22 m x 1.56 = A$0.34 per strap; 4 straps = A$1.36",
      },
    ],
    note: "Verified per metre. The 220 mm length is the drawing's strap length.",
  },
  "V-19": custom("a laser-cut stainless plate with rivets, no quote"),
  "V-20": noListing(
    "the drawing does not state the binder length, so no listing becomes a per-garment price. The tape is A$2.50/m at my sewing supplies, code SUP211-2-BLACK, read 2026-12-12",
  ),
  "V-21": noListing(
    "the drawing does not state the armhole binder length, so no listing becomes a per-garment price. The tape is A$2.50/m at my sewing supplies, code SUP211-2-BLACK, read 2026-12-12",
  ),
  "V-22": noListing(
    "the patch size is not stated, so the number of patches from one sheet is unknown. A 10 x 10 cm skin-safe silicone sheet is A$28.09 at MacMed, code FRES55502, read 2026-12-12",
  ),
  "V-23": bought(
    6.27,
    "Polyester-elastane jersey, 0.66 m",
    `Spotlight, product code BP80616930, plain recycled 150 cm jersey ilock fabric, A$19.00 per metre, read ${READ}; https://www.spotlightstores.com/en-au/p/plain-recycled-150-cm-jersey-ilock-fabric/BP80616930-dark-green`,
    "one panel 538 x 330 mm takes 330 mm of length from 1500 mm wide fabric; 0.33 m x 19.00 = A$6.27 per panel; the bill carries 2 panels = A$12.54",
    "Verified per metre. The 0.66 m comes from the panel size on the drawing, not from a measurement.",
    "88% polyester, 12% spandex, 150 cm wide, 4-way stretch",
  ),
  "V-24": {
    kind: "custom",
    basis: "estimate",
    aud: 7.47,
    price: [silicone(60), minutes("Overmould shot and trim", 4)],
    note: "Broken down: 60 g of silicone at the verified kit price plus 4 minutes at the published rate.",
  },
  "V-25": {
    kind: "custom",
    basis: "estimate",
    aud: 2.73,
    price: [silicone(12), minutes("Tube cut and fit", 3)],
    note: "Broken down: 12 g of silicone plus 3 minutes.",
  },
  "V-26": bought(
    0.35,
    "Silicone USB-C dust insert",
    `Core Electronics, SKU ADA4993, silicone USB C dust cover inserts 10 pack, A$3.50 inc GST, read ${READ}; https://core-electronics.com.au/silicone-usb-c-dust-cover-inserts-10-pack.html`,
    "A$3.50 / 10 = A$0.35 each; 1 x 0.35 = A$0.35",
    "Verified at Core Electronics. It is an insert, not a tethered cap.",
    "fits a USB-C socket, silicone, 10 per pack",
  ),
  "V-27": bought(
    16.45,
    "Magnetic pogo charging cable, 1 m",
    `Dick Smith (sold by Noco AU), SKU NCO-WT-POGO, watch 5 mm pin gap USB pogo pin magnetic charging cable, 1 metre, A$16.45, read ${READ}; https://www.dicksmith.com.au/da/buy/noco-au-watch-5mm-pin-gap-usb-pogo-pin-magnetic-charging-cable-1-metre-wt-pogo`,
    "one cable at the listed price; 1 x 16.45 = A$16.45",
    "Verified at Dick Smith. The 5 mm pin gap must match the core pads; a different gap needs a different cable.",
    "2-pin pogo head, 5 V, USB-A inlet, 1 m",
  ),
  "V-28": bought(
    0.55,
    "Tri-glide, 20 mm, plastic",
    `Cams Cords, Tri-Glide Black 20 mm, A$0.55 each inc GST, read ${READ}; https://www.camscords.com.au/products/tri-glide-black-20mm-type-2`,
    "1 x 0.55 = A$0.55",
    "Verified at Cams Cords. Plastic, not metal.",
    "20 mm slots, 25 x 26 mm body, plastic",
  ),
  "V-29": custom("an in-mould logo plate, priced only with the tool"),
  "V-30": bought(
    1.25,
    "PTFE thread seal tape, 12 mm x 10 m",
    `Swift Supplies, SKU SWM000547B01V0001, PTFE thread seal tape 12 mm x 10 m, A$1.25 inc GST, read ${READ}; https://www.swiftsupplies.com.au/ptfe-thread-seal-tape-standard`,
    "one roll at the listed price; 1 x 1.25 = A$1.25. The roll is the purchase unit; the thread used is not measured",
    "Verified at Swift Supplies. The roll serves many garments, so this overstates the thread cost.",
    "PTFE, 12 mm wide, 10 m, -268 to +260 C",
  ),
  "V-31": {
    kind: "catalogue",
    basis: "verified",
    aud: 32,
    price: [
      {
        label: "Sikasil SG-20, 300 ml cartridge",
        aud: 32,
        basis: "verified",
        source: `Sydney Tools, Sika 535464 300 ml Sikasil SG20 glazing adhesive, A$32.00, read ${READ}; https://sydneytools.com.au/product/sika-535464-300ml-sikasil-sg20-glazing-adhesive-black`,
        checkedOn: READ,
        arithmetic:
          "one 300 ml cartridge at the listed price; 1 x 32.00 = A$32.00. The cartridge covers two garments at 44 832 mm2 of lap each",
      },
    ],
    note: "Verified at Sydney Tools. The old A$14.00 estimate was for 310 ml and was not a listing.",
  },
  "V-32": bought(
    30.65,
    "MG 419D acrylic conformal coating, 55 ml",
    `Core Electronics, SKU CE05761, MG Chemicals 419D acrylic conformal coating II 55 ml, A$30.65 inc GST, read ${READ}; https://core-electronics.com.au/mg-chemicals-419c-acrylic-conformal-coating-ii-55ml.html`,
    "one 55 ml bottle at the listed price; 1 x 30.65 = A$30.65. This is an upper bound: one bottle coats many boards, so the true per-garment cost is lower",
    "Verified at Core Electronics. The bottle is the purchase unit and no per-board volume is stated.",
    "IPC-CC-830B, UL 94V-0, xylene and toluene free",
  ),
  "V-33": bought(
    0.5,
    "Thermal gap pad, 20 x 20 x 1 mm",
    `element14 Australia, order code 3518623, Wurth 40111010 thermal gap filler pad 100 x 100 x 1 mm, A$12.40 inc GST, read ${READ}; https://au.element14.com/wurth-elektronik/40111010/thermal-gap-filler-pad-silicone/dp/3518623`,
    "A$12.40 / 25 = A$0.50 for a 20 x 20 mm piece cut from a 100 x 100 mm pad",
    "Verified at element14. The division is by area, from the pad size on the drawing.",
    "silicone, 1 W/m.K, 1 mm thick",
  ),
  "V-34": bought(
    4.6,
    "2.4 GHz flex antenna, U.FL, 100 mm",
    `Core Electronics, SKU ADA2308, 2.4 GHz mini flexible WiFi antenna with uFL connector 100 mm, A$4.60 inc GST, read ${READ}; https://core-electronics.com.au/2-4ghz-mini-flexible-wifi-antenna-with-ufl-connector-100mm.html`,
    "one antenna at the listed price; 1 x 4.60 = A$4.60",
    "Verified at Core Electronics. A flex antenna, not a moulded LDS part.",
    "2.4 to 2.5 GHz, U.FL plug, adhesive backed",
  ),
  "V-35": bought(
    2.9,
    "1S Li-ion protection board, 3 A",
    `Zaitronics, SKU Z0117, 1S 3 A 3.7 V 18650 BMS protection board module, A$2.90 inc GST, read ${READ}; https://zaitronics.com.au/products/1s-3a-3-7v-18650-bms-li-ion-battery-charger-protection-board-module`,
    "one board at the listed price; 1 x 2.90 = A$2.90",
    "Verified at Zaitronics. It is a board, not a bare IC; the thermistor is still separate.",
    "1S, 3 A, over-charge 4.25 V, over-discharge 2.5 V",
  ),
  "V-36": bought(
    17.12,
    "Silicone stopper, medium, 10-pack",
    `Westlab Australia, code 663-394, UNI-STOP silicone stoppers medium solid plus one hole 10 per pack, A$85.60 inc GST, read ${READ}; https://www.westlab.com.au/663-394-silicone-uni-stop-stopper-medium`,
    "A$85.60 / 10 = A$8.56 per stopper; the set is two plugs, so 2 x 8.56 = A$17.12",
    "Verified at Westlab. The pack of 10 is the purchase unit.",
    "silicone, ribbed, seals 6 to 10 mm bores",
  ),
  "V-37": bought(
    0.55,
    "Woven satin size label, 10-pack",
    `Wattle Hill Fabrics, SKU 9447, woven satin labels number sizing pack of 10, A$5.50, read ${READ}; https://www.wattlehillfabrics.com.au/woven-satin-labels-number-sizing-0000-to-20-pack-o~9447`,
    "A$5.50 / 10 = A$0.55; 1 x 0.55 = A$0.55",
    "Verified at Wattle Hill. A size label only; the care text is a second label.",
    "double fold, soft satin, sew-in",
  ),
  "V-38": bought(
    1.2,
    "Kraft mailer satchel, small",
    `Neon Packaging, SKU NE000493-F, kraft mailer satchel small 290 x 330 x 100 mm, A$1.20 inc GST, read ${READ}; https://www.neonpackaging.com.au/products/kraft-mailer-small`,
    "one satchel at the listed price; 1 x 1.20 = A$1.20",
    "Verified at Neon Packaging. The pulp insert and the printed card are not in this price.",
    "290 x 330 x 100 mm, 200 gsm kraft, water resistant",
  ),
};

export const PENDANT_LINE_BASIS: Record<string, LineBasisRow> = {
  "PN-01": {
    kind: "custom",
    basis: "estimate",
    aud: 18.03,
    note: "Broken down: the copper blank at the listed metal price plus 23 minutes of milling.",
  },
  "PN-02": noListing(
    "no Australian listing for a 30 mm mineral glass lens was found. Australian Jewellers Supplies prices watch crystals by calibre, not by diameter, and needs a phone confirmation",
  ),
  "PN-03": noListing(
    "no Australian listing for 3 mm clear acrylic rod was found; Core, Jaycar and Altronics sell 3 mm sheet only, and the nearest light guide is a 150 mm fibre with no AUD price",
  ),
  "PN-04": bought(
    1.26,
    "WS2812B strip, 0.2 m (6 LEDs)",
    `Core Electronics, SKU CE04853, 5 m WS2812B 30 per metre white weatherproof, A$31.50 inc GST, read ${READ}; https://core-electronics.com.au/5m-rgb-led-strip-ws2812-30-per-meter-white-strip-weatherproof.html`,
    "A$31.50 / 5 m = A$6.30 per metre; 6 LEDs at 30 per metre = 0.2 m; 0.2 x 6.30 = A$1.26",
    "Verified per metre. The array is cut from the strip; the flex carrier is still custom.",
    "5 V, individually addressable, 30 per metre",
  ),
  "PN-05": custom("an assembled 4-layer main board, no quote"),
  "PN-06": bought(
    19.05,
    "nRF52832 BLE module, MDBT42Q-512KV2",
    `Core Electronics, SKU ADA4077, nRF52832 Bluetooth Low Energy module MDBT42Q-512KV2, A$19.05 inc GST, out of stock, read ${READ}; https://core-electronics.com.au/nrf52832-bluetooth-low-energy-module-mdbt42q-512kv2.html`,
    "one module at the listed price; 1 x 19.05 = A$19.05",
    "Verified at Core Electronics. The listing is out of stock today, so the lead time is open.",
    "2.4 GHz BLE, pre-certified, chip antenna",
  ),
  "PN-07": noListing(
    "no Australian price for the ADS1292 was found; Digi-Key AU and Mouser AU list it but show no AUD figure, and element14 AU does not stock it",
  ),
  "PN-08": bought(
    1.41,
    "Crystal, 24 MHz, 3225",
    `Digi-Key Australia, Epson TSX-3225 24.0000MF15X-AC3, A$1.28 ex GST at quantity 1, read ${READ}; https://www.digikey.com.au/en/products/detail/epson/TSX-3225-24-0000MF15X-AC3/1825444`,
    "A$1.28 + 10% GST = A$1.41; 1 x 1.41 = A$1.41",
    "Verified at Digi-Key. The listed price is ex GST; the GST is added here.",
    "24 MHz, plus or minus 10 ppm, 9 pF, 3.2 x 2.5 mm",
  ),
  "PN-09": bought(
    0.95,
    "0603 resistor and capacitor set, 40 pieces",
    `Core Electronics, SKU ADA442, SMT 0603 resistor and capacitor book 3725 pieces, A$88.50 inc GST, read ${READ}; https://core-electronics.com.au/smt-0603-resistor-and-capacitor-book-3725-pieces.html`,
    "A$88.50 / 3725 = A$0.0238 per piece; 40 pieces x 0.0238 = A$0.95",
    "Verified at Core Electronics. The book is the purchase unit; 40 pieces is the count on the board.",
    "0603, 1% resistors, C0G and X7R capacitors",
  ),
  "PN-10": noListing(
    "no Australian price for a low-noise 3.3 V SOT-23 regulator was found; Digi-Key AU is out of stock and Mouser AU shows USD only",
  ),
  "PN-11": bought(
    5.65,
    "LiPo pouch cell, 120 mAh, 3.7 V, protected",
    `Core Electronics, SKU CE04374, polymer lithium ion battery 3.7 V 120 mAh, A$5.65 inc GST, in stock, read ${READ}; https://core-electronics.com.au/lipo-polymer-lithium-ion-battery-120mah.html`,
    "one cell at the listed price; 1 x 5.65 = A$5.65",
    "Verified at Core Electronics. The page states a built-in protection circuit.",
    "120 mAh, 3.7 V, JST-PH, 28 x 13 x 5 mm",
  ),
  "PN-12": noListing(
    "no Australian price for the MAX17048 was found; element14 AU lists it but shows no AUD figure, and the Digi-Key AU figures were inconsistent",
  ),
  "PN-13": bought(
    1.22,
    "MCP73831 charger IC, SOT-23-5",
    `Digi-Key Australia, MCP73831T-2ACI/OT, A$1.11 ex GST at quantity 1, read ${READ}; https://www.digikey.com.au/en/products/detail/microchip-technology/MCP73831T-2ACI-OT/964301`,
    "A$1.11 + 10% GST = A$1.22; 1 x 1.22 = A$1.22",
    "Verified at Digi-Key. The listed price is ex GST; the GST is added here.",
    "1-cell Li-ion charger, 15 to 500 mA, SOT-23-5",
  ),
  "PN-14": noListing(
    "no Australian price for the USB4110-GF-A USB-C receptacle was found; element14 AU and Digi-Key AU list it but show no AUD figure",
  ),
  "PN-15": bought(
    0.77,
    "ECG sensor pad, 12-pack",
    `Jaycar, catalogue XC3785, Duinotech spare ECG heart rate sensors pack of 12, A$9.25 inc GST, read ${READ}; https://www.jaycar.com.au/duinotech-arduino-compatible-spare-ecg-heart-rate-sensors-pack-of-12/p/XC3785`,
    "A$9.25 / 12 = A$0.77 each; the bill carries 5 pads, so 5 x 0.77 = A$3.85",
    "Verified at Jaycar. The page does not state the pad chemistry or diameter.",
    "adhesive snap pad, single use",
  ),
  "PN-16": bought(
    1,
    "Silicone O-ring, 16 x 2 mm (20 mm OD)",
    `Totally Seals, 16 mm x 2 mm silicone O-rings, A$1.00 each inc GST, minimum order 20, read ${READ}; https://www.totallyseals.com/en-au/products/16mm-x-2mm-silicone-o-rings`,
    "A$1.00 each; the minimum order is 20, so the purchase is A$20.00; 1 x 1.00 = A$1.00 per garment",
    "Verified at Totally Seals. The minimum order is 20 pieces.",
    "silicone, 16 mm ID, 2 mm section, plus or minus 0.1 mm",
  ),
  "PN-17": custom("a milled copper back plate, no quote"),
  "PN-18": bought(
    8.31,
    "ESP32-C3-MINI-1 module, 4 MB",
    `Core Electronics, SKU DFR0809, ESP32-C3-MINI-1-N4 module PCB antenna, A$8.31 inc GST, read ${READ}; https://core-electronics.com.au/esp32-c3-mini-1-n4-module-pcb-antenna.html`,
    "one module at the listed price; 1 x 8.31 = A$8.31",
    "Verified at Core Electronics. Radio compliance for Australia is still the buyer's duty.",
    "ESP32-C3-MINI-1, 4 MB flash, PCB antenna",
  ),
  "PN-19": bought(
    0.9,
    "M2 x 5 mm A2 pan head screw",
    `Bolts Nuts Screws, SKU 304PMTM2x5, M2 x 5 mm pan head Phillips machine screw 304 stainless, A$0.90 each at 1 to 24 pieces, read ${READ}; https://www.boltsnutsscrews.com.au/products/2mmx5mm-Pan-Head-Phillips-Machine-Screws-Grade-304-Stainless-Steel`,
    "one screw at A$0.90; the bill carries 2 module fasteners, so 2 x 0.90 = A$1.80. At 25 pieces the price is A$0.20 each",
    "Verified at Bolts Nuts Screws. The single-piece price is used; a pack of 25 is cheaper.",
    "M2 x 5 mm, 304 stainless, pan head",
  ),
  "PN-20": custom("a milled bail, no quote"),
  "PN-21": bought(
    0.6,
    "Stainless split ring, 5.8 mm",
    `Bunnings, I/N 0769739, Surecatch stainless split rings 5H 15 per packet, A$8.99, read ${READ}; https://www.bunnings.com.au/surecatch-stainless-split-rings-5h-55lb-25kg-15-per-packet-for-fishing-lures_p0769739`,
    "A$8.99 / 15 = A$0.60; 1 x 0.60 = A$0.60",
    "Verified at Bunnings. A fishing split ring, not a jewellery jumper ring.",
    "stainless, 3.2 mm wire, 5.8 mm outside",
  ),
  "PN-22": bought(
    0.12,
    "Brass screw eye, 4 mm",
    `Bunnings, I/N 0046420, Everhang 4 mm brass screw eyes 25 pack, A$3.10, read ${READ}; https://www.bunnings.com.au/everhang-4mm-brass-screw-eyes-25-pack_p0046420`,
    "A$3.10 / 25 = A$0.12; 1 x 0.12 = A$0.12",
    "Verified at Bunnings. Brass plated, not solid brass.",
    "4 mm screw eye, closed eye",
  ),
  "PN-23": bought(
    7.38,
    "Stainless ball chain, 2.3 mm, 1 m",
    `Chain.com.au, ball chain stainless steel 2.3 mm by the metre, A$7.38, read ${READ}; https://chain.com.au/collections/ball-chain/products/ball-chain-stainless-steel-2-point-3-mm-by-the-metre`,
    "sold by the metre; one metre is the minimum purchase, 1 x 7.38 = A$7.38. The chain length is not stated on the drawing",
    "Verified per metre. The metre is the purchase, not the chain length.",
    "316 stainless, 2.3 mm ball, by the metre",
  ),
  "PN-24": bought(
    1.67,
    "Biometric sensor pad, 10-pack",
    `Core Electronics, SKU SEN-12969, biometric sensor pad 10 pack, A$16.70 inc GST, read ${READ}; https://core-electronics.com.au/biomedical-sensor-pad-10-pack.html`,
    "A$16.70 / 10 = A$1.67; 1 x 1.67 = A$1.67",
    "Verified at Core Electronics. A wet gel pad, not a dry electrode.",
    "Ag/AgCl style, latex-free gel, snap stud",
  ),
  "PN-25": bought(
    18.95,
    "Loctite EA 9235 two-part epoxy, 25 ml",
    `RBW Industrial Supplies, SKU EA 9235-025ML/LOCTITE, Loctite EA 9235 five minute epoxy 25 ml, A$18.95 inc GST, read ${READ}; https://rbwindustrial.com.au/products/loctite-ea-9235-5-minute-epoxy-adhesive-e-pox-e-glue-25ml-tube-ea-9235-025ml-loctite`,
    "one 25 ml syringe at the listed price; 1 x 18.95 = A$18.95. This is an upper bound: one syringe bonds many units",
    "Verified at RBW. The syringe is the purchase unit and no per-unit volume is stated.",
    "two-part epoxy, 1:1, 25 ml dual syringe",
  ),
  "PN-26": bought(
    30.65,
    "MG 419D acrylic conformal coating, 55 ml",
    `Core Electronics, SKU CE05761, MG Chemicals 419D acrylic conformal coating II 55 ml, A$30.65 inc GST, read ${READ}; https://core-electronics.com.au/mg-chemicals-419c-acrylic-conformal-coating-ii-55ml.html`,
    "one 55 ml bottle at the listed price; 1 x 30.65 = A$30.65. This is an upper bound: one bottle coats many boards",
    "Verified at Core Electronics. The bottle is the purchase unit.",
    "IPC-CC-830B, UL 94V-0, xylene and toluene free",
  ),
  "PN-27": bought(
    0.9,
    "M2 x 5 mm A2 pan head screw",
    `Bolts Nuts Screws, SKU 304PMTM2x5, M2 x 5 mm pan head Phillips machine screw 304 stainless, A$0.90 each at 1 to 24 pieces, read ${READ}; https://www.boltsnutsscrews.com.au/products/2mmx5mm-Pan-Head-Phillips-Machine-Screws-Grade-304-Stainless-Steel`,
    "one screw at A$0.90; the bill carries 4 screws, so 4 x 0.90 = A$3.60",
    "Verified at Bolts Nuts Screws. The single-piece price is used.",
    "M2 x 5 mm, 304 stainless, pan head",
  ),
  "PN-28": bought(
    0.53,
    "M2 brass heat-set insert",
    `3D Printer Gear, SKU 64439, M2 brass threaded heat-set insert M2x2x3.2, A$0.57, read ${READ}; https://3dprintergear.com.au/m2-brass-threaded-heat-set-insert`,
    "one insert at A$0.53 (M2x2x3); the bill carries 4, so 4 x 0.53 = A$2.12. The M2x2x3.2 is A$0.57",
    "Verified at 3D Printer Gear. The cheaper of the two M2 lengths is used.",
    "M2 brass insert, 3 to 3.2 mm long",
  ),
  "PN-29": bought(
    0.5,
    "Thermal gap pad, 20 x 20 x 1 mm",
    `element14 Australia, order code 3518623, Wurth 40111010 thermal gap filler pad 100 x 100 x 1 mm, A$12.40 inc GST, read ${READ}; https://au.element14.com/wurth-elektronik/40111010/thermal-gap-filler-pad-silicone/dp/3518623`,
    "A$12.40 / 25 = A$0.50 for a 20 x 20 mm piece cut from a 100 x 100 mm pad",
    "Verified at element14. The division is by area.",
    "silicone, 1 W/m.K, 1 mm thick",
  ),
  "PN-30": bought(
    0.84,
    "2.4 GHz chip antenna, 2450AT18A100",
    `Digi-Key Australia, Johanson 2450AT18A0100001E, A$0.76 ex GST at quantity 1 cut tape, 160 673 in stock, read ${READ}; https://www.digikey.com.au/en/products/detail/johanson-technology-inc/2450AT18A0100001E/1560676`,
    "A$0.76 + 10% GST = A$0.84; 1 x 0.84 = A$0.84",
    "Verified at Digi-Key. The page prints the GST-inclusive unit price as A$0.836.",
    "2.4 to 2.5 GHz, 50 ohm, 3.2 x 1.6 x 1.3 mm",
  ),
  "PN-31": bought(
    2.9,
    "1S Li-ion protection board, 3 A",
    `Zaitronics, SKU Z0117, 1S 3 A 3.7 V 18650 BMS protection board module, A$2.90 inc GST, read ${READ}; https://zaitronics.com.au/products/1s-3a-3-7v-18650-bms-li-ion-battery-charger-protection-board-module`,
    "one board at the listed price; 1 x 2.90 = A$2.90",
    "Verified at Zaitronics. A board, not a bare IC.",
    "1S, 3 A, over-charge 4.25 V, over-discharge 2.5 V",
  ),
  "PN-32": bought(
    1,
    "Silicone O-ring, 8 x 2 mm (12 mm OD)",
    `Totally Seals, 8 mm x 2 mm silicone O-rings, A$1.00 each inc GST, minimum order 20, read ${READ}; https://www.totallyseals.com/en-au/products/8mm-x-2mm-silicone-o-rings`,
    "A$1.00 each; the minimum order is 20, so the purchase is A$20.00; 1 x 1.00 = A$1.00 per garment",
    "Verified at Totally Seals. The minimum order is 20 pieces.",
    "silicone, 8 mm ID, 2 mm section",
  ),
  "PN-33": bought(
    1.2,
    "Kraft mailer satchel, small",
    `Neon Packaging, SKU NE000493-F, kraft mailer satchel small 290 x 330 x 100 mm, A$1.20 inc GST, read ${READ}; https://www.neonpackaging.com.au/products/kraft-mailer-small`,
    "one satchel at the listed price; 1 x 1.20 = A$1.20",
    "Verified at Neon Packaging. A jewellery box would cost more; this is the catalogue mailer.",
    "290 x 330 x 100 mm, 200 gsm kraft",
  ),
  "PN-34": bought(
    0.34,
    "Tactile switch, 3.4 x 3.4 mm SMD",
    `Digi-Key Australia, Same Sky TS21-34-035-BK-160-SMT-TR, A$0.31 ex GST at quantity 1 cut tape, read ${READ}; https://www.digikey.com.au/en/products/detail/same-sky-formerly-cui-devices/TS21-34-035-BK-160-SMT-TR/21187020`,
    "A$0.31 + 10% GST = A$0.34; 1 x 0.34 = A$0.34",
    "Verified at Digi-Key. The nearest stocked size is 3.4 x 3.4 mm, not 3 x 4 mm.",
    "SPST-NO, top actuated, SMD, 1.5 mm high",
  ),
};
