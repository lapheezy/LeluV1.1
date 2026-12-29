import { readFileSync } from 'node:fs';

const TARGET = 'src/app/scene/genesis/chat/thread/ThreadStage.tsx';
const FX_MODES = ['auto', 'full', 'light'];

const source = readFileSync(TARGET, 'utf8');
const results = FX_MODES.map((fx) => {
  const match = /const next = (?:auto|full|light) ?= ?(full|light|auto);/.exec(source);
  if (!match) {
    console.log(JSON.stringify({ error: 'the next assignment was not found in the file' }));
  } else {
    const next = match[1];
    return next;
  }
});
console.log(JSON.stringify({ source: TARGET, expression: 'const next = (?:auto|full|light) ?= ?(full|light|auto);', inputs: FX_MODES, results }));