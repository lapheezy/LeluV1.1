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

// 1. resolveModuleSpecifier returns a resolved path for an alias without explicit aliases argument.
test("1. resolveModuleSpecifier returns a resolved path for an alias without explicit aliases argument", () => {
  const result = resolveModuleSpecifier(
    "src/app/scene/Genesis.tsx",
    "@og/components/universe/ChatPanel",
    new Set(["src/og/components/universe/ChatPanel.tsx"])
  );
  assert.strictEqual(result, "src/og/components/universe/ChatPanel.tsx");
});

// 2. resolveModuleSpecifier returns a resolved path for an alias with explicit aliases argument.
test("2. resolveModuleSpecifier returns a resolved path for an alias with explicit aliases argument", () => {
  const result = resolveModuleSpecifier(
    "src/app/scene/Genesis.tsx",
    "@og/components/universe/ChatPanel",
    new Set(["src/og/components/universe/ChatPanel.tsx"]),
    { "@og": "src/og" }
  );
  assert.strictEqual(result, "src/og/components/universe/ChatPanel.tsx");
});

// 3. resolveModuleSpecifier resolves a relative "./b" import.
test("3. resolveModuleSpecifier resolves a relative \"./b\" import", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "./b",
    new Set(["src/b.ts"])
  );
  assert.strictEqual(result, "src/b.ts");
});

// 4. resolveModuleSpecifier resolves a relative "../b" import.
test("4. resolveModuleSpecifier resolves a relative \"../b\" import", () => {
  const result = resolveModuleSpecifier(
    "src/x/a.ts",
    "../b",
    new Set(["src/b.ts"])
  );
  assert.strictEqual(result, "src/b.ts");
});

// 5. resolveModuleSpecifier resolves to an index file when present.
test("5. resolveModuleSpecifier resolves to an index file when present", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "./b",
    new Set(["src/b/index.ts"])
  );
  assert.strictEqual(result, "src/b/index.ts");
});

// 6. resolveModuleSpecifier resolves to a .tsx file when present.
test("6. resolveModuleSpecifier resolves to a .tsx file when present", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "./b",
    new Set(["src/b.tsx"])
  );
  assert.strictEqual(result, "src/b.tsx");
});

// 7. resolveModuleSpecifier returns null for a missing alias target.
test("7. resolveModuleSpecifier returns null for a missing alias target", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "@og/missing",
    new Set(["src/og/other.ts"])
  );
  assert.strictEqual(result, null);
});

// 8. resolveModuleSpecifier returns null for a non‑alias external package.
test("8. resolveModuleSpecifier returns null for a non‑alias external package", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "react",
    new Set(["src/a.ts"])
  );
  assert.strictEqual(result, null);
});

// 9. resolveModuleSpecifier returns null for a missing relative file.
test("9. resolveModuleSpecifier returns null for a missing relative file", () => {
  const result = resolveModuleSpecifier(
    "src/a.ts",
    "./missing",
    new Set(["src/a.ts"])
  );
  assert.strictEqual(result, null);
});

// 10. isAliasSpecifier returns true for a matching alias prefix.
test("10. isAliasSpecifier returns true for a matching alias prefix", () => {
  const result = isAliasSpecifier("@og/components/Chat", { "@og": "src/og" });
  assert.strictEqual(result, true);
});

// 11. isAliasSpecifier returns true when the specifier equals the alias key.
test("11. isAliasSpecifier returns true when the specifier equals the alias key", () => {
  const result = isAliasSpecifier("@og", { "@og": "src/og" });
  assert.strictEqual(result, true);
});

// 12. isAliasSpecifier returns false for a non‑matching alias prefix.
test("12. isAliasSpecifier returns false for a non‑matching alias prefix", () => {
  const result = isAliasSpecifier("@ogx/components", { "@og": "src/og" });
  assert.strictEqual(result, false);
});

// 13. isAliasSpecifier returns false for a specifier that is not an alias.
test("13. isAliasSpecifier returns false for a specifier that is not an alias", () => {
  const result = isAliasSpecifier("react", { "@og": "src/og" });
  assert.strictEqual(result, false);
});

// 14. isAliasSpecifier returns true when one of multiple aliases matches.
test("14. isAliasSpecifier returns true when one of multiple aliases matches", () => {
  const result = isAliasSpecifier("@ui/Button", { "@og": "src/og", "@ui": "src/ui" });
  assert.strictEqual(result, true);
});