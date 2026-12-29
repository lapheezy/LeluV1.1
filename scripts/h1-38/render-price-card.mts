/**
 * H1.54 — one read card that states the price position, big enough to read on
 * a phone. It is generated from the packages, so it cannot drift from them.
 */
import { writeFileSync } from "node:fs";
import { priceFigures } from "../../src/core/projects/flagship/Specification";
import { VEST_SPECIFICATION } from "../../src/core/projects/flagship/spec/VestSpecification";
import { PENDANT_SPECIFICATION } from "../../src/core/projects/flagship/spec/PendantSpecification";

const vest = priceFigures(VEST_SPECIFICATION);
const pendant = priceFigures(PENDANT_SPECIFICATION);
const money = (value: number) => `A$${value.toFixed(2)}`;
const catalogueVerified = vest.verifiedLines + pendant.verifiedLines;
const unquoted = vest.unquotedCount + pendant.unquotedCount;
const customUnquoted = [...VEST_SPECIFICATION.bom, ...PENDANT_SPECIFICATION.bom].filter(
  (entry) => entry.costBasis === "unquoted" && entry.kind === "custom",
).length;
const catalogueUnquoted = unquoted - customUnquoted;

const W = 800;
const out: string[] = [];
let y = 0;
const text = (value: string, size: number, weight = 400, colour = "#111111", x = 44) => {
  y += size + 12;
  out.push(
    `<text x="${x}" y="${y}" font-family="DejaVu Sans, sans-serif" font-size="${size}" font-weight="${weight}" fill="${colour}">${value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")}</text>`,
  );
};
const rule = () => {
  y += 18;
  out.push(`<line x1="44" y1="${y}" x2="${W - 44}" y2="${y}" stroke="#cccccc" stroke-width="2"/>`);
  y += 10;
};

text("Price position", 46, 700);
text("12 December 2026  ·  LÉLU", 24, 400, "#555555");
rule();
text("SLIME VEST", 30, 700, "#1a5c3a");
text(`Priced and verified    ${money(vest.verifiedAud)}   ${vest.verifiedLines} lines`, 28);
text(`Priced but estimated   ${money(vest.estimatedAud)}   ${vest.estimatedLines} lines`, 28);
text(`Priced total           ${money(vest.pricedAud)}`, 34, 700);
text(`Unquoted               ${vest.unquotedCount} lines   A$0.00`, 28);
text(`Assembly, separate     A$156.27`, 24, 400, "#555555");
text(`Tooling, separate      A$11 400`, 24, 400, "#555555");
rule();
text("EEG PENDANT", 30, 700, "#7a4a12");
text(`Priced and verified    ${money(pendant.verifiedAud)}   ${pendant.verifiedLines} lines`, 28);
text(`Priced but estimated   ${money(pendant.estimatedAud)}   ${pendant.estimatedLines} line`, 28);
text(`Priced total           ${money(pendant.pricedAud)}`, 34, 700);
text(`Unquoted               ${pendant.unquotedCount} lines   A$0.00`, 28);
rule();
text(`${catalogueVerified} lines now rest on a real listing.`, 26, 700);
text(`${unquoted} lines are unquoted.`, 24);
text(`${customUnquoted} custom. ${catalogueUnquoted} catalogue parts with no listing.`, 24);
text("A guess is not a price.", 22, 400, "#555555");
text("No page, no date: the line carries nothing.", 22, 400, "#555555");
text("No measurement. No test. The vest is prototype stage 1.", 22, 400, "#555555");

const H = y + 60;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#ffffff"/>${out.join("")}</svg>`;
const target = "docs/missions/h1-38/evidence/gallery/price-position-read.svg";
writeFileSync(target, svg);
console.log(JSON.stringify({ target, width: W, height: H, vest, pendant }));
