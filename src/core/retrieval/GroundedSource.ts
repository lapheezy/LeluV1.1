/**
 * ==========================================================
 * GROUNDED SOURCE RETRIEVAL (H1.14)
 *
 * H1.13 measured a specific, repeatable failure: LÉLU quoted
 * `const spec = variantById(variantId);` exactly and placed it
 * on line 502, then on line 52, with line 452 printed in the
 * prompt in front of her. Quoting text is easy; numbering it is
 * not. So the system numbers it.
 *
 * This layer answers "where is this, exactly, in this
 * repository state?" and refuses to answer when the question
 * does not have one answer:
 *
 *   - every span carries the repository commit, the file's own
 *     digest, exact offsets, the verbatim text, the enclosing
 *     symbol and AST context, the method used and a confidence;
 *   - a quote that appears twice returns BOTH candidates and
 *     says `multiple` — it never picks one;
 *   - a symbol declared twice returns `ambiguous-symbol`;
 *   - a span whose file changed or whose text moved is `stale`
 *     and must be retrieved again;
 *   - `verifySpan()` re-checks the span against the working
 *     tree immediately before a mutation.
 *
 * It does not interpret code and does not write replacements.
 * Meaning stays with her; arithmetic stays here.
 *
 * Existing pieces it reuses rather than duplicates:
 *   RepositoryAnalyzers.maskCode  — comment/string masking
 *   RepositoryAnalyzers.stableDigest — content identity
 *   the project's own `typescript` dependency — AST and spans
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import ts from "typescript";

/** The repository state a span belongs to. Line numbers are meaningless without it. */
export interface RepositoryIdentity {
  root: string;
  commit: string;
  dirty: boolean;
}

export type RetrievalMethod = "exact-quote" | "symbol-declaration" | "ast-node" | "reference";
export type Confidence = "exact" | "structural" | "heuristic";
export type AmbiguityStatus = "unique" | "multiple" | "none" | "ambiguous-symbol";

export interface SourceSpan {
  repository: RepositoryIdentity;
  path: string;
  /** 1-based, inclusive, covering whole lines. */
  startLine: number;
  endLine: number;
  startOffset: number;
  endOffset: number;
  text: string;
  /** The smallest declaration the span sits inside, when there is one. */
  symbol?: { name: string; kind: string };
  ast?: { kind: string; ancestors: string[] };
  method: RetrievalMethod;
  confidence: Confidence;
  /** sha256 of the file's full text at retrieval time. */
  fileDigest: string;
}

export interface RetrievalResult {
  status: AmbiguityStatus | "stale" | "invalid";
  request: string;
  spans: SourceSpan[];
  message: string;
}

export interface QuoteRequest {
  quote: string;
  /** Restrict the search to one file (relative to the repository root). */
  file?: string;
  /** How many lines of context to include before and after the quote. */
  context?: number;
}

export interface SymbolRequest {
  name: string;
  file?: string;
  /** Only consider declarations whose kind matches (e.g. "VariableDeclaration"). */
  kind?: string;
}

const SOURCE_EXTENSIONS = [".ts", ".tsx"];
const SKIP_DIRECTORIES = new Set(["node_modules", ".git", ".next", "dist", "build", "out", ".lelu-runtime"]);

/* ------------------------------ files ------------------------------- */

export function walkSources(root: string, start = "src"): string[] {
  const base = path.join(root, start);
  if (!existsSync(base)) return [];
  const out: string[] = [];
  const visit = (directory: string): void => {
    for (const name of readdirSync(directory)) {
      const full = path.join(directory, name);
      if (statSync(full).isDirectory()) {
        if (!SKIP_DIRECTORIES.has(name)) visit(full);
        continue;
      }
      if (SOURCE_EXTENSIONS.some((extension) => name.endsWith(extension))) out.push(path.relative(root, full));
    }
  };
  visit(base);
  return out.sort();
}

function git(root: string, args: string[]): string {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

export function repositoryIdentity(root: string): RepositoryIdentity {
  const commit = git(root, ["rev-parse", "HEAD"]);
  const dirty = git(root, ["status", "--porcelain"]).length > 0;
  return { root, commit, dirty };
}

function digestOf(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/* ------------------------------- AST -------------------------------- */

interface Parsed {
  text: string;
  digest: string;
  source: ts.SourceFile;
}

function parseFile(root: string, relativePath: string): Parsed | null {
  const full = path.join(root, relativePath);
  if (!existsSync(full)) return null;
  const text = readFileSync(full, "utf8");
  const scriptKind = relativePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return {
    text,
    digest: digestOf(text),
    source: ts.createSourceFile(relativePath, text, ts.ScriptTarget.Latest, true, scriptKind),
  };
}

function kindName(node: ts.Node): string {
  const name = ts.SyntaxKind[node.kind];
  return typeof name === "string" ? name : String(node.kind);
}

function declaredName(node: ts.Node): string | null {
  const candidate = node as ts.Node & { name?: ts.Node };
  const name = candidate.name;
  if (!name) return null;
  if (ts.isIdentifier(name) || ts.isPrivateIdentifier(name)) return name.text;
  return null;
}

const DECLARATION_KINDS = new Set<string>([
  "VariableDeclaration",
  "FunctionDeclaration",
  "ClassDeclaration",
  "InterfaceDeclaration",
  "TypeAliasDeclaration",
  "MethodDeclaration",
  "PropertyDeclaration",
  "PropertySignature",
  "Parameter",
  "EnumDeclaration",
  "ModuleDeclaration",
]);

function enclosingDeclaration(source: ts.SourceFile, position: number): { name: string; kind: string } | undefined {
  let found: { name: string; kind: string } | undefined;
  const visit = (node: ts.Node): void => {
    if (node.getStart(source) > position || node.getEnd() < position) return;
    const kind = kindName(node);
    if (DECLARATION_KINDS.has(kind)) {
      const name = declaredName(node);
      if (name) found = { name, kind };
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function astContext(source: ts.SourceFile, position: number): { kind: string; ancestors: string[] } {
  let best = { kind: "SourceFile", ancestors: [] as string[] };
  const visit = (node: ts.Node, ancestors: string[]): void => {
    if (node.getStart(source) > position || node.getEnd() < position) return;
    const kind = kindName(node);
    best = { kind, ancestors: ancestors.slice(-6) };
    ts.forEachChild(node, (child) => visit(child, [...ancestors, kind]));
  };
  visit(source, []);
  return best;
}

/** 0-based byte offsets to 1-based inclusive line numbers. */
function linesOf(text: string, startOffset: number, endOffset: number): { startLine: number; endLine: number } {
  const before = text.slice(0, startOffset);
  const startLine = before.split("\n").length;
  const endLine = text.slice(0, Math.max(startOffset, endOffset - 1)).split("\n").length;
  return { startLine, endLine };
}

function lineStart(text: string, line: number): number {
  const lines = text.split("\n");
  let offset = 0;
  for (let index = 0; index < line - 1; index += 1) offset += lines[index].length + 1;
  return offset;
}

function lineEnd(text: string, line: number): number {
  const lines = text.split("\n");
  let offset = 0;
  for (let index = 0; index < line; index += 1) offset += lines[index].length + 1;
  return offset - 1;
}

/* ---------------------------- retrieval ----------------------------- */

function spanFor(
  repository: RepositoryIdentity,
  parsed: Parsed,
  relativePath: string,
  startLine: number,
  endLine: number,
  method: RetrievalMethod,
  confidence: Confidence,
): SourceSpan {
  const startOffset = lineStart(parsed.text, startLine);
  const endOffset = Math.min(parsed.text.length, lineEnd(parsed.text, endLine) + 1);
  return {
    repository,
    path: relativePath,
    startLine,
    endLine,
    startOffset,
    endOffset,
    text: parsed.text.slice(startOffset, endOffset).replace(/\n$/, ""),
    symbol: enclosingDeclaration(parsed.source, startOffset),
    ast: astContext(parsed.source, startOffset),
    method,
    confidence,
    fileDigest: parsed.digest,
  };
}

/**
 * Locate an exact quoted passage.
 *
 * A quote that occurs more than once is returned as `multiple` with every
 * candidate. Choosing among them is her job, not this module's.
 */
export function retrieveByQuote(root: string, request: QuoteRequest): RetrievalResult {
  const quote = request.quote;
  const label = `quote ${JSON.stringify(quote.length > 80 ? `${quote.slice(0, 77)}…` : quote)}`;
  if (!quote || quote.trim().length === 0) {
    return { status: "invalid", request: label, spans: [], message: "an empty quote matches everything and therefore nothing" };
  }
  const repository = repositoryIdentity(root);
  const files = request.file ? [request.file] : walkSources(root);
  const context = Math.max(0, Math.min(20, request.context ?? 0));
  const spans: SourceSpan[] = [];
  for (const relativePath of files) {
    const parsed = parseFile(root, relativePath);
    if (!parsed) continue;
    let from = 0;
    for (;;) {
      const at = parsed.text.indexOf(quote, from);
      if (at < 0) break;
      const { startLine, endLine } = linesOf(parsed.text, at, at + quote.length);
      spans.push(
        spanFor(
          repository,
          parsed,
          relativePath,
          Math.max(1, startLine - context),
          Math.min(parsed.text.split("\n").length, endLine + context),
          "exact-quote",
          "exact",
        ),
      );
      from = at + Math.max(1, quote.length);
      if (spans.length > 50) break;
    }
    if (spans.length > 50) break;
  }
  if (spans.length === 0) {
    return { status: "none", request: label, spans, message: "no file in this repository state contains that text verbatim" };
  }
  if (spans.length > 1) {
    return {
      status: "multiple",
      request: label,
      spans,
      message: `${spans.length} candidates. They are listed, not chosen: the caller decides which one is meant.`,
    };
  }
  return { status: "unique", request: label, spans, message: "exactly one span contains that text verbatim" };
}

/** Locate a symbol's declaration(s). Two declarations is an ambiguous symbol, not a choice. */
export function retrieveBySymbol(root: string, request: SymbolRequest): RetrievalResult {
  const label = `symbol ${request.name}${request.kind ? ` (${request.kind})` : ""}`;
  if (!/^[A-Za-z_$][\w$]*$/.test(request.name)) {
    return { status: "invalid", request: label, spans: [], message: "that is not an identifier" };
  }
  const repository = repositoryIdentity(root);
  const files = request.file ? [request.file] : walkSources(root);
  const spans: SourceSpan[] = [];
  for (const relativePath of files) {
    const parsed = parseFile(root, relativePath);
    if (!parsed) continue;
    const visit = (node: ts.Node): void => {
      const kind = kindName(node);
      if (DECLARATION_KINDS.has(kind) && (!request.kind || request.kind === kind) && declaredName(node) === request.name) {
        const start = node.getStart(parsed.source);
        const end = node.getEnd();
        const { startLine, endLine } = linesOf(parsed.text, start, end);
        const span = spanFor(repository, parsed, relativePath, startLine, endLine, "symbol-declaration", "exact");
        span.symbol = { name: request.name, kind };
        spans.push(span);
        return;
      }
      ts.forEachChild(node, visit);
    };
    visit(parsed.source);
  }
  if (spans.length === 0) {
    return { status: "none", request: label, spans, message: "no declaration of that name exists in this repository state" };
  }
  if (spans.length > 1) {
    return {
      status: "ambiguous-symbol",
      request: label,
      spans,
      message: `${spans.length} declarations of ${request.name}. A symbol declared twice is ambiguous; narrowing it is the caller's job.`,
    };
  }
  return { status: "unique", request: label, spans, message: "exactly one declaration in this repository state" };
}

/** Every place a name is mentioned, with the declaration marked separately. */
export function referencesTo(root: string, name: string, file?: string): RetrievalResult {
  const label = `references to ${name}`;
  const repository = repositoryIdentity(root);
  const files = file ? [file] : walkSources(root);
  const spans: SourceSpan[] = [];
  for (const relativePath of files) {
    const parsed = parseFile(root, relativePath);
    if (!parsed) continue;
    const visit = (node: ts.Node): void => {
      if (ts.isIdentifier(node) && node.text === name) {
        const start = node.getStart(parsed.source);
        const { startLine } = linesOf(parsed.text, start, start + 1);
        spans.push(spanFor(repository, parsed, relativePath, startLine, startLine, "reference", "structural"));
      }
      ts.forEachChild(node, visit);
    };
    visit(parsed.source);
    if (spans.length > 200) break;
  }
  if (spans.length === 0) return { status: "none", request: label, spans, message: "that name is not mentioned" };
  return {
    status: spans.length === 1 ? "unique" : "multiple",
    request: label,
    spans,
    message: `${spans.length} mention(s) across ${new Set(spans.map((span) => span.path)).size} file(s)`,
  };
}

/** AST nodes of a kind, optionally restricted to those whose text contains a phrase. */
export function retrieveByAst(root: string, kind: string, options: { file?: string; contains?: string } = {}): RetrievalResult {
  const label = `ast ${kind}${options.contains ? ` containing ${JSON.stringify(options.contains)}` : ""}`;
  const repository = repositoryIdentity(root);
  const files = options.file ? [options.file] : walkSources(root);
  const spans: SourceSpan[] = [];
  for (const relativePath of files) {
    const parsed = parseFile(root, relativePath);
    if (!parsed) continue;
    const visit = (node: ts.Node): void => {
      if (kindName(node) === kind) {
        const start = node.getStart(parsed.source);
        const end = node.getEnd();
        const text = parsed.text.slice(start, end);
        if (!options.contains || text.includes(options.contains)) {
          const { startLine, endLine } = linesOf(parsed.text, start, end);
          spans.push(spanFor(repository, parsed, relativePath, startLine, endLine, "ast-node", "structural"));
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(parsed.source);
    if (spans.length > 50) break;
  }
  if (spans.length === 0) return { status: "none", request: label, spans, message: `no ${kind} node matched` };
  return {
    status: spans.length === 1 ? "unique" : "multiple",
    request: label,
    spans,
    message: `${spans.length} ${kind} node(s)`,
  };
}

/* ------------------------- mutation-time check ----------------------- */

/**
 * Re-check a span against the working tree, immediately before mutating.
 *
 * Three things can have gone wrong since retrieval: the repository moved to a
 * different commit, the file changed, or the text at those lines is no longer
 * the text that was retrieved. Each is refused separately because each means
 * something different about what she is about to replace.
 */
export function verifySpan(root: string, span: SourceSpan): { ok: boolean; status: "ok" | "stale" | "changed" | "invalid"; reason: string } {
  const current = repositoryIdentity(root);
  if (span.repository.commit !== current.commit) {
    return {
      ok: false,
      status: "stale",
      reason: `retrieved at commit ${span.repository.commit.slice(0, 12)}, now at ${current.commit.slice(0, 12)}: retrieve again`,
    };
  }
  const full = path.join(root, span.path);
  if (!existsSync(full)) return { ok: false, status: "invalid", reason: `${span.path} no longer exists` };
  const text = readFileSync(full, "utf8");
  const digest = digestOf(text);
  if (digest !== span.fileDigest) {
    return { ok: false, status: "changed", reason: `${span.path} changed since retrieval (digest ${span.fileDigest.slice(0, 12)} → ${digest.slice(0, 12)})` };
  }
  const startOffset = lineStart(text, span.startLine);
  const endOffset = Math.min(text.length, lineEnd(text, span.endLine) + 1);
  const now = text.slice(startOffset, endOffset).replace(/\n$/, "");
  if (now !== span.text) {
    return { ok: false, status: "stale", reason: `lines ${span.startLine}-${span.endLine} no longer read as retrieved` };
  }
  return { ok: true, status: "ok", reason: "the file digest and the exact text at this range both match the retrieval" };
}
