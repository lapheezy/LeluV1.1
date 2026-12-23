/**
 * H1.56 — one read card for the quote set: the 22 parts, the shop types, the count.
 *
 * Reads the packs and the tracker, so the card cannot drift from them.
 */
import { writeFileSync } from "node:fs";
import { RFQ_PACKS, RFQ_GROUPS, RFQ_GROUP_ASK } from "../../src/core/projects/flagship/spec/rfqPacks";
import { RFQ_INDEX } from "../../src/core/projects/flagship/spec/rfqIndex";
import { QUOTE_TRACKER } from "../../src/core/projects/flagship/spec/quoteTracker";

const W = 800;
const out: string[] = [];
let y = 0;
const text = (value: string, size: number, weight = 400, colour = "#111111") => {
  y += size + 12;
  out.push(
    `<text x="44" y="${y}" font-family="DejaVu Sans, sans-serif" font-size="${size}" font-weight="${weight}" fill="${colour}">${value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")}</text>`,
  );
};
const rule = () => {
  y += 18;
  out.push(`<line x1="44" y1="${y}" x2="${W - 44}" y2="${y}" stroke="#cccccc" stroke-width="2"/>`);
  y += 10;
};

const priced = QUOTE_TRACKER.filter((row) => row.priceAud !== null).length;
const sent = QUOTE_TRACKER.filter((row) => row.sentOn !== null).length;

text("22 parts, no price yet", 44, 700);
text("12 December 2026  ·  LÉLU", 24, 400, "#555555");
rule();
text(`${RFQ_PACKS.length} unquoted lines.  ${RFQ_INDEX.length} packs ready.`, 26, 700);
text(`${sent} sent.  ${priced} priced.  Heru decides who gets the email.`, 22, 400, "#555555");
rule();

for (const group of RFQ_GROUPS) {
  const refs = RFQ_PACKS.filter((pack) => pack.group === group).map((pack) => pack.ref);
  text(`${group.toUpperCase()}   ${refs.length}`, 26, 700, "#1a5c3a");
  for (let i = 0; i < refs.length; i += 6) {
    text(refs.slice(i, i + 6).join("   "), 22);
  }
  let rest = RFQ_GROUP_ASK[group];
  while (rest.length > 0) {
    const cut = rest.length <= 58 ? rest.length : rest.lastIndexOf(" ", 58);
    text(rest.slice(0, cut), 19, 400, "#555555");
    rest = rest.slice(cut + 1).trim();
  }
}

rule();
text("Every pack names a drawing and its SHA-256.", 21, 400, "#555555");
text("The tracker is empty until a shop replies.", 21, 400, "#555555");
text("No measurement. No test. The vest is prototype stage 1.", 19, 400, "#555555");

const H = y + 60;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#ffffff"/>${out.join("")}</svg>`;
writeFileSync("docs/missions/h1-38/evidence/gallery/quote-read.svg", svg);
console.log(JSON.stringify({ height: H, packs: RFQ_PACKS.length, groups: RFQ_GROUPS.length }));
