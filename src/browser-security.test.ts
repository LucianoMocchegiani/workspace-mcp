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

test('wildcard allows public sites but blocks loopback and private addresses', () => {
  const any = ['*'];
  assert.equal(isBrowserUrlAllowed('https://example.com/', any), true);
  assert.equal(isBrowserUrlAllowed('http://localhost:3020/mcp', any), false);
  assert.equal(isBrowserUrlAllowed('http://127.0.0.1:5432/', any), false);
  assert.equal(isBrowserUrlAllowed('http://192.168.0.1/', any), false);
  assert.equal(isBrowserUrlAllowed('http://172.20.1.1/', any), false);
  assert.equal(isBrowserUrlAllowed('http://169.254.169.254/', any), false);
  assert.equal(isBrowserUrlAllowed('http://[::1]:3000/', any), false);
  assert.equal(isBrowserUrlAllowed('ws://localhost:3020/', any), false);
  assert.equal(isBrowserUrlAllowed('file:///etc/passwd', any), false);
  assert.equal(isBrowserUrlAllowed('http://user:pass@example.com/', any), false);
});
