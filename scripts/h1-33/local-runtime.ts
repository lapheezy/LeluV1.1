/**
 * ==========================================================
 * H1.33 — PROBE: does this machine really run a model itself?
 *
 * Prints the identity of the bundled GGUF (path, size, sha256), loads it with
 * node-llama-cpp on the CPU, asks for one short JSON object, and reports the
 * token counts and the measured tokens per second.
 *
 *   tsx scripts/h1-33/local-runtime.ts
 *   LELU_LOCAL_MODEL_PATH=/path/to/model.gguf tsx scripts/h1-33/local-runtime.ts
 *
 * No server, no key, no network at run time. If the file is absent it says so
 * and exits 1 — it never downloads and never fabricates an answer.
 * ==========================================================
 */

import { createBundledModelRuntime } from "../../src/core/runtime/local/BundledModelRuntime.ts";

const runtime = createBundledModelRuntime();
const status = await runtime.status();

process.stdout.write(
  [
    `model      ${status.modelName}`,
    `path       ${status.modelPath}`,
    `size       ${status.sizeBytes ?? "missing"} bytes`,
    `sha256     ${status.sha256 ?? "(no file)"}`,
    `runtime    ${status.runtime}, context ${status.contextSize}, threads ${status.threads}`,
    "",
  ].join("\n"),
);

if (!status.available) {
  process.stderr.write("No model file. Nothing was loaded and nothing was generated.\n");
  process.exit(1);
}

const started = Date.now();
const reply = await runtime.reason({
  system: "You are a coding agent. Answer with one JSON object and nothing else.",
  prompt: 'Write a JSON object: {"ok": true, "runtime": "local"}',
  maxTokens: 80,
  temperature: 0,
  timeoutMs: 300_000,
});
const seconds = (Date.now() - started) / 1000;

process.stdout.write(
  [
    `ok         ${reply.ok}`,
    `text       ${JSON.stringify(reply.text).slice(0, 300)}`,
    `tokens     in ${reply.usage?.promptTokens ?? "?"} / out ${reply.usage?.completionTokens ?? "?"}`,
    `wall       ${seconds.toFixed(1)} s`,
    `tok/s      ${((reply.usage?.completionTokens ?? 0) / seconds).toFixed(2)}`,
    ...(reply.error ? [`error      ${reply.error}`] : []),
  ].join("\n") + "\n",
);

await runtime.dispose();
process.exit(reply.ok ? 0 : 1);
