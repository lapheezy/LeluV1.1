/**
 * P5 — Slime Vest block, construction package, true-scale check, unknown
 * rule, 3-garment regression and ToolDispatcher scope.
 *
 * Real functions and the real ToolDispatcher/Studio exporters. No mock
 * pattern engine is used.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

if (typeof globalThis.window === "undefined") {
  (globalThis as Record<string, unknown>).window = globalThis;
}
if (typeof localStorage === "undefined") {
  const values: Record<string, string> = {};
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (key: string) => values[key] ?? null,
    setItem: (key: string, value: string) => {
      values[key] = String(value);
    },
    removeItem: (key: string) => {
      delete values[key];
    },
    clear: () => {
      for (const key of Object.keys(values)) delete values[key];
    },
    get length() {
      return Object.keys(values).length;
    },
    key: (index: number) => Object.keys(values)[index] ?? null,
  };
}

import { DEFAULT_MEASUREMENTS, cutOutline, netOutline } from "../src/core/couture/pattern";
import { crossoverBralette, oversizedBomber, wideCargoTrousers } from "../src/core/couture/fashionBlocks";
import {
  billOfMaterials,
  cuttingLayout,
  cuttingLayoutSvg,
  measureDxfPattern,
  measureSvgPattern,
  patternSheetDxf,
  patternSheetSvg,
  sewingOrder,
  techPack,
} from "../src/core/couture/sewing";
import { gradeSlimeVest, slimeVest, validateVestParams, type VestBlockParams } from "../src/core/couture/vestBlock";
import { loadVestBlockParams, verifyVestTrace, VEST_RECORD_PATH } from "../src/core/couture/vestReference";
import { dispatchToolCall, toolNameForModel } from "../src/core/tools/ToolDispatcher";
import type { CapabilityFamily } from "../src/core/tools/CapabilityFamilies";
import { registerCoutureTools } from "../src/core/couture/CoutureTools";
import { registerStudioTools } from "../src/core/studio/StudioTools";
import StudioStore from "../src/core/studio/StudioStore";

const params = loadVestBlockParams();
const bbox = (pts: Array<{ x: number; y: number }>) => {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
};
const sha = (value: unknown) => createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex");

test("P4 record, vest-spec and mask census drive the slime vest block", () => {
  assert.equal(params.schema, "p5-slime-vest-block-params");
  assert.equal(params.chestWidthMm, 405);
  assert.equal(params.vestLengthMm, 571.15);
  assert.equal(params.openingCount, 18);
  assert.equal(params.openingMinAreaPx, 200);
  assert.equal(params.trace.openings.length, 18);
  assert.ok(params.trace.openings.every((o) => o.areaPx >= 200));
  const traceCheck = verifyVestTrace(params);
  assert.equal(traceCheck.ok, true, traceCheck.details.join("; "));
  assert.ok(traceCheck.details.some((d) => d.includes("18 openings")));
  assert.equal(params.mask.offsetX, 640);
  assert.equal(params.mask.widthPx, 624);
  assert.equal(params.mask.heightPx, 825);
  assert.equal(params.mask.anchorSpanPx, 585);
  assert.equal(params.mask.centerPx, 331);
  assert.equal(params.provenance.referenceRecordId, "reference-vest-h1-58");
  assert.equal(params.provenance.specHash, "48214550");
  assert.ok(params.trace.silhouettePx.length >= 10);

  const pattern = slimeVest(params);
  const byId = (id: string) => pattern.pieces.find((p) => p.id === id);
  for (const id of [
    "vest-front-left",
    "vest-front-right",
    "vest-back",
    "vest-front-left-lining",
    "vest-front-right-lining",
    "vest-back-lining",
    "vest-shoulder-strap",
    "vest-neckline-trim",
    "vest-armhole-trim-left",
    "vest-armhole-trim-right",
    "vest-side-closure",
    "vest-hem-drip",
    "vest-hardware-placement",
  ]) {
    assert.ok(byId(id), `missing piece ${id}`);
  }
  const left = byId("vest-front-left")!;
  const right = byId("vest-front-right")!;
  const back = byId("vest-back")!;
  const uniqueOpeningIds = new Set([...(left.cutouts ?? []), ...(right.cutouts ?? [])].map((c) => c.openingId));
  assert.equal(uniqueOpeningIds.size, 18, "all 18 mask openings are cut from the traced fronts");
  assert.ok((left.cutouts ?? []).length + (right.cutouts ?? []).length >= 18);
  assert.equal(back.cutouts?.length, 6, "chosen back opening count is applied to the back panel");
  assert.equal(back.fabric, "gel");
  assert.equal(byId("vest-back-lining")!.fabric, "lining");
  assert.equal(byId("vest-side-closure")!.cut, 4);
  assert.equal(byId("vest-hem-drip")!.cut, 3);
  assert.equal(byId("vest-shoulder-strap")!.cut, 2);
  assert.equal(byId("vest-hardware-placement")!.cut, 0);
  assert.ok(bbox(netOutline(back)).width === 405);
  assert.equal(pattern.derived.frontCombinedWidthMm, 405);
  assert.equal(pattern.derived.vestLengthMm, 571.15);
  for (const piece of [left, right, back, byId("vest-side-closure")!, byId("vest-shoulder-strap")!]) {
    assert.ok(piece.label.length > 0);
    assert.ok(piece.grainline.a.y !== piece.grainline.b.y || piece.grainline.a.x !== piece.grainline.b.x);
    assert.ok(piece.seamAllowance >= 5 && piece.seamAllowance <= 20);
    assert.ok(piece.notches.length > 0);
  }
  assert.equal(pattern.checks.filter((c) => !c.ok).length, 0, pattern.checks.filter((c) => !c.ok).map((c) => c.name + ": " + c.detail).join("; "));
  assert.ok(pattern.checks.filter((c) => c.name.startsWith("seam ")).length >= 3);

  const hardwareIds = new Set((pattern.hardware ?? []).map((h) => h.id));
  for (const id of ["core-dock", "nodes", "side-buckles", "haptic-actuators", "led-zones", "lumbar-battery"]) assert.ok(hardwareIds.has(id), id);
  const nodes = pattern.hardware?.find((h) => h.id === "nodes");
  assert.equal(nodes?.quantity, params.hardware.nodeCount);
  const bom = billOfMaterials([pattern], cuttingLayout([pattern]));
  for (const text of ["Gel body", "Lining", "buckle", "Core dock", "node modules"]) {
    assert.ok(bom.some((line) => line.item.toLowerCase().includes(text.toLowerCase())), `BOM has ${text}`);
  }
  assert.ok(sewingOrder(pattern).length >= 6);
  const tp = techPack([pattern]);
  assert.equal(tp.checks.failed.length, 0);
});

test("changed block inputs change the pattern (data-driven test)", () => {
  const base = slimeVest(params);
  const baseLeft = base.pieces.find((p) => p.id === "vest-front-left")!;
  const baseBack = base.pieces.find((p) => p.id === "vest-back")!;

  const wider = slimeVest({ ...params, chestWidthMm: 425 });
  const wideBack = wider.pieces.find((p) => p.id === "vest-back")!;
  assert.equal(wider.derived.chestWidthMm, 425);
  assert.equal(wider.derived.frontCombinedWidthMm, 425);
  assert.equal(bbox(netOutline(wideBack)).width, 425);
  assert.ok(wider.pieces.find((p) => p.id === "vest-front-left")!.areaMm2 > baseLeft.areaMm2);

  const longer = slimeVest({ ...params, vestLengthMm: 600 });
  assert.equal(longer.derived.vestLengthMm, 600);
  assert.equal(longer.derived.backPanelHeightMm, 520);
  assert.ok(bbox(netOutline(longer.pieces.find((p) => p.id === "vest-front-left")!)).height > bbox(netOutline(baseLeft)).height);

  const deeper = slimeVest({ ...params, choices: { ...params.choices, vestDepthMm: { ...params.choices.vestDepthMm, value: 180 } } });
  assert.equal(deeper.derived.sideClosureLengthMm, 120);
  assert.equal(bbox(netOutline(deeper.pieces.find((p) => p.id === "vest-side-closure")!)).height, 120);

  const thickerWall = slimeVest({ ...params, choices: { ...params.choices, wallThicknessMm: { ...params.choices.wallThicknessMm, value: 8 } } });
  assert.equal(thickerWall.derived.seamAllowanceMm, 12);
  assert.ok(bbox(cutOutline(thickerWall.pieces.find((p) => p.id === "vest-back")!)).width > bbox(cutOutline(baseBack)).width);

  const moreBackOpenings = slimeVest({ ...params, choices: { ...params.choices, backOpeningCount: { ...params.choices.backOpeningCount, value: 8 } } });
  assert.equal(moreBackOpenings.pieces.find((p) => p.id === "vest-back")!.cutouts?.length, 8);

  const narrowerBackArc = slimeVest({ ...params, choices: { ...params.choices, backArcMm: { ...params.choices.backArcMm, value: 340 } } });
  assert.equal(narrowerBackArc.derived.backHemWidthMm, 340);
  assert.ok(narrowerBackArc.pieces.find((p) => p.id === "vest-back")!.areaMm2 < baseBack.areaMm2);

  const first = params.trace.openings[0];
  const cx = first.centroidPx.x;
  const cy = first.centroidPx.y;
  const resizedOpening = { ...first, pointsPx: first.pointsPx.map((p) => ({ x: cx + (p.x - cx) * 1.12, y: cy + (p.y - cy) * 1.12 })) };
  const changedOpening = slimeVest({ ...params, trace: { ...params.trace, openings: [resizedOpening, ...params.trace.openings.slice(1)] } });
  const changedFront = changedOpening.pieces.find((p) => p.id === (resizedOpening.centroidPx.x < params.mask.centerPx ? "vest-front-left" : "vest-front-right"))!;
  const baseFront = base.pieces.find((p) => p.id === changedFront.id)!;
  assert.ok(changedFront.areaMm2 < baseFront.areaMm2, "moving a traced opening changes the cut area");
  assert.equal(changedOpening.checks.filter((c) => !c.ok).length, 0, changedOpening.checks.filter((c) => !c.ok).map((c) => c.detail).join("; "));
});

test("true scale: the 405 mm chest piece measures 405 mm in SVG and DXF", () => {
  const pattern = slimeVest(params);
  const sheet = patternSheetSvg(pattern);
  assert.match(sheet.svg, /width="1500mm"/);
  assert.match(sheet.svg, /true scale: print at 100 %/);
  assert.match(sheet.svg, /<rect x="\d+" y="\d+" width="100" height="100"/);
  assert.ok((sheet.svg.match(/data-opening=/g) ?? []).length >= 19, "traced opening paths are drawn on the sheet");
  const svg = measureSvgPattern(sheet.svg, "vest-back");
  assert.equal(svg.ok, true);
  assert.equal(svg.pieceId, "vest-back");
  assert.equal(svg.sheetWidthMm, 1500);
  assert.equal(svg.testSquareMm, 100);
  assert.equal(svg.scaleText, true);
  assert.ok(Math.abs(svg.netWidthMm - 405) <= 0.2, `SVG net chest width was ${svg.netWidthMm} mm`);
  assert.ok(Math.abs(svg.cutWidthMm - (405 + 20)) <= 0.2, `SVG cut width was ${svg.cutWidthMm} mm (net + 10 mm SA each side)`);

  const dxf = patternSheetDxf(pattern);
  const dxfMeasure = measureDxfPattern(dxf.dxf, "vest-back");
  assert.equal(dxfMeasure.ok, true);
  assert.equal(dxfMeasure.unitsMm, true);
  assert.equal(dxfMeasure.scaleText, true);
  assert.equal(dxfMeasure.testSquareWidthMm, 100);
  assert.equal(dxfMeasure.testSquareHeightMm, 100);
  assert.ok(Math.abs(dxfMeasure.netWidthMm - 405) <= 0.05, `DXF net chest width was ${dxfMeasure.netWidthMm} mm`);
  assert.match(dxf.dxf, /NET_VEST-BACK/);
  assert.match(dxf.dxf, /OPEN_VEST-FRONT-LEFT/);
  assert.ok(pattern.derived.frontCombinedWidthMm === 405);
});

test("grading re-drafts the vest at chest 385 / 405 / 425 mm", () => {
  const graded = gradeSlimeVest(params);
  assert.deepEqual(graded.rows.map((r) => r.chestWidthMm), [385, 405, 425]);
  assert.deepEqual(graded.rows.map((r) => r.size), ["S", "M", "L"]);
  for (const row of graded.rows) {
    assert.equal(row.ok, true, row.failed.join("; "));
    assert.equal(row.frontCombinedWidthMm, row.chestWidthMm);
    assert.equal(row.backWidthMm, row.chestWidthMm);
    assert.equal(row.pattern.checks.filter((c) => !c.ok).length, 0);
  }
  assert.ok(graded.rows[0].areaMm2 < graded.rows[1].areaMm2 && graded.rows[1].areaMm2 < graded.rows[2].areaMm2);
});

test("negative unknown rule: P4 unknowns stay null and unmarked choices are refused", () => {
  const record = JSON.parse(readFileSync(VEST_RECORD_PATH, "utf8")) as {
    unknown: Record<string, { value: number | null; onlyOnH159?: boolean }>;
  };
  for (const key of ["vestDepthMm", "wallThicknessMm", "backOpeningCount", "backArcMm"]) {
    assert.equal(record.unknown[key].value, null, `${key} must remain unknown in the P4 record`);
    assert.equal(record.unknown[key].onlyOnH159, true);
  }
  assert.equal(params.choices.vestDepthMm.source, "chosen-default");
  assert.equal(params.choices.wallThicknessMm.source, "chosen-default");
  assert.equal(params.choices.backOpeningCount.source, "chosen-default");
  assert.equal(params.choices.backArcMm.source, "chosen-default");
  for (const choice of Object.values(params.choices)) {
    assert.match(choice.note, /choice|chosen/i);
  }
  assert.notEqual(params.choices.vestDepthMm.value, 202.5);
  assert.ok(params.choices.wallThicknessMm.value !== 1.5 && params.choices.wallThicknessMm.value !== 3.5);
  assert.notEqual(params.choices.backOpeningCount.value, 14);
  assert.notEqual(params.choices.backArcMm.value, 490);

  const missingValue = JSON.parse(JSON.stringify(params)) as VestBlockParams;
  (missingValue.choices.vestDepthMm as { value: unknown }).value = null;
  assert.throws(() => validateVestParams(missingValue), /vestDepthMm/);
  assert.throws(() => slimeVest(missingValue), /vestDepthMm/);

  const unmarked = JSON.parse(JSON.stringify(params)) as VestBlockParams;
  unmarked.choices.backOpeningCount.source = "measured" as unknown as "chosen-default";
  assert.throws(() => validateVestParams(unmarked), /chosen-default/);

  const mutedNote = JSON.parse(JSON.stringify(params)) as VestBlockParams;
  mutedNote.choices.backArcMm.note = "Reference measurement from the side view.";
  assert.throws(() => validateVestParams(mutedNote), /choice|chosen/i);
});

test("three existing garments produce their pre-P5 output (regression)", () => {
  const baseline = JSON.parse(
    readFileSync(join(process.cwd(), "docs/missions/universal-creative-engineering-autonomy/evidence/p5/regression-baseline.json"), "utf8"),
  ) as Record<string, {
    pattern: string;
    patternSheet: string;
    layout: string;
    layoutSvg: string;
    bom: string;
    sewingOrder: string;
    pieces: Array<{ id: string; label: string; areaMm2: number; cut: number; fabric: string }>;
    derived: Record<string, number>;
    checks: { ok: number; total: number };
  }>;
  const builders = {
    "wide-cargo-trousers": wideCargoTrousers,
    "oversized-bomber": oversizedBomber,
    "crossover-bralette": crossoverBralette,
  } as const;
  for (const [garment, build] of Object.entries(builders) as Array<[keyof typeof builders, (m: typeof DEFAULT_MEASUREMENTS, o?: { size?: string }) => ReturnType<typeof wideCargoTrousers>]>) {
    const pattern = build(DEFAULT_MEASUREMENTS, {});
    const layouts = cuttingLayout([pattern]);
    const current = {
      pattern: sha(pattern),
      patternSheet: sha(patternSheetSvg(pattern).svg),
      layout: sha(layouts),
      layoutSvg: sha(layouts.map((l) => cuttingLayoutSvg(l))),
      bom: sha(billOfMaterials([pattern], layouts)),
      sewingOrder: sha(sewingOrder(pattern)),
      pieces: pattern.pieces.map((p) => ({ id: p.id, label: p.label, areaMm2: p.areaMm2, cut: p.cut, fabric: p.fabric })),
      derived: pattern.derived,
      checks: { ok: pattern.checks.filter((c) => c.ok).length, total: pattern.checks.length },
    };
    assert.deepEqual(current, baseline[garment], `${garment} output changed from the pre-P5 baseline`);
    assert.equal(layouts.length > 0, true);
  }
});

test("ToolDispatcher runs in-scope couture slime-vest tools and refuses out-of-scope calls", async () => {
  registerCoutureTools();
  registerStudioTools();
  const FASHION_SCOPE: CapabilityFamily[] = ["core", "fashion", "jewellery", "couture", "creative", "forge", "product"];
  const OUT_SCOPE: CapabilityFamily[] = ["engineering"];
  const contextFor = (scope: CapabilityFamily[]) =>
    ({ request: { prompt: "P5 slime vest through ToolDispatcher", timestamp: Date.now(), capabilityScope: scope } }) as never;
  const args = {
    action: "tech-pack",
    garments: ["slime-vest"],
    size: "M",
    reference: "reference-vest-h1-58",
    name: "Slime Vest",
    vestParams: params,
  };
  const store = StudioStore.getInstance();
  const before = store.list().length;
  const refused = await dispatchToolCall(
    { id: "p5-out-of-scope", name: toolNameForModel("couture.design"), arguments: args },
    "p5-test-refused",
    contextFor(OUT_SCOPE),
    { path: "direct" },
  );
  assert.equal(refused.ok, false);
  assert.match(refused.content, /outside this agent's capability scope/i);
  assert.equal(store.list().length, before, "a refused call creates no Studio artifact");

  const drafted = await dispatchToolCall(
    { id: "p5-draft-in-scope", name: toolNameForModel("couture.design"), arguments: { action: "draft-pattern", style: { category: "vest" }, size: "M", vestParams: params } },
    "p5-test-draft",
    contextFor(FASHION_SCOPE),
    { path: "direct" },
  );
  assert.equal(drafted.ok, true, drafted.content);
  const draftedPieces = (drafted.data as { pieces?: string[] } | undefined)?.pieces ?? [];
  assert.ok(draftedPieces.includes("vest-front-left") && draftedPieces.includes("vest-back"));

  const run = await dispatchToolCall(
    { id: "p5-tech-pack-in-scope", name: toolNameForModel("couture.design"), arguments: args },
    "p5-test-tech-pack",
    contextFor(FASHION_SCOPE),
    { path: "direct" },
  );
  assert.equal(run.ok, true, run.content);
  const data = run.data as {
    techPack?: { garments?: string[]; checks?: { failed: string[] } };
    files?: Array<{ name: string; content: string }>;
    document?: { exports?: Array<{ format: string; ok: boolean }> };
  };
  assert.deepEqual(data.techPack?.garments, ["slime-vest"]);
  assert.equal(data.techPack?.checks?.failed.length, 0);
  const fileNames = (data.files ?? []).map((f) => f.name);
  assert.ok(fileNames.includes("slime-vest-pattern-true-scale.svg"));
  assert.ok(fileNames.includes("slime-vest-pattern-true-scale.dxf"));
  assert.ok(fileNames.includes("tech-pack.md"));
  const dxfFile = (data.files ?? []).find((f) => f.name === "slime-vest-pattern-true-scale.dxf")!;
  assert.equal(measureDxfPattern(dxfFile.content, "vest-back").netWidthMm, 405);
  const svgFile = (data.files ?? []).find((f) => f.name === "slime-vest-pattern-true-scale.svg")!;
  assert.equal(measureSvgPattern(svgFile.content, "vest-back").netWidthMm, 405);
  const exports = data.document?.exports ?? [];
  assert.ok(exports.some((e) => e.format === "pdf" && e.ok));
  assert.ok(exports.some((e) => e.format === "docx" && e.ok));
});
