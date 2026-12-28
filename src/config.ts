import { realpathSync, statSync } from 'node:fs';
import { isAbsolute } from 'node:path';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required env ${name}`);
  }
  return value;
}

function parseRoots(raw: string): string[] {
  const roots = raw
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean);
  if (roots.length === 0) {
    throw new Error('WORKSPACE_MCP_ROOTS must list at least one folder');
  }
  return roots.map((root) => {
    if (!isAbsolute(root)) {
      throw new Error(`WORKSPACE_MCP_ROOTS entry must be absolute: ${root}`);
    }
    if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
      throw new Error(`WORKSPACE_MCP_ROOTS entry is not a folder: ${root}`);
    }
    return realpathSync.native(root);
  });
}

function parseToken(raw: string): string {
  if (raw === 'replace-me' || raw.length < 24) {
    throw new Error('WORKSPACE_MCP_TOKEN must be a random secret of at least 24 chars');
  }
  return raw;
}

function parsePort(raw: string | undefined): number {
  if (!raw?.trim()) {
    return 3020;
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid WORKSPACE_MCP_PORT: ${raw}`);
  }
  return port;
}

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (!raw?.trim()) {
    return fallback;
  }
  const value = raw.trim().toLowerCase();
  if (value === 'true' || value === '1') {
    return true;
  }
  if (value === 'false' || value === '0') {
    return false;
  }
  throw new Error(`Invalid boolean env: ${raw}`);
}

export type WorkspaceMcpAuthConfig = {
  username: string;
  password: string;
  principal: {
    userId: string;
    email: string | null;
    name: string | null;
  };
};

function parseOwnerAuth(): WorkspaceMcpAuthConfig | null {
  const username = process.env.WORKSPACE_MCP_AUTH_USERNAME?.trim();
  const password = process.env.WORKSPACE_MCP_AUTH_PASSWORD;
  const userId = process.env.WORKSPACE_MCP_AUTH_USER_ID?.trim();
  const email = process.env.WORKSPACE_MCP_AUTH_EMAIL?.trim() || null;
  const name = process.env.WORKSPACE_MCP_AUTH_NAME?.trim() || null;
  const configured = [username, password, userId].some((value) => value !== undefined && value !== '');
  if (!configured) return null;
  if (!username || !password || !userId) {
    throw new Error('WORKSPACE_MCP_AUTH_USERNAME, WORKSPACE_MCP_AUTH_PASSWORD and WORKSPACE_MCP_AUTH_USER_ID must all be configured');
  }
  if (password.length < 12) {
    throw new Error('WORKSPACE_MCP_AUTH_PASSWORD must be at least 12 characters');
  }
  return { username, password, principal: { userId, email, name } };
}

function parseBrowserOrigins(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  return [...new Set(raw.split(';').map((item) => {
    const value = item.trim();
    if (value === '*') return value;
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value || url.username || url.password) {
      throw new Error(`Invalid WORKSPACE_MCP_BROWSER_ALLOWED_ORIGINS entry: ${value}`);
    }
    return url.origin;
  }))];
}

export type WorkspaceMcpConfig = {
  /** Reales (symlinks resueltos). La primera es la base de las rutas relativas. */
  roots: string[];
  token: string;
  /** Login local opcional del workspace; no es el token de servicio MCP. */
  ownerAuth: WorkspaceMcpAuthConfig | null;
  readOnly: boolean;
  terminalEnabled: boolean;
  browserEnabled: boolean;
  desktopEnabled: boolean;
  browserAllowedOrigins: string[];
  /** storageState de Playwright para arrancar con sesión iniciada (ej. LinkedIn). */
  browserStorageState?: string;
  braveSearchApiKey?: string;
  host: string;
  port: number;
};

export const config: WorkspaceMcpConfig = {
  roots: parseRoots(required('WORKSPACE_MCP_ROOTS')),
  token: parseToken(required('WORKSPACE_MCP_TOKEN')),
  ownerAuth: parseOwnerAuth(),
  readOnly: parseBool(process.env.WORKSPACE_MCP_READ_ONLY, false),
  terminalEnabled: parseBool(process.env.WORKSPACE_MCP_ENABLE_TERMINAL, false),
  browserEnabled: parseBool(process.env.WORKSPACE_MCP_ENABLE_BROWSER, false),
  desktopEnabled: parseBool(process.env.WORKSPACE_MCP_ENABLE_DESKTOP, false),
  browserAllowedOrigins: parseBrowserOrigins(process.env.WORKSPACE_MCP_BROWSER_ALLOWED_ORIGINS),
  browserStorageState: process.env.WORKSPACE_MCP_BROWSER_STORAGE_STATE?.trim() || undefined,
  braveSearchApiKey: process.env.WORKSPACE_MCP_BRAVE_API_KEY?.trim() || undefined,
  host: process.env.WORKSPACE_MCP_HOST?.trim() || '127.0.0.1',
  port: parsePort(process.env.WORKSPACE_MCP_PORT),
};

if (config.browserEnabled && config.browserAllowedOrigins.length === 0) {
  throw new Error('WORKSPACE_MCP_BROWSER_ALLOWED_ORIGINS is required when browser tools are enabled');
}
