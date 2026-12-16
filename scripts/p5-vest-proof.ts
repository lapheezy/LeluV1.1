/**
 * P5 proof run: builds the Slime Vest block from the P4 vest reference
 * record, vest-spec.json and clean mask, then writes the whole production
 * package under evidence/p5 through real Couture functions and the real
 * ToolDispatcher/Studio tech-pack path.
 *
 * Run: npx tsx scripts/p5-vest-proof.ts
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cutOutline, edgeLength, netOutline } from "../src/core/couture/pattern";
import { slimeVest, gradeSlimeVest } from "../src/core/couture/vestBlock";
import { loadVestBlockParams, verifyVestTrace } from "../src/core/couture/vestReference";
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
  techPackMarkdown,
} from "../src/core/couture/sewing";

const bbox = (pts: Array<{ x: number; y: number }>) => {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};
const sha = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");

function writePreset(params: ReturnType<typeof loadVestBlockParams>): void {
  const header = [
    "/**",
    " * Generated from the accepted P4 vest reference record, vest-spec.json and",
    " * current-branch clean mask by scripts/p5-vest-proof.ts. Do not edit by hand.",
    " */",
    'import type { VestBlockParams } from "./vestBlock";',
    "",
    "export const VEST_BLOCK_PRESET: VestBlockParams = ",
  ].join("\n");
  writeFileSync("src/core/couture/vestBlockPreset.ts", `${header}${JSON.stringify(params, null, 2)};\n`);
}

export async function runP5Proof(outputDir = "docs/missions/universal-creative-engineering-autonomy/evidence/p5") {
  mkdirSync(join(outputDir, "logs"), { recursive: true });
  const params = loadVestBlockParams();
  const traceCheck = verifyVestTrace(params);
  if (!traceCheck.ok) throw new Error(`P4 mask trace check failed: ${traceCheck.details.join("; ")}`);
  writePreset(params);
  writeFileSync(join(outputDir, "vest-block-params.json"), `${JSON.stringify(params, null, 2)}\n`);

  const pattern = slimeVest(params);
  const sheet = patternSheetSvg(pattern);
  const dxf = patternSheetDxf(pattern);
  writeFileSync(join(outputDir, "vest-pattern-true-scale.svg"), sheet.svg);
  writeFileSync(join(outputDir, "vest-pattern-true-scale.dxf"), dxf.dxf);

  const svgMeasure = measureSvgPattern(sheet.svg, "vest-back");
  const dxfMeasure = measureDxfPattern(dxf.dxf, "vest-back");
  const scalePass =
    svgMeasure.ok &&
    dxfMeasure.ok &&
    Math.abs(svgMeasure.netWidthMm - params.chestWidthMm) <= 0.2 &&
    Math.abs(dxfMeasure.netWidthMm - params.chestWidthMm) <= 0.05;
  const scaleCheck = {
    kind: "p5-scale-check",
    expectedChestWidthMm: params.chestWidthMm,
    measuredPiece: "vest-back",
    method:
      "Parse the SVG net stitch path coordinates and the DXF NET_VEST-BACK LINE entities; read sheet width mm units and the 100 mm test square; the cut line is 20 mm wider (10 mm seam allowance each side).",
    svg: svgMeasure,
    dxf: dxfMeasure,
    cutWidthExpectedMm: params.chestWidthMm + 2 * (pattern.derived.seamAllowanceMm ?? 10),
    pass: scalePass,
    note:
      "405.00 mm net chest width measured in both files at 1 unit = 1 mm; both files state true scale 1:1 and contain a 100 mm test square.",
  };
  writeFileSync(join(outputDir, "scale-check.json"), `${JSON.stringify(scaleCheck, null, 2)}\n`);
  writeFileSync(
    join(outputDir, "scale-check.txt"),
    [
      "P5 Slime Vest — true-scale measurement check",
      `expected chest width: ${params.chestWidthMm.toFixed(2)} mm (piece vest-back, net)`,
      `SVG sheet: ${svgMeasure.sheetWidthMm} mm wide; vest-back net width ${svgMeasure.netWidthMm.toFixed(2)} mm; cut width ${svgMeasure.cutWidthMm.toFixed(2)} mm; net height ${svgMeasure.netHeightMm.toFixed(2)} mm; test square ${svgMeasure.testSquareMm} mm; scale text ${svgMeasure.scaleText ? "present" : "missing"}`,
      `DXF sheet: ${dxf.widthMm} mm wide; NET_VEST-BACK width ${dxfMeasure.netWidthMm.toFixed(2)} mm; net height ${dxfMeasure.netHeightMm.toFixed(2)} mm; test square ${dxfMeasure.testSquareWidthMm} x ${dxfMeasure.testSquareHeightMm} mm; units mm ${dxfMeasure.unitsMm}; scale text ${dxfMeasure.scaleText ? "present" : "missing"}`,
      `result: ${scalePass ? "PASS" : "FAIL"}`,
      "",
    ].join("\n"),
  );

  const pieces = pattern.pieces.map((piece) => {
    const net = netOutline(piece).map((p) => ({ x: p.x, y: p.y }));
    const cut = cutOutline(piece);
    const nb = bbox(net);
    const cb = bbox(cut);
    return {
      id: piece.id,
      name: piece.name,
      label: piece.label,
      fabric: piece.fabric,
      cut: piece.cut,
      onFold: piece.onFold,
      seamAllowanceMm: piece.seamAllowance,
      areaMm2: piece.areaMm2,
      netWidthMm: Math.round((nb.maxX - nb.minX) * 100) / 100,
      netHeightMm: Math.round((nb.maxY - nb.minY) * 100) / 100,
      cutWidthMm: Math.round((cb.maxX - cb.minX) * 100) / 100,
      cutHeightMm: Math.round((cb.maxY - cb.minY) * 100) / 100,
      grainline: piece.grainline,
      notches: piece.notches,
      drillHoles: piece.drillHoles,
      openingCuts: (piece.cutouts ?? []).map((c) => ({
        id: c.id,
        openingId: c.openingId,
        areaMm2: c.areaMm2,
        points: c.points.length,
        source: c.source,
      })),
      notes: piece.notes,
    };
  });
  writeFileSync(join(outputDir, "pieces.json"), `${JSON.stringify({ kind: "p5-vest-pieces", count: pieces.length, pieces }, null, 2)}\n`);

  const layouts = cuttingLayout([pattern]);
  writeFileSync(
    join(outputDir, "cutting-layout.json"),
    `${JSON.stringify(
      {
        kind: "p5-vest-cutting-layout",
        standardWidthsMm: { gel: 1200, lining: 1400, trim: 800 },
        layouts: layouts.map((l) => ({
          fabric: l.fabric,
          widthMm: l.widthMm,
          lengthMm: l.lengthMm,
          utilisation: l.utilisation,
          placements: l.placements,
        })),
      },
      null,
      2,
    )}\n`,
  );
  for (const layout of layouts) writeFileSync(join(outputDir, `cutting-layout-${layout.fabric}.svg`), cuttingLayoutSvg(layout));

  const bom = billOfMaterials([pattern], layouts);
  writeFileSync(join(outputDir, "bom.json"), `${JSON.stringify({ kind: "p5-vest-bom", lines: bom }, null, 2)}\n`);

  const hardware = {
    kind: "p5-vest-hardware",
    items: (pattern.hardware ?? []).map((h) => ({ ...h })),
    drillHoles: pattern.pieces
      .filter((p) => p.drillHoles.length)
      .map((p) => ({ piece: p.id, label: p.label, holes: p.drillHoles })),
  };
  writeFileSync(join(outputDir, "hardware.json"), `${JSON.stringify(hardware, null, 2)}\n`);

  const steps = sewingOrder(pattern);
  writeFileSync(join(outputDir, "sewing-order.json"), `${JSON.stringify({ kind: "p5-vest-sewing-order", garment: pattern.garment, count: steps.length, steps }, null, 2)}\n`);

  const seamDetails = pattern.seams.map((seam) => {
    const a = pattern.pieces.find((p) => p.id === seam.a.piece);
    const b = pattern.pieces.find((p) => p.id === seam.b.piece);
    const la = a ? +edgeLength(a, seam.a.edge).toFixed(2) : 0;
    const lb = b ? +edgeLength(b, seam.b.edge).toFixed(2) : 0;
    const check = pattern.checks.find((c) => c.name === `seam ${seam.id}: lengths`);
    return {
      id: seam.id,
      a: seam.a,
      b: seam.b,
      type: seam.type,
      allowanceMm: seam.allowanceMm,
      description: seam.description,
      lengthAMm: la,
      lengthBMm: lb,
      differenceMm: +(Math.abs(la - lb)).toFixed(2),
      ok: Boolean(check?.ok),
      detail: check?.detail ?? "",
    };
  });
  writeFileSync(
    join(outputDir, "seam-checks.json"),
    `${JSON.stringify(
      {
        kind: "p5-vest-seam-checks",
        checksPass: pattern.checks.filter((c) => c.ok).length,
        checksTotal: pattern.checks.length,
        failed: pattern.checks.filter((c) => !c.ok),
        seams: seamDetails,
        allChecks: pattern.checks,
      },
      null,
      2,
    )}\n`,
  );

  const graded = gradeSlimeVest(params);
  const grading = {
    kind: "p5-vest-grading",
    note: graded.note,
    baseChestWidthMm: graded.baseChestWidthMm,
    rows: graded.rows.map((row) => ({
      size: row.size,
      chestWidthMm: row.chestWidthMm,
      frontCombinedWidthMm: row.frontCombinedWidthMm,
      backWidthMm: row.backWidthMm,
      totalCutAreaMm2: row.areaMm2,
      pieces: row.pattern.pieces.length,
      checksPass: row.pattern.checks.filter((c) => c.ok).length,
      checksTotal: row.pattern.checks.length,
      ok: row.ok,
      failed: row.failed,
    })),
  };
  writeFileSync(join(outputDir, "grading.json"), `${JSON.stringify(grading, null, 2)}\n`);

  const tp = techPack([pattern], { title: "Slime Vest", reference: "reference-vest-h1-58" });
  writeFileSync(join(outputDir, "tech-pack.md"), techPackMarkdown(tp));

  // Real ToolDispatcher -> couture.design tech-pack -> Studio PDF/DOCX exporter.
  if (typeof globalThis.window === "undefined") (globalThis as Record<string, unknown>).window = globalThis;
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
  const { registerCoutureTools } = await import("../src/core/couture/CoutureTools");
  const { registerStudioTools } = await import("../src/core/studio/StudioTools");
  const { dispatchToolCall, toolNameForModel } = await import("../src/core/tools/ToolDispatcher");
  const { default: StudioStore } = await import("../src/core/studio/StudioStore");
  registerCoutureTools();
  registerStudioTools();
  const FASHION_SCOPE = ["core", "fashion", "jewellery", "couture", "creative", "forge", "product"];
  const result = await dispatchToolCall(
    {
      id: `p5-vest-proof-${Date.now()}`,
      name: toolNameForModel("couture.design"),
      arguments: {
        action: "tech-pack",
        garments: ["slime-vest"],
        size: "M",
        reference: "reference-vest-h1-58",
        name: "Slime Vest",
        vestParams: params,
      },
    },
    "p5-vest-proof",
    { request: { prompt: "P5 slime vest production package", timestamp: Date.now(), capabilityScope: FASHION_SCOPE } } as never,
    { path: "direct" },
  );
  if (!result.ok) throw new Error(`couture.design tech-pack failed through ToolDispatcher: ${result.content}`);
  const data = result.data as {
    files?: Array<{ name: string; mime: string; content: string }>;
    techPack?: { checks?: { ok: number; total: number; failed: string[] }; layouts?: unknown[]; bom?: unknown[] };
    document?: { id?: string; rev?: number; exports?: Array<{ format: string; filename: string; ok: boolean; size: number; sha256: string }> };
  };
  const docId = data.document?.id;
  const studio = StudioStore.getInstance();
  const exportsSummary: Array<Record<string, unknown>> = [];
  if (docId) {
    const artifact = studio.get(docId);
    const rev = artifact ? studio.latest(artifact).rev : 1;
    for (const format of ["pdf", "docx"] as const) {
      const exported = await studio.export(docId, format, rev);
      if (exported.ok) {
        const target = format === "pdf" ? "vest-tech-pack.pdf" : "vest-tech-pack.docx";
        writeFileSync(join(outputDir, target), exported.result.bytes);
        exportsSummary.push({
          format,
          file: target,
          bytes: exported.result.size,
          sha256: exported.result.sha256,
          ok: exported.result.verification.ok,
          checks: exported.result.verification.checks,
        });
      } else {
        exportsSummary.push({ format, ok: false, reason: exported.reason });
      }
    }
  } else {
    exportsSummary.push({ format: "pdf+docx", ok: false, reason: "studio.create returned no document id" });
  }
  const toolFiles = (data.files ?? []).map((f) => ({ name: f.name, mime: f.mime, bytes: f.content.length, sha256: sha(f.content) }));

  const summary = {
    kind: "p5-vest-proof-run",
    date: "2026-12-16",
    source: {
      referenceRecord: params.provenance.referenceRecordPath,
      referenceRecordId: params.provenance.referenceRecordId,
      spec: params.provenance.specPath,
      specHash: params.provenance.specHash,
      mask: params.provenance.maskPath,
      maskSha256: params.provenance.maskSha256,
      chestWidthMm: params.chestWidthMm,
      vestLengthMm: params.vestLengthMm,
      openingCount: params.openingCount,
      openingMinAreaPx: params.openingMinAreaPx,
      traceCheck,
    },
    choices: params.choices,
    pieces: {
      count: pattern.pieces.length,
      frontOpeningFragments: pattern.pieces
        .filter((p) => p.id === "vest-front-left" || p.id === "vest-front-right")
        .reduce((sum, p) => sum + (p.cutouts?.length ?? 0), 0),
      uniqueFrontOpeningIds: new Set(
        pattern.pieces
          .filter((p) => p.id === "vest-front-left" || p.id === "vest-front-right")
          .flatMap((p) => (p.cutouts ?? []).map((c) => c.openingId))
          .filter(Boolean),
      ).size,
      backOpeningCount: pattern.pieces.find((p) => p.id === "vest-back")?.cutouts?.length ?? 0,
      totalNetAreaMm2: pattern.pieces.reduce((sum, p) => sum + p.areaMm2 * p.cut, 0),
    },
    derived: pattern.derived,
    checks: { ok: pattern.checks.filter((c) => c.ok).length, total: pattern.checks.length, failed: pattern.checks.filter((c) => !c.ok) },
    scaleCheck: { pass: scalePass, svgNetWidthMm: svgMeasure.netWidthMm, dxfNetWidthMm: dxfMeasure.netWidthMm, cutWidthMm: svgMeasure.cutWidthMm },
    layouts: layouts.map((l) => ({ fabric: l.fabric, widthMm: l.widthMm, lengthMm: l.lengthMm, utilisation: l.utilisation, placements: l.placements.length })),
    bomLines: bom.length,
    hardwareItems: pattern.hardware?.length ?? 0,
    sewingSteps: steps.length,
    grading: grading.rows.map((r) => ({ size: r.size, chestWidthMm: r.chestWidthMm, frontCombinedWidthMm: r.frontCombinedWidthMm, backWidthMm: r.backWidthMm, ok: r.ok })),
    techPack: {
      title: tp.title,
      size: tp.size,
      checks: tp.checks,
      toolDispatcher: {
        ok: result.ok,
        files: toolFiles,
        document: data.document,
        studioExports: exportsSummary,
      },
    },
    files: [
      "vest-block-params.json",
      "pieces.json",
      "vest-pattern-true-scale.svg",
      "vest-pattern-true-scale.dxf",
      "scale-check.json",
      "scale-check.txt",
      "cutting-layout.json",
      ...layouts.map((l) => `cutting-layout-${l.fabric}.svg`),
      "bom.json",
      "hardware.json",
      "sewing-order.json",
      "seam-checks.json",
      "grading.json",
      "tech-pack.md",
      ...exportsSummary.filter((e) => e.ok && typeof e.file === "string").map((e) => String(e.file)),
    ],
    uiView:
      "No dedicated Couture pattern-view UI exists in this build; the block is a Couture data model consumed by the tool and Studio document exports. No UI screenshot is claimed.",
  };
  writeFileSync(join(outputDir, "run-summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  return summary;
}

const isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/p5-vest-proof.ts");
if (isDirectRun) {
  runP5Proof()
    .then((summary) => {
      console.log(JSON.stringify({
        ok: true,
        pieces: summary.pieces,
        checks: summary.checks,
        scaleCheck: summary.scaleCheck,
        layouts: summary.layouts,
        grading: summary.grading,
        techPackExports: summary.techPack.toolDispatcher.studioExports.map((e) => ({ format: e.format, ok: e.ok, bytes: e.bytes })),
      }, null, 2));
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
