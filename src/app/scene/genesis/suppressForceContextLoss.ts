/** Kept out of SceneResourceDisposer.tsx so the shell can use it without importing react-three-fiber. */
export function suppressForceContextLoss(gl: { forceContextLoss?: () => void }): void {
  if (typeof gl.forceContextLoss === "function") gl.forceContextLoss = () => {};
}
