/** Notices: priority, how long they stay, what waits, what never shouts (Mission 47.1). */
import assert from "node:assert/strict";
import test from "node:test";
import type { NotificationRecord } from "../src/core/notifications/NotificationProvider";
import { noticeOf, stackNotices, stayMs, toneOf } from "../src/core/notifications/NoticeStack";

const n = (id: string, type: NotificationRecord["type"], timestamp = 1) => noticeOf({ id, title: `t ${id}` }, { id, title: "t", type, priority: 5, timestamp }, 0);

test("what happened decides how important it is, even when the caller said nothing", () => {
  assert.equal(n("a", "approval").priority, 2);
  assert.equal(noticeOf({ id: "x", title: "Lélu Error" }, undefined, 5).type, "failure");
  assert.equal(noticeOf({ id: "x", title: "Saved" }, undefined, 5).priority, 5);
  assert.deepEqual([toneOf(n("a", "failure")), toneOf(n("b", "approval")), toneOf(n("c", "reply")), toneOf(n("d", "info"))], ["danger", "warning", "accent", "quiet"]);
});

test("a failure waits for the person; something to know leaves by itself, later if there is more to read", () => {
  assert.equal(stayMs(n("a", "failure")), null);
  const short = stayMs(n("a", "info"))!, long = stayMs({ ...n("a", "info"), body: "x".repeat(200) })!;
  assert.ok(short >= 5000 && long > short && long <= 12000);
});

test("the important comes first, trivial notices wait beside it, minimised ones are kept apart and nothing is lost", () => {
  const all = [n("i1", "info", 1), n("i2", "info", 2), n("r", "reply", 3), n("f", "failure", 4)];
  const s = stackNotices(all, new Set(), 3);
  assert.deepEqual(s.shown.map((x) => x.id), ["f", "r"]);
  assert.deepEqual(s.waiting.map((x) => x.id), ["i2", "i1"]);
  const m = stackNotices(all, new Set(["f"]), 3);
  assert.deepEqual(m.minimized.map((x) => x.id), ["f"]);
  assert.deepEqual(m.shown.map((x) => x.id), ["r", "i2", "i1"]);
  assert.equal(s.shown.length + s.waiting.length + s.minimized.length, all.length);
});
