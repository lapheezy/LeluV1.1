import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_IMPORT_ALIASES,
  analyzeRepository,
  buildImportGraph,
  fanInOf,
  resolveModuleSpecifier,
} from "../src/core/selfdev/RepositoryAnalyzers";
import type {
  SourceFile,
  SilentCatchSite,
  PersistenceSite,
  ImportGraph,
  DuplicatedHelper,
  StructuralHotspot,
  RawFinding,
  ImportAliases,
  DetectorCensus,
} from "../src/core/selfdev/RepositoryAnalyzers";

test("resolveModuleSpecifier resolves alias and relative paths correctly", async (t) => {
  // Alias without explicit aliases argument (uses DEFAULT_IMPORT_ALIASES)
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/app/scene/Genesis.tsx",
      "@og/components/universe/ChatPanel",
      new Set(["src/og/components/universe/ChatPanel.tsx"])
    ),
    "src/og/components/universe/ChatPanel.tsx"
  );

  // Alias with explicit aliases argument
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/app/scene/Genesis.tsx",
      "@og/components/universe/ChatPanel",
      new Set(["src/og/components/universe/ChatPanel.tsx"]),
      { "@og": "src/og" }
    ),
    "src/og/components/universe/ChatPanel.tsx"
  );

  // Simple relative import
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "./b",
      new Set(["src/b.ts"])
    ),
    "src/b.ts"
  );

  // Relative import with parent directory navigation
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/x/a.ts",
      "../b",
      new Set(["src/b.ts"])
    ),
    "src/b.ts"
  );

  // Resolve to index file
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "./b",
      new Set(["src/b/index.ts"])
    ),
    "src/b/index.ts"
  );

  // Resolve to .tsx file
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "./b",
      new Set(["src/b.tsx"])
    ),
    "src/b.tsx"
  );

  // Alias specifier not found in known set
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "@og/missing",
      new Set(["src/og/other.ts"])
    ),
    null
  );

  // Non‑relative, non‑alias specifier (external module)
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "react",
      new Set(["src/a.ts"])
    ),
    null
  );

  // Relative specifier that does not exist in known set
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "./missing",
      new Set(["src/a.ts"])
    ),
    null
  );
});

test("isAliasSpecifier correctly identifies alias specifiers", async (t) => {
  // Simple alias match
  assert.strictEqual(
    isAliasSpecifier("@og/components/Chat", { "@og": "src/og" }),
    true
  );

  // Alias specifier exactly the alias key
  assert.strictEqual(
    isAliasSpecifier("@og", { "@og": "src/og" }),
    true
  );

  // Similar prefix but not an alias
  assert.strictEqual(
    isAliasSpecifier("@ogx/components", { "@og": "src/og" }),
    false
  );

  // Non‑alias specifier
  assert.strictEqual(
    isAliasSpecifier("react", { "@og": "src/og" }),
    false
  );

  // Multiple aliases, matching second one
  assert.strictEqual(
    isAliasSpecifier("@ui/Button", { "@og": "src/og", "@ui": "src/ui" }),
    true
  );
});