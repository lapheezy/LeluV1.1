/**
 * ==========================================================
 * LÉLU — PLAN GROUNDING
 *
 * H1.7 measured the gap: her plan named `src/og/lib/persistence.ts`,
 * a module that does not exist, and nothing in the pipeline could
 * tell the difference between that and `src/core/persistence/
 * MediatedStore.ts`. Implementation happened to recover because
 * she read the file before editing, but the *plan* was wrong.
 *
 * This module makes every claim in a plan checkable against the
 * real tree before implementation begins. A claim is one of:
 *
 *   existing-file      the path is in the inspected tree
 *   existing-export    the file is real AND exports the symbol
 *   proposed-new       a file she intends to add (parent dir real)
 *   unresolved         asserted as real, but nothing answers to it
 *
 * `unresolved` is the one that matters: it is reported as
 * fabricated, never silently upgraded to fact. New files are
 * allowed, but only when they are marked as additions.
 *
 * No filesystem access here — callers pass the inspected tree, so
 * this runs identically in the browser, in Node and in tests.
 * ==========================================================
 */

import {
  DEFAULT_IMPORT_ALIASES,
  resolveModuleSpecifier,
  type ImportAliases,
  type SourceFile,
} from "./RepositoryAnalyzers";

export type ClaimKind = "existing-file" | "existing-export" | "proposed-new" | "unresolved";

export type ClaimSource =
  | "affectedComponents"
  | "dependencies"
  | "testStrategy"
  | "sequence"
  | "prose";

export interface PlanClaim {
  id: string;
  source: ClaimSource;
  raw: string;
  kind: ClaimKind;
  /** The real path the claim resolves to, when one exists. */
  path: string | null;
  /** The symbol the plan says it will use from that path. */
  symbol: string | null;
  /** Lines in the tree that support the classification. */
  evidence: string[];
  /** Direct importers of the resolved module (0 for a proposed file). */
  consumers: number;
  reason: string;
}

export interface PlanGroundingSummary {
  existingFile: number;
  existingExport: number;
  proposedNew: number;
  unresolved: number;
}

export interface PlanGrounding {
  claims: PlanClaim[];
  summary: PlanGroundingSummary;
  /** Claims asserted as real that nothing in the tree answers to. */
  fabricated: PlanClaim[];
  /** True only when nothing is unresolved. */
  grounded: boolean;
  aliases: ImportAliases;
}

const PATH_LIKE = /(?:^|[\s"'(])((?:src|tests|plugins|scripts|docs)\/[\w./@-]+\.(?:ts|tsx|json|md))/g;
const ALIAS_LIKE = /(?:^|[\s"'(])(@[\w-]+\/[\w./@-]+)/g;
const SYMBOL_LIKE = /\b([A-Z][A-Za-z0-9_]*)\.([a-zA-Z_][A-Za-z0-9_]*)\b/g;

/** Exported top-level names of one source file. */
export function exportedSymbols(content: string): Set<string> {
  const symbols = new Set<string>();
  const declaration =
    /export\s+(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:function|class|const|let|var|interface|type|enum)\s+([A-Za-z_][A-Za-z0-9_]*)/g;
  let match: RegExpExecArray | null;
  while ((match = declaration.exec(content)) !== null) symbols.add(match[1]);
  const list = /export\s*\{([^}]*)\}/g;
  while ((match = list.exec(content)) !== null) {
    for (const part of match[1].split(",")) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) symbols.add(name);
    }
  }
  if (/export\s+default\b/.test(content)) symbols.add("default");
  return symbols;
}

function lineOf(content: string, index: number): number {
  return content.slice(0, index).split("\n").length;
}

/** Where a path is imported from, with line numbers. */
function importersOf(files: readonly SourceFile[], target: string): string[] {
  const found: string[] = [];
  for (const file of files) {
    if (file.path === target) continue;
    const content = file.content;
    const relative = target.split("/").pop()?.replace(/\.(ts|tsx)$/, "") ?? target;
    const pattern = new RegExp(`from\\s+"[^"]*${relative.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`);
    const match = pattern.exec(content);
    if (match) found.push(`${file.path}:${lineOf(content, match.index)}`);
  }
  return found;
}

interface Extracted {
  raw: string;
  source: ClaimSource;
  symbol: string | null;
}

const isProposedLanguage = (raw: string): boolean =>
  /\b(new file|new module|proposed|will create|to be created|wrapper module|add a module)\b/i.test(raw);

function extract(plan: unknown): Extracted[] {
  const claims: Extracted[] = [];
  const seen = new Set<string>();
  const push = (raw: string, source: ClaimSource, symbol: string | null = null): void => {
    const key = `${source}:${raw}:${symbol ?? ""}`;
    if (!raw || seen.has(key)) return;
    seen.add(key);
    claims.push({ raw, source, symbol });
  };

  const walk = (value: unknown, source: ClaimSource): void => {
    if (typeof value === "string") {
      PATH_LIKE.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = PATH_LIKE.exec(value)) !== null) push(match[1], source);
      ALIAS_LIKE.lastIndex = 0;
      while ((match = ALIAS_LIKE.exec(value)) !== null) push(match[1], source);
      SYMBOL_LIKE.lastIndex = 0;
      while ((match = SYMBOL_LIKE.exec(value)) !== null) {
        const member = match[2];
        const before = match.index === 0 ? "" : value[match.index - 1];
        /* "…/MediatedStore.ts" is a file name, not a member access, and
           "src/Foo" already produced its own path claim. */
        if (["ts", "tsx", "json", "md"].includes(member) || before === "/") continue;
        push(`${match[1]}.${member}`, source, `${match[1]}.${member}`);
      }
      if (isProposedLanguage(value)) {
        PATH_LIKE.lastIndex = 0;
        while ((match = PATH_LIKE.exec(value)) !== null) {
          const raw = match[1];
          push(`${raw}::proposed`, source);
        }
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const entry of value) walk(entry, source);
      return;
    }
    if (value && typeof value === "object") {
      const record = value as Record<string, unknown>;
      const componentPath = record.path;
      if (typeof componentPath === "string" && componentPath.includes("/")) {
        push(`${componentPath}${isProposedLanguage(JSON.stringify(record)) ? "::proposed" : ""}`, "affectedComponents");
      }
      for (const [key, entry] of Object.entries(record)) {
        if (key === "path") continue;
        walk(entry, source);
      }
    }
  };

  if (plan && typeof plan === "object") {
    const record = plan as Record<string, unknown>;
    for (const [key, value] of Object.entries(record)) {
      const source: ClaimSource =
        key === "dependencies"
          ? "dependencies"
          : key === "affectedComponents"
            ? "affectedComponents"
            : key === "testStrategy"
              ? "testStrategy"
              : key === "sequence"
                ? "sequence"
                : "prose";
      walk(value, source);
    }
  }
  return claims;
}

/**
 * Classify every file, alias and symbol a plan relies on.
 *
 * `proposed` is honoured only when the plan says so or the path is a test
 * file (tests are written, not discovered); anything else that does not
 * exist is reported as unresolved.
 */
export function groundPlan(
  plan: unknown,
  input: { files: readonly SourceFile[]; aliases?: ImportAliases },
): PlanGrounding {
  const aliases = input.aliases ?? DEFAULT_IMPORT_ALIASES;
  const files = input.files;
  const known = new Set(files.map((file) => file.path));
  const directories = new Set<string>();
  for (const file of files) {
    const parts = file.path.split("/");
    for (let index = 1; index <= parts.length - 1; index += 1) directories.add(parts.slice(0, index).join("/"));
  }
  const byPath = new Map(files.map((file) => [file.path, file]));

  const claims: PlanClaim[] = [];
  const summary: PlanGroundingSummary = { existingFile: 0, existingExport: 0, proposedNew: 0, unresolved: 0 };

  for (const extracted of extract(plan)) {
    const explicitProposed = extracted.raw.endsWith("::proposed");
    const raw = extracted.raw.replace(/::proposed$/, "");
    const isPathLike = /\.(ts|tsx|json|md)$/.test(raw) || raw.startsWith("@");
    const claim: PlanClaim = {
      id: `claim-${claims.length}`,
      source: extracted.source,
      raw,
      kind: "unresolved",
      path: null,
      symbol: extracted.symbol,
      evidence: [],
      consumers: 0,
      reason: "",
    };

    if (isPathLike) {
      const resolved = raw.startsWith("@")
        ? resolveModuleSpecifier("src/index.ts", raw, known, aliases)
        : known.has(raw)
          ? raw
          : resolveModuleSpecifier("src/index.ts", `./${raw}`, known, aliases);
      if (resolved) {
        const file = byPath.get(resolved)!;
        claim.path = resolved;
        claim.consumers = importersOf(files, resolved).length;
        const symbols = exportedSymbols(file.content);
        claim.evidence = importersOf(files, resolved).slice(0, 3);
        if (extracted.symbol) {
          const [, name] = extracted.symbol.split(".");
          if (symbols.has(name)) {
            claim.kind = "existing-export";
            claim.evidence.push(`${resolved}: exports ${name}`);
            claim.reason = `${resolved} exists and exports ${name}; ${claim.consumers} module(s) import it.`;
          } else {
            claim.kind = "unresolved";
            claim.reason = `${resolved} exists but does not export ${name}.`;
          }
        } else {
          claim.kind = "existing-file";
          claim.reason = `${resolved} exists; ${claim.consumers} module(s) import it.`;
        }
      } else {
        const parent = raw.split("/").slice(0, -1).join("/");
        const parentExists = directories.has(parent);
        const isTest = raw.startsWith("tests/");
        if (explicitProposed || isTest) {
          claim.kind = "proposed-new";
          claim.path = raw;
          claim.reason = isTest
            ? "A test file is written, not discovered; recorded as an addition."
            : "Marked by the plan as a new file; recorded as an addition, not as an existing module.";
        } else if (parentExists) {
          claim.kind = "unresolved";
          claim.reason = `${raw} does not exist. The directory does exist, so this is a new module — mark it as proposed or drop it.`;
        } else {
          claim.kind = "unresolved";
          claim.reason = `${raw} does not exist and neither does ${parent || "(its directory)"}.`;
        }
      }
    } else if (extracted.symbol) {
      /* Symbol-only claim: `Symbol.method`. Resolve the class by name across files. */
      const [ownerName, member] = extracted.symbol.split(".");
      const owners = files.filter((file) => exportedSymbols(file.content).has(ownerName));
      claim.symbol = extracted.symbol;
      claim.evidence = owners.slice(0, 3).map((file) => `${file.path}: exports ${ownerName}`);
      if (owners.length === 0) {
        claim.kind = "unresolved";
        claim.reason = `No module exports ${ownerName}.`;
      } else {
        const declaresMember = owners.some((file) =>
          new RegExp(`(?:get|set|public|private|readonly)?\\s*${member}\\s*[(<:=]`).test(file.content),
        );
        claim.kind = declaresMember ? "existing-export" : "unresolved";
        claim.path = owners[0].path;
        claim.reason = declaresMember
          ? `${ownerName}.${member} is declared in ${owners[0].path}.`
          : `${ownerName} exists but no declaration of ${member} was found.`;
      }
    } else {
      claim.kind = "proposed-new";
      claim.reason = "Not a path or symbol; treated as prose.";
    }

    summary[
      claim.kind === "existing-file"
        ? "existingFile"
        : claim.kind === "existing-export"
          ? "existingExport"
          : claim.kind === "proposed-new"
            ? "proposedNew"
            : "unresolved"
    ] += 1;
    claims.push(claim);
  }

  const fabricated = claims.filter((claim) => claim.kind === "unresolved");
  return { claims, summary, fabricated, grounded: fabricated.length === 0, aliases };
}
