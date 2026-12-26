/**
 * Keep the platform's screenshot feature, but stop it from fetching
 * html2canvas-pro (45 KB gzip, external CDN) on every boot.
 *
 * `@vly-ai/integrations` preloads the library as soon as its module runs
 * (`initScreenshotListener` → `loadHtml2Canvas()`). Its own message handler
 * already loads the library on demand when a `vly-screenshot-request`
 * arrives, so removing only the eager preload call keeps screenshots working
 * and removes a third-party request from the first screen.
 */
import type { Plugin } from "vite";

const PRELOAD = /void loadHtml2Canvas\(\)\.catch\(\(error\) => \{\s*console\.warn\("\[VLY Screenshot\] Failed to preload screenshot library", error\);\s*\}\);/;

export function lazyVlyScreenshotPlugin(): Plugin {
  return {
    name: "lelu-lazy-vly-screenshot",
    enforce: "pre",
    transform(code, id) {
      if (!id.includes("@vly-ai/integrations")) return null;
      if (!PRELOAD.test(code)) return null;
      return { code: code.replace(PRELOAD, "/* preload removed: loaded on screenshot request */"), map: null };
    },
  };
}
