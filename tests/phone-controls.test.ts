/** The phone's controls sheet and the kept windows (Mission 47.1, round 3): the parts that need no browser. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sheetRoom } from "../src/app/scene/genesis/home/controlsSheet";

test("the sheet stands between the notice and the chat box, whatever the notice's height", () => {
  for (const notice of [0, 103, 133, 212]) {
    const { room, alone } = sheetRoom(664, notice), top = 664 - 8 - room;
    assert.equal(alone, false);
    assert.ok(top >= notice, `top ${top} under a notice that ends at ${notice}`);
    assert.ok(top >= 64, "clear of the header");
  }
});

test("a phone on its side gives the sheet the room and the notice steps aside", () => {
  assert.deepEqual(sheetRoom(255, 133), { room: 239, alone: true });
});

test("no hover style on the theme controls reaches a finger, and no field makes an iPhone zoom", () => {
  const css = readFileSync("src/app/scene/genesis/environment/themeControls.css", "utf8");
  for (const line of css.split("\n").filter((l) => l.includes(":hover"))) assert.match(line, /@media \(hover: hover\)/);
  assert.match(css, /\.tc-seconds input \{[^}]*font-size: 16px/);
});
