import { formatDuration } from '../src/app/scene/genesis/integration/useIntegration';

import assert from 'node:assert/strict';

import test from 'node:test';

test('formatDuration handles 60 seconds correctly', () => {
  assert.strictEqual(formatDuration(60000), '1m 0s');
});

test('formatDuration handles 119500 milliseconds correctly', () => {
  assert.strictEqual(formatDuration(119500), '1m 59s');
});

test('formatDuration handles 3599600 milliseconds correctly', () => {
  assert.strictEqual(formatDuration(3599600), '59m 59s');
});
