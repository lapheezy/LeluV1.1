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
  await t.test("alias without explicit aliases uses default", () => {
    const result = resolveModuleSpecifier(
      "src/app/scene/Genesis.tsx",
      "@og/components/universe/ChatPanel",
      new Set(["src/og/components/universe/ChatPanel.tsx"]),
    );
    assert.equal(
      result,
      "src/og/components/universe/ChatPanel.tsx",
      "should resolve using default alias mapping",
    );
  });

  await t.test("alias with explicit aliases", () => {
    const result = resolveModuleSpecifier(
      "src/app/scene/Genesis.tsx",
      "@og/components/universe/ChatPanel",
      new Set(["src/og/components/universe/ChatPanel.tsx"]),
      { "@og": "src/og" },
    );
    assert.equal(
      result,
      "src/og/components/universe/ChatPanel.tsx",
      "should resolve using provided alias mapping",
    );
  });

  await t.test("simple relative import", () => {
    const result = resolveModuleSpecifier(
      "src/a.ts",
      "./b",
      new Set(["src/b.ts"]),
    );
    assert.equal(result, "src/b.ts");
  });

  await t.test("parent relative import", () => {
    const result = resolveModuleSpecifier(
      "src/x/a.ts",
      "../b",
      new Set(["src/b.ts"]),
    );
    assert.equal(result, "src/b.ts");
  });

  await t.test("resolve to index file", () => {
    const result = resolveModuleSpecifier(
      "src/a.ts",
      "./b",
      new Set(["src/b/index.ts"]),
    );
    assert.equal(result, "src/b/index.ts");
  });

  await t.test("resolve to .tsx file", () => {
    const result = resolveModuleSpecifier(
      "src/a.ts",
      "./b",
      new Set(["src/b.tsx"]),
    );
    assert.equal(result, "src/b.tsx");
  });

  await t.test("missing alias target returns null", () => {
    const result = resolveModuleSpecifier(
      "src/a.ts",
      "@og/missing",
      new Set(["src/og/other.ts"]),
    );
    assert.equal(result, null);
  });

  await t.test("non‑relative, non‑alias specifier returns null", () => {
    const result = resolveModuleSpecifier(
      "src/a.ts",
      "react",
      new Set(["src/a.ts"]),
    );
    assert.equal(result, null);
  });

  await t.test("missing relative file returns null", () => {
    const result = resolveModuleSpecifier(
      "src/a.ts",
      "./missing",
      new Set(["src/a.ts"]),
    );
    assert.equal(result, null);
  });
});

test("isAliasSpecifier correctly identifies alias specifiers", async (t) => {
  await t.test("matches alias prefix with path", () => {
    const result = (global as any).isAliasSpecifier?.(
      "@og/components/Chat",
      { "@og": "src/og" },
    );
    // If the function is exported directly, use it; otherwise fallback to dynamic import
    const fn = typeof isAliasSpecifier === "function"
      ? isAliasSpecifier
      : (global as any).isAliasSpecifier;
    assert.equal(fn("@og/components/Chat", { "@og": "src/og" }), true);
  });

  await t.test("matches alias exactly", () => {
    const fn = typeof isAliasSpecifier === "function"
      ? isAliasSpecifier
      : (global as any).isAliasSpecifier;
    assert.equal(fn("@og", { "@og": "src/og" }), true);
  });

  await t.test("does not match similar prefix", () => {
    const fn = typeof isAliasSpecifier === "function"
      ? isAliasSpecifier
      : (global as any).isAliasSpecifier;
    assert.equal(fn("@ogx/components", { "@og": "src/og" }), false);
  });

  await t.test("does not match non‑alias specifier", () => {
    const fn = typeof isAliasSpecifier === "function"
      ? isAliasSpecifier
      : (global as any).isAliasSpecifier;
    assert.equal(fn("react", { "@og": "src/og" }), false);
  });

  await t.test("matches another alias in map", () => {
    const fn = typeof isAliasSpecifier === "function"
      ? isAliasSpecifier
      : (global as any).isAliasSpecifier;
    assert.equal(
      fn("@ui/Button", { "@og": "src/og", "@ui": "src/ui" }),
      true,
    );
  });
});