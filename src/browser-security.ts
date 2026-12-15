export function isBrowserUrlAllowed(raw: string, allowedOrigins: string[]): boolean {
  try {
    const url = new URL(raw);
    if (url.username || url.password) return false;
    if (url.protocol === 'ws:') url.protocol = 'http:';
    if (url.protocol === 'wss:') url.protocol = 'https:';
    return ['http:', 'https:'].includes(url.protocol) && allowedOrigins.includes(url.origin);
  } catch {
    return false;
  }
}
