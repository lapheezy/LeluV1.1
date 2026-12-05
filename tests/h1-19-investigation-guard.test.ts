/**
 * ==========================================================
 * LÉLU — H1.19: INVESTIGATION LOOP CONTROL
 *
 * H1.18 ran four investigations of twenty steps each and closed
 * none of them: the loop had no notion of progress, so an action
 * counted whether or not it returned anything new.
 *
 * These tests pin the accounting that replaces that:
 *
 *   1. Re-reading an unchanged file is NOT progress.
 *   2. The same action is refused after its allowance, with
 *      alternatives that are actually different.
 *   3. A run of actions that add nothing escalates instead of
 *      continuing.
 *   4. The action budget is finite, and a refused action does not
 *      spend it.
 *   5. "Complete" is refused while the investigation holds no
 *      evidence.
 *   6. Evidence carries its provenance.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

import InvestigationGuard, { evidenceDigest } from "../src/core/selfdev/InvestigationGuard";

const READ = (path: string) => ({ tool: "read", args: { path } });

test("the same action is refused once its allowance is spent, and never counts as progress", () => {
  const guard = new InvestigationGuard({ maxActions: 20, maxRepeatsPerAction: 2 });

  assert.equal(guard.before(READ("src/a.ts")).allowed, true);
  guard.record(READ("src/a.ts"), "contents of a");

  assert.equal(guard.before(READ("src/a.ts")).allowed, true);
  guard.record(READ("src/a.ts"), "contents of a"); // identical result: no new evidence

  const third = guard.before(READ("src/a.ts"));
  assert.equal(third.allowed, false);
  assert.equal(third.verdict, "repeat");
  assert.equal(third.previousExecutions, 2);
  assert.ok(third.alternatives.length >= 2, "a refusal has to offer a different move");
  assert.ok(
    third.alternatives.some((line) => /list the directory|search the repository|read the manifest/.test(line)),
    `expected concrete alternatives, saw ${third.alternatives.join(" | ")}`,
  );

  const status = guard.status();
  assert.equal(status.distinctEvidence, 1, "the identical re-read added no evidence");
  assert.equal(status.repeatsSuppressed, 1);
});

test("an unchanged result is not new evidence, even through a different action", () => {
  const guard = new InvestigationGuard({ maxActionsWithoutProgress: 3 });
  guard.record(READ("src/a.ts"), "same bytes");
  const second = guard.record({ tool: "read", args: { path: "src/b.ts" } }, "same bytes");
  assert.equal(second.newEvidence, false);
  assert.equal(second.noProgressStreak, 1);
});

test("a run of actions that add nothing escalates instead of continuing", () => {
  const guard = new InvestigationGuard({ maxActions: 50, maxActionsWithoutProgress: 3 });
  guard.record(READ("src/a.ts"), "contents");
  for (let index = 0; index < 3; index += 1) {
    guard.record(READ(`src/miss-${index}.ts`), "contents");
  }
  const decision = guard.before(READ("src/next.ts"));
  assert.equal(decision.allowed, false);
  assert.equal(decision.verdict, "no-progress");
  assert.match(decision.reason, /added no new evidence/);

  const escalation = guard.escalate("The file does not exist under that name.");
  assert.match(escalation, /distinct evidence: 1/);
  assert.match(escalation, /Suggested next move/);
  assert.equal(guard.status().escalation, escalation);
});

test("the budget is finite and a refused action does not spend it", () => {
  const guard = new InvestigationGuard({ maxActions: 2, maxRepeatsPerAction: 1 });
  guard.record(READ("src/a.ts"), "a");
  const repeat = guard.before(READ("src/a.ts"));
  assert.equal(repeat.allowed, false);
  assert.equal(guard.status().actions, 1, "the refused action was never taken, so it cost nothing");

  guard.record({ tool: "list", args: { path: "src" } }, "entries");
  const spent = guard.before({ tool: "grep", args: { pattern: "x" } });
  assert.equal(spent.allowed, false);
  assert.equal(spent.verdict, "budget-exhausted");
  assert.match(spent.reason, /budget \(2\) is spent/);
});

test("refusals that never run anything end the investigation instead of asking forever", () => {
  const guard = new InvestigationGuard({ maxActions: 50, maxRepeatsPerAction: 1, maxRefusals: 3 });
  guard.record(READ("src/a.ts"), "a");
  const verdicts = [1, 2, 3].map(() => guard.before(READ("src/a.ts")).verdict);
  assert.deepEqual(verdicts, ["repeat", "repeat", "repeat"], "refusals are not progress");
  const stalled = guard.before(READ("src/a.ts"));
  assert.equal(stalled.verdict, "stalled", "the strategy failed, so the investigation stops");
  assert.match(stalled.reason, /strategy has failed/i);
  assert.equal(guard.status().stalled, true);
  assert.equal(stalled.actionsUsed, 1, "nothing was charged for the refused actions");
  assert.ok(stalled.alternatives.length > 0);
});

test("completion is refused while there is no evidence, and accepted with it", () => {
  const guard = new InvestigationGuard({ requiredEvidence: 1 });
  const empty = guard.complete("I looked around and found nothing.");
  assert.equal(empty.accepted, false);
  assert.match(empty.reason, /Completion refused/);
  assert.equal(guard.status().complete, false);

  guard.record(READ("src/persistence/defaultProviders.ts"), "export function install...");
  const accepted = guard.complete("The provider registry has no durable local authority in Node.");
  assert.equal(accepted.accepted, true);
  assert.equal(guard.status().complete, true);
  assert.equal(guard.before(READ("src/anything.ts")).verdict, "complete");
});

test("evidence carries provenance: which tool, which path, which lines, when", () => {
  const guard = new InvestigationGuard();
  guard.record(READ("src/core/persistence/LocalPersistenceProvider.ts"), "kvUsable() { return typeof window !== ...", [
    { kind: "file", path: "src/core/persistence/LocalPersistenceProvider.ts", lineRange: { start: 66, end: 68 }, revision: "84267017" },
  ]);
  const evidence = guard.evidence();
  assert.equal(evidence.length, 1);
  assert.equal(evidence[0].tool, "read");
  assert.equal(evidence[0].path, "src/core/persistence/LocalPersistenceProvider.ts");
  assert.deepEqual(evidence[0].lineRange, { start: 66, end: 68 });
  assert.equal(evidence[0].revision, "84267017");
  assert.ok(evidence[0].retrievedAt > 0);
  assert.equal(evidence[0].reference, evidenceDigest("kvUsable() { return typeof window !== ..."));
});

test("evidence identity is stable for identical text and differs for changed text", () => {
  assert.equal(evidenceDigest("same text"), evidenceDigest("same text"));
  assert.notEqual(evidenceDigest("same text"), evidenceDigest("same text!"));
  // A one-character change late in a long body must change the identity; that is
  // how a corrected file counts as new evidence.
  const base = "x".repeat(1000);
  assert.notEqual(evidenceDigest(`${base}a`), evidenceDigest(`${base}b`));
});
