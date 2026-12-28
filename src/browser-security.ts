export function isBrowserUrlAllowed(raw: string, allowedOrigins: string[]): boolean {
  try {
    const url = new URL(raw);
    if (url.username || url.password) return false;
    if (url.protocol === 'ws:') url.protocol = 'http:';
    if (url.protocol === 'wss:') url.protocol = 'https:';
    if (!['http:', 'https:'].includes(url.protocol)) return false;
    if (allowedOrigins.includes(url.origin)) return true;
    // shortcut: '*' permite cualquier host, incluido loopback y privados (SSRF). Pedido explícito del usuario.
    return allowedOrigins.includes('*');
  } catch {
    return false;
  }
}
