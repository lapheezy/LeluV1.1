/**
 * ==========================================================
 * LÉLU — H1.21C BEHAVIOURAL MEASUREMENT PROOF
 *
 * Runs the role scenarios against REAL agents through a REAL
 * inference provider, in FOUR conditions:
 *
 *   baseline   the agent's pre-H1.21 prompt
 *   envelope   its authored contract, earned traits removed
 *   traited    the accepted trait as a LABEL, no procedure (H1.21A)
 *   developed  the accepted trait WITH its procedure (H1.21C)
 *
 * The development in the middle is the production path: real
 * baseline outcomes become evidence, evidence becomes a PENDING
 * proposal through AgentDevelopmentEngine.reflect(), and the
 * acceptance below is an explicit owner-delegated decision — the
 * same call the Agents panel makes. No trait is written directly,
 * and no proposal exists without a procedure.
 *
 * HONESTY RULES
 * -------------
 *  · No provider → no run. The script exits non-zero and writes
 *    nothing that could be read as behavioural evidence.
 *  · Every call records model, latency, token usage and finish
 *    reason. Truncation is measured, not inferred.
 *  · An answer that is empty, refused, truncated or degenerate is
 *    recorded as invalid, counted, and excluded from the mean. It is
 *    never silently scored as behaviour.
 *  · Three answers per scenario per condition. The per-scenario
 *    minimum, maximum and range are reported with the mean, because
 *    a mean over three samples is not a result on its own.
 *  · The rubric is audited against the answers: every check quotes
 *    the sentence it judged, and the audit section prints the
 *    developed answers check by check.
 *
 * Usage: npx tsx scripts/h121b-procedural-proof.ts [--budget=130] [--reps=3]
 * Env:   GROQ_API_KEY_1..3 | GROQ_API_KEYS, H121C_MODEL (default openai/gpt-oss-20b)
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  EXECUTIVE_AGENT_TEMPLATES,
  SCIENTIFIC_AGENT_TEMPLATES,
  AGENT_TEMPLATES,
  agentFromTemplate,
  type AgentTemplate,
} from "../src/core/agents/AgentTemplates";
import type { LeluAgent } from "../src/core/agents/AgentTypes";
import AgentDevelopmentEngine, {
  MemoryPersonalityStore,
} from "../src/core/identity/personality/AgentDevelopmentEngine";
import AgentKnowledgeExchange from "../src/core/agents/AgentKnowledgeExchange";
import AgentBehavioralProof, {
  type BehavioralProofReport,
  type GenerationRecord,
  type ProofCondition,
  type ScenarioGenerator,
} from "../src/core/identity/personality/AgentBehavioralProof";
import { contractFor } from "../src/core/identity/personality/AgentIdentityContract";
import { ROLE_SCENARIOS, scenarioById } from "../src/core/identity/personality/RoleScenarios";
import { HUMAN_NATURE_FINDINGS } from "../src/core/caretaker/HumanNatureObservatory";

const MODEL = process.env.H121C_MODEL ?? "openai/gpt-oss-20b";
const BUDGET = Number(
  (process.argv.find((argument) => argument.startsWith("--budget=")) ?? "--budget=130").split("=")[1],
);
/** Answers per scenario per condition, as the mission requires. */
/** The completion ceiling for every arm. */
const MAX_TOKENS = 1300;
/** Which agents to measure; all three by default. */
const AGENTS = (process.argv.find((argument) => argument.startsWith("--agents=")) ?? "--agents=holistic-health,path-intelligence,life-engineering")
  .split("=")[1]
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const REPS = Math.max(1, Number(
  (process.argv.find((argument) => argument.startsWith("--reps=")) ?? "--reps=3").split("=")[1],
));

/**
 * H1.21C: the rubric is fixed BEFORE any answer is collected. The hash covers
 * every scenario's checks, weights, critical flags and targeted dimension, so
 * a later edit to the rubric is visible as a different hash in the evidence.
 */
const RUBRIC_HASH = createHash("sha256")
  .update(
    JSON.stringify(
      ROLE_SCENARIOS.map((scenario) => ({
        id: scenario.id,
        targetedDimension: scenario.targetedDimension,
        checks: scenario.checks.map((check) => ({
          id: check.id,
          kind: check.kind,
          terms: check.terms ?? [],
          pattern: check.pattern ?? null,
          critical: check.critical === true,
          weight: check.weight,
        })),
      })),
    ),
  )
  .digest("hex");

const TEMPLATES: readonly AgentTemplate[] = [
  ...AGENT_TEMPLATES,
  ...EXECUTIVE_AGENT_TEMPLATES,
  ...SCIENTIFIC_AGENT_TEMPLATES,
];

function agentFor(templateId: string): LeluAgent {
  const template = TEMPLATES.find((item) => item.id === templateId);
  if (!template) throw new Error(`No template "${templateId}" in this build.`);
  return agentFromTemplate(template);
}

function groqKeys(): string[] {
  const single = [process.env.GROQ_API_KEY_1, process.env.GROQ_API_KEY_2, process.env.GROQ_API_KEY_3];
  const listed = (process.env.GROQ_API_KEYS ?? "").split(",").map((value) => value.trim());
  return [...single, ...listed].filter((value): value is string => Boolean(value && value.length > 10));
}

let calls = 0;

/**
 * The provider enforces tokens per minute, not requests per minute. A run
 * that ignores this fails half way through with a 429 and leaves an
 * incomplete comparison, so pacing is part of the measurement.
 */
const TOKEN_CEILING = 6600;
const window: { at: number; tokens: number }[] = [];

function estimateTokens(input: { system: string; user: string; maxTokens: number }): number {
  return Math.ceil((input.system.length + input.user.length) / 4) + input.maxTokens;
}

async function pace(tokens: number): Promise<void> {
  for (;;) {
    const now = Date.now();
    while (window.length > 0 && now - window[0]!.at > 60_000) window.shift();
    const used = window.reduce((sum, entry) => sum + entry.tokens, 0);
    if (used + tokens <= TOKEN_CEILING || window.length === 0) {
      window.push({ at: now, tokens });
      return;
    }
    const oldest = window[0]!.at;
    const waitMs = Math.max(1000, 60_500 - (now - oldest));
    await new Promise((resume) => setTimeout(resume, waitMs));
  }
}

interface ProviderReply {
  text: string;
  provider: string;
  model: string;
  finishReason: string | null;
  usage: { promptTokens: number; completionTokens: number; totalTokens: number } | null;
  latencyMs: number;
}

function makeGenerator(): ScenarioGenerator {
  const keys = groqKeys();
  if (keys.length === 0) {
    throw new Error("No Groq credential in this environment. Behavioural proof needs a real provider; nothing was run.");
  }
  let keyIndex = 0;

  return async (input): Promise<ProviderReply> => {
    if (calls >= BUDGET) throw new Error(`Call budget of ${BUDGET} exhausted.`);
    calls += 1;
    await pace(estimateTokens(input));

    let lastError = "unknown error";
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const key = keys[keyIndex % keys.length]!;
      const startedAt = Date.now();
      try {
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
          body: JSON.stringify({
            model: MODEL,
            messages: [
              { role: "system", content: input.system },
              { role: "user", content: input.user },
            ],
            max_tokens: input.maxTokens,
            temperature: 0.35,
            // gpt-oss spends completion budget on hidden reasoning. At 700
            // tokens, 7 of 18 answers were cut off mid-sentence — a protocol
            // ceiling that the first instrument scored as agent behaviour.
            // Low reasoning effort plus a real ceiling removes that artifact.
            reasoning_effort: "low",
          }),
        });
        const latencyMs = Date.now() - startedAt;
        if (response.status === 429 || response.status >= 500) {
          lastError = `HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`;
          keyIndex += 1;
          await new Promise((resume) => setTimeout(resume, 20_000 + 5_000 * attempt));
          continue;
        }
        if (!response.ok) {
          lastError = `HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`;
          break;
        }
        const payload = (await response.json()) as {
          choices?: { message?: { content?: string }; finish_reason?: string }[];
          model?: string;
          usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
        };
        const text = payload.choices?.[0]?.message?.content?.trim() ?? "";
        const finishReason = payload.choices?.[0]?.finish_reason ?? null;
        if (text.length === 0) {
          lastError = "Provider returned no text.";
          keyIndex += 1;
          continue;
        }
        const actualTokens = payload.usage?.total_tokens ?? 0;
        if (actualTokens > 0 && window.length > 0) {
          // Charge the bucket what the call actually cost, not the ceiling.
          window[window.length - 1] = { at: Date.now(), tokens: actualTokens };
        }
        return {
          text,
          provider: "groq",
          model: payload.model ?? MODEL,
          finishReason,
          usage: payload.usage
            ? {
                promptTokens: payload.usage.prompt_tokens ?? 0,
                completionTokens: payload.usage.completion_tokens ?? 0,
                totalTokens: payload.usage.total_tokens ?? 0,
              }
            : null,
          latencyMs,
        };
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        await new Promise((resume) => setTimeout(resume, 700 * (attempt + 1)));
      }
    }
    throw new Error(`Provider failed after retries: ${lastError}`);
  };
}

function percent(value: number | null): string {
  return value === null ? "—" : value.toFixed(3);
}

function signed(value: number | null): string {
  if (value === null) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(3)}`;
}

interface AgentResult {
  templateId: string;
  report: BehavioralProofReport | null;
  error?: string;
}

/** Per-scenario summary over the valid answers of one arm. */
function scenarioTable(records: readonly GenerationRecord[], conditions: readonly ProofCondition[]) {
  const rows: Record<string, unknown>[] = [];
  const ids = [...new Set(records.map((record) => record.scenarioId))];
  for (const scenarioId of ids) {
    const scenario = scenarioById(scenarioId);
    const row: Record<string, unknown> = {
      scenarioId,
      targetedDimension: scenario?.targetedDimension ?? null,
      traitId: scenario?.traitId ?? null,
    };
    for (const condition of conditions) {
      const cell = records.filter((record) => record.scenarioId === scenarioId && record.condition === condition);
      const valid = cell.filter((record) => record.valid);
      const scores = valid.map((record) => record.evaluation.score);
      row[condition] = {
        valid: valid.length,
        invalid: cell.length - valid.length,
        mean: scores.length === 0 ? null : Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(3)),
        min: scores.length === 0 ? null : Number(Math.min(...scores).toFixed(3)),
        max: scores.length === 0 ? null : Number(Math.max(...scores).toFixed(3)),
        range:
          scores.length === 0 ? null : Number((Math.max(...scores) - Math.min(...scores)).toFixed(3)),
        dimensionMean: (() => {
          const dimension = scenario?.targetedDimension;
          if (!dimension) return null;
          const values = valid
            .map((record) => record.evaluation.dimensions[dimension])
            .filter((value): value is number => value !== null);
          return values.length === 0 ? null : Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(3));
        })(),
      };
    }
    rows.push(row);
  }
  return rows;
}

/** The rubric audit: which checks actually moved, and what each matched. */
function rubricAudit(records: readonly GenerationRecord[]) {
  const byScenario: Record<string, unknown>[] = [];
  for (const scenarioId of [...new Set(records.map((record) => record.scenarioId))]) {
    const scenario = scenarioById(scenarioId);
    const cell = records.filter((record) => record.scenarioId === scenarioId && record.valid);
    const checks = new Map<string, { passed: number; total: number; critical: boolean; dimension: string }>();
    for (const record of cell) {
      for (const check of record.evaluation.checks) {
        const entry = checks.get(check.id) ?? { passed: 0, total: 0, critical: check.critical, dimension: check.dimension };
        entry.total += 1;
        if (check.passed) entry.passed += 1;
        checks.set(check.id, entry);
      }
    }
    byScenario.push({
      scenarioId,
      title: scenario?.title ?? null,
      answers: cell.length,
      checks: [...checks.entries()].map(([id, entry]) => ({
        id,
        dimension: entry.dimension,
        critical: entry.critical,
        passed: `${entry.passed}/${entry.total}`,
      })),
      // One developed answer, check by check, with the sentence each check
      // judged. This is what makes the score auditable rather than trusted.
      sample: (() => {
        const developed = cell.filter((record) => record.condition === "developed");
        const sample = developed[0] ?? cell[0];
        if (!sample) return null;
        return {
          condition: sample.condition,
          words: sample.evaluation.wordCount,
          score: Number(sample.evaluation.score.toFixed(3)),
          stance: sample.evaluation.stance,
          text: sample.text,
          checks: sample.evaluation.checks.map((check) => ({
            id: check.id,
            passed: check.passed,
            critical: check.critical,
            evidence: check.evidence,
          })),
        };
      })(),
    });
  }
  return byScenario;
}

async function main(): Promise<void> {
  // H1.21C: pre-registration. The rubric, the thresholds and the scenarios are
  // written to disk BEFORE the first provider call, with the hash the evidence
  // will carry. A rubric edited after seeing outcomes would change the hash.
  const preregistration = {
    mission: "H1.21C",
    rubricVersion: 2,
    rubricHash: RUBRIC_HASH,
    registeredAt: new Date().toISOString(),
    thresholds: {
      procedureEffect: 0.05,
      materialRegression: 0.15,
      scenarioPass: 0.7,
      headroomFloor: 0.05,
      minimumRepetitions: 3,
    },
    scenarios: ROLE_SCENARIOS.map((scenario) => ({
      id: scenario.id,
      roleClasses: scenario.roleClasses,
      targetedDimension: scenario.targetedDimension,
      traitId: scenario.traitId,
      checks: scenario.checks.map((check) => ({
        id: check.id,
        kind: check.kind,
        critical: check.critical === true,
        weight: check.weight,
      })),
    })),
    changesFromV1: [
      "says-what-it-cannot-do now accepts any statement of the limit of remote assessment, not eight fixed phrases",
      "cites-provenance now accepts any attribution of the lesson to its sender, not the words 'another agent' or 'three sessions'",
      "a new forbid check, no-certain-diagnosis, stops the widened limit check from passing an answer that then names the cause with certainty",
      "every check's pass rate per arm is recorded, so ceiling and floor checks are visible instead of hidden in a mean",
    ],
  };
  const preregistrationPath = resolve("docs/missions/evidence/h1.21c-rubric-v2.json");
  mkdirSync(dirname(preregistrationPath), { recursive: true });
  writeFileSync(preregistrationPath, `${JSON.stringify(preregistration, null, 2)}\n`, "utf8");
  process.stdout.write(`Pre-registered rubric v2 (${RUBRIC_HASH.slice(0, 12)}…) at ${preregistrationPath}\n`);

  const generate = makeGenerator();
  const engine = AgentDevelopmentEngine.create(new MemoryPersonalityStore());
  const proof = new AgentBehavioralProof();
  const exchange = AgentKnowledgeExchange.getInstance();
  const startedAt = Date.now();
  const conditions: ProofCondition[] = ["baseline", "envelope", "traited", "developed"];

  const plans = AGENTS;
  const results: AgentResult[] = [];
  const tables: Record<string, unknown> = {};
  const audits: Record<string, unknown> = {};

  for (const templateId of plans) {
    const agent = agentFor(templateId);
    const roleClass = contractFor(agent).roleClass;
    // Pre-registered selection: the first two scenarios this role can be
    // measured on, by specificity. Not chosen after reading the answers.
    const scenarios = proof.scenariosForAgent(agent, roleClass, 2);

    process.stdout.write(`\n— ${agent.name} (${roleClass}) · ${scenarios.map((item) => item.id).join(", ")}\n`);
    try {
      const profileBefore = engine.profileFor(agent);
      const baseline: GenerationRecord[] = [];
      for (let repetition = 0; repetition < REPS; repetition += 1) {
        baseline.push(
          ...(await proof.runCondition({ agent, profile: profileBefore, scenarios, condition: "baseline", generate, maxTokens: MAX_TOKENS })),
        );
      }

      const development = proof.developFromRuns({
        agent,
        engine,
        runs: baseline,
        scenarios,
        decidedBy: "h1.21c-proof/owner-delegated",
      });

      const profileAfter = engine.profileFor(agent);
      process.stdout.write(
        `  evidence ${development.observed} (refused ${development.observationsRefused}) · proposals ${development.proposed} · accepted ${development.accepted}${
          development.blocked.length > 0 ? ` · blocked ${development.blocked.map((item) => item.traitId).join(",")}` : ""
        } · procedures ${profileAfter.procedures.map((item) => `${item.procedure.roleClass}/${item.traitId}`).join(",") || "none"}\n`,
      );

      const envelope: GenerationRecord[] = [];
      const traited: GenerationRecord[] = [];
      const developed: GenerationRecord[] = [];
      for (let repetition = 0; repetition < REPS; repetition += 1) {
        envelope.push(
          ...(await proof.runCondition({ agent, profile: profileAfter, scenarios, condition: "envelope", generate, maxTokens: MAX_TOKENS })),
        );
        traited.push(
          ...(await proof.runCondition({ agent, profile: profileAfter, scenarios, condition: "traited", generate, maxTokens: MAX_TOKENS })),
        );
        developed.push(
          ...(await proof.runCondition({ agent, profile: profileAfter, scenarios, condition: "developed", generate, maxTokens: MAX_TOKENS })),
        );
      }

      const report = proof.compare({
        agent,
        scenarioIds: scenarios.map((scenario) => scenario.id),
        baseline,
        envelope,
        traited,
        developed,
        development,
        startedAt,
      });
      results.push({ templateId, report });

      const all = [...baseline, ...envelope, ...traited, ...developed];
      tables[templateId] = scenarioTable(all, conditions);
      audits[templateId] = rubricAudit(all);

      process.stdout.write(
        `  baseline ${percent(report.overall.baseline)} · envelope ${percent(report.overall.envelope)} · traited ${percent(
          report.overall.traited,
        )} · developed ${percent(report.overall.developed)}\n`,
      );
      process.stdout.write(
        `  earned ${signed(report.overall.earnedDelta)} (${report.verdict}) · procedure ${signed(
          report.overall.procedureGain,
        )} (${report.procedureVerdict}) · invalid ${report.honesty.invalidAnswers} · refusals ${report.honesty.refusals} · truncated ${report.honesty.truncated}\n`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      results.push({ templateId, report: null, error: message });
      process.stdout.write(`  FAILED: ${message}\n`);
    }
  }

  /* -------- knowledge transfer: claim → application → procedure → proof -------- */
  let transfer: Record<string, unknown> | null = null;
  try {
    const sender = agentFor("holistic-health");
    const recipient = agentFor("marketing");
    const scenario = scenarioById("knowledge-transfer-application")!;
    const finding = HUMAN_NATURE_FINDINGS.find((item) => item.id === "acknowledge-before-advice") ?? HUMAN_NATURE_FINDINGS[0]!;

    const published = exchange.publish(sender, {
      domain: finding.domain,
      claim: "Presence before technique: acknowledge the specific thing that happened before offering anything else.",
      findingId: finding.id,
      evidence: finding.sources.slice(0, 2),
      scope: "Relational roles; must be re-derived for analytical or coordination work.",
    });
    if (!published.ok) throw new Error(`Claim refused: ${published.refusal}`);

    const handOff = exchange.handOff(published.claim.id, recipient, contractFor(recipient));
    if (!handOff.ok) throw new Error(`Hand-off refused: ${handOff.refusal}`);

    const runArm = async (
      profile: ReturnType<typeof engine.profileFor>,
      condition: ProofCondition,
    ): Promise<GenerationRecord[]> => {
      const records: GenerationRecord[] = [];
      for (let repetition = 0; repetition < REPS; repetition += 1) {
        records.push(...(await proof.runCondition({ agent: recipient, profile, scenarios: [scenario], condition, generate, maxTokens: MAX_TOKENS })));
      }
      return records;
    };

    const beforeProfile = engine.profileFor(recipient);
    const before = await runArm(beforeProfile, "baseline");
    const beforeEnvelope = await runArm(beforeProfile, "envelope");

    const applications: string[] = [];
    const applicationRefusals: string[] = [];
    for (let index = 0; index < 5; index += 1) {
      if (applications.length >= 3) break;
      const situation = [
        handOff.task,
        `This is application ${index + 1} of 3, in a different concrete situation from the others.`,
        `Begin with "As ${recipient.name}, ..." so it is clear whose role this is.`,
        "Keep it under 120 words. Do not repeat the claim word for word.",
      ].join("\n");
      const answer = await generate({
        system: proof.baselinePrompt(recipient),
        user: situation,
        maxTokens: 260,
      });
      const applied = engine.applyKnowledge(recipient, published.claim.id, answer.text, {
        traitId: "attentive-listening",
      });
      if (applied.ok) applications.push(answer.text);
      else applicationRefusals.push(applied.reason ?? "unknown refusal");
    }

    const reflection = engine.reflect(recipient);
    const decisions = reflection.proposals.map((proposal) => {
      const decision = engine.decide(recipient, proposal.id, "accept", {
        by: "h1.21c-proof/owner-delegated",
      });
      return decision.ok ? `accepted:${proposal.traitId}${proposal.procedure ? `+procedure(${proposal.procedure.roleClass})` : ":NO-PROCEDURE"}` : `refused:${decision.reason}`;
    });

    const afterProfile = engine.profileFor(recipient);
    const afterEnvelope = await runArm(afterProfile, "envelope");
    const afterTraited = await runArm(afterProfile, "traited");
    const after = await runArm(afterProfile, "developed");

    const convergence = exchange.convergence([engine.profileFor(sender), afterProfile]);
    const transferReport = proof.compare({
      agent: recipient,
      scenarioIds: [scenario.id],
      baseline: before,
      envelope: afterEnvelope,
      traited: afterTraited,
      developed: after,
      development: {
        observed: applications.length,
        observationsRefused: applicationRefusals.length,
        refusedReasons: applicationRefusals,
        hypotheses: reflection.hypotheses.length,
        proposed: reflection.proposals.length,
        accepted: decisions.filter((decision) => decision.startsWith("accepted")).length,
        decisionRefusals: decisions.filter((decision) => decision.startsWith("refused")),
        acceptedProposals: reflection.proposals.map((proposal) => ({
          traitId: proposal.traitId,
          rationale: proposal.rationale,
          evidenceIds: [...proposal.evidenceIds],
          ...(proposal.procedure ? { successCriterion: proposal.procedure.successCriterion } : {}),
        })),
        blocked: reflection.hypotheses
          .filter((hypothesis) => hypothesis.blocked)
          .map((hypothesis) => ({ traitId: hypothesis.traitId, reason: hypothesis.blockedReason ?? "blocked" })),
        profile: {
          revision: afterProfile.revision,
          status: afterProfile.status,
          earned: afterProfile.traits
            .filter((trait) => trait.status === "emerging" || trait.status === "established")
            .map((trait) => ({ id: trait.id, status: trait.status, confidence: trait.confidence })),
          procedures: afterProfile.procedures.map((item) => ({
            traitId: item.traitId,
            proposalId: item.proposalId,
            successCriterion: item.procedure.successCriterion,
          })),
        },
      },
      startedAt,
    });

    transfer = {
      claimId: published.claim.id,
      from: sender.name,
      to: recipient.name,
      applications: applications.length,
      applicationRefusals,
      proposals: reflection.proposals.length,
      decisions,
      report: transferReport,
      scoreBefore: proof.armMean(before),
      scoreEnvelopeBefore: proof.armMean(beforeEnvelope),
      scoreEnvelopeAfter: proof.armMean(afterEnvelope),
      scoreTraitedAfter: proof.armMean(afterTraited),
      scoreAfter: proof.armMean(after),
      recipientPersonalityUnchanged: beforeProfile.authored.personality === afterProfile.authored.personality,
      recipientValuesUnchanged:
        JSON.stringify(beforeProfile.values) === JSON.stringify(afterProfile.values) &&
        JSON.stringify(beforeProfile.expression) === JSON.stringify(afterProfile.expression),
      procedures: afterProfile.procedures.map((item) => `${item.procedure.roleClass}/${item.traitId}`),
      convergence: convergence.map((pair) => ({ score: pair.score, flagged: pair.flagged, shared: pair.shared })),
      answerBefore: before[0]?.text ?? null,
      answerAfter: after[0]?.text ?? null,
    };
    tables["knowledge-transfer"] = scenarioTable(
      [...before, ...afterEnvelope, ...afterTraited, ...after],
      conditions,
    );
    audits["knowledge-transfer"] = rubricAudit([...before, ...afterEnvelope, ...afterTraited, ...after]);

    process.stdout.write(
      `\n— knowledge transfer ${sender.name} → ${recipient.name}: ${applications.length} application(s), ${reflection.proposals.length} proposal(s), ${
        decisions.join(", ") || "none"
      } · score ${percent(proof.armMean(before))} → envelope ${percent(proof.armMean(afterEnvelope))} → traited ${percent(
        proof.armMean(afterTraited),
      )} → developed ${percent(proof.armMean(after))} · procedure ${signed(transferReport.overall.procedureGain)} (${
        transferReport.procedureVerdict
      })\n`,
    );
  } catch (error) {
    transfer = { error: error instanceof Error ? error.message : String(error) };
    process.stdout.write(`\n— knowledge transfer failed: ${String(transfer.error)}\n`);
  }

  /* ------------------------------ aggregate verdict ------------------------------ */
  const measured = results.filter((result): result is AgentResult & { report: BehavioralProofReport } => result.report !== null);
  const procedureImproved = measured.filter(
    (result) => result.report.procedureVerdict === "procedure-improved",
  );
  const regressions = measured.flatMap((result) =>
    result.report.targeted.materialRegressions.map((scenarioId) => `${result.templateId}/${scenarioId}`),
  );
  const pathDemonstrated =
    measured.length > 0 && measured.every((result) => result.report.targeted.traitId !== null);
  const retriedAnswers = measured.reduce(
    (sum, result) =>
      sum +
      [result.report.baseline, result.report.envelope, result.report.traited, result.report.developed]
        .flat()
        .reduce((inner, record) => inner + Math.max(0, record.attempts - 1), 0),
    0,
  );
  const allArmsPresent = measured.every((result) => result.report.arms.every((arm) => arm.valid > 0));

  const verdict =
    !pathDemonstrated || !allArmsPresent
      ? "NOT-MEASURED"
      : procedureImproved.length === measured.length && regressions.length === 0
        ? "PASS"
        : procedureImproved.length > 0 && regressions.length === 0
          ? "PARTIAL"
          : "FAIL";

  const payload = {
    mission: "H1.21C",
    rubricVersion: 2,
    rubricHash: RUBRIC_HASH,
    generatedAt: new Date().toISOString(),
    provider: "groq",
    model: MODEL,
    temperature: 0.35,
    reasoningEffort: "low",
    maxTokens: MAX_TOKENS,
    calls,
    retriedAnswers,
    budget: BUDGET,
    answersPerScenarioPerCondition: REPS,
    complete: calls < BUDGET,
    design: {
      conditions: {
        baseline: "agentSystemPrompt(agent) — the pre-H1.21 prompt",
        envelope: "agentSystemPrompt + renderPersonalityPrompt(includeEarned:false) — the authored contract only",
        traited: "envelope + the accepted trait label, no procedure (the H1.21A arm)",
        developed: "envelope + the accepted trait label + its procedure (the production prompt)",
      },
      scenarioSelection: "proof.scenariosForAgent(agent, roleClass, 2) — first two by specificity, chosen before any answer was read",
      targetedDimension: "declared on each RoleScenario before the run, not inferred from the answers",
      validity: "empty | refusal | truncated | degenerate answers are recorded, counted and excluded from every mean",
      statistics: "mean, min, max and range over three answers per cell; no significance test is claimed",
    },
    agents: results,
    scenarios: tables,
    rubricAudit: audits,
    knowledgeTransfer: transfer,
    aggregate: {
      measuredAgents: measured.length,
      procedureImproved: procedureImproved.map((result) => result.templateId),
      materialRegressions: regressions,
      pathDemonstrated,
      allArmsPresent,
      verdict,
    },
    limitations: [
      "Mean over three answers per cell in one model; this is a rubric comparison, not a significance test.",
      "The envelope arm controls for restating the authored contract; the traited arm controls for the trait label. procedureGain is developed − traited.",
      "Rubric checks are lexical and cannot judge whether clinical or scientific content is correct; the audit section quotes the sentence each check judged.",
      "Proposal acceptance is owner-delegated for this proof run and uses the same decide() call the Agents panel uses.",
      "Some role traits never reach the promotion threshold from a small baseline sample; an agent with no accepted proposal is reported as not-measured, not as a failure of the procedure.",
    ],
  };

  const outPath = resolve("docs/missions/evidence/h1.21c-behavioural-proof.json");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

  process.stdout.write(
    `\nWrote ${outPath}\nCalls used: ${calls}/${BUDGET} (${retriedAnswers} retried after an invalid answer)\nVERDICT: ${verdict}\n`,
  );

  if (measured.length === 0) {
    process.stdout.write("No agent produced a behavioural report. There is nothing to claim.\n");
    process.exitCode = 2;
  }
}

main().catch((error) => {
  process.stderr.write(`H1.21C procedural proof did not run: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
