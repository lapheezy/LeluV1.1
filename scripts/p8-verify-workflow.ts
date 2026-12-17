/**
 * P8 — independent verification of the saved pendant workflow run.
 *
 * Opens every delivered file, checks sha256/bytes against the manifest, reads
 * the saved stage record, variants lineage, chosen defaults, package numbers,
 * STL/GLB and PDFs with the local engineering runtime, and writes
 * docs/missions/universal-creative-engineering-autonomy/evidence/p8/pendant/
 * workflow-verification.json. Exits non-zero if any check fails.
 *
 * Usage: npx tsx scripts/p8-verify-workflow.ts [runId]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const PENDANT_ROOT = path.resolve(ROOT, "docs/missions/universal-creative-engineering-autonomy/evidence/p8/pendant");
const P4_RECORD = path.resolve(ROOT, "docs/missions/universal-creative-engineering-autonomy/evidence/p4/pendant-reference-record.json");
const P4_SPEC = path.resolve(ROOT, "docs/missions/universal-creative-engineering-autonomy/evidence/p4/pendant-spec.json");
const EXPECTED_STAGES = [
  "reference-input", "interpretation", "requirements", "decomposition", "design-variations",
  "component-construction", "3d-modeling", "technical-documentation", "validation", "revision", "delivery",
];
const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const sha256File = (file: string) => sha256(readFileSync(file));
const asRecord = (value: unknown) => value as Record<string, any>;

const cliArgs = process.argv.slice(2).filter((arg) => !arg.startsWith("-"));
const runArg = cliArgs.find((arg) => /^wf_/.test(path.basename(arg)));
const runId = runArg ?? (existsSync(PENDANT_ROOT)
  ? readdirSync(PENDANT_ROOT).filter((name) => existsSync(path.join(PENDANT_ROOT, name, "run.json"))).sort().pop()
  : undefined);
if (!runId) {
  console.error("No pendant workflow run found under evidence/p8/pendant");
  process.exit(1);
}
const runDir = path.join(PENDANT_ROOT, runId);
const checks: Array<{ name: string; ok: boolean; detail: string }> = [];
const check = (name: string, ok: boolean, detail: string | number | boolean = "") => {
  checks.push({ name, ok, detail: String(detail) });
};

const run = asRecord(JSON.parse(readFileSync(path.join(runDir, "run.json"), "utf8")));
const manifest = asRecord(JSON.parse(readFileSync(path.join(runDir, "run-manifest.json"), "utf8")));
const manifestFiles = (manifest.files ?? []) as Array<{ path: string; sha256: string; bytes: number; stageId?: string }>;
const runArtifacts = (run.artifacts ?? []) as string[];
const stages = (run.stages ?? []) as Array<Record<string, any>>;

check("run record is saved and succeeded", run.status === "succeeded" && run.id === runId, `${String(run.id)} ${String(run.status)}`);
check("workflow kind is the pendant product chain on the same engine", run.workflow === "pendant-product-chain" && run.product === "eeg-pendant" && run.tool === "pendant.product-chain", `${String(run.workflow)} / ${String(run.product)} / ${String(run.tool)}`);
check("manifest kind and ids belong to this run and project", manifest.kind === "product-workflow-manifest" && manifest.runId === runId && manifest.recordId === runId && manifest.projectId === run.projectId && manifest.product === "eeg-pendant" && manifest.workflow === "pendant-product-chain", `${String(manifest.runId)} · ${String(manifest.projectId)}`);
check("exactly 11 ordered stages are recorded", stages.length === 11 && stages.map((stage) => stage.id).join("|") === EXPECTED_STAGES.join("|"), stages.map((stage) => stage.id).join(" → "));
check("every stage record carries input, capability, tool, arguments, status, outputs, validation, errors, retries, corrective action and artifacts", stages.every((stage) =>
  stage.input !== undefined && typeof stage.capability === "string" && stage.capability.length > 0 && typeof stage.tool === "string" && stage.tool.length > 0 &&
  stage.arguments !== undefined && stage.status === "succeeded" && stage.finalStatus === "succeeded" && stage.outputs !== undefined &&
  stage.validation?.ok === true && Array.isArray(stage.validation?.checks) && Array.isArray(stage.errors) && typeof stage.retryAttempts === "number" &&
  Object.prototype.hasOwnProperty.call(stage, "correctiveAction") && Array.isArray(stage.artifacts) && Array.isArray(stage.attempts) && stage.attempts.length >= 1,
), `${stages.length} stages`);
check("stage validation checks total", stages.reduce((sum, stage) => sum + (stage.validation?.checks?.length ?? 0), 0) > 150, `${stages.map((stage) => `${stage.id}:${stage.validation?.checks?.length ?? 0}`).join(" ")}`);
check("no pending or skipped stages and no stage errors", stages.every((stage) => stage.status === "succeeded" && (stage.errors?.length ?? 0) === 0), `${stages.filter((stage) => stage.status === "succeeded").length}/11`);

const validationRecord = asRecord(JSON.parse(readFileSync(path.join(runDir, "deliverables/validation.json"), "utf8")));
const validationChecks = (validationRecord.checks ?? []) as Array<{ name: string; ok: boolean; detail?: string }>;
check("validation record is saved and passed every check", validationRecord.runId === runId && validationRecord.projectId === run.projectId && validationRecord.ok === true && validationRecord.passed === validationRecord.total && validationChecks.every((item) => item.ok), `${String(validationRecord.passed)}/${String(validationRecord.total)} checks`);
check("validation checks count matches the stage", validationRecord.total === stages.find((stage) => stage.id === "validation")?.validation?.checks?.length, `${String(validationRecord.total)} checks`);

const draft = asRecord(run.draft ?? {});
const delivery = asRecord(run.delivery ?? {});
check("draft exists, is retained and was not cleared", draft.retained === true && draft.status === "delivered" && Array.isArray(draft.artifacts) && draft.artifacts.length > 0, `${String(draft.status)} · retained=${String(draft.retained)} · ${(draft.artifacts ?? []).length} files`);
check("delivery is true and records the manifest and record paths", delivery.delivered === true && typeof delivery.manifestPath === "string" && typeof delivery.recordPath === "string", `${String(delivery.delivered)} · ${String(delivery.artifacts?.length)} files`);
check("run artifacts match the manifest file list", runArtifacts.length === manifestFiles.length && manifestFiles.length > 0 && new Set(manifestFiles.map((file) => file.path)).size === manifestFiles.length, `${manifestFiles.length} files`);

// Open every delivered file and hash the bytes actually on disk.
const fileRows: Array<{ path: string; bytes: number; manifestSha256: string; readSha256: string; ok: boolean; stageId: string | null; insideRunDir: boolean }> = [];
for (const entry of manifestFiles) {
  const abs = path.resolve(ROOT, entry.path);
  const rel = path.relative(runDir, abs);
  const insideRunDir = rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
  const exists = existsSync(abs);
  const bytes = exists ? statSync(abs).size : 0;
  const readSha = exists ? sha256(readFileSync(abs)) : "";
  fileRows.push({ path: entry.path, bytes, manifestSha256: entry.sha256, readSha256: readSha, ok: exists && insideRunDir && bytes === entry.bytes && readSha === entry.sha256, stageId: entry.stageId ?? null, insideRunDir });
}
const totalBytes = fileRows.reduce((sum, row) => sum + row.bytes, 0);
check("every delivered file exists inside the run directory and matches manifest bytes + sha256", fileRows.length === manifestFiles.length && fileRows.every((row) => row.ok), `${fileRows.filter((row) => row.ok).length}/${fileRows.length} files · ${totalBytes} bytes`);
check("all 39 delivered files are opened and hashed", fileRows.length === 39, `${fileRows.length} files`);

// JSON documents carry runId + projectId.
const jsonDocs = [
  "pendant-interpretation.json", "requirements.json", "decomposition.json", "design-variations.json",
  "exports-summary.json", "deliverables/validation.json", "deliverables/technical-documentation.json",
  "deliverables/technical-documentation-rev2.json",
];
const docRows = jsonDocs.map((name) => {
  const doc = asRecord(JSON.parse(readFileSync(path.join(runDir, name), "utf8")));
  return { file: name, runId: doc.runId == null ? null : String(doc.runId), projectId: doc.projectId == null ? null : String(doc.projectId), ok: doc.runId === runId && doc.projectId === run.projectId };
});
check("saved stage JSON documents carry this runId and projectId", docRows.every((row) => row.ok), `${docRows.filter((row) => row.ok).length}/${docRows.length} documents match`);

// P4 reference/spec copies and chosen-default notes.
const refCopy = path.join(runDir, "inputs/pendant-reference-record.json");
const specCopy = path.join(runDir, "inputs/pendant-spec.json");
check("P4 pendant reference record copy is byte-identical to the untouched P4 source", sha256File(refCopy) === sha256File(P4_RECORD), sha256File(refCopy));
check("P4 pendant spec copy is byte-identical to the untouched P4 source", sha256File(specCopy) === sha256File(P4_SPEC), sha256File(specCopy));
const spec = asRecord(JSON.parse(readFileSync(P4_SPEC, "utf8")));
const interpretation = asRecord(JSON.parse(readFileSync(path.join(runDir, "pendant-interpretation.json"), "utf8")));
const chosenDefaults = (interpretation.chosenDefaults ?? []) as Array<Record<string, any>>;
check("interpretation keeps all 14 chosen defaults with field + chosenDefault notes", chosenDefaults.length === 14 && chosenDefaults.every((row) => typeof row.note === "string" && row.note.length > 0 && typeof row.chosenDefault?.note === "string" && row.chosenDefault.note.length > 0), `${chosenDefaults.length} fields`);
check("all 20 reference unknowns remain null (absolute mm unknown, no fabricated measurements)", interpretation.absoluteMmUnknown === true && (interpretation.unknowns ?? []).length === 20 && (interpretation.unknowns as Array<Record<string, any>>).every((row) => row.value === null && typeof row.howToSettle === "string"), `${(interpretation.unknowns ?? []).length} unknowns`);
const bezel = chosenDefaults.find((row) => String(row.field).includes("dim-bezel-width"));
check("copper bezel from reference uses P4 chosen default 1.6 mm with its note", bezel?.value === 1.6 && bezel?.origin === "chosen-default" && /copper bezel/i.test(String(bezel?.note ?? "")) && /chosen default/i.test(String(bezel?.chosenDefault?.note ?? "")), `value=${String(bezel?.value)} origin=${String(bezel?.origin)}`);
check("P4 spec validation still passed and carries 14 fields", spec.validation?.ok === true && spec.fields?.length === 14, `${String(spec.fields?.length)} fields`);

// Jewellery variations, real defect and lineage.
const baseVariant = asRecord(JSON.parse(readFileSync(path.join(runDir, "deliverables/jewellery-variants/base/variant.json"), "utf8")));
const childVariant = asRecord(JSON.parse(readFileSync(path.join(runDir, "deliverables/jewellery-variants/variant/variant.json"), "utf8")));
const retainedVariant = asRecord(JSON.parse(readFileSync(path.join(runDir, "deliverables/jewellery-variants/retained/variant.json"), "utf8")));
check("three jewellery variations exist with preserved identity and lineage", baseVariant.kind === "workshop-jewellery-variant" && childVariant.parent === baseVariant.id && retainedVariant.parent === childVariant.id && childVariant.identity.title === baseVariant.identity.title && retainedVariant.identity.title === baseVariant.identity.title && retainedVariant.identity.domain === baseVariant.identity.domain, `${String(baseVariant.id)} → ${String(childVariant.id)} → ${String(retainedVariant.id)} (${String(baseVariant.identity.domain)} — ${String(baseVariant.identity.title)})`);
check("real jewellery defect appeared in the corrected variant", (childVariant.checks?.fail ?? 0) > 0 && (childVariant.checks?.failures ?? []).includes("j2-collar-takeup"), `${String(childVariant.checks?.pass)}/${String(childVariant.checks?.total)} · failures=${(childVariant.checks?.failures ?? []).join(",")}`);
check("retained stage fixed the real defect and passes 11/11 within mass limit", retainedVariant.checks?.total === 11 && retainedVariant.checks?.pass === 11 && retainedVariant.checks?.fail === 0 && retainedVariant.accepted === true && retainedVariant.mass?.withinLimit === true, `${String(retainedVariant.checks?.pass)}/${String(retainedVariant.checks?.total)} · ${String(retainedVariant.mass?.totalMassG)} g <= ${String(retainedVariant.mass?.limitG)} g`);
check("changed axes are recorded through lineage", Array.isArray(childVariant.changedAxes) && ["stage", "finish", "configuration"].every((axis) => childVariant.changedAxes.includes(axis)) && Array.isArray(retainedVariant.changedAxes) && retainedVariant.changedAxes.includes("stage"), `child=${(childVariant.changedAxes ?? []).join(",")} retained=${(retainedVariant.changedAxes ?? []).join(",")}`);
const drawingSvg = readFileSync(path.join(runDir, "deliverables/jewellery-variants/retained/drawing.svg"), "utf8");
check("retained variant drawing is real SVG", drawingSvg.includes("<svg") && drawingSvg.length > 500, `${drawingSvg.length} bytes`);

// Flagship pendant package numbers.
const pkgSpec = asRecord(JSON.parse(readFileSync(path.join(runDir, "deliverables/product-package/spec.json"), "utf8")));
const pkgBom = asRecord(JSON.parse(readFileSync(path.join(runDir, "deliverables/product-package/bom.json"), "utf8")));
const pkgMass = asRecord(JSON.parse(readFileSync(path.join(runDir, "deliverables/product-package/mass.json"), "utf8")));
const pkgDrawing = readFileSync(path.join(runDir, "deliverables/product-package/drawing.svg"), "utf8");
check("flagship pendant package keeps 58 dimensions / 34 components / 34 BOM lines / 28 tests", pkgSpec.id === "eeg-pendant" && pkgSpec.dimensions?.length === 58 && pkgSpec.components?.length === 34 && pkgSpec.tests?.length === 28 && pkgBom.lineCount === 34 && pkgBom.lines?.length === 34, `dimensions=${pkgSpec.dimensions?.length} components=${pkgSpec.components?.length} bom=${pkgBom.lineCount} tests=${pkgSpec.tests?.length}`);
check("flagship pendant mass is 58.59 g shipped / 46.59 g worn", pkgMass.massG === 58.59 && pkgMass.wornMassG === 46.59 && pkgSpec.massG === 58.59 && pkgSpec.wornMassG === 46.59, `${String(pkgMass.massG)} g shipped / ${String(pkgMass.wornMassG)} g worn`);
check("flagship pendant package drawing is SVG", pkgDrawing.includes("<svg") && pkgDrawing.length > 500, `${pkgDrawing.length} bytes`);
const couture = asRecord(JSON.parse(readFileSync(path.join(runDir, "deliverables/couture-pendant.json"), "utf8")));
check("Couture pendant construction object exists with checks", typeof couture.objectId === "string" && couture.result?.ok === true && (couture.checks ?? []).length > 0 && (couture.checks as Array<Record<string, any>>).every((item) => item.ok !== false), `${String(couture.objectId)} · ${(couture.checks ?? []).length} checks`);

// Local runtime independent read-back of STL, GLB and PDFs.
const pythonAbs = path.resolve(ROOT, ".lelu-engineering/shared/venv/bin/python");
const py = [
  "import sys, json, trimesh",
  "from pathlib import Path",
  "from pypdfium2 import PdfDocument",
  "d = Path(sys.argv[1])",
  "stl = trimesh.load(d / 'pendant-shell.stl', force='mesh')",
  "glb_scene = trimesh.load(d / 'pendant-shell.glb', force='scene')",
  "glb = glb_scene.to_mesh() if isinstance(glb_scene, trimesh.Scene) else glb_scene",
  "def pdf_pages(p):",
  "    doc = PdfDocument(str(p))",
  "    n = len(doc)",
  "    doc.close()",
  "    return n",
  "out = {",
  "  'stl': {'triangles': int(len(stl.faces)), 'watertight': bool(stl.is_watertight), 'is_volume': bool(stl.is_volume), 'extents_mm': [round(float(x), 3) for x in stl.extents]},",
  "  'glb': {'triangles': int(len(glb.faces)), 'watertight': bool(glb.is_watertight), 'extents_m': [round(float(x), 6) for x in glb.extents]},",
  "  'pdfPages': {'pendant-datasheet.pdf': pdf_pages(d / 'deliverables/pendant-datasheet.pdf'), 'pendant-datasheet-rev2.pdf': pdf_pages(d / 'deliverables/pendant-datasheet-rev2.pdf')},",
  "}",
  "print(json.dumps(out))",
].join("\n");
const runtimeRead = spawnSync(pythonAbs, ["-c", py, runDir], { cwd: ROOT, encoding: "utf8", timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
const readback = runtimeRead.status === 0 ? asRecord(JSON.parse((runtimeRead.stdout || "{}").trim().split("\n").pop() ?? "{}")) : null;
check("local runtime independently re-opens STL, GLB and both PDFs", runtimeRead.status === 0 && readback !== null, runtimeRead.status === 0 ? "trimesh + pypdfium2 read-back ok" : `exit=${String(runtimeRead.status)} ${String(runtimeRead.stderr).slice(0, 200)}`);
const exportsSummary = asRecord(JSON.parse(readFileSync(path.join(runDir, "exports-summary.json"), "utf8")));
check("STL read-back matches saved summary and chosen-default envelope 22 × 34 × 9.2 mm", readback?.stl?.triangles === 524 && readback?.stl?.watertight === true && readback?.stl?.is_volume === true && JSON.stringify(readback?.stl?.extents_mm) === JSON.stringify([22, 34, 9.2]) && exportsSummary.stl?.sha256 === sha256File(path.join(runDir, "pendant-shell.stl")), `${String(readback?.stl?.triangles)} triangles · extents ${JSON.stringify(readback?.stl?.extents_mm)} mm`);
check("GLB read-back matches 524 triangles, saved summary hash and real metre extents 0.022 × 0.034 × 0.0092 m", readback?.glb?.triangles === 524 && readback?.glb?.watertight === true && JSON.stringify(readback?.glb?.extents_m) === JSON.stringify([0.022, 0.034, 0.0092]) && exportsSummary.glb?.sha256 === sha256File(path.join(runDir, "pendant-shell.glb")) && exportsSummary.glb?.health?.units === "m" && exportsSummary.specExtentsMatch === true, `${String(readback?.glb?.triangles)} triangles · extents ${JSON.stringify(readback?.glb?.extents_m)} m`);
check("PDFs are real and page-read by pypdfium2", readFileSync(path.join(runDir, "deliverables/pendant-datasheet.pdf")).subarray(0, 5).toString("latin1") === "%PDF-" && readFileSync(path.join(runDir, "deliverables/pendant-datasheet-rev2.pdf")).subarray(0, 5).toString("latin1") === "%PDF-" && readback?.pdfPages?.["pendant-datasheet.pdf"] >= 1 && readback?.pdfPages?.["pendant-datasheet-rev2.pdf"] >= 1, JSON.stringify(readback?.pdfPages ?? null));

// Documentation + revision.
const docJson = asRecord(JSON.parse(readFileSync(path.join(runDir, "deliverables/technical-documentation.json"), "utf8")));
const docRev2 = asRecord(JSON.parse(readFileSync(path.join(runDir, "deliverables/technical-documentation-rev2.json"), "utf8")));
const docMd = readFileSync(path.join(runDir, "deliverables/technical-documentation.md"), "utf8");
const docMdRev2 = readFileSync(path.join(runDir, "deliverables/technical-documentation-rev2.md"), "utf8");
check("technical datasheet records scale limits, shell-only mesh, no STEP and untextured GLB", docMd.includes("absolute millimetres stay unknown") && docMd.includes("no pendant STEP B-rep export") && docMd.includes("GLB is untextured") && docMd.includes("copper frame shell only"), "all four limits present");
check("revision 2 datasheet is a real changed revision carrying validation 82/82", docRev2.revision?.version === 2 && docRev2.revision?.validation?.passed === validationRecord.passed && docRev2.revision?.validation?.total === validationRecord.total && docRev2.revision?.validation?.ok === true && docJson.pdf?.sha256 !== docRev2.pdf?.sha256 && docMdRev2.includes("Revision 2"), `rev1 ${String(docJson.pdf?.sha256).slice(0, 12)}… -> rev2 ${String(docRev2.pdf?.sha256).slice(0, 12)}…`);
check("revision stage records no design defect needed correction (documentation revision only)", docRev2.revision?.correctiveAction === null && docRev2.revision?.reason?.includes("no design defect found"), String(docRev2.revision?.reason ?? ""));

const report = {
  kind: "p8-pendant-workflow-verification",
  verifiedAt: new Date().toISOString(),
  runId,
  recordId: run.id,
  projectId: run.projectId,
  product: run.product,
  workflow: run.workflow,
  ok: checks.every((item) => item.ok),
  passed: checks.filter((item) => item.ok).length,
  total: checks.length,
  runDir: path.relative(ROOT, runDir).split(path.sep).join("/"),
  recordPath: path.relative(ROOT, path.join(runDir, "run.json")).split(path.sep).join("/"),
  manifestPath: path.relative(ROOT, path.join(runDir, "run-manifest.json")).split(path.sep).join("/"),
  files: manifestFiles.length,
  totalBytes,
  draft: { status: draft.status, retained: draft.retained, artifacts: (draft.artifacts ?? []).length },
  delivery: { delivered: delivery.delivered, artifacts: (delivery.artifacts ?? []).length },
  stageStatuses: stages.map((stage) => ({ id: stage.id, status: stage.status, finalStatus: stage.finalStatus, validationOk: stage.validation?.ok === true, checks: stage.validation?.checks?.length ?? 0, retryAttempts: stage.retryAttempts, correctiveAction: stage.correctiveAction })),
  validationChecks: validationChecks.length,
  chosenDefaults: chosenDefaults.length,
  unknowns: (interpretation.unknowns ?? []).length,
  variants: {
    base: { id: baseVariant.id, checks: baseVariant.checks, mass: baseVariant.mass },
    child: { id: childVariant.id, parent: childVariant.parent, changedAxes: childVariant.changedAxes, checks: childVariant.checks, mass: childVariant.mass },
    retained: { id: retainedVariant.id, parent: retainedVariant.parent, changedAxes: retainedVariant.changedAxes, checks: retainedVariant.checks, mass: retainedVariant.mass },
  },
  package: { id: pkgSpec.id, title: pkgSpec.title, components: pkgSpec.components?.length, dimensions: pkgSpec.dimensions?.length, bomLines: pkgBom.lineCount, tests: pkgSpec.tests?.length, massG: pkgMass.massG, wornMassG: pkgMass.wornMassG, costAud: pkgSpec.costAud, openQuestions: pkgSpec.openQuestions?.length },
  model: { ...(readback ?? {}), stlSha256: exportsSummary.stl?.sha256 ?? null, glbSha256: exportsSummary.glb?.sha256 ?? null, massEstimateG: exportsSummary.massEstimateG ?? null },
  jsonDocs: docRows,
  fileChecks: fileRows,
  checks,
};
const outPath = path.join(PENDANT_ROOT, "workflow-verification.json");
writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n");
console.log(`[p8-verify-workflow] run ${runId}: ${report.passed}/${report.total} checks passed, ${manifestFiles.length} files opened + hashed, ${totalBytes} bytes, ${report.ok ? "OK" : "FAILED"}`);
for (const item of checks.filter((checkItem) => !checkItem.ok)) console.error(`FAIL ${item.name}: ${item.detail}`);
if (!report.ok) process.exitCode = 1;
