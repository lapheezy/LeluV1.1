import test from "node:test";
import assert from "node:assert/strict";
import {
  buildOpeningBriefing,
  detectMissingIntegrations,
  formatOpeningBriefing,
  rankOpeningItems,
  type OpeningBriefingOptions,
} from "../src/core/workspace/openingBriefing.ts";
import type { BriefItem } from "../src/core/workspace/briefing.ts";

const NOW = Date.parse("2026-12-18T12:00:00Z");
const items: BriefItem[] = [
  {
    id: "t-1",
    section: "future",
    title: "Finish the visual acceptance loop",
    detail: "Running task with a real deadline pressure",
    time: NOW - 30 * 60_000,
    tag: "running",
    open: { kind: "panel", panel: "workspaces" },
  },
  {
    id: "c-1",
    section: "previous",
    title: "Older conversation",
    time: NOW - 20 * 24 * 3_600_000,
    tag: "4 messages",
    open: { kind: "conversation", id: "c1" },
  },
  {
    id: "p-1",
    section: "previous",
    title: "LÉLU V1.1",
    time: NOW - 5 * 3_600_000,
    tag: "12 items",
    open: { kind: "panel", panel: "projects" },
  },
  {
    id: "i-1",
    section: "future",
    title: "Blocked improvement",
    time: NOW - 2 * 24 * 3_600_000,
    tag: "blocked",
    open: { kind: "panel", panel: "evolution" },
  },
];

test("opening briefing ranks urgency, relevance and recency above stale items", () => {
  const ranked = rankOpeningItems(items, NOW);
  assert.equal(ranked[0].id, "i-1", "critical blocked item leads");
  assert.equal(ranked[1].id, "t-1", "fresh running task comes next");
  assert.ok(ranked.findIndex((r) => r.id === "c-1") > ranked.findIndex((r) => r.id === "p-1"));
  assert.ok(ranked.every((r) => r.certainty === "confirmed" && r.reason.includes("urgency")));
});

test("opening briefing separates confirmed facts, an explicit assumption and missing integrations", () => {
  const options: OpeningBriefingOptions = {
    now: NOW,
    knowledge: { youtube: { configured: false }, news: { configured: false } },
  };
  const briefing = buildOpeningBriefing(items, options);
  assert.equal(briefing.confirmedCount, 4);
  assert.equal(briefing.assumedCount, 1);
  const assumption = briefing.items.find((i) => i.certainty === "assumed");
  assert.ok(assumption);
  assert.match(assumption!.title, /^Likely current focus:/);
  assert.match(assumption!.detail ?? "", /not confirmed/i);
  assert.equal(briefing.sections.at(-1)?.title, "Assumptions");
  const missingIds = briefing.missing.map((m) => m.id);
  assert.deepEqual(missingIds, ["calendar", "music", "youtube-key", "news"]);
  assert.equal(briefing.missing.find((m) => m.id === "calendar")?.state, "not-implemented");
  assert.equal(briefing.missing.find((m) => m.id === "news")?.state, "blocked");
  const text = formatOpeningBriefing(briefing);
  assert.match(text, /\(confirmed\)/);
  assert.match(text, /\(assumed\)/);
  assert.match(text, /\[Missing integrations\]/);
  assert.match(text, /Calendar and deadlines: No calendar store/);
});

test("configured providers are not reported missing", () => {
  const missing = detectMissingIntegrations({ youtube: { configured: true }, news: { configured: true } });
  assert.deepEqual(missing.map((m) => m.id), ["calendar", "music"]);
});

test("empty workspace stays honest and makes no assumed focus", () => {
  const briefing = buildOpeningBriefing([], { now: NOW, knowledge: null });
  assert.equal(briefing.items.length, 0);
  assert.equal(briefing.confirmedCount, 0);
  assert.equal(briefing.assumedCount, 0);
  assert.equal(briefing.missing.length, 2);
  assert.match(briefing.summary, /Nothing confirmed yet/);
});
