import { readFileSync } from "node:fs";
const source = readFileSync("src/app/scene/genesis/chat/thread/ThreadStage.tsx", "utf8");
const started = Date.now();
const res = await fetch("http://127.0.0.1:11435/v1/chat/completions", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    model: "qwen2.5-coder:3b",
    stream: false,
    max_tokens: 16,
    temperature: 0,
    options: { num_ctx: 32768 },
    messages: [{ role: "user", content: `OBJECTIVE: stop direct localStorage writes.\nFILE:\n${source}\nName the first direct storage write.` }],
  }),
  signal: AbortSignal.timeout(400_000),
});
const body = (await res.json()) as { usage?: { prompt_tokens?: number; completion_tokens?: number }; choices?: Array<{ message?: { content?: string } }> };
console.log(JSON.stringify({ ms: Date.now() - started, usage: body.usage, content: body.choices?.[0]?.message?.content?.slice(0, 80) }));
