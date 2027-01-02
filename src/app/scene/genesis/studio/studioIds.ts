/** Tiny artifact-window id helpers (no store imports). */
export const ARTIFACT_WINDOW_PREFIX = "artifact:";
export const artifactWindowId = (id: string) => `${ARTIFACT_WINDOW_PREFIX}${id}`;
export const artifactIdOf = (moduleId: string) =>
  moduleId.startsWith(ARTIFACT_WINDOW_PREFIX) ? moduleId.slice(ARTIFACT_WINDOW_PREFIX.length) : null;
