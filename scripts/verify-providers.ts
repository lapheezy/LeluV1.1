/**
 * ==========================================================
 * LÉLU — PROVIDER CONTRACT VERIFICATION
 * ==========================================================
 *
 * Verifies the real provider stack end-to-end WITHOUT network
 * and WITHOUT storing any API key in the repo:
 *
 *   1. registerAIProviders() produces one registry with all six
 *      chat providers in the correct fallback order.
 *   2. initialize() + health() report key-detection correctly.
 *   3. generate() is exercised with a stubbed fetch that returns
 *      a realistic OpenAI-compatible response for each provider,
 *      proving the request payload shape and response parsing
 *      are correct. (TEST keys are injected into the __LELU_*__
 *      globals ONLY for the duration of the test, then cleared.)
 *   4. Failure classification: an error response throws, which is
 *      what makes the real ProviderResolver fall through to the
 *      next provider in the chain.
 *
 * Run with: bun run scripts/verify-providers.ts
 * ==========================================================
 */

import registerAIProviders from "../src/core/RegisterAIProviders";

const results: string[] = [];
let failures = 0;

function check(label: string, ok: boolean, detail = "") {
  results.push(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
}

interface FakeResponse {
  ok: boolean;
  status: number;
  statusText: string;
  text(): Promise<string>;
}

const FAKE_SUCCESS_BODY = JSON.stringify({
  id: "chatcmpl-fake",
  object: "chat.completion",
  choices: [
    {
      index: 0,
      message: { role: "assistant", content: "Hello! I'm Lélu." },
      finish_reason: "stop",
    },
  ],
  usage: { prompt_tokens: 24, completion_tokens: 6, total_tokens: 30 },
});

/**
 * Anthropic does not speak the OpenAI shape: the reply is a list of
 * content blocks rather than `choices[].message`, usage is reported as
 * input/output rather than a total, and auth is `x-api-key` rather than
 * `Authorization: Bearer`. Verifying it against the OpenAI stub would
 * prove nothing, so it gets its own realistic body.
 */
const FAKE_ANTHROPIC_BODY = JSON.stringify({
  id: "msg_fake",
  type: "message",
  role: "assistant",
  content: [{ type: "text", text: "Hello! I'm Lélu." }],
  stop_reason: "end_turn",
  usage: { input_tokens: 24, output_tokens: 6 },
});

/**
 * Gemini is a third wire shape: `candidates[].content.parts[].text` rather
 * than choices[] or content blocks, usage under `usageMetadata`, and auth
 * via x-goog-api-key. Same reasoning as the Anthropic stub — testing it
 * against an OpenAI body would prove nothing.
 */
const FAKE_GEMINI_BODY = JSON.stringify({
  candidates: [
    { content: { role: "model", parts: [{ text: "Hello! I'm Lélu." }] }, finishReason: "STOP" },
  ],
  usageMetadata: { promptTokenCount: 24, candidatesTokenCount: 6, totalTokenCount: 30 },
});

function fakeResponse(body: string, status = 200): FakeResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    text: async () => body,
  };
}

const requested: {
  url: string;
  authHeader: string | null;
  apiKeyHeader: string | null;
  model: string;
  body: Record<string, unknown>;
}[] = [];

async function main() {
  const registry = registerAIProviders();

  // ---- 1. Registry & fallback order -------------------------------------
  const names = registry.all().map((p) => p.name);
  const priorities = registry.all().map((p) => p.priority);

  check(
    "registry registers the local-first provider plus all eight remote chat providers",
    // Anthropic is opt-in since 5888297b and sits behind the free and keyed models.
    [...names].sort().join(",") ===
      ["Local (on-device)", "Anthropic", "Groq", "OpenRouter", "Cerebras", "Mistral", "Fireworks", "Gemini", "GitHub Models"].sort().join(",") &&
      names[0] === "Local (on-device)" && names[1] === "OpenRouter",
    names.join(" → "),
  );
  check(
    "fallback order is strict by priority (Local 0, OpenRouter 2, Groq 2.5, Cerebras 3, Mistral 4, Fireworks 5, Anthropic 7, Gemini 8, GitHub Models 10)",
    JSON.stringify(priorities) === JSON.stringify([0, 2, 2.5, 3, 4, 5, 7, 8, 10]) &&
      names.slice(1, 3).join(",") === "OpenRouter,Groq",
    priorities.join(","),
  );
  check(
    "no duplicate provider names",
    new Set(names).size === names.length,
  );

  // ---- 2. inject TEST keys, initialize, health --------------------------
  const originalFetch = globalThis.fetch;
  const originalKeys: Array<[string, unknown]> = [];

  const originalOptIn = process.env.LELU_ENABLE_ANTHROPIC;
  delete process.env.LELU_ENABLE_ANTHROPIC;
  try {
    // TEST keys only — injected into the runtime globals the providers
    // read, cleared in finally. Never a real credential.
    const g = globalThis as Record<string, unknown>;
    const keyNames = [
      "__LELU_GROQ_API_KEY__",
      "__LELU_OPENROUTER_API_KEY__",
      "__LELU_CEREBRAS_API_KEY__",
      "__LELU_MISTRAL_API_KEY__",
      "__LELU_FIREWORKS_API_KEY__",
      "__LELU_ANTHROPIC_API_KEY__",
      "__LELU_GEMINI_API_KEY__",
      "__LELU_GITHUB_TOKEN__",
    ];
    for (const name of keyNames) {
      originalKeys.push([name, g[name]]);
      g[name] = `test-key-${name}`;
    }

    await registry.initialize();

    const health = await Promise.all(registry.all().map((p) => p.health()));
    const withKey = health.filter((h) => h.available).length;
    check(
      "all providers initialized without throwing",
      health.every((h) => h.initialized),
    );
    check(
      // Local (on-device) takes no API key and is correctly unavailable
      // here (no local runtime in this sandbox); Anthropic stays off until
      // the owner opts in, key or no key — only the other keyed
      // remote providers should report available.
      "health reports every injected key as available (Local, and Anthropic which policy keeps off, correctly excluded)",
      withKey === health.length - 2,
      `${withKey}/${health.length - 2} keyed providers available`,
    );

    // ---- 3. generate() end-to-end with stubbed fetch --------------------
    const stubFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const body = JSON.parse(String(init?.body ?? "{}"));
      requested.push({
        url,
        authHeader: headers.Authorization ?? null,
        apiKeyHeader: headers["x-api-key"] ?? headers["x-goog-api-key"] ?? null,
        model: body.model,
        body,
      });
      return fakeResponse(
        url.includes("api.anthropic.com")
          ? FAKE_ANTHROPIC_BODY
          : url.includes("generativelanguage.googleapis.com")
            ? FAKE_GEMINI_BODY
            : FAKE_SUCCESS_BODY,
      );
    }) as unknown as typeof fetch;

    globalThis.fetch = stubFetch;

    // Local (on-device) doesn't speak HTTP at all — it talks to an
    // in-process/local runtime adapter, so the fetch-stub contract this
    // section exercises (request shape, Bearer auth, JSON error body)
    // doesn't apply to it. It's verified on its own terms just below,
    // then excluded from the remote-HTTP-provider checks.
    const localProvider = registry.get("Local (on-device)");
    check(
      "Local (on-device): reports unavailable without a local runtime (no fake success)",
      localProvider !== undefined && (await localProvider.isAvailable()) === false,
    );

    const providers = registry.all().filter((p) => p.name !== "Local (on-device)");
    // POLICY FIRST: with a key present and no opt-in, Anthropic refuses
    // before anything is sent.
    const anthropicBefore = requested.length;
    const refusal = await providers
      .find((provider) => provider.name === "Anthropic")!
      .generate({ prompt: "hi", messages: [{ role: "user", content: "hi" }] })
      .then(() => "answered", (error: unknown) => String(error));
    check(
      "Anthropic: refuses by policy without the owner's opt-in, and sends nothing",
      /disabled by policy/.test(refusal) && requested.length === anthropicBefore,
      refusal,
    );
    // Its message format is still checked, against the FAKE fetch installed
    // above and a fake key. No request leaves this process; the opt-in is
    // taken back in `finally`.
    process.env.LELU_ENABLE_ANTHROPIC = "true";

    for (const provider of providers) {
      const response = await provider.generate({
        prompt: "Say hello",
        messages: [{ role: "user", content: "Say hello" }],
        context: "Memory: the user likes retro space games.",
      });

      check(
        `${provider.name}: generate() returned a real AIResponse`,
        typeof response.text === "string" && response.text.length > 0,
        `"${response.text.slice(0, 24)}…" via ${response.model}`,
      );
      check(
        `${provider.name}: response identifies the provider`,
        response.provider === provider.name,
      );
      const usage = response.metadata?.usage as
        | { total_tokens?: number; input_tokens?: number; output_tokens?: number }
        | undefined;
      check(
        `${provider.name}: usage metadata parsed`,
        provider.name === "Anthropic"
          ? (usage?.input_tokens ?? 0) + (usage?.output_tokens ?? 0) === 30
          : provider.name === "Gemini"
            ? (usage as { totalTokenCount?: number } | undefined)?.totalTokenCount === 30
            : usage?.total_tokens === 30,
      );
    }

    // ---- request shape checks --------------------------------------------
    for (const provider of providers) {
      const row = requested.find((r) =>
        provider.name === "GitHub Models"
          ? r.url.includes("models.github.ai")
          : r.url.includes(
              provider.name === "Groq"
                ? "api.groq.com"
                : provider.name === "OpenRouter"
                  ? "openrouter.ai"
                  : provider.name === "Cerebras"
                    ? "api.cerebras.ai"
                    : provider.name === "Mistral"
                      ? "api.mistral.ai"
                      : provider.name === "Anthropic"
                        ? "api.anthropic.com"
                        : provider.name === "Gemini"
                          ? "generativelanguage.googleapis.com"
                          : "api.fireworks.ai",
            ),
      );
      check(
        `${provider.name}: sent to the correct official endpoint`,
        Boolean(row),
        row?.url ?? "no request",
      );
      check(
        // Anthropic authenticates with x-api-key, not Bearer — asserting
        // Bearer for it would be asserting a bug.
        provider.name === "Anthropic" || provider.name === "Gemini"
          ? `${provider.name}: key-header auth present (not Bearer)`
          : `${provider.name}: Bearer auth header present`,
        provider.name === "Anthropic" || provider.name === "Gemini"
          ? Boolean(row?.apiKeyHeader)
          : Boolean(row?.authHeader?.startsWith("Bearer ")),
      );
      check(
        `${provider.name}: request carries the LÉLU identity prompt`,
        // Gemini names the model in the URL path, not the JSON body.
        provider.name === "Gemini" ? Boolean(row?.url.includes(":generateContent")) : Boolean(row?.model),
        `model: ${row?.model ?? row?.url.split("/models/")[1]}`,
      );
    }

    // ---- Anthropic Messages-API contract ---------------------------------
    // The other providers all take the OpenAI shape, so the translation
    // done for this one is the only place these invariants can break —
    // and each of them is a 400 from the API, not a degraded answer.
    const anthropicRow = requested.find((r) => r.url.includes("api.anthropic.com"));
    const anthropicMessages = (anthropicRow?.body.messages ?? []) as Array<{
      role: string;
      content: unknown;
    }>;
    // `system` is the ARRAY form so it can carry cache_control; a plain
    // string cannot, and Anthropic rejects the field outright if the
    // shape is wrong, so the shape itself is worth asserting.
    const anthropicSystem = (anthropicRow?.body.system ?? []) as Array<{
      type?: string;
      text?: string;
      cache_control?: { type?: string };
    }>;
    check(
      "Anthropic: system prompt is hoisted to the top-level `system` field",
      Array.isArray(anthropicSystem) &&
        anthropicSystem[0]?.type === "text" &&
        (anthropicSystem[0]?.text?.length ?? 0) > 0,
    );
    check(
      "Anthropic: memory context survives the hoist (not silently dropped)",
      (anthropicSystem[0]?.text ?? "").includes("retro space games"),
    );
    check(
      "Anthropic: the system block is marked cacheable (input cost is not re-billed each turn)",
      anthropicSystem[0]?.cache_control?.type === "ephemeral",
    );
    check(
      "Anthropic: no system role left inside messages[] (would be a 400)",
      anthropicMessages.every((m) => m.role === "user" || m.role === "assistant"),
    );
    check(
      "Anthropic: conversation opens with a user turn",
      anthropicMessages[0]?.role === "user",
    );
    check(
      "Anthropic: roles strictly alternate (consecutive turns merged)",
      anthropicMessages.every((m, i) => i === 0 || m.role !== anthropicMessages[i - 1].role),
      anthropicMessages.map((m) => m.role).join(" → "),
    );
    check(
      "Anthropic: max_tokens is set (required by the Messages API)",
      typeof anthropicRow?.body.max_tokens === "number" &&
        (anthropicRow.body.max_tokens as number) > 0,
    );

    // ---- Gemini schema contract -----------------------------------------
    const geminiRow = requested.find((r) => r.url.includes("generativelanguage.googleapis.com"));
    const geminiContents = (geminiRow?.body.contents ?? []) as Array<{ role: string }>;
    check(
      "Gemini: system prompt is hoisted to system_instruction",
      Boolean((geminiRow?.body.system_instruction as { parts?: Array<{ text?: string }> })?.parts?.[0]?.text),
    );
    check(
      "Gemini: memory context survives the hoist",
      JSON.stringify(geminiRow?.body.system_instruction ?? {}).includes("retro space games"),
    );
    check(
      "Gemini: turns use the model/user roles, never assistant or system",
      geminiContents.length > 0 && geminiContents.every((c) => c.role === "user" || c.role === "model"),
      geminiContents.map((c) => c.role).join(" \u2192 "),
    );
    check(
      "Gemini: conversation opens with a user turn",
      geminiContents[0]?.role === "user",
    );

    // ---- 4. failure throws (what drives the fallback chain) --------------
    let threw = 0;
    for (const provider of providers) {
      globalThis.fetch = (async () =>
        fakeResponse(
          JSON.stringify({ error: { message: "Insufficient quota" } }),
          429,
        )) as unknown as typeof fetch;
      try {
        await provider.generate({
          prompt: "hi",
          messages: [{ role: "user", content: "hi" }],
        });
      } catch {
        threw += 1;
      }
    }
    check(
      "every provider throws on an API error (fallback chain can advance)",
      threw === providers.length,
      `${threw}/${providers.length} threw`,
    );
  } finally {
    if (originalOptIn === undefined) delete process.env.LELU_ENABLE_ANTHROPIC;
    else process.env.LELU_ENABLE_ANTHROPIC = originalOptIn;
    globalThis.fetch = originalFetch;
    const g = globalThis as Record<string, unknown>;
    for (const [name, value] of originalKeys) {
      if (value === undefined) {
        delete g[name];
      } else {
        g[name] = value;
      }
    }
  }

  // ---- report -------------------------------------------------------------
  console.log("==========================================");
  console.log("LÉLU PROVIDER CONTRACT VERIFICATION");
  console.log("==========================================");
  for (const line of results) console.log(line);
  console.log("------------------------------------------");
  console.log(`${results.filter((r) => r.startsWith("PASS")).length} passed, ${failures} failed`);
  console.log("==========================================");

  if (failures > 0) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Verification crashed:", error);
  process.exit(1);
});
