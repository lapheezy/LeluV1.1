import { readFileSync } from 'node:fs';

const TARGET = 'src/core/conversation/text.ts';
const CLAMP_SOURCE = require('./clamp');

const source = readFileSync(TARGET, 'utf8');
const match = CLAMP_SOURCE.exec(source);
if (!match) {
  console.log(JSON.stringify({ error: 'the clamp function was not found in the file' }));
} else {
  const evaluate = new Function('value', 'min', 'max', `return clamp(value, min, max);`) as (value: number, min: number, max: number) => number;
  const inputs = [NaN, 0.5, 5, -2];
  const results = inputs.map((input) => evaluate(input, 0, 1));
  console.log(JSON.stringify({ source: TARGET, symbol: 'clamp', inputs, results }));
}