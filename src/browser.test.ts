import assert from 'node:assert/strict';
import test from 'node:test';

process.env.WORKSPACE_MCP_ROOTS ??= process.cwd();
process.env.WORKSPACE_MCP_TOKEN ??= 'test-token-that-is-long-enough';
const { pressKeyFor } = await import('./browser.js');

test('pressKeyFor releases the key after the requested hold', async () => {
  const events: string[] = [];
  await pressKeyFor({
    async down(key) { events.push(`down:${key}`); },
    async up(key) { events.push(`up:${key}`); },
  }, 'KeyA', 1);
  assert.deepEqual(events, ['down:KeyA', 'up:KeyA']);
});
