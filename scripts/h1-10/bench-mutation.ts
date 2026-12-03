/**
 * ==========================================================
 * H1.10 — MUTATION RELIABILITY BENCHMARK
 *
 * H1.9's whole engineering attempt died on one mechanical fact: the
 * local model's `search` anchors matched zero times, five attempts in
 * a row. This measures that fact and the fix, on the two edit forms,
 * against real files in this repository:
 *
 *   exact-anchor   reproduce a long line character-for-character
 *   line-range     name the lines and write only their replacement
 *
 * Scoring is mechanical, because that is what failed: does the reply
 * parse as JSON, does `applyGeneratedEdits` accept it, and does the
 * resulting file still parse as TypeScript? It does NOT score whether
 * the change is the right engineering — that is hers, and the workflow
 * (typecheck + tests) judges it.
 *
 *   ./node_modules/.bin/tsx scripts/h1-10/bench-mutation.ts [--models=a,b] [--only=line-range]
 * ==========================================================
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter";
import {
  applyGeneratedEdits,
  extractJsonObject,
  numberedWindow,
  type GeneratedEdit,
} from "../../src/core/engineering/InternalEngineeringWorkflow";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-10/evidence");
const BASE_URL = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434/v1";
const argv = process.argv.slice(2);
const modelsArg = argv.find((entry) => entry.startsWith("--models="))?.split("=")[1]?.split(",").filter(Boolean);
const MODELS = modelsArg?.length ? modelsArg : ["qwen2.5-coder:3b"];
const only = argv.find((entry) => entry.startsWith("--only="))?.split("=")[1];

/** A real file with a real, narrow objective about it. */
const TARGET = "src/app/scene/genesis/chat/thread/ThreadStage.tsx";

const SYSTEM = [
  "You are LÉLU's engineering agent, working on LÉLU's own TypeScript codebase.",
  "You make ONE small, reviewable change to ONE file.",
  "Answer with ONE JSON object and nothing else.",
].join(" ");

interface Form {
  id: "exact-anchor" | "line-range";
  prompt: (view: string, from: number, to: number, total: number) => string;
}

const FORMS: Form[] = [
  {
    id: "exact-anchor",
    prompt: (view) =>
      [
        "The file is shown with its real lines (`N| text`).",
        view,
        "",
        "Change the draft-persistence line so it also records a timestamp next to it.",
        'Reply with ONLY {"plan":"...","edits":[{"path":"' + TARGET + '","search":"<exact whole lines to replace>","replace":"<their new text>"}]}',
      ].join("\n"),
  },
  {
    id: "line-range",
    prompt: (view, _from, _to, total) =>
      [
        `The file ${TARGET} has ${total} lines. It is shown with its real line numbers (\`N| text\`).`,
        view,
        "",
        "Change the draft-persistence line so it also records a timestamp next to it.",
        'Reply with ONLY {"plan":"...","edits":[{"path":"' + TARGET + '","lineFrom":<first>,"lineTo":<last>,"replaceLines":"<what those lines become>"}]}',
        "lineFrom/lineTo are the numbers printed beside the lines; replaceLines must contain every line the range should become.",
      ].join("\n"),
  },
];

/** Real TypeScript syntax check of the resulting file. */
function parsesAsTypeScript(source: string, fileName: string): { ok: boolean; firstError?: string } {
  const result = ts.transpileModule(source, {
    fileName,
    reportDiagnostics: true,
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  });
  const errors = (result.diagnostics ?? []).filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
  if (errors.length === 0) return { ok: true };
  const first = errors[0];
  return {
    ok: false,
    firstError: ts.flattenDiagnosticMessageText(first.messageText, " ").slice(0, 200),
  };
}

interface Outcome {
  model: string;
  form: Form["id"];
  jsonValid: boolean;
  applied: boolean;
  parses: boolean;
  changed: boolean;
  error?: string;
  durationMs: number;
  reply: string;
  edits?: unknown;
}

async function main(): Promise<void> {
  mkdirSync(EVIDENCE, { recursive: true });
  const original = readFileSync(path.join(ROOT, TARGET), "utf8");
  const view = numberedWindow(original, "draft persistence storage thread", 120);
  const forms = only ? FORMS.filter((form) => form.id === only) : FORMS;
  const outcomes: Outcome[] = [];

  for (const model of MODELS) {
    for (const form of forms) {
      // A CPU-only run of a 120-line numbered window can legitimately take
      // minutes; the deadline is bounded but generous, so a slow reply is not
      // recorded as an incapability.
      const router = createReasoningRouter({
        localBaseUrl: BASE_URL,
        localModel: model,
        allowCloud: false,
        localTimeoutMs: 300_000,
      });
      const started = Date.now();
      const reply = await router.reason({
        system: SYSTEM,
        prompt: form.prompt(view.text, view.from, view.to, view.totalLines),
        maxTokens: 1_200,
        temperature: 0,
        expect: "json",
        model,
      });
      const answer = reply.ok ? extractJsonObject(reply.text) : null;
      const edits = answer && Array.isArray(answer.edits) ? (answer.edits as GeneratedEdit[]) : [];
      let applied = false;
      let parses = false;
      let changed = false;
      let error: string | undefined = reply.ok ? undefined : reply.error;
      if (answer && edits.length > 0) {
        const result = applyGeneratedEdits({ [TARGET]: original }, edits);
        if (result.ok) {
          applied =true;
          const file = result.files.find((entry) => entry.path === TARGET);
          changed = Boolean(file && file.content !== original);
          if (file) {
            const syntax = parsesAsTypeScript(file.content, TARGET);
            parses = syntax.ok;
            if (!syntax.ok) error = `result does not parse: ${syntax.firstError}`;
          }
        } else {
          error = result.error;
        }
      } else if (answer) {
        error = "no edits in the reply";
      }

      const outcome: Outcome = {
        model,
        form: form.id,
        jsonValid: Boolean(answer),
        applied,
        parses,
        changed,
        ...(error ? { error: error.slice(0, 400) } : {}),
        durationMs: Date.now() - started,
        reply: reply.text.slice(0, 2_500),
        ...(edits.length ? { edits } : {}),
      };
      outcomes.push(outcome);
      console.info(
        `[${model}] ${form.id}: json=${outcome.jsonValid} applied=${outcome.applied} parses=${outcome.parses} ` +
          `changed=${outcome.changed} ${Math.round(outcome.durationMs / 100) / 10}s` +
          (error ? ` — ${error.split("\n")[0].slice(0, 140)}` : ""),
      );
    }
  }

  const summary = MODELS.map((model) => {
    const own = outcomes.filter((entry) => entry.model === model);
    return {
      model,
      forms: own.map((entry) => ({
        form: entry.form,
        jsonValid: entry.jsonValid,
        applied: entry.applied,
        parses: entry.parses,
        changed: entry.changed,
        durationMs: entry.durationMs,
        error: entry.error,
      })),
      validEdits: own.filter((entry) => entry.applied && entry.parses && entry.changed).length,
    };
  });

  writeFileSync(
    path.join(EVIDENCE, "mutation-bench.json"),
    JSON.stringify(
      {
        mission: "H1.10",
        kind: "mutation reliability benchmark (two edit forms, real file)",
        generatedAt: new Date().toISOString(),
        target: TARGET,
        window: { from: view.from, to: view.to, totalLines: view.totalLines },
        runtime: { endpoint: BASE_URL, allowCloud: false, models: MODELS },
        summary,
        outcomes,
      },
      null,
      1,
    ),
  );
  console.info(JSON.stringify({ summary }, null, 1));
  if (outcomes.every((entry) => !entry.applied)) {
    console.error("No edit form produced an applicable edit on this model.");
    process.exitCode = 1;
  }
}

await main();
