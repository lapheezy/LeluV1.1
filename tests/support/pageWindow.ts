/**
 * A window for tests that need one: it hears and sends events, and is gone
 * again afterwards. Node has CustomEvent of its own.
 *
 *   await withWindow(async (page) => {
 *     page.dispatchEvent(new CustomEvent("cosmos-navigate", { detail }));
 *   });
 */
export async function withWindow<T>(run: (page: EventTarget) => T | Promise<T>): Promise<T> {
  const g = globalThis as { window?: unknown };
  const had = "window" in g;
  const old = g.window;
  const page = new EventTarget();
  g.window = page;
  try {
    return await run(page);
  } finally {
    if (had) g.window = old;
    else delete g.window;
  }
}
