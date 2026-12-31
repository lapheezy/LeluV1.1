/** Tiny mode request holder so the command palette does not pull the studio panels. */
export type StudioMode = "sketch" | "render" | "avatar" | "spatial";
let requestedMode: StudioMode | null = null;
export function openStudioMode(mode: StudioMode): void {
  requestedMode = mode;
}
export function takeRequestedStudioMode(): StudioMode | null {
  const mode = requestedMode;
  requestedMode = null;
  return mode;
}
