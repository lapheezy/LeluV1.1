/**
 * H1.55 — two builds from one parts list.
 *
 * The current build is the bill as priced. The value build is the same bill
 * with every cheaper part that still meets its requirement. Both are generated
 * from the same source rows, so a variant can never drift into a second bill
 * written by hand.
 *
 * A substituted part must name the requirement it still meets, by the id of the
 * dimension or the test that proves it. A cheaper part with no requirement named
 * is a cost cut, not a decision.
 */

import type { ProductSpecification } from "../Specification";

export interface VariantStackNote {
  id: string;
  before: string;
  after: string;
  /** Margin at the worst case, mm. */
  marginMm: number;
  moved: boolean;
}

export interface VariantSubstitution {
  /** The dimension or test id the cheaper part still meets. */
  requirement: string;
  part: string;
  source: string;
  /** AUD per unit. Zero when the part is removed. */
  aud: number;
  /** Grams per unit, change against the current part. */
  massDeltaG: number;
  /** True only when the listing states a mass. */
  massStated: boolean;
  trade: string;
  stack?: VariantStackNote;
}

export const VALUE_SUBSTITUTIONS: Record<string, VariantSubstitution> = {
  "V-15": {
    requirement: "d-v-110",
    part: "Mini vibration motor, 10 x 2.7 mm, ERM",
    source:
      "Core Electronics, SKU FIT0774, mini vibration motor 10x2.7 mm, A$1.76 inc GST, read 2026-12-12; https://core-electronics.com.au/mini-vibration-motor-10-2-7mm.html",
    aud: 1.76,
    massDeltaG: -0.45,
    massStated: false,
    trade:
      "It is an ERM motor, not a linear resonant actuator: it buzzes audibly, its stated life is 72 h at 3.7 V, and it is 0.7 mm thinner. The silent-tap claim no longer holds, and the coil draws 50 mA, so the driver needs a switching transistor. The mass delta is scaled from the current 2.2 g estimate by the thickness ratio, not read from the listing.",
    stack: {
      id: "fit-v-gel-liner",
      before: "10.5 mm nominal, 9.7 mm worst case, floor 6.5 mm",
      after: "unchanged: the strand is moulded to 7 mm, and a thinner motor sits inside the pocket",
      marginMm: 3.2,
      moved: false,
    },
  },
  "V-08": {
    requirement: "d-v-107",
    part: "Woven conductive fabric, silver, 20 cm square",
    source:
      "Core Electronics, SKU ADA1168, woven conductive fabric silver 20 cm square, A$10.40 inc GST, read 2026-12-12; https://core-electronics.com.au/woven-conductive-fabric-silver-20cm-square.html",
    aud: 10.4,
    massDeltaG: 0,
    massStated: false,
    trade:
      "Woven, not knit: no stretch. The bus is bonded under a cover strand that flexes with the panel, so a woven tape has less elongation and the bond sees more shear. Both listings state under 1 ohm per foot, so the electrical path is unchanged. Neither listing states a thickness, so no mass delta is claimed.",
    stack: {
      id: "fit-v-gel-liner",
      before: "10.5 mm nominal, 9.7 mm worst case, floor 6.5 mm",
      after: "unchanged; at 0.2 mm thinner the worst case is 9.5 mm, still 3.0 mm above the floor",
      marginMm: 3.2,
      moved: false,
    },
  },
  "PN-06": {
    requirement: "t-ble",
    part: "No separate radio: PN-18 carries the radio",
    source:
      "The saving is the removal of PN-06. The module that remains is Core Electronics DFR0809, ESP32-C3-MINI-1, A$8.31 inc GST, read 2026-12-12",
    aud: 0,
    massDeltaG: -0.4,
    massStated: true,
    trade:
      "The radio and the processor become one module. Peak current rises from 12 mA to about 350 mA on transmit, the 2.4 GHz certification becomes the buyer's duty, and the antenna keep-out must be redrawn. The radio link test t-ble is the one that would show it. The 0.4 g is the mass table's estimate for the module that leaves.",
    stack: {
      id: "fit-pcb-shell",
      before: "5.1 mm nominal, 4.53 mm worst case, floor 0.2 mm",
      after: "unchanged: the module sits on the board, not in the stack",
      marginMm: 4.33,
      moved: false,
    },
  },
  "PN-25": {
    requirement: "t-drop",
    part: "Permatex Steel Weld two-part epoxy, 25 ml",
    source:
      "AIMS Industrial, Permatex Steel Weld epoxy dual syringe 25 ml, A$13.10 inc GST, read 2026-12-12; https://aimsindustrial.com.au/products/permatex-steel-weld-epoxy-dual-syringe-25-ml",
    aud: 13.1,
    massDeltaG: 0,
    massStated: false,
    trade:
      "Steel-filled and grey, not clear: a stiffer bond line, no optical clarity, and a higher modulus that puts more peel load on the frame joint. The drop test t-drop is the one that would show a cracked bond. The listing states no mass, so no delta is claimed.",
  },
};

export interface VariantRow {
  ref: string;
  name: string;
  qty: number;
  part: string;
  unitCostAud: number;
  lineAud: number;
  massG: number;
  lineMassG: number;
  /** Named only when the part differs from the current build. */
  requirement: string | null;
  changed: boolean;
}

export interface Variant {
  id: "current" | "value";
  label: string;
  rows: VariantRow[];
  pricedAud: number;
  massG: number;
  changedRefs: string[];
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Build one variant from the bill. Both variants read the same rows. */
export function buildVariant(spec: ProductSpecification, id: "current" | "value"): Variant {
  const rows: VariantRow[] = spec.bom.map((entry) => {
    const sub = id === "value" ? VALUE_SUBSTITUTIONS[entry.ref] : undefined;
    const unitCostAud = sub ? sub.aud : entry.unitCostAud;
    const massG = sub ? round((entry.massG ?? 0) + sub.massDeltaG) : (entry.massG ?? 0);
    return {
      ref: entry.ref,
      name: entry.name,
      qty: entry.qty,
      part: sub ? sub.part : entry.name,
      unitCostAud,
      lineAud: round(unitCostAud * entry.qty),
      massG,
      lineMassG: round(massG * entry.qty),
      requirement: sub ? sub.requirement : null,
      changed: Boolean(sub),
    };
  });
  return {
    id,
    label: id === "value" ? "Value build" : "Current build",
    rows,
    pricedAud: round(rows.reduce((sum, row) => sum + row.lineAud, 0)),
    massG: round(rows.reduce((sum, row) => sum + row.lineMassG, 0)),
    changedRefs: rows.filter((row) => row.changed).map((row) => row.ref),
  };
}

/** The three biggest levers, by money saved against the current build. */
export function biggestLevers(spec: ProductSpecification, count = 3) {
  return spec.bom
    .filter((entry) => VALUE_SUBSTITUTIONS[entry.ref])
    .map((entry) => {
      const sub = VALUE_SUBSTITUTIONS[entry.ref];
      return {
        ref: entry.ref,
        name: entry.name,
        part: sub.part,
        savedAud: round((entry.unitCostAud - sub.aud) * entry.qty),
        trade: sub.trade,
        requirement: sub.requirement,
      };
    })
    .sort((a, b) => b.savedAud - a.savedAud)
    .slice(0, count);
}
