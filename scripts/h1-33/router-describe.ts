/**
 * PART 35 — print the router the loop uses, the provider list, the model ids
 * each provider is configured with, and the lane order the loop is set to.
 *
 *   tsx scripts/h1-33/router-describe.ts
 *
 * Writes docs/missions/h1-33/evidence/router-lanes.json and router-lanes.html.
 * No secret is printed or written: only whether a credential slot exists.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter.ts";
import { MODEL_DEFAULTS, resolveModel, type ProviderModelId } from "../../src/core/ProviderModels.ts";
import { resolveProviderCredentials } from "../../src/core/model/ProviderCredentials.ts";
import { PART35_LANES as LANES, LOCAL_LANE_MODEL as LOCAL_MODEL } from "./lanes.ts";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "docs/missions/h1-33/evidence");

async function catalog(url: string, key: string): Promise<{ status: number; ids: string[] }> {
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) return { status: response.status, ids: [] };
    const payload = (await response.json()) as { data?: Array<{ id?: unknown }> };
    return { status: response.status, ids: (payload.data ?? []).map((entry) => entry.id).filter((id): id is string => typeof id === "string") };
  } catch {
    return { status: 0, ids: [] };
  }
}

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function main(): Promise<void> {
  const router = createReasoningRouter({
    lanes: LANES,
    allowCloud: true,
    localModel: LOCAL_MODEL,
    localTimeoutMs: 300_000,
    cloudTimeoutMs: 120_000,
  });
  const described = await router.describe();

  const providers = described.providers.map((entry) => ({
    ...entry,
    modelConfigured: entry.backend === "local" ? (described.bundled?.modelName ?? entry.backend) : resolveModel(entry.backend as ProviderModelId),
  }));
  const defaults = (Object.keys(MODEL_DEFAULTS) as ProviderModelId[]).map((id) => {
    const model = resolveModel(id);
    return {
      id,
      names: MODEL_DEFAULTS[id].names,
      fallback: MODEL_DEFAULTS[id].fallback,
      configured: model,
      overridden: model !== MODEL_DEFAULTS[id].fallback,
    };
  });
  const groqCredentials = resolveProviderCredentials("groq").credentials.length;
  const orCredentials = resolveProviderCredentials("openrouter").credentials.length;
  const groqKey = resolveProviderCredentials("groq").credentials[0]?.key ?? "";
  const orKey = resolveProviderCredentials("openrouter").credentials[0]?.key ?? "";
  const groqCatalog = await catalog("https://api.groq.com/openai/v1/models", groqKey);
  const orCatalog = await catalog("https://openrouter.ai/api/v1/models", orKey);
  const catalogCheck = LANES.map((lane) => {
    if (lane.backend === "groq") return { lane: lane.id, model: lane.model, accepted: lane.model !== undefined && groqCatalog.ids.includes(lane.model), catalog: "groq /models", status: groqCatalog.status };
    if (lane.backend === "openrouter") return { lane: lane.id, model: lane.model, accepted: lane.model !== undefined && orCatalog.ids.includes(lane.model), catalog: "openrouter /models", status: orCatalog.status };
    return { lane: lane.id, model: described.bundled?.modelName ?? lane.model ?? "", accepted: described.bundled !== null, catalog: "bundled GGUF (on disk)", status: described.bundled ? 200 : 0 };
  });

  const evidence = {
    mission: "H1.35",
    harness: "scripts/h1-33/router-describe.ts",
    generatedAt: new Date().toISOString(),
    router: {
      policy: described.policy,
      providers,
      localModels: described.localModels,
      bundled: described.bundled ? { available: described.bundled.available, modelName: described.bundled.modelName, modelPath: described.bundled.modelPath } : null,
    },
    credentialSlots: {
      groq: resolveProviderCredentials("groq").credentials.length,
      openrouter: resolveProviderCredentials("openrouter").credentials.length,
    },
    modelDefaults: defaults,
    lanes: LANES,
    catalogCheck,
  };
  writeFileSync(path.join(OUT_DIR, "router-lanes.json"), `${JSON.stringify(evidence, null, 2)}\n`, "utf8");

  const laneRows = LANES.map(
    (lane, index) =>
      `<tr><td>${index + 1}</td><td><code>${esc(lane.id)}</code></td><td>${esc(lane.backend)}</td><td><code>${esc(lane.model ?? "")}</code></td></tr>`,
  ).join("");
  const providerRows = providers
    .map(
      (entry) =>
        `<tr><td>${esc(entry.name)}</td><td><code>${esc(entry.backend)}</code></td><td><code>${esc(entry.modelConfigured)}</code></td><td>${entry.requiresApiKey ? `${entry.credentials} key slot(s)` : "no key needed"}</td></tr>`,
    )
    .join("");
  const defaultRows = defaults
    .map(
      (entry) =>
        `<tr><td><code>${esc(entry.id)}</code></td><td><code>${esc(entry.configured)}</code></td><td>${entry.names.map((name) => `<code>${esc(name)}</code>`).join(" / ")}</td><td>${entry.overridden ? "overridden" : "default"}</td></tr>`,
    )
    .join("");
  const checkRows = catalogCheck
    .map(
      (entry) =>
        `<tr><td><code>${esc(entry.lane)}</code></td><td><code>${esc(entry.model)}</code></td><td>${esc(entry.catalog)} (HTTP ${entry.status})</td><td>${entry.accepted ? "listed: yes" : "listed: no"}</td></tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>PART 35 — router, providers, model ids, lane order</title>
<style>
body{background:#0f1115;color:#e6e6e6;font:15px/1.5 ui-monospace,Menlo,Consolas,monospace;margin:24px}
h1{font-size:19px;margin:0 0 4px} h2{font-size:15px;margin:22px 0 6px;color:#9ecbff}
p.note{color:#9aa4b2;margin:4px 0 10px}
table{border-collapse:collapse;width:100%} td,th{border:1px solid #2b303b;padding:5px 8px;text-align:left;vertical-align:top}
th{color:#9aa4b2;font-weight:600} code{color:#ffd479}
</style></head><body>
<h1>PART 35 — the router the loop uses: providers, model ids, lane order</h1>
<p class="note">Generated ${esc(evidence.generatedAt)} by <code>scripts/h1-33/router-describe.ts</code>. No secret is shown; only whether a key slot exists.</p>
<h2>Router providers and the model id each is configured with</h2>
<table><tr><th>provider</th><th>backend</th><th>model id</th><th>credentials</th></tr>${providerRows}</table>
<h2>Lane order set for the loop (tried in this order on every call; no lane is turned off)</h2>
<table><tr><th>#</th><th>lane</th><th>backend</th><th>model id</th></tr>${laneRows}</table>
<h2>Model ids each provider in ProviderModels is configured with</h2>
<table><tr><th>provider</th><th>configured id</th><th>override names</th><th>source</th></tr>${defaultRows}</table>
<h2>Provider catalog check: the ids are accepted in the router's own spelling</h2>
<table><tr><th>lane</th><th>model id</th><th>catalog</th><th>result</th></tr>${checkRows}</table>
</body></html>
`;
  writeFileSync(path.join(OUT_DIR, "router-lanes.html"), html, "utf8");
  process.stdout.write(`router backends: ${providers.map((entry) => `${entry.backend}=${entry.modelConfigured}`).join(", ")}\n`);
  for (const lane of LANES) process.stdout.write(`lane: ${lane.id} backend=${lane.backend} model=${lane.model}\n`);
  process.stdout.write(`catalog: ${catalogCheck.map((entry) => `${entry.lane}=${entry.accepted ? "yes" : "no"}`).join(", ")}\n`);
  process.stdout.write(`wrote ${path.relative(ROOT, path.join(OUT_DIR, "router-lanes.json"))} and router-lanes.html\n`);
}

main().catch((error) => {
  process.stderr.write(`router-describe failed: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
