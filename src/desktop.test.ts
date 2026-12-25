import assert from 'node:assert/strict';
import test from 'node:test';

process.env.WORKSPACE_MCP_ROOTS ??= process.cwd();
process.env.WORKSPACE_MCP_TOKEN ??= 'test-token-that-is-long-enough';
const { escapeSendKeys } = await import('./desktop.js');

test('escapeSendKeys escapes SendKeys metacharacters', () => {
  assert.equal(escapeSendKeys('hola'), 'hola');
  assert.equal(escapeSendKeys('a+b^c%d~e'), 'a{+}b{^}c{%}d{~}e');
  assert.equal(escapeSendKeys('{x}'), '{{}x{}}');
  assert.equal(escapeSendKeys('uno\ndos'), 'uno{ENTER}dos');
});
