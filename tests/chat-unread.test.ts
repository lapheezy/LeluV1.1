import assert from "node:assert/strict";
import test from "node:test";
import MultiChatStore from "../src/core/multichat/MultiChatStore";

test("a reply nobody saw is unread until its conversation is looked at", () => {
  const store = MultiChatStore.getInstance();
  const id = store.getActiveId();
  const unread = () => store.list().find((c) => c.id === id)!.unread;
  store.markRead(id);
  store.markUnread(id);
  assert.equal(unread(), 1, "even the active conversation can be put away while she answers");
  store.markUnread(id);
  assert.equal(unread(), 1, "one unseen reply is not counted twice");
  store.markRead(id);
  assert.equal(unread(), 0);
});
