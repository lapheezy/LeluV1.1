/**
 * A stage for scene components: React Three Fiber without a browser or a
 * GPU. Frames are run by hand, so a test decides what time it is.
 *
 *   const stage = await mount(<SolarSystem />);
 *   await stage.frames(10, 0.1);      // ten frames, a tenth of a second each
 *   stage.scene.getObjectByName("x");
 *   await stage.unmount();
 *
 * Components that use <Html> from drei need a document and cannot be
 * mounted here.
 */
import { act, createRoot, extend, type RootState } from "@react-three/fiber";
import type { ReactNode } from "react";
import * as THREE from "three";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.Camera;
  frames(count: number, seconds?: number): Promise<void>;
  update(node: ReactNode): Promise<void>;
  unmount(): Promise<void>;
}

export async function mount(node: ReactNode): Promise<Stage> {
  const canvas = { style: {}, addEventListener() {}, removeEventListener() {}, width: 640, height: 480, clientWidth: 640, clientHeight: 480 } as unknown as HTMLCanvasElement;
  const gl = { domElement: canvas, render() {}, setSize() {}, setPixelRatio() {}, getPixelRatio: () => 1, dispose() {}, forceContextLoss() {}, renderLists: { dispose() {} }, shadowMap: {}, xr: { enabled: false, addEventListener() {}, removeEventListener() {}, setAnimationLoop() {} } };
  const root = createRoot(canvas);
  await root.configure({ gl: gl as never, frameloop: "never", size: { width: 640, height: 480, top: 0, left: 0 } });
  let state!: RootState;
  await act(async () => {
    state = root.render(node).getState();
  });
  let time = 0;
  return {
    get scene() { return state.scene; },
    get camera() { return state.camera; },
    async frames(count, seconds = 1 / 60) {
      for (let i = 0; i < count; i += 1) await act(async () => state.advance((time += seconds)));
      state.scene.updateMatrixWorld(true);
    },
    update: async (next) => void (await act(async () => root.render(next))),
    unmount: async () => void (await act(async () => root.unmount())),
  };
}
