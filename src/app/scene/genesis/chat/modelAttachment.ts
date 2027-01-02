/** Tiny metadata helpers for uploaded 3D chat attachments (no three.js). */
export type ModelFormat = "glb" | "gltf" | "stl" | "obj";

/** An uploaded 3D file, kept as its own bytes (the original is never rewritten). */
export interface ModelAttachment {
  name: string;
  format: ModelFormat;
  /** data: URL of the file exactly as uploaded. */
  src: string;
  size: number;
}

export function modelFormatOf(name: string): ModelFormat | null {
  const match = /\.(glb|gltf|stl|obj)$/i.exec(name);
  return match ? (match[1].toLowerCase() as ModelFormat) : null;
}
