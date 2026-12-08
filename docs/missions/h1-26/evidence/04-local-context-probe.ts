/** H1.26 — can the installed local runner serve her real prompt at a larger context? */
import { readFileSync } from "node:fs";

const source = readFileSync("src/app/scene/genesis/chat/thread/ThreadStage.tsx", "utf8");
const started = Date.now();

const res = await fetch("http://127.0.0.1:11434/api/chat", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    model: "qwen2.5-coder:3b",
    stream: false,
    options: { num_ctx: 32768, temperature: 0, num_predict: 64 },
    messages: [
      { role: "system", content: "You are LÉLU, an engineering agent. Reply with short, concrete prose." },
      {
        role: "user",
        content: `OBJECTIVE: stop direct window.localStorage usage in this file.\nFILE:\n${source}\nName the first direct storage write you see.`,
      },
    ],
  }),
  signal: AbortSignal.timeout(400_000),
});

const body = (await res.json()) as {
  message?: { content?: string };
  prompt_eval_count?: number;
  eval_count?: number;
  done_reason?: string;
  error?: string;
};
console.log(
  JSON.stringify({
    status: res.status,
    ms: Date.now() - started,
    promptEval: body.prompt_eval_count,
    eval: body.eval_count,
    done: body.done_reason,
    error: body.error,
    content: body.message?.content?.slice(0, 140).replace(/\s+/g, " "),
  }),
);
