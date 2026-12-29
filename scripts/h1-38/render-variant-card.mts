/**
 * H1.55 — one read card for the two builds: totals, masses, three levers.
 */
import { writeFileSync } from "node:fs";
import { VEST_SPECIFICATION } from "../../src/core/projects/flagship/spec/VestSpecification";
import { PENDANT_SPECIFICATION } from "../../src/core/projects/flagship/spec/PendantSpecification";
import { buildVariant, biggestLevers } from "../../src/core/projects/flagship/spec/variants";

const vestC = buildVariant(VEST_SPECIFICATION, "current");
const vestV = buildVariant(VEST_SPECIFICATION, "value");
const penC = buildVariant(PENDANT_SPECIFICATION, "current");
const penV = buildVariant(PENDANT_SPECIFICATION, "value");
const money = (v: number) => `A$${v.toFixed(2)}`;
const pairC = Math.round((vestC.pricedAud + penC.pricedAud) * 100) / 100;
const pairV = Math.round((vestV.pricedAud + penV.pricedAud) * 100) / 100;
const massC = Math.round((vestC.massG + penC.massG) * 100) / 100;
const massV = Math.round((vestV.massG + penV.massG) * 100) / 100;
const levers = [...biggestLevers(VEST_SPECIFICATION), ...biggestLevers(PENDANT_SPECIFICATION)]
  .sort((a, b) => b.savedAud - a.savedAud)
  .slice(0, 3);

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

text("Two builds, one parts list", 44, 700);
text("12 December 2026  ·  LÉLU", 24, 400, "#555555");
rule();
text("CURRENT BUILD", 30, 700, "#1a5c3a");
text(`Vest      ${money(vestC.pricedAud)}   ${vestC.massG.toFixed(2)} g`, 28);
text(`Pendant   ${money(penC.pricedAud)}   ${penC.massG.toFixed(2)} g`, 28);
text(`Pair      ${money(pairC)}   ${massC.toFixed(2)} g`, 32, 700);
rule();
text("VALUE BUILD", 30, 700, "#7a4a12");
text(`Vest      ${money(vestV.pricedAud)}   ${vestV.massG.toFixed(2)} g`, 28);
text(`Pendant   ${money(penV.pricedAud)}   ${penV.massG.toFixed(2)} g`, 28);
text(`Pair      ${money(pairV)}   ${massV.toFixed(2)} g`, 32, 700);
text(`Saved ${money(Math.round((pairC - pairV) * 100) / 100)} on the pair.`, 26, 700, "#1a5c3a");
rule();
text("THE THREE BIGGEST LEVERS", 26, 700);
const SHORT: Record<string, [string, string]> = {
  "V-15": ["Vibration motors", "ERM: audible buzz, 72 h life, 50 mA."],
  "PN-06": ["Radio module", "One module: 350 mA peaks, our certification."],
  "V-08": ["Conductive bus", "Woven: no stretch under the flexing strand."],
  "PN-25": ["Structural adhesive", "Steel-filled: grey and stiffer."],
};
for (const lever of levers) {
  const [label, trade] = SHORT[lever.ref] ?? [lever.part, lever.trade.split(". ")[0] + "."];
  text(`${lever.ref}  ${money(lever.savedAud)}  ${label}`, 24, 700);
  text(trade, 21, 400, "#555555");
}
rule();
text("No stack moves. No measurement. No test.", 22, 400, "#555555");
text("The vest is prototype stage 1.", 22, 400, "#555555");

const H = y + 60;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#ffffff"/>${out.join("")}</svg>`;
writeFileSync("docs/missions/h1-38/evidence/gallery/variant-read.svg", svg);
console.log(JSON.stringify({ height: H, pairC, pairV, massC, massV }));
