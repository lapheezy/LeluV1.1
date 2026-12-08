/** H1.26 — which free rung answers a REAL file-sized prompt inside her cloud deadline? */
import { readFileSync } from "node:fs";
import { loadEnvFilesIntoProcess } from "../plugins/loadEnvFiles.ts";

loadEnvFilesIntoProcess(["OPENROUTER_API_KEY", "OPENROUTER_API_KEY_2", "OPENROUTER_API_KEY_7"]);
const key = process.env.OPENROUTER_API_KEY_2 ?? process.env.OPENROUTER_API_KEY_7 ?? process.env.OPENROUTER_API_KEY!;
const source = readFileSync("src/app/scene/genesis/chat/thread/ThreadStage.tsx", "utf8");

const prompt = [
  "OBJECTIVE",
  "Stop direct window.localStorage usage in this file; use the owning store's own read/write while keeping the stored keys identical.",
  "FILE src/app/scene/genesis/chat/thread/ThreadStage.tsx:",
  source,
  "Name, in at most six lines, every place the file writes storage directly and the layer that should own it.",
].join("\n");

for (const model of ["particle-ai/particle-1:free", "google/gemma-4-31b-it:free", "liquid/lfm-3-1.7b:free"]) {
  const started = Date.now();
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model,
        max_tokens: 1200,
        temperature: 0,
        stream: false,
        messages: [
          { role: "system", content: "You are LÉLU, an engineering agent. Reply with short, concrete prose." },
          { role: "user", content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(85_000),
    });
    const raw = await res.text();
    const body = JSON.parse(raw) as {
      choices?: Array<{ message?: { content?: unknown; reasoning?: unknown; reasoning_details?: unknown }; finish_reason?: string }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
      error?: { message?: string };
    };
    const message = body.choices?.[0]?.message;
    console.log(JSON.stringify({
      model,
      status: res.status,
      ms: Date.now() - started,
      promptTokens: body.usage?.prompt_tokens,
      completionTokens: body.usage?.completion_tokens,
      finish: body.choices?.[0]?.finish_reason,
      contentLen: typeof message?.content === "string" ? message.content.length : null,
      reasoningLen: typeof message?.reasoning === "string" ? message.reasoning.length : null,
      hasReasoningDetails: Array.isArray(message?.reasoning_details),
      error: body.error?.message?.slice(0, 90),
      head: typeof message?.content === "string" ? message.content.slice(0, 160).replace(/\s+/g, " ") : null,
    }));
  } catch (error) {
    console.log(JSON.stringify({ model, ms: Date.now() - started, error: String(error).slice(0, 100) }));
  }
}
