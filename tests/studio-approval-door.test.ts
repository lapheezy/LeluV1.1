/** What she asks for in the Studio has a door, and a yes covers only what was asked. */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import StudioApprovals from "../src/core/studio/StudioApprovals";
import { APPS } from "../src/app/scene/genesis/home/homeCatalog";

let store: StudioApprovals;
beforeEach(() => { store = StudioApprovals.resetForTests(); });
const ask = (serverId: string, action = "secret-management") => store.request({ projectId: "p1", action, reason: "Rotate the preview key because it is old.", serverId });

test("the panel that decides is a window the app can open", () => {
  const ui = readFileSync(new URL("../src/app/scene/genesis/GenesisInterface.tsx", import.meta.url), "utf8");
  assert.match(ui, /"software-studio": .*<GenesisStudioPanel/);
  assert.ok(APPS.some((a) => a.id === "software-studio"));
  assert.match(readFileSync(new URL("../src/core/presence/sources.ts", import.meta.url), "utf8"), /panel: "software-studio"/);
});

test("a yes settles the request she made, not a second one, and only for that action", () => {
  const mine = ask("s1");
  store.settle({ id: "s1", projectId: "p1", action: "secret-management", reason: mine.reason }, "approved", "owner");
  assert.equal(store.list().length, 1);
  assert.equal(store.get(mine.id)!.status, "approved");
  assert.ok(store.authorizationFor("p1", "secret-management"));
  assert.equal(store.authorizationFor("p1", "production-deploy"), null, "approving a key change must not allow publishing");
});

test("a no is a no, and she hears both", () => {
  let heard = 0;
  store.subscribe(() => heard++);
  const mine = ask("s1");
  store.settle({ id: "s1", projectId: "p1", action: "secret-management", reason: mine.reason }, "denied", "owner");
  assert.equal(store.get(mine.id)!.status, "denied");
  assert.equal(store.authorizationFor("p1", "secret-management"), null);
  assert.equal(heard, 2);
});

test("a request that outlived a reload can still be settled", () => {
  const next = store.settle({ id: "s9", projectId: "p1", action: "paid-service", reason: "Turn on the paid search service." }, "approved", "owner");
  assert.equal(next.serverId, "s9");
  assert.ok(store.authorizationFor("p1", "paid-service"));
});
