import test from "node:test";
import assert from "node:assert/strict";
import { resolveModuleSpecifier, isAliasSpecifier } from "../src/core/selfdev/RepositoryAnalyzers";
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

// 1. resolveModuleSpecifier returns correct path for alias without explicit aliases map
test("1. resolveModuleSpecifier alias without explicit map", () => {
  const result = resolveModuleSpecifier(
    "src/app/scene/Genesis.tsx",
    "@og/components/universe/ChatPanel",
    new Set(["src/og/components/universe/ChatPanel.tsx"])
  );
  assert.equal(result, "src/og/components/universe/ChatPanel.tsx");
});

// 2. resolveModuleSpecifier returns correct path for alias with explicit aliases map
test("2. resolveModuleSpecifier alias with explicit map", () => {
  const result = resolveModuleSpecifier(
    "src/app/scene/Genesis.tsx",
    "@og/components/universe/ChatPanel",
    new Set(["src/og/components/universe/ChatPanel.tsx"]),
    { "@og": "src/og" }
  );
  assert.equal(result, "src/og/components/universe/ChatPanel.tsx");
});

// 3. resolveModuleSpecifier resolves relative "./b" correctly
test("3. resolveModuleSpecifier relative ./b", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "./b",
    new Set(["src/b.ts"])
  );
  assert.equal(result, "src/b.ts");
});

// 4. resolveModuleSpecifier resolves relative "../b" correctly
test("4. resolveModuleSpecifier relative ../b", () => {
  const result = resolveModuleSpecifier(
    "src/x/a.ts",
    "../b",
    new Set(["src/b.ts"])
  );
  assert.equal(result, "src/b.ts");
});

// 5. resolveModuleSpecifier resolves to index file when present
test("5. resolveModuleSpecifier resolves to index file", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "./b",
    new Set(["src/b/index.ts"])
  );
  assert.equal(result, "src/b/index.ts");
});

// 6. resolveModuleSpecifier resolves to .tsx file when present
test("6. resolveModuleSpecifier resolves to .tsx file", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "./b",
    new Set(["src/b.tsx"])
  );
  assert.equal(result, "src/b.tsx");
});

// 7. resolveModuleSpecifier returns null for missing alias target
test("7. resolveModuleSpecifier missing alias target returns null", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "@og/missing",
    new Set(["src/og/other.ts"])
  );
  assert.equal(result, null);
});

// 8. resolveModuleSpecifier returns null for external package specifier
test("8. resolveModuleSpecifier external package returns null", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "react",
    new Set(["src/a.ts"])
  );
  assert.equal(result, null);
});

// 9. resolveModuleSpecifier returns null for missing relative file
test("9. resolveModuleSpecifier missing relative file returns null", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "./missing",
    new Set(["src/a.ts"])
  );
  assert.equal(result, null);
});

// 10. isAliasSpecifier returns true for matching alias prefix
test("10. isAliasSpecifier true for matching alias prefix", () => {
  const result = isAliasSpecifier("@og/components/Chat", { "@og": "src/og" });
  assert.equal(result, true);
});

// 11. isAliasSpecifier returns true when specifier equals alias key
test("11. isAliasSpecifier true when specifier equals alias key", () => {
  const result = isAliasSpecifier("@og", { "@og": "src/og" });
  assert.equal(result, true);
});

// 12. isAliasSpecifier returns false for non‑matching alias prefix
test("12. isAliasSpecifier false for non‑matching alias prefix", () => {
  const result = isAliasSpecifier("@ogx/components", { "@og": "src/og" });
  assert.equal(result, false);
});

// 13. isAliasSpecifier returns false for unrelated package name
test("13. isAliasSpecifier false for unrelated package name", () => {
  const result = isAliasSpecifier("react", { "@og": "src/og" });
  assert.equal(result, false);
});

// 14. isAliasSpecifier returns true for second alias in map
test("14. isAliasSpecifier true for second alias in map", () => {
  const result = isAliasSpecifier("@ui/Button", { "@og": "src/og", "@ui": "src/ui" });
  assert.equal(result, true);
});