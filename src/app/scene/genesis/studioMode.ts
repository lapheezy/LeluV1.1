/** Which mode Genesis Studios should open in. The command palette asks; the studio reads it once. */

export type StudioMode = "sketch" | "render" | "avatar" | "spatial";

let requested: StudioMode | null = null;

export function openStudioMode(mode: StudioMode): void {
  requested = mode;
}

export const requestedStudioMode = (): StudioMode | null => requested;
export function clearStudioMode(): void { requested = null; }
