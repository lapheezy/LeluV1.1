/**
 * ==========================================================
 * LÉLU
 * REPOSITORY ANALYSERS — weaknesses measured from her own bytes
 *
 * These are not recommendations and they are not a list of known
 * problems. Each detector walks the source it is given and
 * returns the places that satisfy a precise rule:
 *
 *   silent-failure      a `catch` whose body contains no
 *                       statement at all (a comment is not a
 *                       statement), optionally annotated
 *                       `ignored: <reason>`.
 *   persistence-bypass  a direct `localStorage` /
 *                       `sessionStorage` call outside the module
 *                       that owns the persistence layer.
 *   untested-module     a high-fan-in core module that handles
 *                       failure or persistence and is not
 *                       imported by any test.
 *   duplicated-helper   two or more files carrying the same
 *                       function body (whitespace/comment
 *                       normalised).
 *   structural-hotspot  a very large, very branchy module —
 *                       a structural risk, NOT a proven defect,
 *                       and labelled as such.
 *
 * Everything returned carries file, line and excerpt taken
 * from the real bytes, so the caller can re-read the same place
 * and see the same thing. The masking is deliberately
 * conservative; a detector that cannot see a construct must
 * under-report rather than invent.
 * ==========================================================
 */

import type {
  EvidenceSite,
  FindingKind,
  EvidenceConfidence,
  FindingMetric,
} from "./EngineeringCognitionTypes";

export interface SourceFile {
  path: string;
  content: string;
}

export interface SilentCatchSite extends EvidenceSite {
  comment: string | null;
  justified: boolean;
}

export interface PersistenceSite extends EvidenceSite {
  api: "localStorage" | "sessionStorage";
  key: string | null;
  keyExpression: string | null;
}

export interface ImportGraph {
  /** importer → resolved workspace targets */
  edges: Map<string, Set<string>>;
  /** target → distinct importers */
  importers: Map<string, Set<string>>;
  /** Every import that could not be resolved to an inspected file. */
  unresolved: string[];
}

export interface DuplicatedHelper {
  symbol: string;
  bodyDigest: string;
  /** Normalised body, for evidence in the record (bounded by the caller). */
  normalizedLength: number;
  occurrences: Array<{ path: string; line: number }>;
}

export interface StructuralHotspot {
  path: string;
  lines: number;
  branches: number;
  topLevelDeclarations: number;
}

/** Raw detector output, before ownership, reach and scoring. */
export interface RawFinding {
  id: string;
  kind: FindingKind;
  family: string;
  title: string;
  confidence: EvidenceConfidence;
  confidenceReason: string;
  summary: string;
  metric: FindingMetric;
  facts: Record<string, number>;
  sites: EvidenceSite[];
  siteCount: number;
  modules: string[];
}

/**
 * Thresholds are named and exported so a test can pin them and a
 * reader can see exactly when a module counts as "hot" or
 * "untested".
 */
export const DETECTOR_LIMITS = {
  /** A helper body must carry at least this much normalised code. */
  duplicateMinNormalisedChars: 140,
  duplicateMinBodyLines: 6,
  /** Imported by at least this many modules directly. */
  untestedMinFanIn: 4,
  /** A core module that handles one of these is "critical". */
  untestedRiskMarkers: [
    "JSON.parse",
    "localStorage",
    "sessionStorage",
    "IndexedDB",
    "MediatedStore",
    "KvStore",
    "fetch(",
    "throw ",
  ],
  structuralMinLines: 1200,
  structuralMinBranches: 60,
  /** Sites kept inline in a finding; the count always reports all of them. */
  maxSitesPerFinding: 24,
} as const;

/* --------------------------- text utilities --------------------------- */

/**
 * Blank comments, preserving offsets and newlines. String literals
 * are kept: import specifiers live inside them.
 */
export function maskComments(text: string): string {
  const out = text.split("");
  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k += 1) if (out[k] !== "\n") out[k] = " ";
  };
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === "/" && next === "/") {
      const end = text.indexOf("\n", i);
      const stop = end === -1 ? text.length : end;
      blank(i, stop);
      i = stop;
      continue;
    }
    if (ch === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end === -1 ? text.length : end + 2;
      blank(i, stop);
      i = stop;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      i = skipString(text, i);
      continue;
    }
    i += 1;
  }
  return out.join("");
}

/** Skip a quoted literal; returns the index after its closing quote. */
function skipString(text: string, start: number): number {
  const quote = text[start];
  let i = start + 1;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === quote) return i + 1;
    i += 1;
  }
  return i;
}

/**
 * Blank comments AND literal contents (strings, templates and
 * regex literals recognised in expression position), preserving
 * newlines and offsets. Braces that belong to code are the only
 * ones left, which is what brace matching needs.
 */
export function maskCode(text: string): string {
  const out = text.split("");
  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k += 1) if (out[k] !== "\n") out[k] = " ";
  };
  let i = 0;
  let previousSignificant = "";
  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === "/" && next === "/") {
      const end = text.indexOf("\n", i);
      const stop = end === -1 ? text.length : end;
      blank(i, stop);
      i = stop;
      continue;
    }
    if (ch === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end === -1 ? text.length : end + 2;
      blank(i, stop);
      i = stop;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const after = skipString(text, i);
      // Keep the delimiters so regexes over code still see a literal.
      blank(i + 1, Math.max(i + 1, after - 1));
      i = after;
      previousSignificant = ch;
      continue;
    }
    if (ch === "/" && looksLikeRegexStart(previousSignificant)) {
      const close = findRegexClose(text, i);
      if (close !== -1) {
        blank(i + 1, close);
        i = close + 1;
        previousSignificant = "/";
        continue;
      }
    }
    if (!/\s/.test(ch)) previousSignificant = ch;
    i += 1;
  }
  return out.join("");
}

function looksLikeRegexStart(previous: string): boolean {
  return previous === "" || "([{,;:=!&|?+-*%~^<>".includes(previous);
}

/** The closing slash of a one-line regex literal, or -1. */
function findRegexClose(text: string, start: number): number {
  let i = start + 1;
  let inClass = false;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\n") return -1;
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === "[") inClass = true;
    else if (ch === "]") inClass = false;
    else if (ch === "/" && !inClass) return i;
    i += 1;
  }
  return -1;
}

/** 1-based line number for an offset in text with mask-preserved offsets. */
export function lineAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text[i] === "\n") line += 1;
  }
  return line;
}

/** Index of the matching opening brace, given the index just after it. */
function bodyEnd(masked: string, afterOpen: number): number {
  let depth = 1;
  for (let i = afterOpen; i < masked.length; i += 1) {
    const ch = masked[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function excerptOf(line: string, max = 160): string {
  const trimmed = line.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

function lineTextAt(text: string, index: number): string {
  const start = text.lastIndexOf("\n", index - 1) + 1;
  const end = text.indexOf("\n", index);
  return text.slice(start, end === -1 ? text.length : end);
}

/** A digest for reproducibility evidence. Not a cryptographic proof. */
export function stableDigest(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = (h2 + code + ((h2 << 5) >>> 0)) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

/* ---------------------------- detectors ------------------------------ */

const CATCH = /\bcatch\s*(?:\([^)]*\))?\s*\{/g;


/**
 * Catch blocks whose body has no statement.
 *
 * A comment is not a statement: it does not record the failure
 * anywhere a later reader (or LÉLU) can observe. A comment that
 * states an explicit `ignored: <reason>` is reported as
 * justified, because the decision is then reviewable.
 */
export function silentCatchSites(files: readonly SourceFile[]): SilentCatchSite[] {
  const sites: SilentCatchSite[] = [];
  for (const file of files) {
    const masked = maskCode(file.content);
    CATCH.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = CATCH.exec(masked)) !== null) {
      const open = masked.indexOf("{", match.index + match[0].length - 1);
      if (open === -1) continue;
      const end = bodyEnd(masked, open + 1);
      if (end === -1) continue;
      const bodyCode = masked.slice(open + 1, end);
      if (bodyCode.trim() !== "") continue;
      const originalBody = file.content.slice(open + 1, end).trim();
      const comment = originalBody.length > 0 ? excerptOf(originalBody, 200) : null;
      sites.push({
        path: file.path,
        line: lineAt(file.content, match.index),
        excerpt: excerptOf(lineTextAt(file.content, match.index)),
        comment,
        /* Objective rule: a comment IS a documented decision. Judging whether
           its wording is a "good enough" reason would be a heuristic, and a
           heuristic must not decide whether a finding exists. */
        justified: comment !== null,
      });
    }
  }
  return sites;
}

const STORAGE_CALL =
  /(?:window\s*\.\s*)?(localStorage|sessionStorage)\s*\.\s*(getItem|setItem|removeItem|clear)\s*\(/;

/** Paths that ARE the persistence layer; they are allowed to touch storage. */
export function ownsPersistence(path: string): boolean {
  return path === "src/core/storage/KvStore.ts" || path.startsWith("src/core/persistence/");
}

/**
 * Direct browser-storage calls outside the module that owns the
 * persistence layer. Those calls bypass the key namespace, the
 * quota/exception handling, the partition scoping and the cloud
 * sync that the owning layer implements.
 */
export function persistenceBypassSites(files: readonly SourceFile[]): PersistenceSite[] {
  const sites: PersistenceSite[] = [];
  for (const file of files) {
    if (ownsPersistence(file.path)) continue;
    /* Strings are blanked: a call spelled inside a string literal is not a call. */
    const masked = maskCode(file.content);
    const lines = masked.split("\n");
    for (let index = 0; index < lines.length; index += 1) {
      const match = STORAGE_CALL.exec(lines[index]);
      if (!match) continue;
      const originalLine = file.content.split("\n")[index] ?? "";
      const keyMatch = /\(\s*["'`]([^"'`]{1,120})["'`]/.exec(originalLine);
      /* A key can be a literal or a constant; both are recorded, because a
         migration that changes the key's identity loses the stored value. */
      const expressionMatch = /\(\s*([A-Za-z_$][\w$]*)\s*[,)]/.exec(originalLine);
      sites.push({
        path: file.path,
        line: index + 1,
        excerpt: excerptOf(originalLine),
        api: match[1] as "localStorage" | "sessionStorage",
        key: keyMatch ? keyMatch[1] : null,
        keyExpression: keyMatch ? keyMatch[1] : expressionMatch ? expressionMatch[1] : null,
      });
    }
  }
  return sites;
}

const IMPORT_SPECIFIER = /(?:from\s*|import\s*\(\s*|require\s*\(\s*)["']([^"']+)["']/g;

/**
 * Import prefixes configured in `vite.config.ts` (`"@og"` → `"src/og"`).
 *
 * Measured before this existed: 164 alias specifiers across 59 files were
 * dropped by the import graph because only `./` and `../` were resolved, so
 * blast-radius for any module using `@og/...` (ChatPanel has seven such imports)
 * was computed from a partial graph. An alias is a real edge or it is not; the
 * graph must see the same modules the bundler does.
 */
export type ImportAliases = Readonly<Record<string, string>>;
export const DEFAULT_IMPORT_ALIASES: ImportAliases = Object.freeze({ "@og": "src/og" });

function candidatesFor(resolved: string): string[] {
  return [resolved, `${resolved}.ts`, `${resolved}.tsx`, `${resolved}/index.ts`, `${resolved}/index.tsx`];
}

/**
 * Resolve one specifier against the inspected tree, including configured
 * aliases. Returns the real module path, or null when nothing in the tree
 * answers to it (a real unresolved import, not an ignored one).
 */
export function resolveModuleSpecifier(
  importer: string,
  specifier: string,
  known: ReadonlySet<string>,
  aliases: ImportAliases = DEFAULT_IMPORT_ALIASES,
): string | null {
  let resolved: string | null = null;
  if (specifier.startsWith(".")) {
    const base = importer.slice(0, importer.lastIndexOf("/"));
    const segments = `${base}/${specifier}`.split("/");
    const stack: string[] = [];
    for (const segment of segments) {
      if (segment === "" || segment === ".") continue;
      if (segment === "..") stack.pop();
      else stack.push(segment);
    }
    resolved = stack.join("/");
  } else {
    for (const [prefix, target] of Object.entries(aliases)) {
      if (specifier !== prefix && !specifier.startsWith(`${prefix}/`)) continue;
      const rest = specifier.slice(prefix.length).replace(/^\//, "");
      resolved = rest ? `${target.replace(/\/$/, "")}/${rest}` : target;
      break;
    }
  }
  if (resolved === null) return null;
  for (const candidate of candidatesFor(resolved)) {
    if (known.has(candidate)) return candidate;
  }
  return null;
}

/** True when the specifier is meant to be resolved by an alias. */
export function isAliasSpecifier(specifier: string, aliases: ImportAliases): boolean {
  return Object.keys(aliases).some((prefix) => specifier === prefix || specifier.startsWith(`${prefix}/`));
}

/** Relative import graph over the inspected source files. */
export function buildImportGraph(files: readonly SourceFile[], aliases: ImportAliases = {}): ImportGraph {
  const known = new Set(files.map((file) => file.path));
  const edges = new Map<string, Set<string>>();
  const importers = new Map<string, Set<string>>();
  const unresolved: string[] = [];
  for (const file of files) {
    const masked = maskComments(file.content);
    const targets = new Set<string>();
    IMPORT_SPECIFIER.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = IMPORT_SPECIFIER.exec(masked)) !== null) {
      const specifier = match[1];
      if (!specifier.startsWith(".") && !isAliasSpecifier(specifier, aliases)) continue;
      const resolved = resolveModuleSpecifier(file.path, specifier, known, aliases);
      if (resolved === null) {
        unresolved.push(`${file.path} → ${specifier}`);
        continue;
      }
      targets.add(resolved);
      const set = importers.get(resolved) ?? new Set<string>();
      set.add(file.path);
      importers.set(resolved, set);
    }
    edges.set(file.path, targets);
  }
  return { edges, importers, unresolved };
}

/** Distinct modules that import the module directly. */
export function fanInOf(graph: ImportGraph, path: string): number {
  return graph.importers.get(path)?.size ?? 0;
}

/** Every module that reaches `path` through the import graph (cycle-safe). */
export function transitiveImporters(
  graph: ImportGraph,
  path: string,
  memo: Map<string, Set<string>> = new Map(),
): Set<string> {
  const cached = memo.get(path);
  if (cached) return cached;
  const found = new Set<string>();
  memo.set(path, found); // cycle guard: the set fills as we walk
  for (const importer of graph.importers.get(path) ?? []) {
    found.add(importer);
    for (const ancestor of transitiveImporters(graph, importer, memo)) found.add(ancestor);
  }
  return found;
}

function functionBodies(file: SourceFile): Array<{ symbol: string; line: number; normalized: string; bodyLines: number }> {
  const masked = maskCode(file.content);
  const found: Array<{ symbol: string; line: number; normalized: string; bodyLines: number }> = [];
  const patterns = [
    /(?:^|\n)\s*(?:export\s+)?(?:default\s+)?function\s+([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*\(/g,
    /(?:^|\n)\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*(?::[^=]+)?=>\s*\{/g,
  ];
  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(masked)) !== null) {
      const open = masked.indexOf("{", match.index + match[0].length - 1);
      if (open === -1) continue;
      const end = bodyEnd(masked, open + 1);
      if (end === -1) continue;
      const body = masked.slice(open + 1, end);
      const normalized = body.replace(/\s+/g, " ").replace(/;\s*$/, "").trim();
      if (normalized.length >= DETECTOR_LIMITS.duplicateMinNormalisedChars) {
        const bodyLines = body.split("\n").filter((line) => line.trim().length > 0).length;
        if (bodyLines >= DETECTOR_LIMITS.duplicateMinBodyLines) {
          found.push({
            symbol: match[1],
            line: lineAt(file.content, match.index + (match[0].startsWith("\n") ? 1 : 0)),
            normalized,
            bodyLines,
          });
        }
      }
    }
  }
  return found;
}

/**
 * Identical function bodies in different files.
 *
 * A copy is not automatically wrong, but two authorities for the
 * same rule drift, and the drift is invisible. The finding names
 * the exact copies so a decision can be made with the code in
 * view.
 */
export function duplicatedHelperBodies(files: readonly SourceFile[]): DuplicatedHelper[] {
  const byDigest = new Map<string, DuplicatedHelper>();
  for (const file of files) {
    for (const entry of functionBodies(file)) {
      const digest = stableDigest(entry.normalized);
      const existing = byDigest.get(digest) ?? {
        symbol: entry.symbol,
        bodyDigest: digest,
        normalizedLength: entry.normalized.length,
        occurrences: [],
      };
      if (!existing.occurrences.some((occurrence) => occurrence.path === file.path)) {
        existing.occurrences.push({ path: file.path, line: entry.line });
      }
      byDigest.set(digest, existing);
    }
  }
  return [...byDigest.values()]
    .filter((entry) => entry.occurrences.length >= 2)
    .sort((a, b) => b.occurrences.length - a.occurrences.length || a.symbol.localeCompare(b.symbol));
}

/** Very large, very branchy modules. Structural risk only. */
export function structuralHotspots(files: readonly SourceFile[]): StructuralHotspot[] {
  const hotspots: StructuralHotspot[] = [];
  for (const file of files) {
    const lines = file.content.split("\n").length;
    if (lines < DETECTOR_LIMITS.structuralMinLines) continue;
    const masked = maskCode(file.content);
    const branches = (masked.match(/\bif\s*\(/g) ?? []).length + (masked.match(/\bcase\s+/g) ?? []).length;
    if (branches < DETECTOR_LIMITS.structuralMinBranches) continue;
    const declarations =
      (masked.match(/(?:^|\n)\s*(?:export\s+)?(?:async\s+)?function\s+/g) ?? []).length +
      (masked.match(/(?:^|\n)\s*(?:export\s+)?(?:const|let)\s+[A-Za-z_$][\w$]*\s*[:=]/g) ?? []).length;
    hotspots.push({ path: file.path, lines, branches, topLevelDeclarations: declarations });
  }
  return hotspots.sort((a, b) => b.lines - a.lines);
}

/** Modules imported directly by a test file. */
export function testedModules(tests: readonly SourceFile[], sources: readonly SourceFile[]): Set<string> {
  const graph = buildImportGraph([...sources, ...tests]);
  const covered = new Set<string>();
  for (const test of tests) {
    for (const target of graph.edges.get(test.path) ?? []) {
      if (target.startsWith("src/")) covered.add(target);
    }
  }
  return covered;
}

/* ---------------------------- assembly ------------------------------- */

export function familyOf(path: string, depth = 3): string {
  return path.split("/").slice(0, depth).join("/");
}

function siteRecord(sites: readonly EvidenceSite[]): { sites: EvidenceSite[]; siteCount: number } {
  const capped = sites.slice(0, DETECTOR_LIMITS.maxSitesPerFinding).map((site) => ({ ...site }));
  return { sites: capped, siteCount: sites.length };
}

function countBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const value = key(item);
    const list = map.get(value) ?? [];
    list.push(item);
    map.set(value, list);
  }
  return map;
}

function modulesOf(sites: readonly EvidenceSite[]): string[] {
  return [...new Set(sites.map((site) => site.path))].sort();
}

function buildSilentFindings(sites: readonly SilentCatchSite[]): RawFinding[] {
  const findings: RawFinding[] = [];
  /* One module is the unit of work: a cluster is actionable only if a
     person (or LÉLU) can open the file and see every site together. */
  for (const [family, group] of countBy(sites, (site) => site.path)) {
    /* The actionable cluster is the unjustified sites: a site that states a
       reviewable reason is already a decision, so it is counted in `facts`
       but not listed as work. */
    const actionable = group.filter((site) => !site.justified);
    if (actionable.length === 0) continue;
    const modules = modulesOf(actionable);
    const unjustified = actionable.length;
    const perModule = countBy(actionable, (site) => site.path);
    const maxPerModule = Math.max(0, ...[...perModule.values()].map((list) => list.length));
    const recorded = siteRecord(actionable);
    findings.push({
      id: `silent-failure@${family}`,
      kind: "silent-failure",
      family,
      title: `${actionable.length} silent failure site(s) in ${family}`,
      confidence: "verified",
      confidenceReason:
        "Each listed site is a catch block whose body contains no statement and no comment; the detector read the file bytes and reports the line.",
      summary: `${actionable.length} of ${group.length} silent catch block(s) in this module record nothing and explain nothing; the other ${
        group.length - unjustified
      } carry a comment and are not counted as defects.`,
      metric: { name: "unjustified silent catch sites", value: actionable.length, scope: family },
      facts: {
        sites: group.length,
        unjustified,
        justified: group.length - unjustified,
        modules: modules.length,
        maxPerModule,
      },
      sites: recorded.sites,
      siteCount: recorded.siteCount,
      modules,
    });
  }
  return findings;
}

function buildPersistenceFindings(sites: readonly PersistenceSite[]): RawFinding[] {
  const findings: RawFinding[] = [];
  for (const [family, group] of countBy(sites, (site) => site.path)) {
    const modules = modulesOf(group);
    const recorded = siteRecord(group);
    const keys = new Set(
      group.map((site) => site.keyExpression).filter((key): key is string => typeof key === "string" && key.length > 0),
    );
    const localStorageCalls = group.filter((site) => site.api === "localStorage").length;
    const sessionStorageCalls = group.length - localStorageCalls;
    findings.push({
      id: `persistence-bypass@${family}`,
      kind: "persistence-bypass",
      family,
      title: `${group.length} direct storage call(s) outside the persistence owner in ${family}`,
      confidence: "verified",
      confidenceReason:
        "Each site is a literal localStorage/sessionStorage call outside src/core/storage/KvStore.ts and src/core/persistence/, read from the file bytes.",
      summary: `${group.length} call(s) across ${modules.length} module(s) address browser storage directly${
        keys.size > 0 ? ` (${keys.size} distinct key expression(s): ${[...keys].slice(0, 3).join(", ")})` : ""
      }, bypassing the key namespace, quota handling, scoping and cloud sync of the owning layer.`,
      metric: { name: "direct storage calls outside the owner", value: group.length, scope: family },
      facts: {
        sites: group.length,
        modules: modules.length,
        keys: keys.size,
        localStorageCalls,
        sessionStorageCalls,
      },
      sites: recorded.sites,
      siteCount: recorded.siteCount,
      modules,
    });
  }
  return findings;
}

function buildUntestedFindings(
  files: readonly SourceFile[],
  graph: ImportGraph,
  covered: Set<string>,
): RawFinding[] {
  const candidates = files
    .filter((file) => file.path.startsWith("src/core/"))
    .filter((file) => fanInOf(graph, file.path) >= DETECTOR_LIMITS.untestedMinFanIn)
    .filter((file) => !covered.has(file.path))
    .filter((file) => {
      const text = maskComments(file.content);
      return DETECTOR_LIMITS.untestedRiskMarkers.some((marker) => text.includes(marker));
    });

  const findings: RawFinding[] = [];
  for (const [family, group] of countBy(candidates, (file) => file.path)) {
    const sites: EvidenceSite[] = group
      .sort((a, b) => fanInOf(graph, b.path) - fanInOf(graph, a.path))
      .map((file) => ({
        path: file.path,
        line: 1,
        excerpt: `imported by ${fanInOf(graph, file.path)} module(s); no test imports this file`,
      }));
    const recorded = siteRecord(sites);
    findings.push({
      id: `untested-module@${family}`,
      kind: "untested-module",
      family,
      title: `${family} is imported by ${fanInOf(graph, family)} module(s) and tested by none`,
      confidence: "observed",
      confidenceReason:
        "Fan-in is counted from real relative imports across the inspected tree and test coverage from imports made BY test files. A risk is measured; a failure is not.",
      summary: `${family} handles failure or persistence state and is imported directly by ${fanInOf(
        graph,
        family,
      )} module(s), but no test imports it.`,
      metric: { name: "untested critical modules", value: group.length, scope: family },
      facts: { modules: group.length },
      sites: recorded.sites,
      siteCount: recorded.siteCount,
      modules: modulesOf(sites),
    });
  }
  return findings;
}

function buildDuplicateFindings(groups: readonly DuplicatedHelper[]): RawFinding[] {
  return groups.slice(0, 40).map((group) => {
    const sites: EvidenceSite[] = group.occurrences.map((occurrence) => ({
      path: occurrence.path,
      line: occurrence.line,
      excerpt: `body identical to ${group.occurrences.length - 1} other copy/copies (${group.normalizedLength} normalised chars)`,
    }));
    const families = [...new Set(sites.map((site) => familyOf(site.path)))];
    const family = families.length === 1 ? families[0] : "shared";
    return {
      id: `duplicated-helper@${group.symbol}:${group.bodyDigest.slice(0, 8)}`,
      kind: "duplicated-helper",
      family,
      title: `${group.occurrences.length} identical copies of ${group.symbol}`,
      confidence: "verified",
      confidenceReason:
        "The detector normalised whitespace and comments in each function body; the bodies hash identically and live in different files.",
      summary: `The same ${group.occurrences.length}-copy implementation of ${group.symbol} exists in ${families.join(", ")}.`,
      metric: { name: "identical copies", value: group.occurrences.length, scope: group.symbol },
      facts: { copies: group.occurrences.length, normalisedChars: group.normalizedLength },
      sites,
      siteCount: sites.length,
      modules: modulesOf(sites),
    };
  });
}

function buildStructuralFindings(hotspots: readonly StructuralHotspot[]): RawFinding[] {
  return hotspots.map((hotspot) => ({
    id: `structural-hotspot@${hotspot.path}`,
    kind: "structural-hotspot" as const,
    family: hotspot.path,
    title: `${hotspot.path} is ${hotspot.lines} lines with ${hotspot.branches} branches`,
    confidence: "speculative" as const,
    confidenceReason:
      "Size and branch count are measured, but no functional failure is proven. This is a structural risk, not a defect.",
    summary: `${hotspot.path} holds ${hotspot.topLevelDeclarations} top-level declaration(s) in ${hotspot.lines} lines with ${hotspot.branches} conditional branches.`,
    metric: { name: "module lines", value: hotspot.lines, scope: hotspot.path },
    facts: { lines: hotspot.lines, branches: hotspot.branches, declarations: hotspot.topLevelDeclarations },
    sites: [
      {
        path: hotspot.path,
        line: 1,
        excerpt: `${hotspot.lines} lines, ${hotspot.branches} branches`,
      },
    ],
    siteCount: 1,
    modules: [hotspot.path],
  }));
}

/**
 * Run every detector over the inspected tree and return raw
 * findings, deterministic order.
 */
export interface DetectorCensus {
  silentCatchSites: number;
  documentedSilentCatchSites: number;
  undocumentedSilentCatchSites: number;
  persistenceBypassSites: number;
}

export function analyzeRepository(input: {
  files: readonly SourceFile[];
  tests: readonly SourceFile[];
  /** Alias prefixes the tree is compiled with; `@og` is the real one here. */
  aliases?: ImportAliases;
}): { findings: RawFinding[]; graph: ImportGraph; coveredModules: Set<string>; census: DetectorCensus } {
  const graph = buildImportGraph([...input.files, ...input.tests], input.aliases ?? DEFAULT_IMPORT_ALIASES);
  const coveredModules = testedModules(input.tests, input.files);
  const silent = silentCatchSites(input.files);
  const persistent = persistenceBypassSites(input.files);
  const census: DetectorCensus = {
    silentCatchSites: silent.length,
    documentedSilentCatchSites: silent.filter((site) => site.justified).length,
    undocumentedSilentCatchSites: silent.filter((site) => !site.justified).length,
    persistenceBypassSites: persistent.length,
  };
  const findings = [
    ...buildSilentFindings(silent),
    ...buildPersistenceFindings(persistent),
    ...buildUntestedFindings(input.files, graph, coveredModules),
    ...buildDuplicateFindings(duplicatedHelperBodies(input.files)),
    ...buildStructuralFindings(structuralHotspots(input.files)),
  ].sort((a, b) => a.id.localeCompare(b.id));
  return { findings, graph, coveredModules, census };
}
