/**
 * ==========================================================
 * LÉLU SOCIETY — ENGINEERING IN AN ISOLATED COPY (server)
 *
 * What an engineering agent can do to the source, and all it can do:
 * run the project's own linter over it, and repair one mechanical
 * finding in a COPY (plugins/isolatedCopy.ts), where the change is
 * linted, compared for behaviour, typechecked and tested. What comes
 * out is a patch with its checks. There is no path from here to the
 * real project: applying a patch stays with the owner.
 *
 * Repairs are limited to one rule, unneeded escapes, because removing
 * one can be PROVED harmless: the old and the new literal are compiled
 * and compared. Findings such as an unused parameter are reported and
 * left alone. Silencing one can hide a real bug.
 * ==========================================================
 */

import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { createIsolatedCopyFactory } from "./isolatedCopy.ts";
import { createNodeEngineerAdapter, withoutSecrets } from "./nodeAdapters.ts";

export interface Finding {
  id: string;
  rule: string;
  file: string;
  line: number;
  message: string;
  repairable: boolean;
}
interface RawDiagnostic {
  message: string;
  code: string;
  filename: string;
  labels: Array<{ span: { offset: number; length: number; line: number; column: number } }>;
}
export interface Check {
  name: string;
  ok: boolean;
  detail: string;
  ms: number;
}

const SCOPE = ["src", "plugins", "server.ts"];

function runLinter(root: string, targets: string[], signal?: AbortSignal): Promise<RawDiagnostic[]> {
  return new Promise((resolve, reject) => {
    const bin = path.join(root, "node_modules", ".bin", "oxlint");
    const child = spawn(bin, [...targets, "-f", "json"], { cwd: root, env: withoutSecrets(process.env), signal, stdio: ["ignore", "pipe", "ignore"] });
    const chunks: Buffer[] = [];
    child.stdout.on("data", (c: Buffer) => chunks.push(c));
    child.on("error", reject);
    // The linter exits non-zero when it finds something; the report decides.
    child.on("close", () => {
      try {
        resolve((JSON.parse(Buffer.concat(chunks).toString("utf8")) as { diagnostics: RawDiagnostic[] }).diagnostics);
      } catch {
        reject(new Error("The linter gave no readable report."));
      }
    });
  });
}

const ruleOf = (code: string): string => /\(([^)]+)\)/.exec(code)?.[1] ?? code;
const isEscape = (d: RawDiagnostic): boolean => ruleOf(d.code) === "no-useless-escape";

/** Every regular expression and string in a source file, in order. */
async function literalsOf(source: string, file: string): Promise<Array<{ regex: boolean; value: string }>> {
  const ts = (await import("typescript")).default;
  const out: Array<{ regex: boolean; value: string }> = [];
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (node: import("typescript").Node): void => {
    if (ts.isRegularExpressionLiteral(node)) out.push({ regex: true, value: node.text });
    else if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) out.push({ regex: false, value: node.text });
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return out;
}

const compile = (literal: string): RegExp => {
  const end = literal.lastIndexOf("/");
  return new RegExp(literal.slice(1, end), literal.slice(end + 1).replace(/[gy]/g, ""));
};

/** The same literals, meaning the same thing: strings equal, expressions agreeing on every probe. */
export async function sameBehaviour(before: string, after: string, file: string): Promise<{ ok: boolean; detail: string }> {
  const a = await literalsOf(before, file);
  const b = await literalsOf(after, file);
  if (a.length !== b.length) return { ok: false, detail: `${a.length} literals became ${b.length}` };
  const chars = Array.from({ length: 0x250 }, (_, i) => String.fromCharCode(i));
  const words = before.split(/\s+/).slice(0, 4000);
  let compared = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].regex !== b[i].regex) return { ok: false, detail: "a literal changed its kind" };
    if (a[i].value === b[i].value) continue;
    if (!a[i].regex) return { ok: false, detail: `a string changed: ${a[i].value.slice(0, 40)}` };
    const one = compile(a[i].value);
    const two = compile(b[i].value);
    for (const probe of [...chars, ...chars.map((c) => `a${c}b`), ...words]) {
      if (JSON.stringify(one.exec(probe)) !== JSON.stringify(two.exec(probe))) return { ok: false, detail: `they disagree on ${JSON.stringify(probe.slice(0, 30))}` };
    }
    compared += 1;
  }
  return { ok: compared > 0, detail: compared ? `${compared} expression${compared === 1 ? "" : "s"} compared on ${chars.length * 2 + words.length} probes, no difference` : "no literal changed" };
}

/** Tests that name the changed module. */
function relatedTests(root: string, file: string): string[] {
  const name = path.basename(file).replace(/\.tsx?$/, "");
  const dir = path.join(root, "tests");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".test.ts") && readFileSync(path.join(dir, f), "utf8").includes(`/${name}`))
    .slice(0, 2)
    .map((f) => `tests/${f}`);
}

export function createSocietyEngineering(options: { root: string; workspaces: string }) {
  const { root } = options;
  return {
    available(): { ok: boolean; reason: string } {
      const missing = ["node_modules/.bin/oxlint", "node_modules/typescript", "tsconfig.app.json", "src", "tests", ".git"].filter((p) => !existsSync(path.join(root, p)));
      return missing.length ? { ok: false, reason: `This host cannot do engineering work: ${missing.join(", ")} not present.` } : { ok: true, reason: "The source, the linter and the compiler are present." };
    },

    async scan(signal: AbortSignal): Promise<Finding[]> {
      const raw = await runLinter(root, SCOPE, signal);
      return raw
        .filter((d) => d.labels[0])
        .map((d): Finding => {
          const { line, column } = d.labels[0].span;
          return { id: `${ruleOf(d.code)}:${d.filename}:${line}:${column}`, rule: ruleOf(d.code), file: d.filename, line, message: d.message, repairable: isEscape(d) && /^(src|plugins)\/[\w./-]+\.tsx?$/.test(d.filename) };
        })
        .sort((a, b) => Number(b.repairable) - Number(a.repairable) || a.id.localeCompare(b.id));
    },

    async repair(finding: Finding, runId: string, signal: AbortSignal) {
      const adapter = createNodeEngineerAdapter("society");
      const copy = await createIsolatedCopyFactory({ adapter, root: options.workspaces }).create(`society-${runId}`);
      const checks: Check[] = [];
      const timed = async (name: string, work: () => Promise<{ ok: boolean; detail: string }>): Promise<boolean> => {
        const started = Date.now();
        const { ok, detail } = await work();
        checks.push({ name, ok, detail, ms: Date.now() - started });
        return ok;
      };
      try {
        const before = (await runLinter(copy.root, [finding.file], signal)).filter(isEscape);
        const source = await copy.read(finding.file);
        if (!source || !before.length) return { ok: false, summary: "The finding is no longer there.", patch: "", files: [], checks, before: before.length, after: before.length };
        // Take out exactly the reported backslashes, last first so the offsets stay true.
        let bytes = Buffer.from(source);
        for (const { offset } of before.map((d) => d.labels[0].span).sort((a, b) => b.offset - a.offset)) {
          if (bytes[offset] !== 0x5c) return { ok: false, summary: "The report and the file do not agree on where the escape is.", patch: "", files: [], checks, before: before.length, after: before.length };
          bytes = Buffer.concat([bytes.subarray(0, offset), bytes.subarray(offset + 1)]);
        }
        const repaired = bytes.toString("utf8");
        await copy.write(finding.file, repaired);

        let after = before.length;
        const fine =
          (await timed("Finding is gone", async () => {
            after = (await runLinter(copy.root, [finding.file], signal)).filter(isEscape).length;
            return { ok: after === 0, detail: `${before.length} before, ${after} after` };
          })) &&
          (await timed("Same behaviour", () => sameBehaviour(source, repaired, finding.file))) &&
          !signal.aborted &&
          (await timed("Typecheck", async () => {
            const r = await copy.run("typecheck", []);
            return { ok: r.ok, detail: r.output.slice(-400) };
          }));
        const tests = fine && !signal.aborted ? relatedTests(copy.root, finding.file) : [];
        const tested = tests.length
          ? await timed(`Tests (${tests.map((t) => path.basename(t)).join(", ")})`, async () => {
              const r = await copy.run("test-files", tests);
              return { ok: r.ok, detail: r.output.slice(-400) };
            })
          : fine;
        const [diff] = await copy.diff([finding.file]);
        const ok = fine && tested && !!diff && !signal.aborted;
        return {
          ok,
          summary: ok ? `Removed ${before.length} unneeded escape${before.length === 1 ? "" : "s"} in ${finding.file}; ${checks.length} checks passed` : `The repair of ${finding.file} did not pass: ${checks.find((c) => !c.ok)?.name ?? "stopped"}`,
          patch: diff?.patch ?? "",
          files: diff ? [diff.path] : [],
          checks,
          before: before.length,
          after,
        };
      } finally {
        // Our own copy, made above; the patch and the checks are what is kept.
        rmSync(copy.root, { recursive: true, force: true });
      }
    },
  };
}
