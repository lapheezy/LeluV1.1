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

test("resolveModuleSpecifier resolves alias and relative paths correctly", () => {
  // alias without explicit aliases (uses DEFAULT_IMPORT_ALIASES)
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/app/scene/Genesis.tsx",
      "@og/components/universe/ChatPanel",
      new Set(["src/og/components/universe/ChatPanel.tsx"])
    ),
    "src/og/components/universe/ChatPanel.tsx"
  );

  // alias with explicit aliases argument
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/app/scene/Genesis.tsx",
      "@og/components/universe/ChatPanel",
      new Set(["src/og/components/universe/ChatPanel.tsx"]),
      { "@og": "src/og" }
    ),
    "src/og/components/universe/ChatPanel.tsx"
  );

  // simple relative import
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "./b",
      new Set(["src/b.ts"])
    ),
    "src/b.ts"
  );

  // relative import with parent directory navigation
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/x/a.ts",
      "../b",
      new Set(["src/b.ts"])
    ),
    "src/b.ts"
  );

  // resolves to index file
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "./b",
      new Set(["src/b/index.ts"])
    ),
    "src/b/index.ts"
  );

  // resolves to .tsx file
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "./b",
      new Set(["src/b.tsx"])
    ),
    "src/b.tsx"
  );

  // alias not found
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "@og/missing",
      new Set(["src/og/other.ts"])
    ),
    null
  );

  // non‑relative, non‑alias specifier should not resolve
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "react",
      new Set(["src/a.ts"])
    ),
    null
  );

  // missing relative target
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "./missing",
      new Set(["src/a.ts"])
    ),
    null
  );
});

test("isAliasSpecifier correctly identifies alias specifiers", () => {
  // true cases
  assert.strictEqual(
    // @og/components/Chat matches alias @og
    (function () {
      const fn = (import("../src/core/selfdev/RepositoryAnalyzers") as any).isAliasSpecifier;
      return fn("@og/components/Chat", { "@og": "src/og" });
    })(),
    true
  );

  assert.strictEqual(
    (function () {
      const fn = (import("../src/core/selfdev/RepositoryAnalyzers") as any).isAliasSpecifier;
      return fn("@og", { "@og": "src/og" });
    })(),
    true
  );

  // false cases
  assert.strictEqual(
    (function () {
      const fn = (import("../src/core/selfdev/RepositoryAnalyzers") as any).isAliasSpecifier;
      return fn("@ogx/components", { "@og": "src/og" });
    })(),
    false
  );

  assert.strictEqual(
    (function () {
      const fn = (import("../src/core/selfdev/RepositoryAnalyzers") as any).isAliasSpecifier;
      return fn("react", { "@og": "src/og" });
    })(),
    false
  );

  assert.strictEqual(
    (function () {
      const fn = (import("../src/core/selfdev/RepositoryAnalyzers") as any).isAliasSpecifier;
      return fn("@ui/Button", { "@og": "src/og", "@ui": "src/ui" });
    })(),
    true
  );
});