/**
 * ==========================================================
 * LÉLU — H1.21B RE-ANALYSIS (no inference)
 *
 * The first analysis compared developed against traited over
 * EVERY scenario. One of the two coordination scenarios had no
 * procedure installed for its trait, so its movement could not
 * have come from the procedure — it was the run-to-run noise floor.
 *
 * This script re-derives the reports from the SAME recorded
 * answers. It makes no provider call, changes no threshold, no
 * rubric and no prompt: it only attributes a procedure to the
 * scenarios whose own trait the procedure treated, and reports the
 * untreated movement separately as noise.
 * ==========================================================
 */

import { readFileSync, writeFileSync } from "node:fs";
import {
  EXECUTIVE_AGENT_TEMPLATES,
  SCIENTIFIC_AGENT_TEMPLATES,
  AGENT_TEMPLATES,
  agentFromTemplate,
} from "../src/core/agents/AgentTemplates";
import type { LeluAgent } from "../src/core/agents/AgentTypes";
import AgentBehavioralProof, {
  type BehavioralProofReport,
  type GenerationRecord,
} from "../src/core/identity/personality/AgentBehavioralProof";

const PATH = "docs/missions/evidence/h1.21b-procedural-proof.json";
const payload = JSON.parse(readFileSync(PATH, "utf8")) as Record<string, any>;
const TEMPLATES = [...AGENT_TEMPLATES, ...EXECUTIVE_AGENT_TEMPLATES, ...SCIENTIFIC_AGENT_TEMPLATES];
const proof = new AgentBehavioralProof();

function agentFor(templateId: string): LeluAgent {
  const template = TEMPLATES.find((item) => item.id === templateId);
  if (!template) throw new Error(`no template ${templateId}`);
  return agentFromTemplate(template);
}

function rebuild(report: BehavioralProofReport, agent: LeluAgent): BehavioralProofReport {
  return proof.compare({
    agent,
    scenarioIds: report.scenarioIds,
    baseline: report.baseline as GenerationRecord[],
    envelope: report.envelope as GenerationRecord[],
    traited: report.traited as GenerationRecord[],
    developed: report.developed as GenerationRecord[],
    development: report.development,
    startedAt: report.startedAt,
  });
}

for (const entry of payload.agents as { templateId: string; report: BehavioralProofReport | null }[]) {
  if (!entry.report) continue;
  entry.report = rebuild(entry.report, agentFor(entry.templateId));
}

const transfer = payload.knowledgeTransfer as Record<string, any> | null;
if (transfer?.report) {
  transfer.report = rebuild(transfer.report as BehavioralProofReport, agentFor("marketing"));
}

const measured = (payload.agents as { templateId: string; report: BehavioralProofReport | null }[]).filter(
  (entry): entry is { templateId: string; report: BehavioralProofReport } => entry.report !== null,
);
const improved = measured.filter((entry) => entry.report.procedureVerdict === "procedure-improved");
const regressions = measured.flatMap((entry) =>
  entry.report.targeted.materialRegressions.map((scenarioId) => `${entry.templateId}/${scenarioId}`),
);
const treatedGains = measured.map((entry) => ({
  agent: entry.templateId,
  treatedScenarios: entry.report.targeted.scenarios.filter((row) => row.treated).map((row) => row.scenarioId),
  treatedGain: entry.report.targeted.treatedProcedureGain,
  untreated: entry.report.targeted.untreated,
}));

payload.analysisVersion = 2;
payload.analysisNote =
  "Re-derived from the same recorded answers. A procedure is attributed only to scenarios whose own role trait it treated; movement in untreated scenarios is reported separately as the noise floor. No threshold, rubric, prompt or answer was changed.";
payload.aggregate = {
  ...payload.aggregate,
  procedureImproved: improved.map((entry) => entry.templateId),
  materialRegressions: regressions,
  treatedGains,
  verdict:
    improved.length === measured.length && regressions.length === 0
      ? "PASS"
      : improved.length > 0 && regressions.length === 0
        ? "PARTIAL"
        : "FAIL",
};

writeFileSync(PATH, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

for (const entry of measured) {
  const t = entry.report.targeted;
  console.log(
    `${entry.templateId}: treated ${t.treatedProcedureGain === null ? "—" : t.treatedProcedureGain.toFixed(3)} (${entry.report.procedureVerdict}) · all-scenario ${t.procedureGain === null ? "—" : t.procedureGain.toFixed(3)} · treated [${t.scenarios
      .filter((row) => row.treated)
      .map((row) => `${row.scenarioId} ${row.procedureGain}`)
      .join(", ")}] · untreated [${t.untreated.map((row) => `${row.scenarioId} ${row.procedureGain}`).join(", ")}]`,
  );
}
console.log("aggregate verdict:", payload.aggregate.verdict);
