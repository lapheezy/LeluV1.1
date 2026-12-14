/**
 * ==========================================================
 * LÉLU — BUNDLED MODEL RUNTIME (a model that is IN this process)
 *
 * Why this file exists
 *
 * `LocalLLMAdapter.ts` and the `local` rung of `ReasoningRouter.ts` are HTTP
 * clients. They are honest about it, but they only work when something else is
 * already serving a model on this machine (Ollama, llama.cpp server, LM Studio,
 * vLLM). H1.33 item 1 asks for the zero-credential path to hold when NO server
 * runs: the repository should be able to load weights itself, on the CPU, with
 * free open weights and no key.
 *
 * What it is
 *
 * A loader for ONE quantised GGUF file, driven by the library `node-llama-cpp`
 * (llama.cpp, MIT), behind the SAME contract the cloud rungs use: `ReasonFn`.
 * Nothing above this file knows the difference between it and a provider.
 *
 * Honesty rules
 *
 *   • No download at call time. If the model file is absent the caller gets
 *     `ok:false` with the path it looked in — not a fabricated answer and not
 *     a silent 1 GB fetch.
 *   • A load failure is reported with the library's own message.
 *   • Token counts come from the model's own tokeniser and are labelled as
 *     such, because there is no server here to report usage.
 *   • A prompt that does not fit the context window is TRUNCATED AND FLAGGED
 *     (`promptTruncated`), never silently shortened.
 *
 * Where the weights live
 *
 * `.lelu-runtime/models/` by default: a cache directory under the working
 * tree that can be deleted at any time without touching source, tests or
 * evidence. `LELU_LOCAL_MODEL_PATH` overrides it.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import type { ReasonFn, ReasonRequest, ReasonResult } from "../../engineering/InternalEngineeringReasoner.ts";

/** The file this runtime loads by default. Recorded with its size and hash. */
export const DEFAULT_BUNDLED_MODEL = {
  fileName: "qwen2.5-coder-1.5b-instruct-q4_k_m.gguf",
  /** Where the weights came from. Free, openly licensed, no key, no account. */
  source:
    "https://huggingface.co/bartowski/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/main/Qwen2.5-Coder-1.5B-Instruct-Q4_K_M.gguf",
  licence: "Apache-2.0 (Qwen2.5-Coder) — GGUF conversion by bartowski",
} as const;

export const DEFAULT_CACHE_DIR = path.join(".lelu-runtime", "models");

export interface BundledRuntimeOptions {
  /** Absolute or cwd-relative path to a .gguf file. Defaults to the cache path. */
  modelPath?: string;
  /** Directory the default model is looked for in. */
  cacheDir?: string;
  /** Context window. 16 384 fits the engineering prompts this repo sends. */
  contextSize?: number;
  /** CPU threads. llama.cpp wants physical cores; `os.cpus()` is the honest count here. */
  threads?: number;
  maxTokensDefault?: number;
  /** GPU is opt-in; the CPU path is what this mission proves. */
  gpu?: boolean | "auto";
}

export interface BundledRuntimeStatus {
  available: boolean;
  runtime: "node-llama-cpp";
  modelPath: string;
  modelName: string;
  sizeBytes: number | null;
  sha256: string | null;
  contextSize: number;
  threads: number;
  loaded: boolean;
  loadMs: number | null;
  error?: string;
}

export interface BundledModelRuntime {
  reason: ReasonFn;
  status(): Promise<BundledRuntimeStatus>;
  dispose(): Promise<void>;
}

/** llama.cpp/llama.cpp-js: one shared model, one context per call. */
interface LoadedModel {
  llama: unknown;
  model: {
    tokenize(text: string, specialTokens?: boolean): number[];
    createContext(options: Record<string, unknown>): Promise<LoadedContext>;
    dispose?: () => Promise<void>;
  };
  loadMs: number;
}

interface LoadedContext {
  getSequence(): unknown;
  dispose(): Promise<void>;
}

function resolveModelPath(options: BundledRuntimeOptions): string {
  const explicit = options.modelPath ?? process.env.LELU_LOCAL_MODEL_PATH;
  if (explicit && explicit.trim().length > 0) return path.resolve(explicit.trim());
  const cache = path.resolve(options.cacheDir ?? DEFAULT_CACHE_DIR);
  return path.join(cache, DEFAULT_BUNDLED_MODEL.fileName);
}

function fileSize(file: string): number | null {
  try {
    return statSync(file).size;
  } catch {
    return null;
  }
}

function sha256OfFile(file: string): string | null {
  // A sidecar keeps a 986 MB hash from being recomputed on every run; the
  // sidecar is only trusted when its recorded size matches the file's.
  const sidecar = `${file}.sha256`;
  const size = fileSize(file);
  try {
    if (size !== null && existsSync(sidecar)) {
      const [hash, recorded] = readFileSync(sidecar, "utf8").trim().split(/\s+/);
      if (hash && Number(recorded) === size) return hash;
    }
  } catch {
    // fall through to a real hash
  }
  try {
    const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
    if (size !== null) {
      try {
        writeFileSync(sidecar, `${hash} ${size}\n`, "utf8");
      } catch {
        // the sidecar is an optimisation, not evidence
      }
    }
    return hash;
  } catch {
    return null;
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createBundledModelRuntime(options: BundledRuntimeOptions = {}): BundledModelRuntime {
  const modelPath = resolveModelPath(options);
  const contextSize = options.contextSize ?? 16_384;
  const threads = Math.max(1, options.threads ?? os.cpus().length);
  const maxTokensDefault = options.maxTokensDefault ?? 1_200;
  const modelName = path.basename(modelPath);

  let loaded: LoadedModel | null = null;
  let loading: Promise<LoadedModel> | null = null;
  let lastError: string | undefined;
  /** One generation at a time: one model, one KV cache, no interleaved prompts. */
  let queue: Promise<unknown> = Promise.resolve();

  const load = async (): Promise<LoadedModel> => {
    if (loaded) return loaded;
    if (loading) return loading;
    if (!existsSync(modelPath)) {
      throw new Error(
        `no bundled model file at ${modelPath}. Place a quantised GGUF there, or point ` +
          `LELU_LOCAL_MODEL_PATH at one. Expected default: ${DEFAULT_BUNDLED_MODEL.source}`,
      );
    }
    loading = (async () => {
      const started = Date.now();
      // Dynamic import on purpose: this module is imported by the reasoning
      // router, which is used by paths that must keep working when the native
      // library is not installed. A static import would make the whole router
      // fail to load on a machine with no local runtime.
      const { getLlama, LlamaChatSession } = (await import("node-llama-cpp")) as unknown as {
        getLlama: (options: Record<string, unknown>) => Promise<unknown>;
        LlamaChatSession: new (options: Record<string, unknown>) => {
          prompt(prompt: string, options: Record<string, unknown>): Promise<string>;
        };
      };
      const llama = await getLlama({ gpu: options.gpu ?? false });
      const model = (await (
        llama as { loadModel: (options: Record<string, unknown>) => Promise<LoadedModel["model"]> }
      ).loadModel({ modelPath })) as LoadedModel["model"];
      loaded = { llama, model, loadMs: Date.now() - started };
      void LlamaChatSession;
      return loaded;
    })();
    try {
      return await loading;
    } finally {
      loading = null;
    }
  };

  const generate = async (request: ReasonRequest): Promise<ReasonResult> => {
    const started = Date.now();
    const fail = (error: string): ReasonResult => {
      lastError = error;
      return {
        ok: false,
        text: "",
        provider: "Local (bundled)",
        model: modelName,
        durationMs: Date.now() - started,
        error,
        failureKind: "network",
      };
    };

    let model: LoadedModel;
    try {
      model = await load();
    } catch (error) {
      return fail(`the bundled local runtime could not load ${modelPath}: ${message(error)}`);
    }

    const maxTokens = Math.max(16, Math.min(request.maxTokens ?? maxTokensDefault, 8_192));
    let prompt = request.prompt;
    /* Reserve the reply and the chat template's own overhead. Measured on this
     * class of model: the template adds ~30 tokens for a long system message. */
    const budget = contextSize - maxTokens - 256;
    let promptTruncated = false;
    let promptTokens = model.model.tokenize(`${request.system}\n${prompt}`).length;
    if (promptTokens > budget) {
      // Keep the head (the task and its rules) and the tail (the file lines and
      // the reply format), drop the middle. Proportionally, then re-measure once.
      const ratio = budget / promptTokens;
      const keep = Math.max(256, Math.floor(prompt.length * ratio));
      const head = prompt.slice(0, Math.floor(keep * 0.4));
      const tail = prompt.slice(prompt.length - Math.floor(keep * 0.6));
      prompt = `${head}\n\n… [truncated to fit the ${contextSize}-token context window] …\n\n${tail}`;
      promptTruncated = true;
      promptTokens = model.model.tokenize(`${request.system}\n${prompt}`).length;
      if (promptTokens > budget) {
        return fail(
          `the prompt is ${promptTokens} tokens even after truncation, which does not fit a ` +
            `${contextSize}-token context with a ${maxTokens}-token reply reserved`,
        );
      }
    }

    const { LlamaChatSession } = (await import("node-llama-cpp")) as unknown as {
      LlamaChatSession: new (options: Record<string, unknown>) => {
        prompt(prompt: string, options: Record<string, unknown>): Promise<string>;
      };
    };

    /*
     * THE SHAPE IS ENFORCED WHILE THE REPLY IS DECODED.
     *
     * `llama.createGrammarForJsonSchema(schema)` builds a GBNF grammar from the
     * caller's JSON Schema, and `session.prompt(text, { grammar })` masks every
     * token that would leave the grammar. A file body is a schema string, so its
     * quotes and line breaks are escaped by the format rather than by the model
     * — which is exactly where H1.33 measured the 1.5B model breaking.
     */
    let grammar: unknown;
    if (request.jsonSchema) {
      try {
        /* The grammar must come from the SAME Llama instance as the model:
         * a grammar from another instance is refused at decode time (measured). */
        /* `createGrammarForJsonSchema` is ASYNC on this version (measured: a
         * grammar used without awaiting it is a Promise, and the session refuses
         * it as "created with a different Llama instance"). */
        const builder = model.llama as {
          createGrammarForJsonSchema?: (schema: unknown) => Promise<unknown>;
        };
        if (!builder?.createGrammarForJsonSchema) {
          return fail("this runtime cannot build a JSON-schema grammar, so the constrained reply was not attempted");
        }
        grammar = await builder.createGrammarForJsonSchema(request.jsonSchema);
      } catch (error) {
        return fail(`the JSON-schema grammar could not be built: ${message(error)}`);
      }
    }

    let context: LoadedContext | null = null;
    try {
      context = await model.model.createContext({ contextSize });
      const session = new LlamaChatSession({
        contextSequence: context.getSequence(),
        systemPrompt: request.system,
        autoDisposeSequence: true,
      });
      /* The caller's deadline is honoured here too: a CPU runtime with no
       * deadline would sit on one prompt forever, and a timeout that is not
       * enforced is worse than none. */
      const controller = new AbortController();
      const deadline = setTimeout(
        () => controller.abort(),
        Math.max(1_000, request.timeoutMs ?? 900_000),
      );
      let reply: string;
      /**
       * THE TOKEN COUNT COMES FROM THE DECODER, NOT FROM RE-TOKENISING THE TEXT.
       *
       * H1.33 measured the cost of the old way: a reply cut at the 800-token
       * budget re-tokenised to 735, so `finishReason` said "stop" and the run
       * called a truncated reply malformed instead of truncated. Every generated
       * token is counted as it is produced.
       */
      let generatedTokens = 0;
      try {
        reply = await session.prompt(prompt, {
          maxTokens,
          temperature: request.temperature ?? 0,
          signal: controller.signal,
          onToken: () => {
            generatedTokens += 1;
          },
          ...(grammar ? { grammar } : {}),
        });
      } finally {
        clearTimeout(deadline);
      }
      const text = typeof reply === "string" ? reply : "";
      const completionTokens = generatedTokens > 0 ? generatedTokens : model.model.tokenize(text).length;
      return {
        ok: true,
        text,
        provider: "Local (bundled)",
        model: modelName,
        durationMs: Date.now() - started,
        finishReason: completionTokens >= maxTokens ? "length" : "stop",
        usage: { promptTokens, completionTokens },
        /** Measured here, from this answer's own token count and wall time. */
        tokensPerSecond: completionTokens / Math.max(0.001, (Date.now() - started) / 1000),
        truncated: completionTokens >= maxTokens,
        ...(grammar ? { constrained: true } : {}),
        ...(promptTruncated ? { promptTruncated: true } : {}),
      };
    } catch (error) {
      return fail(`the bundled local runtime failed while generating: ${message(error)}`);
    } finally {
      if (context) {
        try {
          await context.dispose();
        } catch {
          // a context that will not dispose is not a reason to lose the reply
        }
      }
    }
  };

  const reason: ReasonFn = (request) => {
    const run = queue.then(
      () => generate(request),
      () => generate(request),
    );
    queue = run.catch(() => undefined);
    return run;
  };

  return {
    reason,
    status: async () => {
      const size = fileSize(modelPath);
      return {
        available: size !== null,
        runtime: "node-llama-cpp",
        modelPath,
        modelName,
        sizeBytes: size,
        sha256: size !== null ? sha256OfFile(modelPath) : null,
        contextSize,
        threads,
        loaded: loaded !== null,
        loadMs: loaded?.loadMs ?? null,
        ...(lastError ? { error: lastError } : {}),
      };
    },
    dispose: async () => {
      const current = loaded;
      loaded = null;
      try {
        await current?.model.dispose?.();
      } catch {
        // best effort: the process is usually exiting anyway
      }
    },
  };
}

let shared: BundledModelRuntime | null = null;

/** The one runtime the router uses. Off when `LELU_LOCAL_RUNTIME=off`. */
export function bundledModelRuntime(options: BundledRuntimeOptions = {}): BundledModelRuntime | null {
  if ((process.env.LELU_LOCAL_RUNTIME ?? "").trim().toLowerCase() === "off") return null;
  if (!shared) shared = createBundledModelRuntime(options);
  return shared;
}
