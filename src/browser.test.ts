import assert from 'node:assert/strict';
import test from 'node:test';

process.env.WORKSPACE_MCP_ROOTS ??= process.cwd();
process.env.WORKSPACE_MCP_TOKEN ??= 'test-token-that-is-long-enough';
const { parseTarget, pressKeyFor } = await import('./browser.js');

test('pressKeyFor releases the key after the requested hold', async () => {
  const events: string[] = [];
  await pressKeyFor({
    async down(key) { events.push(`down:${key}`); },
    async up(key) { events.push(`up:${key}`); },
  }, 'KeyA', 1);
  assert.deepEqual(events, ['down:KeyA', 'up:KeyA']);
});

test('parseTarget detects first/last prefix or suffix', () => {
  assert.deepEqual(parseTarget('Enviar'), { text: 'Enviar', last: false });
  assert.deepEqual(parseTarget('first Enviar'), { text: 'Enviar', last: false });
  assert.deepEqual(parseTarget('last Enviar'), { text: 'Enviar', last: true });
  assert.deepEqual(parseTarget('Enviar last'), { text: 'Enviar', last: true });
  assert.deepEqual(parseTarget('  #btn  '), { text: '#btn', last: false });
});
