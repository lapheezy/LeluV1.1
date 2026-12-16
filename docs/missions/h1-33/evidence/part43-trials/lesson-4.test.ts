import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_IMPORT_ALIASES,
  resolveModuleSpecifier,
  isAliasSpecifier,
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

// 1. resolveModuleSpecifier with alias default resolves correctly
test("1. resolveModuleSpecifier with alias default resolves correctly", () => {
  const result = resolveModuleSpecifier(
    "src/app/scene/Genesis.tsx",
    "@og/components/universe/ChatPanel",
    new Set(["src/og/components/universe/ChatPanel.tsx"])
  );
  assert.strictEqual(result, "src/og/components/universe/ChatPanel.tsx");
});

// 2. resolveModuleSpecifier with explicit alias resolves correctly
test("2. resolveModuleSpecifier with explicit alias resolves correctly", () => {
  const result = resolveModuleSpecifier(
    "src/app/scene/Genesis.tsx",
    "@og/components/universe/ChatPanel",
    new Set(["src/og/components/universe/ChatPanel.tsx"]),
    { "@og": "src/og" }
  );
  assert.strictEqual(result, "src/og/components/universe/ChatPanel.tsx");
});

// 3. resolveModuleSpecifier resolves relative "./b"
test("3. resolveModuleSpecifier resolves relative \"./b\"", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "./b",
    new Set(["src/b.ts"])
  );
  assert.strictEqual(result, "src/b.ts");
});

// 4. resolveModuleSpecifier resolves relative "../b"
test("4. resolveModuleSpecifier resolves relative \"../b\"", () => {
  const result = resolveModuleSpecifier(
    "src/x/a.ts",
    "../b",
    new Set(["src/b.ts"])
  );
  assert.strictEqual(result, "src/b.ts");
});

// 5. resolveModuleSpecifier resolves to index file
test("5. resolveModuleSpecifier resolves to index file", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "./b",
    new Set(["src/b/index.ts"])
  );
  assert.strictEqual(result, "src/b/index.ts");
});

// 6. resolveModuleSpecifier resolves to .tsx file
test("6. resolveModuleSpecifier resolves to .tsx file", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "./b",
    new Set(["src/b.tsx"])
  );
  assert.strictEqual(result, "src/b.tsx");
});

// 7. resolveModuleSpecifier returns null for missing alias target
test("7. resolveModuleSpecifier returns null for missing alias target", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "@og/missing",
    new Set(["src/og/other.ts"])
  );
  assert.strictEqual(result, null);
});

// 8. resolveModuleSpecifier returns null for external package specifier
test("8. resolveModuleSpecifier returns null for external package specifier", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "react",
    new Set(["src/a.ts"])
  );
  assert.strictEqual(result, null);
});

// 9. resolveModuleSpecifier returns null for missing relative file
test("9. resolveModuleSpecifier returns null for missing relative file", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "./missing",
    new Set(["src/a.ts"])
  );
  assert.strictEqual(result, null);
});

// 10. isAliasSpecifier returns true for matching alias prefix
test("10. isAliasSpecifier returns true for matching alias prefix", () => {
  const result = isAliasSpecifier("@og/components/Chat", { "@og": "src/og" });
  assert.strictEqual(result, true);
});

// 11. isAliasSpecifier returns true for exact alias key
test("11. isAliasSpecifier returns true for exact alias key", () => {
  const result = isAliasSpecifier("@og", { "@og": "src/og" });
  assert.strictEqual(result, true);
});

// 12. isAliasSpecifier returns false for non‑matching alias prefix
test("12. isAliasSpecifier returns false for non‑matching alias prefix", () => {
  const result = isAliasSpecifier("@ogx/components", { "@og": "src/og" });
  assert.strictEqual(result, false);
});

// 13. isAliasSpecifier returns false for unrelated specifier
test("13. isAliasSpecifier returns false for unrelated specifier", () => {
  const result = isAliasSpecifier("react", { "@og": "src/og" });
  assert.strictEqual(result, false);
});

// 14. isAliasSpecifier returns true for second alias in map
test("14. isAliasSpecifier returns true for second alias in map", () => {
  const result = isAliasSpecifier("@ui/Button", {
    "@og": "src/og",
    "@ui": "src/ui",
  });
  assert.strictEqual(result, true);
});