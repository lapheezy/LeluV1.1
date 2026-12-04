/**
 * PROBE — is the evidence she gave for her own diff actually in the diff?
 *
 * In H1.15 she accepted her own change and justified it with "only the
 * variable names and comments have been updated to reflect the new variable
 * name 'fxMode'". This probe reads the two lines she was shown and measures
 * mechanically: how many identifiers were renamed, how many comments added or
 * removed, whether quote style and indentation changed.
 *
 * It does not judge whether the verdict was right. It measures the claim.
 *
 * Prints one JSON line: {"identifiersRenamed": [], "commentsAdded": 0, "commentsRemoved": 0, ...}
 */

import { readFileSync } from "node:fs";

const EVIDENCE = "docs/missions/h1-15/evidence/intent.json";

interface IntentRecord {
  diff?: { from?: string; to?: string };
}

const record = JSON.parse(readFileSync(EVIDENCE, "utf8")) as IntentRecord;
const before = record.diff?.from ?? "";
const after = record.diff?.to ?? "";

const identifiers = (text: string): string[] => {
  const found = text.match(/[A-Za-z_$][A-Za-z0-9_$]*/g) ?? [];
  return [...new Set(found)].sort();
};
const beforeIds = identifiers(before);
const afterIds = identifiers(after);
const renamed = beforeIds.filter((identifier) => !afterIds.includes(identifier));

const comments = (text: string): string[] => (text.match(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g) ?? []).map((comment) => comment.trim());
const beforeComments = comments(before);
const afterComments = comments(after);
const commentsAdded = afterComments.filter((comment) => !beforeComments.includes(comment));
const commentsRemoved = beforeComments.filter((comment) => !afterComments.includes(comment));

const quoteStyleChanged = (text: string): string => (text.includes('"') ? "double" : text.includes("'") ? "single" : "none");

console.log(
  JSON.stringify({
    evidence: EVIDENCE,
    before,
    after,
    identifiersRenamed: renamed,
    commentsAdded: commentsAdded.length,
    commentsRemoved: commentsRemoved.length,
    /* Her claim, stated as one falsifiable value. */
    claimHolds: renamed.length > 0 || commentsAdded.length + commentsRemoved.length > 0,
    quoteStyle: { before: quoteStyleChanged(before), after: quoteStyleChanged(after) },
    indentationChanged: (before.match(/^\s*/)?.[0] ?? "") !== (after.match(/^\s*/)?.[0] ?? ""),
    identical: before.trim() === after.trim(),
  }),
);
