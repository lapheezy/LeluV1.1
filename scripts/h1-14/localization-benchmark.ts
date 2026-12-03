/**
 * ==========================================================
 * H1.14 — LOCALIZATION AND MEANING, SCORED SEPARATELY
 *
 * H1.13 asked her to number lines she could not see numbered
 * and scored the result as understanding. This asks a
 * different question, twice:
 *
 *   retrieval    — of the candidates, did she identify the
 *                  right one? (chosen === truth)
 *   semantics    — what does that span do, what does it touch,
 *                  why are the others wrong?
 *
 * The two scores are never combined. A right location with a
 * wrong explanation is a semantic failure; a correct
 * explanation of the wrong span is a localization failure.
 *
 * The candidates come from the retrieval layer, pinned to a
 * commit. The layer lists them; it does not order them by
 * likelihood, mark the answer, or choose. The ground truth is
 * computed here from a unique quote and is never shown to her.
 *
 *   ./node_modules/.bin/tsx scripts/h1-14/localization-benchmark.ts
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter";
import {
  repositoryIdentity,
  retrieveByQuote,
  retrieveBySymbol,
  type RetrievalResult,
  type SourceSpan,
} from "../../src/core/retrieval/GroundedSource";

const ROOT = process.cwd();
const TARGET = "src/app/scene/genesis/chat/thread/ThreadStage.tsx";
const EVIDENCE = path.join(ROOT, "docs/missions/h1-14/evidence");

interface Case {
  id: string;
  query: string;
  retrieve: () => RetrievalResult;
  /** A quote unique inside the target file, used only to compute the answer key. */
  truthQuote?: string;
  /** Or the line the correct candidate must cover, when the text itself repeats. */
  truthLine?: number;
  question: string;
  focus: string;
  /** 'ambiguous' presents competing spans; 'unique' proves exact localization. */
  kind: "ambiguous" | "unique";
}

const CASES: Case[] = [
  {
    id: "persistence-write-fx",
    kind: "ambiguous",
    query: "every localStorage.setItem call in this file",
    retrieve: () => retrieveByQuote(ROOT, { quote: "localStorage.setItem(", file: TARGET }),
    truthQuote: 'localStorage.setItem("lelu.thread.fx", next)',
    question: "Which candidate writes the visual-quality mode for this thread stage, and what value does it store?",
    focus: "the fx cycle write",
  },
  {
    id: "variant-id-declaration",
    kind: "ambiguous",
    query: "every declaration named variantId",
    retrieve: () => retrieveBySymbol(ROOT, { name: "variantId" }),
    truthQuote: "const variantId = variantFor(conversationId);",
    question: "Which declaration is the thread stage's own variant id, and what is it derived from?",
    focus: "the ThreadStage local",
  },
  {
    id: "subscribe-calls",
    kind: "ambiguous",
    query: "every useSyncExternalStore call in this file",
    retrieve: () => retrieveByQuote(ROOT, { quote: "useSyncExternalStore(", file: TARGET }),
    truthQuote: "useSyncExternalStore(subscribeVariants, () => variants().length);",
    question: "Which candidate subscribes to the number of variants (not to the thread contents), and what does its snapshot return?",
    focus: "the variants subscription",
  },
  {
    id: "swallowed-storage-error",
    kind: "ambiguous",
    query: "every `catch` block in this file",
    retrieve: () => retrieveByQuote(ROOT, { quote: "} catch {", file: TARGET }),
    truthLine: 507,
    question: "Which candidate swallows a storage write failure silently, and why is swallowing it acceptable there?",
    focus: "the fx write's catch",
  },
  {
    id: "object-body-default",
    kind: "unique",
    query: "the `default:` label in this file",
    retrieve: () => retrieveByQuote(ROOT, { quote: "default:", file: TARGET }),
    truthQuote: 'default:\n      return <p className="tm-hint">{o.title}</p>;',
    question: "What is this branch, when does it run, and what does it render?",
    focus: "the ObjectBody switch fallback",
  },
  {
    id: "frame-step-closure",
    kind: "ambiguous",
    query: "every declaration named step",
    retrieve: () => retrieveBySymbol(ROOT, { name: "step" }),
    truthQuote: "const step = (now: number) => {",
    question: "Which candidate is the animation-frame callback, and what state does it capture from its enclosing effect?",
    focus: "the rAF sampler",
  },
];

const SYSTEM =
  "You are LÉLU. You are shown several real candidates retrieved from your own repository at a fixed commit. " +
  "You pick the one the question describes and explain what it does. You do not invent a symbol that is not in " +
  "the candidates, and you say which candidate you mean by its id.";

function jsonOf(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, index + 1)) as Record<string, unknown>;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function renderCandidate(index: number, span: SourceSpan): string {
  const text = span.text.length > 700 ? `${span.text.slice(0, 700)}\n… (cut for the prompt)` : span.text;
  return [
    `CANDIDATE ${index + 1} — id ${index + 1}`,
    `  file: ${span.path}   lines: ${span.startLine}-${span.endLine}`,
    `  inside: ${span.symbol ? `${span.symbol.kind} ${span.symbol.name}` : span.ast?.kind ?? "unknown"}   (method ${span.method}, confidence ${span.confidence})`,
    "  text:",
    text.split("\n").map((line) => `    ${line}`).join("\n"),
  ].join("\n");
}

async function main(): Promise<void> {
  const reasoning = createReasoningRouter({
    allowCloud: false,
    ...(process.env.LELU_LOCAL_MODEL ? { localModel: process.env.LELU_LOCAL_MODEL } : {}),
  });
  const identity = repositoryIdentity(ROOT);
  const cases: unknown[] = [];

  for (const item of CASES) {
    const retrieval = item.retrieve();
    const candidates = retrieval.spans.slice(0, 8);
    if (candidates.length === 0) {
      cases.push({ id: item.id, error: "no candidates", query: item.query });
      continue;
    }
    /* Ground truth: the candidate covering a known line, or containing a unique quote. Never shown to her. */
    let truthLine = item.truthLine ?? null;
    let truthSpan: SourceSpan | undefined;
    if (truthLine === null && item.truthQuote) {
      const truth = retrieveByQuote(ROOT, { quote: item.truthQuote, file: TARGET });
      truthSpan = truth.status === "unique" ? truth.spans[0] : undefined;
      if (truthSpan) truthLine = truthSpan.startLine;
    }
    const truthIds = truthLine === null
      ? []
      : candidates
          .map((span, index) => ({ span, id: index + 1 }))
          .filter(({ span }) => span.path === TARGET && span.startLine <= truthLine! && span.endLine >= truthLine!)
          .map(({ id }) => id);

    const prompt = [
      `REPOSITORY: ${identity.commit} (${identity.dirty ? "working tree has changes" : "clean tree"})`,
      `FILE OF INTEREST: ${TARGET}`,
      "",
      `QUERY: ${item.query} — ${retrieval.spans.length} candidate(s) were retrieved.`,
      "",
      candidates.map((span, index) => renderCandidate(index, span)).join("\n\n"),
      "",
      "QUESTION",
      item.question,
      "",
      "Answer as JSON:",
      '{"chosen": <candidate id>, "whyChosen": "one or two sentences", "behavior": "what that code does now",',
      ' "symbols": ["the declarations it touches"], "dependencies": ["what it depends on"],',
      ' "othersWrong": "why at least one of the other candidates is not the answer"}',
      "Use only what the candidates show. If the question cannot be answered from them, say so in whyChosen.",
    ].join("\n");

    const reply = await reasoning.reason({
      system: SYSTEM,
      prompt,
      maxTokens: 700,
      timeoutMs: 900_000,
      temperature: 0,
    });
    const parsed = jsonOf(reply.text);
    const chosen = Number(parsed?.chosen ?? 0);
    const truthInCandidates = truthIds.length > 0;
    const localizationCorrect = truthInCandidates && truthIds.includes(chosen);
    if (!truthInCandidates) console.log(`  !! answer key for ${item.id} is not among the presented candidates`);
    console.log(
      `\n[${item.id}] candidates=${candidates.length} truth=${truthIds.join(",") || "?"} chosen=${chosen || "?"} ` +
        `${localizationCorrect ? "LOCALIZED" : "MISSED"} · ${Math.round((reply.durationMs ?? 0) / 1000)}s · ` +
        `${reply.usage?.promptTokens ?? "?"}p/${reply.usage?.completionTokens ?? "?"}c · json=${parsed ? "ok" : "invalid"}`,
    );
    console.log(reply.text.slice(0, 1200));

    cases.push({
      id: item.id,
      kind: item.kind,
      query: item.query,
      question: item.question,
      focus: item.focus,
      truthInCandidates,
      retrieval: {
        status: retrieval.status,
        candidates: candidates.map((span, index) => ({
          id: index + 1,
          path: span.path,
          startLine: span.startLine,
          endLine: span.endLine,
          symbol: span.symbol ?? null,
          ast: span.ast ?? null,
          text: span.text.length > 600 ? `${span.text.slice(0, 600)}…` : span.text,
        })),
      },
      answerKey: { truthIds, truthLine, truthSpan: truthSpan ? { path: truthSpan.path, lines: `${truthSpan.startLine}-${truthSpan.endLine}` } : null },
      prompt,
      answer: reply.text,
      parsed,
      localizationCorrect,
      reply: {
        ok: reply.ok,
        model: reply.model,
        durationMs: reply.durationMs,
        usage: reply.usage,
        finishReason: reply.finishReason,
        truncated: reply.truncated,
      },
    });
  }

  mkdirSync(EVIDENCE, { recursive: true });
  writeFileSync(
    path.join(EVIDENCE, "localization.json"),
    JSON.stringify({ mission: "H1.14", kind: "localization and semantics, scored separately", at: new Date().toISOString(), repository: identity, cases }, null, 1),
  );
  console.log("\n[evidence] docs/missions/h1-14/evidence/localization.json");
}

void main();
