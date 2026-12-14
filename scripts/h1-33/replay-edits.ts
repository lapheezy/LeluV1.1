/**
 * ==========================================================
 * H1.33 — THE GUARD'S VERDICT ON HER OWN EDIT SET
 *
 * A run that changes nothing records `changed=0`, but the run
 * result does not keep the applier's refusal text. This script
 * takes one reply from a recorded run — her edits, byte for
 * byte — and puts it through the same exported function the
 * workflow uses, `applyGeneratedEdits`, against the same file
 * state the run started from. It prints the refusal verbatim.
 *
 * It writes nothing. It is a replay of a decision already made.
 *
 *   tsx scripts/h1-33/replay-edits.ts \
 *     --run docs/missions/h1-33/evidence/engineering-h1-33-call1-test.json \
 *     --reply 2 --ref b0b8a833 \
 *     --source src/app/scene/genesis/integration/useIntegration.ts \
 *     --test tests/001-useIntegration.test.ts
 * ==========================================================
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { applyGeneratedEdits } from "../../src/core/engineering/InternalEngineeringWorkflow.ts";

function arg(name: string): string {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? "" : (process.argv[index + 1] ?? "");
  if (!value) throw new Error(`--${name} is required`);
  return value;
}

const runFile = arg("run");
const replyIndex = Number(arg("reply")) - 1;
const ref = arg("ref");
const sourcePath = arg("source");
const testPath = arg("test");

const run = JSON.parse(readFileSync(runFile, "utf8")) as {
  replies: Array<{ text?: string; usage?: { completionTokens?: number } }>;
};
const reply = run.replies[replyIndex];
if (!reply?.text) throw new Error(`reply ${replyIndex + 1} has no text`);

const parsed = JSON.parse(reply.text) as { edits?: Array<Record<string, unknown>> };
const edits = parsed.edits ?? [];

/** The file states the run started from: the source at `ref`, and no test file yet / the test at `ref`. */
const originals: Record<string, string> = {
  [sourcePath]: execFileSync("git", ["show", `${ref}:${sourcePath}`], { encoding: "utf8" }),
};
try {
  originals[testPath] = execFileSync("git", ["show", `${ref}:${testPath}`], { encoding: "utf8" });
} catch {
  // The test did not exist at that ref: a create for it is allowed.
}

const verdict = applyGeneratedEdits(originals, edits as never);

process.stdout.write(
  [
    `run        ${runFile}`,
    `reply      ${replyIndex + 1} (${reply.usage?.completionTokens ?? "?"} completion tokens)`,
    `base       ${ref}`,
    `edits      ${edits.length}`,
    ...edits.map(
      (edit, index) =>
        `  edit ${index + 1}: path=${String(edit.path)} ` +
        (edit.create !== undefined
          ? "form=create"
          : edit.replaceLines !== undefined
            ? `form=line-range ${String(edit.lineFrom)}-${String(edit.lineTo)}`
            : edit.search !== undefined
              ? "form=search/replace"
              : edit.insertAfterLine !== undefined
                ? `form=insert @${String(edit.insertAfterLine)}`
                : "form=unknown"),
    ),
    verdict.ok ? "VERDICT    accepted" : `VERDICT    refused`,
    verdict.ok
      ? "APPLIED    " +
        verdict.files
          .map((file) => {
            const lines = file.content.split("\n");
            return `${file.path} lines 266-276 after her edit:\n` +
              lines.slice(265, 276).map((text, index) => `${266 + index}| ${text}`).join("\n");
          })
          .join("\n")
      : "",
    verdict.ok ? "" : `REFUSAL    ${verdict.error}`,
    "",
  ].join("\n"),
);
process.exit(verdict.ok ? 0 : 2);
