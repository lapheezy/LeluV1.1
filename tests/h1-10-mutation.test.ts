/**
 * ==========================================================
 * H1.10 — LINE-ADDRESSED MUTATION
 *
 * Evaluator tooling tests (not her engineering tests): they pin the
 * edit path that H1.9's failure exposed. A 3B local model chose a real
 * objective, planned it against real source, and then invented every
 * `search` anchor it produced. The repair is not a bigger model; it is
 * an edit form that does not require the model to reproduce a long
 * line character-for-character, plus honest refusals that carry the
 * real source back.
 *
 * What is asserted here:
 *   · a line range is applied exactly, and only that range changes
 *   · a range outside the file is refused with the file's real numbers
 *   · an edit built against stale source is refused, not misplaced
 *   · a replacement that re-imports an existing module is refused
 *   · zero-match and ambiguous anchors are still refused (H1.8)
 *   · a zero-match refusal quotes real lines to copy
 * ==========================================================
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyGeneratedEdits,
  numberedWindow,
} from "../src/core/engineering/InternalEngineeringWorkflow";

const FILE = [
  'import { useSyncExternalStore } from "react";', // 1
  'import MediatedStore from "../../core/persistence/MediatedStore";', // 2
  "", // 3
  "export function ThreadStage() {", // 4
  "  const store = MediatedStore.getInstance();", // 5
  "  const [raw, setRaw] = useState<string>(store.get<string>('lelu.draft') ?? '');", // 6
  "  return <textarea value={raw} onChange={(event) => setRaw(event.target.value)} />;", // 7
  "}", // 8
].join("\n");

function files(content = FILE): Record<string, string> {
  return { "src/app/scene/thread/ThreadStage.tsx": content };
}

describe("line-addressed edits", () => {
  it("replaces exactly the named range and leaves every other line untouched", () => {
    const applied = applyGeneratedEdits(files(), [
      {
        path: "src/app/scene/thread/ThreadStage.tsx",
        lineFrom: 6,
        lineTo: 7,
        replaceLines:
          "  const [raw, setRaw] = useState<string>(store.get<string>('lelu.draft') ?? '');\n" +
          "  return <textarea value={raw} onChange={(event) => setRaw(event.target.value)} aria-label=\"thread\" />;",
      },
    ]);
    assert.equal(applied.ok, true);
    if (!applied.ok) return;
    const [file] = applied.files;
    assert.equal(file.path, "src/app/scene/thread/ThreadStage.tsx");
    const lines = file.content.split("\n");
    assert.equal(lines[0], 'import { useSyncExternalStore } from "react";');
    assert.equal(lines[1], 'import MediatedStore from "../../core/persistence/MediatedStore";');
    assert.equal(lines[2], "");
    assert.equal(lines[3], "export function ThreadStage() {");
    assert.equal(lines[4], "  const store = MediatedStore.getInstance();");
    assert.match(lines[6], /aria-label="thread"/);
    assert.equal(lines.length, FILE.split("\n").length);
  });

  it("deletes a range when replaceLines is empty", () => {
    const applied = applyGeneratedEdits(files(), [
      { path: "src/app/scene/thread/ThreadStage.tsx", lineFrom: 3, lineTo: 3, replaceLines: "" },
    ]);
    assert.equal(applied.ok, true);
    if (!applied.ok) return;
    assert.equal(applied.files[0].content.split("\n").length, FILE.split("\n").length - 1);
  });

  it("refuses a range outside the file and shows the real numbered lines", () => {
    const applied = applyGeneratedEdits(files(), [
      { path: "src/app/scene/thread/ThreadStage.tsx", lineFrom: 40, lineTo: 42, replaceLines: "x" },
    ]);
    assert.equal(applied.ok, false);
    if (applied.ok) return;
    // H1.33: the refusal now names the file the range does not exist in, because the same
    // message used to read like the model's arithmetic error on the wrong file.
    assert.match(applied.error, /does not exist in src\/app\/scene\/thread\/ThreadStage\.tsx, which has 8 lines/);
    assert.match(applied.error, /1\| import \{ useSyncExternalStore \}/);
    // Prefix `5| ` plus the line's own two-space indent.
    assert.match(applied.error, /5\| {3}const store = MediatedStore\.getInstance\(\);/);
  });

  it("refuses an edit built against stale source instead of applying it in the wrong place", () => {
    const applied = applyGeneratedEdits(files(), [
      {
        path: "src/app/scene/thread/ThreadStage.tsx",
        lineFrom: 5,
        lineTo: 5,
        replaceLines: "  const store = MediatedStore.getInstance();",
        expectFirst: "  const store = SomethingElse.getInstance();",
      },
    ]);
    assert.equal(applied.ok, false);
    if (applied.ok) return;
    assert.match(applied.error, /source has changed since it was read/);
    assert.match(applied.error, /Line 5 is now:/);
  });

  it("refuses a replacement that re-imports a module the file already imports", () => {
    const applied = applyGeneratedEdits(files(), [
      {
        path: "src/app/scene/thread/ThreadStage.tsx",
        lineFrom: 6,
        lineTo: 6,
        replaceLines:
          'import MediatedStore from "../../core/persistence/MediatedStore";\n' +
          "  const [raw, setRaw] = useState<string>('');",
      },
    ]);
    assert.equal(applied.ok, false);
    if (applied.ok) return;
    assert.match(applied.error, /already imports it elsewhere/);
    assert.match(applied.error, /\.\.\/\.\.\/core\/persistence\/MediatedStore/);
  });

  it("refuses a range too large to review", () => {
    const wide = Array.from({ length: 200 }, (_entry, index) => `line ${index + 1}`).join("\n");
    const applied = applyGeneratedEdits(files(wide), [
      { path: "src/app/scene/thread/ThreadStage.tsx", lineFrom: 1, lineTo: 80, replaceLines: "x" },
    ]);
    assert.equal(applied.ok, false);
    if (applied.ok) return;
    assert.match(applied.error, /more than one reviewable edit/);
  });

  it("applies a line edit and a new file in one set", () => {
    const applied = applyGeneratedEdits(files(), [
      {
        path: "src/app/scene/thread/ThreadStage.tsx",
        lineFrom: 2,
        lineTo: 2,
        replaceLines: 'import MediatedStore from "../../core/persistence/MediatedStore";',
        expectFirst: 'import MediatedStore from "../../core/persistence/MediatedStore";',
      },
      // A second, real change so the production file is genuinely modified.
      { path: "src/app/scene/thread/ThreadStage.tsx", lineFrom: 8, lineTo: 8, replaceLines: "}\n" },
      {
        path: "tests/thread-stage.test.ts",
        create: 'import { describe, it } from "node:test";\nimport assert from "node:assert/strict";\n',
      },
    ]);
    assert.equal(applied.ok, true);
    if (!applied.ok) return;
    assert.deepEqual(applied.files.map((file) => file.path).sort(), [
      "src/app/scene/thread/ThreadStage.tsx",
      "tests/thread-stage.test.ts",
    ]);
    assert.equal(applied.files.find((file) => file.path.startsWith("tests/"))?.created, true);
  });
});

describe("exact anchors (kept strict)", () => {
  it("still refuses an anchor that matches nothing, and quotes the closest real lines", () => {
    const applied = applyGeneratedEdits(files(), [
      {
        path: "src/app/scene/thread/ThreadStage.tsx",
        search: "store.set<string>('lelu.draft')",
        replace: "store.set<string>('lelu.draft')",
      },
    ]);
    assert.equal(applied.ok, false);
    if (applied.ok) return;
    assert.match(applied.error, /matches 0 times/);
    assert.match(applied.error, /closest real lines/);
    assert.match(applied.error, /store\.get<string>\('lelu\.draft'\)/);
  });

  it("refuses an anchor that matches twice, naming the ambiguity", () => {
    const doubled = `${FILE}\n${FILE.split("\n")[4]}\n`;
    const applied = applyGeneratedEdits(files(doubled), [
      {
        path: "src/app/scene/thread/ThreadStage.tsx",
        search: "  const store = MediatedStore.getInstance();\n",
        replace: "  const store = MediatedStore.getInstance();\n",
      },
    ]);
    assert.equal(applied.ok, false);
    if (applied.ok) return;
    assert.match(applied.error, /matches 2 times/);
  });
});

describe("numbered windows", () => {
  it("numbers the file's real lines and centres the window on the objective", () => {
    const content = Array.from({ length: 400 }, (_entry, index) =>
      index === 300 ? "  const draft = store.get<string>('lelu.draft');" : `const filler${index} = ${index};`,
    ).join("\n");
    const view = numberedWindow(content, "thread draft persistence", 40);
    assert.equal(view.totalLines, 400);
    assert.ok(view.from <= 301 && view.to >= 301, `window ${view.from}-${view.to} must contain line 301`);
    const firstLine = view.text.split("\n")[0];
    assert.match(firstLine, new RegExp(`^${view.from}\\| `));
    // The prefix is `301| ` and the line keeps its own two-space indent.
    assert.match(view.text, /301\| {3}const draft = store\.get<string>\('lelu\.draft'\);/);
  });
});
