{
    import { readFileSync } from 'node:fs';

    const TARGET = 'src/app/scene/genesis/chat/thread/ThreadStage.tsx';
    const WIDTHS = [699, 700, 900];

    const source = readFileSync(TARGET, 'utf8');
    const match = /const chatH = size\.h\s*(<=|>=|<|>)\s*(\d+);/.exec(source);
    if (!match) {
      console.log(JSON.stringify({ error: 'the chatH comparison was not found in the file' }));
    } else {
      const operator = match[1];
      const threshold = Number(match[2]);
      const expression = `h ${operator ?? "?"} ${threshold}`;
      const evaluate = new Function('h', `return ${expression};`) as (h: number) => boolean;
      const results = WIDTHS.map((width) => evaluate(width));
      console.log(JSON.stringify({ source: TARGET, operator: operator ?? "?", threshold, widths: WIDTHS, results }));
    }
  }