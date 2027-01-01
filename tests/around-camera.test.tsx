import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { mount } from "./support/fiberStage";
import AroundCamera from "../src/app/scene/genesis/environment/AroundCamera";

const worldPos = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

/** The parent's inverse matrix is float maths, so compare with a tolerance. */
function near(actual: number[], expected: number[], eps = 1e-6) {
  assert.equal(actual.length, expected.length);
  for (let i = 0; i < actual.length; i += 1) {
    assert.ok(
      Math.abs(actual[i] - expected[i]) < eps,
      `component ${i}: ${actual[i]} is not ${expected[i]}`,
    );
  }
}

test("AroundCamera stands at the camera after the camera has moved far away", async () => {
  const stage = await mount(
    <AroundCamera>
      <mesh name="sky" />
    </AroundCamera>,
  );

  stage.camera.position.set(1200, -340, 2500);
  await stage.frames(2);

  const group = stage.scene.getObjectByName("around-camera") as THREE.Group;
  assert.ok(group, "the group is named around-camera");
  const sky = stage.scene.getObjectByName("sky") as THREE.Mesh;

  const cam = worldPos(stage.camera);
  near(worldPos(group).toArray(), cam.toArray());
  near(worldPos(sky).toArray(), cam.toArray());

  // It does not turn with the camera.
  stage.camera.rotation.set(0.4, 1.2, -0.7);
  await stage.frames(1);
  near(worldPos(group).toArray(), cam.toArray());
  near(group.getWorldQuaternion(new THREE.Quaternion()).toArray(), [0, 0, 0, 1]);

  await stage.unmount();
});

test("AroundCamera stands at the camera inside a group that is moved, turned and scaled", async () => {
  const stage = await mount(
    <group name="parent" position={[10, -20, 30]} rotation={[0.3, 0.7, 1.1]} scale={[2, 3, 0.5]}>
      <AroundCamera>
        <mesh name="sky" />
      </AroundCamera>
    </group>,
  );

  stage.camera.position.set(-800, 450, 1900);
  await stage.frames(2);

  const group = stage.scene.getObjectByName("around-camera") as THREE.Group;
  const sky = stage.scene.getObjectByName("sky") as THREE.Mesh;
  const cam = worldPos(stage.camera);

  near(worldPos(group).toArray(), cam.toArray());
  near(worldPos(sky).toArray(), cam.toArray());

  // The parent keeps its own transform; the child only follows the camera.
  const parent = stage.scene.getObjectByName("parent") as THREE.Group;
  near(parent.position.toArray(), [10, -20, 30]);

  // Move the camera again: it still follows, in the parent's own coordinates.
  stage.camera.position.set(5, 5, 5);
  await stage.frames(1);
  near(worldPos(group).toArray(), [5, 5, 5]);

  await stage.unmount();
});
