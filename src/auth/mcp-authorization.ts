import { createHash, timingSafeEqual } from 'node:crypto';

function sameSecret(received: string | undefined, expectedSecret: string): boolean {
  const expected = createHash('sha256').update(expectedSecret).digest();
  const actual = createHash('sha256').update(received ?? '').digest();
  return timingSafeEqual(expected, actual);
}

/** Requires the MCP service secret; user identity is handled separately by Agent Runtime. */
export function isAuthorizedMcpRequest(
  serviceTokenHeader: string | undefined,
  serviceToken: string,
): boolean {
  return sameSecret(serviceTokenHeader, serviceToken);
}
