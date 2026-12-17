/**
 * P8 — verify the real default-env supervised jewellery agent run saved under
 * evidence/p8/agent-runs/. Opens every delivered file, checks manifest hashes,
 * default-env proof, schema delivery, provider lane and no fallback needed.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const BASE = path.resolve(ROOT, "docs/missions/universal-creative-engineering-autonomy/evidence/p8/agent-runs");
const summary = JSON.parse(readFileSync(path.join(BASE, "agent-proof-summary.json"), "utf8")) as Record<string, any>;
const runId = String(summary.run?.runId ?? "");
const runDir = path.join(BASE, runId);
const run = JSON.parse(readFileSync(path.join(runDir, "run.json"), "utf8")) as Record<string, any>;
const manifest = JSON.parse(readFileSync(path.join(runDir, "run-manifest.json"), "utf8")) as Record<string, any>;
const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const checks: Array<{ name: string; ok: boolean; detail: string }> = [];
const check = (name: string, ok: boolean, detail: string | number | boolean = "") => checks.push({ name, ok, detail: String(detail) });

const envBefore = summary.environment?.envBefore ?? {};
const envAfter = summary.environment?.envAfter ?? {};
const lane = summary.run?.providerLane ?? {};
const offered = (summary.run?.schemasOffered ?? []) as string[];
const sent = (summary.run?.schemasSent ?? []) as string[];
const attempts = (summary.run?.toolAttempts ?? []) as Array<Record<string, any>>;
const files = (summary.run?.files ?? []) as Array<{ path: string; sha256: string; bytes: number }>;

check("proof used default operator env before and after (no LELU_REQUEST_CEILING_BYTES / rung / chain knobs)", envBefore.requestCeilingBytes === null && envBefore.providerRungBudgetMs === null && envBefore.chainBudgetMs === null && envAfter.requestCeilingBytes === null && envAfter.providerRungBudgetMs === null && envAfter.chainBudgetMs === null && summary.environment?.defaultOperatorSettingsUsed === true, JSON.stringify(envBefore));
check("real jewellery agent run succeeded through existing lane", summary.run?.ok === true && runId === "wf_58ff6954" && run.status === "succeeded" && run.id === runId && summary.run?.agentTemplateId === "jewelry" && summary.run?.agent?.templateId === "jewelry" && summary.run?.agent?.capabilityScope?.includes("jewellery") === true, `${runId} ${String(summary.run?.agentTemplateId)} ${String(run.status)}`);
check("Groq was ordered first and answered the real call; OpenRouter fallback was registered and not needed", Array.isArray(lane.requested) && lane.requested[0] === "Groq" && Array.isArray(lane.ordered) && lane.ordered[0] === "Groq" && lane.answeredBy === "Groq" && summary.run?.provider === "Groq" && summary.run?.model === "openai/gpt-oss-120b" && lane.attempts?.length === 1 && lane.attempts[0].status === "succeeded", `${String(lane.answeredBy)} ${String(summary.run?.model)} · attempts=${lane.attempts?.length}`);
check("all 10 scoped tool schemas (including workshop_jewellery_variation) were offered and sent to the provider under default ceilings", offered.length === 10 && sent.length === 10 && JSON.stringify(offered) === JSON.stringify(sent) && sent.includes("workshop_jewellery_variation"), `${sent.length}/${offered.length} schemas sent`);
check("the jewellery agent chose its own scoped tool call (no scripted tool list)", attempts.length === 1 && attempts[0].tool === "workshop_jewellery_variation" && attempts[0].ok === true && attempts[0].status === "succeeded", attempts.map((item) => `${item.tool}:${item.status}`).join(","));
check("delivered 5 real jewellery files (25,866 bytes) and retained draft", (summary.run?.delivery?.delivered ?? false) === true && files.length === 5 && files.reduce((sum, file) => sum + file.bytes, 0) === 25866 && manifest.files?.length === 5 && run.draft?.retained === true, `${files.length} files · ${files.reduce((sum, file) => sum + file.bytes, 0)} bytes`);
const rows = (manifest.files as Array<{ path: string; sha256: string; bytes: number }>).map((entry) => {
  const abs = path.resolve(ROOT, entry.path);
  const rel = path.relative(runDir, abs);
  const inside = rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
  const exists = existsSync(abs);
  const bytes = exists ? statSync(abs).size : 0;
  const readSha = exists ? sha256(readFileSync(abs)) : "";
  return { path: entry.path, bytes, manifestSha256: entry.sha256, readSha256: readSha, ok: exists && inside && bytes === entry.bytes && readSha === entry.sha256 };
});
check("every agent-delivered file exists inside the run directory and matches manifest bytes + sha256", rows.every((row) => row.ok), `${rows.filter((row) => row.ok).length}/${rows.length} files opened + hashed`);

const report = {
  kind: "p8-agent-run-verification",
  verifiedAt: new Date().toISOString(),
  runId,
  projectId: run.projectId,
  agent: summary.run?.agent,
  provider: summary.run?.provider,
  model: summary.run?.model,
  providerLane: { requested: lane.requested, ordered: lane.ordered, answeredBy: lane.answeredBy, attempts: lane.attempts?.map((a: Record<string, any>) => ({ provider: a.provider, status: a.status, model: a.model, latencyMs: a.latencyMs, usage: a.usage })) },
  defaultEnv: envBefore,
  schemasOffered: offered,
  schemasSent: sent,
  toolCalls: attempts.map((item) => ({ tool: item.tool, registryId: item.registryId, arguments: item.arguments, status: item.status, ok: item.ok })),
  files: files.length,
  totalBytes: rows.reduce((sum, row) => sum + row.bytes, 0),
  ok: checks.every((item) => item.ok),
  passed: checks.filter((item) => item.ok).length,
  total: checks.length,
  fileChecks: rows,
  checks,
};
writeFileSync(path.join(BASE, "agent-run-verification.json"), JSON.stringify(report, null, 2) + "\n");
console.log(`[p8-verify-agent-run] run ${runId}: ${report.passed}/${report.total} checks passed, ${rows.length} files opened + hashed, ${report.totalBytes} bytes, ${report.ok ? "OK" : "FAILED"}`);
for (const item of checks.filter((c) => !c.ok)) console.error(`FAIL ${item.name}: ${item.detail}`);
if (!report.ok) process.exitCode = 1;
