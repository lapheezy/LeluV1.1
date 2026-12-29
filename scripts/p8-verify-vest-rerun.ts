/**
 * P8 — verify the vest re-run after the engine generalisation.
 * Opens every delivered file, checks the manifest sha256/bytes, confirms the
 * same numbers as accepted P7 and that the STL is byte-identical to H1-59 D58.
 * Writes evidence/p8/vest-rerun-verification.json.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const P8 = path.resolve(ROOT, "docs/missions/universal-creative-engineering-autonomy/evidence/p8");
const RERUN_ROOT = path.join(P8, "vest-rerun");
const H1_59_D58 = path.resolve(ROOT, "docs/missions/h1-59/evidence/step8d58/vest-body-d58.stl");
const P7_RUN = path.resolve(ROOT, "docs/missions/universal-creative-engineering-autonomy/evidence/p7/workflow/wf_32c78b33/run.json");
const EXPECTED_STAGES = ["reference-input", "interpretation", "requirements", "decomposition", "design-variations", "component-construction", "3d-modeling", "technical-documentation", "validation", "revision", "delivery"];
const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const sha256File = (file: string) => sha256(readFileSync(file));
const asRecord = (value: unknown) => value as Record<string, any>;

const runId = process.argv.slice(2).find((arg) => /^wf_/.test(path.basename(arg))) ?? readdirSync(RERUN_ROOT).filter((name) => existsSync(path.join(RERUN_ROOT, name, "run.json"))).sort().pop();
if (!runId) throw new Error("No vest rerun found");
const runDir = path.join(RERUN_ROOT, runId);
const run = asRecord(JSON.parse(readFileSync(path.join(runDir, "run.json"), "utf8")));
const manifest = asRecord(JSON.parse(readFileSync(path.join(runDir, "run-manifest.json"), "utf8")));
const p7 = asRecord(JSON.parse(readFileSync(P7_RUN, "utf8")));
const stages = (run.stages ?? []) as Array<Record<string, any>>;
const p7Stages = (p7.stages ?? []) as Array<Record<string, any>>;
const manifestFiles = (manifest.files ?? []) as Array<{ path: string; sha256: string; bytes: number }>;
const checks: Array<{ name: string; ok: boolean; detail: string }> = [];
const check = (name: string, ok: boolean, detail: string | number | boolean = "") => checks.push({ name, ok, detail: String(detail) });

check("vest rerun is saved and succeeded on the generalised engine", run.status === "succeeded" && run.id === runId && run.workflow === "vest-product-chain" && run.product === "slime-vest" && run.tool === "vest.product-chain", `${String(run.id)} ${String(run.status)} ${String(run.workflow)}`);
check("all 11 ordered stages succeeded with full records", stages.length === 11 && stages.map((s) => s.id).join("|") === EXPECTED_STAGES.join("|") && stages.every((s) => s.status === "succeeded" && s.validation?.ok === true && s.input !== undefined && s.capability && s.tool && s.arguments !== undefined && Array.isArray(s.validation?.checks) && Array.isArray(s.errors) && typeof s.retryAttempts === "number" && Object.prototype.hasOwnProperty.call(s, "correctiveAction") && Array.isArray(s.artifacts) && s.artifacts.length > 0), `${stages.filter((s) => s.status === "succeeded").length}/11 stages · artifacts per stage present`);
const stageChecks = stages.map((s) => ({ id: s.id, checks: s.validation?.checks?.length ?? 0, retryAttempts: s.retryAttempts ?? 0 }));
const p7StageChecks = p7Stages.map((s) => ({ id: s.id, checks: s.validation?.checks?.length ?? 0, retryAttempts: s.retryAttempts ?? 0 }));
check("per-stage validation check counts and retries match accepted P7 exactly", JSON.stringify(stageChecks) === JSON.stringify(p7StageChecks), stageChecks.map((s) => `${s.id}:${s.checks}`).join(" "));
const byId = new Map(stages.map((s) => [s.id, s]));
const component = byId.get("component-construction")!.outputs as Record<string, any>;
check("component construction keeps 13 pieces / 10 BOM lines / 10 sewing steps / 111 checks per size", component.pieces === 13 && component.bomLines === 10 && component.sewingSteps === 10 && component.checksPass === 111 && component.checksTotal === 111 && component.grading?.length === 3 && component.grading.every((g: Record<string, any>) => g.ok === true), `${String(component.pieces)} pieces · ${String(component.bomLines)} BOM · ${String(component.sewingSteps)} steps`);
const model = byId.get("3d-modeling")!.outputs as Record<string, any>;
check("3D modeling keeps 347,246 triangles, genus 30, manifold and STEP read-back", model.triangles === 347246 && model.genus === 30 && model.manifold === true && model.step?.bytes === 56458129 && model.step?.readBackOk === true && model.glb?.triangles === 347246, `${String(model.triangles)} tris · genus ${String(model.genus)}`);
const delivery = byId.get("delivery")!.outputs as Record<string, any>;
const validation = byId.get("validation")!.outputs as Record<string, any>;
check("run, validation and delivery numbers stay green (39 files, 92/92 validation, 115/115 delivery)", validation.ok === true && validation.passed === 92 && validation.total === 92 && delivery.delivered === true && delivery.files === 39 && (run.delivery?.artifacts?.length ?? 0) === 39 && manifestFiles.length === 39 && run.draft?.retained === true, `${String(delivery.files)} files · validation ${String(validation.passed)}/${String(validation.total)} · delivery ${String(byId.get("delivery")?.validation?.checks?.filter((c: Record<string, any>) => c.ok).length)}/${String(byId.get("delivery")?.validation?.checks?.length)}`);

const rows = manifestFiles.map((entry) => {
  const abs = path.resolve(ROOT, entry.path);
  const rel = path.relative(runDir, abs);
  const inside = rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
  const exists = existsSync(abs);
  const bytes = exists ? statSync(abs).size : 0;
  const readSha = exists ? sha256File(abs) : "";
  return { path: entry.path, bytes, manifestSha256: entry.sha256, readSha256: readSha, ok: exists && inside && bytes === entry.bytes && readSha === entry.sha256 };
});
const totalBytes = rows.reduce((sum, row) => sum + row.bytes, 0);
check("every delivered file exists inside run dir and matches manifest bytes + sha256", rows.every((row) => row.ok), `${rows.filter((row) => row.ok).length}/${rows.length} files · ${totalBytes} bytes`);
const stlEntry = manifestFiles.find((entry) => entry.path.endsWith("vest-d58.stl"))!;
const d58Sha = sha256File(H1_59_D58);
const stlSha = existsSync(path.resolve(ROOT, stlEntry.path)) ? sha256File(path.resolve(ROOT, stlEntry.path)) : "";
check("STL is byte-identical to untouched H1-59 D58 source", stlSha === d58Sha && stlEntry.sha256 === d58Sha && model.stl?.matchesH159D58 === true && d58Sha === "69d1679434ae9c6792d226572a99b7f737a21257c613b32233e5af22f5ee83af", d58Sha);

const report = {
  kind: "p8-vest-rerun-verification",
  verifiedAt: new Date().toISOString(),
  runId,
  projectId: run.projectId,
  product: run.product,
  workflow: run.workflow,
  ok: checks.every((item) => item.ok),
  passed: checks.filter((item) => item.ok).length,
  total: checks.length,
  runDir: path.relative(ROOT, runDir).split(path.sep).join("/"),
  files: manifestFiles.length,
  totalBytes,
  stageChecks,
  p7StageChecks,
  p6: { stlSha256: stlSha, h1_59_d58Sha256: d58Sha, stlBytes: stlEntry.bytes, stlTriangles: model.triangles, stlGenus: model.genus, stlManifold: model.manifold, glbBytes: model.glb?.bytes, stepBytes: model.step?.bytes, stepReadBackOk: model.step?.readBackOk, patternPages: model.patternPdf?.pages, patternPageMm: model.patternPdf?.pageMm },
  component: { pieces: component.pieces, bomLines: component.bomLines, sewingSteps: component.sewingSteps, grading: component.grading?.map((g: Record<string, any>) => ({ size: g.size, checksPass: g.checksPass, checksTotal: g.checksTotal, ok: g.ok })) },
  validation: { passed: validation.passed, total: validation.total, ok: validation.ok },
  delivery: { delivered: delivery.delivered, files: delivery.files, totalBytes: delivery.totalBytes },
  fileChecks: rows,
  checks,
};
writeFileSync(path.join(P8, "vest-rerun-verification.json"), JSON.stringify(report, null, 2) + "\n");
console.log(`[p8-verify-vest-rerun] run ${runId}: ${report.passed}/${report.total} checks passed, ${rows.length} files opened + hashed, ${totalBytes} bytes, STL ${stlSha} ${report.ok ? "OK" : "FAILED"}`);
for (const item of checks.filter((c) => !c.ok)) console.error(`FAIL ${item.name}: ${item.detail}`);
if (!report.ok) process.exitCode = 1;
