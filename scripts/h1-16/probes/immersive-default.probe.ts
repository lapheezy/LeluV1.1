/**
 * PROBE — what does the immersive initializer return for each stored state?
 *
 * Pulls the arrow function out of the real useState initializer and evaluates
 * it against four storage situations: key absent, "false", "true", and no
 * localStorage at all.
 *
 * Prints one JSON line: {"results": [true, false, true, true]}
 */

import { readFileSync } from "node:fs";

const TARGET = "src/app/scene/genesis/chat/thread/ThreadStage.tsx";
const KEY = "lelu.thread.immersive";

const source = readFileSync(TARGET, "utf8");
const anchor = source.indexOf("const [immersive, setImmersive] = useState(");
if (anchor < 0) {
  console.log(JSON.stringify({ error: "the immersive initializer was not found" }));
} else {
  /* Find the closing paren that ends useState( ... ) by counting depth. */
  const open = source.indexOf("(", anchor);
  let depth = 0;
  let close = -1;
  for (let index = open; index < source.length; index += 1) {
    const char = source[index];
    if (char === "(") depth += 1;
    else if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        close = index;
        break;
      }
    }
  }
  const initializer = source.slice(open + 1, close);
  const evaluate = new Function("localStorage", `return (${initializer})();`) as (storage: unknown) => boolean;
  const fake = (value: string | null) => ({ getItem: (key: string) => (key === KEY ? value : null) });
  const results = [
    evaluate(fake(null)),
    evaluate(fake("false")),
    evaluate(fake("true")),
    evaluate(undefined),
  ];
  console.log(
    JSON.stringify({
      source: TARGET,
      initializer: initializer.slice(0, 200),
      cases: ["absent", "stored=false", "stored=true", "no localStorage"],
      results,
    }),
  );
}
