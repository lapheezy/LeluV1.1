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

  // resolves to index file when present
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "./b",
      new Set(["src/b/index.ts"])
    ),
    "src/b/index.ts"
  );

  // resolves to .tsx file when present
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "./b",
      new Set(["src/b.tsx"])
    ),
    "src/b.tsx"
  );

  // unknown alias specifier returns null
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "@og/missing",
      new Set(["src/og/other.ts"])
    ),
    null
  );

  // non‑relative, non‑alias specifier (e.g., external package) returns null
  assert.strictEqual(
    resolveModuleSpecifier(
      "src/a.ts",
      "react",
      new Set(["src/a.ts"])
    ),
    null
  );

  // missing relative target returns null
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
  // true when specifier starts with a known alias
  assert.strictEqual(
    // @ts-ignore – function is imported from the module under test
    isAliasSpecifier("@og/components/Chat", { "@og": "src/og" }),
    true
  );

  // true when specifier is exactly the alias key
  assert.strictEqual(
    // @ts-ignore
    isAliasSpecifier("@og", { "@og": "src/og" }),
    true
  );

  // false when specifier starts with a similar but different alias
  assert.strictEqual(
    // @ts-ignore
    isAliasSpecifier("@ogx/components", { "@og": "src/og" }),
    false
  );

  // false for non‑alias specifiers
  assert.strictEqual(
    // @ts-ignore
    isAliasSpecifier("react", { "@og": "src/og" }),
    false
  );

  // true when one of multiple aliases matches
  assert.strictEqual(
    // @ts-ignore
    isAliasSpecifier("@ui/Button", { "@og": "src/og", "@ui": "src/ui" }),
    true
  );
});