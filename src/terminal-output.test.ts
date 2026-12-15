import assert from 'node:assert/strict';
import test from 'node:test';
import { escapeTerminalOutput } from './terminal-output.js';

test('terminal output renders NUL bytes visibly without returning NUL characters', () => {
  const result = escapeTerminalOutput(`before\0after`);
  assert.equal(result, 'before\\u0000after');
  assert.equal(result.includes('\0'), false);
});
