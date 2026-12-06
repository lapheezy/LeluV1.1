/**
 * ==========================================================
 * H1.22 — A PATCH THAT MAY NOT DESTROY WHAT IT DOES NOT OWN
 *
 * Evaluator tests, not hers. They pin the three deterministic
 * guards added after she deleted `export interface ThreadMessage`
 * from `ThreadStage.tsx` twice, byte for byte, in two separate
 * processes (H1.21 runs 5 and 7).
 *
 * Measured cause: the implementation prompt showed ONE 150-line
 * window of a 645-line file, chosen by words from the objective.
 * The interface sat at lines 48-60, never printed — and a line
 * edit had to name numbers. So the harness asked her to edit
 * lines she had never read.
 *
 * What is asserted:
 *   · a file's contract lists every top-level declaration, exported or not
 *   · an exported declaration present before an edit and absent after is
 *     refused, and the refusal names it
 *   · a line range outside the ranges this run displayed is refused
 *   · a hook called at module scope is refused
 *   · a repair that only touches what was shown still goes through
 * ==========================================================
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyGeneratedEdits,
  isRewrite,
  moduleScopeHookCalls,
  numberedWindows,
  removedExports,
  topLevelDeclarations,
} from "../src/core/engineering/InternalEngineeringWorkflow";

const PATH = "src/app/scene/genesis/chat/thread/ThreadStage.tsx";

const FILE = [
  'import { useState } from "react";', // 1
  'import "./thread.css";', // 2
  "", // 3
  "const Model3DView = () => null;", // 4
  "", // 5
  "export interface ThreadMessage {", // 6
  "  id: string;", // 7
  "  text: string;", // 8
  "}", // 9
  "", // 10
  "export function ThreadStage() {", // 11
  '  const [raw, setRaw] = useState("");', // 12
  "  return <div>{raw}</div>;", // 13
  "}", // 14
].join("\n");

const originals = (): Record<string, string> => ({ [PATH]: FILE });

/** The window the old prompt would have produced: nowhere near the top. */
const WINDOW_ONLY: Record<string, Array<[number, number]>> = { [PATH]: [[11, 14]] };
const WHOLE_FILE: Record<string, Array<[number, number]>> = { [PATH]: [[1, 14]] };

describe("the module's contract", () => {
  it("lists every top-level declaration with its real line span", () => {
    const declarations = topLevelDeclarations(FILE);
    const byName = new Map(declarations.map((entry) => [entry.name, entry]));

    assert.deepEqual(byName.get("ThreadMessage"), {
      name: "ThreadMessage",
      kind: "interface",
      exported: true,
      from: 6,
      to: 9,
      header: "export interface ThreadMessage {",
    });
    assert.equal(byName.get("ThreadStage")?.exported, true);
    assert.equal(byName.get("ThreadStage")?.from, 11);
    assert.equal(byName.get("Model3DView")?.exported, false);
  });

  it("treats an interface that lost its `export` as removed", () => {
    const unexported = FILE.replace("export interface ThreadMessage {", "interface ThreadMessage {");
    const lost = removedExports(FILE, unexported);
    assert.equal(lost.length, 1);
    assert.equal(lost[0].name, "ThreadMessage");
  });
});

describe("the lines she is shown", () => {
  it("shows a window at each cluster of hits, not just the middle one", () => {
    // A large module where the words of the objective appear twice, far apart:
    // one window placed at the median of every hit printed neither region.
    const lines: string[] = [];
    for (let index = 0; index < 400; index += 1) lines.push(`const filler${index} = ${index};`);
    lines[40] = 'const cloudOn = cloud.status === "connected";';
    lines[361] = 'onClick={(e) => open("settings", e.currentTarget)} // cloud badge';
    const views = numberedWindows(lines.join("\n"), "make the cloud badge ask about the account");

    assert.ok(views.length >= 2, `expected a window per cluster, got ${views.length}`);
    assert.ok(views.some((view) => view.from <= 41 && view.to >= 41), "the first hit must be printed");
    assert.ok(views.some((view) => view.from <= 362 && view.to >= 362), "and so must the second");
    for (const view of views) assert.match(view.text, /^\d+\| /);
  });
});

describe("a patch may not delete what it does not own", () => {
  it("refuses a line edit that would delete the exported interface, and names it", () => {
    const applied = applyGeneratedEdits(
      originals(),
      [
        {
          path: PATH,
          lineFrom: 5,
          lineTo: 10,
          // Exactly what H1.21 runs 5 and 7 sent: two module-level constants in
          // place of the interface.
          replaceLines:
            "const pendingUrl = store.get<string>('lelu.browser.pending-url');\n" +
            "const immersive = store.get<boolean>('lelu.thread.immersive') ?? false;",
        },
      ],
      { shownRanges: WHOLE_FILE, preserveExports: true },
    );

    assert.equal(applied.ok, false);
    if (applied.ok) return;
    assert.match(applied.error, /delete the exported declaration/);
    assert.match(applied.error, /ThreadMessage/);
    assert.match(applied.error, /lines 6-9/);
  });

  it("still refuses when the deletion is written as a search/replace", () => {
    const applied = applyGeneratedEdits(
      originals(),
      [
        {
          path: PATH,
          search:
            "export interface ThreadMessage {\n  id: string;\n  text: string;\n}\n",
          replace: "const pendingUrl = 1;\n",
        },
      ],
      { preserveExports: true },
    );
    assert.equal(applied.ok, false);
    if (applied.ok) return;
    assert.match(applied.error, /ThreadMessage/);
  });

  it("refuses a range over lines this run never printed", () => {
    const applied = applyGeneratedEdits(
      originals(),
      [{ path: PATH, lineFrom: 6, lineTo: 9, replaceLines: "  const x = 1;" }],
      { shownRanges: WINDOW_ONLY, preserveExports: true },
    );

    assert.equal(applied.ok, false);
    if (applied.ok) return;
    assert.match(applied.error, /never shown to you/);
    assert.match(applied.error, /11-14/);
  });

  it("accepts a repair confined to the lines that were shown, interface intact", () => {
    const applied = applyGeneratedEdits(
      originals(),
      [
        {
          path: PATH,
          lineFrom: 12,
          lineTo: 12,
          replaceLines: '  const [raw, setRaw] = useState(store.get<string>("lelu.draft") ?? "");',
        },
      ],
      { shownRanges: WINDOW_ONLY, preserveExports: true },
    );

    assert.equal(applied.ok, true, applied.ok ? "" : applied.error);
    if (!applied.ok) return;
    assert.match(applied.files[0].content, /export interface ThreadMessage/);
    assert.match(applied.files[0].content, /lelu\.draft/);
  });
});

describe("a repair changes what it must and nothing else", () => {
  it("refuses a range that is rewritten rather than edited", () => {
    assert.equal(isRewrite(["a", "b", "c", "d"], ["a", "z"]), true);
    assert.equal(isRewrite(["a", "b", "c", "d"], ["a", "b", "c", "d2"]), false);
    // A one- or two-line edit is never second-guessed.
    assert.equal(isRewrite(["a", "b"], ["z"]), false);
  });

  it("refuses an edit that deletes another module's side-effect import", () => {
    const applied = applyGeneratedEdits(
      originals(),
      [
        {
          path: PATH,
          lineFrom: 1,
          lineTo: 2,
          replaceLines: 'import { useState } from "react";',
        },
      ],
      { shownRanges: WHOLE_FILE, preserveExports: true },
    );
    assert.equal(applied.ok, false);
    if (applied.ok) return;
    assert.match(applied.error, /side-effect import/);
    assert.match(applied.error, /thread\.css/);
  });

  it("refuses a replacement that ships a TODO instead of the behaviour", () => {
    const applied = applyGeneratedEdits(
      originals(),
      [
        {
          path: PATH,
          lineFrom: 13,
          lineTo: 13,
          replaceLines: '  return <div onClick={() => { /* TODO: open notifications */ }}>{raw}</div>;',
        },
      ],
      { shownRanges: WHOLE_FILE, preserveExports: true },
    );
    assert.equal(applied.ok, false);
    if (applied.ok) return;
    assert.match(applied.error, /TODO/);
  });
});

describe("a hook belongs inside a component", () => {
  it("sees a hook called at module scope, and not one inside a function", () => {
    assert.deepEqual(moduleScopeHookCalls(FILE), []);
    const atTop = 'import { useState } from "react";\nconst [x, setX] = useState(0);\n';
    assert.deepEqual(moduleScopeHookCalls(atTop), ["useState"]);
  });

  it("refuses an edit that moves a hook out of the component", () => {
    const applied = applyGeneratedEdits(
      originals(),
      [
        {
          path: PATH,
          lineFrom: 4,
          lineTo: 4,
          replaceLines: 'const [pendingUrl] = useState<string>("");',
        },
      ],
      { shownRanges: WHOLE_FILE, preserveExports: true },
    );

    assert.equal(applied.ok, false);
    if (applied.ok) return;
    assert.match(applied.error, /module scope/);
    assert.match(applied.error, /Invalid hook call/);
  });
});
