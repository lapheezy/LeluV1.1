/**
 * ==========================================================
 * H1.33 — THE THREE ARMS, RUN ON HER TEST
 *
 * Her test is the instrument. This script only changes the code under it:
 *
 *   arm A  the correct fix     — her own accepted change, left as she wrote it
 *   arm B  the incomplete fix  — an hour unit with NO remaining minutes ("1h", not "1h 30m")
 *   arm C  no fix              — the file as it is at HEAD
 *
 * A test with power passes on A and fails on B and on C. If it passes on B it
 * does not pin the behaviour the objective names; if it passes on C it never
 * exercised the change.
 *
 *   tsx scripts/h1-33/three-arms.ts --workspace <isolated copy> \
 *     --test tests/<her test>.test.ts \
 *     --source src/app/scene/genesis/integration/useIntegration.ts
 *
 * The script restores the workspace's source file before it exits, so a failed
 * arm cannot leave the copy in a state a later step reads as her work.
 * ==========================================================
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

function arg(name: string): string {
  const index = process.argv.indexOf(`--${name}`);
  const value = index === -1 ? "" : (process.argv[index + 1] ?? "");
  if (!value) throw new Error(`--${name} is required`);
  return value;
}

const workspace = path.resolve(arg("workspace"));
const testPath = arg("test");
const sourcePath = arg("source");
/** The commit that carries the UNFIXED source, for arm C. HEAD once a fix is committed. */
const baseRef = process.argv.includes("--ref") ? arg("ref") : "HEAD";
const sourceFile = path.join(workspace, sourcePath);
const testFile = path.join(workspace, testPath);

for (const file of [sourceFile, testFile]) {
  if (!existsSync(file)) throw new Error(`missing in the copy: ${file}`);
}

const original = readFileSync(sourceFile, "utf8");
const head = execFileSync("git", ["show", `${baseRef}:${sourcePath}`], { encoding: "utf8" });

/** The incomplete fix: an hour unit, no remaining minutes. */
function incomplete(source: string): string {
  const signature = "export function formatDuration(ms: number | null | undefined): string {";
  const at = source.indexOf(signature);
  if (at < 0) throw new Error("formatDuration was not found in the source file");
  const insert = at + signature.length;
  return `${source.slice(0, insert)}\n  if (ms >= 3_600_000) return \`${"${Math.floor(ms / 3_600_000)}h"}\`;${source.slice(insert)}`;
}

const tsx = existsSync(path.join(workspace, "node_modules", ".bin", "tsx"))
  ? path.join(workspace, "node_modules", ".bin", "tsx")
  : "npx";

function runTest(): { exitCode: number; tail: string } {
  const args = [
    "--tsconfig",
    "tsconfig.app.json",
    "--test",
    "--test-concurrency=1",
    testPath,
  ];
  try {
    const out = execFileSync(tsx, ["tsx", ...args].slice(tsx === "npx" ? 0 : 1), {
      cwd: workspace,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 300_000,
    });
    return { exitCode: 0, tail: out.trim().split("\n").slice(-6).join("\n") };
  } catch (error) {
    const failed = error as { status?: number; stdout?: string; stderr?: string };
    const text = `${failed.stdout ?? ""}${failed.stderr ?? ""}`;
    return { exitCode: failed.status ?? 1, tail: text.trim().split("\n").slice(-12).join("\n") };
  }
}

const rows: Array<{ arm: string; exitCode: number; verdict: string; tail: string }> = [];

try {
  writeFileSync(sourceFile, original, "utf8");
  rows.push({ arm: "A correct fix (her change)", ...runTest(), verdict: "expect PASS" });

  writeFileSync(sourceFile, incomplete(head), "utf8");
  rows.push({ arm: "B incomplete fix (hour, no minutes)", ...runTest(), verdict: "expect FAIL" });

  writeFileSync(sourceFile, head, "utf8");
  rows.push({ arm: "C no fix (HEAD)", ...runTest(), verdict: "expect FAIL" });
} finally {
  writeFileSync(sourceFile, original, "utf8");
}

const label = (exitCode: number): string => (exitCode === 0 ? "PASS" : "FAIL");
process.stdout.write(
  [
    `workspace ${workspace}`,
    `test      ${testPath}`,
    `source    ${sourcePath}`,
    `arm C ref ${baseRef}`,
    "",
    ...rows.map(
      (row) => `${row.arm.padEnd(38)} exit=${row.exitCode} ${label(row.exitCode).padEnd(4)} (${row.verdict})`,
    ),
    "",
    ...rows.map((row) => `--- ${row.arm}\n${row.tail}`),
    "",
  ].join("\n"),
);

const ok = rows[0]!.exitCode === 0 && rows[1]!.exitCode !== 0 && rows[2]!.exitCode !== 0;
process.stdout.write(`${ok ? "THREE ARMS: PASS" : "THREE ARMS: FAIL"} (pass on A, fail on B, fail on C)\n`);
process.exit(ok ? 0 : 1);
