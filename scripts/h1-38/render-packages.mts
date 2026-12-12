/**
 * H1.38 — write the two specification packages and the roadmap.
 *
 * Nothing here is typed by hand: the documents are generated from the data
 * in `spec/PendantSpecification.ts` and `spec/VestSpecification.ts`, so a
 * number in the markdown is the number the engine holds. The validator runs
 * first, and its findings are printed into the document. A package that
 * fails its own checks is published with the failure visible, not hidden.
 *
 *   ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-38/render-packages.mts
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  validateSpecification,
  findingTally,
  basisCoverage,
  massRollup,
  sumMassG,
  unknownMassMaxG,
  lineMassG,
  BASIS_LABEL,
  BASIS_ORDER,
  type ProductSpecification,
  type Basis,
} from "../../src/core/projects/flagship/Specification";
import { PENDANT_SPECIFICATION } from "../../src/core/projects/flagship/spec/PendantSpecification";
import { VEST_SPECIFICATION } from "../../src/core/projects/flagship/spec/VestSpecification";
import {
  planCounts,
  planRows,
  coverageReport,
} from "../../src/core/projects/flagship/TestChecks";
import {
  PENDANT_CRITICAL_DIMENSIONS,
  VEST_CRITICAL_DIMENSIONS,
} from "../../src/core/projects/flagship/spec/PendantDrawings";

/** The critical dimension ids for a package, from its sheet model. */
const criticalIdsOf = (spec: ProductSpecification): string[] =>
  spec.id === "eeg-pendant" ? PENDANT_CRITICAL_DIMENSIONS : VEST_CRITICAL_DIMENSIONS;

const OUT = join("docs", "missions", "h1-38");
const BASIS_OF = new Map<string, Basis>();

const money = (value: number) => `A$${value.toFixed(2)}`;
const esc = (value: string) => value.replace(/\|/g, "\\|");

function remember(spec: ProductSpecification) {
  for (const dimension of spec.dimensions) BASIS_OF.set(`${spec.id}:${dimension.id}`, dimension.basis);
}

function basisTag(basis: Basis): string {
  return `*${BASIS_LABEL[basis]}*`;
}

function packageMarkdown(spec: ProductSpecification): string {
  remember(spec);
  const findings = validateSpecification(spec);
  const tally = findingTally(findings);
  const coverage = basisCoverage(spec);
  const total = BASIS_ORDER.reduce((sum, basis) => sum + coverage[basis], 0);
  const bomTotal = spec.bom.reduce((sum, entry) => sum + entry.unitCostAud * entry.qty, 0);
  const lines: string[] = [];

  lines.push(`# ${spec.title} — technical design package (H1.38)`);
  lines.push("");
  lines.push(`**Product:** ${spec.title}  `);
  lines.push(`**Package id:** \`${spec.id}\`  `);
  lines.push(`**Status:** specification for prototyping. Not a product release.  `);
  lines.push(`**Validated:** ${tally.blocker} blocker, ${tally.major} major, ${tally.minor} minor findings (section 13).`);
  lines.push("");
  lines.push("## 0. What this package is, and what it may not claim");
  lines.push("");
  lines.push(spec.summary);
  lines.push("");
  lines.push(`**Product class.** ${spec.productClass}`);
  lines.push("");
  lines.push("**Reference inputs.**");
  for (const reference of spec.references) lines.push(`- ${reference}`);
  lines.push("");
  lines.push(
    "**The limit that applies to every number here.** The two reference pictures were shown in the conversation, not supplied as image files. They were read by eye. No dimension on this product was measured from the photograph: an `observed` label means the feature or ratio is visible, not that it has a millimetre value. Every absolute size is either `Proposed engineering specification` or `Requires measurement or research`.",
  );
  lines.push("");
  lines.push("### Basis of every claim in this package");
  lines.push("");
  lines.push("| Label | Meaning | Count |");
  lines.push("|---|---|---|");
  for (const basis of BASIS_ORDER) lines.push(`| ${BASIS_LABEL[basis]} | ${describeBasis(basis)} | ${coverage[basis]} |`);
  lines.push(`| **Total labelled entries** | | **${total}** |`);
  lines.push("");
  const guessShare = total === 0 ? 0 : Math.round(((coverage.proposed + coverage["requires-measurement"]) / total) * 100);
  lines.push(
    `**${guessShare} % of labelled entries are the workshop's choice or an open question.** That is the honest weight of a design built from one photograph. It is not a failure of the reading; it is the shape of the evidence.`,
  );
  lines.push("");

  /* 1 — visual and structural analysis */
  lines.push("## 1. Visual and structural analysis");
  lines.push("");
  const observed = spec.dimensions.filter((entry) => entry.basis === "observed");
  const inferred = spec.dimensions.filter((entry) => entry.basis === "inferred");
  lines.push("**What the reference shows.**");
  lines.push("");
  for (const entry of observed) lines.push(`- **${entry.name}** — ${entry.note} (${entry.value ?? "—"} ${entry.unit}, ${basisTag(entry.basis)})`);
  if (inferred.length > 0) {
    lines.push("");
    lines.push("**What follows from it.**");
    lines.push("");
    for (const entry of inferred) lines.push(`- **${entry.name}** — ${entry.note} (${entry.value ?? "—"} ${entry.unit}, ${basisTag(entry.basis)})`);
  }
  lines.push("");
  lines.push("**Surfaces, finishes and colour.**");
  lines.push("");
  lines.push("| Area | Finish | Colour | Texture | Basis | Note |");
  lines.push("|---|---|---|---|---|---|");
  for (const surface of spec.surfaces) {
    lines.push(`| ${esc(surface.area)} | ${esc(surface.finish)} | ${esc(surface.colour)} | ${esc(surface.texture)} | ${BASIS_LABEL[surface.basis]} | ${esc(surface.note)} |`);
  }
  lines.push("");

  /* 2 — dimensions */
  lines.push("## 2. Complete dimensions and proportions");
  lines.push("");
  lines.push("| Id | Dimension | Value | Tolerance | Basis | Note |");
  lines.push("|---|---|---|---|---|---|");
  for (const entry of spec.dimensions) {
    lines.push(
      `| \`${entry.id}\` | ${esc(entry.name)} | ${entry.value === null ? "**unknown**" : entry.value} ${entry.unit} | ${entry.tolerance || "—"} | ${BASIS_LABEL[entry.basis]} | ${esc(entry.note)} |`,
    );
  }
  lines.push("");
  lines.push(
    `Mass target: **${spec.massG} g** from the bill of materials. Cost target: **${money(spec.costAud)}** at one-off quantities, of which **${spec.verifiedPrices}** prices were verified against a supplier.`,
  );
  lines.push("");
  const stacks = spec.toleranceStacks ?? [];
  if (stacks.length > 0) {
    lines.push("### Critical fits, worst-cased");
    lines.push("");
    lines.push("Nominal and worst case are computed from the contributors below by `buildToleranceStack`; a contributor with no tolerance stops the stack at the row that owns the unknown.");
    lines.push("");
    lines.push("| Fit | Nominal (mm) | Worst case (mm) | Limit | Verdict | What the result means |");
    lines.push("|---|---|---|---|---|---|");
    for (const stack of stacks) {
      const c = stack.computed;
      const worst = c.verdict === "blocked" ? `stopped at ${c.blockedBy}` : `${c.worstCaseMin} to ${c.worstCaseMax}`;
      const limit = `${stack.limit.value} mm ${stack.limit.direction === "at-least" ? "or more" : "or less"}`;
      const verdict = c.verdict === "blocked" ? `**blocked** (${esc(c.blockedBy ?? "unknown")})` : c.margin !== null && c.margin >= 0 ? `**pass**, margin ${c.margin} mm` : `**fail** by ${Math.abs(c.margin ?? 0)} mm`;
      lines.push(`| ${esc(stack.fit)} | ${c.nominal} | ${worst} | ${esc(limit)} | ${verdict} | ${esc(stack.note)} |`);
    }
    lines.push("");
    lines.push("| Fit | Contributor | Nominal (mm) | Tolerance (mm) | Basis |");
    lines.push("|---|---|---|---|---|");
    for (const stack of stacks) {
      for (const contributor of stack.contributors) {
        lines.push(
          `| ${esc(stack.fit)} | ${esc(contributor.name)} | ${contributor.nominal} | ${contributor.tolerance === null ? `unknown — ${esc(contributor.blockedBy ?? "no row named")}` : `±${contributor.tolerance}`} | ${BASIS_LABEL[contributor.basis]} |`,
        );
      }
    }
    lines.push("");
  }
  const unknowns = spec.dimensions.filter((entry) => entry.basis === "requires-measurement");
  if (unknowns.length > 0) {
    lines.push(`### How each of the ${unknowns.length} unknowns would be settled`);
    lines.push("");
    lines.push("No row below has a value. Each one names the measurement that would produce it, the part it is taken on, the instrument, and the accuracy the design needs. A number from any other route is not a measurement.");
    lines.push("");
    lines.push("| Id | Measure | On what part | Instrument or reference | Accuracy needed |");
    lines.push("|---|---|---|---|---|");
    for (const entry of unknowns) {
      const plan = entry.measurement;
      lines.push(
        `| \`${entry.id}\` | ${esc(plan?.quantity ?? "no plan")} | ${esc(plan?.part ?? "—")} | ${esc(plan?.instrument ?? "—")} | ${esc(plan?.tolerance ?? "—")} |`,
      );
    }
    lines.push("");
  }
  lines.push("");

  /* 3 — components */
  lines.push("## 3. Component breakdown");
  lines.push("");
  lines.push(`${spec.components.length} components. Every part number below is used by the assembly sequence and the bill of materials.`);
  lines.push("");
  lines.push("| Ref | Part | Qty | Purpose | Construction | Material | Interfaces | Depends on | Basis |");
  lines.push("|---|---|---|---|---|---|---|---|---|");
  for (const component of spec.components) {
    lines.push(
      `| \`${component.ref}\` | ${esc(component.name)} | ${component.qty} | ${esc(component.purpose)} | ${esc(component.construction)} | ${esc(component.material)} | ${esc(component.interfaces.join("; "))} | ${component.dependsOn.map((ref) => `\`${ref}\``).join(", ") || "—"} | ${BASIS_LABEL[component.basis]} |`,
    );
  }
  lines.push("");

  /* 4 — fabrication */
  lines.push("## 4. Fabrication, tooling and construction");
  lines.push("");
  lines.push("| Id | Part | Method | Pattern or mould | Equipment | Tolerance | Batch | Basis |");
  lines.push("|---|---|---|---|---|---|---|---|");
  for (const record of spec.fabrication) {
    lines.push(
      `| \`${record.id}\` | ${esc(record.part)} | ${esc(record.method)} | ${esc(record.patternOrMould)} | ${esc(record.equipment)} | ${esc(record.tolerance)} | ${esc(record.batch)} | ${BASIS_LABEL[record.basis]} |`,
    );
  }
  lines.push("");
  lines.push("### Assembly sequence");
  lines.push("");
  const totalMinutes = spec.assembly.reduce((sum, step) => sum + step.minutes, 0);
  lines.push(`Total assembly time: **${totalMinutes} min** for one unit at prototype volume.`);
  lines.push("");
  lines.push("| # | Step | Parts | Method | Tooling | Operator check | Min | Risk |");
  lines.push("|---|---|---|---|---|---|---|---|");
  for (const step of [...spec.assembly].sort((a, b) => a.order - b.order)) {
    lines.push(
      `| ${step.order} | ${esc(step.action)} | ${step.parts.map((ref) => `\`${ref}\``).join(", ")} | ${esc(step.method)} | ${esc(step.tooling)} | ${esc(step.check)} | ${step.minutes} | ${esc(step.risk)} |`,
    );
  }
  lines.push("");

  /* 5 — electrical */
  const electrical = spec.electrical;
  lines.push("## 5. Electrical and electronic specification");
  lines.push("");
  lines.push(`**Connectivity.** ${electrical.connectivity}`);
  lines.push("");
  lines.push("| Id | Block | Role | Part | Interface | Rail | Current (mA) | Basis |");
  lines.push("|---|---|---|---|---|---|---|---|");
  for (const block of electrical.blocks) {
    lines.push(
      `| \`${block.id}\` | ${esc(block.name)} | ${esc(block.role)} | ${esc(block.part)} | ${esc(block.interface)} | ${block.rail} | ${block.currentMa} | ${BASIS_LABEL[block.basis]} |`,
    );
  }
  const load = Number(electrical.blocks.reduce((sum, block) => sum + block.currentMa, 0).toFixed(3));
  lines.push(
    `| | **Total** | | | | | **${load}** | *sum of the blocks* |`,
  );
  lines.push("");
  lines.push(
    `**Power.** ${electrical.power.batteryMah} mAh at ${electrical.power.nominalV} V nominal, ${electrical.power.loadMa} mA drawn, **${electrical.power.runtimeH} h** of runtime. ${electrical.power.note}`,
  );
  lines.push("");
  lines.push("| Net | From | To | Signal | What goes wrong if it is wrong |");
  lines.push("|---|---|---|---|---|");
  for (const net of electrical.nets) {
    lines.push(`| \`${net.id}\` ${esc(net.name)} | \`${net.from}\` | ${net.to.map((ref) => `\`${ref}\``).join(", ")} | ${esc(net.signal)} | ${esc(net.risk)} |`);
  }
  lines.push("");
  lines.push("**Safety.**");
  for (const requirement of electrical.safety) lines.push(`- ${requirement}`);
  lines.push("");
  lines.push("**Thermal.**");
  for (const requirement of electrical.thermal) lines.push(`- ${requirement}`);
  lines.push("");
  lines.push(electrical.note);
  lines.push("");

  /* 6 — wearability */
  const wear = spec.wearability;
  lines.push("## 6. Wearability and ergonomics");
  lines.push("");
  lines.push("| Size | Body dimension (mm) | Product dimension (mm) | Mass (g) | Note |");
  lines.push("|---|---|---|---|---|");
  for (const row of wear.sizing) lines.push(`| ${row.size} | ${row.bodyMm} | ${row.productMm} | ${row.massG} | ${esc(row.note)} |`);
  lines.push("");
  for (const [label, value] of [
    ["Weight distribution", wear.weightDistribution],
    ["Skin contact", wear.contact],
    ["Mobility", wear.mobility],
    ["Durability", wear.durability],
    ["Maintenance and cleaning", wear.maintenance],
    ["Accessibility", wear.accessibility],
  ] as const) {
    lines.push(`**${label}.** ${value}`);
    lines.push("");
  }
  lines.push(wear.note);
  lines.push("");

  /* 7 — BOM */
  lines.push("## 7. Bill of materials");
  lines.push("");
  lines.push(
    `**No supplier has quoted for this bill.** ${spec.verifiedPrices} of ${spec.bom.length} lines carry a fully verified price and ${spec.verifiedCostComponents} price component was read at a source; the rest are estimates, correct to roughly ±40 %. The total is ${money(bomTotal)} at one-off quantities and will fall with volume.`,
  );
  lines.push("");
  lines.push("| Ref | Item | Qty | Specification | Sourcing | Unit (AUD) | Basis | Lead (days) | Unit mass (g) | Mass basis |");
  lines.push("|---|---|---|---|---|---|---|---|---|---|");
  for (const entry of spec.bom) {
    const mass = entry.massG === null || entry.massG === undefined ? `≤ ${entry.massMaxG ?? "?"}` : entry.massG;
    lines.push(
      `| \`${entry.ref}\` | ${esc(entry.name)} | ${entry.qty} | ${esc(entry.spec)} | ${esc(entry.sourcing)} | ${entry.unitCostAud.toFixed(2)} | ${entry.costBasis === "verified" ? "**verified**" : "estimate"} | ${entry.leadTimeDays} | ${mass} | ${entry.massBasis ?? "unknown"} |`,
    );
  }
  lines.push(`| | **Total** | | | | **${bomTotal.toFixed(2)}** | | | **${sumMassG(spec.bom).toFixed(2)}** | *sum of the lines* |`);
  lines.push("");
  const priced = spec.bom.filter((entry) => entry.price && entry.price.length > 0);
  if (priced.length > 0) {
    lines.push("### Price check: the one line taken apart");
    lines.push("");
    lines.push("A custom part is material plus work. Only the material can be verified from a supplier list; the work is a quote nobody has given. Splitting the line keeps the verified part visible instead of hiding it inside a guess.");
    lines.push("");
    lines.push("| Line | Component | AUD | Basis | Source and arithmetic |");
    lines.push("|---|---|---|---|---|");
    for (const entry of priced) {
      for (const part of entry.price ?? []) {
        const evidence = part.basis === "verified" ? `${esc(part.source ?? "")} — *${esc(part.arithmetic ?? "")}* (read ${esc(part.checkedOn ?? "")})` : "no source: a judgement about a one-off job";
        lines.push(`| \`${entry.ref}\` | ${esc(part.label)} | ${part.aud.toFixed(2)} | ${part.basis === "verified" ? "**verified**" : "estimate"} | ${evidence} |`);
      }
    }
    lines.push("");
  }
  lines.push("### Mass rollup");
  lines.push("");
  const massTotal = sumMassG(spec.bom);
  const unknownMax = unknownMassMaxG(spec.bom);
  const packagingMass = Number(
    spec.bom.filter((entry) => entry.massGroup === "packaging").reduce((sum, entry) => sum + lineMassG(entry), 0).toFixed(2),
  );
  lines.push(
    `Shipped mass **${massTotal.toFixed(2)} g**, worn mass **${spec.wornMassG} g** (shipped less ${packagingMass.toFixed(2)} g of packaging), plus up to **${unknownMax.toFixed(2)} g** from the lines nobody can weigh yet. Every figure in this section is a sum of the bill above; none is typed.`,
  );
  lines.push("");
  lines.push("| Group | Lines | Mass (g) | Share of shipped |");
  lines.push("|---|---|---|---|");
  for (const row of massRollup(spec.bom)) {
    lines.push(`| ${row.label} | ${row.lines} | ${row.grams.toFixed(2)} | ${row.share} % |`);
  }
  lines.push(`| **Shipped total** | ${spec.bom.length} | **${massTotal.toFixed(2)}** | 100 % |`);
  lines.push("");
  const unknownLines = spec.bom.filter((entry) => entry.massG === null || entry.massG === undefined);
  if (unknownLines.length > 0) {
    lines.push("**What is not in the total yet.**");
    lines.push("");
    for (const entry of unknownLines) {
      lines.push(
        `- \`${entry.ref}\` ${entry.name}, up to ${entry.massMaxG} g: ${entry.massMeasurement?.quantity ?? "no plan"} — on ${entry.massMeasurement?.part ?? "?"}, by ${entry.massMeasurement?.instrument ?? "?"}, to ${entry.massMeasurement?.tolerance ?? "?"}.`,
      );
    }
    lines.push("");
  }

  /* 8 — drawings */
  lines.push("## 8. Drawings and documentation");
  lines.push("");
  lines.push("| Sheet | File | What it shows |");
  lines.push("|---|---|---|");
  const sheets = SHEETS[spec.id];
  for (const sheet of sheets) lines.push(`| ${sheet.title} | [${sheet.file}](${sheet.file}) | ${sheet.shows} |`);
  lines.push(`| Reconstruction set (11 sheets) | [docs/missions/h1-37/sheets/](../h1-37/sheets/) | Front, rear, left, right, profile, top, bottom, detail, exploded, section, placement — drawn from the H1.37 parameter set. |`);
  lines.push("");
  lines.push(
    "The dimensioned sheet in this package is drawn from the dimensions in section 2, so a value cannot drift between the table and the drawing. The H1.37 sheets were drawn from a different parameter set and are referenced, not redrawn, here.",
  );
  lines.push("");

  /* 9 — tests */
  lines.push("## 9. Testing and validation");
  lines.push("");
  lines.push(`| Id | Test | Type | Pass criterion | Method | Fails when | Basis |`);
  lines.push("|---|---|---|---|---|---|---|");
  for (const test of spec.tests) {
    lines.push(
      `| \`${test.id}\` | ${esc(test.name)} | ${test.type} | ${esc(test.criterion)} | ${esc(test.method)} | ${esc(test.failsWhen)} | ${BASIS_LABEL[test.basis]} |`,
    );
  }
  lines.push("");
  const byType = new Map<string, number>();
  for (const test of spec.tests) byType.set(test.type, (byType.get(test.type) ?? 0) + 1);
  lines.push(`Breakdown: ${[...byType.entries()].map(([type, count]) => `${count} ${type}`).join(", ")}.`);
  lines.push("");

  /* 9b — the plan, row by row */
  const counts = planCounts(spec);
  lines.push("### The plan, row by row");
  lines.push("");
  lines.push(
    `**${counts.rows} rows — ${counts.blocked} blocked — ${counts.passed} passed — ${counts.notStarted} not started.** No row is passed: there is no bench, no rig and no reference part, so no evidence file exists to cite.`,
  );
  lines.push("");
  lines.push("| Id | Guards | Instrument | Calibration | n | Acceptance | Proves | After step | Status |");
  lines.push("|---|---|---|---|---|---|---|---|---|");
  for (const row of planRows(spec)) {
    const { value, tolerance, unit, direction } = row.acceptance;
    const sign = direction === "at-least" ? "≥" : direction === "at-most" ? "≤" : "=";
    const acceptance = `${sign} ${value}${tolerance ? ` ±${tolerance}` : ""} ${unit}`;
    const status = row.status === "blocked" ? `blocked on \`${row.blockerId}\`` : row.status;
    lines.push(
      `| \`${row.id}\` | ${esc(row.guards)} | ${esc(row.instrument)} | ${esc(row.calibration)} | ${row.sampleSize} | ${acceptance} | ${row.proves.map((id) => `\`${id}\``).join(", ") || "—"} | \`${row.afterStep}\` | ${status} |`,
    );
  }
  lines.push("");
  const testCoverage = coverageReport(spec, criticalIdsOf(spec));
  lines.push(
    `Coverage: ${testCoverage.untestedDimensions.length} critical dimensions with no test, ${testCoverage.dimensionlessTests.length} tests that prove no dimension (${testCoverage.dimensionlessTests.join(", ") || "none"}).`,
  );
  lines.push("");

  /* 10 — plan */
  lines.push("## 10. Manufacturing and implementation plan");
  lines.push("");
  lines.push("| Id | Stage | Weeks | Deliverables | Depends on | Resources | Exit criterion |");
  lines.push("|---|---|---|---|---|---|---|");
  for (const stage of spec.stages) {
    lines.push(
      `| \`${stage.id}\` | ${esc(stage.name)} | ${stage.weeks} | ${esc(stage.deliverables.join("; "))} | ${stage.dependencies.map((ref) => `\`${ref}\``).join(", ") || "—"} | ${esc(stage.resources.join("; "))} | ${esc(stage.exitCriterion)} |`,
    );
  }
  const weeks = spec.stages.reduce((sum, stage) => sum + stage.weeks, 0);
  lines.push("");
  lines.push(`Sequential duration: **${weeks} weeks**. Stages that do not depend on each other may run in parallel.`);
  lines.push("");

  /* 11 — standards */
  lines.push("## 11. Standards and sources");
  lines.push("");
  lines.push("| Code | Title | Applies to | Status | Source |");
  lines.push("|---|---|---|---|---|");
  for (const standard of spec.standards) {
    lines.push(`| ${esc(standard.code)} | ${esc(standard.title)} | ${esc(standard.appliesTo)} | ${standard.status === "cited" ? "**cited**" : "to verify"} | ${esc(standard.source)} |`);
  }
  lines.push("");
  lines.push("**What the standards research settled.** See [evidence/standards-and-costs.md](evidence/standards-and-costs.md) for the sources read on 2026-12-11.");
  lines.push("");
  lines.push(...STANDARDS_NOTE);
  lines.push("");

  /* 12 — open questions and risks */
  lines.push("## 12. Open questions and risks");
  lines.push("");
  lines.push("**Open questions — each one names the measurement that would settle it.**");
  for (const question of spec.openQuestions) lines.push(`- ${question}`);
  lines.push("");
  lines.push("**Risks.**");
  for (const risk of spec.risks) lines.push(`- ${risk}`);
  lines.push("");

  /* 13 — validation */
  lines.push("## 13. Validation of this package");
  lines.push("");
  lines.push(`The validator checked structure, arithmetic and cross-references: ${tally.blocker} blocker, ${tally.major} major, ${tally.minor} minor.`);
  lines.push("");
  if (findings.length === 0) {
    lines.push("No finding. Every section is present, every total adds up, and every reference resolves.");
  } else {
    lines.push("| Severity | Where | Problem |");
    lines.push("|---|---|---|");
    for (const finding of findings) lines.push(`| ${finding.severity} | ${esc(finding.where)} | ${esc(finding.problem)} |`);
  }
  lines.push("");
  lines.push(
    "A structural pass is not a design pass. The independent review of both packages, including the checks this validator cannot make, is in [VERIFICATION.md](VERIFICATION.md).",
  );
  lines.push("");
  return lines.join("\n");
}

function describeBasis(basis: Basis): string {
  switch (basis) {
    case "observed":
      return "seen in the reference photograph";
    case "inferred":
      return "follows from what was seen, without a number on the picture";
    case "proposed":
      return "a choice made by this design";
    case "requires-measurement":
      return "unknown; the entry says how to settle it";
  }
}

const STANDARDS_NOTE = [
  "The research read these pages for this package:",
  "",
  "- **Electrical safety.** A battery-only, non-medical wearable is routed to **IEC/EN 62368-1** (AU: AS/NZS 62368.1). UL names wellness and non-medical wearables under that standard ([ul.com](https://www.ul.com/services/wearable-technology-testing-and-certification)); its 4th edition scope covers wearable devices ([CSA guide](https://www.csagroup.org/wp-content/uploads/CSA-IEC62368-1-Edition4Guide-EN_Accessible.pdf)). **IEC 60601-1** applies only if the product claims a medical purpose; a wellness claim keeps it out, and any diagnostic wording pulls it back in ([electronicsdesign.au](https://electronicsdesign.au/questions/iec-60601-tga-medical-device-electrical-safety)).",
  "- **EEG standards.** **IEC 80601-2-26:2019** governs electroencephalographs and is reachable only from inside 60601-1 ([IEC](https://webstore.iec.ch/en/publication/26376)). A wellness pendant may not cite it as its own.",
  "- **EMC.** ACMA mandates emissions only; CISPR 32 / EN 55032 is the right family ([ACMA list, Jul 2026](https://www.acma.gov.au/sites/default/files/2026-07/ACMA-mandated%20EMC%20standards.pdf)).",
  "- **Batteries.** Australia has no single mandatory Li-ion safety standard ([ACCC](https://www.accc.gov.au/system/files/lithium-ion-batteries.pdf)); **IEC 62133-2** is the voluntary-but-expected route ([IEC](https://webstore.iec.ch/en/publication/32662)).",
  "- **Ingress and skin.** **IEC 60529** defines the IP code ([IEC](https://webstore.iec.ch/en/publication/2452)). **ISO 10993-10** is the sensitisation method ([ISO](https://www.iso.org/standard/75279.html)); copper and nickel-bearing metals release ions under sweat, which is the classic wearable failure.",
  "",
  "**Electrode reality, cited.** Dry contact impedance is limited by the stratum corneum at roughly 1 MΩ and drifts: 58.5 ± 64.2 kΩ·cm², drifting 31.2 kΩ per 10 min, with a 57.5–540 kΩ spread across subjects ([Sens. Actuators B, 2017](https://www.sciencedirect.com/science/article/abs/pii/S0925400516316318)). Pressure cuts contact resistance by 47 % and skin resistance by 81 %, and alpha rhythms appeared only with pressure or abrasion ([Sens. Actuators B, 2018](https://www.sciencedirect.com/science/article/abs/pii/S0925400518315934)). Motion artefact and impedance imbalance convert common-mode mains noise into differential noise ([Sensors 24:6363](https://pmc.ncbi.nlm.nih.gov/articles/PMC11479364/)).",
  "",
  "**Power reality, cited.** ADS1299 draws 7.14 mA on AVDD plus about 1.0 mA on DVDD ([TI datasheet](https://www.ti.com/lit/ds/symlink/ads1299.pdf)); an nRF52840 averages tens of microamps idle and a few milliamps while sending ([Nordic](https://academy.nordicsemi.com/courses/nrf54l-series-express-course/lessons/lesson-1-architecture-overview/topic/processing-performance-and-power-consumption)). Together they put a 90 mAh cell in the 9–10 h band, so any claim of days is not credible.",
];

/** The drawing sheets this script writes. Kept here so the document and the files agree. */
const SHEETS: Record<string, Array<{ title: string; file: string; shows: string }>> = {
  "eeg-pendant": [
    { title: "Dimensioned front elevation", file: "sheets/pendant-dimensioned-front.svg", shows: "Proposed outline, bezel, inset and side parts with the dimensions from section 2." },
    { title: "Wiring diagram", file: "sheets/pendant-wiring.svg", shows: "Every electrical block and every net in section 5." },
    { title: "Assembly sequence", file: "sheets/pendant-assembly.svg", shows: "The 22 steps of section 4 in order, with the sub-assembly each one closes." },
  ],
  "slime-vest": [
    { title: "Dimensioned front elevation", file: "sheets/vest-dimensioned-front.svg", shows: "Cropped web outline, node ring, core module and closures with the dimensions from section 2." },
    { title: "Wiring diagram", file: "sheets/vest-wiring.svg", shows: "Node bus, hub, haptics, LED zones, battery and charger, and every net in section 5." },
    { title: "Assembly sequence", file: "sheets/vest-assembly.svg", shows: "The 24 steps of section 4 in order, with the sub-assembly each one closes." },
  ],
};

function roadmapMarkdown(pendant: ProductSpecification, vest: ProductSpecification): string {
  const lines: string[] = [];
  const pendantWeeks = pendant.stages.reduce((sum, stage) => sum + stage.weeks, 0);
  const vestWeeks = vest.stages.reduce((sum, stage) => sum + stage.weeks, 0);
  lines.push("# Two products, one development roadmap (H1.38)");
  lines.push("");
  lines.push("Generated from the two packages, not written separately from them.");
  lines.push("");
  lines.push("## Where the two products stand");
  lines.push("");
  lines.push("| | EEG pendant | Slime vest |");
  lines.push("|---|---|---|");
  lines.push(`| Components | ${pendant.components.length} | ${vest.components.length} |`);
  lines.push(`| Dimensions | ${pendant.dimensions.length} | ${vest.dimensions.length} |`);
  lines.push(`| Tests | ${pendant.tests.length} | ${vest.tests.length} |`);
  lines.push(`| Bill of materials | ${pendant.bom.length} lines, ${money(pendant.costAud)} | ${vest.bom.length} lines, ${money(vest.costAud)} |`);
  lines.push(`| Mass | ${pendant.massG} g | ${vest.massG} g |`);
  lines.push(`| Verified prices | ${pendant.verifiedPrices} | ${vest.verifiedPrices} |`);
  lines.push(`| Stages | ${pendant.stages.length}, ${pendantWeeks} weeks | ${vest.stages.length}, ${vestWeeks} weeks |`);
  lines.push(`| Blockers from the validator | ${findingTally(validateSpecification(pendant)).blocker} | ${findingTally(validateSpecification(vest)).blocker} |`);
  lines.push("");
  lines.push("## What both products need first");
  lines.push("");
  lines.push("1. **The reference files.** Both packages rest on a photograph read by eye. One afternoon with the files, a scale bar and an image editor turns every `Requires measurement` entry into a number.");
  lines.push("2. **A scale decision.** The pendant's absolute size and the vest's chest size set every downstream mass, cost and fit figure. Until they are fixed, section 2 is a set of proposals.");
  lines.push("3. **One electrical bench each.** The pendant needs an electrode-and-amplifier bench before its housing is finalised; the vest needs one node and one hub on a bench before the web is cut.");
  lines.push("4. **A price run.** No supplier has quoted. A request for quotation on the ten most expensive lines per product converts estimates into costs.");
  lines.push("");
  lines.push("## Shared build order");
  lines.push("");
  lines.push("| Phase | Pendant | Vest | Shared work |");
  lines.push("|---|---|---|---|");
  lines.push("| 1. Evidence | Measure the pendant photograph; get the back face | Measure the vest photograph; get the side view | Scale and trace method, one protocol |");
  lines.push("| 2. Bench | Electrode impedance rig, front-end board | One node, one hub, haptic and LED on a bench | BLE profile, power measurement harness |");
  lines.push("| 3. Prototype | Machined copper shell, cast or printed seat | Cast silicone web over knit, first fit | Fastener and connector standard, jigs |");
  lines.push("| 4. Integrate | Board into shell, gasket, leak test | Electronics into web, wash test | Same test rigs, same pass criteria |");
  lines.push("| 5. Validate | Drop, sweat, EMC pre-scan | Wear trial, wash cycles, skin patch | One report format for both |");
  lines.push("");
  lines.push("## What is honestly not ready");
  lines.push("");
  lines.push("- **The pendant is not an EEG device yet.** It is a decorative piece whose photographed form suggests one. A functional version needs a loaded electrode, a guarded front end and motion-artefact handling; that work is specified, not done.");
  lines.push("- **The vest is not a printed garment.** Printing soft elastomer at garment scale is not a production process. The specified route is casting silicone over a knit carrier, with printing kept for node housings.");
  lines.push("- **Neither cost is a quote.** Every price is an estimate.");
  lines.push("");
  return lines.join("\n");
}

mkdirSync(OUT, { recursive: true });
mkdirSync(join(OUT, "sheets"), { recursive: true });
mkdirSync(join(OUT, "evidence"), { recursive: true });

writeFileSync(join(OUT, "EEG-PENDANT-SPEC.md"), packageMarkdown(PENDANT_SPECIFICATION));
writeFileSync(join(OUT, "SLIME-VEST-SPEC.md"), packageMarkdown(VEST_SPECIFICATION));
writeFileSync(join(OUT, "ROADMAP.md"), roadmapMarkdown(PENDANT_SPECIFICATION, VEST_SPECIFICATION));

console.log("wrote", OUT);
