/**
 * P7 — open the saved workflow evidence and confirm every delivered file
 * exists, belongs to the run, and matches the manifest hashes.
 *
 * Usage: npx tsx scripts/p7-verify-workflow.ts [runId]
 * Writes docs/missions/universal-creative-engineering-autonomy/evidence/p7/
 * workflow-verification.json and exits non-zero if any check fails.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const WORKFLOW_ROOT = path.resolve(ROOT, "docs/missions/universal-creative-engineering-autonomy/evidence/p7/workflow");
const OUT_PATH = path.resolve(ROOT, "docs/missions/universal-creative-engineering-autonomy/evidence/p7/workflow-verification.json");
const H1_59_D58 = path.resolve(ROOT, "docs/missions/h1-59/evidence/step8d58/vest-body-d58.stl");
const EXPECTED_STAGES = [
  "reference-input", "interpretation", "requirements", "decomposition", "design-variations",
  "component-construction", "3d-modeling", "technical-documentation", "validation", "revision", "delivery",
];

const sha256 = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
const cliArgs = process.argv.slice(2).filter((arg) => !arg.startsWith("-") && /^wf_/.test(path.basename(arg)));
const runArg = cliArgs[0];
const runId = runArg ?? (existsSync(WORKFLOW_ROOT)
  ? readdirSync(WORKFLOW_ROOT).filter((name) => existsSync(path.join(WORKFLOW_ROOT, name, "run.json"))).sort().pop()
  : undefined);
if (!runId) {
  console.error("No workflow run found under evidence/p7/workflow");
  process.exit(1);
}
const runDir = path.join(WORKFLOW_ROOT, runId);
const checks: Array<{ name: string; ok: boolean; detail: string }> = [];
const check = (name: string, ok: boolean, detail: string | number | boolean = "") => {
  checks.push({ name, ok, detail: String(detail) });
};
const asRecord = (value: unknown) => value as Record<string, unknown>;

const run = asRecord(JSON.parse(readFileSync(path.join(runDir, "run.json"), "utf8")));
const manifest = asRecord(JSON.parse(readFileSync(path.join(runDir, "run-manifest.json"), "utf8")));
const artifacts = (run.artifacts ?? []) as string[];
const manifestFiles = (manifest.files ?? []) as Array<{ path: string; sha256: string; bytes: number; stageId?: string }>;
const stages = (run.stages ?? []) as Array<Record<string, unknown>>;

check("run record is saved and succeeded", run.status === "succeeded" && run.id === runId, `${String(run.id)} ${String(run.status)}`);
check("workflow kind is the vest product chain", run.workflow === "vest-product-chain" && run.product === "slime-vest", `${String(run.workflow)} / ${String(run.product)}`);
check("manifest kind and ids match the run", manifest.kind === "product-workflow-manifest" && manifest.recordId === run.id && manifest.runId === run.id && manifest.projectId === run.projectId, `${String(manifest.recordId)} / ${String(manifest.runId)} / ${String(manifest.projectId)}`);
check("all 11 ordered stages succeeded", stages.length === 11 && stages.every((stage, index) => stage.id === EXPECTED_STAGES[index] && stage.status === "succeeded" && stage.finalStatus === "succeeded"), stages.map((stage) => `${String(stage.id)}:${String(stage.status)}`).join(", "));
const stageCompleteness = stages.every((stage) =>
  stage.input !== undefined && stage.capability && stage.tool && stage.arguments !== undefined && stage.outputs !== undefined &&
  stage.validation && asRecord(stage.validation).ok === true && Array.isArray(stage.attempts) && (stage.attempts as unknown[]).length >= 1 &&
  typeof stage.retryAttempts === "number" && stage.correctiveAction !== undefined && stage.finalStatus === "succeeded" && Array.isArray(stage.errors));
check("every stage records input, capability, tool, arguments, status, outputs, validation, errors, retry attempts, corrective action and final status", stageCompleteness, `${stages.length} stages`);
const validationChecks = stages.map((stage) => {
  const validation = asRecord(stage.validation ?? {});
  return { id: String(stage.id), ok: validation.ok === true, checks: Array.isArray(validation.checks) ? validation.checks.length : null, reason: validation.reason ?? null };
});
check("validation stage passed every check from the saved files", Number(asRecord(stages[8]?.outputs ?? {}).passed ?? 0) === Number(asRecord(stages[8]?.outputs ?? {}).total ?? -1) && Number(asRecord(stages[8]?.outputs ?? {}).total ?? 0) >= 70, `${String(asRecord(stages[8]?.outputs ?? {}).passed)}/${String(asRecord(stages[8]?.outputs ?? {}).total)}`);
const stage3d = asRecord(stages[6]?.outputs ?? {});
check("3D modeling output matches H1-59 D58 (347,246 triangles, genus 30, manifold)", stage3d.triangles === 347_246 && stage3d.genus === 30 && stage3d.manifold === true, `${String(stage3d.triangles)} triangles, genus ${String(stage3d.genus)}, manifold ${String(stage3d.manifold)}`);
const stageRef = asRecord(stages[0]?.outputs ?? {});
const pack = asRecord(asRecord(stageRef.record ?? {}).referencePack ?? {});
check("reference input uses the 10 vest views and excludes the 5 base-only pages", pack.imageCount === 10 && pack.excludedImageCount === 5, `${String(pack.imageCount)} views, ${String(pack.excludedImageCount)} excluded`);
const construction = asRecord(stages[5]?.outputs ?? {});
check("component construction produced the P5 Couture pattern, BOM and sewing order", construction.pieces === 13 && construction.bomLines === 10 && construction.sewingSteps === 10, `${String(construction.pieces)} pieces, ${String(construction.bomLines)} BOM lines, ${String(construction.sewingSteps)} sewing steps`);

const draft = asRecord(run.draft ?? {});
const delivery = asRecord(run.delivery ?? {});
const deliveredFiles = (delivery.artifacts ?? []) as Array<Record<string, unknown>>;
check("draft stays retained and is promoted to delivered only after verified delivery", draft.retained === true && draft.status === "delivered" && Array.isArray(draft.artifacts) && (draft.artifacts as unknown[]).length >= 14, `${String(draft.status)}, retained ${String(draft.retained)}, draft files ${Array.isArray(draft.artifacts) ? (draft.artifacts as unknown[]).length : 0}`);
check("delivery happened and lists the same files as the run artifacts and manifest", delivery.delivered === true && deliveredFiles.length === artifacts.length && manifestFiles.length === artifacts.length && manifestFiles.length === 39, `${deliveredFiles.length} delivered / ${artifacts.length} artifacts / ${manifestFiles.length} manifest files`);

let totalBytes = 0;
let allFilesOk = true;
const fileRows: Array<{ path: string; bytes: number; sha256: string; exists: boolean; insideRun: boolean; bytesMatch: boolean; shaMatch: boolean; stageId: string | null }> = [];
for (const file of manifestFiles) {
  const abs = path.isAbsolute(file.path) ? file.path : path.resolve(ROOT, file.path);
  const exists = existsSync(abs);
  const insideRun = abs.startsWith(runDir + path.sep);
  const bytesMatch = exists && statSync(abs).size === file.bytes;
  const shaMatch = exists && sha256(abs) === file.sha256;
  if (!(exists && insideRun && bytesMatch && shaMatch)) allFilesOk = false;
  if (exists) totalBytes += statSync(abs).size;
  fileRows.push({ path: file.path, bytes: file.bytes, sha256: file.sha256, exists, insideRun, bytesMatch, shaMatch, stageId: file.stageId ?? null });
}
check("every delivered file exists inside the run directory and matches its manifest size and sha256", allFilesOk && manifestFiles.length === 39 && new Set(manifestFiles.map((file) => file.path)).size === 39, `${manifestFiles.length} files, ${totalBytes} bytes`);

const jsonDocs = [
  "decomposition.json", "design-variations.json", "requirements.json", "technical-documentation.json",
  "vest-block-params.json", "deliverables/pieces.json", "deliverables/bom.json", "deliverables/sewing-order.json",
  "deliverables/seam-checks.json", "deliverables/grading.json", "deliverables/cutting-layout.json",
  "deliverables/validation.json", "deliverables/revision.json",
];
const docIds: Array<{ file: string; runId: string | null; projectId: string | null; ok: boolean }> = [];
for (const name of jsonDocs) {
  const doc = asRecord(JSON.parse(readFileSync(path.join(runDir, name), "utf8")));
  const ok = doc.runId === run.id && doc.projectId === run.projectId;
  docIds.push({ file: name, runId: doc.runId == null ? null : String(doc.runId), projectId: doc.projectId == null ? null : String(doc.projectId), ok });
}
check("saved stage JSON documents carry this runId and projectId", docIds.every((doc) => doc.ok), docIds.filter((doc) => !doc.ok).map((doc) => doc.file).join(", ") || `${docIds.length} documents match`);

const summary = asRecord(JSON.parse(readFileSync(path.join(runDir, "exports-summary.json"), "utf8")));
const stlPath = path.join(runDir, "vest-d58.stl");
const stlSha = sha256(stlPath);
const stlSummary = asRecord(summary.stl ?? {});
const glbSummary = asRecord(summary.glb ?? {});
const stepSummary = asRecord(summary.step ?? {});
const h1Sha = sha256(H1_59_D58);
check("P6 STL is byte-identical to the untouched H1-59 D58 source", stlSha === h1Sha && stlSummary.sha256 === stlSha && stlSummary.matches_h1_59_d58 === true, h1Sha);
check("P6 exports summary matches the saved GLB and STEP files", glbSummary.sha256 === sha256(path.join(runDir, "vest-d58.glb")) && stepSummary.sha256 === sha256(path.join(runDir, "vest-d58.step")) && stepSummary.header_ok === true && stepSummary.read_back_ok === true, `GLB ${String(glbSummary.bytes)} B, STEP ${String(stepSummary.bytes)} B`);
const pdfMagic = (file: string) => existsSync(file) && readFileSync(file).subarray(0, 5).toString("latin1") === "%PDF-";
const zipMagic = (file: string) => existsSync(file) && readFileSync(file).subarray(0, 2).toString("latin1") === "PK";
check("technical documentation and revision exports are real PDF/DOCX files", pdfMagic(path.join(runDir, "deliverables/vest-tech-pack.pdf")) && zipMagic(path.join(runDir, "deliverables/vest-tech-pack.docx")) && pdfMagic(path.join(runDir, "deliverables/vest-tech-pack-rev2.pdf")) && zipMagic(path.join(runDir, "deliverables/vest-tech-pack-rev2.docx"))
  && pdfMagic(path.join(runDir, "vest-pattern-true-scale.pdf")), "tech pack PDF/DOCX, rev2 PDF/DOCX, P6 pattern PDF");

const report = {
  kind: "p7-workflow-verification",
  verifiedAt: new Date().toISOString(),
  runId,
  recordId: run.id,
  projectId: run.projectId,
  ok: checks.every((item) => item.ok),
  passed: checks.filter((item) => item.ok).length,
  total: checks.length,
  runDir: path.relative(ROOT, runDir).split(path.sep).join("/"),
  recordPath: path.relative(ROOT, path.join(runDir, "run.json")).split(path.sep).join("/"),
  manifestPath: path.relative(ROOT, path.join(runDir, "run-manifest.json")).split(path.sep).join("/"),
  files: manifestFiles.length,
  totalBytes,
  draft: { status: draft.status, retained: draft.retained, artifacts: Array.isArray(draft.artifacts) ? (draft.artifacts as unknown[]).length : 0 },
  delivery: { delivered: delivery.delivered, artifacts: deliveredFiles.length },
  stageStatuses: stages.map((stage) => ({ id: stage.id, status: stage.status, finalStatus: stage.finalStatus, validationOk: asRecord(stage.validation ?? {}).ok === true, attempts: Array.isArray(stage.attempts) ? (stage.attempts as unknown[]).length : 0, retryAttempts: stage.retryAttempts, checks: Array.isArray(asRecord(stage.validation ?? {}).checks) ? (asRecord(stage.validation ?? {}).checks as unknown[]).length : 0 })),
  validationChecks,
  jsonDocs: docIds,
  p6: { stlSha256: stlSha, h1_59_d58Sha256: h1Sha, stlTriangles: asRecord(stlSummary.health ?? {}).triangles, stlGenus: asRecord(stlSummary.health ?? {}).genus, stlManifold: asRecord(stlSummary.health ?? {}).manifold, glbBytes: glbSummary.bytes, glbTriangles: asRecord(glbSummary.health ?? {}).triangles, stepBytes: stepSummary.bytes, stepHeaderOk: stepSummary.header_ok, stepReadBackOk: stepSummary.read_back_ok, patternPages: asRecord(asRecord(summary.pattern ?? {}).pdf ?? {}).pages, patternPageMm: asRecord(asRecord(summary.pattern ?? {}).pdf ?? {}).page_mm },
  checks,
  fileChecks: fileRows,
};
writeFileSync(OUT_PATH, JSON.stringify(report, null, 2));
console.log(`[p7-verify-workflow] run ${runId}: ${report.passed}/${report.total} checks passed, ${manifestFiles.length} files, ${totalBytes} bytes, ${report.ok ? "OK" : "FAILED"}`);
for (const item of checks.filter((checkItem) => !checkItem.ok)) console.error(`FAIL ${item.name}: ${item.detail}`);
if (!report.ok) process.exitCode = 1;
