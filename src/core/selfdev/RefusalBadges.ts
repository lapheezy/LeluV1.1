export function refusalBadge(code: string): string {
  return code === "inside-existing-test" ? "BLOCK" : "TEST";
}
