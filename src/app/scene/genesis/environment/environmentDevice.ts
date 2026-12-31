/** What the device asks for, read the same way by both theme slots. */
export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const isPhone = () => typeof window !== "undefined" && window.innerWidth < 720;
/** Windows re-form once per change, in a share of the change's own time. */
export const reformMs = (changeMs: number) => Math.round(Math.max(260, Math.min(3600, changeMs * 0.38)));
