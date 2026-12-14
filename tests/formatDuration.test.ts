import { formatDuration } from '../src/app/scene/genesis/integration/useIntegration';

import assert from 'node:assert/strict';
import test from 'node:test';

const testCases = [
  { input: 3600000, expected: '1h 0m' },
  { input: 5400000, expected: '1h 30m' },
  { input: 7261000, expected: '2h 1m' }
];

test('formatDuration handles durations correctly', () => {
  testCases.forEach(({ input, expected }) => {
    assert.strictEqual(formatDuration(input), expected);
  });
});
