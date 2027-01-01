/**
 * Two lines of work met in the motion panel: the phone's shorter list, and one
 * real zodiac wheel (ZodiacSky) behind both zodiac names. Both must hold.
 */
import test from "node:test";
import assert from "node:assert/strict";
import React, { act } from "react";
import { mount } from "./support/fiberStage";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { followBody, followedBody } from "../src/core/cosmos/motion/follow";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";

type El = React.ReactElement<Record<string, any>>;

function all(node: React.ReactNode, out: El[] = []): El[] {
  React.Children.forEach(node, (child) => {
    if (!React.isValidElement(child)) return;
    out.push(child as El);
    all((child as El).props.children, out);
  });
  return out;
}

async function open(width: number) {
  const g = globalThis as any;
  const before = g.window;
  g.window = Object.assign(new EventTarget(), { innerWidth: width });
  const store = new MotionStore({ storage: null, now: () => 0 });
  let tree: React.ReactNode = null;
  const Panel = () => {
    tree = MotionPanel({ store });
    return null;
  };
  const stage = await mount(<Panel />);
  const select = () => all(tree).find((e) => e.type === "select" && e.props["aria-label"] === "Object")!;
  return {
    select,
    ids: () => all(select()).filter((e) => e.type === "option").map((e) => e.props.value as string),
    pick: (id: string) => act(async () => select().props.onChange({ target: { value: id } })),
    follow: () => act(async () => all(tree).find((e) => e.type === "button" && e.props.children === "Follow")!.props.onClick()),
    close: async () => {
      await stage.unmount();
      followBody(null);
      if (before === undefined) delete g.window;
      else g.window = before;
    },
  };
}

test("a phone offers the zodiac it now draws, and still no neighbour system", async () => {
  const panel = await open(390);
  const ids = panel.ids();
  await panel.close();
  assert.ok(ids.includes("zodiac"));
  assert.ok(!ids.some((id) => /^solar-system-\d/.test(id)), ids.join(", "));
});

test("either zodiac name keeps its place in the list and moves the one real wheel", async () => {
  const panel = await open(390);
  await panel.pick("zodiac-signs");
  assert.equal(panel.select().props.value, "zodiac-signs");
  await panel.follow();
  const followed = followedBody();
  await panel.close();
  assert.equal(followed, "zodiac");
});
