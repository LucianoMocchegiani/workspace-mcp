import assert from 'node:assert/strict';
import test from 'node:test';
import { isAuthorizedMcpRequest } from './mcp-authorization.js';

test('MCP authorization accepts only the service token header', () => {
  const token = 'a-secure-test-service-token';

  assert.equal(isAuthorizedMcpRequest(token, token), true);
  assert.equal(isAuthorizedMcpRequest(undefined, token), false);
  assert.equal(isAuthorizedMcpRequest('wrong-token', token), false);
});
