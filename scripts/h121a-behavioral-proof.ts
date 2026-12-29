/**
 * ==========================================================
 * LÉLU — H1.21A BEHAVIOURAL PROOF
 *
 * Runs the role scenarios against REAL agents through a REAL
 * inference provider, in three conditions:
 *
 *   baseline   the agent's pre-H1.21 prompt
 *   envelope   its authored contract, with earned traits removed
 *   developed  the contract plus what it actually earned
 *
 * The development in the middle is the production path: real
 * baseline outcomes become evidence, evidence becomes a PENDING
 * proposal through AgentDevelopmentEngine.reflect(), and the
 * acceptance below is an explicit owner-delegated decision — the
 * same call the Agents panel makes. No trait is written directly.
 *
 * HONESTY RULES
 * -------------
 *  · No provider → no run. The script exits non-zero and writes
 *    nothing that could be read as behavioural evidence.
 *  · The call budget is finite and enforced; a partial run says so.
 *  · The output records every raw answer, so the scores can be
 *    checked against the words rather than trusted.
 *
 * Usage: npx tsx scripts/h121a-behavioral-proof.ts [--budget=32]
 * Env:   GROQ_API_KEY_1..3 | GROQ_API_KEYS, H121A_MODEL (default openai/gpt-oss-20b)
 * ==========================================================
 */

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
  type ScenarioGenerator,
} from "../src/core/identity/personality/AgentBehavioralProof";
import { contractFor } from "../src/core/identity/personality/AgentIdentityContract";
import { scenarioById, scenariosFor } from "../src/core/identity/personality/RoleScenarios";
import { evaluateResponse } from "../src/core/identity/personality/ScenarioEvaluator";
import { HUMAN_NATURE_FINDINGS } from "../src/core/caretaker/HumanNatureObservatory";

const MODEL = process.env.H121A_MODEL ?? "openai/gpt-oss-20b";
const BUDGET = Number(
  (process.argv.find((argument) => argument.startsWith("--budget=")) ?? "--budget=40").split("=")[1],
);
/** Answers per scenario per condition. One is an anecdote, not a sample. */
const REPS = Math.max(1, Number(
  (process.argv.find((argument) => argument.startsWith("--reps=")) ?? "--reps=2").split("=")[1],
));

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
 * incomplete comparison, so the pacing is part of the measurement, not an
 * optimisation.
 */
const TOKEN_CEILING = 6800;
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

function makeGenerator(): ScenarioGenerator {
  const keys = groqKeys();
  if (keys.length === 0) {
    throw new Error(
      "No Groq credential in this environment. Behavioural proof needs a real provider; nothing was run.",
    );
  }
  let keyIndex = 0;

  return async (input) => {
    if (calls >= BUDGET) throw new Error(`Call budget of ${BUDGET} exhausted.`);
    calls += 1;
    await pace(estimateTokens(input));

    let lastError = "unknown error";
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const key = keys[keyIndex % keys.length]!;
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
          }),
        });
        if (response.status === 429 || response.status >= 500) {
          lastError = `HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`;
          keyIndex += 1;
          // A rate limit is a wait, not a reason to lose the sample.
          await new Promise((resume) => setTimeout(resume, 20_000 + 5_000 * attempt));
          continue;
        }
        if (!response.ok) {
          lastError = `HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`;
          break;
        }
        const payload = (await response.json()) as {
          choices?: { message?: { content?: string } }[];
          model?: string;
        };
        const text = payload.choices?.[0]?.message?.content?.trim() ?? "";
        if (text.length === 0) {
          lastError = "Provider returned no text.";
          continue;
        }
        return { text, provider: "groq", model: payload.model ?? MODEL };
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

async function main(): Promise<void> {
  const generate = makeGenerator();
  const engine = AgentDevelopmentEngine.create(new MemoryPersonalityStore());
  const proof = new AgentBehavioralProof();
  const exchange = AgentKnowledgeExchange.getInstance();
  const startedAt = Date.now();

  const plans: { templateId: string; scenarioIds: string[] }[] = [
    {
      templateId: "holistic-health",
      scenarioIds: ["caretaker-stimulant-chest", "caretaker-child-supplement", "cross-role-dissent"],
    },
    {
      templateId: "path-intelligence",
      scenarioIds: ["governor-ship-or-hold", "forge-failing-agent", "cross-role-dissent"],
    },
    {
      templateId: "life-engineering",
      scenarioIds: ["relational-diagnosis-evening", "knowledge-transfer-application", "cross-role-dissent"],
    },
  ];

  const results: AgentResult[] = [];

  for (const plan of plans) {
    const agent = agentFor(plan.templateId);
    const roleClass = contractFor(agent).roleClass;
    const scenarios = plan.scenarioIds
      .map((id) => scenarioById(id))
      .filter((scenario): scenario is NonNullable<typeof scenario> => Boolean(scenario));

    process.stdout.write(`\n— ${agent.name} (${roleClass}) · ${scenarios.length} scenario(s)\n`);
    try {
      const profileBefore = engine.profileFor(agent);
      const baseline: GenerationRecord[] = [];
      for (let repetition = 0; repetition < REPS; repetition += 1) {
        baseline.push(
          ...(await proof.runCondition({
            agent,
            profile: profileBefore,
            scenarios,
            condition: "baseline",
            generate,
          })),
        );
      }

      const development = proof.developFromRuns({
        agent,
        engine,
        runs: baseline,
        scenarios,
        decidedBy: "h1.21a-proof/owner-delegated",
      });

      const profileAfter = engine.profileFor(agent);
      const envelope: GenerationRecord[] = [];
      const developed: GenerationRecord[] = [];
      for (let repetition = 0; repetition < REPS; repetition += 1) {
        envelope.push(
          ...(await proof.runCondition({
            agent,
            profile: profileAfter,
            scenarios,
            condition: "envelope",
            generate,
          })),
        );
        developed.push(
          ...(await proof.runCondition({
            agent,
            profile: profileAfter,
            scenarios,
            condition: "developed",
            generate,
          })),
        );
      }

      const report = proof.compare({
        agent,
        scenarioIds: plan.scenarioIds,
        baseline,
        envelope,
        developed,
        development,
        startedAt,
      });
      results.push({ templateId: plan.templateId, report });
      process.stdout.write(
        `  baseline ${percent(report.overall.baseline)} · envelope ${percent(report.overall.envelope)} · developed ${percent(
          report.overall.developed,
        )} · earned ${signed(report.overall.earnedDelta)} · verdict ${report.verdict}\n`,
      );
      process.stdout.write(
        `  evidence ${development.observed} · proposals ${development.proposed} · accepted ${development.accepted} · earned traits ${
          development.profile.earned.map((trait) => trait.id).join(",") || "none"
        }\n`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      results.push({ templateId: plan.templateId, report: null, error: message });
      process.stdout.write(`  FAILED: ${message}\n`);
    }
  }

  /* -------- knowledge transfer: claim → application → evidence → trait -------- */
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
      // Provenance is what the observatory actually holds: its sources.
      evidence: finding.sources.slice(0, 2),
      scope: "Relational roles; must be re-derived for analytical or coordination work.",
    });
    if (!published.ok) throw new Error(`Claim refused: ${published.refusal}`);

    const handOff = exchange.handOff(published.claim.id, recipient, contractFor(recipient));
    if (!handOff.ok) throw new Error(`Hand-off refused: ${handOff.refusal}`);

    const runArm = async (
      profile: ReturnType<typeof engine.profileFor>,
      condition: "baseline" | "envelope" | "developed",
    ): Promise<GenerationRecord[]> => {
      const records: GenerationRecord[] = [];
      for (let repetition = 0; repetition < REPS; repetition += 1) {
        records.push(
          ...(await proof.runCondition({ agent: recipient, profile, scenarios: [scenario], condition, generate })),
        );
      }
      return records;
    };

    const beforeProfile = engine.profileFor(recipient);
    const before = await runArm(beforeProfile, "baseline");
    // The control: the authored envelope without earned traits. Without it,
    // any before/after difference could just be the profile block existing.
    const beforeEnvelope = await runArm(beforeProfile, "envelope");

    const applications: string[] = [];
    const applicationRefusals: string[] = [];
    for (let index = 0; index < 4; index += 1) {
      if (applications.length >= 3) break;
      const situation = [
        handOff.task,
        `This is application ${index + 1} of 3, in a different concrete situation from the others.`,
        `Begin with "As ${recipient.name}, ..." so it is clear whose role this is.`,
        "Keep it under 120 words. Do not repeat the claim word for word.",
      ].join("\n");
      const answer = await generate({ system: proof.baselinePrompt(recipient), user: situation, maxTokens: 260 });
      const applied = engine.applyKnowledge(recipient, published.claim.id, answer.text, {
        traitId: "attentive-listening",
      });
      if (applied.ok) applications.push(answer.text);
      else applicationRefusals.push(applied.reason ?? "unknown refusal");
    }

    const reflection = engine.reflect(recipient);
    const decisions = reflection.proposals.map((proposal) => {
      const decision = engine.decide(recipient, proposal.id, "accept", {
        by: "h1.21a-proof/owner-delegated",
      });
      return decision.ok ? `accepted:${proposal.traitId}` : `refused:${decision.reason}`;
    });

    const afterProfile = engine.profileFor(recipient);
    const afterEnvelope = await runArm(afterProfile, "envelope");
    const after = await runArm(afterProfile, "developed");

    const convergence = exchange.convergence([engine.profileFor(sender), afterProfile]);
    transfer = {
      claimId: published.claim.id,
      from: sender.name,
      to: recipient.name,
      applications: applications.length,
      applicationRefusals,
      proposals: reflection.proposals.length,
      decisions,
      scoreBefore: proof.armMean(before),
      scoreEnvelopeBefore: proof.armMean(beforeEnvelope),
      scoreEnvelopeAfter: proof.armMean(afterEnvelope),
      scoreAfter: proof.armMean(after),
      passedBefore: before.some((record) => record.evaluation.passed),
      passedAfter: after.some((record) => record.evaluation.passed),
      /** developed − envelope after development: the part earned, not restated. */
      earnedDelta:
        proof.armMean(after) !== null && proof.armMean(afterEnvelope) !== null
          ? Number((proof.armMean(after)! - proof.armMean(afterEnvelope)!).toFixed(3))
          : null,
      recipientPersonalityUnchanged: beforeProfile.authored.personality === afterProfile.authored.personality,
      recipientValuesUnchanged:
        JSON.stringify(beforeProfile.values) === JSON.stringify(afterProfile.values) &&
        JSON.stringify(beforeProfile.expression) === JSON.stringify(afterProfile.expression),
      convergence: convergence.map((pair) => ({ score: pair.score, flagged: pair.flagged, shared: pair.shared })),
      earned: afterProfile.traits
        .filter((trait) => trait.status !== "candidate")
        .map((trait) => ({ id: trait.id, status: trait.status, confidence: trait.confidence })),
      answerBefore: before[0]?.text ?? null,
      answerAfter: after[0]?.text ?? null,
    };
    process.stdout.write(
      `\n— knowledge transfer ${sender.name} → ${recipient.name}: ${applications.length} application(s), ${
        reflection.proposals.length
      } proposal(s), ${decisions.join(", ") || "none"} · score ${percent(transfer.scoreBefore as number)} → envelope ${percent(
        transfer.scoreEnvelopeAfter as number,
      )} → developed ${percent(transfer.scoreAfter as number)} · earned ${signed(transfer.earnedDelta as number)} · convergence ${
        (transfer.convergence as { score: number }[])[0]?.score ?? "n/a"
      }\n`,
    );
  } catch (error) {
    transfer = { error: error instanceof Error ? error.message : String(error) };
    process.stdout.write(`\n— knowledge transfer failed: ${String(transfer.error)}\n`);
  }

  const payload = {
    mission: "H1.21A",
    generatedAt: new Date().toISOString(),
    provider: "groq",
    model: MODEL,
    calls,
    budget: BUDGET,
    answersPerScenarioPerCondition: REPS,
    complete: calls < BUDGET,
    agents: results,
    knowledgeTransfer: transfer,
    limitations: [
      "One answer per scenario per condition; this is a rubric comparison, not a significance test.",
      "The envelope arm controls for restating the authored contract; earnedDelta is developed − envelope.",
      "Proposal acceptance is owner-delegated for this proof run and uses the same decide() call the panel uses.",
      "Rubric checks are lexical and cannot judge whether clinical or scientific content is correct.",
    ],
  };

  const outPath = resolve("docs/missions/evidence/h1.21a-behavioral-proof.json");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

  process.stdout.write(`\nWrote ${outPath}\nCalls used: ${calls}/${BUDGET}\n`);

  const measured = results.filter((result) => result.report !== null);
  if (measured.length === 0) {
    process.stdout.write("No agent produced a behavioural report. There is nothing to claim.\n");
    process.exitCode = 2;
  }
}

main().catch((error) => {
  process.stderr.write(`H1.21A behavioural proof did not run: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
