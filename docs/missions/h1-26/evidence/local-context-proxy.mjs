/**
 * H1.26 — Freebuff infrastructure note (NOT part of LÉLU's code).
 *
 * The local runner on this VM (Ollama, shared) serves an OpenAI-compatible
 * /v1/chat/completions that ignores `num_ctx` and silently truncates prompts
 * to its 8192-token default. LÉLU's local rung asks for up to 8000 output
 * tokens, so her real prompts were cut to ~4000 tokens and the run failed.
 *
 * This is a transparent adapter: same OpenAI shape in, Ollama's NATIVE
 * /api/chat out, with `options.num_ctx = 32768` so the whole file fits.
 * It changes nothing inside her repository.
 */
import http from "node:http";

const UPSTREAM = process.env.OLLAMA_UPSTREAM ?? "http://127.0.0.1:11434";
const NUM_CTX = Number(process.env.OLLAMA_PROXY_NUM_CTX ?? 32768);
const PORT = Number(process.env.OLLAMA_PROXY_PORT ?? 11435);

function json(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(text) });
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 8 * 1024 * 1024) {
        reject(new Error("request too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
    if (req.method === "GET" && url.pathname.replace(/\/+$/, "") === "/v1/models") {
      const upstream = await fetch(`${UPSTREAM}/api/tags`, { signal: AbortSignal.timeout(15_000) });
      const tags = await upstream.json();
      const data = (tags.models ?? []).map((entry) => ({
        id: entry.name,
        object: "model",
        created: Math.floor(Date.now() / 1000),
        owned_by: "local",
      }));
      json(res, 200, { object: "list", data });
      return;
    }

    if (req.method === "POST" && url.pathname.replace(/\/+$/, "") === "/v1/chat/completions") {
      const raw = await readBody(req);
      const request = JSON.parse(raw);
      const messages = Array.isArray(request.messages) ? request.messages : [];
      const upstream = await fetch(`${UPSTREAM}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: request.model,
          messages: messages.map((message) => ({ role: message.role, content: message.content })),
          stream: false,
          options: {
            num_ctx: NUM_CTX,
            temperature: typeof request.temperature === "number" ? request.temperature : 0,
            num_predict: typeof request.max_tokens === "number" ? request.max_tokens : 1200,
          },
        }),
        signal: AbortSignal.timeout(Number(process.env.OLLAMA_PROXY_TIMEOUT_MS ?? 590_000)),
      });
      const text = await upstream.text();
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        json(res, 502, { error: { message: `local runner replied with a non-JSON body: ${text.slice(0, 200)}` } });
        return;
      }
      if (!upstream.ok || body.error) {
        json(res, upstream.status === 200 ? 502 : upstream.status, { error: { message: String(body.error ?? text).slice(0, 400) } });
        return;
      }
      const content = body.message?.content ?? "";
      const doneReason = body.done_reason === "length" ? "length" : "stop";
      json(res, 200, {
        id: `chatcmpl-local-${Date.now()}`,
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model: body.model ?? request.model,
        choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: doneReason }],
        usage: {
          prompt_tokens: body.prompt_eval_count ?? 0,
          completion_tokens: body.eval_count ?? 0,
          total_tokens: (body.prompt_eval_count ?? 0) + (body.eval_count ?? 0),
        },
      });
      return;
    }

    json(res, 404, { error: { message: `no route for ${req.method} ${url.pathname}` } });
  } catch (error) {
    json(res, 500, { error: { message: String(error instanceof Error ? error.message : error).slice(0, 300) } });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  process.stdout.write(`[h1.26 proxy] listening on 127.0.0.1:${PORT} -> ${UPSTREAM} (num_ctx=${NUM_CTX})\n`);
});
