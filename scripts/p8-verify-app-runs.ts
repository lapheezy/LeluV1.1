/**
 * P8 — verify the two real app runs created through the cloud browser UI
 * (Layer 4/5): pendant wf_42a63401 and vest wf_cb261240 under
 * evidence/p8/app-runs/. Opens every delivered file and checks manifest hashes.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const BASE = path.resolve(ROOT, "docs/missions/universal-creative-engineering-autonomy/evidence/p8/app-runs");
const D58 = "69d1679434ae9c6792d226572a99b7f737a21257c613b32233e5af22f5ee83af";
const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const asRecord = (value: unknown) => value as Record<string, any>;
const checks: Array<{ name: string; ok: boolean; detail: string }> = [];
const check = (name: string, ok: boolean, detail: string | number | boolean = "") => checks.push({ name, ok, detail: String(detail) });

const expected = [
  { product: "pendant", runId: "wf_42a63401", projectId: "ade2f9ca-6b2a-4136-9fde-0d91b14be13a", workflow: "pendant-product-chain", family: "eeg-pendant", files: 39, draftFiles: 26, validation: 82, stlBytes: 26284 },
  { product: "vest", runId: "wf_cb261240", projectId: "5ffd17f4-34df-4c9c-8a75-f41a9ba6319a", workflow: "vest-product-chain", family: "slime-vest", files: 39, draftFiles: 14, validation: 92, stlBytes: 17362384 },
];
const runs: Array<Record<string, any>> = [];
for (const spec of expected) {
  const runDir = path.join(BASE, spec.product, spec.runId);
  const run = asRecord(JSON.parse(readFileSync(path.join(runDir, "run.json"), "utf8")));
  const manifest = asRecord(JSON.parse(readFileSync(path.join(runDir, "run-manifest.json"), "utf8")));
  const stages = (run.stages ?? []) as Array<Record<string, any>>;
  const files = (manifest.files ?? []) as Array<{ path: string; sha256: string; bytes: number }>;
  const rows = files.map((entry) => {
    const abs = path.resolve(ROOT, entry.path);
    const rel = path.relative(runDir, abs);
    const inside = rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
    const exists = existsSync(abs);
    const bytes = exists ? statSync(abs).size : 0;
    const readSha = exists ? sha256(readFileSync(abs)) : "";
    return { path: entry.path, bytes, manifestSha256: entry.sha256, readSha256: readSha, ok: exists && inside && bytes === entry.bytes && readSha === entry.sha256 };
  });
  const totalBytes = rows.reduce((sum, row) => sum + row.bytes, 0);
  const validation = (stages.find((s) => s.id === "validation")?.outputs ?? {}) as Record<string, any>;
  const stl = files.find((f) => f.path.endsWith(".stl"));
  const stlAbs = stl ? path.resolve(ROOT, stl.path) : "";
  const stlSha = stlAbs && existsSync(stlAbs) ? sha256(readFileSync(stlAbs)) : "";
  const draftCount = (run.draft?.artifacts ?? []).length;
  const deliveryCount = (run.delivery?.artifacts ?? []).length;
  check(`${spec.product} app run ${spec.runId} succeeded on 11/11 stages as ${spec.family}`, run.id === spec.runId && run.projectId === spec.projectId && run.status === "succeeded" && run.product === spec.family && run.workflow === spec.workflow && stages.length === 11 && stages.every((s) => s.status === "succeeded") && stages.map((s) => s.id).join("|") === "reference-input|interpretation|requirements|decomposition|design-variations|component-construction|3d-modeling|technical-documentation|validation|revision|delivery", `${String(run.id)} · ${String(run.projectId)} · ${stages.filter((s) => s.status === "succeeded").length}/11`);
  check(`${spec.product} app run delivered ${spec.files} files and retained ${spec.draftFiles} draft files`, files.length === spec.files && rows.every((row) => row.ok) && draftCount === spec.draftFiles && run.draft?.retained === true && executionDeliveryOk(run, spec.files, deliveryCount), `${rows.filter((row) => row.ok).length}/${rows.length} files opened + hashed · ${totalBytes} bytes · draft ${draftCount}`);
  check(`${spec.product} app run validation is ${spec.validation}/${spec.validation}`, validation.ok === true && validation.passed === spec.validation && validation.total === spec.validation, `${String(validation.passed)}/${String(validation.total)}`);
  if (spec.product === "vest") {
    check(`vest app run STL is byte-identical to H1-59 D58`, stlSha === D58 && stl?.sha256 === D58 && stl?.bytes === spec.stlBytes, stlSha);
  } else {
    check("pendant app run STL is the 524-triangle shell and GLB magic is glTF", stl?.bytes === spec.stlBytes && stlSha === "bd11d0de420f2b27ecdd9812d936425b7aa8045775332decb4ceef89d52d72fd" && readFileSync(path.join(runDir, "pendant-shell.glb")).subarray(0, 4).toString("latin1") === "glTF", stlSha);
  }
  runs.push({ product: spec.product, runId: spec.runId, projectId: spec.projectId, workflow: run.workflow, productFamily: run.product, status: run.status, stages: stages.length, files: files.length, totalBytes, draftFiles: draftCount, validation: { passed: validation.passed, total: validation.total }, stlSha256: stlSha, fileChecks: rows });
}
function executionDeliveryOk(run: Record<string, any>, files: number, deliveryCount: number): boolean {
  return run.delivery?.delivered === true && deliveryCount === files && (run.artifacts ?? []).length === files;
}

const report = { kind: "p8-app-runs-verification", verifiedAt: new Date().toISOString(), ok: checks.every((item) => item.ok), passed: checks.filter((item) => item.ok).length, total: checks.length, runs, checks };
writeFileSync(path.join(ROOT, "docs/missions/universal-creative-engineering-autonomy/evidence/p8/app-runs-verification.json"), JSON.stringify(report, null, 2) + "\n");
console.log(`[p8-verify-app-runs] ${report.passed}/${report.total} checks passed, ${runs.reduce((sum, r) => sum + r.files, 0)} app-delivered files opened + hashed, ${report.ok ? "OK" : "FAILED"}`);
for (const item of checks.filter((c) => !c.ok)) console.error(`FAIL ${item.name}: ${item.detail}`);
if (!report.ok) process.exitCode = 1;
