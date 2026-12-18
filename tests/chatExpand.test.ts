import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { chatExpand } from '../src/app/scene/genesis/chat/chatExpand';

test('chatExpand store initializes with collapsed state', () => {
  const state = chatExpand.get();
  assert.strictEqual(state.expanded, false, 'default expanded should be false');
});
