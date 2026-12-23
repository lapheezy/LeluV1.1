/**
 * H1.56 — the quote tracker. One row per unquoted line, 22 rows.
 *
 * Every cell stays empty until a real reply arrives. A shop, a reply date and a
 * price come from a shop, not from us. The quote-set checker fails when a price
 * appears before a reply date, and when a line is closed with no shop.
 *
 * State: "waiting" — no pack sent. "sent" — pack left, no reply yet.
 *        "replied" — a reply is in hand, price still being checked.
 *        "closed" — a price is accepted and the line leaves the unquoted pile.
 */

import type { RfqGroup } from "./rfqPacks";

export type QuoteState = "waiting" | "sent" | "replied" | "closed";

export interface QuoteRow {
  ref: string;
  group: RfqGroup;
  pack: string;
  /** ISO date the pack was sent. Empty until Heru sends it. */
  sentOn: string | null;
  shop: string | null;
  replyOn: string | null;
  priceAud: number | null;
  leadTimeDays: number | null;
  state: QuoteState;
  note: string;
}

export const QUOTE_TRACKER: QuoteRow[] = [
  { ref: "V-03", group: "Silicone casting", pack: "RFQ-V-03-strand-junction-doubler.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "V-04", group: "Assembly and overmould", pack: "RFQ-V-04-biofeedback-node-puck.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "V-05", group: "Copper machining", pack: "RFQ-V-05-electrode-dome-pair.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "V-06", group: "PCB and flex", pack: "RFQ-V-06-node-pcb-24.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "V-07", group: "PCB and flex", pack: "RFQ-V-07-node-flex-tail.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "V-09", group: "Assembly and overmould", pack: "RFQ-V-09-core-module-housing.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "V-10", group: "PCB and flex", pack: "RFQ-V-10-core-pcb-6.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "V-13", group: "Silicone casting", pack: "RFQ-V-13-dock-recess-insert.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "V-19", group: "Copper machining", pack: "RFQ-V-19-closure-anchor-plate.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "V-20", group: "Soft goods", pack: "RFQ-V-20-hem-and-neckline.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "V-21", group: "Soft goods", pack: "RFQ-V-21-armhole-binder-wider.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "V-22", group: "Soft goods", pack: "RFQ-V-22-skin-contact-liner.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "V-29", group: "Assembly and overmould", pack: "RFQ-V-29-logo-plate-in.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "PN-02", group: "Components and stock", pack: "RFQ-PN-02-inset-glass-aluminosilicate.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "PN-03", group: "Components and stock", pack: "RFQ-PN-03-light-guide-0.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "PN-05", group: "PCB and flex", pack: "RFQ-PN-05-main-pcb-4.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "PN-07", group: "Components and stock", pack: "RFQ-PN-07-biopotential-front-end.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "PN-10", group: "Components and stock", pack: "RFQ-PN-10-low-noise-3.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "PN-12", group: "Components and stock", pack: "RFQ-PN-12-fuel-gauge-1.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "PN-14", group: "Components and stock", pack: "RFQ-PN-14-usb-c-receptacle.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "PN-17", group: "Copper machining", pack: "RFQ-PN-17-back-plate-1.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
  { ref: "PN-20", group: "Copper machining", pack: "RFQ-PN-20-bail-formed-c110.md",
    sentOn: null, shop: null, replyOn: null, priceAud: null, leadTimeDays: null, state: "waiting", note: "" },
];

/** Rows that hold a price. None, until a shop replies. */
export function pricedRows(): QuoteRow[] {
  return QUOTE_TRACKER.filter((row) => row.priceAud !== null);
}

export function rowFor(ref: string): QuoteRow | undefined {
  return QUOTE_TRACKER.find((row) => row.ref === ref);
}
