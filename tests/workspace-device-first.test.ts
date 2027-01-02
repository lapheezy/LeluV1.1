/**
 * LÉLU — THE WORKSPACE SHOWS WHAT IS ON THE DEVICE BEFORE THE SERVER ANSWERS
 *
 * CATEGORY: unit. It waited for two server requests, up to 5 s each, and for the
 * task engine's some 200 files before it listed conversations already in memory.
 * On a busy machine the desktop check then found no conversation to open.
 */
import assert from "node:assert/strict";
import test from "node:test";
import MultiChatStore from "../src/core/multichat/MultiChatStore";
import { gatherBriefing, gatherDeviceFirst, type BriefItem } from "../src/core/workspace/briefing";

type Shown = { items: BriefItem[]; knowledge: unknown; complete: boolean };

test("a conversation is listed while the server is still silent, and its answer is added later", async () => {
  const id = MultiChatStore.getInstance().create("Device first").id;
  let answer!: (value: { journal: Array<{ file: string; date: string; title: string }>; knowledge: { news: boolean } }) => void;
  const shown: Shown[] = [];
  const done = gatherDeviceFirst(new Promise<Parameters<typeof answer>[0]>((resolve) => (answer = resolve)), (items, knowledge, complete) => shown.push({ items, knowledge, complete }));
  while (!shown.some((s) => s.items.some((item) => item.id === `c-${id}`))) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(shown.some((s) => s.items.some((item) => item.id === `c-${id}`)), "her own list does not wait");
  assert.deepEqual([shown[0].knowledge, shown[0].complete], [null, false], "nothing is claimed about a server that has not answered");

  answer({ journal: [{ file: "journal/2027-01-02-x.md", date: "2027-01-02", title: "X" }], knowledge: { news: true } });
  await done;
  const last = shown.at(-1)!;
  assert.ok(last.items.some((item) => item.id === `c-${id}`));
  assert.ok(last.items.some((item) => item.id === "j-journal/2027-01-02-x.md"));
  assert.deepEqual([last.knowledge, last.complete], [{ news: true }, true]);
  assert.equal(shown.filter((s) => s.complete).length, 1);
});

test("an authority that answers late holds back nobody else, and keeps its place", async () => {
  const parts: string[][] = [];
  const all = await gatherBriefing([{ file: "journal/a.md", date: "2027-01-02", title: "A" }], (soFar) => parts.push(soFar.map((item) => item.id)));
  assert.ok(parts.length >= 2, "each authority is shown as it answers");
  const ids = all.map((item) => item.id);
  for (const part of parts) assert.deepEqual(part, ids.filter((id) => part.includes(id)));
});
