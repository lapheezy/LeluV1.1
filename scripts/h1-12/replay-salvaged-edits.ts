/**
 * ==========================================================
 * H1.12 — WHOSE FAULT IS A BROKEN EDIT SET?
 *
 * When 35 edits produce a file that does not parse, there are
 * two candidates and they need different repairs:
 *
 *   the APPLIER misplaced them (a tooling defect), or
 *   SHE wrote the wrong line (a capability finding).
 *
 * This replays a recorded reply's salvaged edits against the
 * file as it was, in reply order and bottom-up, and typechecks
 * both results. Identical output means the applier is faithful
 * and the content is hers to answer for.
 *
 * Costs no inference: everything it needs was already recorded.
 *
 *   ./node_modules/.bin/tsx scripts/h1-12/replay-salvaged-edits.ts
 *   ./node_modules/.bin/tsx scripts/h1-12/replay-salvaged-edits.ts \
 *     --run=.lelu-runtime/h1-11/engineering/runs/internal-mx77roh7-jm87e3.json \
 *     --file=src/app/scene/genesis/chat/thread/ThreadStage.tsx --at=315061e6
 * ==========================================================
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { applyGeneratedEdits, salvageEditObjects, type GeneratedEdit } from "../../src/core/engineering/InternalEngineeringWorkflow";

const ROOT = process.cwd();
const argv = process.argv.slice(2);
const flag = (name: string, fallback: string): string =>
  argv.find((entry) => entry.startsWith(`--${name}=`))?.split("=").slice(1).join("=") ?? fallback;

const runPath = flag("run", ".lelu-runtime/h1-11/engineering/runs/internal-mx77roh7-jm87e3.json");
const target = flag("file", "src/app/scene/genesis/chat/thread/ThreadStage.tsx");
const at = flag("at", "315061e6");

interface RecordedReply {
  purpose?: string;
  text?: string;
}

function main(): void {
  const runFile = path.join(ROOT, runPath);
  if (!existsSync(runFile)) {
    console.error(`no recorded run at ${runPath}`);
    process.exit(2);
  }
  const record = JSON.parse(readFileSync(runFile, "utf8")) as { replies?: RecordedReply[] };
  const implementation = (record.replies ?? []).find((reply) => reply.purpose === "implementation");
  if (!implementation?.text) {
    console.error("the recorded run has no implementation reply");
    process.exit(2);
  }
  const edges = salvageEditObjects(implementation.text) as GeneratedEdit[];
  const base = execFileSync("git", ["show", `${at}:${target}`], { cwd: ROOT, encoding: "utf8" });

  console.log(`salvaged: ${edges.length}`);
  console.log(`with expectFirst: ${edges.filter((edit) => typeof edit.expectFirst === "string").length}`);
  console.log(
    `ranges: ${edges.map((edit) => `${edit.lineFrom}-${edit.lineTo ?? edit.lineFrom}`).join(" ")}`,
  );

  const work = mkdtempSync(path.join(tmpdir(), "h1-12-replay-"));
  const trial = (label: string, list: GeneratedEdit[]): string => {
    const result = applyGeneratedEdits({ [target]: base }, list);
    if (!result.ok) {
      console.log(`${label}: APPLY REFUSED — ${result.error.split("\n")[0]}`);
      return "";
    }
    const content = result.files[0].content;
    const file = path.join(work, `${label}.tsx`);
    writeFileSync(file, content);
    let syntax = "clean";
    try {
      /*
       * Parse with the same tool the workflow's syntax gate uses. A single-file
       * `tsc` invocation is not usable here: with a tsconfig.json in the tree it
       * stops at TS5112 before it ever looks at the file (measured).
       */
      execFileSync(
        "./node_modules/.bin/esbuild",
        [file, "--outfile=/dev/null", "--log-level=error"],
        { cwd: ROOT, encoding: "utf8", stdio: "pipe" },
      );
    } catch (error) {
      const output = `${(error as { stdout?: string }).stdout ?? ""}${(error as { stderr?: string }).stderr ?? ""}`;
      const first = output.split("\n").find((line) => /ERROR|error/.test(line)) ?? "parse failed";
      syntax = first.trim();
    }
    console.log(`${label}: ${content.split("\n").length} lines · ${syntax.slice(0, 160)}`);
    return content;
  };

  const forward = trial("forward", edges);
  const reverse = trial(
    "reverse",
    [...edges].sort((a, b) => Number(b.lineFrom ?? 0) - Number(a.lineFrom ?? 0)),
  );
  console.log(
    forward === reverse && forward !== ""
      ? "VERDICT: forward and reverse are byte-identical — the applier is faithful; the content is the model's."
      : "VERDICT: the order changes the result — the applier needs offset handling.",
  );
}

main();
