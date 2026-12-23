/**
 * ==========================================================
 * H1.14 — WHAT THE RETRIEVAL LAYER ACTUALLY DOES
 *
 * No model is called here. This exercises the layer against
 * the real repository and records, for each request: the
 * status, the candidate count, and — for spans — the commit,
 * file digest, lines and verbatim text.
 *
 * It exists to prove the four answers the mission asks for:
 *   unique · multiple · none · ambiguous-symbol
 * and the two refusals a mutation depends on:
 *   stale (the text at those lines is no longer what was read)
 *   changed (the file itself moved under the retrieval)
 *
 *   ./node_modules/.bin/tsx scripts/h1-14/retrieval-cli.ts
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
  referencesTo,
  repositoryIdentity,
  retrieveByAst,
  retrieveByQuote,
  retrieveBySymbol,
  verifySpan,
  type SourceSpan,
} from "../../src/core/retrieval/GroundedSource";

const ROOT = process.cwd();
const TARGET = "src/app/scene/genesis/chat/thread/ThreadStage.tsx";

function summarise(span: SourceSpan): Record<string, unknown> {
  return {
    path: span.path,
    lines: `${span.startLine}-${span.endLine}`,
    commit: span.repository.commit.slice(0, 12),
    fileDigest: span.fileDigest.slice(0, 12),
    method: span.method,
    confidence: span.confidence,
    symbol: span.symbol ?? null,
    ast: span.ast ?? null,
    text: span.text.length > 300 ? `${span.text.slice(0, 300)}…` : span.text,
  };
}

function main(): void {
  const identity = repositoryIdentity(ROOT);
  const evidence: Record<string, unknown> = {
    mission: "H1.14",
    kind: "retrieval layer behaviour",
    at: new Date().toISOString(),
    repository: identity,
    target: TARGET,
    requests: [],
  };
  const requests = evidence.requests as unknown[];

  const record = (name: string, result: ReturnType<typeof retrieveByQuote>): void => {
    requests.push({
      name,
      request: result.request,
      status: result.status,
      candidates: result.spans.length,
      message: result.message,
      spans: result.spans.slice(0, 6).map(summarise),
    });
    console.log(`\n[${name}] status=${result.status} candidates=${result.spans.length}`);
    console.log(`  ${result.message}`);
    for (const span of result.spans.slice(0, 3)) {
      console.log(`  · ${span.path}:${span.startLine}-${span.endLine} [${span.symbol?.name ?? span.ast?.kind ?? "-"}]`);
    }
  };

  /* The exact text she quoted correctly and numbered wrongly in H1.13. */
  record("unique-quote", retrieveByQuote(ROOT, { quote: "const spec = variantById(variantId);" }));
  record("quote-in-one-file", retrieveByQuote(ROOT, { quote: 'localStorage.setItem("lelu.thread.immersive"', file: TARGET, context: 1 }));
  record("multiple-quote", retrieveByQuote(ROOT, { quote: "localStorage.setItem(", context: 0 }));
  record("no-match", retrieveByQuote(ROOT, { quote: "window.sessionStorage.getItem(\"lelu.browser.pending-url\")" }));
  record("ambiguous-symbol", retrieveBySymbol(ROOT, { name: "variantId" }));
  record("unique-symbol", retrieveBySymbol(ROOT, { name: "ThreadStage" }));
  record("references", referencesTo(ROOT, "MediatedStore", TARGET));
  record("ast-node", retrieveByAst(ROOT, "CallExpression", { file: TARGET, contains: "requestAnimationFrame" }));

  /* Ambiguity must never be resolved by taking the first candidate. */
  const ambiguous = retrieveBySymbol(ROOT, { name: "variantId" });
  evidence.ambiguityRule = {
    status: ambiguous.status,
    candidates: ambiguous.spans.length,
    firstCandidateSelected: false,
    note: "the layer returns every candidate; selection is the caller's decision",
  };

  /* Refusals a mutation depends on, tested without touching the tree. */
  const genuine = retrieveByQuote(ROOT, { quote: "const spec = variantById(variantId);", file: TARGET });
  const good = genuine.spans[0];
  const tamperedText: SourceSpan = { ...good, text: "const spec = somethingElse();" };
  const tamperedDigest: SourceSpan = { ...good, fileDigest: "0".repeat(64) };
  const wrongCommit: SourceSpan = { ...good, repository: { ...good.repository, commit: "0".repeat(40) } };
  evidence.verification = {
    genuine: verifySpan(ROOT, good),
    staleText: verifySpan(ROOT, tamperedText),
    changedFile: verifySpan(ROOT, tamperedDigest),
    wrongCommit: verifySpan(ROOT, wrongCommit),
  };
  console.log("\n[verification]", JSON.stringify(evidence.verification, null, 1));

  mkdirSync(path.join(ROOT, "docs/missions/h1-14/evidence"), { recursive: true });
  writeFileSync(
    path.join(ROOT, "docs/missions/h1-14/evidence/retrieval.json"),
    JSON.stringify(evidence, null, 1),
  );
  console.log("\n[evidence] docs/missions/h1-14/evidence/retrieval.json");
}

main();
