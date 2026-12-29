import { readFileSync } from 'node:fs';

const TARGET = 'src/core/cosmos/objects/CosmosObjectTypes.ts';
const INPUTS = [NaN, 20, 0, 3];

const source = readFileSync(TARGET, 'utf8');
const match = /export function clampScale\(n: number\): number {.*?return Math.min\(12, Math.max\(0.05, n\));/.exec(source);
if (!match) {
  console.log(JSON.stringify({ error: 'the clampScale function was not found in the file' }));
} else {
  const evaluate = new Function('n', `return ${match[0].replace(/.*?return Math.min\(12, Math.max\(0.05, n\));/, '')};`) as (n: number) => number;
  const results = INPUTS.map((input) => evaluate(input));
  console.log(JSON.stringify({ source: TARGET, symbol: 'clampScale', inputs: INPUTS, results }));
}