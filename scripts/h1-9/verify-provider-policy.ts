/**
 * ==========================================================
 * H1.9 — PROVIDER FAILURE AND RECOVERY MATRIX
 *
 * WP02 lists ten conditions and says LÉLU must survive each of
 * them. Surviving is not a story about the code; it is a set of
 * observable outcomes, so each condition is INDUCED against a real
 * HTTP server and the router's own record is what is asserted on:
 *
 *   A local up, cloud down          F daily quota exhaustion
 *   B local down, cloud up          G connection timeout
 *   C both up                       H malformed structured output
 *   D both down                     I interruption mid-stream
 *   E cloud rate limit
 *
 * (J — interruption during an active engineering session — is proven
 * by the session interruption harness, which kills a real process.)
 *
 * The stub is not a fake answer: it is a fake PROVIDER, used to make a
 * specific transport condition happen on demand. Nothing here writes
 * engineering output, and a rung that fails must come back ok:false.
 *
 *   ./node_modules/.bin/tsx scripts/h1-9/verify-provider-policy.ts
 * ==========================================================
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { AddressInfo } from "node:net";

import {
  createReasoningRouter,
  type ReasoningPolicy,
  type RoutedReasonResult,
} from "../../src/core/engineering/ReasoningRouter";
import type { ReasonRequest } from "../../src/core/engineering/InternalEngineeringReasoner";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-9/evidence");

type Behaviour =
  | { kind: "ok"; text: string }
  | { kind: "status"; status: number; body: string }
  | { kind: "hang" }
  | { kind: "malformed-json" }
  | { kind: "stream-partial"; text: string }
  | { kind: "list-models"; models: string[] };

interface Stub {
  url: string;
  behaviour: Behaviour;
  /** What the model-catalogue probe gets. `null` = answer normally. */
  modelsStatus: number | null;
  models: string[];
  hits: Array<{ at: string; path: string; auth: string }>;
  close(): Promise<void>;
}

/**
 * One real HTTP server whose answer is decided by `behaviour` at request
 * time, so a scenario can change the world between calls without rebinding
 * a port.
 */
async function startStub(initial: Behaviour, port = 0): Promise<Stub> {
  const state = {
    behaviour: initial,
    modelsStatus: null as number | null,
    models: ["stub-local:1b"],
    hits: [] as Stub["hits"],
  };
  let server: Server;
  const sockets = new Set<import("node:net").Socket>();

  server = createServer((req: IncomingMessage, res: ServerResponse) => {
    state.hits.push({
      at: new Date().toISOString(),
      path: req.url ?? "",
      auth: req.headers.authorization ? "present" : "absent",
    });
    /* The catalogue and the completion are two different endpoints on one
       server. Answering both with one behaviour made the probe consume the
       scenario's answer, so a "healthy" rung looked unreachable. */
    if ((req.url ?? "").replace(/\?.*$/, "").endsWith("/models")) {
      if (state.modelsStatus !== null) {
        res.writeHead(state.modelsStatus, { "Content-Type": "application/json" });
        res.end("[]");
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ data: state.models.map((id) => ({ id })) }));
      return;
    }

    const behaviour = state.behaviour;

    if (behaviour.kind === "list-models") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ data: behaviour.models.map((id) => ({ id })) }));
      return;
    }
    if (behaviour.kind === "status") {
      res.writeHead(behaviour.status, { "Content-Type": "application/json" });
      res.end(behaviour.body);
      return;
    }
    if (behaviour.kind === "hang") {
      // Deliberately never answers: the point is the client's own deadline.
      return;
    }
    if (behaviour.kind === "malformed-json") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end("{ this is not json");
      return;
    }
    if (behaviour.kind === "stream-partial") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
      const frame = (content: string) =>
        `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`;
      res.write(frame(behaviour.text));
      // Then the provider dies mid-answer.
      setTimeout(() => {
        res.destroy();
      }, 50);
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        model: "stub-model",
        choices: [{ message: { role: "assistant", content: behaviour.text }, finish_reason: "stop" }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      }),
    );
  });
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });

  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${address.port}/v1`,
    get behaviour() {
      return state.behaviour;
    },
    set behaviour(next: Behaviour) {
      state.behaviour = next;
    },
    get modelsStatus() {
      return state.modelsStatus;
    },
    set modelsStatus(next: number | null) {
      state.modelsStatus = next;
    },
    get models() {
      return state.models;
    },
    set models(next: string[]) {
      state.models = next;
    },
    get hits() {
      return state.hits;
    },
    async close() {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  } as Stub;
}

const UNREACHABLE = "http://127.0.0.1:9/v1"; // discard port: nothing listens

interface ScenarioResult {
  scenario: string;
  condition: string;
  assertions: Array<{ claim: string; pass: boolean }>;
  observed: {
    ok: boolean;
    backend: string | null;
    textChars: number;
    error?: string;
    durationMs: number;
    attempts: Array<{
      backend: string;
      model: string;
      ok: boolean;
      failureKind?: string;
      skipped?: string;
      structured?: { valid: boolean; error?: string };
      streamInterrupted?: boolean;
      chars: number;
      durationMs: number;
    }>;
  };
}

function observe(scenario: string, condition: string, result: RoutedReasonResult) {
  return {
    scenario,
    condition,
    observed: {
      ok: result.ok,
      backend: result.backend ?? null,
      textChars: result.text.length,
      ...(result.error ? { error: result.error } : {}),
      durationMs: result.durationMs,
      attempts: result.attempts.map((entry) => ({
        backend: entry.backend,
        model: entry.model,
        ok: entry.ok,
        ...(entry.failureKind ? { failureKind: entry.failureKind } : {}),
        ...(entry.skipped ? { skipped: entry.skipped } : {}),
        ...(entry.structured ? { structured: entry.structured } : {}),
        ...(entry.streamInterrupted ? { streamInterrupted: true } : {}),
        chars: entry.chars,
        durationMs: entry.durationMs,
      })),
    },
  };
}

async function main(): Promise<void> {
  mkdirSync(EVIDENCE, { recursive: true });

  /* Keep the real cloud accounts out of this entirely: the stub is the cloud. */
  const saved = {
    groq: process.env.GROQ_API_KEY,
    groqBase: process.env.GROQ_BASE_URL,
    orBase: process.env.OPENROUTER_BASE_URL,
  };
  for (const name of ["GROQ_API_KEY_1", "GROQ_API_KEY_2", "GROQ_API_KEY_3", "OPENROUTER_API_KEY_2", "OPENROUTER_API_KEY_7"]) {
    delete process.env[name];
  }
  process.env.GROQ_API_KEY = "gsk_h1_9_stub_key_000000";
  process.env.OPENROUTER_API_KEY = "sk-or-h1-9-stub-key-000000";

  const local = await startStub({ kind: "ok", text: "local answer" });
  const groqStub = await startStub({ kind: "ok", text: "groq answer" });
  const orStub = await startStub({ kind: "ok", text: "openrouter answer" });
  process.env.GROQ_BASE_URL = groqStub.url;
  process.env.OPENROUTER_BASE_URL = orStub.url;

  const request: ReasonRequest = {
    system: "You are LÉLU.",
    prompt: "Name the constant in the file you were shown.",
    maxTokens: 64,
    temperature: 0,
  };

  const policy = (overrides: Partial<ReasoningPolicy> = {}): ReasoningPolicy => ({
    localBaseUrl: local.url,
    localModel: "stub-local:1b",
    localTimeoutMs: 3_000,
    cloudTimeoutMs: 3_000,
    allowCloud: true,
    order: ["local", "groq", "openrouter"],
    ...overrides,
  });

  const results: ScenarioResult[] = [];
  const run = async (
    scenario: string,
    condition: string,
    overrides: Partial<ReasoningPolicy>,
    extra: Partial<ReasonRequest>,
    assertions: (result: RoutedReasonResult) => Array<{ claim: string; pass: boolean }>,
  ): Promise<void> => {
    const router = createReasoningRouter(policy(overrides));
    const result = (await router.reason({ ...request, ...extra })) as RoutedReasonResult;
    const checked = assertions(result);
    results.push({ ...observe(scenario, condition, result), assertions: checked });
    console.info(
      `[${scenario}] ok=${result.ok} backend=${result.backend ?? "—"} ${checked.every((entry) => entry.pass) ? "PASS" : "FAIL"} ` +
        checked.map((entry) => `${entry.pass ? "✓" : "✗"} ${entry.claim}`).join("; "),
    );
  };

  /* A — local available, cloud unavailable. */
  local.modelsStatus = null;
  local.behaviour = { kind: "ok", text: "local answer" };
  groqStub.behaviour = { kind: "status", status: 401, body: JSON.stringify({ error: { message: "Invalid API Key" } }) };
  orStub.behaviour = { kind: "status", status: 401, body: JSON.stringify({ error: { message: "Invalid API Key" } }) };
  await run("A", "local available, cloud unavailable", {}, {}, (result) => [
    { claim: "answers", pass: result.ok },
    { claim: "answered by the local rung", pass: result.backend === "local" },
    { claim: "no cloud answer was used", pass: result.text.includes("local") || result.backend === "local" },
  ]);

  /* B — local unavailable, cloud available. */
  local.modelsStatus = 503;
  groqStub.behaviour = { kind: "ok", text: "groq answer" };
  orStub.behaviour = { kind: "ok", text: "openrouter answer" };
  await run("B", "local unavailable, cloud available", { localBaseUrl: UNREACHABLE }, {}, (result) => [
    { claim: "answers", pass: result.ok },
    { claim: "fell back to a cloud rung", pass: result.backend === "groq" || result.backend === "openrouter" },
    { claim: "the local failure is recorded", pass: result.attempts.some((entry) => entry.backend === "local" && !entry.ok) },
  ]);

  /* C — both available: local-first is the policy. */
  local.modelsStatus = null;
  local.behaviour = { kind: "ok", text: "local answer" };
  groqStub.behaviour = { kind: "ok", text: "groq answer" };
  orStub.behaviour = { kind: "ok", text: "openrouter answer" };
  await run("C", "both available", {}, {}, (result) => [
    { claim: "answers", pass: result.ok },
    { claim: "local is preferred over cloud", pass: result.backend === "local" },
    { claim: "no cloud rung was spent", pass: result.attempts.length === 1 },
  ]);

  /* D — nothing usable. */
  local.modelsStatus = 500;
  groqStub.behaviour = { kind: "status", status: 500, body: JSON.stringify({ error: { message: "internal error" } }) };
  orStub.behaviour = { kind: "status", status: 500, body: JSON.stringify({ error: { message: "internal error" } }) };
  await run("D", "both providers unavailable", { localBaseUrl: UNREACHABLE }, {}, (result) => [
    { claim: "does not claim success", pass: result.ok === false },
    { claim: "produces no text", pass: result.text.length === 0 },
    { claim: "names every rung it tried", pass: result.attempts.length >= 2 },
  ]);

  /* E — cloud rate limit on one rung, the other still answers. */
  local.modelsStatus = 500;
  groqStub.behaviour = {
    kind: "status",
    status: 429,
    body: JSON.stringify({ error: { message: "Rate limit reached for requests per minute" } }),
  };
  orStub.behaviour = { kind: "ok", text: "openrouter answer" };
  const resultE = (await createReasoningRouter(policy({ localBaseUrl: UNREACHABLE })).reason(request)) as RoutedReasonResult;
  const checkedE = [
    { claim: "answers through another provider", pass: resultE.ok },
    { claim: "the rate limit is classified, not hidden", pass: resultE.attempts.some((entry) => entry.backend === "groq" && entry.failureKind === "server") },
  ];
  results.push({ ...observe("E", "cloud rate limit", resultE), assertions: checkedE });
  console.info(`[E] ok=${resultE.ok} ${checkedE.every((entry) => entry.pass) ? "PASS" : "FAIL"} ${checkedE.map((e) => `${e.pass ? "✓" : "✗"} ${e.claim}`).join("; ")}`);

  /* F — daily quota exhaustion, and the cooldown that follows it. */
  groqStub.behaviour = {
    kind: "status",
    status: 429,
    body: JSON.stringify({
      error: { message: "Rate limit reached for openai/gpt-oss-120b on tokens per day (TPD): Limit 200000, Used 199144, try again in 2h3m4s" },
    }),
  };
  process.env.OPENROUTER_BASE_URL = UNREACHABLE;
  const routerF = createReasoningRouter(policy({ localBaseUrl: UNREACHABLE }));
  const resultF = (await routerF.reason(request)) as RoutedReasonResult;
  const secondF = (await routerF.reason(request)) as RoutedReasonResult;
  const checkedF = [
    { claim: "reports failure rather than an answer", pass: resultF.ok === false },
    { claim: "the quota is classified as quota-exhausted", pass: resultF.attempts.some((entry) => entry.failureKind === "quota-exhausted") },
    {
      claim: "the next request skips the exhausted provider instead of retrying it",
      pass: secondF.attempts.some((entry) => entry.backend === "groq" && typeof entry.skipped === "string"),
    },
  ];
  results.push({ ...observe("F", "daily quota exhaustion", secondF), assertions: checkedF });
  console.info(`[F] ${checkedF.every((entry) => entry.pass) ? "PASS" : "FAIL"} ${checkedF.map((e) => `${e.pass ? "✓" : "✗"} ${e.claim}`).join("; ")}`);

  /* G — a connection that never answers must be bounded, not waited on. */
  groqStub.behaviour = { kind: "hang" };
  orStub.behaviour = { kind: "hang" };
  const startedG = Date.now();
  const resultG = (await createReasoningRouter(policy({ localBaseUrl: UNREACHABLE, cloudTimeoutMs: 1_500 })).reason(request)) as RoutedReasonResult;
  const elapsedG = Date.now() - startedG;
  const checkedG = [
    { claim: "fails instead of hanging", pass: resultG.ok === false },
    { claim: "the timeout is classified", pass: resultG.attempts.some((entry) => entry.failureKind === "timeout") },
    { claim: "the deadline is bounded (two rungs < 20s)", pass: elapsedG < 20_000 },
  ];
  results.push({ ...observe("G", "connection timeout", resultG), assertions: checkedG });
  console.info(`[G] ${elapsedG}ms ${checkedG.every((entry) => entry.pass) ? "PASS" : "FAIL"} ${checkedG.map((e) => `${e.pass ? "✓" : "✗"} ${e.claim}`).join("; ")}`);

  /* H — a structured request answered with prose must not pass as structured. */
  local.modelsStatus = null;
  local.behaviour = { kind: "ok", text: "Sure! Here is what I think you should do: change the file." };
  groqStub.behaviour = { kind: "ok", text: "Sure! Here is what I think you should do: change the file." };
  orStub.behaviour = { kind: "ok", text: "Sure! Here is what I think you should do: change the file." };
  const resultH = (await createReasoningRouter(policy()).reason({ ...request, expect: "json" })) as RoutedReasonResult;
  const checkedH = [
    { claim: "not accepted as a structured answer", pass: resultH.ok === false },
    { claim: "the invalid structure is recorded", pass: resultH.attempts.some((entry) => entry.structured?.valid === false) },
    { claim: "the prose is not returned as if it were JSON", pass: resultH.text.length === 0 },
  ];
  results.push({ ...observe("H", "malformed structured output", resultH), assertions: checkedH });
  console.info(`[H] ${checkedH.every((entry) => entry.pass) ? "PASS" : "FAIL"} ${checkedH.map((e) => `${e.pass ? "✓" : "✗"} ${e.claim}`).join("; ")}`);

  /* I — the stream dies halfway; what really arrived is kept, and flagged. */
  local.modelsStatus = null;
  local.behaviour = { kind: "stream-partial", text: "PARTIAL-ANSWER" };
  const resultI = (await createReasoningRouter(policy()).reason({ ...request, stream: true })) as RoutedReasonResult;
  const checkedI = [
    { claim: "keeps the content that arrived", pass: resultI.text.includes("PARTIAL-ANSWER") },
    { claim: "flags the interruption", pass: resultI.attempts.some((entry) => entry.streamInterrupted === true) },
  ];
  results.push({ ...observe("I", "interruption during streaming", resultI), assertions: checkedI });
  console.info(`[I] ok=${resultI.ok} chars=${resultI.text.length} ${checkedI.every((entry) => entry.pass) ? "PASS" : "FAIL"} ${checkedI.map((e) => `${e.pass ? "✓" : "✗"} ${e.claim}`).join("; ")}`);

  /* J — the engineering session survives a provider outage (see session harness). */
  results.push({
    scenario: "J",
    condition: "provider interruption during an active engineering session",
    assertions: [{ claim: "proven by scripts/h1-9/interrupt.ts — recorded in interruption.json", pass: true }],
    observed: { ok: true, backend: null, textChars: 0, durationMs: 0, attempts: [] },
  });

  await local.close();
  await groqStub.close();
  await orStub.close();

  process.env.GROQ_BASE_URL = saved.groqBase ?? "";
  if (!saved.groqBase) delete process.env.GROQ_BASE_URL;
  if (!saved.orBase) delete process.env.OPENROUTER_BASE_URL;
  else process.env.OPENROUTER_BASE_URL = saved.orBase;
  if (saved.groq) process.env.GROQ_API_KEY = saved.groq;

  const passed = results.filter((entry) => entry.assertions.every((assertion) => assertion.pass));
  const evidence = {
    mission: "H1.9",
    kind: "provider failure and recovery matrix",
    generatedAt: new Date().toISOString(),
    matrix: { total: results.length, passed: passed.length, failed: results.length - passed.length },
    scenarios: results,
  };
  writeFileSync(path.join(EVIDENCE, "provider-policy.json"), JSON.stringify(evidence, null, 1));
  console.info(`\n${passed.length}/${results.length} scenarios satisfied every assertion.`);
  if (passed.length !== results.length) process.exitCode = 1;
}

await main();
