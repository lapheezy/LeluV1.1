import type { AvatarCommandKind } from "../../../../core/avatar/AvatarCommandBus";

/**
 * Commands that move her whole body (not only her face).
 * Kept in its own module so the companion does not import LeluBody
 * (and three.js) just to read this set on a device that draws her in 2D.
 */
export const FULL_BODY_COMMANDS = new Set<AvatarCommandKind>([
  "sit",
  "stand",
  "leave",
  "return",
  "dance",
  "move",
  "jump",
  "bow",
]);
