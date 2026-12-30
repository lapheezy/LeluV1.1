import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import { mount } from "./support/fiberStage";
import { withWindow } from "./support/pageWindow";
import Expanse, { visitSector } from "../src/app/scene/genesis/cosmos/Expanse";
import { SECTOR_SIZE, sectorAt, sectorsAround } from "../src/core/cosmos/space/Sectors";

function sectorNames(scene: { children: { name: string }[] }) {
  return scene.children.map((c) => c.name).filter((n) => n.startsWith("sector:")).sort();
}

describe("Expanse", () => {
  it("shows the non-void sectors around the camera and follows it", async () => {
    const stage = await mount(<Expanse />);
    await stage.frames(1);

    const expected = sectorsAround(stage.camera.position, 1)
      .filter((s) => s.kind !== "void")
      .map((s) => s.id)
      .sort();
    assert.deepEqual(sectorNames(stage.scene), expected);

    stage.camera.position.x += SECTOR_SIZE;
    await stage.frames(1);

    const expected2 = sectorsAround(stage.camera.position, 1)
      .filter((s) => s.kind !== "void")
      .map((s) => s.id)
      .sort();
    assert.deepEqual(sectorNames(stage.scene), expected2);
    assert.ok(!sectorNames(stage.scene).includes("sector:-1:0:0"));

    await stage.unmount();
  });

  it("marks every landmark with a named beacon", async () => {
    const stage = await mount(<Expanse />);
    await stage.frames(1);

    for (const sector of sectorsAround(stage.camera.position, 1)) {
      const beacon = stage.scene.getObjectByName(`landmark:${sector.id}`);
      assert.ok(beacon, `missing landmark for ${sector.id}`);
    }

    await stage.unmount();
  });

  it("visitSector dispatches cosmos-navigate with pos and lookAt", async () => {
    await withWindow(async (page) => {
      const sector = sectorAt({ x: 0, y: 0, z: 0 });
      const received: unknown[] = [];
      const handler = (e: Event) => received.push((e as CustomEvent).detail);
      page.addEventListener("cosmos-navigate", handler);
      visitSector(sector);
      page.removeEventListener("cosmos-navigate", handler);

      assert.equal(received.length, 1);
      const detail = received[0] as {
        pos: { x: number; y: number; z: number };
        lookAt: { x: number; y: number; z: number };
      };
      assert.deepEqual(detail.lookAt, sector.landmark);
      const len = Math.hypot(sector.landmark.x, sector.landmark.y, sector.landmark.z);
      assert.ok(Math.abs(detail.pos.x - (sector.landmark.x - (sector.landmark.x / len) * 60)) < 1e-9);
      assert.ok(Math.abs(detail.pos.y - (sector.landmark.y - (sector.landmark.y / len) * 60)) < 1e-9);
      assert.ok(Math.abs(detail.pos.z - (sector.landmark.z - (sector.landmark.z / len) * 60)) < 1e-9);
    });
  });
});
