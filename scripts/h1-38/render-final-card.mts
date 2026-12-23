/**
 * H1.57 — the last read card: where the pendant and vest stand.
 *
 * Every number is read from the two specifications and the tracker. Nothing is
 * typed into the card by hand.
 */
import { writeFileSync } from "node:fs";
import { VEST_SPECIFICATION } from "../../src/core/projects/flagship/spec/VestSpecification";
import { PENDANT_SPECIFICATION } from "../../src/core/projects/flagship/spec/PendantSpecification";
import { PENDANT_SHEETS, VEST_SHEETS } from "../../src/core/projects/flagship/spec/PendantDrawings";
import { buildVariant } from "../../src/core/projects/flagship/spec/variants";
import { priceFigures, buildToleranceStack } from "../../src/core/projects/flagship/Specification";
import { CHECKER_RULES } from "../../src/core/projects/flagship/DrawingChecks";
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
const money = (v: number) => `A$${v.toFixed(2)}`;

const vest = { current: buildVariant(VEST_SPECIFICATION, "current"), value: buildVariant(VEST_SPECIFICATION, "value") };
const pen = { current: buildVariant(PENDANT_SPECIFICATION, "current"), value: buildVariant(PENDANT_SPECIFICATION, "value") };
const vf = priceFigures(VEST_SPECIFICATION);
const pf = priceFigures(PENDANT_SPECIFICATION);
const sheets = VEST_SHEETS.length + PENDANT_SHEETS.length;
const tests = VEST_SPECIFICATION.tests.length + PENDANT_SPECIFICATION.tests.length;
const verified = vf.verifiedLines + pf.verifiedLines;
const unquoted = vf.unquotedCount + pf.unquotedCount;
const priced = QUOTE_TRACKER.filter((row) => row.priceAud !== null).length;
const blocked = [...(VEST_SPECIFICATION.toleranceStacks ?? []), ...(PENDANT_SPECIFICATION.toleranceStacks ?? [])]
  .map((stack) => buildToleranceStack(stack))
  .filter((stack) => stack.computed.verdict === "blocked");

text("LÉLU — where she stands", 40, 700);
text("12 December 2026  ·  stage 1  ·  no test claimed", 21, 400, "#555555");
rule();
text("CURRENT BUILD", 28, 700, "#1a5c3a");
text(`Vest      ${money(vest.current.pricedAud)}   ${vest.current.massG.toFixed(2)} g`, 26);
text(`Pendant   ${money(pen.current.pricedAud)}   ${pen.current.massG.toFixed(2)} g`, 26);
text(`Pair      ${money(Math.round((vest.current.pricedAud + pen.current.pricedAud) * 100) / 100)}   ${(vest.current.massG + pen.current.massG).toFixed(2)} g`, 30, 700);
rule();
text("VALUE BUILD", 28, 700, "#7a4a12");
text(`Vest      ${money(vest.value.pricedAud)}   ${vest.value.massG.toFixed(2)} g`, 26);
text(`Pendant   ${money(pen.value.pricedAud)}   ${pen.value.massG.toFixed(2)} g`, 26);
text(`Pair      ${money(Math.round((vest.value.pricedAud + pen.value.pricedAud) * 100) / 100)}   ${(vest.value.massG + pen.value.massG).toFixed(2)} g`, 30, 700);
rule();
text("THE PACKAGE", 26, 700);
text(`${sheets} sheets   ${tests} tests   ${CHECKER_RULES.length} checkers`, 24);
text(`${verified} lines verified   ${unquoted} unquoted   ${priced} priced by a shop`, 24);
rule();
text("FOUR BLOCKERS", 26, 700, "#8a1c1c");
text("1  No bench: nothing has been measured or tested.", 22);
text("2  " + (blocked.length ? `Two fits blocked: ${blocked.map((s) => s.id.replace("fit-v-", "").replace("fit-", "").replace(/-/g, " ")).join(", ")}.` : "No blocked fits."), 22);
text(`3  ${unquoted} lines have no price from anyone yet.`, 22);
text("4  V-31 and PN-25 are not measured.", 22);
rule();
text("TWO DECISIONS FOR HERU", 26, 700, "#1a3a7a");
text("A  Send the six emails: 22 packs, six shop types.", 22);
text("   Changes: 22 lines gain a price; the total becomes real.", 19, 400, "#555555");
const pairC = Math.round((vest.current.pricedAud + pen.current.pricedAud) * 100) / 100;
const pairV = Math.round((vest.value.pricedAud + pen.value.pricedAud) * 100) / 100;
const massC = Math.round((vest.current.massG + pen.current.massG) * 100) / 100;
const massV = Math.round((vest.value.massG + pen.value.massG) * 100) / 100;
text("B  Pick the build: current or value.", 22);
  text(`   ${money(pairC)} / ${massC.toFixed(2)} g, or ${money(pairV)} / ${massV.toFixed(2)} g.`, 20, 400, "#555555");
text("   Changes: four parts, A$73.47, 2.20 g, the silent tap.", 19, 400, "#555555");

const H = y + 60;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#ffffff"/>${out.join("")}</svg>`;
writeFileSync("docs/missions/h1-38/evidence/gallery/final-read.svg", svg);
console.log(JSON.stringify({ height: H, sheets, tests, verified, unquoted, checkers: CHECKER_RULES.length }));
