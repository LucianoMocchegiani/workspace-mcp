import { isIPv4, isIPv6 } from 'node:net';

function isPrivateHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (isIPv4(host)) {
    const [a, b] = host.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
  }
  if (isIPv6(host)) {
    return host === '::1' || host === '::' || /^f[cd]/.test(host) || /^fe[89ab]/.test(host) || host.startsWith('::ffff:');
  }
  // shortcut: no se resuelve el DNS, un dominio que apunte a una IP privada pasa con '*'.
  return false;
}

export function isBrowserUrlAllowed(raw: string, allowedOrigins: string[]): boolean {
  try {
    const url = new URL(raw);
    if (url.username || url.password) return false;
    if (url.protocol === 'ws:') url.protocol = 'http:';
    if (url.protocol === 'wss:') url.protocol = 'https:';
    if (!['http:', 'https:'].includes(url.protocol)) return false;
    if (allowedOrigins.includes(url.origin)) return true;
    return allowedOrigins.includes('*') && !isPrivateHost(url.hostname);
  } catch {
    return false;
  }
}
