import assert from 'node:assert/strict';
import test from 'node:test';
import { isBrowserUrlAllowed } from './browser-security.js';

const allowed = ['http://host.docker.internal:5173', 'http://host.docker.internal:8080'];

test('browser navigation only allows explicitly listed origins', () => {
  assert.equal(isBrowserUrlAllowed('http://host.docker.internal:5173/game', allowed), true);
  assert.equal(isBrowserUrlAllowed('http://host.docker.internal:5174/', allowed), false);
  assert.equal(isBrowserUrlAllowed('https://example.com/', allowed), false);
  assert.equal(isBrowserUrlAllowed('file:///etc/passwd', allowed), false);
  assert.equal(isBrowserUrlAllowed('http://user:pass@host.docker.internal:5173/', allowed), false);
});

test('websocket origins map to the explicitly allowed HTTP origin', () => {
  assert.equal(isBrowserUrlAllowed('ws://host.docker.internal:8080/game', allowed), true);
  assert.equal(isBrowserUrlAllowed('wss://host.docker.internal:8080/game', allowed), false);
});
