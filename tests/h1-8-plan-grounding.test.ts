import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_IMPORT_ALIASES,
  analyzeRepository,
  buildImportGraph,
  fanInOf,
  resolveModuleSpecifier,
  type SourceFile,
} from "../src/core/selfdev/RepositoryAnalyzers";
import { exportedSymbols, groundPlan } from "../src/core/selfdev/PlanGrounding";

const files: SourceFile[] = [
  {
    path: "src/core/persistence/MediatedStore.ts",
    content: [
      "export default class MediatedStore {",
      "  public static getInstance(): MediatedStore { return new MediatedStore(); }",
      "  public getRaw(key: string): string | null { return key ? null : null; }",
      "  public setRaw(key: string, raw: string): boolean { return key.length > 0 && raw.length >= 0; }",
      "  public remove(key: string): boolean { return key.length > 0; }",
      "}",
    ].join("\n"),
  },
  {
    path: "src/og/lib/conversations.functions.ts",
    content: "export function loadThread(id: string): string { return id; }\nexport const LIMIT = 10;",
  },
  {
    path: "src/og/components/universe/ChatPanel.tsx",
    content: [
      'import MediatedStore from "../../../core/persistence/MediatedStore";',
      'import { loadThread } from "@og/lib/conversations.functions";',
      "export function ChatPanel(): null { return null; }",
    ].join("\n"),
  },
  {
    path: "src/app/scene/Genesis.tsx",
    content: 'import { ChatPanel } from "@og/components/universe/ChatPanel";\nexport function Genesis(): null { return null; }',
  },
];

const describeRepository = (): string => "fixture";

describe("alias-aware import graph", () => {
  it("resolves an @og specifier to the real module instead of dropping the edge", () => {
    const known = new Set(files.map((file) => file.path));
    const resolved = resolveModuleSpecifier("src/app/scene/Genesis.tsx", "@og/components/universe/ChatPanel", known);
    assert.equal(resolved, "src/og/components/universe/ChatPanel.tsx");
    assert.equal(DEFAULT_IMPORT_ALIASES["@og"], "src/og");
  });

  it("counts alias importers in fan-in, which the relative-only graph missed", () => {
    const graph = buildImportGraph(files, DEFAULT_IMPORT_ALIASES);
    assert.equal(fanInOf(graph, "src/og/components/universe/ChatPanel.tsx"), 1);
    const withoutAliases = buildImportGraph(files);
    assert.equal(fanInOf(withoutAliases, "src/og/components/universe/ChatPanel.tsx"), 0);
  });

  it("gives analyzeRepository the aliases by default", () => {
    const analysis = analyzeRepository({ files, tests: [] });
    assert.equal(fanInOf(analysis.graph, "src/og/components/universe/ChatPanel.tsx"), 1);
  });

  it("reports a genuinely unknown alias target as unreadable rather than silently ignoring it", () => {
    const broken: SourceFile[] = [
      { path: "src/a.ts", content: 'import x from "@og/does/not/exist";\nexport const a = x;' },
    ];
    const graph = buildImportGraph(broken, DEFAULT_IMPORT_ALIASES);
    assert.equal(graph.unresolved.length, 1);
    assert.match(graph.unresolved[0], /@og\/does\/not\/exist/);
  });
});

describe("exportedSymbols", () => {
  it("sees declarations, export lists and a default", () => {
    const symbols = exportedSymbols(
      [
        "export function one(): void {}",
        "export const two = 2;",
        "export interface Three { a: string }",
        "export type Four = string;",
        "const five = 5;",
        "export { five as six };",
        "export default class Seven {}",
      ].join("\n"),
    );
    for (const name of ["one", "two", "Three", "Four", "six", "default"]) {
      assert.ok(symbols.has(name), `expected ${name}`);
    }
  });
});

describe("plan grounding", () => {
  it("classifies a real file and a real export", () => {
    const grounding = groundPlan(
      {
        affectedComponents: [{ path: "src/og/components/universe/ChatPanel.tsx", change: "use the store" }],
        dependencies: ["src/core/persistence/MediatedStore.ts", "MediatedStore.setRaw"],
      },
      { files },
    );
    assert.ok(grounding.summary.existingFile >= 1);
    assert.ok(grounding.summary.existingExport >= 1);
    assert.equal(grounding.fabricated.length, 0);
    assert.equal(grounding.grounded, true);
  });

  it("flags the exact H1.7 failure: a module the plan invented", () => {
    const grounding = groundPlan(
      {
        affectedComponents: [{ path: "src/og/components/universe/ChatPanel.tsx", change: "x" }],
        dependencies: ["src/og/lib/persistence.ts"],
        architecture: "ChatPanel delegates to src/og/lib/persistence.ts which owns the store.",
      },
      { files },
    );
    assert.equal(grounding.grounded, false);
    assert.ok(
      grounding.fabricated.some((claim) => claim.raw === "src/og/lib/persistence.ts"),
      "the invented module must be reported as fabricated",
    );
  });

  it("accepts a new file only when the plan marks it as an addition", () => {
    const marked = groundPlan(
      {
        affectedComponents: [
          { path: "src/og/lib/chatStorage.ts", change: "new file wrapping the store" },
        ],
      },
      { files },
    );
    assert.equal(marked.grounded, true);
    assert.equal(marked.claims.find((claim) => claim.raw === "src/og/lib/chatStorage.ts")!.kind, "proposed-new");

    const unmarked = groundPlan(
      { affectedComponents: [{ path: "src/og/lib/chatStorage.ts", change: "wrap the store" }] },
      { files },
    );
    assert.equal(unmarked.grounded, false);
  });

  it("accepts a test file as an addition, because tests are written", () => {
    const grounding = groundPlan(
      { testStrategy: [{ file: "tests/chat-panel-persistence.test.ts", covers: "ChatPanel", asserts: "drafts" }] },
      { files },
    );
    assert.equal(grounding.grounded, true);
    assert.equal(grounding.claims[0].kind, "proposed-new");
  });

  it("rejects a symbol the real module does not have", () => {
    const grounding = groundPlan({ dependencies: ["MediatedStore.saveToCloud"] }, { files });
    assert.equal(grounding.grounded, false);
    assert.match(grounding.fabricated[0].reason, /no declaration of saveToCloud/);
  });

  it("resolves an alias dependency to its real file", () => {
    const grounding = groundPlan({ dependencies: ["@og/lib/conversations.functions"] }, { files });
    assert.equal(grounding.grounded, true);
    assert.equal(grounding.claims[0].path, "src/og/lib/conversations.functions.ts");
    assert.ok(grounding.claims[0].consumers >= 1);
  });
});
