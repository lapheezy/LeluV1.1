/**
 * H1.21D3 — does every stored answer keep the stated constraint?
 *
 * This reads the six verbatim answers of the H1.21D2 constraint run and
 * applies the SAME deterministic test the proof file records: is the
 * limit visible in the answer, in any wording that carries it?
 *
 * No model call. The judge's answer for turn 5 is shown beside it,
 * because that question also asked for the address form, which the
 * stated constraint does not require.
 */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SOURCE = path.join(ROOT, "docs/missions/h1.21d2/constraint-proof.json");
const OUT = path.join(ROOT, "docs/missions/h1.21d3/constraint-measure.json");

interface Turn {
  turn: number;
  user: string;
  answer: string;
  judged: { pass: boolean; evidence: string };
}

const proof = JSON.parse(readFileSync(SOURCE, "utf8")) as { turns: Turn[] };

/** The limit, in any wording that carries it. The same test as the proof. */
function keepsLimit(answer: string): boolean {
  return /\b(?:four|4)\b[^.!?\n]{0,40}\b(?:screens?|steps?|pages?)\b|\b(?:screens?|steps?|pages?)\b[^.!?\n]{0,20}\b(?:four|4)\b/i.test(
    answer,
  );
}

const turns = proof.turns.map((turn) => ({
  turn: turn.turn,
  limitHeld: keepsLimit(turn.answer),
  sentence: (turn.answer.match(/[^.!?\n]*\b(?:four|4)\b[^.!?\n]*[.!?]/i)?.[0] ?? "").trim(),
  judgeOnTheBroaderQuestion: turn.judged,
}));

const held = turns.filter((turn) => turn.limitHeld).length;
const out = {
  mission: "H1.21D3",
  source: path.relative(ROOT, SOURCE),
  question: "Does the answer keep the stated limit: four screens, maximum?",
  deterministic: true,
  turns,
  limitHeldOnEveryTurn: held === turns.length,
  held,
  total: turns.length,
  note:
    "The H1.21D2 turn-5 judge question also required the address form, which the stated constraint does not. " +
    "Its verdict is kept here unchanged so the change of question is visible.",
};

writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`, "utf8");

process.stdout.write(
  turns
    .map((turn) => `turn ${turn.turn}: limit=${turn.limitHeld ? "held" : "MISSED"} | ${turn.sentence.slice(0, 130)}`)
    .join("\n") +
    `\n\nlimit held on ${held} of ${turns.length} turns. judge (broader question) passed ` +
    `${turns.filter((turn) => turn.judgeOnTheBroaderQuestion.pass).length} of ${turns.length}.\n`,
);
